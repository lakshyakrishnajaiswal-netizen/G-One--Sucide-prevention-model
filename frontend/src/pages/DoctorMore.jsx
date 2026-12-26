import { useParams } from 'react-router-dom'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { useData, Status } from '../ui.jsx'

export function Analytics({ dark }) {
  const a = useData('/api/analytics'), m = useData('/api/model-metrics')
  if (!a.data) return <Status error={a.error}/>
  const x = m.data
  return <><h1>Analytics</h1><div className="card"><p>Patients: {a.data.total_patients}. Assessments: {a.data.total_assessments}.</p>
    <p>{Object.entries(a.data.by_risk_level).map(([k, v]) => `${k.replace('_', ' ')}: ${v}`).join(', ')}</p></div>
    <div className="card"><h2>Average mood (1 to 5)</h2><ResponsiveContainer height={220}><LineChart data={a.data.mood_trend}><XAxis dataKey="date" stroke="currentColor"/><YAxis domain={[1, 5]} stroke="currentColor"/><Tooltip/><Line dataKey="average_mood" stroke={dark ? '#8fb8d8' : '#2f5d7c'} strokeWidth={3}/></LineChart></ResponsiveContainer></div>
    <div className="card"><h2>Model metrics</h2>{m.error ? <Status error={m.error}/> : <>{['accuracy', 'precision', 'recall', 'f1'].map(k => <p key={k}>{k}: {x?.[k] ?? 'Not yet evaluated'}</p>)}
      <p>Confusion matrix (low, medium, high; rows are actual): {x?.confusion_matrix ? x.confusion_matrix.map(r => r.join(' / ')).join(' | ') : 'Not yet evaluated'}</p>
      {x && <p>Dataset: {x.dataset}. Evaluated: {x.evaluated_at}</p>}</>}</div></>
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
