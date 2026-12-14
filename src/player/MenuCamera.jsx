// Slow cinematic orbit used behind the main menu and loading-to-menu transition.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { runtime } from '../core/runtime.js'
import { getHeight } from '../world/Terrain/heightfield.js'
import { HEART_TREE } from '../world/Regions/regions.js'

export default function MenuCamera() {
  const { camera } = useThree()
  useEffect(() => { camera.fov = 50; camera.updateProjectionMatrix() }, [camera])
  useFrame(() => {
    const t = runtime.elapsed * 0.02 + 0.9
    const cx = HEART_TREE.x + 8, cz = HEART_TREE.z + 14
    const r = 46
    const x = cx + Math.sin(t) * r, z = cz + Math.cos(t) * r
    const y = Math.max(getHeight(x, z), 0) + 9
    camera.position.set(x, y, z)
    camera.lookAt(cx, getHeight(cx, cz) + 11, cz)
    // keep streaming focused around the view
    runtime.player.position.set(cx, getHeight(cx, cz), cz)
  }, -1)
  return null
}
