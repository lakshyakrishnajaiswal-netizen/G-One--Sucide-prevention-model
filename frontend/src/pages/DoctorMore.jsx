import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api, getPatientNameMap } from '../api.js'
import { computeAnalytics, fmtDuration, fmtTime, label, normalizeSessions, pct } from '../extract.js'
import { useData, Status } from '../ui.jsx'

const PIE_COLORS = { low: '#3f7d4f', medium: '#e0a23b', high: '#c94a3d', not_assessed: '#8ca0b0' }

export function Analytics({ dark }) {
  const a = useData('/api/analytics'), m = useData('/api/model-metrics'), vs = useData('/api/sessions'), pts = useData('/api/patients')
  const [selectedPid, setSelectedPid] = useState('ALL')
  const [patientChecks, setPatientChecks] = useState([])
  const [patientHistory, setPatientHistory] = useState([])

  useEffect(() => {
    if (selectedPid === 'ALL') {
      setPatientChecks([])
      setPatientHistory([])
      return
    }
    Promise.all([
      api(`/api/patients/${selectedPid}/checkins`),
      api(`/api/patients/${selectedPid}/history`),
    ]).then(([c, h]) => {
      setPatientChecks(c)
      setPatientHistory(h)
    }).catch(() => {})
  }, [selectedPid])

  if (!a.data) return <Status error={a.error}/>
  const x = m.data
  const patients = pts.data || []
  const sessions = normalizeSessions(vs.data?.sessions || [])
  const nameMap = getPatientNameMap()

  const selectedPatient = patients.find(p => p.patient_id === selectedPid)
  const filteredSessions = selectedPid === 'ALL'
    ? sessions
    : sessions.filter(s =>
        s.patient_id === selectedPid ||
        (selectedPatient && (nameMap[s.session_id] === selectedPatient.name || s.patient_name === selectedPatient.name))
      )

  const voiceStats = filteredSessions.length ? computeAnalytics(filteredSessions) : null
  const primary = dark ? '#8fb8d8' : '#2f5d7c'
  const secondary = dark ? '#8fc3b0' : '#3f7d4f'
  const tertiary = dark ? '#f4c34f' : '#c77d0a'

  const riskPie = Object.entries(a.data.by_risk_level)
    .map(([k, v]) => ({ name: label(k), value: v, color: PIE_COLORS[k] || '#8ca0b0' }))
    .filter(item => item.value > 0)

  const sessionChart = filteredSessions.map((s, idx) => ({
    name: nameMap[s.session_id] || s.patient_name || s.patient?.name || `Call #${idx + 1}`,
    riskPct: Math.round((s.risk_report?.risk_level_score ?? s.risk_level_score ?? 0) * 100),
    confidencePct: Math.round((s.risk_report?.confidence ?? 0) * 100),
  }))

  const moodChartData = selectedPid === 'ALL'
    ? a.data.mood_trend.map(d => ({ label: d.date, mood: d.average_mood }))
    : patientChecks.map(c => ({
        label: new Date(c.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
        mood: c.mood,
        sleep: c.sleep_hours,
      }))

  return <>
    <div className="page-head">
      <div>
        <h1>Clinical &amp; Patient Analytics</h1>
        <p className="small">Overview of all patients first, followed by patient-wise mood, screening, and voice check-in trends.</p>
      </div>
      <div className="head-actions">
        <label style={{ margin: 0 }}>
          <select aria-label="Filter analytics by patient" value={selectedPid} onChange={e => setSelectedPid(e.target.value)}>
            <option value="ALL">All Patients ({patients.length})</option>
            {patients.map(p => <option key={p.patient_id} value={p.patient_id}>{p.name} ({p.patient_id})</option>)}
          </select>
        </label>
      </div>
    </div>

    {/* All Patients Summary at the start */}
    <div className="grid">
      <div className="card"><span>All Patients</span><strong>{a.data.total_patients}</strong></div>
      <div className="card"><span>Total Assessments</span><strong>{a.data.total_assessments}</strong></div>
      <div className="card"><span>High Risk Patients</span><strong>{a.data.by_risk_level.high}</strong></div>
      <div className="card"><span>Voice Check-ins</span><strong>{sessions.length}</strong></div>
    </div>

    <div className="two-col" style={{ marginTop: 18 }}>
      <div className="card">
        <h2>All Patients Risk Breakdown (Pie Chart)</h2>
        {riskPie.length ? (
          <ResponsiveContainer height={250}>
            <PieChart>
              <Pie data={riskPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={86} label>
                {riskPie.map(entry => <Cell key={entry.name} fill={entry.color}/>)}
              </Pie>
              <Tooltip/>
              <Legend/>
            </PieChart>
          </ResponsiveContainer>
        ) : <p className="small">No patient assessments yet.</p>}
      </div>

      <div className="card">
        <h2>All Patients Roster Summary</h2>
        {patients.length ? (
          <table>
            <thead><tr><th>Name</th><th>Age</th><th>Risk Level</th><th>Last Assessed</th></tr></thead>
            <tbody>
              {patients.map(p => (
                <tr key={p.patient_id}>
                  <td><Link to={`/patients/${p.patient_id}`}><b>{p.name}</b></Link></td>
                  <td>{p.age}</td>
                  <td><span className={`risk ${p.risk_level || ''}`}>{p.risk_level ? `${label(p.risk_level)} risk` : 'Not assessed'}</span></td>
                  <td>{fmtTime(p.generated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="small">Loading patients…</p>}
      </div>
    </div>

    {/* Patient-wise section */}
    <h2 style={{ marginTop: 28 }}>
      {selectedPatient ? `${selectedPatient.name} — Patient Analytics` : 'Overall Mood & Voice Analytics'}
    </h2>

    <div className="two-col">
      <div className="card">
        <h2>{selectedPatient ? `${selectedPatient.name}'s Mood & Sleep Trend` : 'Average Mood Trend (1 to 5)'}</h2>
        {moodChartData.length ? (
          <ResponsiveContainer height={240}>
            <LineChart data={moodChartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2}/>
              <XAxis dataKey="label" stroke="currentColor"/>
              <YAxis domain={[0, selectedPid === 'ALL' ? 5 : 12]} stroke="currentColor"/>
              <Tooltip/>
              <Legend/>
              <Line type="monotone" dataKey="mood" name="Mood (1-5)" stroke={primary} strokeWidth={3} dot={{ r: 4 }}/>
              {selectedPid !== 'ALL' && <Line type="monotone" dataKey="sleep" name="Sleep (hrs)" stroke={secondary} strokeWidth={2} dot={{ r: 4 }}/>}
            </LineChart>
          </ResponsiveContainer>
        ) : <p className="small">No check-ins recorded for {selectedPatient?.name || 'patients'} yet.</p>}
      </div>

      <div className="card">
        <h2>{selectedPatient ? `${selectedPatient.name}'s Assessments` : 'Model Metrics'}</h2>
        {selectedPatient ? (
          patientHistory.length ? (
            <ul>
              {patientHistory.map(h => (
                <li key={h.report_id}>
                  <b>{fmtTime(h.generated_at)}</b> — <span className={`risk ${h.assessment.risk_level}`}>{label(h.assessment.risk_level)} risk</span> (Score: {h.assessment.score ?? '—'})
                </li>
              ))}
            </ul>
          ) : <p className="small">No PHQ-9 assessments for {selectedPatient.name} yet.</p>
        ) : (
          m.error ? <Status error={m.error}/> : <>
            {['accuracy', 'precision', 'recall', 'f1'].map(k => <p key={k}>{k}: {x?.[k] ?? 'Not yet evaluated'}</p>)}
            <p>Confusion matrix (low, medium, high; rows are actual): {x?.confusion_matrix ? x.confusion_matrix.map(r => r.join(' / ')).join(' | ') : 'Not yet evaluated'}</p>
            {x && <p>Dataset: {x.dataset}. Evaluated: {x.evaluated_at}</p>}
          </>
        )}
      </div>
    </div>

    {voiceStats ? <>
      <h2 style={{ marginTop: 24 }}>{selectedPatient ? `${selectedPatient.name}'s Voice Check-in Analytics` : 'Voice Check-in Analytics'}</h2>
      <div className="grid">
        <div className="card"><span>Voice Check-ins</span><strong>{voiceStats.totalSessions}</strong></div>
        <div className="card"><span>Avg Risk Score</span><strong>{pct(voiceStats.avgRiskScore)}</strong></div>
        <div className="card"><span>Avg Confidence</span><strong>{pct(voiceStats.avgConfidence)}</strong></div>
        <div className="card"><span>Avg Duration</span><strong>{fmtDuration(voiceStats.avgDurationSec)}</strong></div>
      </div>
      <div className="two-col" style={{ marginTop: 14 }}>
        <div className="card"><h2>Risk &amp; Confidence by Check-in (%)</h2>
          <ResponsiveContainer height={230}><BarChart data={sessionChart}><CartesianGrid strokeDasharray="3 3" opacity={0.2}/><XAxis dataKey="name" stroke="currentColor"/><YAxis domain={[0, 100]} stroke="currentColor"/><Tooltip/><Legend/><Bar dataKey="riskPct" name="Risk %" fill={tertiary} radius={[6, 6, 0, 0]}/><Bar dataKey="confidencePct" name="Confidence %" fill={primary} radius={[6, 6, 0, 0]}/></BarChart></ResponsiveContainer>
        </div>
        <div className="card"><h2>Detected Signals</h2>
          {voiceStats.symptomSummary.length ? <table><thead><tr><th>Signal</th><th>Detected</th></tr></thead><tbody>
            {voiceStats.symptomSummary.map(s => <tr key={s.name}><td>{s.name}</td><td><b>{s.present}</b> / {s.total}</td></tr>)}
          </tbody></table> : <p className="small">No signals recorded.</p>}
        </div>
      </div>
      {!!voiceStats.triggerList.length && <div className="card"><h2>Reported Factors &amp; Triggers</h2>
        <table><thead><tr><th>Category</th><th>Factor</th><th>Severity</th></tr></thead><tbody>
          {voiceStats.triggerList.map((t, i) => <tr key={i}><td>{label(t.category)}</td><td>{t.factor}</td><td>{label(t.impact_severity)}</td></tr>)}
        </tbody></table>
      </div>}
    </> : (
      <div className="card">
        <p className="small">No voice check-ins linked to {selectedPatient?.name || 'this view'} yet. Assign calls in <Link to="/voice-sessions">Voice Check-ins</Link>.</p>
      </div>
    )}
  </>
}

export function Report() {
  const { id } = useParams(), { data, error } = useData(`/api/patients/${id}`)
  if (!data) return <Status error={error}/>
  const { patient: p, latest: l } = data
  if (!l) return <p>Not assessed yet.</p>
  return <div className="card"><h1>Screening report</h1><p>{p.name} ({p.patient_id}), age {p.age}, sex {p.sex}</p>
    <p>Assessed on {new Date(l.generated_at).toLocaleString('en-IN')}. Risk level: {l.assessment.risk_level}.</p>
    <ul>{l.assessment.reasons.map(r => <li key={r}>{r}</li>)}</ul>
    <p>Decision support only, not a diagnosis.{l.assessment.method === 'demo_rules' && ' Demo scoring rule, not a trained model.'}</p>
    <button className="noprint" onClick={() => window.print()}>Print or save as PDF</button></div>
}
