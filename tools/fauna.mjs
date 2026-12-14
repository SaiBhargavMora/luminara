// Wildlife test: spawn summary, then a close look at each kind of animal.
// FAUNAVIEWS='[{"kind":"sheep","dist":4,"yaw":0.5,"calm":true}]' or a pos.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export default async function (page, out) {
  const summary = await page.evaluate(() => { const c = {}; for (const a of window.__luminara.fauna) c[a.kind] = (c[a.kind] ?? 0) + 1; return c })
  console.log('fauna', JSON.stringify(summary))
  const views = JSON.parse(process.env.FAUNAVIEWS || '[]')
  for (const [i, v] of views.entries()) {
    const where = await page.evaluate((v) => {
      const L = window.__luminara
      L.runtime.debugCalm = !!v.calm
      if (v.t != null) L.runtime.clockTime = v.t
      let x, z, y = 40
      if (v.kind) { const a = L.fauna.filter((f) => f.kind === v.kind)[v.n ?? 0]; const oy = v.yaw + (v.side ?? 0.3); x = a.x + Math.sin(oy) * (v.off ?? 5); z = a.z + Math.cos(oy) * (v.off ?? 5); y = a.y + 1.5 } else { x = v.pos[0]; z = v.pos[1] }
      L.runtime.teleport = { x, y, z, facing: v.yaw + Math.PI, yaw: v.yaw }
      L.runtime.camera.pitch = v.pitch ?? 0.25; L.runtime.camera.distance = v.dist ?? 5
      return [x.toFixed(1), z.toFixed(1)]
    }, v)
    await sleep(v.wait ?? 7000)
    if (v.reyaw != null) { await page.evaluate((v) => { window.__luminara.runtime.camera.yaw = v.reyaw }, v); await sleep(1500) }
    const near = await page.evaluate(() => { const p = window.__luminara.runtime.player.position; return window.__luminara.fauna.filter((a) => Math.hypot(a.x - p.x, a.z - p.z) < 30).map((a) => `${a.kind}:${a.mode}:${Math.hypot(a.x - p.x, a.z - p.z).toFixed(1)}`).join(' ') })
    console.log('view', i, where.join(','), near)
    await page.screenshot({ path: out.replace('.png', `-${i}.png`) })
  }
}
