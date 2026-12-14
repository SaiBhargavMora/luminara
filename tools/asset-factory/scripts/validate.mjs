// Game Integration Engineer: validates packed GLBs.
//   1. Khronos glTF-Validator (spec conformance)
//   2. a real render through the game's loader hook in headless Chromium + the game's three.js
// usage (from the repo root): node tools/asset-factory/scripts/validate.mjs list.json out.json shotsDir
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const here = path.dirname(fileURLToPath(import.meta.url))
const factory = path.resolve(here, '..')
const repo = path.resolve(factory, '..', '..')
const req = createRequire(path.join(factory, 'package.json'))
const reqRepo = createRequire(path.join(repo, 'package.json'))
const [listFile, outFile, shotsDir] = process.argv.slice(2)
const files = JSON.parse(readFileSync(listFile, 'utf8'))
mkdirSync(shotsDir, { recursive: true })

const validator = req('gltf-validator')
const results = []
for (const f of files) {
  const data = new Uint8Array(readFileSync(f))
  const id = path.basename(f).replace(/\.packed\.glb$|\.glb$/, '').replace(/\.v\d+$/, '')
  let v = { errors: -1 }
  try {
    const rep = await validator.validateBytes(data, { uri: path.basename(f), maxIssues: 50, ignoredIssues: ['UNSUPPORTED_EXTENSION', 'UNUSED_OBJECT'] })
    v = { errors: rep.issues.numErrors, warnings: rep.issues.numWarnings,
          messages: rep.issues.messages.filter((m) => m.severity === 0).slice(0, 5).map((m) => `${m.code}: ${m.message}`) }
  } catch (e) { v = { errors: 1, messages: [String(e)] } }
  results.push({ id, file: f, validator: v })
}

// Three.js render check through vite (same three version and loader code as the game)
const { createServer } = await import(pathToFileURL(reqRepo.resolve('vite')).href)
const puppeteer = (await import(pathToFileURL(reqRepo.resolve('puppeteer-core')).href)).default
const chrome = process.env.CHROME_PATH || [
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p))
const server = await createServer({ root: repo, configFile: path.join(repo, 'vite.config.js'), logLevel: 'error', server: { port: 0, host: '127.0.0.1' } })
await server.listen()
const port = server.httpServer.address().port
const rel = (p) => '/' + path.relative(repo, p).split(path.sep).join('/')
const list = results.map((r) => ({ id: r.id, url: rel(r.file) }))
const listUrl = path.join(path.dirname(outFile), path.basename(outFile, '.json') + '.viewerlist.json')
writeFileSync(listUrl, JSON.stringify(list))
const browser = await puppeteer.launch({ executablePath: chrome, headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage()
await page.setViewport({ width: 640, height: 480 })
const consoleErrors = []
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()) })
page.on('pageerror', (e) => consoleErrors.push(String(e)))
// AF_PUBLISHED=1 checks what the game ships: webp materials from public/assets/factory
const published = process.env.AF_PUBLISHED === '1'
const matBase = published ? '/assets/factory/materials/' : '/tools/asset-factory/library/materials/'
const url = `http://127.0.0.1:${port}/tools/asset-factory/viewer/?list=${encodeURIComponent(rel(listUrl))}&materials=${encodeURIComponent(matBase)}&ext=${published ? 'webp' : 'png'}`
await page.goto(url, { waitUntil: 'load', timeout: 120000 })
await page.waitForFunction('window.__afReady === true', { timeout: 120000 })
for (let i = 0; i < results.length; i++) {
  const before = consoleErrors.length
  const r = await page.evaluate((i) => window.__af.show(i), i)
  await page.evaluate(() => window.__af.render())
  const shot = path.join(shotsDir, `${results[i].id}.jpg`)
  await page.screenshot({ path: shot, type: 'jpeg', quality: 80 })
  r.errors = (r.errors || []).concat(consoleErrors.slice(before).filter((t) => !/favicon|DevTools|GPU stall|swiftshader/i.test(t)))
  Object.assign(results[i], r, { screenshot: shot })
  console.log(`${results[i].id}: loaded=${r.loaded} tris=${r.tris_lod0} lods=${r.lod_levels} draws=${r.draw_calls} errors=${r.errors.length} validator=${results[i].validator.errors}`)
}
await browser.close()
await server.close()
writeFileSync(outFile, JSON.stringify({ assets: results }, null, 2))
