// Calendar and the chronicle: the world's written history.
export const SEASON = 10
export const YEAR = SEASON * 4
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter']
export const dayOf = (hour) => Math.floor(hour / 24)
export function calendarOf(day) {
  return { day: (day % SEASON) + 1, season: SEASONS[Math.floor(day / SEASON) % 4], seasonIndex: Math.floor(day / SEASON) % 4, year: Math.floor(day / YEAR) + 1 }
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
