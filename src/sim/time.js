// Calendar and the chronicle: the world's written history.
// Seasons follow the sky: SEASON must equal SEASON_DAYS in src/systems/WeatherSystem.js
// (the single source of truth; not imported so the simulation stays headless).
// A year is a fixed 48 days so ageing does not speed up with short seasons.
export const SEASON = 3
export const YEAR = 48
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter']
export const dayOf = (hour) => Math.floor(hour / 24)
// Days between the simulation's day 0 and the game clock's day 0 (set by live.js from the save).
let offset = 0
export const setDayOffset = (d) => { offset = d | 0 }
export const seasonIndexOf = (day, off = offset) => ((Math.floor((day + off) / SEASON) % 4) + 4) % 4
export function calendarOf(day) {
  const si = seasonIndexOf(day)
  return { day: (((day + offset) % SEASON) + SEASON) % SEASON + 1, season: SEASONS[si], seasonIndex: si, year: Math.floor(day / YEAR) + 1 }
}
export const when = (day) => { const c = calendarOf(day); return c.season + ' ' + c.day + ', year ' + c.year }

// Subscribers (UI toasts, dialogue) live outside the saved state.
export const listeners = new Set()

export function chronicle(w, type, title, text, { people = [], names, place = null, weight = 1 } = {}) {
  const e = { id: ++w.serial, day: w.day, hour: w.hour % 24, type, title, text, people, place, weight }
  e.names = names || people.map((id) => w.people[id]?.name).filter(Boolean)
  w.chronicle.unshift(e)
  if (w.chronicle.length > 240) w.chronicle.pop()
  for (const fn of listeners) try { fn(e, w) } catch { /* a listener must never break the world */ }
  return e
}
