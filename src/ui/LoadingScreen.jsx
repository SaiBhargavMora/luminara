import { useMemo } from 'react'
import { useWorldStore } from '../store/worldStore.js'

export function StarBackdrop() {
  const stars = useMemo(() => Array.from({ length: 90 }, (_, i) => ({
    left: `${(i * 37.3) % 100}%`, top: `${(i * 61.7) % 100}%`, size: 1 + ((i * 7) % 3), delay: `${(i % 9) * 0.45}s`,
  })), [])
  return (
    <div className="backdrop">
      <div className="aurora a1" /><div className="aurora a2" /><div className="aurora a3" />
      {stars.map((s, i) => <span key={i} className="star" style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay }} />)}
      <div className="planet" />
    </div>
  )
}

export default function LoadingScreen() {
  const p = useWorldStore((s) => s.loadProgress)
  const label = useWorldStore((s) => s.loadLabel)
  return (
    <div className="loading">
      <StarBackdrop />
      <div className="loading-inner">
        <h1 className="title">LUMINARA</h1>
        <p className="tagline">The Little World of Endless Wonder.</p>
        <div className="progress"><div className="bar" style={{ width: `${Math.round(p * 100)}%` }} /></div>
        <p className="progress-label">{label} · {Math.round(p * 100)}%</p>
      </div>
    </div>
  )
}
