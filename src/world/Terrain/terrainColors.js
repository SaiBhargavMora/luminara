// Stylised terrain palette driven by biome masks, height and slope.
import * as THREE from 'three'
import { RIVER } from '../Regions/regions.js'
import { SQUARE } from '../Regions/settlements.js'

const C = (h) => new THREE.Color(h)
const grassA = C('#7fa35e'), grassB = C('#A7BD8A'), grassWarm = C('#b5bd78')
const woodsA = C('#4c6e42'), woodsB = C('#5f7f4c'), woodsViolet = C('#5e6a5e')
const heartGrass = C('#86c2a2')
const ruinsA = C('#8b9877'), ruinsStone = C('#a39d90')
const dirt = C('#b39a74'), pathStone = C('#a99c88')
const sand = C('#d3c095'), wetSand = C('#a59a7c'), bed = C('#5f7d74')
const rock = C('#8a8580'), mountainRock = C('#7a7687'), peak = C('#d9d3e8')
const cobble = C('#b5a893'), pebble = C('#8f8a7c')
const tmp = new THREE.Color()

// smoothstep(x, edgeA, edgeB) that also supports descending edges
const sm = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export function terrainColor(b, ny, out) {
  const h = b.height
  // Base meadow with patchy variation.
  out.copy(grassA).lerp(grassB, 0.35 + 0.35 * b.patch + 0.15 * b.variation)
  out.lerp(grassWarm, sm(b.patch, 0.2, 0.7) * 0.4 * (1 - b.woods))
  if (b.hills > 0) out.lerp(tmp.copy(grassB).lerp(grassWarm, 0.4 + 0.3 * b.variation), b.hills * 0.5)
  if (b.woods > 0) out.lerp(tmp.copy(woodsA).lerp(woodsB, 0.5 + 0.5 * b.variation).lerp(woodsViolet, sm(b.patch, 0.3, 0.8) * 0.4), b.woods * 0.9)
  if (b.heart > 0) out.lerp(heartGrass, b.heart * 0.6)
  if (b.ruins > 0) out.lerp(tmp.copy(ruinsA).lerp(ruinsStone, sm(b.variation, 0.1, 0.6) * 0.6), b.ruins * 0.85)
  // Village square cobbles
  const dsq = Math.hypot(b.x - SQUARE.x, b.z - SQUARE.z)
  if (dsq < SQUARE.radius + 1.5) out.lerp(tmp.copy(cobble).multiplyScalar(0.92 + b.variation * 0.08), sm(dsq, SQUARE.radius + 1.5, SQUARE.radius - 0.5))
  // Building yards: trodden earth fading into the lawn
  if (b.pad > 0) out.lerp(tmp.copy(dirt).lerp(grassWarm, 0.45 + 0.3 * b.variation), b.pad * 0.35)
  // Stream beds: pebbles
  if (b.stream !== undefined && b.stream < 2.6) out.lerp(tmp.copy(pebble).multiplyScalar(0.9 + b.variation * 0.2), sm(b.stream, 2.6, 1.0) * 0.85)
  // Paths
  if (b.path < 3) out.lerp(tmp.copy(dirt).lerp(cobble, Math.min(1, b.ruins + b.village * 1.4)).multiplyScalar(0.94 + 0.1 * b.variation), sm(b.path, 2.4, 0.9) * 0.92)
  // Shores and beds
  if (h < 1.4) out.lerp(sand, sm(h, 1.4, 0.5) * (b.river < RIVER.width + 10 ? 0.75 : 0.9))
  if (h < 0.3) out.lerp(wetSand, sm(h, 0.3, -0.3))
  if (h < -0.4) out.lerp(bed, sm(h, -0.4, -2.5))
  // Slopes -> rock; high mountains -> violet stone and pale peaks.
  out.lerp(rock, sm(ny, 0.82, 0.62) * 0.85)
  if (h > 16) out.lerp(mountainRock, sm(h, 16, 34) * 0.85)
  if (h > 55) out.lerp(peak, sm(h, 55, 85) * sm(ny, 0.5, 0.8))
  return out
}

/** How much of a point is paved (cobbles) and how much is a dirt track, 0..1 each. */
export function groundKind(b, out) {
  const dsq = Math.hypot(b.x - SQUARE.x, b.z - SQUARE.z)
  const square = sm(dsq, SQUARE.radius + 1.5, SQUARE.radius - 0.5)
  const path = b.path < 3 ? sm(b.path, 2.4, 0.9) : 0
  const paved = Math.max(square, path * Math.min(1, b.ruins + b.village * 1.4))
  out[0] = paved
  out[1] = Math.max(0, path - paved) + (b.pad > 0 ? b.pad * 0.3 : 0)
  return out
}
