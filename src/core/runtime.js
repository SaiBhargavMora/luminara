// Mutable per-frame state shared between systems. Deliberately NOT in Zustand:
// these values change every frame and must never trigger React renders.
import * as THREE from 'three'
import { CONFIG } from './GameConfig.js'

export const runtime = {
  player: {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    facing: 0,
    grounded: false,
    speed: 0,
    ready: false,
    // read by the audio system
    gait: 0, // stride phase from the character animation
    jumpCount: 0,
    landCount: 0,
    landImpact: 0,
  },
  camera: {
    yaw: 0,
    pitch: 0.28,
    distance: 6.5,
  },
  input: {
    forward: false, back: false, left: false, right: false,
    run: false, jump: false, jumpPressedAt: -1,
    lookDX: 0, lookDY: 0, zoom: 0,
  },
  stats: { chunkBuildMs: 0, chunksLoaded: 0, physicsChunks: 0 },
  elapsed: 0,
  clockTime: CONFIG.clock.startTime,
  paused: false,
}
