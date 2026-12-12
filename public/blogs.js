// /blogs is plain HTML; the posts come from GET /api/blogs.
const list = document.getElementById('list')
const more = document.getElementById('more')
let page = 1

async function load() {
  const response = await fetch(`/api/blogs?page=${page}&limit=10`)
  const { data, hasNext } = await response.json()
  if (page === 1) list.replaceChildren()
  if (page === 1 && !data.length) list.textContent = 'No posts yet. Be the first to write one.'
  for (const blog of data) {
    const item = document.createElement('article')
    item.className = 'post'
    const title = document.createElement('h2')
    const link = Object.assign(document.createElement('a'), { href: `/blogs/${blog.id}`, textContent: blog.title })
    title.append(link)
    const meta = Object.assign(document.createElement('div'), { className: 'meta', textContent: `${blog.author} · ${new Date(blog.createdAt).toLocaleDateString()}` })
    item.append(title, meta)
    if (blog.imageUrl) item.append(Object.assign(document.createElement('img'), { src: blog.imageUrl, alt: '', loading: 'lazy' }))
    item.append(Object.assign(document.createElement('p'), { textContent: blog.excerpt }))
    list.append(item)
  }
  more.hidden = !hasNext
}
more.onclick = () => { page++; load() }
load()
