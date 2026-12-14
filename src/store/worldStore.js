// Global UI/game state (Zustand). Only low-frequency state lives here.
// Per-frame values (positions, time of day) live in core/runtime.js.
import { create } from 'zustand'
import { CONFIG } from '../core/GameConfig.js'
import { SaveSystem } from '../systems/SaveSystem.js'
import { DEFAULT_VOLUMES } from '../audio/AudioEngine.js'

const saved = SaveSystem.loadSettings()

export const useWorldStore = create((set, get) => ({
  phase: 'loading', // loading | menu | playing | paused
  loadProgress: 0,
  loadLabel: 'Gathering starlight',
  quality: saved.quality ?? 'medium',
  settings: { sensitivity: 1, invertY: false, timeSpeed: 1, showStats: false, ...saved.settings, audio: { ...DEFAULT_VOLUMES, ...saved.settings?.audio } },
  overlay: null, // 'settings' | 'about' | null
  celestialPhase: 'Golden Twilight',
  currentRegion: null,
  discovered: SaveSystem.loadGame()?.discovered ?? [],
  toasts: [],
  hasSave: !!SaveSystem.loadGame()?.player,

  qualitySettings: () => CONFIG.quality[get().quality],
  setPhase: (phase) => set({ phase }),
  setLoad: (loadProgress, loadLabel) => set({ loadProgress, loadLabel }),
  setOverlay: (overlay) => set({ overlay }),
  setQuality: (quality) => { set({ quality }); SaveSystem.saveSettings({ quality, settings: get().settings }) },
  setSetting: (key, value) => {
    const settings = { ...get().settings, [key]: value }
    set({ settings })
    SaveSystem.saveSettings({ quality: get().quality, settings })
  },
  setCelestialPhase: (celestialPhase) => set({ celestialPhase }),
  setRegion: (currentRegion) => set({ currentRegion }),
  discover: (id) => {
    if (get().discovered.includes(id)) return false
    set({ discovered: [...get().discovered, id] })
    return true
  },
  pushToast: (toast) => {
    const id = Math.random().toString(36).slice(2)
    set({ toasts: [...get().toasts, { id, ...toast }] })
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), toast.duration ?? 5200)
  },
}))
