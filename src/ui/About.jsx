import { useWorldStore } from '../store/worldStore.js'

export default function About() {
  const setOverlay = useWorldStore((s) => s.setOverlay)
  return (
    <div className="overlay">
      <div className="panel wide lore">
        <h2>About Luminara</h2>
        <p>Before maps were drawn, before kingdoms were built, there was a little world hidden between the stars. They called it Luminara.</p>
        <p>Long ago, an ancient celestial tree known as the Heart of Luminara awakened beneath the valley. Its light spread across the land, giving life to forests, rivers, flowers and creatures. Above it, the heavens became alive.</p>
        <p>Nobody knows everything about it. And that is the point.</p>
        <p className="muted">Prototype 0.1 · All geometry, shaders and textures are procedural and original to this project. Built with React, Three.js, React Three Fiber, Drei, Rapier and Zustand.</p>
        <nav><button className="primary" onClick={() => setOverlay(null)}>Close</button></nav>
      </div>
    </div>
  )
}
