// Optional recorded assets. public/audio/manifest.json lists the files that are actually
// present (written by tools/audio-import.mjs). Anything listed there replaces its
// procedural fallback; anything missing simply stays procedural. Swapping a sound is
// therefore: drop the file in public/audio, add it to the manifest, reload.
//
// Manifest shape:
// {
//   "music":    { "village": { "day": ["music/village-day.ogg"], "night": [...] }, ... },
//   "ambience": { "birds": ["amb/birds.ogg"], "river": [...], ... },     // looping beds
//   "oneshots": { "chime": [...], "footstep.grass": [...], ... }        // random pick
// }
import { audio } from './AudioEngine.js'

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'audio/'
const cache = new Map()
let manifest = { music: {}, ambience: {}, oneshots: {} }
let loaded = false

export async function loadManifest() {
  if (loaded) return manifest
  loaded = true
  try {
    const r = await fetch(BASE + 'manifest.json', { cache: 'no-cache' })
    if (r.ok) manifest = { music: {}, ambience: {}, oneshots: {}, ...(await r.json()) }
  } catch { /* no manifest: fully procedural */ }
  return manifest
}

export function getManifest() { return manifest }

/** Decodes a file once; resolves to an AudioBuffer or null (missing/undecodable). */
export function loadBuffer(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(BASE + path)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((ab) => (ab ? audio.ctx.decodeAudioData(ab) : null))
      .catch(() => null))
  }
  return cache.get(path)
}

/** All decoded buffers for a list of paths (missing ones dropped). */
export async function loadAll(paths = []) {
  const bufs = await Promise.all(paths.map(loadBuffer))
  return bufs.filter(Boolean)
}
