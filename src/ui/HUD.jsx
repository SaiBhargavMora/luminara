import { useEffect, useState } from 'react'
import { useWorldStore } from '../store/worldStore.js'

export default function HUD() {
  const toasts = useWorldStore((s) => s.toasts)
  const phaseName = useWorldStore((s) => s.celestialPhase)
  const [hint, setHint] = useState(true)
  useEffect(() => { const t = setTimeout(() => setHint(false), 22000); return () => clearTimeout(t) }, [])
  return (
    <div className="hud">
      <div className="celestial-phase" key={phaseName}>{phaseName}</div>
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.kind === 'region' && t.isNew && <span className="eyebrow">Discovered</span>}
            {t.kind === 'celestial' && <span className="eyebrow">Celestial event</span>}
            {t.kind === 'place' && <span className="eyebrow">Place found</span>}
            <span className="toast-title">{t.title}</span>
            <span className="toast-body">{t.body}</span>
          </div>
        ))}
      </div>
      {hint && (
        <div className="controls-hint">
          <span><b>WASD</b> move</span><span><b>Shift</b> run</span><span><b>Space</b> jump</span><span><b>Mouse</b> look</span><span><b>Wheel</b> zoom</span><span><b>M</b> mute</span><span><b>Esc</b> pause</span>
        </div>
      )}
    </div>
  )
}
