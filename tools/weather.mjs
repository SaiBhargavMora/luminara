// Weather test: force each kind, let it settle, screenshot the same view.
// WEATHER='["clear","rain","storm","fog","snow"]' VIEW='{"pos":[-10,62],"yaw":3.4,"t":0.05}'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export default async function (page, out) {
  const kinds = JSON.parse(process.env.WEATHER || '["clear","rain","storm","fog","snow"]')
  const v = JSON.parse(process.env.VIEW || '{"pos":[-10,62],"yaw":3.4,"t":0.05}')
  await page.evaluate((v) => { const L = window.__luminara; L.runtime.clockTime = v.t; L.runtime.teleport = { x: v.pos[0], y: v.y ?? 5, z: v.pos[1], facing: v.yaw + Math.PI, yaw: v.yaw }; L.runtime.camera.pitch = v.pitch ?? 0.12; L.runtime.camera.distance = v.dist ?? 6 }, v)
  await sleep(5000)
  for (const k of kinds) {
    await page.evaluate((k) => { const W = window.__luminara.weather; W.setWeather(k, { seconds: 0.5 }); const w = window.__luminara.runtime.weather; if (k === 'rain' || k === 'storm') w.wet = 1; if (k === 'snow') w.snowCover = 1; else w.snowCover = 0; if (k !== 'rain' && k !== 'storm') w.wet = 0 }, k)
    await page.evaluate((t) => { window.__luminara.runtime.clockTime = t }, v.t)
    await sleep(6000)
    if (k === 'storm') {
      // wait for a lightning flash
      await page.evaluate(() => { const r = window.__luminara.runtime; r.weather.lightning = { n: 999, x: r.player.position.x - 160, z: r.player.position.z - 120, at: r.elapsed, dist: 200 } })
      await sleep(30)
    }
    const w = await page.evaluate(() => JSON.stringify(window.__luminara.runtime.weather, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v))
    console.log(k, w)
    await page.screenshot({ path: out.replace('.png', `-${k}.png`) })
  }
}
