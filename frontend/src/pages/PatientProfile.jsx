import { useState } from 'react'
import { extractProfile, fmtDuration, fmtTime, label, pct } from '../extract.js'

const TABS = ['Overview & Risk', 'Symptoms & Triggers', 'Evidence & Turns', 'Transcript']

const sevClass = tier => {
  const t = String(tier || '').toLowerCase()
  if (t === 'high' || t === 'severe' || t === 'critical') return 'high'
  if (t === 'moderate' || t === 'medium') return 'medium'
  return 'low'
}

export default function PatientProfile({
  session,
  sessions = [],
  selectedId,
  onSelect,
  patientNames = {},
  onAssignName,
  patientList = [],
}) {
  const [tab, setTab] = useState(TABS[0])
  const p = extractProfile(session)
  const { idCard: c, metrics: m, report } = p

  const displayName =
    patientNames[c.sessionId] ||
    session.patient_name ||
    session.patient?.name ||
    `Voice Check-in (${fmtTime(c.startedAt)})`

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Voice Check-in Profile</h1>
          <p className="small">Patient check-in summary, date &amp; time, and clinical risk overview.</p>
        </div>
        <div className="head-actions noprint">
          {sessions.length > 1 && onSelect && (
            <select aria-label="Select check-in" value={selectedId} onChange={e => onSelect(e.target.value)}>
              {sessions.map((s, idx) => {
                const name = patientNames[s.session_id] || s.patient_name || s.patient?.name || `Check-in #${idx + 1}`
                const score = s.risk_report?.risk_level_score ?? s.risk_level_score
                return (
                  <option key={s.session_id} value={s.session_id}>
                    {name} · {fmtTime(s.started_at)} ({typeof score === 'number' ? `${Math.round(score * 100)}%` : label(s.status)})
                  </option>
                )
              })}
            </select>
          )}
          <button type="button" className="ghost" onClick={() => window.print()}>Print ID Card</button>
        </div>
      </div>

      {/* Patient ID Card */}
      <section className="card id-card" aria-label="Patient ID Card">
        <div className="id-top">
          <div className="id-identity">
            <div className="avatar" aria-hidden="true">{displayName[0]?.toUpperCase() || 'P'}</div>
            <div>
              <div className="eyebrow">PATIENT ID CARD</div>
              <h2>{displayName}</h2>
              <p className="small">
                <b>{fmtTime(c.startedAt)}</b> · Duration: <b>{fmtDuration(c.durationSeconds)}</b>
                {c.agentName ? ` · Check-in with ${c.agentName}` : ''}
              </p>
            </div>
          </div>
          <div className="badges">
            <span className={`risk ${sevClass(c.severityTier)}`}>{label(c.severityTier)} Risk</span>
            <span className="pill">{label(c.classification)}</span>
            {c.imminentDanger && <span className="pill danger">Immediate Attention</span>}
          </div>
        </div>

        <div className="id-kpis">
          <div className="kpi"><span>Risk Score</span><strong>{pct(c.riskScore)}</strong></div>
          <div className="kpi"><span>Confidence</span><strong>{pct(c.confidence)}</strong></div>
          <div className="kpi">
            <span>{c.emotionalIntensity != null ? 'Emotional Intensity' : 'Conversation Turns'}</span>
            <strong>{c.emotionalIntensity != null ? `${c.emotionalIntensity}/10` : (m.total_turns ?? '—')}</strong>
          </div>
          <div className="kpi"><span>Call Duration</span><strong>{fmtDuration(c.durationSeconds)}</strong></div>
        </div>

        <div className="id-grid">
          <div><span>Status</span><b>{label(c.status)}</b></div>
          <div><span>Check-in Date &amp; Time</span><b>{fmtTime(c.startedAt)}</b></div>
          <div><span>Completed At</span><b>{fmtTime(c.endedAt)}</b></div>
          <div><span>Primary Mood</span><b>{label(c.primaryMood)}</b></div>
          <div><span>Trajectory</span><b>{label(c.trajectory)}</b></div>
          <div><span>Follow-up</span><b>{label(c.urgencyLevel)}</b></div>
        </div>

        {onAssignName && (
          <div className="assign-row noprint">
            <label>
              Assign Patient Name
              <select
                value={patientNames[c.sessionId] || ''}
                onChange={e => onAssignName(c.sessionId, e.target.value)}
              >
                <option value="">Unassigned Voice Check-in</option>
                {patientList.map(pt => (
                  <option key={pt.patient_id} value={pt.name}>
                    {pt.name} ({pt.patient_id})
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {report.screening_disclaimer && (
          <p className="disclaimer">{report.screening_disclaimer}</p>
        )}
      </section>

      {/* Clinical Tabs */}
      <div className="tabs noprint" role="tablist">
        {TABS.map(t => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? '' : 'ghost'}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'Overview & Risk' && (
        <>
          <div className="card">
            <h2>Overall Clinical Narrative</h2>
            <p>{report.overall_clinical_narrative || (c.status === 'active' ? 'Call is currently active — clinical report will appear after call completion.' : '—')}</p>
            {!!report.key_highlights?.length && (
              <>
                <h3>Key Highlights</h3>
                <ul>{report.key_highlights.map((h, i) => <li key={i}>{h}</li>)}</ul>
              </>
            )}
          </div>

          <div className="two-col">
            <div className="card">
              <h2>Mood &amp; Affect</h2>
              <dl className="kv">
                <dt>Primary Mood / Tone</dt><dd>{label(p.mood.primary_mood || p.tendency.emotional_tone)}</dd>
                <dt>Affect Range</dt><dd>{label(p.mood.affect_range)}</dd>
                <dt>Mood Shifts</dt><dd>{p.mood.mood_shifts_during_call || '—'}</dd>
              </dl>
              <div className="chip-row">
                {(p.mood.secondary_emotions || []).map(e => <span key={e} className="pill">{label(e)}</span>)}
              </div>
            </div>

            <div className="card">
              <h2>Conversation Tendency</h2>
              <dl className="kv">
                <dt>Overall Trajectory</dt><dd>{label(p.tendency.overall_trajectory)}</dd>
                <dt>Openness &amp; Rapport</dt><dd>{label(p.tendency.openness_and_rapport)}</dd>
                <dt>Summary</dt><dd>{p.tendency.progression_summary || '—'}</dd>
              </dl>
            </div>
          </div>

          <div className="card">
            <h2>Risk Signal Breakdown</h2>
            <div className="flag-grid">
              {p.riskFlags.map(f => (
                <div key={f.key} className={`flag-item ${f.active ? 'active' : ''}`}>
                  <span>{f.title}</span>
                  <b>{f.active ? 'Detected' : 'No'}</b>
                </div>
              ))}
            </div>
            {p.suicide.clinical_notes && <p className="small" style={{ marginTop: 12 }}>{p.suicide.clinical_notes}</p>}
          </div>

          <div className="two-col">
            <div className="card">
              <h2>Protective Factors</h2>
              {p.protective.factors?.length ? (
                <ul>{p.protective.factors.map((x, i) => <li key={i}>{x}</li>)}</ul>
              ) : <p className="small">None recorded.</p>}
            </div>

            <div className="card">
              <h2>Recommended Follow-up</h2>
              {p.care.recommended_next_steps?.length ? (
                <ul>{p.care.recommended_next_steps.map((x, i) => <li key={i}>{x}</li>)}</ul>
              ) : <p className="small">None recorded.</p>}
            </div>
          </div>
        </>
      )}

      {tab === 'Symptoms & Triggers' && (
        <>
          <div className="card">
            <h2>Possible Reasons &amp; Triggers</h2>
            {p.triggers.length ? (
              <table>
                <thead>
                  <tr><th>Category</th><th>Factor</th><th>Impact</th><th>Evidence</th></tr>
                </thead>
                <tbody>
                  {p.triggers.map((t, i) => (
                    <tr key={i}>
                      <td>{label(t.category)}</td>
                      <td><b>{t.factor}</b></td>
                      <td><span className={`risk ${sevClass(t.impact_severity)}`}>{label(t.impact_severity)}</span></td>
                      <td>{t.evidence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="small">No triggers or stressors reported in this check-in.</p>}
          </div>

          <div className="card">
            <h2>{p.presentSymptoms.length ? 'Biopsychosocial Symptoms' : 'Signal Breakdown'}</h2>
            {p.presentSymptoms.length ? (
              <div className="symptom-grid">
                {p.presentSymptoms.map(s => (
                  <div key={s.key} className={`symptom ${s.present ? 'on' : ''}`}>
                    <div className="symptom-head">
                      <b>{s.label}</b>
                      <span className={`pill ${s.present ? 'warn' : ''}`}>{s.present ? 'Present' : 'Absent'}</span>
                    </div>
                    <p className="small">{s.notes || 'No clinical note'}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flag-grid">
                {p.riskFlags.map(f => (
                  <div key={f.key} className={`flag-item ${f.active ? 'active' : ''}`}>
                    <span>{f.title}</span>
                    <b>{f.active ? 'Present' : 'No'}</b>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'Evidence & Turns' && (
        <>
          <div className="card">
            <h2>Key Evidence Quotes</h2>
            {p.quotes.length ? p.quotes.map((q, i) => (
              <blockquote key={i} className="quote-card">
                <div className="quote-meta">
                  <span className="pill">{label(q.speaker)}</span>
                  <span className="risk medium">{label(q.tag)}</span>
                </div>
                <p>“{q.quote}”</p>
                <p className="small">{q.clinical_significance}</p>
              </blockquote>
            )) : <p className="small">No evidence quotes recorded.</p>}
          </div>

          <div className="card">
            <h2>Turn-by-Turn Evaluation</h2>
            {p.turnEvals.length ? p.turnEvals.map((te, i) => (
              <div key={i} className="turn-eval">
                <div className="quote-meta">
                  <b>Turn #{te.entry_index}</b>
                  <span className="pill">{label(te.classification)}</span>
                  <span className="pill">Risk {pct(te.risk_level_score)}</span>
                  <span className="pill">Confidence {pct(te.confidence)}</span>
                  <span className="pill">Tendency: {label(te.tendency_direction)}</span>
                </div>
                <p><b>Mood:</b> {te.mood_and_affect}</p>
                <p>{te.brief_clinical_note}</p>
                <div className="chip-row">
                  {(te.detected_signals || []).map(sig => <span key={sig} className="pill">{sig}</span>)}
                </div>
              </div>
            )) : <p className="small">No turn evaluations recorded.</p>}
          </div>
        </>
      )}

      {tab === 'Transcript' && (
        <div className="card">
          <h2>Conversation Transcript</h2>
          <div className="transcript">
            {p.entries.map((e, i) => {
              const who = e.speaker || e.role
              const isPatient = who === 'patient' || who === 'user'
              return (
                <div key={i} className={`utterance ${isPatient ? 'patient' : 'agent'}`}>
                  <div className="utterance-meta">
                    <b>{isPatient ? displayName : (c.agentName || 'Simran')}</b>
                    <span>{fmtTime(e.timestamp)}</span>
                  </div>
                  <p>{e.text}</p>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}
