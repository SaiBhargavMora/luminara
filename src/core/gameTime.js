// Maps the celestial clock (0..1 per cycle, see CelestialClock keyframes) onto a
// 24-hour day, so villagers, shops and beds can talk in hours.
// Anchors: Rose Dawn 0.9 = 06:00, Golden Twilight 0.0 = 08:00, high sun 0.16 = 12:00,
// Starfall Evening 0.36 = 19:00, Celestial Night 0.55 = 23:00, deep night 0.76 = 03:00.
const ANCHORS = [[0.0, 8], [0.16, 12], [0.36, 19], [0.55, 23], [0.76, 27], [0.9, 30], [1.0, 32]]

export function hourOf(clockTime) {
  const t = ((clockTime % 1) + 1) % 1
  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const [ta, ha] = ANCHORS[i], [tb, hb] = ANCHORS[i + 1]
    if (t >= ta && t <= tb) return (ha + ((t - ta) / (tb - ta)) * (hb - ha)) % 24
  }
  return 8
}

/** Inverse of hourOf: the clock fraction for an hour of the day. */
export function clockOfHour(hour) {
  let h = ((hour % 24) + 24) % 24
  if (h < 8) h += 24
  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const [ta, ha] = ANCHORS[i], [tb, hb] = ANCHORS[i + 1]
    if (h >= ha && h <= hb) return ta + ((h - ha) / (hb - ha)) * (tb - ta)
  }
  return 0
}

/** Whole cycles elapsed (a "day" count) for a clock value. */
export const dayOf = (clockTime) => Math.floor(clockTime - 0.9 + 1) // the day turns over at dawn

export function formatHour(h) {
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60)
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

/** Daylight 0..1 used for interior window light and NPC routines. */
export function daylight(clockTime) {
  const h = hourOf(clockTime)
  if (h >= 7 && h <= 18) return 1
  if (h > 18 && h < 20.5) return 1 - (h - 18) / 2.5
  if (h > 5 && h < 7) return (h - 5) / 2
  return 0
}
