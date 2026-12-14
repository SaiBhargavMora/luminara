// Audio check: unlocks sound, visits each region by day and night, walks a little,
// prints the audio state and records what the speakers would play.
// Usage: node tools/shot.mjs 'http://localhost:5173/?autostart&debug' /tmp/audio.png 4000 tools/audio.mjs
// Optional env: AUDIO_OUT=/tmp/tour.webm  STOPS='[{"name":"village","pos":[-3,3,57],"t":0.2,"walk":4}]'
import fs from 'node:fs'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const DEFAULT_STOPS = [
  { name: 'village day', pos: [-3, 3, 57], t: 0.15, walk: 5, yaw: 1.45 },
  { name: 'village night', pos: [-3, 3, 57], t: 0.6, walk: 3, yaw: 1.45 },
  { name: 'woods day', pos: [-96, 6, -8], t: 0.15, walk: 5 },
  { name: 'woods night', pos: [-96, 6, -8], t: 0.6, walk: 3 },
  { name: 'silverstream', pos: [30, 3, 20], t: 0.15, walk: 3 },
  { name: 'hills', pos: [108, 10, 58], t: 0.15, walk: 5 },
  { name: 'ruins', pos: [-112, 8, -118], t: 0.3, walk: 3 },
  { name: 'lake night', pos: [60, 3, -80], t: 0.6, walk: 3 },
  { name: 'starfall falls', pos: [93, 3, -138], t: 0.15, walk: 2 },
  { name: 'bridge', pos: [24, 3, 49], t: 0.15, walk: 3, yaw: 1.6 },
]
export default async function (page, out) {
  const stops = JSON.parse(process.env.STOPS || 'null') ?? DEFAULT_STOPS
  await page.keyboard.press('KeyQ') // a user gesture starts the AudioContext
  await page.waitForFunction(() => window.__luminara.audio?.engine.ready, { timeout: 20000 })
  const recording = !!process.env.AUDIO_OUT
  if (recording) await page.evaluate(() => {
    const e = window.__luminara.audio.engine
    const dest = e.ctx.createMediaStreamDestination()
    e.master.connect(dest)
    const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128000 })
    window.__chunks = []
    rec.ondataavailable = (ev) => window.__chunks.push(ev.data)
    rec.start(1000)
    window.__rec = rec
    window.__recStart = performance.now()
  })
  const marks = []
  for (const s of stops) {
    const at = await page.evaluate((s) => {
      const L = window.__luminara
      L.runtime.clockTime = s.t
      const b = L.runtime.player.body
      b.setNextKinematicTranslation({ x: s.pos[0], y: s.pos[1], z: s.pos[2] }); b.setTranslation({ x: s.pos[0], y: s.pos[1], z: s.pos[2] }, true)
      if (s.yaw != null) L.runtime.camera.yaw = s.yaw
      return (performance.now() - (window.__recStart ?? 0)) / 1000
    }, s)
    marks.push([s.name, +at.toFixed(1)])
    await sleep(5000)
    await page.keyboard.down('KeyW')
    await sleep(s.walk * 1000)
    await page.keyboard.up('KeyW')
    await sleep(1500)
    const st = await page.evaluate(() => ({ ...window.__luminara.audio.state(), region: window.__luminara.store.getState().currentRegion, pos: window.__luminara.runtime.player.position.toArray().map(Math.round) }))
    console.log(s.name.padEnd(16), JSON.stringify({ theme: st.music.theme, file: st.music.file, night: st.music.night, resting: st.music.resting, surface: st.surface, steps: st.steps, region: st.region, pos: st.pos, amb: st.ambience }))
  }
  if (recording) {
    const b64 = await page.evaluate(async () => {
      window.__rec.stop(); await new Promise((r) => setTimeout(r, 1500))
      const blob = new Blob(window.__chunks, { type: 'audio/webm' })
      const buf = new Uint8Array(await blob.arrayBuffer())
      let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
      return btoa(s)
    })
    fs.writeFileSync(process.env.AUDIO_OUT, Buffer.from(b64, 'base64'))
    console.log('recorded', process.env.AUDIO_OUT, 'marks', JSON.stringify(marks))
  }
  await page.screenshot({ path: out })
}
