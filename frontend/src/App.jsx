import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'
import { api, getPatientNameMap, getUser, logout, setSessionPatientName } from './api.js'
import defaultSessions from './data/sessions.json'
import { normalizeSessions } from './extract.js'
import Auth from './pages/Auth.jsx'
import { DoctorPatientDetail, PatientsList, VoiceSessionsView } from './pages/DoctorPortal.jsx'
import { HelpBanner, PatientCheckIn, PatientHome } from './pages/PatientPortal.jsx'
import Analytics from './pages/Analytics.jsx'

export default function App() {
  const go = useNavigate()
  const [user, setUser] = useState(() => getUser())
  const [dark, setDark] = useState(false)

  const [patients, setPatients] = useState([])
  const [patientsLoading, setPatientsLoading] = useState(false)
  const [patientsError, setPatientsError] = useState('')

  const [sessions, setSessions] = useState(() => normalizeSessions(defaultSessions))
  const [selectedId, setSelectedId] = useState(() => defaultSessions[0]?.session_id || '')
  const [syncing, setSyncing] = useState(false)
  const [patientNames, setPatientNames] = useState(() => getPatientNameMap())

  const isDoctor = user?.role === 'doctor'

  useEffect(() => {
    document.body.className = dark ? 'doctor dark' : 'doctor'
  }, [dark])

  const loadDoctorData = useCallback(async () => {
    if (!isDoctor) return
    setPatientsLoading(true)
    setPatientsError('')
    try {
      const list = await api('/api/patients')
      setPatients(list)
    } catch (err) {
      setPatientsError(err.message)
      if (!getUser()) setUser(null)
    } finally {
      setPatientsLoading(false)
    }
  }, [isDoctor])

  const loadVoiceSessions = useCallback(async () => {
    if (!isDoctor) return
    setSyncing(true)
    try {
      const payload = await api('/api/sessions')
      const list = normalizeSessions(payload.sessions || [])
      setSessions(list)
      if (list.length) {
        setSelectedId(prev => (list.some(s => s.session_id === prev) ? prev : list[0].session_id))
      }
    } catch {
      // Keep fallback data silently if voice store is unreachable
    } finally {
      setSyncing(false)
    }
  }, [isDoctor])

  useEffect(() => {
    if (isDoctor) {
      loadDoctorData()
      loadVoiceSessions()
    }
  }, [isDoctor, loadDoctorData, loadVoiceSessions])

  function handleSignOut() {
    logout()
    setUser(null)
    go('/')
  }

  function handleAssignName(sessionId, name) {
    setPatientNames({ ...setSessionPatientName(sessionId, name) })
  }

  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<Auth onAuth={setUser} />} />
      </Routes>
    )
  }

  return (
    <>
      <nav>
        <b>G-One</b>
        {isDoctor ? (
          <>
            <NavLink to="/" end>Patients</NavLink>
            <NavLink to="/voice-sessions">Voice Check-ins</NavLink>
            <NavLink to="/analytics">Analytics</NavLink>
            <span className="small end">{user.name}</span>
            <button type="button" className="ghost" onClick={() => setDark(!dark)}>
              {dark ? 'Light' : 'Dark'} mode
            </button>
          </>
        ) : (
          <>
            <NavLink to="/" end>My Profile</NavLink>
            <NavLink to="/checkin">Check-in</NavLink>
            <NavLink to="/help" className="helpbtn">Get Help</NavLink>
            <span className="small end">{user.name}</span>
          </>
        )}
        <button type="button" className="ghost" onClick={handleSignOut}>Sign out</button>
      </nav>

      <main>
        <Routes>
          {isDoctor ? (
            <>
              <Route
                path="/"
                element={
                  <PatientsList
                    patients={patients}
                    loading={patientsLoading}
                    error={patientsError}
                    onReload={loadDoctorData}
                  />
                }
              />
              <Route path="/patients/:id" element={<DoctorPatientDetail />} />
              <Route
                path="/voice-sessions"
                element={
                  <VoiceSessionsView
                    sessions={sessions}
                    selectedId={selectedId}
                    onSelect={setSelectedId}
                    patientNames={patientNames}
                    onAssignName={handleAssignName}
                    patientList={patients}
                    onRefresh={loadVoiceSessions}
                    syncing={syncing}
                  />
                }
              />
              <Route
                path="/analytics"
                element={
                  <Analytics
                    sessions={sessions}
                    selectedId={selectedId}
                    patientNames={patientNames}
                    dark={dark}
                  />
                }
              />
            </>
          ) : (
            <>
              <Route path="/" element={<PatientHome />} />
              <Route path="/checkin" element={<PatientCheckIn />} />
              <Route path="/help" element={<HelpBanner />} />
            </>
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  )
}
