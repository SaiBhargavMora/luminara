// Browser glue: one living world per save, advanced by the game clock, saved
// to localStorage, and caught up for the time the player was away.
import { createWorld, advance, serialize, deserialize, listeners } from './world.js'
import { use as usePower } from './powers.js'
import { dialogueFor } from './voice.js'
import { setWeather, seasonOf } from '../systems/WeatherSystem.js'
import { dayOf as clockDayOf } from '../core/gameTime.js'
import { setDayOffset, seasonIndexOf, SEASONS, SEASON } from './time.js'

const KEY = 'luminara.world.v1'
const AWAY_MINUTES_PER_DAY = 15 // while away, a day passes every 15 real minutes
const MAX_AWAY_DAYS = 30

let world = null
let carry = 0
let lastClock = null
let lastSave = 0
let skyDay = -1

// Seasons have one source of truth: the weather system's seasonOf(clock).
function alignSeasons(w, clockTime) {
  const want = SEASONS.indexOf(seasonOf(clockTime)[0].toUpperCase() + seasonOf(clockTime).slice(1))
  if (want < 0 || seasonIndexOf(w.day, w.dayOffset || 0) === want) return
  let off = Math.floor(clockDayOf(clockTime)) - w.day
  for (let i = 0; i < 4 && seasonIndexOf(w.day, off) !== want; i++) off += SEASON
  w.dayOffset = off
  w.season = want
  setDayOffset(off)
}

// The valley's weather of the day sets the sky at dawn; the sky then drifts on its own.
function syncSky(w, force = false) {
  if (!force && w.day === skyDay) return
  skyDay = w.day
  setWeather(w.weather.kind, { lock: false, seconds: force ? 8 : 40 })
}

export function loadWorld(seed = 'luminara') {
  let saved = null
  try { saved = globalThis.localStorage?.getItem(KEY) } catch { /* storage blocked */ }
  world = (saved && deserialize(saved)) || createWorld(seed)
  setDayOffset(world.dayOffset || 0)
  // The valley went on without you.
  const away = world.savedAt ? (Date.now() - world.savedAt) / 60000 : 0
  const days = Math.min(MAX_AWAY_DAYS, Math.floor(away / AWAY_MINUTES_PER_DAY))
  if (days > 0) { const before = world.serial; advance(world, days * 24); world.awayReport = { days, from: before } }
  return world
}
export const getWorld = () => world || loadWorld()

export function saveWorld() {
  if (!world) return
  world.savedAt = Date.now()
  try { globalThis.localStorage?.setItem(KEY, serialize(world)) } catch { /* full or blocked: keep running */ }
}
export function resetWorld(seed) { world = createWorld(seed || 'luminara-' + Date.now().toString(36)); carry = 0; setDayOffset(0); skyDay = -1; saveWorld(); return world }

/** Advance by the game clock: one celestial cycle is one simulated day. */
export function tickWorld(clockTime) {
  const w = getWorld()
  alignSeasons(w, clockTime)
  if (lastClock == null) { lastClock = clockTime; return }
  let d = clockTime - lastClock
  lastClock = clockTime
  if (d < 0 || d > 2) d = 0 // a clock jump (sleep is handled by the game as a normal advance)
  carry += d * 24
  const hours = Math.floor(carry)
  if (hours > 0) { carry -= hours; advance(w, Math.min(hours, 48)) }
  syncSky(w)
  const now = performance.now()
  if (now - lastSave > 30000) { lastSave = now; saveWorld() }
}
export function fastForward(days) { advance(getWorld(), days * 24); saveWorld() }
export function intervene(key, target) {
  const w = getWorld(), r = usePower(w, key, target)
  if (r?.ok && (key === 'rain' || key === 'clear')) { w.weather.kind = w.weather.forced.kind; syncSky(w, true) }
  saveWorld(); return r
}
export const villagerLine = (id, salt) => (world ? dialogueFor(world, id, salt) : null)
export { listeners }
