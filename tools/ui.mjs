const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const phase = (page) => page.evaluate(() => window.__luminara.store.getState().phase)
async function clickText(page, text) {
  const ok = await page.evaluate((text) => { const b = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === text); if (b) { b.click(); return true } return false }, text)
  if (!ok) throw new Error('button not found: ' + text)
  await sleep(600)
}
export default async function (page, out) {
  await page.screenshot({ path: out.replace('.png', '-menu.png') })
  await clickText(page, 'About'); await page.screenshot({ path: out.replace('.png', '-about.png') }); await clickText(page, 'Close')
  await clickText(page, 'Settings'); await clickText(page, 'High'); await page.screenshot({ path: out.replace('.png', '-settings.png') }); await clickText(page, 'Done')
  console.log('quality', await page.evaluate(() => window.__luminara.store.getState().quality))
  await clickText(page, 'Enter Luminara')
  await sleep(3000)
  console.log('after enter', await phase(page))
  await page.keyboard.press('Escape'); await sleep(800)
  console.log('after escape', await phase(page))
  await page.screenshot({ path: out.replace('.png', '-pause.png') })
  await clickText(page, 'Save & Return to Menu'); await sleep(1000)
  console.log('after menu', await phase(page), 'hasSave', await page.evaluate(() => window.__luminara.store.getState().hasSave))
  await clickText(page, 'Continue'); await sleep(2500)
  console.log('after continue', await phase(page))
  await page.screenshot({ path: out })
}
