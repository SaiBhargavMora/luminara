// Environmental ambience. Continuous beds (wind, leaves, insects, water) are mixed by
// where you are and what the sky is doing; spatial sources (river, streams, waterfalls,
// lake shore, campfires) sit at their real place in the world; small living sounds
// (birds, owls, the forge, windmills, drips, magic) are sprinkled around you.
import { audio } from './AudioEngine.js'
import { makeCricketLoop, makeFrogLoop, makeFireLoop, noiseSource } from './synth.js'
import { BIRDS, owl, anvil, creak, bell, drip, plop, twinkle, windChime } from './oneshots.js'
import { getManifest, loadAll } from './samples.js'
import { regionWeight, RIVER_CURVE, STREAM_CURVES, FOREST_POND_LEVEL, getHeight } from '../world/Terrain/heightfield.js'
import { LAKE, POND, FOREST_POND, CLIFFS, WINDMILLS } from '../world/Regions/regions.js'
import { SITES, BUILDINGS, SQUARE } from '../world/Regions/settlements.js'

const clamp01 = (x) => Math.max(0, Math.min(1, x))
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t) }
const rand = (a, b) => a + Math.random() * (b - a)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

function nearestOnPolyline(x, z, pts, out) {
  let best = Infinity
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    const px = ax + dx * t, pz = az + dz * t
    const d = Math.hypot(px - x, pz - z)
    if (d < best) { best = d; out.x = px; out.z = pz }
  }
  out.d = best
  return out
}

function nearestOnCircle(x, z, c, r, out) {
  const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1
  out.x = c.x + dx / d * r; out.z = c.z + dz / d * r; out.d = Math.abs(d - r)
  return out
}

// Slow smooth random value for gusts and water movement.
function wobble() {
  let a = Math.random(), b = Math.random(), t = 0
  return (dt, speed = 0.3) => {
    t += dt * speed
    if (t >= 1) { t -= 1; a = b; b = Math.random() }
    const s = t * t * (3 - 2 * t)
    return a + (b - a) * s
  }
}

const SMITH = BUILDINGS.find((b) => b.id === 'smith')
const POTION = BUILDINGS.find((b) => b.id === 'potion')
const CAMPS = SITES.filter((s) => s.kind === 'camp')

export class AmbienceDirector {
  constructor() {
    this.beds = {}
    this.mix = {}
    this.timers = {}
    this.acc = 0
    this.gust = wobble()
    this.lap = wobble()
    this.babble = wobble()
    this.babble2 = wobble()
    this.built = false
  }

  build() {
    const ctx = audio.ctx, N = audio.noise
    const out = audio.bus.ambience
    const filt = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b }

    // A bed: source chain -> input -> gain -> [panner] -> ambience bus (+ world reverb).
    const bed = (name, chain, { spatial = false, verb = 0.15 } = {}) => {
      const input = ctx.createGain()
      const gain = ctx.createGain(); gain.gain.value = 0
      input.connect(gain)
      let tail = gain
      if (spatial) { const p = audio.panner(); gain.connect(p); tail = p }
      tail.connect(out)
      if (verb) { const s = ctx.createGain(); s.gain.value = verb; tail.connect(s).connect(audio.worldVerbSend) }
      const b = { name, input, gain, panner: spatial ? tail : null, stopSynth: chain(input) }
      this.beds[name] = b
      return b
    }
    const loop = (buffer) => (input) => { const s = noiseSource(ctx, buffer, ctx.currentTime, 0, true); s.connect(input); return () => s.stop() }

    bed('wind', (input) => {
      const s = noiseSource(ctx, N.pink, 0, 0); const bp = filt('bandpass', 500, 0.6); const lp = filt('lowpass', 1400)
      s.connect(bp).connect(lp).connect(input); this.windFilter = bp; return () => s.stop()
    }, { verb: 0 })
    bed('leaves', (input) => {
      const s = noiseSource(ctx, N.white, 0, 0); const hp = filt('highpass', 2200); const bp = filt('bandpass', 5200, 0.5)
      s.connect(hp).connect(bp).connect(input); return () => s.stop()
    }, { verb: 0.1 })
    bed('crickets', loop(makeCricketLoop(ctx)), { verb: 0.2 })
    bed('frogs', loop(makeFrogLoop(ctx)), { verb: 0.25 })
    bed('ruins', (input) => {
      const s = noiseSource(ctx, N.brown, 0, 0); const lp = filt('lowpass', 260)
      s.connect(lp).connect(input)
      const o1 = ctx.createOscillator(); o1.frequency.value = 55; const o2 = ctx.createOscillator(); o2.frequency.value = 82.6
      const og = ctx.createGain(); og.gain.value = 0.12
      o1.connect(og); o2.connect(og); og.connect(input); o1.start(); o2.start()
      return () => { s.stop(); o1.stop(); o2.stop() }
    }, { verb: 0.4 })
    bed('river', (input) => {
      const a = noiseSource(ctx, N.pink, 0, 0); const b = noiseSource(ctx, N.brown, 0, 0)
      const lp = filt('lowpass', 1700); const bp = filt('bandpass', 700, 0.8)
      a.connect(lp).connect(input); b.connect(bp).connect(input); this.riverFilter = bp
      return () => { a.stop(); b.stop() }
    }, { spatial: true })
    bed('stream', (input) => {
      const s = noiseSource(ctx, N.white, 0, 0); const bp = filt('bandpass', 2400, 1.4); const lp = filt('lowpass', 5000)
      s.connect(bp).connect(lp).connect(input); this.streamFilter = bp; return () => s.stop()
    }, { spatial: true })
    for (const c of CLIFFS) {
      bed('falls:' + c.id, (input) => {
        const a = noiseSource(ctx, N.white, 0, 0); const b = noiseSource(ctx, N.brown, 0, 0)
        const lp = filt('lowpass', 2600, 0.5); const g = ctx.createGain(); g.gain.value = 0.35
        a.connect(lp).connect(g).connect(input); b.connect(input)
        return () => { a.stop(); b.stop() }
      }, { spatial: true, verb: 0.25 })
    }
    bed('lake', (input) => {
      const s = noiseSource(ctx, N.brown, 0, 0); const lp = filt('lowpass', 650)
      s.connect(lp).connect(input); return () => s.stop()
    }, { spatial: true })
    bed('pond', (input) => {
      const s = noiseSource(ctx, N.brown, 0, 0); const lp = filt('lowpass', 800)
      s.connect(lp).connect(input); return () => s.stop()
    }, { spatial: true })
    // Recorded-only beds: silent until the manifest provides a file for them.
    bed('birds', () => null, { verb: 0.15 })
    bed('forest', () => null, { verb: 0.1 })
    const fire = makeFireLoop(ctx)
    for (const c of [...CAMPS, SMITH]) bed('fire:' + c.id, loop(fire), { spatial: true, verb: 0.1 })

    // Swap in recorded beds where the manifest has them.
    const files = getManifest().ambience ?? {}
    for (const [name, list] of Object.entries(files)) {
      const targets = Object.values(this.beds).filter((b) => b.name === name || b.name.startsWith(name + ':'))
      if (!targets.length || !list?.length) continue
      loadAll(list).then((bufs) => {
        if (!bufs.length) return
        for (const b of targets) {
          b.stopSynth?.()
          const src = noiseSource(ctx, pick(bufs), ctx.currentTime, 0, true)
          src.connect(b.input)
          b.file = true
        }
      })
    }
    this.oneshotFiles = {}
    for (const [name, list] of Object.entries(getManifest().oneshots ?? {})) loadAll(list).then((b) => { if (b.length) this.oneshotFiles[name] = b })
    this.built = true
  }

  /** A short-lived spatial voice at (x, y, z). */
  emit(x, y, z, gain, fn, verb = 0.3) {
    const ctx = audio.ctx
    const p = audio.panner()
    p.positionX ? (p.positionX.value = x, p.positionY.value = y, p.positionZ.value = z) : p.setPosition(x, y, z)
    const g = ctx.createGain(); g.gain.value = gain
    g.connect(p).connect(audio.bus.ambience)
    const s = ctx.createGain(); s.gain.value = verb
    p.connect(s).connect(audio.worldVerbSend)
    fn(g, audio.now + 0.02)
    setTimeout(() => { try { g.disconnect(); p.disconnect(); s.disconnect() } catch { /* gone */ } }, 6000)
  }

  /** Recorded one-shot if the manifest has one for `name`, otherwise the synth voice. */
  voice(name, synth) {
    const files = this.oneshotFiles?.[name]
    if (!files) return synth
    return (dest, t) => { const s = audio.ctx.createBufferSource(); s.buffer = pick(files); s.playbackRate.value = rand(0.92, 1.08); s.connect(dest); s.start(t) }
  }

  /** Poisson-ish trigger: on average `ratePerSec` times per second. */
  every(dt, ratePerSec, fn) {
    if (ratePerSec > 0 && Math.random() < ratePerSec * dt) fn()
  }

  update(dt, { pos, night, playing, event }) {
    if (!audio.ready) return
    if (!this.built) this.build()
    const ctx = audio.ctx, N = audio.noise
    const x = pos.x, z = pos.z, y = pos.y
    const day = 1 - night

    // Region mix (continuous weights, recomputed ~10x per second)
    this.acc += dt
    if (this.acc > 0.1 || !this.mix.ready) {
      const m = this.mix
      m.dt = this.acc; this.acc = 0
      m.village = Math.max(regionWeight('village', x, z), clamp01(1 - Math.hypot(x - SQUARE.x, z - SQUARE.z) / 30))
      m.woods = regionWeight('woods', x, z)
      m.hills = regionWeight('hills', x, z)
      m.ruins = regionWeight('ruins', x, z)
      m.lake = regionWeight('lake', x, z)
      m.pond = regionWeight('pond', x, z)
      m.heart = regionWeight('heart', x, z)
      m.height = clamp01((y - 4) / 26)
      m.ready = true
      this.updateBeds(m, { x, y, z, night, day, playing })
    }
    if (!playing) return
    const m = this.mix

    // Sprinkled life around the listener.
    const around = (r0, r1, h0, h1) => { const a = Math.random() * Math.PI * 2, r = rand(r0, r1); return [x + Math.cos(a) * r, y + rand(h0, h1), z + Math.sin(a) * r] }
    // With a recorded bird bed, synthetic birds only add the odd close call.
    const birdRate = (this.beds.birds?.file ? 0.25 : 1) * day * day * (0.12 + m.woods * 0.5 + m.village * 0.25 + m.hills * 0.3 + m.heart * 0.3) * (1 - m.ruins * 0.7)
    this.every(dt, birdRate, () => {
      const species = m.woods > 0.5 ? pick(['warbler', 'whistle', 'warbler', 'cuckoo']) : m.hills > 0.4 ? pick(['trill', 'trill', 'whistle', 'cuckoo']) : m.village > 0.4 ? pick(['coo', 'warbler', 'whistle']) : pick(['warbler', 'whistle', 'trill'])
      const far = species === 'cuckoo' ? 1.8 : 1
      const [bx, by, bz] = around(8 * far, 30 * far, 3, 12)
      this.emit(bx, by, bz, rand(0.5, 1) / far, this.voice('bird', (d, tt) => BIRDS[species](ctx, d, tt, { pitch: rand(0.9, 1.1) })))
    })
    this.every(dt, night * (0.02 + m.woods * 0.05), () => { const [a, b, c] = around(15, 40, 6, 14); this.emit(a, b, c, 0.8, this.voice('owl', (d, tt) => owl(ctx, d, tt)), 0.5) })
    if (SMITH && day > 0.4) {
      const d = Math.hypot(x - SMITH.x, z - SMITH.z)
      if (d < 45) this.every(dt, 0.3, () => {
        const n = 2 + Math.floor(Math.random() * 3), g = smooth(45, 6, d) * 0.9
        for (let i = 0; i < n; i++) setTimeout(() => this.emit(SMITH.x, 1.2, SMITH.z, g, this.voice('anvil', (dd, tt) => anvil(ctx, dd, tt, N)), 0.3), i * rand(420, 520))
      })
    }
    for (const w of WINDMILLS) {
      const d = Math.hypot(x - w.x, z - w.z)
      if (d < 35) this.every(dt, 0.12, () => this.emit(w.x, 6, w.z, smooth(35, 5, d), this.voice('creak', (dd, tt) => creak(ctx, dd, tt))))
    }
    if (POTION) {
      const d = Math.hypot(x - POTION.x, z - POTION.z)
      if (d < 22) this.every(dt, 0.08 + this.gustNow * 0.25, () => this.emit(POTION.x, 2.6, POTION.z, smooth(22, 3, d), this.voice('chime', (dd, tt) => windChime(ctx, dd, tt)), 0.4))
    }
    // Village bell: an occasional distant toll during the day.
    this.every(dt, day * m.village * 0.006, () => this.emit(SQUARE.x - 20, 18, SQUARE.z - 18, 0.55, (d, tt) => bell(ctx, d, tt, { midi: 57, strikes: 3 }), 0.8))
    this.every(dt, m.ruins * 0.7, () => { const [a, b, c] = around(2, 12, -0.5, 2); this.emit(a, b, c, 0.6, this.voice('drip', (d, tt) => drip(ctx, d, tt)), 0.7) })
    const waterNear = Math.max(m.lake, m.pond, smooth(14, 2, this.nearRiver ?? 99))
    this.every(dt, waterNear * 0.06, () => { const [a, , c] = around(6, 20, 0, 0); this.emit(a, 0.1, c, 0.5, (d, tt) => plop(ctx, d, tt, N)) })
    const magic = m.heart * 0.8 + night * (m.lake * 0.35 + m.ruins * 0.2) + (event ? 0.4 : 0)
    this.every(dt, magic, () => { const [a, b, c] = around(3, 14, 1, 6); this.emit(a, b, c, 0.7, this.voice('twinkle', (d, tt) => twinkle(ctx, d, tt, { root: pick([76, 79, 81]), count: 2 + Math.floor(Math.random() * 3) })), 0.7) })
  }

  updateBeds(m, { x, y, z, night, day, playing }) {
    const ctx = audio.ctx, t = ctx.currentTime, b = this.beds
    const dt = m.dt || 0.1
    const set = (name, v, tau = 0.5) => { const bd = b[name]; if (bd) bd.gain.gain.setTargetAtTime(v, t, tau) }
    const place = (name, px, py, pz) => { const bd = b[name]; if (bd?.panner) audio.setPannerPos(bd.panner, px, py, pz) }
    const scale = playing ? 1 : 0.5

    const gust = this.gust(dt, 0.18)
    this.gustNow = gust
    const windLevel = (0.05 + m.height * 0.35 + m.hills * 0.12 + m.ruins * 0.12 + gust * 0.12) * (1 - night * 0.3) * (1 - m.woods * 0.5)
    set('wind', windLevel * scale, 0.8)
    if (this.windFilter && !b.wind.file) this.windFilter.frequency.setTargetAtTime(320 + gust * 650 + m.height * 300, t, 0.8)
    set('leaves', m.woods * (0.02 + gust * 0.09) * scale, 0.6)
    const grassy = clamp01(1 - m.village * 0.6 - m.ruins * 0.7)
    set('crickets', smooth(0.35, 0.8, night) * (0.35 + grassy * 0.5) * scale, 1.5)
    set('birds', day * day * (0.15 + m.woods * 0.3 + m.village * 0.2 + m.hills * 0.25) * (1 - m.ruins * 0.7) * scale, 1.5)
    set('forest', m.woods * (0.25 + day * 0.15) * scale, 1.5)
    set('ruins', m.ruins * (0.18 + night * 0.08) * scale, 1.2)

    const p = {}
    nearestOnPolyline(x, z, RIVER_CURVE, p)
    this.nearRiver = p.d
    place('river', p.x, 0, p.z)
    set('river', smooth(45, 4, p.d) * 0.55 * scale, 0.4)
    if (this.riverFilter && !b.river.file) this.riverFilter.frequency.setTargetAtTime(500 + this.babble(dt, 0.6) * 500, t, 0.3)

    let sBest = { d: Infinity }
    for (const sc of STREAM_CURVES) { const q = nearestOnPolyline(x, z, sc.curve, {}); if (q.d < sBest.d) sBest = q }
    place('stream', sBest.x, getHeight(sBest.x, sBest.z) + 0.2, sBest.z)
    set('stream', smooth(28, 2, sBest.d) * 0.3 * scale, 0.4)
    if (this.streamFilter && !b.stream.file) this.streamFilter.frequency.setTargetAtTime(1800 + this.babble2(dt, 1.4) * 1600, t, 0.15)

    for (const c of CLIFFS) {
      const fx = c.fall.to[0], fz = c.fall.to[1]
      const d = Math.hypot(x - fx, z - fz)
      const big = c.height > 5 ? 1 : 0.45
      place('falls:' + c.id, fx, getHeight(fx, fz) + 2, fz)
      set('falls:' + c.id, smooth(80 * big, 6, d) * 0.6 * big * scale, 0.5)
    }

    const lapping = 0.5 + 0.5 * Math.sin(t * 1.3 + this.lap(dt, 0.4) * 4)
    nearestOnCircle(x, z, LAKE, LAKE.radius, p)
    place('lake', p.x, 0, p.z)
    set('lake', smooth(40, 3, p.d) * (0.12 + lapping * 0.22) * scale, 0.35)
    const ponds = [[POND, POND.radius, 0], [FOREST_POND, FOREST_POND.radius, FOREST_POND_LEVEL]]
    let pd = { d: Infinity }, py = 0
    for (const [pc, r, lvl] of ponds) { const q = nearestOnCircle(x, z, pc, r, {}); if (q.d < pd.d) { pd = q; py = lvl } }
    place('pond', pd.x, py, pd.z)
    set('pond', smooth(25, 2, pd.d) * (0.08 + lapping * 0.12) * scale, 0.35)

    const waterNear = Math.max(smooth(30, 3, this.nearRiver), smooth(40, 3, p.d), smooth(25, 2, pd.d), smooth(20, 2, sBest.d))
    set('frogs', smooth(0.4, 0.8, night) * waterNear * 0.6 * scale, 1.5)

    for (const c of [...CAMPS, SMITH]) {
      const d = Math.hypot(x - c.x, z - c.z)
      place('fire:' + c.id, c.x, getHeight(c.x, c.z) + 0.4, c.z)
      const g = c === SMITH ? (0.15 + day * 0.15) : (0.25 + night * 0.25)
      set('fire:' + c.id, smooth(16, 1.5, d) * g * scale, 0.5)
    }
    // Woods and ruins sound more enclosed.
    audio.worldVerbSend.gain.setTargetAtTime(0.35 + m.woods * 0.35 + m.ruins * 0.5, t, 1)
    this.levels = { wind: +windLevel.toFixed(3), river: +smooth(45, 4, this.nearRiver).toFixed(2), riverDist: Math.round(this.nearRiver), stream: Math.round(sBest.d), lakeShore: Math.round(p.d), crickets: +smooth(0.35, 0.8, night).toFixed(2), woods: +m.woods.toFixed(2), village: +m.village.toFixed(2), hills: +m.hills.toFixed(2), ruins: +m.ruins.toFixed(2), heart: +m.heart.toFixed(2) }
  }

  state() { return this.levels ?? {} }
}
