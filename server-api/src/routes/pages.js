// import mortred from 'mortred'
// import { verifyToken } from './api.js'
// // import { authPage, blogPage, blogsPage, messagePage, newBlogPage } from '../views.js'

// const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

// export function pageRoutes({ sql, auth }) {
//   const pages = mortred.Router()
//   pages.use(auth.load)

//   pages.get('/', (req, res) => res.redirect('/blogs'))
//   pages.get('/blogs', (req, res) => res.html(blogsPage()))
//   pages.get('/blogs/new', (req, res) => (req.user ? res.html(newBlogPage()) : res.redirect('/login')))
//   pages.get('/blogs/:id', (req, res, next) => (isUuid(req.params.id) ? res.html(blogPage(req.params.id)) : next()))
//   pages.get('/login', (req, res) => res.html(authPage('login')))
//   pages.get('/register', (req, res) => res.html(authPage('register')))

//   // The link in the email lands here.
//   pages.get('/verify', async (req, res) => {
//     try {
//       await verifyToken(sql, req.query.token)
//       res.html(messagePage('Email verified', 'Thank you. You can now publish blog posts.'))
//     } catch (error) {
//       if (!error.status || error.status >= 500) throw error
//       res.status(400).html(messagePage('Link problem', error.message))
//     }
//   })
//   return pages
// }
