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
    mode: 'walk', // walk | sit
    frozen: false, // true during screen transitions
    seat: null, // { x, y, z, facing } while sitting
    surface: 'grass', // what the feet are on: grass | path | wood | stone | water | earth | snow
  },
  // Building the player is inside (null outdoors). See world/Interiors.
  interior: null,
  // One-shot teleport consumed by the Player: { x, y, z, facing, yaw }
  teleport: null,
  interact: { focus: null },
  // Current weather, written by the weather system: 0..1 intensities
  weather: { kind: 'clear', rain: 0, snow: 0, fog: 0, storm: 0, cloud: 0.2, wind: 0.3, wet: 0 },
  carry: { id: null },
  camera: {
    yaw: 0,
    pitch: 0.28,
    distance: 6.5,
    snap: false,
  },
  input: {
    forward: false, back: false, left: false, right: false,
    run: false, jump: false, jumpPressedAt: -1,
    lookDX: 0, lookDY: 0, zoom: 0,
    interactPressedAt: -1, throwPressedAt: -1,
  },
  stats: { chunkBuildMs: 0, chunksLoaded: 0, physicsChunks: 0 },
  elapsed: 0,
  clockTime: CONFIG.clock.startTime,
  paused: false,
}
