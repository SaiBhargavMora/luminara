// Sanity checks for hand-placed settlement layout: overlaps, paths, water, slopes.
import { BUILDINGS, SITES, FIELDS, MARKET, SQUARE } from '../src/world/Regions/settlements.js'
import { WINDMILLS, PATH_WIDTH, RIVER, STREAMS } from '../src/world/Regions/regions.js'
import { getHeight, pathDistance, riverDistance, streamDistance } from '../src/world/Terrain/heightfield.js'

const items = [
  ...BUILDINGS.map((b) => ({ id: b.id, x: b.x, z: b.z, rot: b.rot, hw: b.w / 2, hd: b.d / 2 })),
  ...SITES.filter((s) => s.kind !== 'dock').map((s) => ({ id: s.id, x: s.x, z: s.z, rot: s.rot, hw: s.kind === 'camp' ? 5 : 2.5, hd: s.kind === 'camp' ? 5 : 2.5 })),
  ...FIELDS.map((f, i) => ({ id: 'field' + i, x: f.x, z: f.z, rot: f.rot, hw: f.w / 2, hd: f.d / 2 })),
  ...MARKET.map((m, i) => ({ id: 'stall' + i, x: m.x, z: m.z, rot: m.rot, hw: 1.4, hd: 0.9 })),
  ...WINDMILLS.map((w, i) => ({ id: 'mill' + i, x: w.x, z: w.z, rot: w.rot, hw: 2.2, hd: 2.2 })),
  { id: 'fountain', x: SQUARE.x, z: SQUARE.z, rot: 0, hw: 3.4, hd: 3.4 },
]
const pts = (it) => {
  const out = []
  for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) {
    const lx = (i / 2) * it.hw, lz = (k / 2) * it.hd
    const c = Math.cos(it.rot), s = Math.sin(it.rot)
    out.push([it.x + lx * c + lz * s, it.z - lx * s + lz * c])
  }
  return out
}
let issues = 0
for (const it of items) {
  const P = pts(it)
  const path = Math.min(...P.map(([x, z]) => pathDistance(x, z)))
  const river = Math.min(...P.map(([x, z]) => riverDistance(x, z)))
  const stream = Math.min(...P.map(([x, z]) => streamDistance(x, z).d))
  const hs = P.map(([x, z]) => getHeight(x, z))
  const msg = []
  if (path < PATH_WIDTH + 0.3 && !it.id.startsWith('stall') && it.id !== 'fountain') msg.push(`on path (${path.toFixed(1)})`)
  if (river < RIVER.width + 1.5) msg.push(`in river (${river.toFixed(1)})`)
  if (stream < 3) msg.push(`in stream (${stream.toFixed(1)})`)
  if (Math.min(...hs) < 0.4) msg.push(`low ground (${Math.min(...hs).toFixed(2)})`)
  if (Math.max(...hs) - Math.min(...hs) > 0.6) msg.push(`uneven (${(Math.max(...hs) - Math.min(...hs)).toFixed(2)})`)
  if (msg.length) { issues++; console.log(it.id.padEnd(12), msg.join(', ')) }
}
for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
  const a = items[i], b = items[j]
  const ra = Math.hypot(a.hw, a.hd) * 0.85, rb = Math.hypot(b.hw, b.hd) * 0.85
  const d = Math.hypot(a.x - b.x, a.z - b.z)
  if (d < ra + rb) { issues++; console.log(`overlap ${a.id} / ${b.id} d=${d.toFixed(1)} need ${(ra + rb).toFixed(1)}`) }
}
for (const s of SITES.filter((s) => s.kind === 'dock')) console.log('dock', s.id, 'ground', getHeight(s.x, s.z).toFixed(2), 'river', riverDistance(s.x, s.z).toFixed(1))
console.log(issues ? `${issues} issues` : 'layout OK')
