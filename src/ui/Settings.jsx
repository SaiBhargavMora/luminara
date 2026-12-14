import { CONFIG } from '../core/GameConfig.js'
import { useWorldStore } from '../store/worldStore.js'

export default function Settings() {
  const { quality, settings, setQuality, setSetting, setOverlay } = useWorldStore()
  return (
    <div className="overlay">
      <div className="panel wide">
        <h2>Settings</h2>
        <div className="row">
          <label>Graphics quality</label>
          <div className="seg">
            {Object.entries(CONFIG.quality).map(([k, v]) => (
              <button key={k} className={quality === k ? 'on' : ''} onClick={() => setQuality(k)}>{v.label}</button>
            ))}
          </div>
        </div>
        <div className="row">
          <label>Mouse sensitivity</label>
          <input type="range" min="0.3" max="2.5" step="0.05" value={settings.sensitivity} onChange={(e) => setSetting('sensitivity', parseFloat(e.target.value))} />
        </div>
        <div className="row">
          <label>Invert vertical look</label>
          <input type="checkbox" checked={settings.invertY} onChange={(e) => setSetting('invertY', e.target.checked)} />
        </div>
        <div className="row">
          <label>Flow of time</label>
          <div className="seg">
            {[[0, 'Still'], [1, 'Gentle'], [6, 'Swift']].map(([v, l]) => (
              <button key={v} className={settings.timeSpeed === v ? 'on' : ''} onClick={() => setSetting('timeSpeed', v)}>{l}</button>
            ))}
          </div>
        </div>
        <div className="row">
          <label>Performance overlay (F3)</label>
          <input type="checkbox" checked={settings.showStats} onChange={(e) => setSetting('showStats', e.target.checked)} />
        </div>
        {[['master', 'Master volume'], ['music', 'Music'], ['ambience', 'World ambience'], ['sfx', 'Effects and footsteps'], ['ui', 'Menu sounds']].map(([k, label]) => (
          <div className="row" key={k}>
            <label>{label}</label>
            <input type="range" min="0" max="1" step="0.01" value={settings.audio?.[k] ?? 0.8} onChange={(e) => setSetting('audio', { ...settings.audio, [k]: parseFloat(e.target.value) })} />
          </div>
        ))}
        <div className="row">
          <label>Mute all sound (M)</label>
          <input type="checkbox" checked={!!settings.audio?.muted} onChange={(e) => setSetting('audio', { ...settings.audio, muted: e.target.checked })} />
        </div>
        <nav><button className="primary" onClick={() => setOverlay(null)}>Done</button></nav>
      </div>
    </div>
  )
}
