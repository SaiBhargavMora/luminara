import { useEffect, useState } from 'react'
import { useWorldStore } from '../store/worldStore.js'
import { runtime } from '../core/runtime.js'
import { hourOf, formatHour } from '../core/gameTime.js'

const WEATHER_NAMES = { clear: 'Clear', cloudy: 'Overcast', fog: 'Mist', rain: 'Rain', storm: 'Thunderstorm', snow: 'Snow' }

/** Time of day, weather and season, refreshed once a second (no per-frame renders). */
function useAlmanac() {
  const [a, setA] = useState('')
  useEffect(() => {
    const tick = () => { const w = runtime.weather; const season = w.season ? w.season[0].toUpperCase() + w.season.slice(1) : ''; setA(`${formatHour(hourOf(runtime.clockTime))} · ${WEATHER_NAMES[w.kind] ?? ''} · ${season}`) }
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id)
  }, [])
  return a
}

export default function HUD() {
  const toasts = useWorldStore((s) => s.toasts)
  const phaseName = useWorldStore((s) => s.celestialPhase)
  const prompt = useWorldStore((s) => s.prompt)
  const reading = useWorldStore((s) => s.reading)
  const dialogue = useWorldStore((s) => s.dialogue)
  const almanac = useAlmanac()
  const [hint, setHint] = useState(true)
  useEffect(() => { const t = setTimeout(() => setHint(false), 22000); return () => clearTimeout(t) }, [])
  return (
    <div className="hud">
      <div className="celestial-phase" key={phaseName}>{phaseName}</div>
      <div className="almanac">{almanac}</div>
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.kind === 'region' && t.isNew && <span className="eyebrow">Discovered</span>}
            {t.kind === 'celestial' && <span className="eyebrow">Celestial event</span>}
            {t.kind === 'place' && <span className="eyebrow">Place found</span>}
            {t.kind === 'chronicle' && <span className="eyebrow">The Chronicle · J</span>}
            <span className="toast-title">{t.title}</span>
            <span className="toast-body">{t.body}</span>
          </div>
        ))}
      </div>
      {prompt && !reading && (
        <div className="interact-prompt" key={prompt.verb + prompt.label}>
          <kbd>E</kbd><span className="verb">{prompt.verb}</span>{prompt.label && <span className="label">{prompt.label}</span>}
        </div>
      )}
      {dialogue && (
        <div className="dialogue">
          <div className="speaker">{dialogue.name}{dialogue.role && <span className="role"> · {dialogue.role}</span>}</div>
          <div className="line">{dialogue.text}</div>
        </div>
      )}
      {reading && (
        <div className="reading">
          <h2>{reading.title}</h2>
          <p>{reading.body}</p>
          <div className="close-hint"><kbd>E</kbd> close</div>
        </div>
      )}
      {hint && (
        <div className="controls-hint">
          <span><b>WASD</b> move</span><span><b>Shift</b> run</span><span><b>Space</b> jump</span><span><b>E</b> use</span><span><b>F</b> throw</span><span><b>Mouse</b> look</span><span><b>Wheel</b> zoom</span><span><b>Esc</b> pause</span>
        </div>
      )}
    </div>
  )
}
