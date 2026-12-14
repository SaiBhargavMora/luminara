import { useWorldStore } from '../store/worldStore.js'

export default function PauseMenu({ onResume, onMenu }) {
  const setOverlay = useWorldStore((s) => s.setOverlay)
  const discovered = useWorldStore((s) => s.discovered)
  return (
    <div className="overlay">
      <div className="panel">
        <h2>Resting</h2>
        <p className="muted">Places discovered: {discovered.length}</p>
        <nav>
          <button className="primary" onClick={onResume}>Resume</button>
          <button onClick={() => setOverlay('settings')}>Settings</button>
          <button onClick={onMenu}>Save &amp; Return to Menu</button>
        </nav>
      </div>
    </div>
  )
}
