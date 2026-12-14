// Stages simulation states in the 3D village and photographs them:
// node tools/shot.mjs '<url>?autostart&debug' out.png 3000 tools/simvillage.mjs
import tour from './tour.mjs'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export default async function (page, out) {
  await page.evaluate(async () => {
    const { getWorld } = await import('/src/sim/live.js')
    const { makeBuilding, PLOTS } = await import('/src/sim/buildings.js')
    const w = getWorld()
    const stage = (plot, progress) => {
      const p = PLOTS.find((q) => q.id === plot)
      const b = w.buildings['n' + plot] || makeBuilding(w, { id: 'n' + plot, kind: 'house', capacity: 5, x: p.x, z: p.z, level: 0 })
      b.plot = plot; b.street = p.name
      b.project = progress < 100 ? { kind: 'build', need: { wood: 40, stone: 24 }, paid: true, progress, started: w.day, workers: [] } : null
      if (progress >= 100) { b.level = 1; b.condition = 100; b.households = ['staged'] }
    }
    stage('p1', 10); stage('p2', 45); stage('p3', 80); stage('p4', 100)
    w.buildings.store.condition = 40
    w.monuments.push({ id: 'mstaged', kind: 'statue', name: 'Statue of the Lantern Oath', honours: 'The Lantern Oath', day: w.day, place: 'square' })
  })
  await sleep(3500)
  // Stand in front of each staged plot looking back at it (yaw 0 looks north, -z).
  const { PLOTS } = await import('../src/sim/buildings.js')
  const { SQUARE, BUILDINGS } = await import('../src/world/Regions/settlements.js')
  const front = (x, z, rot, d) => [x + Math.sin(rot) * d, 6, z + Math.cos(rot) * d]
  const store = BUILDINGS.find((b) => b.id === 'store')
  const views = PLOTS.slice(0, 4).map((p) => ({ pos: front(p.x, p.z, p.rot, 7), yaw: p.rot + 0.35, pitch: 0.42, dist: 13, t: 0.12 }))
  views.push({ pos: front(store.x, store.z, store.rot, 7), yaw: store.rot, pitch: 0.25, dist: 9 })
  const th = 0.3 + Math.PI / 6 // first statue spot (see SimVillage.jsx)
  views.push({ pos: [SQUARE.x + Math.cos(th) * 4 - Math.sin(th) * 2.5, 6, SQUARE.z + Math.sin(th) * 4 + Math.cos(th) * 2.5], yaw: Math.atan2(-Math.cos(th), -Math.sin(th)) - 0.45, pitch: 0.12, dist: 4.5 })
  process.env.VIEWS ||= JSON.stringify(views)
  await tour(page, out)
}
