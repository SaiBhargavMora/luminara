// Headless capture helper: node tools/shot.mjs '<url>' out.png [waitMs] [script.js]
import puppeteer from 'puppeteer-core'
import fs from 'node:fs'
const [url, out, waitMs = '6000', scriptPath] = process.argv.slice(2)
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,720'],
  defaultViewport: { width: 1280, height: 720 },
})
const page = await browser.newPage()
const logs = []
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
await page.evaluateOnNewDocument(() => { window.__LUMINARA_CAPTURE__ = true })
const t0 = Date.now()
await page.goto(url, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => window.__luminara && ['menu', 'playing'].includes(window.__luminara.store.getState().phase), { timeout: 180000, polling: 500 })
console.log('ready after', Date.now() - t0, 'ms')
await new Promise((r) => setTimeout(r, +waitMs))
if (scriptPath) {
  const steps = (await import(fs.realpathSync(scriptPath))).default
  await steps(page, out)
} else {
  await page.screenshot({ path: out })
}
const stats = await page.evaluate(() => ({ ...window.__luminara.runtime.stats, pos: window.__luminara.runtime.player.position.toArray().map((v) => +v.toFixed(2)) }))
console.log('stats', JSON.stringify(stats))
console.log(logs.slice(0, 30).join('\n'))
await browser.close()
