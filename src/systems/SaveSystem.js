// Local persistence (localStorage) behind a small interface so a cloud backend can
// replace it later. All reads are validated; corrupted data is discarded safely.
const KEY_GAME = 'luminara.save.v1'
const KEY_SETTINGS = 'luminara.settings.v1'
const VERSION = 1

function read(key) {
  try {
    const raw = globalThis.localStorage?.getItem(key)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object' || data.version !== VERSION) return null
    return data
  } catch (e) {
    console.warn('[Luminara] Ignoring unreadable save data', e)
    return null
  }
}
function write(key, data) {
  try { globalThis.localStorage?.setItem(key, JSON.stringify({ ...data, version: VERSION, savedAt: Date.now() })) } catch (e) { /* storage full or blocked */ }
}
const finite = (n) => typeof n === 'number' && Number.isFinite(n)

export const SaveSystem = {
  loadGame() {
    const d = read(KEY_GAME)
    if (!d) return null
    const p = d.player
    const player = p && finite(p.x) && finite(p.y) && finite(p.z) && finite(p.yaw) ? p : null
    return {
      player,
      discovered: Array.isArray(d.discovered) ? d.discovered.filter((s) => typeof s === 'string') : [],
      time: finite(d.time) ? d.time : null,
      worldState: d.worldState && typeof d.worldState === 'object' ? d.worldState : {},
    }
  },
  saveGame({ player, discovered, time, worldState }) { write(KEY_GAME, { player, discovered, time, worldState }) },
  loadSettings() {
    const d = read(KEY_SETTINGS)
    if (!d) return {}
    return { quality: ['low', 'medium', 'high'].includes(d.quality) ? d.quality : undefined, settings: d.settings && typeof d.settings === 'object' ? d.settings : {} }
  },
  saveSettings(s) { write(KEY_SETTINGS, s) },
  clear() { try { localStorage.removeItem(KEY_GAME) } catch (e) { /* ignore */ } },
}
