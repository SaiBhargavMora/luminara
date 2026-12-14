// Performance monitor (toggle with F3 or in Settings). Writes straight to a DOM
// node a few times per second; never re-renders React.
import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { runtime } from '../core/runtime.js'
import { useWorldStore } from '../store/worldStore.js'

export default function StatsProbe() {
  const { gl } = useThree()
  const acc = useRef({ t: 0, frames: 0 })
  useFrame((_, dt) => {
    const a = acc.current
    // gl.info accumulates over every pass of the previous frame (autoReset is off)
    a.calls = gl.info.render.calls; a.tris = gl.info.render.triangles
    gl.info.reset()
    a.t += dt; a.frames++
    if (a.t < 0.5) return
    const el = document.getElementById('luminara-stats')
    const show = useWorldStore.getState().settings.showStats
    if (el) {
      el.style.display = show ? 'block' : 'none'
      if (show) {
        const info = gl.info
        const mem = performance.memory ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB` : 'n/a'
        const p = runtime.player.position
        el.textContent = `FPS ${(a.frames / a.t).toFixed(0)}  ·  draw calls ${a.calls} (all passes)  ·  tris ${(a.tris / 1000).toFixed(0)}k\n` +
          `geometries ${info.memory.geometries}  ·  textures ${info.memory.textures}  ·  JS heap ${mem}\n` +
          `chunks ${runtime.stats.chunksLoaded} (physics ${runtime.stats.physicsChunks})  ·  last chunk build ${runtime.stats.chunkBuildMs.toFixed(1)} ms\n` +
          `pos ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}  ·  time ${(runtime.clockTime % 1).toFixed(3)}`
      }
    }
    runtime.stats.fps = a.frames / a.t
    runtime.stats.calls = a.calls
    runtime.stats.triangles = a.tris
    a.t = 0; a.frames = 0
  }, -100)
  return null
}
