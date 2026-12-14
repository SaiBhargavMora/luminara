// Luminara audio engine: one AudioContext, a small mixing desk and shared effects.
//
//   sources -> [music | ambience | sfx | ui] bus -> master -> soft limiter -> speakers
//                     \-> reverb sends (music hall, world space)
//
// Everything else in src/audio talks to this module. The context is created lazily on
// the first user gesture (browsers refuse to start audio before one).
import { makeNoiseBuffers, makeImpulse } from './synth.js'

const DEFAULT_VOLUMES = { master: 0.8, music: 0.7, ambience: 0.8, sfx: 0.8, ui: 0.6, muted: false }

class AudioEngine {
  constructor() {
    this.ctx = null
    this.ready = false
    this.volumes = { ...DEFAULT_VOLUMES }
    this.listeners = new Set()
    this.duck = 1 // 1 = normal, lower while paused / in menus
  }

  /** Creates the context. Safe to call many times; returns true once audio can run. */
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return true }
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return false
    const ctx = new Ctx({ latencyHint: 'interactive' })
    this.ctx = ctx
    this.noise = makeNoiseBuffers(ctx)

    // Master chain: gentle glue compressor, then a brickwall-ish limiter.
    this.master = ctx.createGain()
    this.pauseFilter = ctx.createBiquadFilter()
    this.pauseFilter.type = 'lowpass'
    this.pauseFilter.frequency.value = 20000
    const glue = ctx.createDynamicsCompressor()
    glue.threshold.value = -20; glue.knee.value = 12; glue.ratio.value = 2.5; glue.attack.value = 0.02; glue.release.value = 0.3
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.12
    this.master.connect(this.pauseFilter).connect(glue).connect(limit).connect(ctx.destination)

    this.bus = {}
    for (const name of ['music', 'ambience', 'sfx', 'ui']) {
      const g = ctx.createGain()
      g.connect(this.master)
      this.bus[name] = g
    }
    // Reverbs: a long soft hall for music, a shorter outdoor space for the world.
    this.musicVerb = ctx.createConvolver()
    this.musicVerb.buffer = makeImpulse(ctx, 3.6, 2.4)
    this.musicVerbSend = ctx.createGain(); this.musicVerbSend.gain.value = 1
    this.musicVerbSend.connect(this.musicVerb).connect(this.bus.music)
    this.worldVerb = ctx.createConvolver()
    this.worldVerb.buffer = makeImpulse(ctx, 2.2, 3.2)
    this.worldVerbSend = ctx.createGain(); this.worldVerbSend.gain.value = 0.5
    this.worldVerbSend.connect(this.worldVerb)
    this.worldVerbOut = ctx.createGain(); this.worldVerbOut.gain.value = 1
    this.worldVerb.connect(this.worldVerbOut).connect(this.bus.ambience)

    this.applyVolumes()
    this.ready = true
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    for (const fn of this.listeners) fn(this)
    return true
  }

  onReady(fn) { if (this.ready) fn(this); else this.listeners.add(fn); return () => this.listeners.delete(fn) }
  get now() { return this.ctx ? this.ctx.currentTime : 0 }

  setVolumes(v) { this.volumes = { ...DEFAULT_VOLUMES, ...v }; this.applyVolumes() }
  applyVolumes() {
    if (!this.ctx) return
    const v = this.volumes, t = this.ctx.currentTime
    // Perceptual curve: sliders feel linear to the ear.
    const curve = (x) => x * x
    this.master.gain.setTargetAtTime(v.muted ? 0 : curve(v.master) * 1.6, t, 0.05)
    this.bus.music.gain.setTargetAtTime(curve(v.music) * this.duck, t, 0.4)
    this.bus.ambience.gain.setTargetAtTime(curve(v.ambience) * (0.4 + 0.6 * this.duck), t, 0.4)
    this.bus.sfx.gain.setTargetAtTime(curve(v.sfx), t, 0.05)
    this.bus.ui.gain.setTargetAtTime(curve(v.ui ?? 0.6), t, 0.05)
  }

  /** Paused / menu: muffle the world and lower the music a little. */
  setPaused(paused) {
    if (!this.ctx) return
    this.duck = paused ? 0.55 : 1
    this.pauseFilter.frequency.setTargetAtTime(paused ? 900 : 20000, this.ctx.currentTime, 0.25)
    this.applyVolumes()
  }

  /** Mono or stereo panner that only handles direction; loudness curves are ours. */
  panner() {
    const p = this.ctx.createPanner()
    p.panningModel = 'equalpower'
    p.distanceModel = 'linear'
    p.rolloffFactor = 0
    p.refDistance = 1
    p.maxDistance = 100000
    return p
  }

  setPannerPos(p, x, y, z) {
    if (p.positionX) { const t = this.ctx.currentTime; p.positionX.setTargetAtTime(x, t, 0.05); p.positionY.setTargetAtTime(y, t, 0.05); p.positionZ.setTargetAtTime(z, t, 0.05) } else p.setPosition(x, y, z)
  }

  setListener(pos, fwd, up) {
    const L = this.ctx.listener
    if (L.positionX) {
      const t = this.ctx.currentTime
      L.positionX.setValueAtTime(pos.x, t); L.positionY.setValueAtTime(pos.y, t); L.positionZ.setValueAtTime(pos.z, t)
      L.forwardX.setValueAtTime(fwd.x, t); L.forwardY.setValueAtTime(fwd.y, t); L.forwardZ.setValueAtTime(fwd.z, t)
      L.upX.setValueAtTime(up.x, t); L.upY.setValueAtTime(up.y, t); L.upZ.setValueAtTime(up.z, t)
    } else {
      L.setPosition(pos.x, pos.y, pos.z)
      L.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z)
    }
  }
}

export const audio = new AudioEngine()
export { DEFAULT_VOLUMES }
