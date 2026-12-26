import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { user, logout } from './api.js'
import Auth from './pages/Auth.jsx'
import { Home, CheckIn, Help } from './pages/Patient.jsx'
import { Journal, Calm, Assistant, History, Privacy } from './pages/Wellness.jsx'
import { Analytics, Report } from './pages/DoctorMore.jsx'
import { Dashboard, Patients, PatientPage } from './pages/Doctor.jsx'

export default function App() {
  const go = useNavigate(), u = user()
  const [dark, setDark] = useState(false)
  const doctor = u?.role === 'doctor'
  useEffect(() => { document.body.className = doctor ? (dark ? 'doctor dark' : 'doctor') : '' }, [doctor, dark])
  if (!u) return <Routes><Route path="*" element={<Auth/>}/></Routes>
  const out = () => { logout(); go('/') }
  return <>
    <nav><b>G-One</b>
      {doctor ? <><NavLink to="/" end>Dashboard</NavLink><NavLink to="/patients">Patients</NavLink><NavLink to="/analytics">Analytics</NavLink>
        <button className="ghost end" onClick={() => setDark(!dark)}>{dark ? 'Light' : 'Dark'} mode</button></>
        : <><NavLink to="/" end>Home</NavLink><NavLink to="/checkin">Check-in</NavLink><NavLink to="/journal">Journal</NavLink><NavLink to="/calm">Calm</NavLink><NavLink to="/assistant">Assistant</NavLink><NavLink to="/history">My history</NavLink><NavLink to="/help" className="helpbtn end">Get Help</NavLink></>}
      <button className="ghost" onClick={out}>Log out</button></nav>
    <main><Routes>
      {doctor ? <><Route path="/" element={<Dashboard dark={dark}/>}/><Route path="/patients" element={<Patients/>}/><Route path="/patients/:id" element={<PatientPage/>}/><Route path="/patients/:id/report" element={<Report/>}/><Route path="/analytics" element={<Analytics dark={dark}/>}/></>
        : <><Route path="/" element={<Home/>}/><Route path="/checkin" element={<CheckIn/>}/><Route path="/help" element={<Help/>}/><Route path="/journal" element={<Journal/>}/><Route path="/calm" element={<Calm/>}/><Route path="/assistant" element={<Assistant/>}/><Route path="/history" element={<History/>}/><Route path="/privacy" element={<Privacy/>}/></>}
      <Route path="*" element={<Navigate to="/"/>}/>
    </Routes></main></>
}
