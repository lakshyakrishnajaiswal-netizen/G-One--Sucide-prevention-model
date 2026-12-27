import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'

export function useData(path) {
  const [s, set] = useState({})
  const reload = useCallback(() => api(path).then(data => set({ data })).catch(e => set({ error: e.message })), [path])
  useEffect(() => { set({}); reload() }, [reload])
  return { ...s, reload }
}

export const Status = ({ error }) => error
  ? <p className="error" role="alert">Couldn’t load this. {error} This does not mean there is nothing to show.</p>
  : <p>Loading…</p>

export function Flower({ x = 0, y = 0, size = 1, color = '#f4c34f', delay = 0 }) {
  return <g transform={`translate(${x} ${y}) scale(${size})`}><g className="bloom" style={{ animationDelay: `${delay}s` }}>
    {[0, 60, 120, 180, 240, 300].map(r => <ellipse key={r} rx="9" ry="17" cy="-16" fill={color} transform={`rotate(${r})`}/>)}
    <circle r="8" fill="#8a5a2b"/></g></g>
}

export function Garden({ count = 3 }) {
  const colors = ['#f4c34f', '#f29bb2', '#b9a3e8']
  return <svg className="garden" viewBox="0 0 420 170" role="img" aria-label="Flowers blooming">
    {Array.from({ length: Math.min(count, 7) }, (_, i) => {
      const x = 40 + i * 57, y = 55 + (i % 3) * 22
      return <g key={i}><path d={`M${x} 170 Q${x - 14} ${y + 50} ${x} ${y}`} stroke="#4f8a5b" strokeWidth="4" fill="none"/>
        <ellipse cx={x + 8} cy={y + 70} rx="13" ry="6" fill="#7fb77e" transform={`rotate(-30 ${x + 8} ${y + 70})`}/>
        <Flower x={x} y={y} color={colors[i % 3]} delay={i * 0.25}/></g>
    })}</svg>
}

export function BackgroundFlower() {
  return (
    <div className="bg-flower-wrap" aria-hidden="true">
      <svg className="bg-flower-svg" viewBox="0 0 300 300" fill="none">
        {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => (
          <ellipse
            key={deg}
            cx="150"
            cy="72"
            rx="24"
            ry="56"
            stroke="currentColor"
            strokeWidth="1.5"
            transform={`rotate(${deg} 150 150)`}
          />
        ))}
        <circle cx="150" cy="150" r="24" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="150" cy="150" r="108" stroke="currentColor" strokeWidth="0.9" strokeDasharray="5 7" />
      </svg>
    </div>
  )
}

export const HelpLines = () => <div className="card help"><h2>You don’t have to handle this alone</h2>
  <p>Call Tele-MANAS on <a href="tel:14416">14416</a> (free, 24x7) to talk to someone.</p>
  <p>In an emergency, call <a href="tel:112">112</a>.</p></div>
