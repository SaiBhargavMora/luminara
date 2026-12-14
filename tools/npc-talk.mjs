const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export default async function (page, out) {
  await page.evaluate(() => { const L = window.__luminara; L.runtime.clockTime = 0.05; L.runtime.teleport = { x: -15, y: 3, z: 68.5, facing: 0, yaw: Math.PI } })
  await sleep(6000)
  console.log(await page.evaluate(() => JSON.stringify(window.__luminara.store.getState().prompt)))
  await page.keyboard.press('KeyE'); await sleep(800); await page.screenshot({ path: out.replace('.png','-talk.png') })
  console.log(await page.evaluate(() => JSON.stringify(window.__luminara.store.getState().dialogue)))
  await page.evaluate(() => { const c = window.__luminara.runtime.camera; c.yaw = Math.PI / 2 + Math.PI; c.pitch = 0.1; c.distance = 3 })
  await sleep(3000)
  await page.screenshot({ path: out })
}
