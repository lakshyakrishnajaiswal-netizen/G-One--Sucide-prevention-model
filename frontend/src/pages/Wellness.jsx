import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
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

const PEACEFUL_QUOTES = [
  'Breathe in calm, breathe out everything you do not need to carry right now.',
  'You do not have to solve your whole week in one evening — just stay gentle with this minute.',
  'Like a tree in quiet soil, healing happens slowly and steadily beneath the surface.',
  'Notice your shoulders, soften your jaw, and let this breath anchor you.',
  'It is okay to rest before you feel completely finished.',
  'Even the smallest pause is a real act of care toward yourself.',
  'Thoughts pass like clouds across a wide sky; you do not have to chase every one.',
  'You are allowed to take up space, breathe slowly, and ask for warmth.',
  'One steady breath at a time is more than enough for right now.',
  'Quiet moments are not empty — they are where your strength gathers again.',
]

function shuffleQuotes() {
  const arr = [...PEACEFUL_QUOTES]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function GrowingTree({ progress }) {
  const p = Math.max(0, Math.min(1, progress))
  const trunkH = 26 + p * 84
  const trunkTopY = 205 - trunkH
  const branchScale = Math.max(0, (p - 0.18) / 0.82)
  const leafScale = Math.max(0, (p - 0.35) / 0.65)
  const bloomScale = Math.max(0, (p - 0.65) / 0.35)
  const stageText = p === 0
    ? 'Seed planted — press Start to grow your calm tree'
    : p < 0.3
      ? 'Sprouting gently…'
      : p < 0.65
        ? 'Growing steady branches and leaves…'
        : p < 1
          ? 'Canopy opening in peace…'
          : 'Your tree is in full bloom 🌸'

  return (
    <div className="tree-stage">
      <svg viewBox="0 0 260 230" width="250" height="220" role="img" aria-label={`Growing meditation tree ${Math.round(p * 100)}%`}>
        <ellipse cx="130" cy="210" rx="88" ry="11" fill="#cfe6cb" />
        {/* Seed */}
        <ellipse cx="130" cy="206" rx="7" ry="4" fill="#7c5636" opacity={p < 0.15 ? 1 : 0.4} />
        {/* Trunk */}
        <path
          d={`M130 206 Q128 ${206 - trunkH * 0.5} 130 ${trunkTopY}`}
          stroke="#7b5536"
          strokeWidth={4 + p * 7}
          strokeLinecap="round"
          fill="none"
        />
        {/* Branches */}
        {branchScale > 0 && (
          <g stroke="#7b5536" strokeWidth={2 + branchScale * 3} strokeLinecap="round" fill="none" opacity={Math.min(1, branchScale * 1.4)}>
            <path d={`M130 ${trunkTopY + 34} Q${130 - 24 * branchScale} ${trunkTopY + 18} ${130 - 44 * branchScale} ${trunkTopY + 4}`} />
            <path d={`M130 ${trunkTopY + 28} Q${130 + 24 * branchScale} ${trunkTopY + 12} ${130 + 44 * branchScale} ${trunkTopY - 2}`} />
            <path d={`M130 ${trunkTopY + 14} Q${130 - 16 * branchScale} ${trunkTopY - 4} ${130 - 28 * branchScale} ${trunkTopY - 18}`} />
            <path d={`M130 ${trunkTopY + 10} Q${130 + 18 * branchScale} ${trunkTopY - 6} ${130 + 30 * branchScale} ${trunkTopY - 20}`} />
          </g>
        )}
        {/* Canopy Leaves */}
        {leafScale > 0 && (
          <g opacity={Math.min(0.95, leafScale)}>
            <circle cx="130" cy={trunkTopY - 18} r={28 * leafScale} fill="#5ca46a" />
            <circle cx={130 - 34 * leafScale} cy={trunkTopY + 2} r={24 * leafScale} fill="#72b87e" />
            <circle cx={130 + 34 * leafScale} cy={trunkTopY} r={24 * leafScale} fill="#72b87e" />
            <circle cx={130 - 18 * leafScale} cy={trunkTopY - 32 * leafScale} r={22 * leafScale} fill="#88c990" />
            <circle cx={130 + 20 * leafScale} cy={trunkTopY - 30 * leafScale} r={22 * leafScale} fill="#88c990" />
          </g>
        )}
        {/* Blossoms */}
        {bloomScale > 0 && (
          <g opacity={bloomScale}>
            {[
              [104, trunkTopY - 10, '#f29bb2'],
              [154, trunkTopY - 14, '#f4c34f'],
              [130, trunkTopY - 36, '#f29bb2'],
              [88, trunkTopY + 8, '#b9a3e8'],
              [170, trunkTopY + 6, '#f29bb2'],
            ].map(([bx, by, col], i) => (
              <circle key={i} cx={bx} cy={by} r={5.5 * bloomScale} fill={col} />
            ))}
          </g>
        )}
      </svg>
      <p className="small" style={{ margin: '4px 0 0' }}><b>{stageText}</b></p>
    </div>
  )
}

export function Calm() {
  const [duration, setDuration] = useState(180)
  const [remaining, setRemaining] = useState(180)
  const [running, setRunning] = useState(false)
  const [quotes, setQuotes] = useState(() => shuffleQuotes())
  const [quoteIdx, setQuoteIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const audio = useRef()

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      setRemaining(prev => {
        if (prev <= 1) {
          setRunning(false)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [running])

  useEffect(() => {
    if (!running) return
    const qTimer = setInterval(() => {
      setQuoteIdx(i => (i + 1) % quotes.length)
    }, 12000)
    return () => clearInterval(qTimer)
  }, [running, quotes.length])

  useEffect(() => () => audio.current?.close(), [])

  function pickDuration(sec) {
    setRunning(false)
    setDuration(sec)
    setRemaining(sec)
    setQuotes(shuffleQuotes())
    setQuoteIdx(0)
  }

  function toggleTimer() {
    if (remaining === 0) {
      setRemaining(duration)
      setQuotes(shuffleQuotes())
      setQuoteIdx(0)
      setRunning(true)
    } else {
      setRunning(!running)
    }
  }

  function resetTimer() {
    setRunning(false)
    setRemaining(duration)
    setQuotes(shuffleQuotes())
    setQuoteIdx(0)
  }

  function sound() {
    if (playing) { audio.current.close(); audio.current = null; return setPlaying(false) }
    const c = new AudioContext(), g = c.createGain(); g.gain.value = 0.03; g.connect(c.destination)
    ;[174, 261, 329].forEach(f => { const o = c.createOscillator(); o.frequency.value = f; o.connect(g); o.start() })
    audio.current = c; setPlaying(true)
  }

  const progress = duration > 0 ? (duration - remaining) / duration : 0
  const mins = String(Math.floor(remaining / 60)).padStart(2, '0')
  const secs = String(remaining % 60).padStart(2, '0')
  const radius = 88
  const circ = 2 * Math.PI * radius

  return <>
    <h1>Calm &amp; Guided Meditation</h1>
    <div className="card">
      <div className="meditation-grid">
        <div className="center">
          <div className="chips" style={{ justifyContent: 'center', marginBottom: 12 }}>
            {[[60, '1 min'], [180, '3 min'], [300, '5 min']].map(([sec, lbl]) => (
              <button key={sec} type="button" className={duration === sec ? 'on' : ''} onClick={() => pickDuration(sec)}>{lbl}</button>
            ))}
          </div>

          <div className="timer-ring-wrap">
            <svg className="timer-ring" viewBox="0 0 200 200">
              <circle cx="100" cy="100" r={radius} fill="none" stroke="var(--soft)" strokeWidth="10" />
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={circ * (1 - progress)}
                style={{ transition: 'stroke-dashoffset 0.8s linear' }}
              />
            </svg>
            <div className="timer-time">
              <strong>{mins}:{secs}</strong>
              <span className="small">{Math.round(progress * 100)}% grown</span>
            </div>
          </div>

          <div>
            <button type="button" onClick={toggleTimer}>
              {remaining === 0 ? 'Meditate again' : running ? 'Pause' : 'Start meditation'}
            </button>
            <button type="button" className="ghost" onClick={resetTimer}>Reset</button>
            <button type="button" className="ghost" onClick={sound}>{playing ? 'Stop sound' : 'Ambient tone'}</button>
          </div>
        </div>

        <div>
          <GrowingTree progress={progress} />
          <div className="center">
            <p className="peace-quote" aria-live="polite">“{quotes[quoteIdx]}”</p>
            <button
              type="button"
              className="ghost"
              style={{ marginTop: 10 }}
              onClick={() => setQuoteIdx(i => (i + 1) % quotes.length)}
            >
              Next peaceful quote ({quoteIdx + 1} / {quotes.length})
            </button>
          </div>
        </div>
      </div>
    </div>

    <div className="two-col">
      <div className="card"><h2>When stress builds up</h2>{[['Make it smaller', 'Pick one task and do only its first step.'], ['Move a little', 'A short walk or a stretch can give your mind a break.'], ['Talk to someone', 'Tell a friend, family member or counsellor what is on your mind.'], ['Protect your sleep', 'Try to keep a regular bedtime and put screens away before it.']].map(([t, b]) => <details key={t}><summary>{t}</summary><p>{b}</p></details>)}</div>
      <Quiz/>
    </div>
  </>
}

const quiz = [['Stress can affect sleep and concentration.', true], ['Asking for help is a sign of weakness.', false], ['A mental health screening is the same as a diagnosis.', false]]
function Quiz() {
  const [picked, setPicked] = useState({})
  return <div className="card"><h2>Myth or fact?</h2>{quiz.map(([q, a], i) => <div key={q}><p>{q}</p>{[true, false].map(v => <button key={String(v)} className="ghost" onClick={() => setPicked({ ...picked, [i]: v })}>{v ? 'Fact' : 'Myth'}</button>)}
    {i in picked && <span>{picked[i] === a ? 'Yes.' : 'Not quite.'} This is a {a ? 'fact' : 'myth'}.</span>}</div>)}</div>
}

const VOICE_URL = (import.meta.env.VITE_VOICE_AGENT_URL || '').trim()
const replies = {
  'I feel overwhelmed today': 'Take one slow breath with me. You do not need to carry everything at once — Simran is ready to listen whenever you want to talk.',
  'I have not been sleeping well': 'Poor sleep makes everything heavier. Share how your nights have felt with Simran or log it in your check-in so your doctor can help gently.',
  'I am hesitant to ask for help': 'Asking for help takes courage, not perfection. Help is always here, and your doctor is on your side.',
}

export function Assistant() {
  const [chat, setChat] = useState([])
  const u = user()
  const simranHref = VOICE_URL
    ? `${VOICE_URL}?patient_id=${encodeURIComponent(u?.patient_id || '')}&patient_name=${encodeURIComponent(u?.name || '')}`
    : ''

  return <>
    <h1>Simran — Your Care Companion</h1>
    <div className="card simran-hero">
      <div className="id-top" style={{ borderColor: 'rgba(36,64,47,.15)' }}>
        <div className="id-identity">
          <div className="avatar" aria-hidden="true">S</div>
          <div>
            <div className="eyebrow">PRIVATE VOICE CHECK-IN</div>
            <h2>Talk freely with Simran</h2>
            <p>Help is always here — it is completely okay to ask for help, even when you are unsure where to start.</p>
          </div>
        </div>
        {simranHref && (
          <button type="button" onClick={() => window.open(simranHref, '_blank', 'noopener,noreferrer')}>
            Start Voice Call with Simran
          </button>
        )}
      </div>

      <div className="trust-grid">
        <div className="trust-box">
          <b>Doctor-Only Sharing</b>
          <p className="small">Your check-ins and session summary go strictly to your doctor / care team. We do not sell, publish, or save your personal data for third parties.</p>
        </div>
        <div className="trust-box">
          <b>No Judgment, Friendly Space</b>
          <p className="small">Simran listens like a caring friend at your own pace. You can pause or stop at any moment.</p>
        </div>
        <div className="trust-box">
          <b>Always Supported</b>
          <p className="small">If things feel urgent right now, call Tele-MANAS <a href="tel:14416"><b>14416</b></a> (free, 24x7) or <a href="tel:112"><b>112</b></a>.</p>
        </div>
      </div>

      <div>
        {simranHref && (
          <button type="button" onClick={() => window.open(simranHref, '_blank', 'noopener,noreferrer')}>
            Talk to Simran Now
          </button>
        )}
        <Link className="btn helpbtn" to="/help">Get Help (24x7 Lines)</Link>
        <Link className="btn ghost" to="/checkin">Prefer a Written Check-in?</Link>
      </div>
    </div>

    <div className="card">
      <h2>Not ready to speak out loud yet? Try a gentle prompt</h2>
      <p className="small">Tap a prompt below for a quick reassuring note before you talk to Simran or your doctor.</p>
      {chat.map((q, i) => <div key={i} className="quote-card"><p><b>You:</b> {q}</p><p className="small">{replies[q]}</p></div>)}
      <div>{Object.keys(replies).map(q => <button key={q} className="ghost" onClick={() => setChat([...chat, q])}>{q}</button>)}</div>
    </div>
  </>
}

const MOOD_LABELS = ['', 'Very low', 'Low', 'Okay', 'Good', 'Great']
const MOOD_COLORS = ['#b3261e', '#e07a5f', '#f4c34f', '#7fb77e', '#3f7d4f']

export function History() {
  const { data, error } = useData('/api/me/checkins')
  if (!data) return <Status error={error}/>

  const trend = data.map((c, idx) => ({
    label: new Date(c.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    idx: idx + 1,
    mood: c.mood,
    sleep: c.sleep_hours,
  }))

  const moodCounts = [1, 2, 3, 4, 5].map((m, i) => ({
    name: MOOD_LABELS[m],
    value: data.filter(c => c.mood === m).length,
    color: MOOD_COLORS[i],
  })).filter(x => x.value > 0)

  return <>
    <h1>My History</h1>
    {data.length ? (
      <div className="two-col">
        <div className="card">
          <h2>Mood &amp; Sleep Trend</h2>
          <ResponsiveContainer height={260}>
            <LineChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="label" stroke="currentColor" />
              <YAxis domain={[0, 12]} stroke="currentColor" />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="mood" name="Mood (1-5)" stroke="#3f7d4f" strokeWidth={3} dot={{ r: 5 }} activeDot={{ r: 7 }} />
              <Line type="monotone" dataKey="sleep" name="Sleep (hrs)" stroke="#2f5d7c" strokeWidth={2.5} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <h2>Mood Distribution</h2>
          <ResponsiveContainer height={260}>
            <PieChart>
              <Pie data={moodCounts} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={86} label>
                {moodCounts.map(entry => <Cell key={entry.name} fill={entry.color} />)}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    ) : null}

    <div className="card">
      <h2>Check-in Log</h2>
      {data.length ? (
        <ul>
          {[...data].reverse().map(c => (
            <li key={c.checkin_id}>
              <b>{new Date(c.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</b>: mood {c.mood}/5 ({MOOD_LABELS[c.mood]}), slept {c.sleep_hours} h
              {c.note ? ` · “${c.note}”` : ''}
            </li>
          ))}
        </ul>
      ) : <p>No check-ins yet.</p>}
    </div>
  </>
}

export function Privacy() {
  const [done, setDone] = useState(false)
  return <><h1>Privacy centre</h1><div className="card"><p>You agreed at registration that your check-ins are stored and shared strictly with your doctor. To withdraw consent or delete your record, speak to your care team.</p>
    <button onClick={() => { ['Goals', 'Sleep', 'Gratitude', 'Appointments'].forEach(n => localStorage.removeItem(key(n))); setDone(true) }}>Delete my journal and requests on this device</button>{done && <p>Deleted.</p>}</div><HelpLines/></>
}
