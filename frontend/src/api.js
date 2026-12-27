// All data access. Mock mode is used when VITE_API_URL is empty.
const RAW_BASE = (import.meta.env.VITE_API_URL || '').trim()
const USE_REAL = Boolean(RAW_BASE)
const BASE = RAW_BASE === '/' ? '' : RAW_BASE.replace(/\/$/, '')
export const user = () => JSON.parse(sessionStorage.getItem('user') || 'null')
export const logout = () => sessionStorage.removeItem('user')

async function real(path, body) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(user() && { Authorization: `Bearer ${user().token}` }) },
    body: body && JSON.stringify(body),
  })
  if (res.status === 401 && user()) logout()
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
  const data = await res.json()
  if (!body && Array.isArray(data)) {
    const timeKey = path.endsWith('/checkins') ? 'created_at'
      : path.endsWith('/history') ? 'generated_at'
      : path.endsWith('/reviews') ? 'reviewed_at' : null
    if (timeKey) return [...data].sort((a, b) => new Date(a[timeKey]) - new Date(b[timeKey]))
  }
  return data
}

export function getPatientNameMap() {
  try { return JSON.parse(localStorage.getItem('gone-session-names') || '{}') } catch { return {} }
}
export function setSessionPatientName(sessionId, name) {
  const map = getPatientNameMap()
  if (name) map[sessionId] = name
  else delete map[sessionId]
  localStorage.setItem('gone-session-names', JSON.stringify(map))
  return map
}

const now = () => new Date().toISOString()
const person = (id, name, age, sex, email) => ({ patient_id: id, name, age, sex, email, password: 'demo123', checkins: [], history: [], reviews: [] })
const checkin = (phq9, sleep_hours, mood) => ({ checkin_id: 'C-' + Math.random().toString(36).slice(2, 7), created_at: now(), phq9, sleep_hours, mood, note: '' })
function score(p) {
  const c = p.checkins.at(-1), total = c.phq9.reduce((a, b) => a + b, 0)
  const level = total >= 15 || c.phq9[8] > 0 ? 'high' : total >= 10 || c.sleep_hours < 5 ? 'medium' : 'low'
  return { report_id: `R-${p.patient_id}-${p.history.length + 1}`, generated_at: now(), source_record_ids: [c.checkin_id],
    assessment: { method: 'demo_rules', risk_level: level, likelihood: null, score: total,
      reasons: [`PHQ-9 total ${total}`, `Slept ${c.sleep_hours} hours`, ...(c.phq9[8] ? ['PHQ-9 question 9 answered above zero'] : [])], markers: {} } }
}
function seed() {
  const rows = [['P-001', 'Demo Patient A', 24, 'F', 'a@demo.in', [2,2,2,2,1,1,1,1,0], 4, 2],
    ['P-002', 'Demo Patient B', 31, 'M', 'b@demo.in', [1,0,1,0,0,1,0,0,0], 7.5, 4],
    ['P-003', 'Demo Patient C', 27, 'O', 'c@demo.in', [3,3,2,2,2,2,2,1,1], 3, 1]]
  return rows.map(([id, n, a, s, e, q, sleep, mood]) => {
    const p = person(id, n, a, s, e); p.checkins.push(checkin(q, sleep, mood)); p.history.push(score(p)); return p
  })
}
const load = () => JSON.parse(localStorage.getItem('gone-db') || 'null') || seed()
const save = db => localStorage.setItem('gone-db', JSON.stringify(db))
const rank = { high: 0, medium: 1, low: 2 }

function mock(path, body) {
  const db = load(), [, , a, b, c] = path.split('/')
  if (path === '/api/auth/register') {
    if (db.some(p => p.email === body.email)) throw new Error('That email is already registered.')
    db.push(person(`P-${String(db.length + 1).padStart(3, '0')}`, body.name, body.age, body.sex, body.email))
    db.at(-1).password = body.password; save(db); return {}
  }
  if (path === '/api/auth/login') {
    if (body.email === 'doctor@demo.in' && body.password === 'demo123') return { token: 'mock', role: 'doctor', name: 'Demo Doctor' }
    const p = db.find(p => p.email === body.email && p.password === body.password)
    if (!p) throw new Error('Email or password is incorrect.')
    return { token: 'mock', role: 'patient', name: p.name, patient_id: p.patient_id }
  }
  if (a === 'me') {
    const p = db.find(p => p.patient_id === user().patient_id)
    if (!body) return p.checkins
    const x = { ...checkin(body.phq9, body.sleep_hours, body.mood), note: body.note }
    p.checkins.push(x); save(db)
    return { checkin_id: x.checkin_id, created_at: x.created_at, show_help: body.phq9[8] > 0 }
  }
  if (a === 'reports') {
    const p = db.find(p => p.history.some(r => r.report_id === b))
    p.reviews.push({ ...body, report_id: b, created_at: now() }); save(db); return {}
  }
  if (a === 'model-metrics') return null
  if (c === 'voice-sessions') return []
  if (a === 'analytics') {
    const days = {}, levels = { low: 0, medium: 0, high: 0, not_assessed: 0 }
    db.forEach(p => { levels[p.history.at(-1)?.assessment.risk_level ?? 'not_assessed']++
      p.checkins.forEach(x => (days[x.created_at.slice(0, 10)] ||= []).push(x.mood)) })
    return { total_patients: db.length, total_assessments: db.reduce((n, p) => n + p.history.length, 0), by_risk_level: levels,
      mood_trend: Object.keys(days).sort().map(date => ({ date, average_mood: days[date].reduce((x, y) => x + y) / days[date].length })) }
  }
  if (!b) return db.map(p => {
    const r = p.history.at(-1), last = p.checkins.at(-1)
    return { patient_id: p.patient_id, name: p.name, age: p.age, sex: p.sex,
      risk_level: r?.assessment.risk_level ?? null, likelihood: null, generated_at: r?.generated_at ?? null,
      needs_review: !!last && (!r || r.source_record_ids[0] !== last.checkin_id || !p.reviews.some(v => v.report_id === r.report_id)) }
  }).sort((x, y) => (rank[x.risk_level] ?? 3) - (rank[y.risk_level] ?? 3))
  const p = db.find(p => p.patient_id === b)
  if (c === 'assess') {
    if (!p.checkins.length) throw new Error('No check-in to assess yet.')
    p.history.push(score(p)); save(db); return p.history.at(-1)
  }
  if (c) return p[c]
  return { patient: p, latest: p.history.at(-1) ?? null }
}

export const api = async (path, body) => (USE_REAL ? real(path, body) : mock(path, body))
export async function login(email, password) {
  const u = await api('/api/auth/login', { email, password })
  sessionStorage.setItem('user', JSON.stringify(u)); return u
}
