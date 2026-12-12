// Shared: nav state and form submission. All text is inserted with textContent, never innerHTML.
const nav = document.getElementById('nav')
fetch('/api/me').then((r) => r.json()).then(({ user }) => {
  if (user) {
    nav.replaceChildren()
    const link = (href, text) => Object.assign(document.createElement('a'), { href, textContent: text })
    nav.append(link('/blogs', 'Blogs'), link('/blogs/new', 'Write'))
    const out = Object.assign(document.createElement('button'), { className: 'link', textContent: `Sign out (${user.email})` })
    out.onclick = async () => { await fetch('/api/logout', { method: 'POST' }); location.href = '/blogs' }
    nav.append(out)
    const note = document.getElementById('verify-note')
    if (note && !user.verified) note.hidden = false
  }
})

document.getElementById('resend')?.addEventListener('click', async () => {
  const r = await fetch('/api/resend-verification', { method: 'POST' })
  const data = await r.json().catch(() => ({}))
  alert(data.message ?? data.error?.message ?? 'Done')
})

document.querySelector('form[data-api]')?.addEventListener('submit', async (event) => {
  event.preventDefault()
  const form = event.target
  const msg = form.querySelector('.msg')
  msg.className = 'msg'
  msg.textContent = ''
  const init = { method: 'POST' }
  if ('json' in form.dataset) {
    init.headers = { 'content-type': 'application/json' }
    init.body = JSON.stringify(Object.fromEntries(new FormData(form)))
  } else {
    init.body = new FormData(form)
  }
  const response = await fetch(form.dataset.api, init)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) { msg.textContent = data.error?.message ?? 'Something went wrong'; return }
  if ('stay' in form.dataset) { msg.className = 'msg ok'; msg.textContent = data.message ?? 'Done'; form.reset(); return }
  location.href = form.dataset.redirect
})
