// Close-up turnaround of the player character: front, side, back, and night.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export default async function (page, out) {
  const views = [{ yaw: Math.PI, t: 0.1 }, { yaw: Math.PI / 2 + 0.4, t: 0.1 }, { yaw: 0, t: 0.1 }, { yaw: Math.PI - 0.5, t: 0.62 }]
  for (const [i, v] of views.entries()) {
    await page.evaluate((v) => {
      const L = window.__luminara
      L.runtime.clockTime = v.t
      L.runtime.camera.yaw = v.yaw; L.runtime.camera.pitch = 0.12; L.runtime.camera.distance = 2.0
    }, v)
    await sleep(3500)
    await page.screenshot({ path: out.replace('.png', `-${i}.png`) })
  }
}
