// Luminara's custom celestial clock. Time runs 0 -> 1 per cycle and is mapped onto
// hand-authored atmosphere keyframes, blended smoothly (never switched abruptly).
// The celestial identity (stars, planets, aurora) never fully disappears.
import * as THREE from 'three'
import { celestialUniforms as U, celestialState as S } from './celestialUniforms.js'

const K = (t, name, o) => ({ t, name, ...o })
const KEYFRAMES = [
  K(0.0, 'Golden Twilight', { zenith: '#5d6fa6', horizon: '#f0c09a', glow: '#f2a184', light: '#ffcf96', lightI: 2.2, elev: 12, azim: 250, hemiSky: '#c7bfe0', hemiGround: '#7b6a58', hemiI: 0.85, fog: '#d8b4b2', fogD: 0.0027, stars: 0.18, aurora: 0.22, planets: 0.6, nebula: 0.18, glowAmt: 0.35, sunDisk: 1, exposure: 1.0 }),
  K(0.16, 'Golden Twilight', { zenith: '#6a8fc2', horizon: '#f2d6b0', glow: '#f3c08c', light: '#fff0d2', lightI: 2.8, elev: 30, azim: 215, hemiSky: '#cfd8ee', hemiGround: '#81745c', hemiI: 0.95, fog: '#d6d0c6', fogD: 0.0022, stars: 0.08, aurora: 0.12, planets: 0.5, nebula: 0.1, glowAmt: 0.15, sunDisk: 1, exposure: 1.0 }),
  K(0.36, 'Starfall Evening', { zenith: '#18264f', horizon: '#6e5f98', glow: '#d0809c', light: '#b9a9ea', lightI: 0.95, elev: 22, azim: 130, hemiSky: '#6c74ad', hemiGround: '#2c3142', hemiI: 0.75, fog: '#464a78', fogD: 0.0042, stars: 0.8, aurora: 0.62, planets: 0.95, nebula: 0.65, glowAmt: 0.85, sunDisk: 0, exposure: 1.05 }),
  K(0.55, 'Celestial Night', { zenith: '#080f2a', horizon: '#26365e', glow: '#4b5aa2', light: '#a7b2ff', lightI: 0.8, elev: 42, azim: 160, hemiSky: '#4f5d98', hemiGround: '#1b2130', hemiI: 0.62, fog: '#1d2746', fogD: 0.0058, stars: 1, aurora: 1, planets: 1, nebula: 1, glowAmt: 1, sunDisk: 0, exposure: 1.1 }),
  K(0.76, 'Celestial Night', { zenith: '#0a1130', horizon: '#2d3566', glow: '#6b5aa6', light: '#b1a8ff', lightI: 0.8, elev: 34, azim: 200, hemiSky: '#55599a', hemiGround: '#1d1f30', hemiI: 0.62, fog: '#232648', fogD: 0.0058, stars: 1, aurora: 0.9, planets: 1, nebula: 0.95, glowAmt: 1, sunDisk: 0, exposure: 1.1 }),
  K(0.9, 'Rose Dawn', { zenith: '#424d88', horizon: '#e3a7b6', glow: '#f2ad9c', light: '#ffc2ae', lightI: 1.6, elev: 7, azim: 80, hemiSky: '#a99cc8', hemiGround: '#5d5058', hemiI: 0.75, fog: '#b498b0', fogD: 0.0032, stars: 0.4, aurora: 0.42, planets: 0.8, nebula: 0.35, glowAmt: 0.6, sunDisk: 1, exposure: 1.0 }),
]
// Pre-convert colours.
const COLOR_KEYS = ['zenith', 'horizon', 'glow', 'light', 'hemiSky', 'hemiGround', 'fog']
for (const k of KEYFRAMES) for (const c of COLOR_KEYS) k[c] = new THREE.Color(k[c])

const tmpA = new THREE.Color(), tmpB = new THREE.Color()
const smooth = (x) => x * x * (3 - 2 * x)
const lerpAngle = (a, b, t) => { let d = ((b - a + 540) % 360) - 180; return a + d * t }

export function sampleCelestial(time) {
  const t = ((time % 1) + 1) % 1
  let i = KEYFRAMES.length - 1
  for (let k = 0; k < KEYFRAMES.length; k++) if (KEYFRAMES[k].t <= t) i = k
  const a = KEYFRAMES[i]
  const b = KEYFRAMES[(i + 1) % KEYFRAMES.length]
  const tb = b.t <= a.t ? b.t + 1 : b.t
  const f = smooth((t - a.t) / (tb - a.t))
  const num = (key) => a[key] + (b[key] - a[key]) * f
  const col = (key, out) => out.copy(a[key]).lerp(b[key], f)

  col('zenith', U.uZenith.value)
  col('horizon', U.uHorizon.value)
  col('glow', U.uHorizonGlow.value)
  col('light', U.uSunColor.value)
  U.uStarVis.value = num('stars')
  U.uPlanetVis.value = num('planets')
  U.uNebula.value = num('nebula')
  U.uGlow.value = num('glowAmt')
  U.uSunDisk.value = num('sunDisk')
  U.uNight.value = num('stars')
  U.uAurora.value = num('aurora')

  const elev = THREE.MathUtils.degToRad(num('elev'))
  const az = THREE.MathUtils.degToRad(lerpAngle(a.azim, b.azim, f))
  S.lightDir.set(Math.sin(az) * Math.cos(elev), Math.sin(elev), -Math.cos(az) * Math.cos(elev)).normalize()
  U.uSunDir.value.copy(S.lightDir)
  S.lightColor.copy(U.uSunColor.value)
  S.lightIntensity = num('lightI')
  col('hemiSky', S.hemiSky)
  col('hemiGround', S.hemiGround)
  S.hemiIntensity = num('hemiI')
  col('fog', S.fogColor)
  S.fogDensity = num('fogD')
  S.exposure = num('exposure')
  S.phaseName = f < 0.5 ? a.name : b.name
  S.time = t
  tmpA.set(0); tmpB.set(0)
  return S
}

export const PHASES = ['Golden Twilight', 'Starfall Evening', 'Celestial Night', 'Rose Dawn']
export const PHASE_TIMES = { 'Golden Twilight': 0.06, 'Starfall Evening': 0.38, 'Celestial Night': 0.58, 'Rose Dawn': 0.9 }
