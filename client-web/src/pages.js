import { component, signal, resource } from './abyssal.js'
import { api, user, loadUser } from './api.js'

// Shared submit logic for every form
function formState(send) {
  const msg = signal('')
  const busy = signal(false)
  async function submit(event) {
    const form = event.target
    busy.set(true)
    msg.set('')
    try {
      msg.set(await send(form) || '')
    } catch (err) {
      msg.set(err.message)
    } finally {
      busy.set(false)
    }
  }
  return { msg, busy, submit }
}

component('blogs-page', {
  setup() {
    const posts = signal([])
    const page = signal(1)
    const hasMore = signal(false)
    const status = signal('Loading…')

    async function load() {
      try {
        const data = await api(`/api/blogs?page=${page.peek()}`)
        console.log("data", data)
        posts.update((list) => [...list, ...data.data])
        hasMore.set(Boolean(data.hasMore))
        status.set(posts.peek().length ? '' : 'No posts yet. Write the first one.')
      } catch (err) {
        status.set(err.message)
      }
    }
    function more() {
      hasMore.set(false)
      page.update((n) => n + 1)
      load()
    }

    load()
    return { posts, hasMore, status, more }
  },
  template: `
    <div class="bar"><h1>Blogs</h1><a class="btn" href="/blogs/new">Write a post</a></div>
    <div id="list" aria-live="polite">
      <p a-if="status">{{ status }}</p>
      <article a-for="post in posts" a-key="post.id">
        <h2><a :href="'/blogs/' + post.id">{{ post.title }}</a></h2>
      </article>
    </div>
    <p><button id="more" class="btn" a-if="hasMore" @click="more()">Load more</button></p>`
})

component('blog-page', {
  setup(props, { router }) {
    const id = router.route().params.id
    const post = resource(async ({ signal }) => {
      const data = await api(`/api/blogs/${encodeURIComponent(id)}`, { signal })
      return data.blog ?? data
    })
    return { post }
  },
  template: `
    <article id="post">
      <p a-if="post.loading">Loading…</p>
      <p a-if="post.error" role="alert">{{ post.error.message }}</p>
      <div a-if="post.data">
        <h1>{{ post.data.title }}</h1>
        <img a-if="post.data.imageUrl" :src="post.data.imageUrl" alt="">
        <p style="white-space: pre-wrap">{{ post.data.body }}</p>
      </div>
    </article>
    <p><a href="/blogs">← All blogs</a></p>`
})

component('new-blog-page', {
  setup(props, { router }) {
    const form = formState(async (el) => {
      await api('/api/blogs', { method: 'POST', body: new FormData(el) })
      router.navigate('/blogs')
    })
    async function resend() {
      try {
        await api('/api/verify/resend', { method: 'POST' })
        form.msg.set('Verification link sent. Check your email.')
      } catch (err) {
        form.msg.set(err.message)
      }
    }
    return { ...form, resend, user }
  },
  template: `
    <h1>New post</h1>
    <p class="note" a-if="user && !user.verified">Verify your email address before posting.
      <button type="button" class="link" @click="resend()">Resend the link</button></p>
    <form @submit.prevent="submit($event)">
      <label>Title<input name="title" required maxlength="150"></label>
      <label>Body<textarea name="body" rows="10" required></textarea></label>
      <label>Image (PNG, JPEG, GIF or WebP, 5 MB max)<input type="file" name="image" accept="image/png,image/jpeg,image/gif,image/webp"></label>
      <button class="btn" :disabled="busy">Publish</button>
      <p class="msg" role="alert">{{ msg }}</p>
    </form>`
})

function authPage(tag, kind) {
  const login = kind === 'login'
  component(tag, {
    setup(props, { router }) {
      return formState(async (el) => {
        await api(`/api/${kind}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.fromEntries(new FormData(el)))
        })
        if (!login) {
          el.reset()
          return 'Account created. Check your email for the verification link.'
        }
        await loadUser()
        router.navigate('/blogs')
      })
    },
    template: `
      <h1>${login ? 'Sign in' : 'Create an account'}</h1>
      <form @submit.prevent="submit($event)">
        <label>Email<input type="email" name="email" required autocomplete="username"></label>
        <label>Password<input type="password" name="password" required minlength="${login ? 1 : 8}" autocomplete="${login ? 'current-password' : 'new-password'}"></label>
        <button class="btn" :disabled="busy">${login ? 'Sign in' : 'Register'}</button>
        <p class="msg" role="alert">{{ msg }}</p>
      </form>`
  })
}
authPage('login-page', 'login')
authPage('register-page', 'register')

component('not-found-page', {
  template: `<h1>Page not found</h1><p><a href="/blogs">Go to the blogs</a></p>`
})
