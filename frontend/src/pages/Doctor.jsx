import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  BarChart, Bar, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api, getPatientNameMap, setSessionPatientName } from '../api.js'
import { fmtTime, label, normalizeSessions } from '../extract.js'
import { useData, Status } from '../ui.jsx'
import PatientProfile from './PatientProfile.jsx'

const VOICE_URL = (import.meta.env.VITE_VOICE_AGENT_URL || '').trim()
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
const PIE_COLORS = { High: '#c94a3d', Medium: '#e0a23b', Low: '#3f7d4f', 'Not assessed': '#8ca0b0' }

const Risk = ({ level }) => <span className={`risk ${level || ''}`}>{level ? `${level[0].toUpperCase()}${level.slice(1)} risk` : 'Not assessed'}</span>
const date = d => d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

const Table = ({ rows, showMeta = false }) => rows.length ? (
  <table>
    <thead>
      <tr>
        <th>Patient</th>
        <th>Age / Sex</th>
        <th>Risk level</th>
        <th>Assessed on</th>
        {showMeta && <th>Status</th>}
      </tr>
    </thead>
    <tbody>
      {rows.map(p => (
        <tr key={p.patient_id}>
          <td><Link to={`/patients/${p.patient_id}`}><b>{p.name}</b></Link> <span className="small">({p.patient_id})</span></td>
          <td>{p.age} · {p.sex}</td>
          <td><Risk level={p.risk_level}/></td>
          <td>{date(p.generated_at)}</td>
          {showMeta && <td>{p.needs_review ? <span className="pill warn">Needs review</span> : <span className="pill">Reviewed</span>}</td>}
        </tr>
      ))}
    </tbody>
  </table>
) : <p className="small">No patients in this list.</p>

export function Dashboard({ dark }) {
  const { data, error } = useData('/api/patients')
  if (!data) return <Status error={error}/>
  const count = l => data.filter(p => p.risk_level === l).length
  const chart = [['High', 'high'], ['Medium', 'medium'], ['Low', 'low'], ['Not assessed', null]].map(([name, l]) => ({
    name,
    patients: count(l),
    color: PIE_COLORS[name],
  }))
  const pieData = chart.filter(x => x.patients > 0)
  const recent = data.filter(p => p.generated_at).sort((a, b) => new Date(b.generated_at) - new Date(a.generated_at)).slice(0, 5)

  return <>
    <div className="page-head">
      <div>
        <h1>Doctor Dashboard</h1>
        <p className="small">All patient records, risk distribution, and clinical decision support (not a standalone diagnosis).</p>
      </div>
      <Link className="btn" to="/patients">+ Add / Manage Patients</Link>
    </div>

    <div className="grid">
      {[['Total Patients', data.length], ['High Risk', count('high')], ['Needs Review', data.filter(p => p.needs_review).length], ['Not Assessed', count(null)]].map(([t, n]) =>
        <div className="card" key={t}><span>{t}</span><strong>{n}</strong></div>
      )}
    </div>

    {/* Patient Details right at the start */}
    <div className="card">
      <h2>All Patient Details</h2>
      <Table rows={data} showMeta />
    </div>

    <div className="two-col">
      <div className="card">
        <h2>Risk Level Share (Pie Chart)</h2>
        {pieData.length ? (
          <ResponsiveContainer height={250}>
            <PieChart>
              <Pie data={pieData} dataKey="patients" nameKey="name" cx="50%" cy="50%" outerRadius={86} label>
                {pieData.map(entry => <Cell key={entry.name} fill={entry.color}/>)}
              </Pie>
              <Tooltip/>
              <Legend/>
            </PieChart>
          </ResponsiveContainer>
        ) : <p className="small">No patient data yet.</p>}
      </div>

      <div className="card">
        <h2>Patients by Risk Level</h2>
        <ResponsiveContainer height={250}>
          <BarChart data={chart}>
            <XAxis dataKey="name" stroke="currentColor"/>
            <YAxis allowDecimals={false} stroke="currentColor"/>
            <Tooltip/>
            <Bar dataKey="patients" name="Patients" fill={dark ? '#8fb8d8' : '#2f5d7c'} radius={[6, 6, 0, 0]}/>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>

    <div className="two-col" style={{ marginTop: 18 }}>
      <div className="card"><h2>Needs Review</h2><Table rows={data.filter(p => p.needs_review)}/></div>
      <div className="card"><h2>Recent Assessments</h2><Table rows={recent}/></div>
    </div>
  </>
}

export function Patients() {
  const go = useNavigate()
  const { data, error, reload } = useData('/api/patients')
  const [q, setQ] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [withScreening, setWithScreening] = useState(true)
  const [mood, setMood] = useState(3)
  const [sleep, setSleep] = useState(7)
  const [phq9, setPhq9] = useState(Array(9).fill(0))
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!data) return <Status error={error}/>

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
      setShowAdd(false)
      reload()
      go(`/patients/${created.patient_id}`)
    } catch (err) {
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <>
    <div className="page-head">
      <div><h1>Patients</h1><p className="small">Select any patient to inspect their ID card, voice check-ins, and risk score.</p></div>
      <button type="button" onClick={() => { setShowAdd(!showAdd); setFormError('') }}>
        {showAdd ? 'Cancel' : '+ Add Patient'}
      </button>
    </div>

    {showAdd && (
      <form className="card" onSubmit={addPatient}>
        <h2>Add Patient</h2>
        <div className="two-col">
          <label>Name<input name="name" placeholder="Full name" required/></label>
          <div className="two-col">
            <label>Age<input name="age" type="number" min="1" max="120" defaultValue="24" required/></label>
            <label>Sex<select name="sex" defaultValue="F"><option value="F">Female</option><option value="M">Male</option><option value="O">Other</option></select></label>
          </div>
        </div>
        <div className="two-col">
          <label>Email<input name="email" type="email" placeholder="patient@example.com" required/></label>
          <label>Password (8+ chars)<input name="password" type="password" minLength={8} placeholder="At least 8 characters" required/></label>
        </div>
        <label className="row">
          <input type="checkbox" checked={withScreening} onChange={e => setWithScreening(e.target.checked)}/>
          Record initial screening &amp; check risk score immediately
        </label>
        {withScreening && (
          <div className="card">
            <h3>Initial Screening (PHQ-9)</h3>
            <div className="two-col">
              <label>Mood (1-5)<select value={mood} onChange={e => setMood(Number(e.target.value))}>{[1, 2, 3, 4, 5].map(v => <option key={v} value={v}>{v} / 5</option>)}</select></label>
              <label>Sleep hours<input type="number" min="0" max="24" step="0.5" value={sleep} onChange={e => setSleep(Number(e.target.value))}/></label>
            </div>
            <label>Note<input name="note" placeholder="Optional note"/></label>
            <div className="phq-grid">
              {PHQ9_QUESTIONS.map((ques, idx) => (
                <label key={ques} className="small">{idx + 1}. {ques}
                  <select value={phq9[idx]} onChange={e => setPhq9(phq9.map((x, j) => j === idx ? Number(e.target.value) : x))}>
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

    <input placeholder="Search by name" aria-label="Search by name" value={q} onChange={e => setQ(e.target.value)}/>
    <div className="card"><Table rows={data.filter(p => p.name.toLowerCase().includes(q.toLowerCase()))} showMeta/></div>
  </>
}

export function PatientPage() {
  const { id } = useParams(), base = `/api/patients/${id}`
  const main = useData(base), checks = useData(base + '/checkins'), history = useData(base + '/history'), reviews = useData(base + '/reviews')
  const voice = useData(base + '/voice-sessions'), allSessions = useData('/api/sessions')
  const [tab, setTab] = useState('Overview'), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [showCheckin, setShowCheckin] = useState(false), [mood, setMood] = useState(3), [sleep, setSleep] = useState(7), [phq9, setPhq9] = useState(Array(9).fill(0))
  const [patientNames, setPatientNames] = useState(() => getPatientNameMap())
  const [selectedSessionId, setSelectedSessionId] = useState('')

  const failed = [main, checks, history, reviews].find(x => !x.data)
  if (failed) return <Status error={failed.error}/>
  const { patient, latest } = main.data, r = latest?.assessment
  const refresh = () => [main, checks, history, reviews, voice, allSessions].forEach(x => x.reload())
  async function run(fn) { setBusy(true); setError(''); try { await fn(); refresh() } catch (e) { setError(e.message) } setBusy(false) }

  function note(e) {
    e.preventDefault(); const form = e.target, body = Object.fromEntries(new FormData(form))
    run(async () => { await api(`/api/reports/${latest.report_id}/review`, body); form.reset() })
  }

  function submitScreening(e) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target))
    run(async () => {
      await api(`${base}/checkins`, { mood: Number(mood), sleep_hours: Number(sleep), note: (f.note || '').trim(), phq9: phq9.map(Number) })
      await api(`${base}/assess`, {})
      setShowCheckin(false)
    })
  }

  const supabaseSessions = normalizeSessions(allSessions.data?.sessions || [])
  const patientSessions = supabaseSessions.filter(s =>
    s.patient_id === patient.patient_id || patientNames[s.session_id] === patient.name || s.patient_name === patient.name
  )
  const activeSession = patientSessions.find(s => s.session_id === selectedSessionId) || patientSessions[0]

  return <>
    <div className="page-head">
      <div><h1>{patient.name}</h1><p className="small">{patient.patient_id} · Age {patient.age} · Sex {patient.sex}</p></div>
      <div className="head-actions">
        {latest && <Link className="btn ghost" to="report">Printable report</Link>}
        <button type="button" className="ghost" onClick={() => setShowCheckin(!showCheckin)}>{showCheckin ? 'Close screening' : 'New screening & risk check'}</button>
        <button disabled={busy} onClick={() => run(() => api(base + '/assess', {}))}>Run assessment</button>
      </div>
    </div>

    <div>{['Overview', 'Voice sessions'].map(t => <button key={t} className={tab === t ? '' : 'ghost'} onClick={() => setTab(t)}>{t}{t === 'Voice sessions' ? ` (${patientSessions.length})` : ''}</button>)}</div>

    {tab === 'Voice sessions' ? <div className="card">
      <div className="page-head">
        <h2>{patient.name} — Voice Sessions</h2>
        <div>
          {VOICE_URL && <button type="button" onClick={() => window.open(`${VOICE_URL}?patient_id=${encodeURIComponent(patient.patient_id)}&patient_name=${encodeURIComponent(patient.name)}`, '_blank', 'noopener,noreferrer')}>Start voice session</button>}
          <button type="button" className="ghost" onClick={() => allSessions.reload()}>Refresh</button>
        </div>
      </div>
      {voice.data?.length ? voice.data.map(s => <details key={s.record_id}><summary>{date(s.recorded_at)} ({s.language})</summary>{s.transcript.map((m, i) => <p key={i}><b>{m.speaker}:</b> {m.text}</p>)}</details>) : null}
      {activeSession ? <PatientProfile
        session={activeSession}
        sessions={patientSessions}
        selectedId={activeSession.session_id}
        onSelect={setSelectedSessionId}
        patientNames={{ ...patientNames, [activeSession.session_id]: patient.name }}
        onAssignName={(sid, name) => setPatientNames({ ...setSessionPatientName(sid, name) })}
        patientList={[patient]}
      /> : <p className="small">No voice check-ins assigned to {patient.name} yet. Visit <Link to="/voice-sessions">Voice Check-ins</Link> to assign unassigned calls or start a new call above.</p>}
    </div> : <>
    {error && <p className="error" role="alert">{error}</p>}
    {showCheckin && <form className="card" onSubmit={submitScreening}><h2>Record screening &amp; check risk score</h2>
      <div className="two-col">
        <label>Mood (1-5)<select value={mood} onChange={e => setMood(Number(e.target.value))}>{[1, 2, 3, 4, 5].map(v => <option key={v} value={v}>{v} / 5</option>)}</select></label>
        <label>Sleep hours<input type="number" min="0" max="24" step="0.5" value={sleep} onChange={e => setSleep(Number(e.target.value))}/></label>
      </div>
      <label>Note<input name="note" placeholder="Optional note"/></label>
      <div className="phq-grid">{PHQ9_QUESTIONS.map((ques, idx) => <label key={ques} className="small">{idx + 1}. {ques}<select value={phq9[idx]} onChange={e => setPhq9(phq9.map((x, j) => j === idx ? Number(e.target.value) : x))}>{PHQ9_OPTIONS.map((opt, val) => <option key={opt} value={val}>{opt}</option>)}</select></label>)}</div>
      <button disabled={busy}>Save &amp; calculate risk score</button>
    </form>}

    <div className="card"><h2>Latest result</h2>{r ? <><Risk level={r.risk_level}/><p>Assessed on {date(latest.generated_at)}. PHQ-9 score {r.score}.</p>
      <ul>{r.reasons.map(x => <li key={x}>{x}</li>)}</ul>
      <p className="small">Decision support only, not a diagnosis.{r.method === 'demo_rules' && ' Demo scoring rule, not a trained model.'}</p></> : <p>Not assessed yet.</p>}</div>

    <div className="two-col">
      <div className="card"><h2>Check-ins</h2>{checks.data.length ? <ul>{[...checks.data].reverse().map(c => <li key={c.checkin_id}>{date(c.created_at)}: mood {c.mood}/5, sleep {c.sleep_hours} h, PHQ-9 {c.phq9.reduce((a, b) => a + b, 0)}{c.note && `. “${c.note}”`}</li>)}</ul> : <p>No check-ins yet.</p>}</div>
      <div className="card"><h2>Assessment history</h2><ul>{[...history.data].reverse().map(h => <li key={h.report_id}>{date(h.generated_at)}: <Risk level={h.assessment.risk_level}/></li>)}</ul></div>
    </div>

    {latest && <form className="card" onSubmit={note}><h2>Note and next step</h2><label>Note<textarea name="note" required/></label><label>Next step<input name="next_step" required/></label><button disabled={busy}>Save</button>
      <ul>{reviews.data.map((v, i) => <li key={i}>{v.note}. Next: {v.next_step}</li>)}</ul></form>}</>}</>
}

export function VoiceCheckins() {
  const { data: sessionsPayload, error, reload } = useData('/api/sessions')
  const { data: patientsData } = useData('/api/patients')
  const [selectedPatient, setSelectedPatient] = useState('ALL')
  const [selectedId, setSelectedId] = useState('')
  const [patientNames, setPatientNames] = useState(() => getPatientNameMap())

  if (!sessionsPayload) return <Status error={error}/>
  const sessions = normalizeSessions(sessionsPayload.sessions || [])
  const patients = patientsData || []

  const ownerOf = s => patientNames[s.session_id] || s.patient_name || s.patient?.name || patients.find(p => p.patient_id === s.patient_id)?.name || ''
  const unassigned = sessions.filter(s => !ownerOf(s))
  const byPatient = patients.map(p => ({
    patient: p,
    list: sessions.filter(s => ownerOf(s) === p.name),
  }))

  const filtered = selectedPatient === 'ALL'
    ? sessions
    : selectedPatient === 'UNASSIGNED'
      ? unassigned
      : sessions.filter(s => ownerOf(s) === selectedPatient)

  const active = filtered.find(s => s.session_id === selectedId) || filtered[0]

  return <>
    <div className="page-head noprint">
      <div><h1>Patient-Wise Voice Check-ins</h1><p className="small">Browse voice calls grouped by patient, assign unassigned calls, and review transcripts.</p></div>
      <div className="head-actions">
        {VOICE_URL && <button type="button" onClick={() => window.open(VOICE_URL, '_blank', 'noopener,noreferrer')}>Start Voice Call with Simran</button>}
        <button type="button" className="ghost" onClick={reload}>Refresh</button>
      </div>
    </div>

    <div className="split-layout">
      <aside className="patient-sidebar noprint">
        <h3>Filter by Patient</h3>
        <button
          type="button"
          className={`patient-tab ${selectedPatient === 'ALL' ? 'active' : ''}`}
          onClick={() => { setSelectedPatient('ALL'); setSelectedId('') }}
        >
          <span>All Calls</span><span className="pill">{sessions.length}</span>
        </button>
        {byPatient.map(({ patient, list }) => (
          <button
            key={patient.patient_id}
            type="button"
            className={`patient-tab ${selectedPatient === patient.name ? 'active' : ''}`}
            onClick={() => { setSelectedPatient(patient.name); setSelectedId('') }}
          >
            <span>{patient.name}</span><span className="pill">{list.length}</span>
          </button>
        ))}
        <button
          type="button"
          className={`patient-tab ${selectedPatient === 'UNASSIGNED' ? 'active' : ''}`}
          onClick={() => { setSelectedPatient('UNASSIGNED'); setSelectedId('') }}
        >
          <span>Unassigned Calls</span><span className="pill">{unassigned.length}</span>
        </button>
      </aside>

      <div>
        {active ? (
          <PatientProfile
            session={active}
            sessions={filtered}
            selectedId={active.session_id}
            onSelect={setSelectedId}
            patientNames={patientNames}
            onAssignName={(sid, name) => setPatientNames({ ...setSessionPatientName(sid, name) })}
            patientList={patients}
          />
        ) : (
          <div className="card">No voice check-ins recorded for {selectedPatient === 'UNASSIGNED' ? 'Unassigned Calls' : selectedPatient} yet.</div>
        )}
      </div>
    </div>
  </>
}
