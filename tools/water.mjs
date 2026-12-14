const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export default async function (page) {
  await page.evaluate(() => { const b = window.__luminara.runtime.player.body; b.setTranslation({ x: 12, y: 5, z: 36 }, true); window.__luminara.runtime.camera.yaw = 1.57 })
  await sleep(2000)
  await page.keyboard.down('KeyS') // camera yaw 1.57 faces west, so back = east, toward the river at x~28
  for (let i = 0; i < 8; i++) { await sleep(1000); console.log(JSON.stringify(await page.evaluate(() => window.__luminara.runtime.player.position.toArray().map((v) => +v.toFixed(2))))) }
}
