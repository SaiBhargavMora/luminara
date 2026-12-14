const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export default async function (page, out) {
  const rep = () => page.evaluate(() => { const L = window.__luminara; return L.hourOf(L.runtime.clockTime).toFixed(2) + ' ' + L.villagers.map((v) => `${v.def.id}:${v.mode}${v.building ? '@' + v.building : ''}${v.path ? '>walk' + v.path.length : ''}:${v.clip}:${v.x.toFixed(1)},${v.z.toFixed(1)}`).join(' ') })
  await page.evaluate(() => { const L = window.__luminara; L.runtime.clockTime = 0.16 + 4.97 * (0.2 / 7); L.runtime.teleport = { x: -8, y: 3, z: 56, facing: 0, yaw: Math.PI } ; L.runtime.camera.pitch = 0.35; L.runtime.camera.distance = 12 })
  for (let i = 0; i < 6; i++) { await sleep(8000); console.log(await rep()); if (i === 3) await page.screenshot({ path: out }) }
}
