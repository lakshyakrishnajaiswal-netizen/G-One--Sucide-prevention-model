import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, user } from '../api.js'
import { useData, Status, Garden, HelpLines } from '../ui.jsx'

export function Home() {
  const { data, error } = useData('/api/me/checkins')
  if (!data) return <Status error={error}/>
  const quotes = ['Small steps still count.', 'You can take today one hour at a time.', 'Rest is part of getting better.', 'It is okay to ask for company.']
  const affirm = ['I deserve the same kindness I give others.', 'My feelings are allowed to be here.', 'I do not have to do everything today.']
  const day = new Date().getDate(), days = new Set(data.map(c => new Date(c.created_at).toDateString())).size
  const last = data.at(-1)
  const tip = !last ? ['/checkin', 'Start with a check-in'] : last.sleep_hours < 6 ? ['/journal', 'Short on sleep? Try the sleep journal'] : last.mood <= 2 ? ['/calm', 'A breathing exercise may be a gentle start'] : ['/journal', 'Note something you appreciated today']
  return <><div className="card quote"><h2>{quotes[day % quotes.length]}</h2><p>Today’s affirmation: {affirm[day % affirm.length]}</p></div>
    <div className="tiles">{[['/journal', '📔 Goals, sleep and gratitude'], ['/calm', '🎧 Meditation and sounds'], ['/journal?tab=Appointments', '📅 Request an appointment'], ['/history', '📈 Weekly summary'], tip.map((x, i) => i ? '✨ ' + x : x), ['/privacy', '🔒 Privacy centre']].map(([to, t]) => <Link key={t} className="card" to={to}>{t}</Link>)}</div>
    <div className="card center"><p>Days you’ve checked in: {days}</p><h1>Hello, {user().name}</h1>
    <p>{data.length ? `Your garden has grown with ${data.length} check-in${data.length > 1 ? 's' : ''}.` : 'Your first check-in plants the first flower.'}</p>
    {data.length ? <Garden count={data.length}/> : <p className="seed">🌱</p>}
    <Link className="btn" to="/checkin">Start check-in</Link></div></>
}

const questions = ['Little interest or pleasure in doing things', 'Feeling down, depressed, or hopeless',
  'Trouble falling or staying asleep, or sleeping too much', 'Feeling tired or having little energy', 'Poor appetite or overeating',
  'Feeling bad about yourself, or that you are a failure or have let yourself or your family down',
  'Trouble concentrating on things, such as reading or watching television',
  'Moving or speaking so slowly that other people could have noticed, or being so restless that you move around a lot more than usual',
  'Thoughts that you would be better off dead, or of hurting yourself in some way']
const answers = ['Not at all', 'Several days', 'More than half the days', 'Nearly every day']

export function CheckIn() {
  const [mood, setMood] = useState(0), [phq9, setPhq] = useState(Array(9).fill(null))
  const [result, setResult] = useState(), [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault()
    if (!mood || phq9.includes(null)) return setError('Please pick a mood and answer all nine questions.')
    const f = new FormData(e.target)
    try { setResult(await api('/api/me/checkins', { mood, sleep_hours: Number(f.get('sleep')), note: f.get('note'), phq9 })) }
    catch (err) { setError(err.message + ' Your check-in was not saved. If you need support now, open Get Help.') }
  }
  if (result) return <>{result.show_help && <HelpLines/>}<div className="card center"><h1>Thank you for checking in</h1><Garden/><Link className="btn" to="/">Back home</Link></div></>
  return <form className="card" onSubmit={submit}><h1>Today’s check-in</h1>
    <fieldset><legend>How is your mood?</legend><div className="chips">{['Very low', 'Low', 'Okay', 'Good', 'Great'].map((t, i) =>
      <button type="button" key={t} className={mood === i + 1 ? 'on' : ''} aria-pressed={mood === i + 1} onClick={() => setMood(i + 1)}>{t}</button>)}</div></fieldset>
    <label>Hours of sleep last night<input name="sleep" type="number" min="0" max="24" step="0.5" required/></label>
    <label>Anything you want to note?<textarea name="note" rows="3"/></label>
    <h2>Over the last 2 weeks, how often have you been bothered by:</h2>
    {questions.map((q, i) => <fieldset key={q}><legend>{q}</legend><div className="chips">{answers.map((t, v) =>
      <button type="button" key={t} className={phq9[i] === v ? 'on' : ''} aria-pressed={phq9[i] === v} onClick={() => setPhq(phq9.map((x, j) => j === i ? v : x))}>{t}</button>)}</div></fieldset>)}
    {error && <p className="error" role="alert">{error}</p>}
    <button>Save check-in</button></form>
}
export const Help = () => <><HelpLines/><div className="card center"><p>You can also reach out to someone you trust and ask them to stay with you.</p><Garden/></div></>
