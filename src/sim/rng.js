// Deterministic draws. The simulation never uses Math.random: every choice is a
// hash of the world seed and a descriptive key, so a world replays identically
// from its seed and a save resumes exactly where it stopped.
export function hash(seed, key) {
  let h = 2166136261
  const s = seed + '|' + key
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  // murmur3 fmix32: full avalanche so keys differing by one character diverge.
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  return (h ^ (h >>> 12)) >>> 0
}
export const unit = (w, key) => hash(w.seed, key) / 4294967296
export const chance = (w, key, p) => unit(w, key) < p
export const pick = (w, key, list) => list[Math.floor(unit(w, key) * list.length)]
export const between = (w, key, lo, hi) => lo + Math.floor(unit(w, key) * (hi - lo + 1))
export function weighted(w, key, entries) {
  // entries: [[item, weight], ...]
  let total = 0
  for (const [, wt] of entries) total += Math.max(0, wt)
  if (total <= 0) return null
  let r = unit(w, key) * total
  for (const [item, wt] of entries) { r -= Math.max(0, wt); if (r < 0) return item }
  return entries[entries.length - 1][0]
}
export const clamp = (x, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, x))
// JSON turns -0 into 0; keep numbers save-stable.
export const r1 = (x) => Math.round(x * 10) / 10 + 0
export const r0 = (x) => Math.round(x) + 0
