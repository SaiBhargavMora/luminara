// Interaction system: anything the player can use registers an interactable.
// Each frame the best candidate in front of the player becomes the focus, its
// prompt is shown on the HUD, and pressing E uses it.
//
// interactable: {
//   id, space ('world' or an interior id), x, y, z, radius,
//   prompt(): { verb, label } | null   (null = not usable right now)
//   use()
// }
import { runtime } from '../core/runtime.js'
import { useWorldStore } from '../store/worldStore.js'

const items = new Map()

export function addInteractable(o) {
  items.set(o.id, o)
  return () => { if (items.get(o.id) === o) items.delete(o.id) }
}

// While seated, the prompt explains how to get up.
items.set('__stand', { id: '__stand', space: '-', x: 0, y: 0, z: 0, prompt: () => (runtime.player.mode === 'sit' ? { verb: 'Move', label: 'to stand up' } : null), use: () => {} })

export const currentSpace = () => runtime.interior?.id ?? 'world'

let lastUsedAt = -1, promptTimer = 0, lastKey = ''

export function updateInteraction(dt) {
  const p = runtime.player.position
  const space = currentSpace()
  const fx = Math.sin(runtime.player.facing), fz = Math.cos(runtime.player.facing)
  let best = null, bestScore = Infinity
  if (runtime.player.mode === 'walk' || runtime.player.mode === 'sit') {
    for (const o of items.values()) {
      if (o.space !== space) continue
      const dx = o.x - p.x, dz = o.z - p.z, dy = o.y - (p.y + 1.0)
      const r = o.radius ?? 1.6
      const d2 = dx * dx + dz * dz
      if (d2 > r * r || Math.abs(dy) > 1.8) continue
      const d = Math.sqrt(d2)
      const facingDot = d > 0.01 ? (dx * fx + dz * fz) / d : 1
      if (facingDot < -0.1 && d > 0.8) continue // behind the player
      const score = d * (1.6 - facingDot * 0.6) + (o.priority ?? 0)
      if (score < bestScore && o.prompt() !== null) { best = o; bestScore = score }
    }
  }
  // while sitting, only "stand up" style actions on the seat itself are offered
  if (runtime.player.mode === 'sit') best = items.get('__stand') ?? null
  if (runtime.carry.id) best = items.get('__carry') ?? best

  runtime.interact.focus = best
  promptTimer -= dt
  const pr = best ? best.prompt() : null
  const key = pr ? `${best.id}|${pr.verb}|${pr.label}` : ''
  if (key !== lastKey || promptTimer <= 0) {
    promptTimer = 0.25
    if (key !== lastKey) useWorldStore.getState().setPrompt(pr)
    lastKey = key
  }
  const inp = runtime.input
  if (inp.interactPressedAt > lastUsedAt) {
    lastUsedAt = inp.interactPressedAt
    const st = useWorldStore.getState()
    if (st.reading) { st.setReading(null); return }
    if (best && pr) best.use()
  }
}

/** Debug/testing: interactables in the current space, nearest first. */
export function listInteractables() {
  const p = runtime.player.position, space = currentSpace()
  return [...items.values()].filter((o) => o.space === space).map((o) => ({ id: o.id, x: o.x, y: o.y, z: o.z, d: Math.hypot(o.x - p.x, o.z - p.z), prompt: o.prompt() })).sort((a, b) => a.d - b.d)
}
