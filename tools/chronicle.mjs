// Chronicle panel check: node tools/shot.mjs '<url>?autostart&debug' out.png 4000 tools/chronicle.mjs
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function clickText(page, text) {
  const ok = await page.evaluate((text) => { const b = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === text); if (b) { b.click(); return true } return false }, text)
  if (!ok) throw new Error('button not found: ' + text)
  await sleep(700)
}
export default async function (page, out) {
  if (await page.evaluate(() => window.__luminara.store.getState().phase) !== 'playing') { await clickText(page, 'Enter Luminara'); await sleep(3000) }
  // Let a season of history accumulate so every tab has content.
  await page.evaluate(() => import('/src/sim/live.js').then((m) => m.fastForward(30)))
  await page.keyboard.press('KeyJ'); await sleep(1500)
  const shot = (n) => page.screenshot({ path: out.replace('.png', '-' + n + '.png') })
  await shot('stories')
  for (const [label, n] of [['Chronicle', 'history'], ['People', 'people'], ['Village', 'village'], ['Valley', 'valley'], ['Powers', 'powers']]) { await clickText(page, label); await shot(n) }
  await clickText(page, 'People')
  await page.evaluate(() => document.querySelector('.chronicle .people button')?.click()); await sleep(700); await shot('person')
  await clickText(page, 'Stories')
  await page.evaluate(() => document.querySelector('.chronicle button.tale')?.click()); await sleep(700); await shot('tale')
  await page.keyboard.press('Escape'); await sleep(800)
  console.log('panel closed', await page.evaluate(() => !document.querySelector('.chronicle')))
  await page.screenshot({ path: out })
}
