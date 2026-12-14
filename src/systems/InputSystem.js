// Keyboard / mouse input -> runtime.input (mutable, no React state).
// Mouse look uses pointer lock while playing; dragging works as a fallback.
import { runtime } from '../core/runtime.js'

const KEYMAP = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run',
}

export function attachInput(getCanvas, { onPause, isPlaying, onToggleStats }) {
  const inp = runtime.input
  let dragging = false
  const down = (e) => {
    if (e.code === 'Space') { if (!inp.jump) inp.jumpPressedAt = performance.now(); inp.jump = true; if (isPlaying()) e.preventDefault() }
    const k = KEYMAP[e.code]; if (k) inp[k] = true
    if (e.code === 'KeyE' && !e.repeat) inp.interactPressedAt = performance.now()
    if (e.code === 'KeyF' && !e.repeat) inp.throwPressedAt = performance.now()
    if (e.code === 'Escape' && isPlaying()) onPause()
    if (e.code === 'F3') { e.preventDefault(); onToggleStats() }
  }
  const up = (e) => {
    if (e.code === 'Space') inp.jump = false
    const k = KEYMAP[e.code]; if (k) inp[k] = false
  }
  const blur = () => { for (const k of Object.values(KEYMAP)) inp[k] = false; inp.jump = false }
  const move = (e) => {
    if (!isPlaying()) return
    const canvas = getCanvas()
    if ((canvas && document.pointerLockElement === canvas) || dragging) { inp.lookDX += e.movementX; inp.lookDY += e.movementY }
  }
  const mdown = (e) => {
    const canvas = getCanvas()
    if (!isPlaying() || !canvas || e.target !== canvas) return
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      try { const r = canvas.requestPointerLock(); if (r?.catch) r.catch(() => { dragging = true }) } catch { dragging = true }
    }
    if (e.button === 0) dragging = document.pointerLockElement !== canvas
  }
  const mup = () => { dragging = false }
  const wheel = (e) => { if (isPlaying() && e.target === getCanvas()) inp.zoom += Math.sign(e.deltaY) }
  let wasLocked = false
  const lockChange = () => {
    const locked = !!getCanvas() && document.pointerLockElement === getCanvas()
    // Browsers release pointer lock on Escape without delivering the key event.
    if (wasLocked && !locked && isPlaying()) onPause()
    wasLocked = locked
  }
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', blur)
  window.addEventListener('mousemove', move)
  window.addEventListener('mousedown', mdown)
  window.addEventListener('mouseup', mup)
  window.addEventListener('wheel', wheel, { passive: true })
  document.addEventListener('pointerlockchange', lockChange)
  return () => {
    window.removeEventListener('keydown', down)
    window.removeEventListener('keyup', up)
    window.removeEventListener('blur', blur)
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mousedown', mdown)
    window.removeEventListener('mouseup', mup)
    window.removeEventListener('wheel', wheel)
    document.removeEventListener('pointerlockchange', lockChange)
  }
}
