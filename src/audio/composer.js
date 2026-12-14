// Generative score: each region has a musical identity (key, mode, tempo, metre,
// chord progression, instruments) and a small composer that writes phrases on the fly.
// Music arrives in sections separated by breathing rests, so the world's ambience gets
// room and the music never feels like one track on repeat. Night re-orchestrates every
// theme: slower, softer, bells and choir instead of flute.
import { INSTRUMENTS } from './synth.js'

const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
}

// Melodic rhythm cells (beats; negative = rest), per metre.
const CELLS = {
  4: [[2, 1, 1, 4], [1, 1, 2, 2, 2], [1.5, 0.5, 2, 4], [3, 1, 4], [2, 2, 4], [1, 1, 1, 1, 4], [-2, 1, 1, 4], [2, -1, 1, 2, 2], [-1, 1, 2, 4]],
  3: [[2, 1, 3], [1, 1, 1, 3], [3, 3], [-1, 1, 1, 3], [2, 1, 1, 2], [1.5, 0.5, 1, 3]],
}

export const THEMES = {
  village: {
    name: 'Mossmere Village', root: 65, mode: 'major', bpm: 84, meter: 3, reverb: 0.32,
    progression: [0, 3, 0, 4, 5, 3, 1, 4], cadence: [3, 4, 0, 0],
    pad: 'strings', arp: { inst: 'harp', steps: 6, pattern: [0, 1, 2, 1, 2, 1], prob: 0.85, vel: 0.5 },
    melody: ['flute', 'piano'], melodyDensity: 0.9, bass: [0], bells: 0.15,
    night: { melody: ['piano', 'celesta'], pad: 'strings', bpm: 0.85, bells: 0.35 },
  },
  woods: {
    name: 'Whispering Woods', root: 62, mode: 'dorian', bpm: 66, meter: 4, reverb: 0.5,
    progression: [0, 6, 3, 0, 0, 6, 4, 4], cadence: [3, 4, 0, 0],
    pad: 'strings', arp: { inst: 'harp', steps: 8, pattern: [0, 2, 4, 2, 1, 3, 4, 2], prob: 0.55, vel: 0.45 },
    melody: ['flute'], melodyDensity: 0.6, bass: [0], bells: 0.4,
    night: { melody: ['celesta', 'flute'], pad: 'choir', bpm: 0.88, bells: 0.6 },
  },
  river: {
    name: 'Silverstream', root: 63, mode: 'major', bpm: 72, meter: 4, reverb: 0.4,
    progression: [0, 4, 5, 3, 0, 4, 3, 4], cadence: [1, 4, 0, 0],
    pad: 'strings', arp: { inst: 'piano', steps: 8, pattern: [0, 1, 2, 3, 2, 1, 2, 1], prob: 0.92, vel: 0.4 },
    melody: ['piano'], melodyDensity: 0.55, melodyOctave: 1, bass: [0, 2], bells: 0.1,
    night: { melody: ['celesta', 'piano'], pad: 'strings', bpm: 0.85, bells: 0.3 },
  },
  hills: {
    name: 'Fernwood Hills', root: 67, mode: 'major', bpm: 92, meter: 4, reverb: 0.3,
    progression: [0, 3, 0, 4, 5, 3, 1, 4], cadence: [3, 4, 0, 0],
    pad: 'strings', padExtra: 'horn', arp: { inst: 'harp', steps: 8, pattern: [0, 2, 1, 2, 0, 2, 1, 3], prob: 0.8, vel: 0.45 },
    melody: ['flute', 'flute', 'piano'], melodyDensity: 1, bass: [0, 2], bells: 0.1,
    night: { melody: ['flute', 'celesta'], pad: 'strings', bpm: 0.82, bells: 0.3 },
  },
  ruins: {
    name: 'The Old Ruins', root: 57, mode: 'aeolian', bpm: 54, meter: 4, reverb: 0.6,
    progression: [0, 0, 5, 5, 3, 3, 4, 4], cadence: [5, 4, 0, 0],
    pad: 'choir', drone: true, arp: null,
    melody: ['flute', 'celesta'], melodyDensity: 0.35, bass: [], bells: 0.35,
    night: { melody: ['celesta'], pad: 'choir', bpm: 0.9, bells: 0.5 },
  },
  lake: {
    name: 'Starfall Lake', root: 61, mode: 'lydian', bpm: 60, meter: 4, reverb: 0.55,
    progression: [0, 0, 1, 1, 0, 0, 4, 4], cadence: [1, 4, 0, 0],
    pad: 'strings', arp: { inst: 'harp', steps: 8, pattern: [0, 1, 2, 4, 3, 2, 1, 2], prob: 0.6, vel: 0.4 },
    melody: ['piano', 'celesta'], melodyDensity: 0.45, melodyOctave: 1, bass: [0], bells: 0.5,
    night: { melody: ['celesta'], pad: 'choir', bpm: 0.85, bells: 0.8 },
  },
  heart: {
    name: 'The Heart Glade', root: 64, mode: 'lydian', bpm: 58, meter: 4, reverb: 0.6,
    progression: [0, 1, 0, 1, 5, 4, 1, 0], cadence: [1, 1, 0, 0],
    pad: 'choir', arp: { inst: 'harp', steps: 8, pattern: [0, 1, 2, 3, 4, 3, 2, 1], prob: 0.7, vel: 0.4 },
    melody: ['celesta'], melodyDensity: 0.4, melodyOctave: 1, bass: [0], bells: 0.6,
    night: { melody: ['celesta'], pad: 'choir', bpm: 0.9, bells: 0.8 },
  },
  wilds: {
    name: 'Open country', root: 65, mode: 'major', bpm: 70, meter: 4, reverb: 0.45,
    progression: [0, 3, 5, 4, 0, 3, 1, 4], cadence: [3, 4, 0, 0],
    pad: 'strings', arp: { inst: 'harp', steps: 8, pattern: [0, 2, 1, 2, 0, 2, 1, 2], prob: 0.4, vel: 0.35 },
    melody: ['piano', 'flute'], melodyDensity: 0.45, bass: [0], bells: 0.2,
    night: { melody: ['celesta', 'piano'], pad: 'strings', bpm: 0.85, bells: 0.4 },
  },
  menu: {
    name: 'Title', root: 61, mode: 'lydian', bpm: 56, meter: 4, reverb: 0.6, restless: true,
    progression: [0, 0, 1, 1, 5, 5, 4, 4], cadence: [1, 4, 0, 0],
    pad: 'choir', arp: { inst: 'harp', steps: 8, pattern: [0, 2, 4, 2, 1, 3, 4, 3], prob: 0.8, vel: 0.4 },
    melody: ['celesta'], melodyDensity: 0.5, melodyOctave: 1, bass: [0], bells: 0.5,
    night: { melody: ['celesta'], pad: 'choir', bpm: 1, bells: 0.5 },
  },
}

const rand = (a, b) => a + Math.random() * (b - a)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const mod = (a, n) => ((a % n) + n) % n

/**
 * A live generative performance of one theme.
 * @param ctx AudioContext or OfflineAudioContext
 * @param out destination node (dry); reverbSend optional
 */
export function createThemePlayer(ctx, out, reverbSend, theme, { noise, night = () => 0 } = {}) {
  const scale = MODES[theme.mode]
  const degToMidi = (d) => theme.root + 12 * Math.floor(d / 7) + scale[mod(d, 7)]
  const chordDegs = (d) => [d, d + 2, d + 4]

  const gain = ctx.createGain()
  gain.gain.value = 0
  gain.connect(out)
  const send = ctx.createGain()
  send.gain.value = theme.reverb
  if (reverbSend) gain.connect(send).connect(reverbSend)

  const s = {
    nextBar: 0, bar: 0, section: 0, phrasesLeft: 0, mode: 'full', lastMel: 7, motif: null,
    restingUntil: 0, active: true, padVoice: null, droneUntil: 0, stopAt: Infinity,
  }

  function newSection(t) {
    s.phrasesLeft = theme.restless ? 99 : 2 + Math.floor(Math.random() * 2)
    // Sections vary the texture so returning to a region never sounds identical.
    s.mode = s.section === 0 ? 'intro' : pick(['full', 'full', 'sparse', 'solo'])
    s.section++
    s.bar = 0
    s.motif = null
    s.nextBar = t
  }

  function play(inst, t, midi, dur, vel) {
    const fn = INSTRUMENTS[inst]
    if (!fn || t >= s.stopAt) return
    fn(ctx, gain, t + rand(-0.008, 0.012), midi, dur, Math.max(0.05, Math.min(1, vel + rand(-0.08, 0.08))), noise)
  }

  function writeBar(t) {
    const n = night()
    const bpm = theme.bpm * (1 + (theme.night.bpm - 1) * n)
    const beat = 60 / bpm
    const steps = theme.meter
    const barDur = beat * steps
    const prog = theme.progression
    const phraseBar = s.bar % 8
    const isLastPhrase = s.phrasesLeft <= 1
    const degAt = (k) => (isLastPhrase && k >= 4 ? theme.cadence[k - 4] : prog[k])
    const deg = degAt(phraseBar)
    const chord = chordDegs(deg)
    const mode = s.mode
    const loud = mode === 'intro' ? 0.7 : mode === 'sparse' ? 0.75 : 1

    // Pad (sustained chord), voiced around the root an octave below the melody.
    if (phraseBar === 0 || deg !== degAt(phraseBar - 1)) {
      let len = 1
      for (let k = phraseBar + 1; k < 8 && degAt(k) === deg; k++) len++
      const padInst = n > 0.55 ? theme.night.pad : theme.pad
      for (const d of chord) play(padInst, t, degToMidi(d - 7), barDur * len + 0.6, 0.55 * loud)
      if (theme.padExtra && mode !== 'sparse') play(theme.padExtra, t, degToMidi(deg - 7), barDur * len, 0.5 * (1 - n * 0.6))
    }
    if (theme.drone && s.droneUntil < t + barDur) {
      play('drone', t, theme.root - 24, barDur * 8, 0.7)
      s.droneUntil = t + barDur * 8
    }

    // Bass
    for (const b of theme.bass) if (b < steps) play('bass', t + b * beat, degToMidi(deg - 14), beat * 1.8, 0.55 * loud)

    // Arpeggio
    const arp = theme.arp
    if (arp && mode !== 'solo') {
      const sub = arp.steps / steps // notes per beat
      const ex = [...chord, chord[0] + 7, chord[1] + 7]
      const prob = arp.prob * (mode === 'sparse' ? 0.6 : 1) * (1 - n * 0.25)
      for (let i = 0; i < arp.steps; i++) {
        if (i > 0 && Math.random() > prob) continue
        const d = ex[arp.pattern[i % arp.pattern.length] % ex.length]
        play(arp.inst, t + i * beat / sub, degToMidi(d), beat / sub * 2, arp.vel * loud * (i === 0 ? 1.1 : 0.85))
      }
    }

    // Melody: two-bar cells, the first cell becomes a motif that returns later.
    if (mode !== 'sparse' && mode !== 'intro' && phraseBar % 2 === 0) {
      const density = theme.melodyDensity * (1 - 0.4 * n)
      const cellIndex = phraseBar / 2
      if (Math.random() < density || cellIndex === 3) {
        const instList = n > 0.55 ? theme.night.melody : theme.melody
        const inst = instList[(s.section + Math.floor(s.bar / 8)) % instList.length]
        writeCell(t, beat, steps, deg, degAt(mod(phraseBar + 1, 8)), cellIndex, inst, loud)
      }
    }

    // Bells: an occasional high chord tone.
    const bellP = theme.bells + (theme.night.bells - theme.bells) * n
    if (Math.random() < bellP * 0.5) play('celesta', t + beat * Math.floor(rand(0, steps)), degToMidi(pick(chord) + 14), beat * 2, 0.35)

    s.bar++
    return barDur
  }

  function writeCell(t, beat, steps, deg, nextDeg, cellIndex, inst, loud) {
    const oct = (theme.melodyOctave ?? 0) * 7
    let rhythm, contour
    if (cellIndex === 2 && s.motif) { rhythm = s.motif.rhythm; contour = s.motif.contour }
    else {
      rhythm = pick(CELLS[steps])
      contour = null
    }
    if (cellIndex === 3) rhythm = steps === 3 ? [1, 1, 4] : [1, 1, 2, 4] // cadence
    const tones = [...chordDegs(deg), ...chordDegs(nextDeg)].map((d) => mod(d, 7))
    let time = 0, d = s.lastMel, k = 0
    const newContour = []
    for (const r of rhythm) {
      const len = Math.abs(r) * beat
      if (r > 0) {
        if (contour) d = s.lastMel + contour[k % contour.length]
        else {
          const r0 = Math.random()
          d += r0 < 0.65 ? pick([-1, 1]) : r0 < 0.9 ? pick([-2, 2, 3]) : pick([-4, 4])
        }
        const strong = time % (steps === 3 ? 3 : 2) === 0
        const last = k === rhythm.length - 1 || len >= beat * 3
        if (strong || last) {
          // snap to the nearest chord tone
          let best = d, bd = 9
          for (let off = -3; off <= 3; off++) if (tones.includes(mod(d + off, 7)) && Math.abs(off) < bd) { bd = Math.abs(off); best = d + off }
          d = best
        }
        if (cellIndex === 3 && last) d = Math.round(d / 7) * 7 // resolve to the tonic
        d = Math.max(2, Math.min(11, d))
        newContour.push(d - s.lastMel)
        play(inst, t + time * beat, degToMidi(d + oct), len * 0.95, (0.62 + (strong ? 0.1 : 0)) * loud)
        k++
      }
      time += Math.abs(r)
    }
    s.lastMel = d
    if (cellIndex === 0) s.motif = { rhythm, contour: newContour }
  }

  return {
    theme,
    gain,
    start(t, fade = 4) {
      newSection(t + 0.05)
      gain.gain.cancelScheduledValues(t)
      gain.gain.setValueAtTime(gain.gain.value, t)
      gain.gain.linearRampToValueAtTime(1, t + fade)
    },
    /** Write music up to `until` seconds (context time). */
    schedule(until) {
      if (!s.active) return
      while (s.nextBar < until && s.nextBar < s.stopAt) {
        if (s.restingUntil > s.nextBar) { s.nextBar = s.restingUntil; newSection(s.nextBar); continue }
        s.nextBar += writeBar(s.nextBar)
        if (s.bar % 8 === 0) {
          s.phrasesLeft--
          if (s.phrasesLeft <= 0) {
            // Breathe: let the ambience carry the world for a while.
            s.restingUntil = s.nextBar + rand(14, 32) + (theme.restless ? -14 : 0)
          }
        }
      }
    },
    fadeOut(t, secs = 6) {
      gain.gain.cancelScheduledValues(t)
      gain.gain.setValueAtTime(gain.gain.value, t)
      gain.gain.linearRampToValueAtTime(0, t + secs)
      s.stopAt = t + secs
      setTimeout(() => this.dispose(), (secs + 6) * 1000)
    },
    get resting() { return s.restingUntil > ctx.currentTime },
    dispose() { s.active = false; try { gain.disconnect(); send.disconnect() } catch { /* already gone */ } },
  }
}
