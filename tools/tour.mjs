// Visits several places (teleporting the player) and captures each.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export default async function (page, out) {
  const views = JSON.parse(process.env.VIEWS || '[]')
  for (const [i, v] of views.entries()) {
    await page.evaluate((v) => {
      const L = window.__luminara
      if (v.t != null) L.runtime.clockTime = v.t
      if (v.pos) { const b = L.runtime.player.body; b.setNextKinematicTranslation({ x: v.pos[0], y: v.pos[1], z: v.pos[2] }); b.setTranslation({ x: v.pos[0], y: v.pos[1], z: v.pos[2] }, true) }
      L.runtime.camera.yaw = v.yaw ?? L.runtime.camera.yaw
      L.runtime.camera.pitch = v.pitch ?? L.runtime.camera.pitch
      L.runtime.camera.distance = v.dist ?? L.runtime.camera.distance
    }, v)
    await sleep(v.wait ?? 6000)
    await page.screenshot({ path: out.replace('.png', `-${i}.png`) })
  }
}
