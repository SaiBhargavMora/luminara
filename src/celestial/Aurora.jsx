import { useMemo } from 'react'
import { createAuroraMaterial, createCurtainGeometry } from './AuroraShader.js'

// Several layered curtains at different heights/arcs for depth.
const LAYERS = [
  { a0: -70, a1: 55, e0: 16, eh: 30, radius: 950, mat: { colorA: '#52ffb4', colorB: '#3fd6d0', colorC: '#a77cff', speed: 1, seed: 1.3, amplitude: 22, noiseScale: 1.2 } },
  { a0: -20, a1: 110, e0: 24, eh: 26, radius: 1000, mat: { colorA: '#41f0c0', colorB: '#668F91', colorC: '#d58ac8', speed: 0.8, seed: 4.1, amplitude: 18, intensity: 0.8, noiseScale: 1.6 } },
  { a0: 150, a1: 250, e0: 20, eh: 22, radius: 980, mat: { colorA: '#7dffb8', colorB: '#4fc7d8', colorC: '#9B85BB', speed: 0.9, seed: 7.7, amplitude: 16, intensity: 0.75, noiseScale: 1.4 } },
  { a0: -110, a1: -10, e0: 34, eh: 20, radius: 1050, mat: { colorA: '#66e8ff', colorB: '#6f9df0', colorC: '#D5B6C8', speed: 0.7, seed: 2.2, amplitude: 14, intensity: 0.55, noiseScale: 2 } },
]

export default function Aurora() {
  const layers = useMemo(() => LAYERS.map((l) => ({ geometry: createCurtainGeometry(l), material: createAuroraMaterial(l.mat) })), [])
  return layers.map((l, i) => <mesh key={i} geometry={l.geometry} material={l.material} renderOrder={-6} frustumCulled={false} />)
}
export { LAYERS as AURORA_LAYERS }
