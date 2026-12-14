// Sounds the wanderer makes and magic the world answers with: footsteps that follow
// the stride and the ground, jumps and landings, discovery chimes, celestial events,
// and soft menu sounds.
import { audio } from './AudioEngine.js'
import { STEPS, whoosh, twinkle, tone } from './oneshots.js'
import { INSTRUMENTS, mtof } from './synth.js'
import { surfaceAt } from './surface.js'
import { getManifest, loadAll } from './samples.js'

const rand = (a, b) => a + Math.random() * (b - a)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

export class SfxDirector {
  constructor() {
    this.lastStep = null
    this.surface = 'grass'
    this.surfaceAcc = 0
    this.wasGrounded = true
    this.lastLand = 0
    this.files = {}
    this.loaded = false
    this.stepCount = 0
  }

  load() {
    if (this.loaded) return
    this.loaded = true
    for (const [name, list] of Object.entries(getManifest().oneshots ?? {})) loadAll(list).then((b) => { if (b.length) this.files[name] = b })
  }

  /** Recorded file if present, else the synth voice. Returns true if something played. */
  play(name, dest, t, synth, rate = 1) {
    const f = this.files[name]
    if (f) {
      const s = audio.ctx.createBufferSource(); s.buffer = pick(f); s.playbackRate.value = rate * rand(0.94, 1.06)
      s.connect(dest); s.start(t)
      return true
    }
    synth?.()
    return true
  }

  out(gain = 1, verb = 0.12) {
    const ctx = audio.ctx
    const g = ctx.createGain(); g.gain.value = gain
    g.connect(audio.bus.sfx)
    if (verb) { const s = ctx.createGain(); s.gain.value = verb; g.connect(s).connect(audio.worldVerbSend) }
    setTimeout(() => { try { g.disconnect() } catch { /* gone */ } }, 4000)
    return g
  }

  footstep(force) {
    const ctx = audio.ctx, t = audio.now + 0.005
    const surf = this.surface
    const dest = this.out(0.9, surf === 'stone' ? 0.25 : 0.1)
    this.play('footstep.' + surf, dest, t, () => STEPS[surf](ctx, dest, t, audio.noise, force), 0.95 + force * 0.1)
    this.stepCount++
  }

  update(dt, player, playing) {
    if (!audio.ready) return
    this.load()
    if (!playing) { this.lastStep = null; return }
    this.surfaceAcc += dt
    if (this.surfaceAcc > 0.15) { this.surfaceAcc = 0; this.surface = surfaceAt(player.position) }

    // Footsteps land where the stride's legs are at full extension.
    const phase = player.gait ?? 0
    const idx = Math.floor((phase - Math.PI / 2) / Math.PI)
    if (this.lastStep === null) this.lastStep = idx
    if (idx !== this.lastStep) {
      this.lastStep = idx
      if (player.grounded && player.speed > 0.6) this.footstep(Math.min(1, 0.35 + player.speed / 11))
    }

    // Jump and land
    if (player.jumpCount !== this.jumps) {
      if (this.jumps !== undefined) {
        const ctx = audio.ctx, t = audio.now
        const dest = this.out(0.8)
        this.play('jump', dest, t, () => whoosh(ctx, dest, t, audio.noise, { dur: 0.28, peak: 0.1, f0: 400, f1: 1400 }))
      }
      this.jumps = player.jumpCount
    }
    if (player.landCount !== this.lands) {
      if (this.lands !== undefined && player.landImpact > 0.12) {
        const ctx = audio.ctx, t = audio.now
        const force = 0.6 + player.landImpact * 0.8
        const dest = this.out(1)
        this.play('land', dest, t, () => { STEPS[this.surface](ctx, dest, t, audio.noise, force); STEPS[this.surface](ctx, dest, t + 0.03, audio.noise, force * 0.6) })
      }
      this.lands = player.landCount
    }
  }

  // --- Magic --------------------------------------------------------------
  /** A place found for the first time: rising harp + celesta arpeggio with sparkle. */
  discovery(kind = 'place') {
    if (!audio.ready) return
    const ctx = audio.ctx, t = audio.now + 0.05
    const dest = this.out(0.9, 0.5)
    const root = kind === 'region' ? 64 : 69
    const notes = kind === 'region' ? [0, 7, 12, 16, 19, 24] : [0, 4, 7, 11, 14]
    this.play('discover.' + kind, dest, t, () => {
      notes.forEach((n, i) => {
        INSTRUMENTS.harp(ctx, dest, t + i * 0.11, root + n, 1.6, 0.7)
        INSTRUMENTS.celesta(ctx, dest, t + i * 0.11 + 0.02, root + n + 12, 1.6, 0.45)
      })
      if (kind === 'region') for (const n of [0, 7, 16]) INSTRUMENTS.choir(ctx, dest, t, root + n - 12, 3.2, 0.7)
      twinkle(ctx, dest, t + 0.5, { root: root + 12, count: 5 })
    })
  }

  /** Entering a region you already know: one soft bell. */
  revisit() {
    if (!audio.ready) return
    const ctx = audio.ctx, t = audio.now + 0.05
    const dest = this.out(0.5, 0.5)
    this.play('revisit', dest, t, () => { INSTRUMENTS.celesta(ctx, dest, t, 81, 2, 0.5); INSTRUMENTS.celesta(ctx, dest, t + 0.18, 88, 2, 0.35) })
  }

  celestial(id) {
    if (!audio.ready) return
    const ctx = audio.ctx, t = audio.now + 0.1
    const dest = this.out(0.8, 0.8)
    this.play('celestial.' + id, dest, t, () => {
      if (id === 'meteorShower') {
        for (let i = 0; i < 6; i++) whoosh(ctx, dest, t + i * rand(0.6, 1.6), audio.noise, { dur: rand(0.8, 1.4), peak: 0.05, f0: 3000, f1: 600 })
        twinkle(ctx, dest, t + 0.4, { root: 84, count: 6 })
      } else if (id === 'auroraSurge') {
        for (const n of [0, 7, 11, 14]) INSTRUMENTS.choir(ctx, dest, t, 52 + n, 7, 0.8)
        for (const n of [0, 7, 14]) INSTRUMENTS.strings(ctx, dest, t + 1, 64 + n, 6, 0.8)
      } else {
        for (let i = 0; i < 8; i++) INSTRUMENTS.celesta(ctx, dest, t + i * 0.22, pick([76, 79, 83, 86, 88, 91]), 2.5, 0.5)
        for (const n of [0, 4, 7]) INSTRUMENTS.choir(ctx, dest, t + 0.5, 64 + n, 5, 0.6)
      }
    })
  }

  /** A falling star crossing the sky: faint airy streak. */
  shootingStar() {
    if (!audio.ready) return
    const ctx = audio.ctx, t = audio.now
    const dest = this.out(0.6, 0.6)
    whoosh(ctx, dest, t, audio.noise, { dur: 1.1, peak: 0.03, f0: 5000, f1: 1500 })
    tone(ctx, dest, t + 0.9, { f0: mtof(pick([88, 91, 93])), dur: 1.5, peak: 0.02, a: 0.003 })
  }

  // --- Interface ------------------------------------------------------------
  ui(kind) {
    if (!audio.ready) return
    const ctx = audio.ctx, t = audio.now
    const g = ctx.createGain(); g.gain.value = 1; g.connect(audio.bus.ui)
    setTimeout(() => g.disconnect(), 3000)
    this.play('ui.' + kind, g, t, () => {
      if (kind === 'hover') tone(ctx, g, t, { f0: 2400, f1: 2600, dur: 0.04, peak: 0.025 })
      else if (kind === 'open') { INSTRUMENTS.harp(ctx, g, t, 76, 0.8, 0.45); INSTRUMENTS.harp(ctx, g, t + 0.07, 83, 0.8, 0.35) }
      else { INSTRUMENTS.harp(ctx, g, t, 81, 0.6, 0.5) }
    })
  }
}
