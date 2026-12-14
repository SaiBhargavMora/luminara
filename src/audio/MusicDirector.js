// Chooses what plays: the region you stand in decides the theme, the sky decides how it
// is orchestrated. Changes are crossfaded over several seconds and only after you have
// actually settled somewhere (no flip-flopping at a border).
import { audio } from './AudioEngine.js'
import { THEMES, createThemePlayer } from './composer.js'
import { getManifest, loadAll } from './samples.js'

const REGION_THEME = { village: 'village', heart: 'heart', woods: 'woods', hills: 'hills', ruins: 'ruins', lake: 'lake', pond: 'lake', river: 'river' }
const SETTLE = 3.5 // seconds in a new place before the music follows
const FADE = 6

export function themeFor(phase, regionId) {
  if (phase === 'menu' || phase === 'loading') return 'menu'
  return REGION_THEME[regionId] ?? 'wilds'
}

/** Plays recorded tracks for a theme (when the manifest has them), with rests between. */
function createFilePlayer(ctx, out, themeId, files, night) {
  const gain = ctx.createGain()
  gain.gain.value = 0
  gain.connect(out)
  let active = true, nextStart = 0, src = null, stopAt = Infinity
  const bufs = { day: [], night: [] }
  const ready = Promise.all([loadAll(files.day ?? []), loadAll(files.night ?? [])]).then(([d, n]) => { bufs.day = d; bufs.night = n.length ? n : d })
  return {
    theme: THEMES[themeId], gain, file: true, ready,
    start(t, fade = 4) { nextStart = t + 0.1; gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(1, t + fade) },
    schedule(until) {
      if (!active || nextStart > until || nextStart >= stopAt) return
      const list = night() > 0.55 ? bufs.night : bufs.day
      if (!list.length) return
      const b = list[Math.floor(Math.random() * list.length)]
      src = ctx.createBufferSource()
      src.buffer = b
      src.connect(gain)
      src.start(nextStart)
      nextStart += b.duration + 10 + Math.random() * 20
    },
    fadeOut(t, secs = FADE) {
      gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + secs)
      stopAt = t + secs
      setTimeout(() => { active = false; try { src?.stop() } catch { /* ended */ } gain.disconnect() }, (secs + 0.5) * 1000)
    },
    get resting() { return !src },
    dispose() { active = false; gain.disconnect() },
  }
}

export class MusicDirector {
  constructor() {
    this.current = null
    this.currentId = null
    this.candidate = null
    this.candidateSince = 0
    this.night = 0
  }

  makePlayer(id) {
    const ctx = audio.ctx
    const files = getManifest().music?.[id]
    if (files && (files.day?.length || files.night?.length)) return createFilePlayer(ctx, audio.bus.music, id, files, () => this.night)
    return createThemePlayer(ctx, audio.bus.music, audio.musicVerbSend, THEMES[id], { noise: audio.noise, night: () => this.night })
  }

  switchTo(id) {
    const t = audio.now
    if (this.current) this.current.fadeOut(t, FADE)
    this.currentId = id
    this.current = this.makePlayer(id)
    // Let the old theme thin out before the new one enters.
    this.current.start(t + (this.currentId && this.current ? 1.5 : 0), 4)
  }

  update(dt, { phase, region, night }) {
    if (!audio.ready) return
    this.night = night
    const want = themeFor(phase, region)
    const t = audio.now
    if (want !== this.candidate) { this.candidate = want; this.candidateSince = t }
    const settle = !this.currentId || want === 'menu' || this.currentId === 'menu' ? 0 : SETTLE
    if (want !== this.currentId && t - this.candidateSince >= settle) this.switchTo(want)
    this.current?.schedule(t + 1.2)
  }

  state() { return { theme: this.currentId, candidate: this.candidate, resting: !!this.current?.resting, file: !!this.current?.file, night: +this.night.toFixed(2) } }
}
