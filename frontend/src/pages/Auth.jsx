import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, login } from '../api.js'
import { Garden } from '../ui.jsx'

export default function Auth({ onAuth }) {
  const go = useNavigate()
  const [isNew, setNew] = useState(false), [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault(); setError('')
    const f = Object.fromEntries(new FormData(e.target))
    const email = (f.email || '').trim()
    try {
      if (isNew) {
        await api('/api/auth/register', {
          name: (f.name || '').trim(),
          age: Number(f.age),
          sex: f.sex,
          email,
          password: f.password,
          consent: true,
        })
      }
      const session = await login(email, f.password)
      onAuth?.(session)
      go('/')
    } catch (err) { setError(err.message) }
  }
  return <main className="auth">
    {[1, 2, 3, 4].map(n => <i key={n} className={`blob b${n}`} aria-hidden="true"/>)}
    {['🌸', '🌼', '🌷', '🌺', '🌸', '🌼', '🌷', '🌺'].map((f, i) => <span key={i} className="drift" aria-hidden="true" style={{ left: `${4 + i * 12.5}%`, animationDelay: `${-i * 2.7}s` }}>{f}</span>)}
    <section><h1>A quiet place to check in with yourself</h1><p>Take a few minutes. Your care team is here to read what you share.</p><Garden count={7}/></section>
    <form className="card" onSubmit={submit}>
      <h2>{isNew ? 'Create your account' : 'Welcome back'}</h2>
      {isNew && <><label>Name<input name="name" required/></label>
        <label>Age<input name="age" type="number" min="1" max="120" required/></label>
        <label>Sex<select name="sex"><option value="F">Female</option><option value="M">Male</option><option value="O">Other</option></select></label></>}
      <label>Email<input name="email" type="email" required/></label>
      <label>Password<input name="password" type="password" minLength={isNew ? 8 : undefined} placeholder={isNew ? 'At least 8 characters' : ''} required/></label>
      {isNew && <label className="row"><input type="checkbox" required/>I agree that my answers are stored and shared with my doctor.</label>}
      {error && <p className="error" role="alert">{error}</p>}
      <button>{isNew ? 'Create account' : 'Log in'}</button>
      <button type="button" className="ghost" onClick={() => { setNew(!isNew); setError('') }}>{isNew ? 'I already have an account' : 'Register as a patient'}</button>
      <p className="small">Need to talk now? Tele-MANAS <a href="tel:14416">14416</a>. Emergency <a href="tel:112">112</a>.</p>
    </form></main>
}
