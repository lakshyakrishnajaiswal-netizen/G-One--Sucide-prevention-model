const BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

export const getUser = () => JSON.parse(sessionStorage.getItem('user') || 'null')
export const logout = () => sessionStorage.removeItem('user')

export async function api(path, body, tokenOverride) {
  const token = tokenOverride ?? getUser()?.token
  const res = await fetch(BASE + path, {
    method: body !== undefined ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (res.status === 401 && token) {
    logout()
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status}).`
    try {
      const err = await res.json()
      if (typeof err?.detail === 'string') msg = err.detail
      else if (Array.isArray(err?.detail) && err.detail.length) {
        msg = err.detail.map(d => `${d.loc?.slice(1).join('.') || 'input'}: ${d.msg}`).join('; ')
      }
    } catch {}
    throw new Error(msg)
  }
  if (res.status === 204) return null
  return res.json()
}

export async function login(email, password) {
  const session = await api('/api/auth/login', { email: email.trim(), password })
  sessionStorage.setItem('user', JSON.stringify(session))
  return session
}

export function getPatientNameMap() {
  try {
    return JSON.parse(localStorage.getItem('gone-session-names') || '{}')
  } catch {
    return {}
  }
}

export function setSessionPatientName(sessionId, name) {
  const map = getPatientNameMap()
  if (name) map[sessionId] = name
  else delete map[sessionId]
  localStorage.setItem('gone-session-names', JSON.stringify(map))
  return map
}
