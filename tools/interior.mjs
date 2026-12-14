// Interior test: walk to a door, press E, look around inside, sit, read, pick up, leave.
// ROOMS env: comma-separated building ids (default inn). Screens per room: -<id>-N.png
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const pos = (page) => page.evaluate(() => { const r = window.__luminara.runtime; return { x: +r.player.position.x.toFixed(2), y: +r.player.position.y.toFixed(2), z: +r.player.position.z.toFixed(2), interior: r.interior?.id ?? null, mode: r.player.mode, prompt: window.__luminara.store.getState().prompt, carry: r.carry.id } })
export default async function (page, out) {
  const rooms = (process.env.ROOMS || 'inn').split(',')
  for (const id of rooms) {
    // stand on the doorstep facing the door and press E
    await page.evaluate((id) => {
      const L = window.__luminara
      const r = L.interiors.find((i) => i.id === id)
      const b = r.building
      const fx = b.x + Math.sin(b.rot) * (b.d / 2 + 1.3), fz = b.z + Math.cos(b.rot) * (b.d / 2 + 1.3)
      L.runtime.teleport = { x: fx, y: 2, z: fz, facing: b.rot + Math.PI, yaw: b.rot }
      L.runtime.clockTime = 0.12
    }, id)
    await sleep(2500)
    console.log(id, 'doorstep', JSON.stringify(await pos(page)))
    await page.screenshot({ path: out.replace('.png', `-${id}-0.png`) })
    await page.keyboard.press('KeyE')
    await sleep(2500)
    console.log(id, 'inside', JSON.stringify(await pos(page)))
    const views = [{ yaw: 0.35, pitch: 0.45 }, { yaw: Math.PI * 0.75, pitch: 0.35 }, { yaw: -Math.PI * 0.6, pitch: 0.35 }, { yaw: Math.PI / 2, pitch: 0.3 }, { yaw: -Math.PI / 2, pitch: 0.3 }]
    for (const [i, v] of views.entries()) {
      await page.evaluate((v) => { const c = window.__luminara.runtime.camera; c.yaw = v.yaw; c.pitch = v.pitch; c.distance = 4.5 }, v)
      await sleep(1500)
      await page.screenshot({ path: out.replace('.png', `-${id}-${i + 1}.png`) })
    }
    // walk forward into the room for 2 s
    await page.evaluate(() => { window.__luminara.runtime.camera.yaw = 0 })
    await page.keyboard.down('KeyW'); await sleep(1800); await page.keyboard.up('KeyW')
    console.log(id, 'walked', JSON.stringify(await pos(page)))
    // leave
    await page.evaluate(() => window.__luminara.travel.exitInterior())
    await sleep(2200)
    console.log(id, 'outside', JSON.stringify(await pos(page)))
  }
}
