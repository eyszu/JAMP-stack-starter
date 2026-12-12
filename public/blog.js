const post = document.getElementById('post')
fetch(`/api/blogs/${post.dataset.id}`).then(async (response) => {
  if (!response.ok) { post.textContent = 'Blog not found.'; return }
  const blog = await response.json()
  document.title = `${blog.title} · Mortred Starter`
  post.replaceChildren(
    Object.assign(document.createElement('h1'), { textContent: blog.title }),
    Object.assign(document.createElement('div'), { className: 'meta', textContent: `${blog.author} · ${new Date(blog.createdAt).toLocaleDateString()}` }),
  )
  if (blog.imageUrl) post.append(Object.assign(document.createElement('img'), { src: blog.imageUrl, alt: '' }))
  post.append(Object.assign(document.createElement('div'), { className: 'body', textContent: blog.body }))
})
