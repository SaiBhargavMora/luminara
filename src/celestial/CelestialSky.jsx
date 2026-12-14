// Composition of the celestial environment. The whole sky follows the camera
// (so it is effectively at infinity); stars, nebula and planets sit on a slowly
// turning celestial sphere; the aurora belongs to the atmosphere and does not turn.
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import SkyDome from './SkyDome.jsx'
import Nebula from './Nebula.jsx'
import { Stars, Constellations } from './Starfield.jsx'
import Planets from './Planets.jsx'
import Aurora from './Aurora.jsx'
import ShootingStars from './ShootingStars.jsx'
import { CONFIG } from '../core/GameConfig.js'
import { runtime } from '../core/runtime.js'

export default function CelestialSky() {
  const root = useRef()
  const sphere = useRef()
  useFrame(({ camera }) => {
    root.current.position.copy(camera.position)
    // One full turn of the celestial sphere every four days, around a near-vertical pole.
    sphere.current.rotation.y = (runtime.clockTime / 4) * Math.PI * 2
  })
  return (
    <group ref={root}>
      <SkyDome />
      <group rotation={[0.22, 0, 0.12]}>
        <group ref={sphere}>
          <Nebula />
          <Stars />
          <Constellations />
          <Planets />
        </group>
      </group>
      <Aurora />
      <ShootingStars />
    </group>
  )
}
void CONFIG
