// Pure JSON header extrapolation and analytics helpers.

export const label = s =>
  String(s || '—')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())

export const fmtTime = iso =>
  iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

export const fmtDuration = sec => {
  if (sec == null || Number.isNaN(sec)) return '—'
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return m ? `${m}m ${s}s` : `${s}s`
}

export const pct = v => (typeof v === 'number' ? `${Math.round(v * 100)}%` : '—')

export const deriveSeverity = (report, session) => {
  if (report?.severity_tier) return report.severity_tier
  const score = report?.risk_level_score ?? session?.risk_level_score
  const cls = (report?.classification ?? session?.classification ?? '').toLowerCase()
  if (cls === 'not_suicidal' || score === 0) return 'low'
  if (typeof score === 'number') {
    if (score >= 0.7) return 'high'
    if (score >= 0.35) return 'moderate'
    return 'low'
  }
  return session?.status === 'active' ? 'in_progress' : 'unknown'
}

const wordCount = text => (String(text || '').trim() ? String(text).trim().split(/\s+/).length : 0)

export function computeWordMetrics(session) {
  const m = session.metrics || {}
  const entries = session.entries?.length ? session.entries : session.full_transcript || []
  let patientWords = m.patient_word_count
  let agentWords = m.agent_word_count
  if (patientWords == null || agentWords == null) {
    let pw = 0
    let aw = 0
    entries.forEach(e => {
      const who = e.speaker || e.role
      const wc = wordCount(e.text)
      if (who === 'patient' || who === 'user') pw += wc
      else aw += wc
    })
    patientWords = patientWords ?? pw
    agentWords = agentWords ?? aw
  }
  const totalWords = patientWords + agentWords
  const engagement = m.patient_engagement_ratio ?? (totalWords ? Number((patientWords / totalWords).toFixed(3)) : null)
  return { ...m, patient_word_count: patientWords, agent_word_count: agentWords, patient_engagement_ratio: engagement }
}

export function normalizeSessions(raw) {
  const list = Array.isArray(raw) ? raw : [raw]
  return list.filter(x => x && typeof x === 'object' && x.session_id)
}

export function extractProfile(session) {
  const attr = session.call_attributes || {}
  const m = computeWordMetrics(session)
  const report = session.risk_report || {}
  const mood = report.mood_and_affect_assessment || {}
  const tendency = report.conversation_tendency || {}
  const suicide = report.suicidal_risk_profile || {}
  const signalBreakdown = report.signal_breakdown || null
  const protective = report.protective_factors_and_strengths || {}
  const diff = report.differential_clinical_impressions || {}
  const care = report.care_plan_and_recommendations || {}
  const symptoms = report.biopsychosocial_symptoms || {}
  const rawTriggers = report.possible_reasons_and_triggers || report.possible_reasons_and_factors || []
  const triggers = rawTriggers.map(t =>
    typeof t === 'string'
      ? { category: 'reported_factor', factor: t, impact_severity: 'moderate', evidence: 'Extracted from call report' }
      : t
  )
  const quotes = (report.key_evidence_quotes || []).map(q => ({
    ...q,
    clinical_significance: q.clinical_significance || q.signal || '',
    tag: q.tag || 'evidence',
    speaker: q.speaker || 'patient',
  }))
  const turnEvals = (session.turn_evaluations || []).map(te => ({
    ...te,
    mood_and_affect: te.mood_and_affect || te.emotional_valence || '—',
    brief_clinical_note: te.brief_clinical_note || te.brief_rationale || '',
  }))
  const entries = session.entries?.length ? session.entries : session.full_transcript || []

  const presentSymptoms = Object.entries(symptoms).map(([key, val]) => ({
    key,
    label: label(key),
    present: !!val?.present,
    notes: val?.notes || '',
  }))

  const riskFlags = signalBreakdown
    ? Object.entries(signalBreakdown).map(([key, val]) => ({ key, title: label(key), active: !!val }))
    : [
        ['passive_ideation', 'Passive ideation'],
        ['active_ideation_without_plan', 'Active ideation (no plan)'],
        ['active_ideation_with_method_or_plan', 'Active ideation (with plan)'],
        ['stated_intent', 'Stated intent'],
        ['preparatory_or_farewell_behavior', 'Preparatory / farewell behavior'],
        ['non_suicidal_self_injury_mentions', 'NSSI mentions'],
        ['imminent_danger_flag', 'Imminent danger'],
      ].map(([key, title]) => ({ key, title, active: !!suicide[key] }))

  const protectiveFactorsList = protective.factors || report.protective_factors || []
  const nextSteps = care.recommended_next_steps || (report.recommended_follow_up ? [report.recommended_follow_up] : [])
  const narrative = report.overall_clinical_narrative || report.overall_report || ''

  return {
    idCard: {
      sessionId: session.session_id,
      status: session.status || 'unknown',
      startedAt: session.started_at,
      endedAt: session.ended_at,
      durationSeconds: session.duration_seconds,
      channel: attr.channel,
      language: attr.language,
      persona: attr.persona,
      agentName: attr.agent_name,
      voice: attr.voice,
      sampleRateHz: attr.sample_rate_hz,
      pipeline: {
        asr: [attr.asr_provider, attr.asr_model].filter(Boolean).join(' / '),
        llm: [attr.llm_provider, attr.llm_model].filter(Boolean).join(' / '),
        analysis: attr.analysis_model || '—',
        tts: [attr.tts_provider, attr.tts_model].filter(Boolean).join(' / '),
      },
      severityTier: deriveSeverity(report, session),
      classification: report.classification || session.classification || (session.status === 'active' ? 'in_progress' : 'unknown'),
      riskScore: report.risk_level_score ?? session.risk_level_score ?? null,
      confidence: report.confidence ?? null,
      emotionalIntensity: mood.emotional_intensity_0_to_10 ?? null,
      primaryMood: mood.primary_mood || tendency.emotional_tone || null,
      urgencyLevel: care.urgency_level || (report.recommended_follow_up ? 'standard_follow_up' : null),
      safetyPlanningNeeded: !!care.safety_planning_needed,
      imminentDanger: !!(suicide.imminent_danger_flag || signalBreakdown?.explicit_suicidal_ideation),
      socialSupport: protective.social_support_available || (protectiveFactorsList.length ? 'present' : null),
      trajectory: tendency.overall_trajectory,
      rapport: tendency.openness_and_rapport,
    },
    metrics: m,
    report: { ...report, overall_clinical_narrative: narrative },
    mood,
    tendency,
    suicide,
    riskFlags,
    triggers,
    presentSymptoms,
    protective: { ...protective, factors: protectiveFactorsList },
    diff,
    care: { ...care, recommended_next_steps: nextSteps },
    quotes,
    turnEvals,
    entries,
    formattedTranscript: session.formatted_transcript || entries.map(e => `[+${Math.round(e.elapsed_seconds || 0)}s] ${(e.speaker || e.role || '').toUpperCase()}: ${e.text}`).join('\n'),
  }
}

export function computeAnalytics(sessions, activeSessionId) {
  const avg = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null)

  const durations = sessions.map(s => s.duration_seconds).filter(v => typeof v === 'number')
  const riskScores = sessions.map(s => s.risk_report?.risk_level_score ?? s.risk_level_score).filter(v => typeof v === 'number')
  const confidences = sessions.map(s => s.risk_report?.confidence).filter(v => typeof v === 'number')
  const engagements = sessions.map(s => computeWordMetrics(s).patient_engagement_ratio).filter(v => typeof v === 'number')
  const intensities = sessions
    .map(s => s.risk_report?.mood_and_affect_assessment?.emotional_intensity_0_to_10)
    .filter(v => typeof v === 'number')
  const totalLatencies = sessions.map(s => s.metrics?.avg_total_response_ms).filter(v => typeof v === 'number')

  const severityCounts = {}
  const signalOrSymptomCounts = {}
  const triggerList = []

  sessions.forEach(s => {
    const r = s.risk_report || {}
    const sev = deriveSeverity(r, s)
    severityCounts[sev] = (severityCounts[sev] || 0) + 1

    const mapSource = Object.keys(r.biopsychosocial_symptoms || {}).length
      ? Object.entries(r.biopsychosocial_symptoms).map(([k, v]) => [k, !!v?.present])
      : Object.entries(r.signal_breakdown || {}).map(([k, v]) => [k, !!v])

    mapSource.forEach(([k, present]) => {
      if (!signalOrSymptomCounts[k]) signalOrSymptomCounts[k] = { name: label(k), present: 0, total: 0 }
      signalOrSymptomCounts[k].total += 1
      if (present) signalOrSymptomCounts[k].present += 1
    })

    const rawTrig = r.possible_reasons_and_triggers || r.possible_reasons_and_factors || []
    rawTrig.forEach(t => {
      triggerList.push(
        typeof t === 'string'
          ? { category: 'reported_factor', factor: t, impact_severity: 'moderate', session_id: s.session_id }
          : { ...t, session_id: s.session_id }
      )
    })
  })

  const numAvg = arr => {
    const v = avg(arr)
    return v == null ? 0 : Number(v.toFixed(1))
  }

  const latencyAvg = [
    { stage: 'ASR', ms: numAvg(sessions.map(s => s.metrics?.avg_asr_ms).filter(v => typeof v === 'number')) },
    { stage: 'LLM', ms: numAvg(sessions.map(s => s.metrics?.avg_llm_ms).filter(v => typeof v === 'number')) },
    { stage: 'TTS', ms: numAvg(sessions.map(s => s.metrics?.avg_tts_ms).filter(v => typeof v === 'number')) },
    { stage: 'Total', ms: numAvg(totalLatencies) },
  ]

  const sessionTurnComparison = sessions.map(s => {
    const wm = computeWordMetrics(s)
    return {
      session: s.session_id.slice(-6),
      patientWords: wm.patient_word_count ?? 0,
      agentWords: wm.agent_word_count ?? 0,
      riskPct: Math.round((s.risk_report?.risk_level_score ?? s.risk_level_score ?? 0) * 100),
      engagementPct: Math.round((wm.patient_engagement_ratio ?? 0) * 100),
    }
  })

  const activeSession = sessions.find(s => s.session_id === activeSessionId) || sessions[0]
  const perTurnLatency = (activeSession?.entries || [])
    .filter(e => e.latency_ms)
    .map(e => ({
      turn: `Turn ${e.entry_index}`,
      asr: e.latency_ms.asr ?? 0,
      llm: e.latency_ms.llm ?? 0,
      tts: e.latency_ms.tts ?? 0,
      total: e.latency_ms.total ?? 0,
    }))

  const riskProgression = activeSession
    ? [
        ...(activeSession.turn_evaluations || []).map(t => ({
          point: `Turn ${t.entry_index}`,
          riskPct: Math.round((t.risk_level_score ?? 0) * 100),
          confidencePct: Math.round((t.confidence ?? 0) * 100),
        })),
        ...(activeSession.risk_report
          ? [{
              point: 'Final Report',
              riskPct: Math.round((activeSession.risk_report.risk_level_score ?? 0) * 100),
              confidencePct: Math.round((activeSession.risk_report.confidence ?? 0) * 100),
            }]
          : []),
      ]
    : []

  return {
    totalSessions: sessions.length,
    activeSessionId: activeSession?.session_id || '—',
    avgDurationSec: avg(durations),
    avgRiskScore: avg(riskScores),
    avgConfidence: avg(confidences),
    avgEngagement: avg(engagements),
    avgIntensity: avg(intensities),
    avgTotalLatencyMs: avg(totalLatencies),
    severityCounts,
    latencyAvg,
    sessionTurnComparison,
    perTurnLatency,
    riskProgression,
    symptomSummary: Object.values(signalOrSymptomCounts).sort((a, b) => b.present - a.present),
    triggerList,
  }
}
