import { useCallback, useEffect, useState } from 'react'

export function useData(path) {
  const [s, set] = useState({})
  const reload = useCallback(() => api(path).then(data => set({ data })).catch(e => set({ error: e.message })), [path])
  useEffect(() => { set({}); reload() }, [reload])
  return { ...s, reload }
}
import { api } from './api.js'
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
export const HelpLines = () => <div className="card help"><h2>You don’t have to handle this alone</h2>
  <p>Call Tele-MANAS on <a href="tel:14416">14416</a> to talk to someone.</p>
  <p>In an emergency, call <a href="tel:112">112</a>.</p></div>
