// Lightweight pub/sub + the celestial event scheduler. Events are rare and gentle:
// they should feel like discoveries, not alarms.
import { celestialUniforms } from '../celestial/celestialUniforms.js'

const listeners = new Map()

export const EVENTS = {
  meteorShower: { title: 'A meteor shower', body: 'Stars are falling over Luminara.', duration: 35 },
  auroraSurge: { title: 'The aurora surges', body: 'The sky is breathing deeply tonight.', duration: 45 },
  celestialGlow: { title: 'A rare celestial glow', body: 'The planets shine brighter than usual.', duration: 40 },
}

export const celestialEvents = {
  meteorRateMultiplier: 1,
  active: null, // { id, remaining }
  cooldown: 70, // seconds until the first possible event
  on(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); return () => listeners.get(name).delete(fn) },
  emit(name, data) { listeners.get(name)?.forEach((fn) => fn(data)) },

  trigger(id) {
    const ev = EVENTS[id]
    if (!ev) return
    this.active = { id, remaining: ev.duration, total: ev.duration }
    this.emit('celestialEvent', { id, ...ev })
  },

  update(dt) {
    const night = celestialUniforms.uNight.value
    if (this.active) {
      this.active.remaining -= dt
      if (this.active.remaining <= 0) { this.active = null; this.cooldown = 120 + Math.random() * 180 }
    } else if (night > 0.6) {
      this.cooldown -= dt
      if (this.cooldown <= 0) {
        const ids = Object.keys(EVENTS)
        this.trigger(ids[Math.floor(Math.random() * ids.length)])
      }
    }
    // Smooth envelopes (ease in and out over ~6 s)
    const a = this.active
    const env = a ? Math.min(1, (a.total - a.remaining) / 6, a.remaining / 6) : 0
    this.meteorRateMultiplier = 1 + (a?.id === 'meteorShower' ? env * 24 : 0)
    celestialUniforms.uAurora.value *= 1 + (a?.id === 'auroraSurge' ? env * 0.9 : 0)
    celestialUniforms.uHaloBoost.value = 1 + (a?.id === 'celestialGlow' ? env * 1.2 : 0)
    celestialUniforms.uPlanetVis.value = Math.min(1, celestialUniforms.uPlanetVis.value + (a?.id === 'celestialGlow' ? env * 0.2 : 0))
  },
}
