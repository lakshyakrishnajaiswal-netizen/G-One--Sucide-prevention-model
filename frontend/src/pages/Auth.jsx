import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, login } from '../api.js'

export default function Auth({ onAuth }) {
  const go = useNavigate()
  const [isNew, setNew] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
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
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-wrap">
      <div className="auth-intro">
        <div className="eyebrow">G-ONE CARE PORTAL</div>
        <h1>Patient Care &amp; Screening Portal</h1>
        <p className="small">
          Sign in as a doctor to manage patients, review voice check-ins, and check risk scores — or sign in as a patient to complete a check-in.
        </p>
        <div className="card">
          <h3>Help &amp; Support</h3>
          <p className="small">
            Need immediate support? Call Tele-MANAS on <a href="tel:14416"><b>14416</b></a> (free, 24x7) or Emergency <a href="tel:112"><b>112</b></a>.
          </p>
        </div>
      </div>

      <form className="card auth-card" onSubmit={submit}>
        <h2>{isNew ? 'Register Patient Account' : 'Sign in to Portal'}</h2>
        {isNew && (
          <>
            <label>
              Full Name
              <input name="name" placeholder="Patient full name" required />
            </label>
            <div className="two-col">
              <label>
                Age
                <input name="age" type="number" min="1" max="120" required />
              </label>
              <label>
                Sex
                <select name="sex" defaultValue="F">
                  <option value="F">Female</option>
                  <option value="M">Male</option>
                  <option value="O">Other</option>
                </select>
              </label>
            </div>
          </>
        )}
        <label>
          Email
          <input name="email" type="email" placeholder="you@example.com" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            minLength={isNew ? 8 : undefined}
            placeholder={isNew ? 'At least 8 characters' : 'Enter your password'}
            required
          />
        </label>
        {isNew && (
          <label className="row">
            <input type="checkbox" required />
            <span>I agree that my check-in responses are stored and shared with my care team.</span>
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>
          {busy ? 'Please wait…' : isNew ? 'Create Patient Account' : 'Sign in'}
        </button>
        <button
          type="button"
          className="ghost"
          onClick={() => {
            setNew(!isNew)
            setError('')
          }}
        >
          {isNew ? 'Already have an account? Sign in' : 'New patient? Register'}
        </button>
      </form>
    </main>
  )
}
