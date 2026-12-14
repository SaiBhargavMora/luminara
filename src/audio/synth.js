// Procedural instruments and textures built from plain Web Audio nodes.
// Every voice is (ctx, dest, time, midi|freq, duration, velocity) -> schedules itself and
// cleans up when done. These are the fallback for any sample file that is not present,
// so the world always has a full soundtrack even with zero downloaded assets.

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12)
const rand = (a, b) => a + Math.random() * (b - a)

// ---------------------------------------------------------------------------
// Buffers
// ---------------------------------------------------------------------------
export function makeNoiseBuffers(ctx) {
  const len = ctx.sampleRate * 6
  const make = (fill) => {
    const b = ctx.createBuffer(1, len, ctx.sampleRate)
    fill(b.getChannelData(0))
    return b
  }
  const white = make((d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 })
  const pink = make((d) => {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
      b6 = w * 0.115926
    }
  })
  const brown = make((d) => {
    let last = 0
    for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5 }
  })
  crossfadeLoop(white); crossfadeLoop(pink); crossfadeLoop(brown)
  return { white, pink, brown }
}

// Blend the tail into the head so a looping buffer has no click.
function crossfadeLoop(buf, seconds = 0.25) {
  const n = Math.floor(buf.sampleRate * seconds)
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < n; i++) {
      const t = i / n
      d[i] = d[i] * t + d[d.length - n + i] * (1 - t)
    }
  }
}

/** Stereo reverb impulse: decaying noise that darkens as it fades. */
export function makeImpulse(ctx, seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds)
  const b = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c)
    let lp = 0
    for (let i = 0; i < len; i++) {
      const t = i / len
      const k = 0.15 + 0.8 * t // more smoothing (darker) later in the tail
      lp = lp + (1 - k) * ((Math.random() * 2 - 1) - lp)
      const pre = i < ctx.sampleRate * 0.012 ? 0 : 1
      d[i] = lp * Math.pow(1 - t, decay) * pre
    }
  }
  return b
}

/** Night insects: several crickets at slightly different pitches and rhythms, 8 s loop. */
export function makeCricketLoop(ctx) {
  const sr = ctx.sampleRate, len = sr * 8
  const b = ctx.createBuffer(2, len, sr)
  const L = b.getChannelData(0), R = b.getChannelData(1)
  for (let k = 0; k < 7; k++) {
    const f = rand(3900, 5200), pan = Math.random()
    const period = rand(0.55, 1.1), pulses = 2 + Math.floor(Math.random() * 3)
    const amp = rand(0.05, 0.14)
    for (let t0 = rand(0, period); t0 < 7.6; t0 += period * rand(0.9, 1.1)) {
      for (let p = 0; p < pulses; p++) {
        const s0 = Math.floor((t0 + p * 0.045) * sr), n = Math.floor(0.028 * sr)
        for (let i = 0; i < n && s0 + i < len; i++) {
          const e = Math.sin(Math.PI * i / n)
          const v = Math.sin(2 * Math.PI * f * (s0 + i) / sr) * e * e * amp
          L[s0 + i] += v * (1 - pan); R[s0 + i] += v * pan
        }
      }
    }
  }
  crossfadeLoop(b, 0.3)
  return b
}

/** Frogs by the water at night: soft low croaks. */
export function makeFrogLoop(ctx) {
  const sr = ctx.sampleRate, len = sr * 10
  const b = ctx.createBuffer(2, len, sr)
  const L = b.getChannelData(0), R = b.getChannelData(1)
  for (let k = 0; k < 4; k++) {
    const base = rand(140, 260), pan = Math.random(), amp = rand(0.12, 0.25)
    for (let t0 = rand(0, 2); t0 < 9.2; t0 += rand(1.2, 3.5)) {
      const reps = 1 + Math.floor(Math.random() * 3)
      for (let r = 0; r < reps; r++) {
        const s0 = Math.floor((t0 + r * 0.22) * sr), n = Math.floor(0.16 * sr)
        let ph = 0
        for (let i = 0; i < n && s0 + i < len; i++) {
          const t = i / n
          const f = base * (1.15 - 0.3 * t)
          ph += 2 * Math.PI * f / sr
          // pulsed (ribbit-like) amplitude with a buzzy waveform
          const am = 0.5 + 0.5 * Math.sin(2 * Math.PI * 38 * i / sr)
          const wave = Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.15 * Math.sin(3 * ph)
          const v = wave * am * Math.sin(Math.PI * t) * amp
          L[s0 + i] += v * (1 - pan); R[s0 + i] += v * pan
        }
      }
    }
  }
  crossfadeLoop(b, 0.3)
  return b
}

/** Fire: brown-noise roar plus random crackles and pops. */
export function makeFireLoop(ctx) {
  const sr = ctx.sampleRate, len = sr * 6
  const b = ctx.createBuffer(1, len, sr)
  const d = b.getChannelData(0)
  let lp = 0, lp2 = 0
  for (let i = 0; i < len; i++) {
    lp += 0.02 * ((Math.random() * 2 - 1) - lp)
    lp2 += 0.3 * (lp - lp2)
    d[i] = lp2 * 1.6 * (0.8 + 0.2 * Math.sin(i / sr * 2.1))
  }
  const crackles = 140
  for (let k = 0; k < crackles; k++) {
    const s0 = Math.floor(Math.random() * (len - sr * 0.05))
    const n = Math.floor(rand(0.002, 0.012) * sr)
    const amp = Math.pow(Math.random(), 3) * 0.9 + 0.05
    let hp = 0, prev = 0
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1
      hp = 0.6 * (hp + w - prev); prev = w
      d[s0 + i] += hp * amp * Math.pow(1 - i / n, 2)
    }
  }
  crossfadeLoop(b, 0.2)
  return b
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function env(ctx, t, { a = 0.01, peak = 1, tau = 0.5, sustain = 0, hold = 0, release = 0.3, dur = 1 }) {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + a)
  if (sustain > 0) g.gain.setTargetAtTime(peak * sustain, t + a + hold, tau)
  else g.gain.setTargetAtTime(0, t + a + hold, tau)
  const end = t + Math.max(dur, a + 0.02)
  g.gain.setTargetAtTime(0, end, release / 3)
  return { g, stop: end + release * 1.5 }
}

function osc(ctx, type, f, t, stop, detune = 0) {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (detune) o.detune.value = detune
  o.start(t)
  o.stop(stop)
  return o
}

export function noiseSource(ctx, buffer, t, stop, loop = true) {
  const s = ctx.createBufferSource()
  s.buffer = buffer
  s.loop = loop
  s.loopStart = 0
  s.start(t, Math.random() * Math.max(0, buffer.duration - 1))
  if (stop) s.stop(stop)
  return s
}

// ---------------------------------------------------------------------------
// Instruments (music). Velocity 0..1.
// ---------------------------------------------------------------------------
export const INSTRUMENTS = {
  piano(ctx, dest, t, midi, dur, vel = 0.6) {
    const f = mtof(midi)
    const decay = 1.6 * Math.pow(2, (60 - midi) / 24)
    const { g, stop } = env(ctx, t, { a: 0.004, peak: 0.32 * vel, tau: decay * 0.5, hold: 0.02, release: 0.35, dur: Math.max(dur, 0.3) })
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(Math.min(16000, f * 7 + vel * 2500), t)
    lp.frequency.setTargetAtTime(f * 2.5 + 300, t + 0.01, 0.35)
    lp.connect(g).connect(dest)
    const o1 = osc(ctx, 'triangle', f, t, stop)
    const o2 = osc(ctx, 'sine', f * 2.001, t, stop)
    const o3 = osc(ctx, 'sine', f * 3.004, t, stop)
    const g2 = ctx.createGain(); g2.gain.value = 0.35
    const g3 = ctx.createGain(); g3.gain.setValueAtTime(0.18, t); g3.gain.setTargetAtTime(0, t, 0.25)
    o1.connect(lp); o2.connect(g2).connect(lp); o3.connect(g3).connect(lp)
    return stop
  },

  harp(ctx, dest, t, midi, dur, vel = 0.6) {
    const f = mtof(midi)
    const { g, stop } = env(ctx, t, { a: 0.003, peak: 0.26 * vel, tau: 0.9 * Math.pow(2, (60 - midi) / 30), release: 0.4, dur: Math.max(dur, 1.8) })
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 6, t); lp.frequency.setTargetAtTime(f * 2, t, 0.3)
    lp.connect(g).connect(dest)
    osc(ctx, 'triangle', f, t, stop).connect(lp)
    const o2 = osc(ctx, 'sine', f * 2, t, stop)
    const g2 = ctx.createGain(); g2.gain.value = 0.25
    o2.connect(g2).connect(lp)
    return stop
  },

  flute(ctx, dest, t, midi, dur, vel = 0.6, noise) {
    const f = mtof(midi)
    const { g, stop } = env(ctx, t, { a: 0.09, peak: 0.16 * vel, sustain: 0.85, tau: 0.4, hold: 0.05, release: 0.28, dur })
    g.connect(dest)
    const o = osc(ctx, 'sine', f * 0.985, t, stop)
    o.frequency.linearRampToValueAtTime(f, t + 0.07)
    const o2 = osc(ctx, 'triangle', f, t, stop)
    const g2 = ctx.createGain(); g2.gain.value = 0.18
    // delayed vibrato
    const lfo = osc(ctx, 'sine', rand(4.6, 5.4), t, stop)
    const depth = ctx.createGain()
    depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(0.5, dur * 0.6))
    lfo.connect(depth); depth.connect(o.frequency); depth.connect(o2.frequency)
    o.connect(g); o2.connect(g2).connect(g)
    if (noise) {
      const n = noiseSource(ctx, noise.white, t, stop)
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 1.2
      const ng = ctx.createGain(); ng.gain.setValueAtTime(0.05, t); ng.gain.setTargetAtTime(0.012, t + 0.08, 0.1)
      n.connect(bp).connect(ng).connect(g)
    }
    return stop
  },

  strings(ctx, dest, t, midi, dur, vel = 0.5) {
    const f = mtof(midi)
    const { g, stop } = env(ctx, t, { a: 1.4, peak: 0.06 * vel, sustain: 1, tau: 1, release: 2.4, dur })
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = Math.min(2600, 700 + f * 1.4); lp.Q.value = 0.4
    lp.connect(g).connect(dest)
    for (const d of [-7, 0, 6]) osc(ctx, 'sawtooth', f, t, stop, d + rand(-2, 2)).connect(lp)
    // slow swell / bow movement
    const lfo = osc(ctx, 'sine', rand(0.15, 0.3), t, stop)
    const lg = ctx.createGain(); lg.gain.value = 180
    lfo.connect(lg).connect(lp.frequency)
    return stop
  },

  choir(ctx, dest, t, midi, dur, vel = 0.5) {
    const f = mtof(midi)
    const { g, stop } = env(ctx, t, { a: 1.8, peak: 0.2 * vel, sustain: 1, tau: 1, release: 2.8, dur })
    g.connect(dest)
    const src = ctx.createGain()
    for (const d of [-9, 4]) osc(ctx, 'sawtooth', f, t, stop, d).connect(src)
    const vib = osc(ctx, 'sine', 4.8, t, stop)
    const vg = ctx.createGain(); vg.gain.value = 6
    vib.connect(vg)
    // 'oo' / 'ah' formants
    for (const [ff, q, a] of [[420, 6, 1], [880, 8, 0.55], [2400, 10, 0.18]]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q
      const ga = ctx.createGain(); ga.gain.value = a
      src.connect(bp).connect(ga).connect(g)
    }
    return stop
  },

  celesta(ctx, dest, t, midi, dur, vel = 0.5) {
    const f = mtof(midi)
    const { g, stop } = env(ctx, t, { a: 0.002, peak: 0.14 * vel, tau: 0.9, release: 0.5, dur: Math.max(dur, 2.2) })
    g.connect(dest)
    const car = osc(ctx, 'sine', f, t, stop)
    const mod = osc(ctx, 'sine', f * 3.5, t, stop)
    const idx = ctx.createGain(); idx.gain.setValueAtTime(f * 1.6, t); idx.gain.setTargetAtTime(f * 0.1, t, 0.15)
    mod.connect(idx).connect(car.frequency)
    car.connect(g)
    const o2 = osc(ctx, 'sine', f * 4.01, t, stop)
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.25, t); g2.gain.setTargetAtTime(0, t, 0.2)
    o2.connect(g2).connect(g)
    return stop
  },

  bass(ctx, dest, t, midi, dur, vel = 0.5) {
    const f = mtof(midi)
    const { g, stop } = env(ctx, t, { a: 0.05, peak: 0.075 * vel, sustain: 0.6, tau: 0.8, release: 0.8, dur })
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380
    lp.connect(g).connect(dest)
    osc(ctx, 'sine', f, t, stop).connect(lp)
    const o2 = osc(ctx, 'triangle', f, t, stop)
    const g2 = ctx.createGain(); g2.gain.value = 0.3
    o2.connect(g2).connect(lp)
    return stop
  },

  horn(ctx, dest, t, midi, dur, vel = 0.5) {
    const f = mtof(midi)
    const { g, stop } = env(ctx, t, { a: 0.25, peak: 0.07 * vel, sustain: 0.9, tau: 0.6, release: 0.9, dur })
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7
    lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(900 + f, t + 0.4)
    lp.connect(g).connect(dest)
    osc(ctx, 'sawtooth', f, t, stop, -3).connect(lp)
    osc(ctx, 'sawtooth', f, t, stop, 4).connect(lp)
    return stop
  },

  drone(ctx, dest, t, midi, dur, vel = 0.5) {
    const f = mtof(midi)
    const { g, stop } = env(ctx, t, { a: 3, peak: 0.09 * vel, sustain: 1, tau: 1, release: 4, dur })
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520
    lp.connect(g).connect(dest)
    for (const [r, d] of [[1, 0], [1.5, 3], [2, -4]]) osc(ctx, r === 1 ? 'sawtooth' : 'triangle', f * r, t, stop, d).connect(lp)
    const lfo = osc(ctx, 'sine', 0.07, t, stop)
    const lg = ctx.createGain(); lg.gain.value = 220
    lfo.connect(lg).connect(lp.frequency)
    return stop
  },
}
