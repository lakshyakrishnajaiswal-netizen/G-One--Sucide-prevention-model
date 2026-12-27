import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, getUser } from '../api.js'
import { fmtTime } from '../extract.js'

const QUESTIONS = [
  'Little interest or pleasure in doing things',
  'Feeling down, depressed, or hopeless',
  'Trouble falling or staying asleep, or sleeping too much',
  'Feeling tired or having little energy',
  'Poor appetite or overeating',
  'Feeling bad about yourself, or that you are a failure or have let yourself or your family down',
  'Trouble concentrating on things, such as reading or watching television',
  'Moving or speaking so slowly that other people could have noticed, or being so restless that you move around a lot more than usual',
  'Thoughts that you would be better off dead, or of hurting yourself in some way',
]
const ANSWERS = ['Not at all', 'Several days', 'More than half the days', 'Nearly every day']
const VOICE_URL = (import.meta.env.VITE_VOICE_AGENT_URL || '').trim()

export const HelpBanner = () => (
  <div className="card help">
    <h2>You don’t have to handle this alone</h2>
    <p>Call Tele-MANAS on <a href="tel:14416">14416</a> (free, 24x7) to talk to someone.</p>
    <p>In an emergency, call <a href="tel:112">112</a>.</p>
  </div>
)

export function PatientHome() {
  const user = getUser()
  const [profile, setProfile] = useState(null)
  const [checkins, setCheckins] = useState([])
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const [me, chks] = await Promise.all([api('/api/me'), api('/api/me/checkins')])
      setProfile(me)
      setCheckins(chks)
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const last = checkins[0]

  return (
    <>
      <h1>Welcome, {profile?.name || user?.name}</h1>
      {error && <p className="error" role="alert">{error}</p>}

      <section className="card id-card">
        <div className="id-top">
          <div className="id-identity">
            <div className="avatar" aria-hidden="true">{(profile?.name || user?.name || 'P')[0]?.toUpperCase()}</div>
            <div>
              <div className="eyebrow">PATIENT ID CARD · {profile?.patient_id || user?.patient_id}</div>
              <h2>{profile?.name || user?.name}</h2>
              <p className="small">
                {profile ? `Age ${profile.age} · Sex ${profile.sex}` : 'Loading profile…'}
                {last ? ` · Last check-in: ${fmtTime(last.created_at)}` : ''}
              </p>
            </div>
          </div>
          <Link className="btn" to="/checkin">New Check-in</Link>
        </div>

        <div className="id-kpis">
          <div className="kpi"><span>Total Check-ins</span><strong>{checkins.length}</strong></div>
          <div className="kpi"><span>Latest Mood</span><strong>{last ? `${last.mood} / 5` : '—'}</strong></div>
          <div className="kpi"><span>Latest Sleep</span><strong>{last ? `${last.sleep_hours} h` : '—'}</strong></div>
          <div className="kpi"><span>Latest Date &amp; Time</span><strong>{last ? fmtTime(last.created_at) : '—'}</strong></div>
        </div>
      </section>

      <div className="card">
        <h2>Talk with Voice Agent (Simran)</h2>
        {VOICE_URL ? (
          <>
            <p className="small">Have a friendly voice check-in with Simran. Your care team can review the summary afterwards.</p>
            <button
              type="button"
              onClick={() => window.open(`${VOICE_URL}?patient_id=${encodeURIComponent(user?.patient_id || '')}&patient_name=${encodeURIComponent(user?.name || '')}`, '_blank')}
            >
              Start Voice Call with Simran
            </button>
          </>
        ) : (
          <p className="small">
            Start your Voice Agent session externally, or configure <code>VITE_VOICE_AGENT_URL</code> in <code>frontend/.env</code> to launch calls directly from this button.
          </p>
        )}
      </div>

      <div className="card">
        <h2>My Check-in History</h2>
        {checkins.length ? (
          <ul>
            {checkins.map(c => (
              <li key={c.checkin_id}>
                <b>{fmtTime(c.created_at)}</b> — Mood {c.mood}/5, Slept {c.sleep_hours}h
                {c.note ? ` · “${c.note}”` : ''}
              </li>
            ))}
          </ul>
        ) : (
          <p className="small">No check-ins yet. Click <b>New Check-in</b> above to begin.</p>
        )}
      </div>
    </>
  )
}

export function PatientCheckIn() {
  const [mood, setMood] = useState(0)
  const [phq9, setPhq9] = useState(Array(9).fill(null))
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!mood || phq9.includes(null)) {
      return setError('Please pick a mood and answer all nine questions.')
    }
    setBusy(true)
    const f = new FormData(e.target)
    try {
      const saved = await api('/api/me/checkins', {
        mood,
        sleep_hours: Number(f.get('sleep')),
        note: String(f.get('note') || ''),
        phq9,
      })
      setResult(saved)
    } catch (err) {
      setError(`${err.message} Your check-in was not saved.`)
    } finally {
      setBusy(false)
    }
  }

  if (result) {
    return (
      <>
        {result.show_help && <HelpBanner />}
        <div className="card">
          <h1>Thank you for checking in</h1>
          <p className="small">Saved at {fmtTime(result.created_at)}. Your care team can now review your check-in.</p>
          <Link className="btn" to="/">Back to My Profile</Link>
        </div>
      </>
    )
  }

  return (
    <form className="card" onSubmit={submit}>
      <h1>Today’s Check-in</h1>
      <fieldset>
        <legend>How is your mood?</legend>
        <div className="chips">
          {['Very low', 'Low', 'Okay', 'Good', 'Great'].map((t, i) => (
            <button
              type="button"
              key={t}
              className={mood === i + 1 ? 'on' : ''}
              onClick={() => setMood(i + 1)}
            >
              {t}
            </button>
          ))}
        </div>
      </fieldset>

      <label>
        Hours of sleep last night
        <input name="sleep" type="number" min="0" max="24" step="0.5" required />
      </label>
      <label>
        Anything you want to note?
        <textarea name="note" rows="3" />
      </label>

      <h2>Over the last 2 weeks, how often have you been bothered by:</h2>
      {QUESTIONS.map((q, i) => (
        <fieldset key={q}>
          <legend>{q}</legend>
          <div className="chips">
            {ANSWERS.map((t, v) => (
              <button
                type="button"
                key={t}
                className={phq9[i] === v ? 'on' : ''}
                onClick={() => setPhq9(phq9.map((x, j) => (j === i ? v : x)))}
              >
                {t}
              </button>
            ))}
          </div>
        </fieldset>
      ))}

      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Check-in'}</button>
    </form>
  )
}
