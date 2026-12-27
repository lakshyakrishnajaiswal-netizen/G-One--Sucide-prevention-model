import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { fmtTime, label } from '../extract.js'
import PatientProfile from './PatientProfile.jsx'

const PHQ9_QUESTIONS = [
  'Little interest or pleasure in doing things',
  'Feeling down, depressed, or hopeless',
  'Trouble falling or staying asleep, or sleeping too much',
  'Feeling tired or having little energy',
  'Poor appetite or overeating',
  'Feeling bad about yourself or letting family down',
  'Trouble concentrating on things',
  'Moving/speaking slowly or being noticeably restless',
  'Thoughts that you would be better off dead or hurting yourself',
]
const PHQ9_OPTIONS = ['Not at all (0)', 'Several days (1)', 'More than half (2)', 'Nearly every day (3)']
const VOICE_URL = (import.meta.env.VITE_VOICE_AGENT_URL || '').trim()

const RiskBadge = ({ level }) => (
  <span className={`risk ${level || ''}`}>{level ? `${label(level)} risk` : 'Not assessed'}</span>
)

export function PatientsList({ patients, loading, error, onReload }) {
  const go = useNavigate()
  const [query, setQuery] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [withScreening, setWithScreening] = useState(true)
  const [mood, setMood] = useState(3)
  const [sleep, setSleep] = useState(7)
  const [phq9, setPhq9] = useState(Array(9).fill(0))
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  async function addPatient(e) {
    e.preventDefault()
    setFormError('')
    setBusy(true)
    const f = Object.fromEntries(new FormData(e.target))
    try {
      const created = await api('/api/auth/register', {
        name: (f.name || '').trim(),
        age: Number(f.age),
        sex: f.sex,
        email: (f.email || '').trim(),
        password: f.password,
        consent: true,
      })
      if (withScreening) {
        await api(`/api/patients/${created.patient_id}/checkins`, {
          mood: Number(mood),
          sleep_hours: Number(sleep),
          note: (f.note || '').trim(),
          phq9: phq9.map(Number),
        })
        await api(`/api/patients/${created.patient_id}/assess`, {})
      }
      await onReload()
      setShowAdd(false)
      go(`/patients/${created.patient_id}`)
    } catch (err) {
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const filtered = patients.filter(
    p =>
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      p.patient_id.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Patients</h1>
          <p className="small">Add patients, check their risk scores, and review screenings.</p>
        </div>
        <button type="button" onClick={() => { setShowAdd(!showAdd); setFormError('') }}>
          {showAdd ? 'Cancel' : '+ Add Patient'}
        </button>
      </div>

      {showAdd && (
        <form className="card" onSubmit={addPatient}>
          <h2>Add New Patient</h2>
          <div className="two-col">
            <label>
              Patient Name
              <input name="name" placeholder="Full name" required />
            </label>
            <div className="two-col">
              <label>
                Age
                <input name="age" type="number" min="1" max="120" defaultValue="24" required />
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
          </div>
          <div className="two-col">
            <label>
              Email
              <input name="email" type="email" placeholder="patient@example.com" required />
            </label>
            <label>
              Password (8+ characters)
              <input name="password" type="password" minLength={8} placeholder="At least 8 characters" required />
            </label>
          </div>

          <label className="row">
            <input type="checkbox" checked={withScreening} onChange={e => setWithScreening(e.target.checked)} />
            <span>Record initial screening &amp; calculate Risk Score immediately</span>
          </label>

          {withScreening && (
            <div className="card" style={{ marginTop: 10 }}>
              <h3>Initial Screening (PHQ-9)</h3>
              <div className="two-col">
                <label>
                  Mood (1 = Very Low, 5 = Great)
                  <select value={mood} onChange={e => setMood(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5].map(v => <option key={v} value={v}>{v} / 5</option>)}
                  </select>
                </label>
                <label>
                  Hours of sleep last night
                  <input type="number" min="0" max="24" step="0.5" value={sleep} onChange={e => setSleep(Number(e.target.value))} />
                </label>
              </div>
              <label>
                Clinical Note
                <input name="note" placeholder="Optional intake note" />
              </label>
              <div className="phq-grid">
                {PHQ9_QUESTIONS.map((q, idx) => (
                  <label key={q} className="small">
                    {idx + 1}. {q}
                    <select value={phq9[idx]} onChange={e => setPhq9(phq9.map((x, j) => (j === idx ? Number(e.target.value) : x)))}>
                      {PHQ9_OPTIONS.map((opt, val) => <option key={opt} value={val}>{opt}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}

          {formError && <p className="error" role="alert">{formError}</p>}
          <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Patient'}</button>
        </form>
      )}

      <div className="grid">
        <div className="card"><span>Total Patients</span><strong>{patients.length}</strong></div>
        <div className="card"><span>High Risk</span><strong>{patients.filter(p => p.risk_level === 'high').length}</strong></div>
        <div className="card"><span>Medium Risk</span><strong>{patients.filter(p => p.risk_level === 'medium').length}</strong></div>
        <div className="card"><span>Needs Review</span><strong>{patients.filter(p => p.needs_review).length}</strong></div>
      </div>

      <div className="card">
        <input
          placeholder="Search patient by name or ID…"
          aria-label="Search patient"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        {error && <p className="error" role="alert">{error}</p>}
        {loading ? (
          <p>Loading patients…</p>
        ) : filtered.length ? (
          <table style={{ marginTop: 12 }}>
            <thead>
              <tr><th>Patient Name</th><th>Age / Sex</th><th>Risk Level</th><th>Assessed Date &amp; Time</th><th>Status</th></tr>
            </thead>
            <tbody>
              {filtered.map(p => (
                <tr key={p.patient_id}>
                  <td><Link to={`/patients/${p.patient_id}`}><b>{p.name}</b></Link> <span className="small">({p.patient_id})</span></td>
                  <td>{p.age} · {p.sex}</td>
                  <td><RiskBadge level={p.risk_level} /></td>
                  <td>{fmtTime(p.generated_at)}</td>
                  <td>{p.needs_review ? <span className="pill warn">Needs review</span> : <span className="pill">Reviewed</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="small" style={{ marginTop: 12 }}>No patients found.</p>
        )}
      </div>
    </>
  )
}

export function DoctorPatientDetail() {
  const { id } = useParams()
  const [detail, setDetail] = useState(null)
  const [checkins, setCheckins] = useState([])
  const [history, setHistory] = useState([])
  const [reviews, setReviews] = useState([])
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showCheckin, setShowCheckin] = useState(false)
  const [mood, setMood] = useState(3)
  const [sleep, setSleep] = useState(7)
  const [phq9, setPhq9] = useState(Array(9).fill(0))

  const load = useCallback(async () => {
    setError('')
    try {
      const [d, c, h, r] = await Promise.all([
        api(`/api/patients/${id}`),
        api(`/api/patients/${id}/checkins`),
        api(`/api/patients/${id}/history`),
        api(`/api/patients/${id}/reviews`),
      ])
      setDetail(d)
      setCheckins(c)
      setHistory(h)
      setReviews(r)
    } catch (err) {
      setError(err.message)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  async function recalculateRisk() {
    setBusy(true)
    setActionError('')
    try {
      await api(`/api/patients/${id}/assess`, {})
      await load()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function submitScreening(e) {
    e.preventDefault()
    setBusy(true)
    setActionError('')
    const f = Object.fromEntries(new FormData(e.target))
    try {
      await api(`/api/patients/${id}/checkins`, {
        mood: Number(mood),
        sleep_hours: Number(sleep),
        note: (f.note || '').trim(),
        phq9: phq9.map(Number),
      })
      await api(`/api/patients/${id}/assess`, {})
      setShowCheckin(false)
      await load()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function submitReview(e) {
    e.preventDefault()
    if (!detail?.latest) return
    setBusy(true)
    setActionError('')
    const form = e.target
    const body = Object.fromEntries(new FormData(form))
    try {
      await api(`/api/reports/${detail.latest.report_id}/review`, body)
      form.reset()
      await load()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (error) return <p className="error" role="alert">{error}</p>
  if (!detail) return <p>Loading patient profile…</p>

  const { patient, latest } = detail
  const a = latest?.assessment

  return (
    <>
      <div className="page-head">
        <Link className="btn ghost" to="/">← Back to Patients</Link>
        <div className="head-actions">
          <button type="button" className="ghost" onClick={() => setShowCheckin(!showCheckin)}>
            {showCheckin ? 'Close Screening Form' : 'New Screening & Risk Check'}
          </button>
          <button type="button" disabled={busy} onClick={recalculateRisk}>
            {busy ? 'Checking…' : 'Check Risk Score'}
          </button>
        </div>
      </div>

      {/* Patient ID Card */}
      <section className="card id-card">
        <div className="id-top">
          <div className="id-identity">
            <div className="avatar" aria-hidden="true">{patient.name[0]?.toUpperCase()}</div>
            <div>
              <div className="eyebrow">PATIENT ID CARD · {patient.patient_id}</div>
              <h2>{patient.name}</h2>
              <p className="small">Age {patient.age} · Sex {patient.sex}</p>
            </div>
          </div>
          <div className="badges">
            <RiskBadge level={a?.risk_level} />
          </div>
        </div>

        <div className="id-kpis">
          <div className="kpi"><span>PHQ-9 Risk Score</span><strong>{a?.score != null ? `${a.score} / 27` : '—'}</strong></div>
          <div className="kpi"><span>Risk Level</span><strong>{a ? label(a.risk_level) : 'Not assessed'}</strong></div>
          <div className="kpi"><span>Assessed Date &amp; Time</span><strong>{latest ? fmtTime(latest.generated_at) : '—'}</strong></div>
          <div className="kpi"><span>Check-ins Recorded</span><strong>{checkins.length}</strong></div>
        </div>

        {a?.reasons?.length ? (
          <>
            <h3>Risk Reasons</h3>
            <ul>{a.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
          </>
        ) : (
          <p className="small">No screening assessment yet. Click <b>New Screening &amp; Risk Check</b> to calculate the risk score.</p>
        )}
      </section>

      {actionError && <p className="error" role="alert">{actionError}</p>}

      {showCheckin && (
        <form className="card" onSubmit={submitScreening}>
          <h2>Record Screening &amp; Calculate Risk Score</h2>
          <div className="two-col">
            <label>
              Mood (1 = Very Low, 5 = Great)
              <select value={mood} onChange={e => setMood(Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map(v => <option key={v} value={v}>{v} / 5</option>)}
              </select>
            </label>
            <label>
              Hours of sleep last night
              <input type="number" min="0" max="24" step="0.5" value={sleep} onChange={e => setSleep(Number(e.target.value))} />
            </label>
          </div>
          <label>
            Note
            <input name="note" placeholder="Optional note" />
          </label>
          <div className="phq-grid">
            {PHQ9_QUESTIONS.map((q, idx) => (
              <label key={q} className="small">
                {idx + 1}. {q}
                <select value={phq9[idx]} onChange={e => setPhq9(phq9.map((x, j) => (j === idx ? Number(e.target.value) : x)))}>
                  {PHQ9_OPTIONS.map((opt, val) => <option key={opt} value={val}>{opt}</option>)}
                </select>
              </label>
            ))}
          </div>
          <button type="submit" disabled={busy}>{busy ? 'Calculating…' : 'Save & Calculate Risk Score'}</button>
        </form>
      )}

      <div className="card">
        <h2>Voice Agent (Simran)</h2>
        {VOICE_URL ? (
          <>
            <p className="small">Start a live check-in call for {patient.name}. Completed calls saved in Supabase appear in Voice Check-ins.</p>
            <button
              type="button"
              onClick={() => window.open(`${VOICE_URL}?patient_id=${encodeURIComponent(patient.patient_id)}&patient_name=${encodeURIComponent(patient.name)}`, '_blank')}
            >
              Start Voice Call with Simran
            </button>
          </>
        ) : (
          <p className="small">
            Voice Agent link not configured yet. To launch calls directly from here, set <code>VITE_VOICE_AGENT_URL</code> in <code>frontend/.env</code>. Calls recorded by your Voice Agent in Supabase automatically show up under <Link to="/voice-sessions">Voice Check-ins</Link>.
          </p>
        )}
      </div>

      <div className="two-col">
        <div className="card">
          <h2>Check-in History</h2>
          {checkins.length ? (
            <ul>
              {checkins.map(c => (
                <li key={c.checkin_id}>
                  <b>{fmtTime(c.created_at)}</b> — Mood {c.mood}/5, Sleep {c.sleep_hours}h, PHQ-9 {c.phq9.reduce((x, y) => x + y, 0)}
                  {c.note ? ` · “${c.note}”` : ''}
                </li>
              ))}
            </ul>
          ) : <p className="small">No check-ins recorded yet.</p>}
        </div>

        <div className="card">
          <h2>Assessment History</h2>
          {history.length ? (
            <ul>
              {history.map(h => (
                <li key={h.report_id}>
                  <b>{fmtTime(h.generated_at)}</b> — <RiskBadge level={h.assessment.risk_level} /> (Score: {h.assessment.score ?? '—'})
                </li>
              ))}
            </ul>
          ) : <p className="small">No assessments yet.</p>}
        </div>
      </div>

      {latest && (
        <form className="card" onSubmit={submitReview}>
          <h2>Doctor Review &amp; Next Step</h2>
          <div className="two-col">
            <label>
              Clinical Note
              <textarea name="note" rows="2" required />
            </label>
            <label>
              Recommended Next Step
              <input name="next_step" placeholder="e.g. Follow up within 24 hours" required />
            </label>
          </div>
          <button type="submit" disabled={busy}>Save Review</button>
          {!!reviews.length && (
            <ul style={{ marginTop: 12 }}>
              {reviews.map((v, i) => (
                <li key={i}><b>{fmtTime(v.reviewed_at)}:</b> {v.note} — Next: {v.next_step}</li>
              ))}
            </ul>
          )}
        </form>
      )}
    </>
  )
}

export function VoiceSessionsView({
  sessions,
  selectedId,
  onSelect,
  patientNames,
  onAssignName,
  patientList,
  onRefresh,
  syncing,
}) {
  const active = sessions.find(s => s.session_id === selectedId) || sessions[0]
  return (
    <>
      <div className="page-head noprint">
        <span className="small">Showing {sessions.length} recorded voice check-in{sessions.length === 1 ? '' : 's'}</span>
        <div className="head-actions">
          {VOICE_URL && (
            <button type="button" onClick={() => window.open(VOICE_URL, '_blank', 'noopener,noreferrer')}>
              Start Voice Call with Simran
            </button>
          )}
          <button type="button" className="ghost" onClick={onRefresh} disabled={syncing}>
            {syncing ? 'Refreshing…' : 'Refresh Check-ins'}
          </button>
        </div>
      </div>
      {active ? (
        <PatientProfile
          session={active}
          sessions={sessions}
          selectedId={active.session_id}
          onSelect={onSelect}
          patientNames={patientNames}
          onAssignName={onAssignName}
          patientList={patientList}
        />
      ) : (
        <div className="card">No voice check-in records found yet.</div>
      )}
    </>
  )
}
