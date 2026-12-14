// Sun/moon key light (with a shadow frustum that follows the player), hemisphere
// fill and a faint ambient. All values come from the celestial clock.
import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { celestialState as S } from '../celestial/celestialUniforms.js'
import { runtime } from '../core/runtime.js'
import { useWorldStore } from '../store/worldStore.js'

export default function Lighting() {
  const sun = useRef(), hemi = useRef(), amb = useRef()
  const q = useWorldStore((s) => s.qualitySettings())
  useEffect(() => {
    const l = sun.current
    l.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize)
    l.shadow.map?.dispose(); l.shadow.map = null
    const c = l.shadow.camera
    c.left = -45; c.right = 45; c.top = 45; c.bottom = -45; c.near = 1; c.far = 220
    c.updateProjectionMatrix()
    l.shadow.bias = -0.0006
    l.shadow.normalBias = 0.04
  }, [q.shadowMapSize])
  useFrame(() => {
    const p = runtime.player.position
    const l = sun.current
    // Snap the shadow camera to texel-sized steps to avoid shimmering.
    const step = 90 / q.shadowMapSize
    const tx = Math.round(p.x / step) * step, tz = Math.round(p.z / step) * step
    l.target.position.set(tx, p.y, tz)
    l.position.set(tx + S.lightDir.x * 120, p.y + Math.max(S.lightDir.y, 0.15) * 120, tz + S.lightDir.z * 120)
    l.target.updateMatrixWorld()
    l.color.copy(S.lightColor)
    l.intensity = S.lightIntensity
    hemi.current.color.copy(S.hemiSky)
    hemi.current.groundColor.copy(S.hemiGround)
    hemi.current.intensity = S.hemiIntensity * 1.1
    amb.current.color.copy(S.hemiSky)
    amb.current.intensity = 0.12
  })
  return (
    <>
      <directionalLight ref={sun} castShadow={q.shadows} />
      <hemisphereLight ref={hemi} />
      <ambientLight ref={amb} />
    </>
  )
}
