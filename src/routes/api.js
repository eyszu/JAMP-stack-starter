import { unlink } from 'node:fs/promises'
import mortred, { HttpError } from 'mortred'
import { normalizeEmail, validEmail } from '../auth.js'

const isUuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

/** The file's own bytes decide the type; the client's Content-Type and file name are not trusted. */
export function imageExtension(bytes) {
  const hex = Buffer.from(bytes.subarray(0, 12)).toString('hex')
  if (hex.startsWith('89504e470d0a1a0a')) return 'png'
  if (hex.startsWith('ffd8ff')) return 'jpg'
  if (hex.startsWith('474946383761') || hex.startsWith('474946383961')) return 'gif'
  if (hex.startsWith('52494646') && hex.slice(16) === '57454250') return 'webp'
  return null
}

const blogView = (row, full = false) => ({
  id: row.id,
  title: row.title,
  ...(full ? { body: row.body } : { excerpt: row.body.length > 200 ? row.body.slice(0, 200).trimEnd() + '…' : row.body }),
  imageUrl: row.image ? `/uploads/${row.image}` : null,
  author: row.author,
  createdAt: row.created_at.toISOString(),
})

export function apiRoutes({ sql, auth, mailer, config, log }) {
  const api = mortred.Router()
  const json = mortred.json({ limit: '16kb' })
  const upload = mortred.multipart({ limit: '6mb', maxFileSize: '5mb', maxFiles: 1, maxFieldSize: '60kb' }).single('image')
  const limit = (name, max, windowMs) => mortred.rateLimit({ name, max, windowMs })

  api.use(auth.load)

  // ---- accounts ----
  api.post('/register', limit('register', 10, 3600_000), json, async (req, res) => {
    const email = normalizeEmail(req.body?.email)
    const password = req.body?.password
    if (!validEmail(email)) throw new HttpError(422, 'Enter a valid email address', { details: { field: 'email' } })
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
      throw new HttpError(422, 'Password must be 8 to 200 characters', { details: { field: 'password' } })
    }
    const passwordHash = await Bun.password.hash(password)
    const token = auth.newToken()
    const url = `${config.baseUrl}/verify?token=${token}`
    let user
    try {
      user = await sql.begin(async (tx) => {
        const [row] = await tx`insert into users (email, password_hash) values (${email}, ${passwordHash}) returning id, email`
        await tx`insert into email_verifications (user_id, token, url, expires_at) values (${row.id}, ${token}, ${url}, now() + interval '24 hours')`
        return row
      })
    } catch (error) {
      if (error.errno === '23505') throw new HttpError(409, 'That email is already registered', { code: 'ERR_EMAIL_TAKEN' })
      throw error
    }
    log.info(`[verify] ${email}: ${url}`)
    // A mail outage must not fail the sign-up; the link is in the log and the database.
    mailer.sendVerification(email, url).catch((error) => log.error(`[mail] could not send to ${email}: ${error.message}`))
    res.status(201).json({ id: user.id, email: user.email, verified: false, message: 'Check your email for the verification link.' })
  })

  /** Used by the /verify page and by API clients. */
  api.post('/verify', limit('verify', 20, 600_000), json, async (req, res) => {
    const result = await verifyToken(sql, req.body?.token)
    res.json(result)
  })

  api.post('/resend-verification', auth.requireUser, limit('resend', 3, 3600_000), async (req, res) => {
    if (req.user.verified) throw new HttpError(409, 'Already verified')
    const token = auth.newToken()
    const url = `${config.baseUrl}/verify?token=${token}`
    await sql`insert into email_verifications (user_id, token, url, expires_at) values (${req.user.id}, ${token}, ${url}, now() + interval '24 hours')`
    log.info(`[verify] ${req.user.email}: ${url}`)
    mailer.sendVerification(req.user.email, url).catch((error) => log.error(`[mail] could not send to ${req.user.email}: ${error.message}`))
    res.json({ message: 'Verification link sent.' })
  })

  api.post('/login', limit('login', 10, 15 * 60_000), json, async (req, res) => {
    const email = normalizeEmail(req.body?.email)
    const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 200) : ''
    const [user] = await sql`select id, email, password_hash, email_verified_at is not null as verified from users where email = ${email}`
    // Always run a hash comparison so timing does not reveal which emails exist.
    const ok = await Bun.password.verify(password || ' ', user?.password_hash ?? DUMMY_HASH)
    if (!user || !ok) throw new HttpError(401, 'Wrong email or password')
    await auth.startSession(req, res, user.id)
    res.json({ id: user.id, email: user.email, verified: user.verified })
  })

  api.post('/logout', async (req, res) => {
    await auth.endSession(req, res)
    res.status(204).end()
  })

  api.get('/me', (req, res) => res.json({ user: req.user ? { id: req.user.id, email: req.user.email, verified: req.user.verified } : null }))

  // ---- blogs ----
  api.get('/blogs', async (req, res) => {
    const page = Math.min(10_000, Math.max(1, Math.floor(Number(req.query.page)) || 1))
    const size = Math.min(50, Math.max(1, Math.floor(Number(req.query.limit)) || 10))
    const rows = await sql`
      select b.id, b.title, b.body, b.image, b.created_at, u.email as author
      from blogs b join users u on u.id = b.author_id
      order by b.created_at desc, b.id limit ${size + 1} offset ${(page - 1) * size}`
    res.json({ data: rows.slice(0, size).map((r) => blogView({ ...r, author: maskEmail(r.author) })), page, limit: size, hasNext: rows.length > size })
  })

  api.get('/blogs/:id', async (req, res) => {
    if (!isUuid(req.params.id)) throw new HttpError(404, 'Blog not found')
    const [row] = await sql`select b.id, b.title, b.body, b.image, b.created_at, u.email as author
      from blogs b join users u on u.id = b.author_id where b.id = ${req.params.id}`
    if (!row) throw new HttpError(404, 'Blog not found')
    res.json(blogView({ ...row, author: maskEmail(row.author) }, true))
  })

  // Published immediately. Authentication runs before the upload is read.
  api.post('/blogs', auth.requireVerified, limit('blog-create', 20, 3600_000), upload, async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : ''
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : ''
    if (!title || title.length > 150) throw new HttpError(422, 'Title is required (150 characters max)', { details: { field: 'title' } })
    if (!body || body.length > 50_000) throw new HttpError(422, 'Body is required', { details: { field: 'body' } })

    let image = null
    if (req.file) {
      const extension = imageExtension(await req.file.bytes())
      if (!extension) throw new HttpError(415, 'Image must be a PNG, JPEG, GIF or WebP file')
      image = await req.file.save(config.uploadDir, { filename: `${crypto.randomUUID()}.${extension}` })
    }
    try {
      const [row] = await sql`insert into blogs (author_id, title, body, image) values (${req.user.id}, ${title}, ${body}, ${image && image.split('/').pop()})
        returning id, title, body, image, created_at`
      res.status(201).json(blogView({ ...row, author: maskEmail(req.user.email) }, true))
    } catch (error) {
      if (image) await unlink(image).catch(() => {})
      throw error
    }
  })

  return api
}

const DUMMY_HASH = await Bun.password.hash('not-a-real-password')

/** "jane.doe@example.com" -> "jane.d…@example.com": authors are public, addresses should not be. */
export const maskEmail = (email) => {
  const [name, domain] = email.split('@')
  return `${name.slice(0, 4)}…@${domain}`
}

export async function verifyToken(sql, token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) throw new HttpError(400, 'Invalid verification link')
  const result = await sql.begin(async (tx) => {
    const [row] = await tx`update email_verifications set used_at = now()
      where token = ${token} and used_at is null and expires_at > now() returning user_id`
    if (!row) return null
    const [user] = await tx`update users set email_verified_at = coalesce(email_verified_at, now()) where id = ${row.user_id} returning email`
    return user
  })
  if (!result) throw new HttpError(400, 'This verification link is invalid, expired or already used', { code: 'ERR_BAD_VERIFICATION' })
  return { verified: true, email: result.email }
}
