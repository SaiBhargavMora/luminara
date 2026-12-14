// Uniform objects shared by every sky, water and glow shader. The celestial clock
// writes them once per frame; materials reference the same objects, so there is
// no per-material bookkeeping and no React re-render.
import * as THREE from 'three'

export const celestialUniforms = {
  uTime: { value: 0 },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uHorizonGlow: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() },
  uSunColor: { value: new THREE.Color() },
  uSunDisk: { value: 1 },
  uStarVis: { value: 0 },
  uAurora: { value: 0 },
  uPlanetVis: { value: 1 },
  uNebula: { value: 0 },
  uGlow: { value: 0 },
  uNight: { value: 0 },
  uHaloBoost: { value: 1 },
  uConstellation: { value: 1 },
}

// Non-uniform state for lights and fog.
export const celestialState = {
  lightColor: new THREE.Color(),
  lightIntensity: 1,
  lightDir: new THREE.Vector3(0, 1, 0),
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
  hemiIntensity: 1,
  fogColor: new THREE.Color(),
  fogDensity: 0.005,
  exposure: 1,
  phaseName: 'Golden Twilight',
  time: 0,
}
