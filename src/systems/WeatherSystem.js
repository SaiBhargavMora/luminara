// Weather: a Markov chain of weather kinds, blended smoothly into runtime.weather.
// Everything else (sky, fog, lights, materials, rain and snow, villagers, animals,
// water) reads runtime.weather, so the systems never talk to each other directly.
//
// Seasons turn every SEASON_DAYS game days. They change the odds: summer is mostly
// clear, autumn wet and foggy, and snow only falls in winter.
import { runtime } from '../core/runtime.js'
import { dayOf } from '../core/gameTime.js'
import { mulberry32 } from '../core/random.js'

export const KINDS = {
  clear: { cloud: 0.12, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.25 },
  cloudy: { cloud: 0.62, rain: 0, snow: 0, fog: 0.08, storm: 0, wind: 0.45 },
  fog: { cloud: 0.42, rain: 0, snow: 0, fog: 1, storm: 0, wind: 0.08 },
  drizzle: { cloud: 0.7, rain: 0.35, snow: 0, fog: 0.2, storm: 0, wind: 0.35 },
  rain: { cloud: 0.85, rain: 0.75, snow: 0, fog: 0.25, storm: 0, wind: 0.55 },
  storm: { cloud: 1, rain: 1, snow: 0, fog: 0.3, storm: 1, wind: 1 },
  snow: { cloud: 0.8, rain: 0, snow: 0.8, fog: 0.3, storm: 0, wind: 0.3 },
}

export const SEASONS = ['spring', 'summer', 'autumn', 'winter']
// Keep in step with SEASON in src/sim/time.js (simulation thread, PR 5), which must stay headless.
export const SEASON_DAYS = 3

// next-kind weights per season: [clear, cloudy, fog, drizzle, rain, storm, snow]
const ODDS = {
  spring: [4, 3, 1, 2, 2, 0.6, 0],
  summer: [6, 2, 0.4, 0.8, 1, 1, 0],
  autumn: [2, 3, 2, 2, 2.4, 0.8, 0],
  winter: [2, 3, 1.5, 0.6, 0.6, 0.2, 3.5],
}
const ORDER = ['clear', 'cloudy', 'fog', 'drizzle', 'rain', 'storm', 'snow']
// weather rarely jumps straight from blue sky to a thunderstorm
const BRIDGE = { clear: { storm: 'cloudy', rain: 'cloudy', snow: 'cloudy' }, fog: { storm: 'rain' } }

const rand = mulberry32((Date.now() & 0xffff) ^ 0x51ed)
const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '')

const state = {
  kind: params.get('weather') && KINDS[params.get('weather')] ? params.get('weather') : 'clear',
  locked: !!(params.get('weather') && KINDS[params.get('weather')]),
  timer: 80 + rand() * 60, // seconds until the next change
  blend: 1, // 0..1 progress towards the current kind's targets
  from: { ...KINDS.clear },
  lightningIn: 6,
  forcedSeason: SEASONS.includes(params.get('season')) ? params.get('season') : null,
}

export function seasonOf(clockTime) {
  if (state.forcedSeason) return state.forcedSeason
  return SEASONS[Math.floor(Math.max(0, dayOf(clockTime)) / SEASON_DAYS) % 4]
}

/** Change the weather now (debug hook and save restore). Blends over `seconds`. */
export function setWeather(kind, { lock = true, seconds = 6 } = {}) {
  if (!KINDS[kind]) return
  const w = runtime.weather
  state.from = { cloud: w.cloud, rain: w.rain, snow: w.snow, fog: w.fog, storm: w.storm, wind: w.wind }
  state.kind = kind
  state.blend = 0
  state.blendTime = seconds
  state.locked = lock
  state.timer = 120 + rand() * 160
}
export const unlockWeather = () => { state.locked = false }
export const weatherState = () => ({ ...state, current: { ...runtime.weather } })

function pickNext(season) {
  const odds = ODDS[season]
  let total = 0
  for (let i = 0; i < ORDER.length; i++) if (ORDER[i] !== state.kind) total += odds[i]
  let r = rand() * total
  let next = 'clear'
  for (let i = 0; i < ORDER.length; i++) {
    if (ORDER[i] === state.kind) continue
    r -= odds[i]
    if (r <= 0) { next = ORDER[i]; break }
  }
  return BRIDGE[state.kind]?.[next] ?? next
}

const smooth = (t) => t * t * (3 - 2 * t)

export function updateWeather(dt) {
  dt = Math.min(dt, 0.1)
  const w = runtime.weather
  const season = seasonOf(runtime.clockTime)
  w.season = season
  // snow out of season turns to rain (and the reverse in deep winter)
  if (!state.locked) {
    if (state.kind === 'snow' && season !== 'winter') setWeather('rain', { lock: false, seconds: 30 })
    state.timer -= dt
    if (state.timer <= 0) setWeather(pickNext(season), { lock: false, seconds: 25 + rand() * 20 })
  }
  // blend towards the target kind
  state.blend = Math.min(1, state.blend + dt / (state.blendTime ?? 20))
  const k = smooth(state.blend), to = KINDS[state.kind]
  for (const key of ['cloud', 'rain', 'snow', 'fog', 'storm', 'wind']) w[key] = state.from[key] + (to[key] - state.from[key]) * k
  // gusts on top of the base wind
  w.gust = Math.max(0, Math.sin(runtime.elapsed * 0.37) * Math.sin(runtime.elapsed * 0.11 + 1.3)) * (0.3 + w.wind * 0.7)
  w.kind = w.rain > 0.15 ? (w.storm > 0.5 ? 'storm' : 'rain') : w.snow > 0.15 ? 'snow' : w.fog > 0.5 ? 'fog' : w.cloud > 0.5 ? 'cloudy' : 'clear'
  // surfaces get wet quickly and dry slowly; snow settles and melts slower still
  w.wet = Math.max(0, Math.min(1, w.wet + (w.rain > 0.05 ? w.rain * dt / 25 : -dt / (w.cloud > 0.6 ? 160 : 70))))
  w.snowCover = Math.max(0, Math.min(1, (w.snowCover ?? 0) + (w.snow > 0.05 ? w.snow * dt / 60 : -dt / (season === 'winter' ? 400 : 90))))
  // lightning: a flash level the lights and sky use, and an event others can react to
  w.flash = Math.max(0, (w.flash ?? 0) - dt * 5)
  if (w.storm > 0.6) {
    state.lightningIn -= dt
    if (state.lightningIn <= 0) {
      state.lightningIn = 5 + rand() * 12
      const a = rand() * Math.PI * 2, d = 140 + rand() * 200
      const p = runtime.player.position
      w.lightning = { n: (w.lightning?.n ?? 0) + 1, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, at: runtime.elapsed, dist: d }
    }
  }
  if (w.lightning && runtime.elapsed - w.lightning.at < 0.6) {
    const t = runtime.elapsed - w.lightning.at
    // two quick strokes
    w.flash = Math.max(w.flash, t < 0.08 ? 1 : t > 0.18 && t < 0.28 ? 0.8 : 0)
  }
}
