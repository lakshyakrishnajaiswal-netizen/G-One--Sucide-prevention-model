import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { computeAnalytics, fmtDuration, fmtTime, label, pct } from '../extract.js'

export default function Analytics({ sessions, selectedId, patientNames = {}, dark }) {
  const a = computeAnalytics(sessions, selectedId)
  const primary = dark ? '#8fb8d8' : '#2f5d7c'
  const secondary = dark ? '#8fc3b0' : '#3f7d4f'
  const tertiary = dark ? '#f4c34f' : '#c77d0a'

  const sessionChart = sessions.map((s, idx) => {
    const name = patientNames[s.session_id] || s.patient_name || s.patient?.name || `Call #${idx + 1}`
    return {
      label: name,
      date: fmtTime(s.started_at),
      riskPct: Math.round((s.risk_report?.risk_level_score ?? s.risk_level_score ?? 0) * 100),
      confidencePct: Math.round((s.risk_report?.confidence ?? 0) * 100),
    }
  })

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Clinical Analytics</h1>
          <p className="small">Summary across recorded voice check-ins.</p>
        </div>
        <button type="button" className="ghost noprint" onClick={() => window.print()}>Print Analytics</button>
      </div>

      <div className="grid">
        <div className="card"><span>Total Check-ins</span><strong>{a.totalSessions}</strong></div>
        <div className="card"><span>Avg Risk Score</span><strong>{pct(a.avgRiskScore)}</strong></div>
        <div className="card"><span>Avg Confidence</span><strong>{pct(a.avgConfidence)}</strong></div>
        <div className="card"><span>Avg Call Duration</span><strong>{fmtDuration(a.avgDurationSec)}</strong></div>
      </div>

      <div className="two-col" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Risk &amp; Confidence Across Check-ins (%)</h2>
          <ResponsiveContainer height={240}>
            <BarChart data={sessionChart}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="label" stroke="currentColor" />
              <YAxis domain={[0, 100]} stroke="currentColor" />
              <Tooltip />
              <Legend />
              <Bar dataKey="riskPct" name="Risk Score %" fill={tertiary} radius={[6, 6, 0, 0]} />
              <Bar dataKey="confidencePct" name="Confidence %" fill={primary} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <h2>Turn-by-Turn Risk Progression (%)</h2>
          {a.riskProgression.length ? (
            <ResponsiveContainer height={240}>
              <LineChart data={a.riskProgression}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="point" stroke="currentColor" />
                <YAxis domain={[0, 100]} stroke="currentColor" />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="riskPct" name="Risk Score %" stroke={tertiary} strokeWidth={3} />
                <Line type="monotone" dataKey="confidencePct" name="Confidence %" stroke={secondary} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="small">No completed turn risk points for the active session yet.</p>
          )}
        </div>
      </div>

      <div className="two-col" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Signal / Symptom Frequency</h2>
          {a.symptomSummary.length ? (
            <table>
              <thead><tr><th>Signal / Symptom</th><th>Detected</th></tr></thead>
              <tbody>
                {a.symptomSummary.map(s => (
                  <tr key={s.name}>
                    <td>{s.name}</td>
                    <td><b>{s.present}</b> / {s.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="small">No signals recorded yet.</p>}
        </div>

        <div className="card">
          <h2>Extracted Triggers &amp; Factors</h2>
          {a.triggerList.length ? (
            <table>
              <thead><tr><th>Category</th><th>Factor</th><th>Severity</th></tr></thead>
              <tbody>
                {a.triggerList.map((t, i) => (
                  <tr key={i}>
                    <td>{label(t.category)}</td>
                    <td>{t.factor}</td>
                    <td><span className={`risk ${t.impact_severity === 'high' ? 'high' : 'medium'}`}>{label(t.impact_severity)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="small">No triggers or stressors reported across check-ins.</p>}
        </div>
      </div>
    </>
  )
}
