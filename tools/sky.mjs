const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export default async function (page, out) {
  const views = JSON.parse(process.env.VIEWS || '[]')
  for (const [i, v] of views.entries()) {
    await page.evaluate((v) => {
      const L = window.__luminara
      if (v.t != null) L.runtime.clockTime = v.t
      if (v.yaw != null) L.runtime.camera.yaw = v.yaw
      if (v.pitch != null) L.runtime.camera.pitch = v.pitch
      if (v.dist != null) L.runtime.camera.distance = v.dist
      if (v.event) L.celestialEvents.trigger(v.event)
    }, v)
    await sleep(v.wait ?? 2500)
    await page.screenshot({ path: out.replace('.png', `-${i}.png`) })
  }
}
