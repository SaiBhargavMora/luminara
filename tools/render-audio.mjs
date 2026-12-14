// Renders every region theme (day and night) and an effects reel to WAV files.
// Needs the dev server: npm run dev, then node tools/render-audio.mjs <outDir> [seconds] [village,woods,sfx]
import puppeteer from 'puppeteer-core'
import fs from 'node:fs'
import path from 'node:path'
const [outDir = '/tmp/luminara-audio', seconds = '45', only = ''] = process.argv.slice(2)
fs.mkdirSync(outDir, { recursive: true })
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
await page.goto('http://localhost:5173/tools/audio-lab.html')
await page.waitForFunction(() => window.labReady, { timeout: 30000 })
const ids = only ? only.split(',').filter((x) => x !== 'sfx') : ['village', 'woods', 'river', 'hills', 'ruins', 'lake', 'heart', 'wilds', 'menu']
const toWav = (ch, sr) => {
  const n = ch[0].length, b = Buffer.alloc(44 + n * 4)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22)
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40)
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(ch[c][i] * 32767))), 44 + i * 4 + c * 2)
  return b
}
const grab = async (expr) => {
  const r = await page.evaluate(async (expr) => {
    const buf = await eval(expr)
    const enc = (f) => { const u = new Uint8Array(f.buffer); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
    return { sr: buf.sampleRate, ch: [enc(buf.getChannelData(0)), enc(buf.getChannelData(1))] }
  }, expr)
  return toWav(r.ch.map((b64) => new Float32Array(Buffer.from(b64, 'base64').buffer.slice(0))), r.sr)
}
for (const id of ids) for (const night of [0, 1]) {
  const file = path.join(outDir, `${id}-${night ? 'night' : 'day'}.wav`)
  fs.writeFileSync(file, await grab(`window.renderTheme('${id}', ${night}, ${seconds})`))
  console.log('wrote', file)
}
if (!only || only.includes('sfx')) { fs.writeFileSync(path.join(outDir, 'sfx-reel.wav'), await grab('window.renderSfx()')); console.log('wrote sfx-reel.wav') }
await browser.close()
