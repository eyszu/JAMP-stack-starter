import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createApp } from '../src/app.js'
import { loadConfig } from '../src/config.js'
import { migrate, status } from '../src/migrate.js'

const url = process.env.TEST_DATABASE_URL ?? 'postgres://starter:starter@127.0.0.1:5432/starter_test'
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))
const logs = []
const sent = []
let ctx, base, dir

beforeAll(async () => {
  const sql = new Bun.SQL(url)
  await sql.unsafe('drop schema public cascade; create schema public')
  expect(await migrate(sql, { log: () => {} })).toEqual(['001_users.sql', '002_blogs.sql'])
  expect(await migrate(sql, { log: () => {} })).toEqual([]) // idempotent
  expect((await status(sql)).every((m) => m.applied)).toBe(true)
  await sql.end()
  dir = await mkdtemp(`${tmpdir()}/uploads-`)
  const config = { ...loadConfig({ DATABASE_URL: url }), uploadDir: dir, baseUrl: 'http://app.test' }
  ctx = await createApp(config, { log: { info: (m) => logs.push(m), warn() {}, error: (m) => logs.push(String(m)) }, mailer: { sendVerification: async (to, link) => { sent.push({ to, link }) } } })
  base = `http://127.0.0.1:${ctx.app.listen({ port: 0, hostname: '127.0.0.1', signals: false }).port}`
})
afterAll(async () => { await ctx.app.close(); await rm(dir, { recursive: true, force: true }) })

const call = (path, { json, form, cookie = '', method = 'POST' } = {}) => fetch(base + path, {
  method: json || form ? method : 'GET', redirect: 'manual', body: json ? JSON.stringify(json) : form,
  headers: { cookie, origin: base, ...(json && { 'content-type': 'application/json' }) },
})
const cookieOf = (r) => r.headers.getSetCookie().find((c) => c.startsWith('sid='))?.split(';')[0]
const credentials = { email: 'Jane.Doe@Example.com', password: 'correct horse battery' }

describe('accounts', () => {
  let session
  test('register logs and stores the url, sends mail, rejects bad input and duplicates', async () => {
    expect((await call('/api/register', { json: { email: 'nope', password: 'x' } })).status).toBe(422)
    expect((await call('/api/register', { json: { email: 'a@b.co', password: 'short' } })).status).toBe(422)
    const ok = await call('/api/register', { json: credentials })
    expect(ok.status).toBe(201)
    expect(await ok.json()).toMatchObject({ email: 'jane.doe@example.com', verified: false })
    const [row] = await ctx.sql`select url, token from email_verifications`
    expect(row.url).toBe(`http://app.test/verify?token=${row.token}`)
    expect(logs.some((l) => l.includes(row.url))).toBe(true)
    expect(sent).toEqual([{ to: 'jane.doe@example.com', link: row.url }])
    expect((await call('/api/register', { json: credentials })).status).toBe(409)
  })

  test('cannot post until verified; the link verifies once', async () => {
    expect((await call('/api/login', { json: { ...credentials, password: 'wrong password' } })).status).toBe(401)
    const login = await call('/api/login', { json: credentials })
    session = cookieOf(login)
    expect(login.headers.getSetCookie()[0]).toContain('HttpOnly')
    const form = new FormData(); form.append('title', 't'); form.append('body', 'b')
    expect((await call('/api/blogs', { form, cookie: session })).status).toBe(403)
    expect((await call('/api/blogs', { form })).status).toBe(401)

    const [{ url }] = await ctx.sql`select url from email_verifications`
    const local = url.replace('http://app.test', base)
    expect((await fetch(local)).status).toBe(200)
    expect((await fetch(local)).status).toBe(400)
    expect((await (await call('/api/me', { cookie: session })).json()).user.verified).toBe(true)
  })

  test('/blogs/new needs a session', async () => {
    expect((await call('/blogs/new')).headers.get('location')).toBe('/login')
    expect((await call('/blogs/new', { cookie: session })).status).toBe(200)
  })

  describe('blogs', () => {
    test('publish with an image, list through the API, read back', async () => {
      const form = new FormData()
      form.append('title', 'Hello <b>world</b>'); form.append('body', 'First post')
      form.append('image', new Blob([PNG], { type: 'image/jpeg' }), '../../evil.php')
      const created = await call('/api/blogs', { form, cookie: session })
      expect(created.status).toBe(201)
      const blog = await created.json()
      expect(blog.imageUrl).toMatch(/^\/uploads\/[0-9a-f-]{36}\.png$/)
      expect(blog.author).toBe('jane…@example.com')
      expect(await readdir(dir)).toEqual([blog.imageUrl.split('/').pop()])

      const list = await (await call('/api/blogs')).json()
      expect(list).toMatchObject({ page: 1, hasNext: false })
      expect(list.data[0]).toMatchObject({ id: blog.id, title: 'Hello <b>world</b>', excerpt: 'First post' })
      expect((await call(blog.imageUrl)).headers.get('content-type')).toBe('image/png')
      expect((await call(`/api/blogs/${blog.id}`).then((r) => r.json())).body).toBe('First post')
      expect((await call('/api/blogs/not-a-uuid')).status).toBe(404)
      const html = await (await call('/blogs')).text()
      expect(html).toContain('/static/blogs.js')
      expect(html).not.toContain('First post')
    })

    test('a non-image is refused and leaves no file or row', async () => {
      const form = new FormData(); form.append('title', 'x'); form.append('body', 'y')
      form.append('image', new Blob(['<?php ?>'], { type: 'image/png' }), 'a.png')
      expect((await call('/api/blogs', { form, cookie: session })).status).toBe(415)
      expect((await readdir(dir)).length).toBe(1)
      expect((await ctx.sql`select count(*)::int as n from blogs`)[0].n).toBe(1)
    })

    test('pagination', async () => {
      for (let i = 0; i < 11; i++) await ctx.sql`insert into blogs (author_id, title, body) select id, ${'p' + i}, 'b' from users limit 1`
      const first = await (await call('/api/blogs?limit=10')).json()
      expect([first.data.length, first.hasNext]).toEqual([10, true])
      expect((await (await call('/api/blogs?limit=10&page=2')).json()).data.length).toBe(2)
    })
  })

  test('cross-site posts are blocked', async () => {
    const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' })
    expect(r.status).toBe(403)
  })
})
