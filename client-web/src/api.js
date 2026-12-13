import { signal } from './abyssal.js'

// Adjust the endpoints and response shapes here to match your server.
export const user = signal(null)

export async function api(url, options) {
  const res = await fetch(url, options)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

export async function loadUser() {
  try {
    const data = await api('/api/me')
    user.set(data.user ?? null)
  } catch {
    user.set(null)
  }
}
