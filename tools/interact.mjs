// Interaction test inside a cottage: sit on a chair, stand up, read a book,
// light/snuff a candle, pick up an apple, carry it, throw it, open an inner door, sleep.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const st = (page) => page.evaluate(() => { const L = window.__luminara, r = L.runtime; return { p: r.player.position.toArray().map((v) => +v.toFixed(2)), mode: r.player.mode, carry: r.carry.id, prompt: L.store.getState().prompt, reading: L.store.getState().reading?.title ?? null, t: +r.clockTime.toFixed(3) } })
const goTo = (page, pred) => page.evaluate((src) => {
  const L = window.__luminara
  const f = new Function('o', `return ${src}`)
  const o = L.listInteractables().find(f)
  if (!o) return null
  const p = L.runtime.player.position
  const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz)
  const k = Math.max(0, (d - 0.75) / d)
  L.runtime.teleport = { x: p.x + dx * k, y: p.y + 0.05, z: p.z + dz * k, facing: Math.atan2(dx, dz), yaw: Math.atan2(dx, dz) + Math.PI }
  return o.id
}, pred)
export default async function (page, out) {
  const id = process.env.ROOM || 'c1'
  await page.evaluate((id) => { const L = window.__luminara; L.runtime.clockTime = 0.1; L.travel.enterInterior(id) }, id)
  await sleep(3000)
  const steps = [
    ['seat', "o.id.includes(':seat')"],
    ['book', "o.id.includes(':book')"],
    ['lamp', "o.id.includes(':lamp')"],
    ['pickup', "o.id.includes(':pk')"],
  ]
  for (const [name, pred] of steps) {
    const got = await goTo(page, pred)
    await sleep(1200)
    console.log(name, 'target', got, 'before', JSON.stringify(await st(page)))
    await page.keyboard.press('KeyE')
    await sleep(1200)
    console.log(name, 'after E', JSON.stringify(await st(page)))
    await page.screenshot({ path: out.replace('.png', `-${name}.png`) })
    if (name === 'seat') { await page.keyboard.down('KeyW'); await sleep(600); await page.keyboard.up('KeyW'); await sleep(600); console.log('stood', JSON.stringify(await st(page))) }
    if (name === 'book') { await page.keyboard.press('KeyE'); await sleep(500); console.log('closed book', JSON.stringify(await st(page))) }
    if (name === 'pickup') {
      await page.keyboard.down('KeyS'); await sleep(900); await page.keyboard.up('KeyS')
      await page.keyboard.press('KeyF'); await sleep(1500)
      console.log('thrown', JSON.stringify(await st(page)), JSON.stringify(await page.evaluate((g) => window.__luminara.listInteractables().find((o) => o.id === g), got)))
      await page.screenshot({ path: out.replace('.png', `-thrown.png`) })
    }
  }
  const door = await goTo(page, "o.id.includes(':door')")
  await sleep(1000); await page.keyboard.press('KeyE'); await sleep(1500)
  console.log('door', door, JSON.stringify(await st(page)))
  await page.screenshot({ path: out.replace('.png', `-door.png`) })
  await goTo(page, "o.id.includes(':bed')")
  await sleep(1000); const t0 = (await st(page)).t; await page.keyboard.press('KeyE'); await sleep(3500)
  console.log('slept', t0, '->', JSON.stringify(await st(page)))
}
