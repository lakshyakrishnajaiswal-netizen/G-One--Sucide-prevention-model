import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { api } from '../api.js'
import { useData, Status } from '../ui.jsx'

const Risk = ({ level }) => <span className={`risk ${level || ''}`}>{level ? `${level[0].toUpperCase()}${level.slice(1)} risk` : 'Not assessed'}</span>
const date = d => d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'
const Table = ({ rows }) => rows.length ? <table><thead><tr><th>Patient</th><th>Age</th><th>Risk level</th><th>Assessed on</th></tr></thead>
  <tbody>{rows.map(p => <tr key={p.patient_id}><td><Link to={`/patients/${p.patient_id}`}>{p.name}</Link></td><td>{p.age}</td><td><Risk level={p.risk_level}/></td><td>{date(p.generated_at)}</td></tr>)}</tbody></table>
  : <p>No patients in this list.</p>

export function Dashboard({ dark }) {
  const { data, error } = useData('/api/patients')
  if (!data) return <Status error={error}/>
  const count = l => data.filter(p => p.risk_level === l).length
  const chart = [['High', 'high'], ['Medium', 'medium'], ['Low', 'low'], ['Not assessed', null]].map(([name, l]) => ({ name, patients: count(l) }))
  const recent = data.filter(p => p.generated_at).sort((a, b) => new Date(b.generated_at) - new Date(a.generated_at)).slice(0, 5)
  return <><h1>Dashboard</h1><p className="small">Decision support only, not a diagnosis.</p>
    <div className="grid">{[['Patients', data.length], ['High risk', count('high')], ['Needs review', data.filter(p => p.needs_review).length], ['Not assessed', count(null)]].map(([t, n]) =>
      <div className="card" key={t}><span>{t}</span><strong>{n}</strong></div>)}</div>
    <div className="card"><h2>Patients by risk level</h2><ResponsiveContainer height={220}><BarChart data={chart}><XAxis dataKey="name" stroke="currentColor"/><YAxis allowDecimals={false} stroke="currentColor"/><Tooltip/><Bar dataKey="patients" fill={dark ? '#8fb8d8' : '#2f5d7c'} radius={[6, 6, 0, 0]}/></BarChart></ResponsiveContainer></div>
    <div className="card"><h2>Needs review</h2><Table rows={data.filter(p => p.needs_review)}/></div>
    <div className="card"><h2>Recent assessments</h2><Table rows={recent}/></div></>
}
export function Patients() {
  const { data, error } = useData('/api/patients')
  const [q, setQ] = useState('')
  if (!data) return <Status error={error}/>
  return <><h1>Patients</h1><input placeholder="Search by name" aria-label="Search by name" value={q} onChange={e => setQ(e.target.value)}/>
    <div className="card"><Table rows={data.filter(p => p.name.toLowerCase().includes(q.toLowerCase()))}/></div></>
}
export function PatientPage() {
  const { id } = useParams(), base = `/api/patients/${id}`
  const main = useData(base), checks = useData(base + '/checkins'), history = useData(base + '/history'), reviews = useData(base + '/reviews')
  const voice = useData(base + '/voice-sessions'), [tab, setTab] = useState('Overview')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const failed = [main, checks, history, reviews].find(x => !x.data)
  if (failed) return <Status error={failed.error}/>
  const { patient, latest } = main.data, r = latest?.assessment
  const refresh = () => [main, history, reviews].forEach(x => x.reload())
  async function run(fn) { setBusy(true); setError(''); try { await fn(); refresh() } catch (e) { setError(e.message) } setBusy(false) }
  function note(e) {
    e.preventDefault(); const form = e.target, body = Object.fromEntries(new FormData(form))
    run(async () => { await api(`/api/reports/${latest.report_id}/review`, body); form.reset() })
  }
  return <><h1>{patient.name}</h1><p>{patient.patient_id}, age {patient.age}, sex {patient.sex}</p>
    <div>{['Overview', 'Voice sessions'].map(t => <button key={t} className={tab === t ? '' : 'ghost'} onClick={() => setTab(t)}>{t}</button>)}</div>
    {tab === 'Voice sessions' ? <div className="card">{!voice.data ? <Status error={voice.error}/> : voice.data.length ? voice.data.map(s => <details key={s.record_id}><summary>{date(s.recorded_at)} ({s.language})</summary>{s.transcript.map((m, i) => <p key={i}><b>{m.speaker}:</b> {m.text}</p>)}</details>) : <p>No sessions yet.</p>}
      <button disabled={!import.meta.env.VITE_VOICE_AGENT_URL} onClick={() => window.open(import.meta.env.VITE_VOICE_AGENT_URL)}>Start voice session</button></div> : <>
    {latest && <Link className="btn ghost" to="report">Printable report</Link>}
    <button disabled={busy} onClick={() => run(() => api(base + '/assess', {}))}>Run assessment</button>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="card"><h2>Latest result</h2>{r ? <><Risk level={r.risk_level}/><p>Assessed on {date(latest.generated_at)}. PHQ-9 score {r.score}.</p>
      <ul>{r.reasons.map(x => <li key={x}>{x}</li>)}</ul>
      <p className="small">Decision support only, not a diagnosis.{r.method === 'demo_rules' && ' Demo scoring rule, not a trained model.'}</p></> : <p>Not assessed yet.</p>}</div>
    <div className="card"><h2>Check-ins</h2>{checks.data.length ? <ul>{[...checks.data].reverse().map(c => <li key={c.checkin_id}>{date(c.created_at)}: mood {c.mood}/5, sleep {c.sleep_hours} h, PHQ-9 {c.phq9.reduce((a, b) => a + b, 0)}{c.note && `. “${c.note}”`}</li>)}</ul> : <p>No check-ins yet.</p>}</div>
    <div className="card"><h2>Assessment history</h2><ul>{[...history.data].reverse().map(h => <li key={h.report_id}>{date(h.generated_at)}: <Risk level={h.assessment.risk_level}/></li>)}</ul></div>
    {latest && <form className="card" onSubmit={note}><h2>Note and next step</h2><label>Note<textarea name="note" required/></label><label>Next step<input name="next_step" required/></label><button disabled={busy}>Save</button>
      <ul>{reviews.data.map((v, i) => <li key={i}>{v.note}. Next: {v.next_step}</li>)}</ul></form>}</>}</>
}
