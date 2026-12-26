import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { user } from '../api.js'
import { useData, Status, HelpLines } from '../ui.jsx'

const key = name => `gone-${user().patient_id}-${name}`
const read = k => JSON.parse(localStorage.getItem(k) || '[]')
const tabs = {
  Goals: ['A small goal for this week', 'text'],
  Sleep: ['Hours slept last night', 'number'],
  Gratitude: ['Something you appreciate', 'text'],
  Appointments: ['Preferred date for an appointment', 'date', 'Demo only: this request is saved on this device and is not sent to a doctor.'],
  Feedback: ['Feedback about the platform (no name attached)', 'text', 'Demo only: saved on this device and not sent yet.'],
}
function List({ name }) {
  const [label, type, warn] = tabs[name], k = name === 'Feedback' ? 'gone-feedback' : key(name)
  const [items, setItems] = useState(() => read(k))
  const put = next => { localStorage.setItem(k, JSON.stringify(next)); setItems(next) }
  return <form className="card" onSubmit={e => { e.preventDefault(); put([{ v: e.target.v.value, at: new Date().toLocaleDateString('en-IN') }, ...items]); e.target.reset() }}>
    {warn && <p className="small">{warn}</p>}<label>{label}<input name="v" type={type} step="0.5" min={type === 'number' ? 0 : undefined} max={type === 'number' ? 24 : undefined} required/></label><button>Save</button>
    <ul>{items.map((x, i) => <li key={i}>{x.v} <span className="small">({x.at})</span> <button type="button" className="ghost" onClick={() => put(items.filter((_, j) => j !== i))}>Remove</button></li>)}</ul></form>
}
export function Journal() {
  const [q, setQ] = useSearchParams(), tab = tabs[q.get('tab')] ? q.get('tab') : 'Goals'
  return <><h1>Journal</h1>{Object.keys(tabs).map(t => <button key={t} className={t === tab ? '' : 'ghost'} onClick={() => setQ({ tab: t })}>{t}</button>)}<List key={tab} name={tab}/></>
}
const steps = ['Sit comfortably and let your shoulders drop.', 'Breathe in slowly for four counts.', 'Breathe out for six counts.', 'Notice five things you can see.', 'Notice how your feet meet the floor.']
export function Calm() {
  const [step, setStep] = useState(-1), [playing, setPlaying] = useState(false), audio = useRef()
  useEffect(() => { if (step < 0) return; const t = setTimeout(() => setStep(step + 1 < steps.length ? step + 1 : -1), 15000); return () => clearTimeout(t) }, [step])
  useEffect(() => () => audio.current?.close(), [])
  function sound() {
    if (playing) { audio.current.close(); audio.current = null; return setPlaying(false) }
    const c = new AudioContext(), g = c.createGain(); g.gain.value = 0.03; g.connect(c.destination)
    ;[174, 261, 329].forEach(f => { const o = c.createOscillator(); o.frequency.value = f; o.connect(g); o.start() })
    audio.current = c; setPlaying(true)
  }
  return <><h1>Calm</h1><div className="card center"><div className="breathe" aria-hidden="true">🌸</div>
    <p aria-live="polite">{step < 0 ? 'Breathe in as the flower grows, out as it settles.' : steps[step]}</p>
    <button onClick={() => setStep(step < 0 ? 0 : -1)}>{step < 0 ? 'Start guided meditation' : 'Stop meditation'}</button>
    <button className="ghost" onClick={sound}>{playing ? 'Stop sound' : 'Play ambient tone'}</button></div>
    <div className="card"><h2>When stress builds up</h2>{[['Make it smaller', 'Pick one task and do only its first step.'], ['Move a little', 'A short walk or a stretch can give your mind a break.'], ['Talk to someone', 'Tell a friend, family member or counsellor what is on your mind.'], ['Protect your sleep', 'Try to keep a regular bedtime and put screens away before it.']].map(([t, b]) => <details key={t}><summary>{t}</summary><p>{b}</p></details>)}</div>
    <Quiz/></>
}
const quiz = [['Stress can affect sleep and concentration.', true], ['Asking for help is a sign of weakness.', false], ['A mental health screening is the same as a diagnosis.', false]]
function Quiz() {
  const [picked, setPicked] = useState({})
  return <div className="card"><h2>Myth or fact?</h2>{quiz.map(([q, a], i) => <div key={q}><p>{q}</p>{[true, false].map(v => <button key={String(v)} className="ghost" onClick={() => setPicked({ ...picked, [i]: v })}>{v ? 'Fact' : 'Myth'}</button>)}
    {i in picked && <span>{picked[i] === a ? 'Yes.' : 'Not quite.'} This is a {a ? 'fact' : 'myth'}.</span>}</div>)}</div>
}
const replies = { 'I feel stressed': 'That sounds like a lot. The Calm page has a breathing exercise you can try.', 'I can’t sleep': 'Poor sleep is hard. You can record it in your sleep journal and mention it to your doctor.', 'I want to talk to someone': 'You can call Tele-MANAS on 14416, or request an appointment from your journal.' }
export function Assistant() {
  const [chat, setChat] = useState([])
  return <><h1>Assistant</h1><div className="card"><p className="small">These are fixed replies, not a person or medical advice.</p><Link className="btn helpbtn" to="/help">Get Help</Link>
    {chat.map((q, i) => <div key={i}><p><b>You:</b> {q}</p><p>{replies[q]}</p></div>)}
    <div>{Object.keys(replies).map(q => <button key={q} className="ghost" onClick={() => setChat([...chat, q])}>{q}</button>)}</div></div></>
}
export function History() {
  const { data, error } = useData('/api/me/checkins')
  if (!data) return <Status error={error}/>
  const week = data.filter(c => Date.now() - new Date(c.created_at) < 7 * 864e5).map(c => ({ day: new Date(c.created_at).toLocaleDateString('en-IN', { weekday: 'short' }), mood: c.mood }))
  return <><h1>My history</h1><div className="card"><h2>Your mood this week</h2><ResponsiveContainer height={200}><LineChart data={week}><XAxis dataKey="day"/><YAxis domain={[1, 5]}/><Tooltip/><Line dataKey="mood" stroke="#3f7d4f" strokeWidth={3}/></LineChart></ResponsiveContainer></div>
    <div className="card">{data.length ? <ul>{[...data].reverse().map(c => <li key={c.checkin_id}>{new Date(c.created_at).toLocaleString('en-IN')}: mood {c.mood} of 5, slept {c.sleep_hours} h</li>)}</ul> : <p>No check-ins yet.</p>}</div></>
}
export function Privacy() {
  const [done, setDone] = useState(false)
  return <><h1>Privacy centre</h1><div className="card"><p>You agreed at registration that your check-ins are stored and shared with your doctor. To withdraw consent or delete your record, speak to your care team.</p>
    <button onClick={() => { ['Goals', 'Sleep', 'Gratitude', 'Appointments'].forEach(n => localStorage.removeItem(key(n))); setDone(true) }}>Delete my journal and requests on this device</button>{done && <p>Deleted.</p>}</div><HelpLines/></>
}
