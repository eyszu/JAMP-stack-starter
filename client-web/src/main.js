import { router, mount } from './abyssal.js'
import { api, user, loadUser } from './api.js'
import './pages.js'

// Register components (pages.js), then the router, then mount.
const app = router([
  { path: '/', component: 'blogs-page', title: 'Blogs' },
  { path: '/blogs', component: 'blogs-page', title: 'Blogs' },
  { path: '/blogs/new', component: 'new-blog-page', title: 'New post' },
  { path: '/blogs/:id', component: 'blog-page', title: 'Blog' },
  { path: '/login', component: 'login-page', title: 'Sign in' },
  { path: '/register', component: 'register-page', title: 'Register' },
  { path: '*', component: 'not-found-page', title: 'Not found' }
], {
  title: (t) => `${t} · JAMP Stack Starter`,
  guard: (to) => (to.path === '/' ? '/blogs' : undefined)
})

mount('#app', () => ({
  user,
  async logout() {
    try {
      await api('/api/logout', { method: 'POST' })
      user.set(null)
      app.navigate('/login')
    } catch (err) {
      console.error(err)
    }
  }
}))

loadUser()
