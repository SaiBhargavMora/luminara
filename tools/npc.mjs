// Villager test: report schedules/positions at several hours, screenshot the market
// and square, talk to the nearest villager, enter the bakery to see the baker at work.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export default async function (page, out) {
  const report = () => page.evaluate(() => {
    const L = window.__luminara
    return L.villagers.map((v) => `${v.def.id}:${v.mode}${v.building ? '@' + v.building : ''}${v.path ? '>walk' : ''}:${v.clip}:${v.x.toFixed(0)},${v.z.toFixed(0)}`).join('  ')
  })
  const graph = await page.evaluate(() => { const g = window.__luminara.navGraph(); return { nodes: g.nodes.length, edges: g.nodes.reduce((a, n) => a + n.edges.length, 0) / 2, isolated: g.nodes.filter((n) => !n.edges.length).length } })
  console.log('graph', JSON.stringify(graph))
  const shots = JSON.parse(process.env.NPCVIEWS || '[]')
  for (const [i, v] of shots.entries()) {
    await page.evaluate((v) => {
      const L = window.__luminara
      if (v.t != null) L.runtime.clockTime = v.t
      if (v.pos) L.runtime.teleport = { x: v.pos[0], y: 3, z: v.pos[1], facing: v.yaw + Math.PI, yaw: v.yaw }
      L.runtime.camera.pitch = v.pitch ?? 0.2; L.runtime.camera.distance = v.dist ?? 6
    }, v)
    await sleep(v.wait ?? 8000)
    console.log('view', i, 'hour', await page.evaluate(() => window.__luminara.hourOf(window.__luminara.runtime.clockTime).toFixed(2)))
    console.log(await report())
    if (v.talk) {
      await page.keyboard.press('KeyE'); await sleep(1500)
      console.log('dialogue', JSON.stringify(await page.evaluate(() => window.__luminara.store.getState().dialogue)), 'prompt', JSON.stringify(await page.evaluate(() => window.__luminara.store.getState().prompt)))
    }
    if (v.enter) { await page.evaluate((id) => window.__luminara.travel.enterInterior(id), v.enter); await sleep(3500); await page.evaluate((v) => { const c = window.__luminara.runtime.camera; c.yaw = v.inYaw ?? 0; c.pitch = 0.3; c.distance = 4.5 }, v); await sleep(1500) }
    await page.screenshot({ path: out.replace('.png', `-${i}.png`) })
    if (v.enter) { await page.evaluate(() => window.__luminara.travel.exitInterior()); await sleep(2500) }
  }
}
