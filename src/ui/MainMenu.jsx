import { useWorldStore } from '../store/worldStore.js'

export default function MainMenu({ onEnter, onContinue }) {
  const hasSave = useWorldStore((s) => s.hasSave)
  const setOverlay = useWorldStore((s) => s.setOverlay)
  const overlay = useWorldStore((s) => s.overlay)
  if (overlay) return null
  return (
    <div className="menu">
      <div className="menu-card">
        <h1 className="title small">LUMINARA</h1>
        <p className="tagline">The Little World of Endless Wonder.</p>
        <nav>
          <button className="primary" onClick={onEnter}>{hasSave ? 'Begin a New Journey' : 'Enter Luminara'}</button>
          {hasSave && <button onClick={onContinue}>Continue</button>}
          <button onClick={() => setOverlay('settings')}>Settings</button>
          <button onClick={() => setOverlay('about')}>About</button>
        </nav>
      </div>
    </div>
  )
}
