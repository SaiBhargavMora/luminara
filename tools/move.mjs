// Movement / collision / jump test. Drives real keyboard events.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const pos = (page) => page.evaluate(() => { const r = window.__luminara.runtime.player; return { x: +r.position.x.toFixed(2), y: +r.position.y.toFixed(2), z: +r.position.z.toFixed(2), g: r.grounded, s: +r.speed.toFixed(2) } })
export default async function (page, out) {
  const setCam = (yaw) => page.evaluate((yaw) => { window.__luminara.runtime.camera.yaw = yaw }, yaw)
  await setCam(0)
  console.log('start', JSON.stringify(await pos(page)))
  // 1. walk north (toward the cottage at -4,46)
  await page.keyboard.down('KeyW')
  for (let i = 0; i < 12; i++) { await sleep(1000); console.log('walk', JSON.stringify(await pos(page))) }
  await page.keyboard.up('KeyW')
  await page.screenshot({ path: out.replace('.png', '-wall.png') })
  // 2. jump
  await sleep(800)
  const y0 = (await pos(page)).y
  await page.keyboard.down('Space')
  let peak = y0
  for (let i = 0; i < 16; i++) { await sleep(120); const p = await pos(page); peak = Math.max(peak, p.y); if (i === 2) await page.screenshot({ path: out.replace('.png', '-jump.png') }) }
  await page.keyboard.up('Space')
  console.log('jump peak above start', (peak - y0).toFixed(2), 'final', JSON.stringify(await pos(page)))
  // 3. run east
  await setCam(Math.PI / 2) // forward = -x (west)
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW')
  const a = await pos(page); const t = Date.now()
  await sleep(5000)
  const b = await pos(page)
  await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft')
  const fps = await page.evaluate(() => window.__luminara.runtime.stats.fps)
  console.log('run', JSON.stringify(a), '->', JSON.stringify(b), 'dist', Math.hypot(b.x - a.x, b.z - a.z).toFixed(2), 'in', Date.now() - t, 'ms', 'fps', fps.toFixed(1))
  await page.screenshot({ path: out })
}
