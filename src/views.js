const esc = Bun.escapeHTML

export function page(title, body, { script } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Mortred Starter</title><link rel="stylesheet" href="/static/style.css"></head>
<body><header><a class="brand" href="/blogs">Mortred Starter</a>
<nav id="nav"><a href="/blogs">Blogs</a><a href="/login">Sign in</a><a href="/register">Register</a></nav></header>
<main>${body}</main><script src="/static/app.js" defer></script>${script ? `<script src="/static/${script}" defer></script>` : ''}</body></html>`
}

export const blogsPage = () => page('Blogs', `<div class="bar"><h1>Blogs</h1><a class="btn" href="/blogs/new">Write a post</a></div>
<div id="list" aria-live="polite">Loading…</div><p><button id="more" class="btn" hidden>Load more</button></p>`, { script: 'blogs.js' })

export const blogPage = (id) => page('Blog', `<article id="post" data-id="${esc(id)}">Loading…</article><p><a href="/blogs">← All blogs</a></p>`, { script: 'blog.js' })

export const newBlogPage = () => page('New post', `<h1>New post</h1><p class="note" id="verify-note" hidden>Verify your email address before posting. <button id="resend" class="link">Resend the link</button></p>
<form data-api="/api/blogs" data-redirect="/blogs" enctype="multipart/form-data">
<label>Title<input name="title" required maxlength="150"></label>
<label>Body<textarea name="body" rows="10" required></textarea></label>
<label>Image (PNG, JPEG, GIF or WebP, 5 MB max)<input type="file" name="image" accept="image/png,image/jpeg,image/gif,image/webp"></label>
<button class="btn">Publish</button><p class="msg" role="alert"></p></form>`)

export const authPage = (kind) => page(kind === 'login' ? 'Sign in' : 'Register', `<h1>${kind === 'login' ? 'Sign in' : 'Create an account'}</h1>
<form data-api="/api/${kind}" data-json ${kind === 'login' ? 'data-redirect="/blogs"' : 'data-stay'}>
<label>Email<input type="email" name="email" required autocomplete="username"></label>
<label>Password<input type="password" name="password" required minlength="${kind === 'login' ? 1 : 8}" autocomplete="${kind === 'login' ? 'current-password' : 'new-password'}"></label>
<button class="btn">${kind === 'login' ? 'Sign in' : 'Register'}</button><p class="msg" role="alert"></p></form>`)

export const messagePage = (title, text) => page(title, `<h1>${esc(title)}</h1><p>${esc(text)}</p><p><a href="/blogs">Go to the blogs</a></p>`)
