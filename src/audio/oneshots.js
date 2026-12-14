// Short procedural sounds: birdsong, owls, forge clinks, drips, footsteps, magic.
// Each takes (ctx, dest, t, opts) and schedules itself; nothing here keeps state.
import { mtof, noiseSource } from './synth.js'

const rand = (a, b) => a + Math.random() * (b - a)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

function tone(ctx, dest, t, { type = 'sine', f0, f1, dur, peak, a = 0.005, curve = 'exp' }) {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, t)
  if (f1 && f1 !== f0) curve === 'exp' ? o.frequency.exponentialRampToValueAtTime(f1, t + dur) : o.frequency.linearRampToValueAtTime(f1, t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + a)
  g.gain.setTargetAtTime(0, t + Math.max(a, dur * 0.6), dur * 0.25)
  o.connect(g).connect(dest)
  o.start(t)
  o.stop(t + dur + 0.2)
  return o
}

function burst(ctx, dest, t, noise, { dur, peak, type = 'bandpass', f = 1000, q = 1, f1, a = 0.002, buf = 'white', hp }) {
  const s = noiseSource(ctx, noise[buf], t, t + dur + 0.3, true)
  const flt = ctx.createBiquadFilter()
  flt.type = type; flt.frequency.setValueAtTime(f, t); flt.Q.value = q
  if (f1) flt.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + a)
  g.gain.setTargetAtTime(0, t + a, dur / 3)
  let node = s.connect(flt)
  if (hp) { const h = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp; node = node.connect(h) }
  node.connect(g).connect(dest)
}

// ---------------------------------------------------------------------------
// Birds and night creatures
// ---------------------------------------------------------------------------
export const BIRDS = {
  // quick tumbling warble (woods, village gardens)
  warbler(ctx, dest, t, { pitch = 1 } = {}) {
    let time = t
    const n = 5 + Math.floor(Math.random() * 6)
    for (let i = 0; i < n; i++) {
      const f = rand(2800, 4800) * pitch, d = rand(0.04, 0.09)
      tone(ctx, dest, time, { f0: f, f1: f * rand(0.7, 1.35), dur: d, peak: rand(0.05, 0.1) })
      time += d + rand(0.01, 0.05)
    }
  },
  // clear two-note whistle "tee-yoo"
  whistle(ctx, dest, t, { pitch = 1 } = {}) {
    const f = rand(2600, 3400) * pitch
    const reps = 1 + Math.floor(Math.random() * 3)
    for (let r = 0; r < reps; r++) {
      const s = t + r * 0.55
      tone(ctx, dest, s, { f0: f * 1.12, f1: f, dur: 0.18, peak: 0.08, a: 0.02 })
      tone(ctx, dest, s + 0.22, { f0: f * 0.92, f1: f * 0.78, dur: 0.24, peak: 0.07, a: 0.02 })
    }
  },
  // rapid high trill (skylark over the hills)
  trill(ctx, dest, t, { pitch = 1 } = {}) {
    const dur = rand(0.5, 1.2), f = rand(4200, 5600) * pitch
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * rand(0.85, 1.15), t + dur)
    const am = ctx.createOscillator(); am.frequency.value = rand(22, 34)
    const amg = ctx.createGain(); amg.gain.value = 0.5
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.05); g.gain.setTargetAtTime(0, t + dur * 0.8, 0.05)
    const base = ctx.createGain(); base.gain.value = 0.5
    am.connect(amg).connect(base.gain)
    o.connect(base).connect(g).connect(dest)
    o.start(t); am.start(t); o.stop(t + dur + 0.3); am.stop(t + dur + 0.3)
  },
  // soft wood-pigeon coo (village roofs)
  coo(ctx, dest, t) {
    const f = rand(420, 520)
    const pattern = [0.35, 0.25, 0.25, 0.5]
    let time = t
    for (const d of pattern) {
      tone(ctx, dest, time, { f0: f * 0.9, f1: f, dur: d, peak: 0.11, a: 0.06, curve: 'lin' })
      time += d + 0.1
    }
  },
  // cuckoo-like falling third, far away (hills, woods edge)
  cuckoo(ctx, dest, t) {
    const f = rand(700, 780)
    for (let r = 0; r < 2; r++) {
      tone(ctx, dest, t + r * 0.9, { f0: f, f1: f * 0.98, dur: 0.22, peak: 0.1, a: 0.03 })
      tone(ctx, dest, t + r * 0.9 + 0.3, { f0: f * 0.82, f1: f * 0.8, dur: 0.32, peak: 0.09, a: 0.03 })
    }
  },
}

export function owl(ctx, dest, t) {
  const f = rand(330, 380)
  tone(ctx, dest, t, { f0: f * 0.95, f1: f, dur: 0.45, peak: 0.14, a: 0.08, curve: 'lin' })
  tone(ctx, dest, t + 0.75, { f0: f, f1: f * 0.9, dur: 0.25, peak: 0.08, a: 0.04, curve: 'lin' })
  tone(ctx, dest, t + 1.05, { f0: f, f1: f * 0.88, dur: 0.7, peak: 0.12, a: 0.1, curve: 'lin' })
}

// ---------------------------------------------------------------------------
// World life
// ---------------------------------------------------------------------------
export function anvil(ctx, dest, t, noise) {
  const f = rand(1150, 1350)
  for (const [r, p] of [[1, 0.12], [2.76, 0.06], [5.4, 0.03]]) tone(ctx, dest, t, { f0: f * r, dur: rand(0.5, 0.9), peak: p, a: 0.001 })
  burst(ctx, dest, t, noise, { dur: 0.03, peak: 0.25, f: 3000, q: 0.8 })
}

export function creak(ctx, dest, t) {
  const dur = rand(0.6, 1.2)
  const o = ctx.createOscillator(); o.type = 'sawtooth'
  const f = rand(70, 110)
  o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * rand(1.2, 1.6), t + dur)
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = rand(500, 900); bp.Q.value = 4
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.15); g.gain.setTargetAtTime(0, t + dur - 0.2, 0.1)
  o.connect(bp).connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.5)
}

export function bell(ctx, dest, t, { midi = 62, strikes = 3 } = {}) {
  for (let i = 0; i < strikes; i++) {
    const s = t + i * 2.2, f = mtof(midi)
    for (const [r, p, d] of [[0.5, 0.06, 5], [1, 0.1, 4], [1.19, 0.04, 2.5], [1.5, 0.03, 2], [2, 0.03, 1.6], [2.74, 0.02, 1]]) tone(ctx, dest, s, { f0: f * r, dur: d, peak: p, a: 0.002 })
  }
}

export function drip(ctx, dest, t) {
  const f = rand(1400, 2600)
  tone(ctx, dest, t, { f0: f, f1: f * 1.8, dur: 0.06, peak: 0.08, a: 0.001 })
}

export function plop(ctx, dest, t, noise) {
  const f = rand(500, 800)
  tone(ctx, dest, t, { f0: f, f1: f * 2.2, dur: 0.09, peak: 0.12, a: 0.002 })
  burst(ctx, dest, t, noise, { dur: 0.25, peak: 0.08, f: 1800, q: 0.7, f1: 900 })
}

export function twinkle(ctx, dest, t, { root = 76, count = 3 } = {}) {
  const steps = [0, 4, 7, 11, 14, 16, 19]
  for (let i = 0; i < count; i++) {
    const f = mtof(root + pick(steps))
    tone(ctx, dest, t + i * rand(0.08, 0.2), { f0: f, dur: rand(0.8, 1.6), peak: rand(0.025, 0.05), a: 0.003 })
  }
}

export function windChime(ctx, dest, t) {
  const notes = [79, 83, 86, 88, 91]
  const n = 2 + Math.floor(Math.random() * 4)
  for (let i = 0; i < n; i++) {
    const f = mtof(pick(notes))
    const s = t + i * rand(0.12, 0.4)
    tone(ctx, dest, s, { f0: f, dur: 2.2, peak: 0.035, a: 0.001 })
    tone(ctx, dest, s, { f0: f * 2.76, dur: 0.6, peak: 0.01, a: 0.001 })
  }
}

// ---------------------------------------------------------------------------
// Footsteps by surface. `force` 0..1 (walk ~0.5, run ~0.9, landing up to 1.3).
// ---------------------------------------------------------------------------
export const STEPS = {
  grass(ctx, dest, t, noise, force) {
    burst(ctx, dest, t, noise, { dur: 0.12, peak: 0.22 * force, f: rand(2600, 3800), q: 0.6, hp: 900 })
    burst(ctx, dest, t + 0.02, noise, { dur: 0.08, peak: 0.12 * force, f: rand(5000, 7000), q: 1 })
    tone(ctx, dest, t, { f0: 95, f1: 60, dur: 0.07, peak: 0.12 * force })
  },
  leaves(ctx, dest, t, noise, force) {
    for (let i = 0; i < 4; i++) burst(ctx, dest, t + i * rand(0.012, 0.035), noise, { dur: 0.04, peak: rand(0.1, 0.22) * force, f: rand(2500, 6000), q: 1.5, hp: 1200 })
    tone(ctx, dest, t, { f0: 90, f1: 55, dur: 0.08, peak: 0.13 * force })
  },
  dirt(ctx, dest, t, noise, force) {
    burst(ctx, dest, t, noise, { dur: 0.1, peak: 0.24 * force, type: 'lowpass', f: rand(900, 1400), q: 0.7, buf: 'pink' })
    burst(ctx, dest, t + 0.015, noise, { dur: 0.05, peak: 0.1 * force, f: rand(3000, 4500), q: 1.2 })
    tone(ctx, dest, t, { f0: 110, f1: 65, dur: 0.06, peak: 0.16 * force })
  },
  stone(ctx, dest, t, noise, force) {
    burst(ctx, dest, t, noise, { dur: 0.025, peak: 0.3 * force, f: rand(2200, 3200), q: 2 })
    burst(ctx, dest, t + 0.004, noise, { dur: 0.07, peak: 0.12 * force, f: rand(900, 1300), q: 3 })
    tone(ctx, dest, t, { f0: 140, f1: 80, dur: 0.05, peak: 0.14 * force })
  },
  wood(ctx, dest, t, noise, force) {
    burst(ctx, dest, t, noise, { dur: 0.16, peak: 0.35 * force, f: rand(180, 260), q: 5, buf: 'pink' })
    burst(ctx, dest, t, noise, { dur: 0.05, peak: 0.2 * force, f: rand(650, 900), q: 4 })
    tone(ctx, dest, t, { f0: rand(120, 150), f1: 90, dur: 0.12, peak: 0.16 * force })
  },
  water(ctx, dest, t, noise, force) {
    burst(ctx, dest, t, noise, { dur: 0.22, peak: 0.28 * force, f: rand(900, 1500), q: 0.8, a: 0.02, f1: 600 })
    burst(ctx, dest, t + 0.05, noise, { dur: 0.18, peak: 0.12 * force, f: rand(3000, 4000), q: 1, a: 0.01 })
    for (let i = 0; i < 3; i++) { const f = rand(500, 1100); tone(ctx, dest, t + rand(0.04, 0.2), { f0: f, f1: f * 1.9, dur: 0.05, peak: 0.05 * force }) }
  },
}

export function whoosh(ctx, dest, t, noise, { dur = 0.35, peak = 0.12, f0 = 500, f1 = 1800 } = {}) {
  const s = noiseSource(ctx, noise.pink, t, t + dur + 0.2)
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4
  bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur)
  s.connect(bp).connect(g).connect(dest)
}

export { tone, burst }
