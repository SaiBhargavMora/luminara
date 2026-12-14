// Central configuration. Every tunable lives here so systems stay data-driven.
export const CONFIG = {
  world: {
    seed: 20261214,
    size: 400, // playable area, centred on the origin
    half: 200,
    chunkSize: 40,
    farExtent: 320, // distant terrain ring (mountains) rendered beyond the playable area
    waterLevel: 0,
    playableMargin: 6, // invisible boundary sits this far inside the edge
  },
  streaming: {
    detailRadius: 2, // chunks (Chebyshev) rendered with full terrain + vegetation
    physicsRadius: 1, // chunks with colliders (3x3)
    preloadAhead: 1, // extra chunks in the direction of travel
    cacheSize: 48, // built chunk meshes kept in memory
    buildsPerFrame: 1,
  },
  terrain: {
    nearSpacing: 1, // world units between vertices for detailed chunks
    farSpacing: 4, // distant terrain resolution (divides chunkSize)
    skirtDepth: 3,
  },
  clock: {
    dayLengthSeconds: 600, // one full celestial cycle
    startTime: 0.3, // 0 = golden twilight, 0.36 starfall evening, 0.55 celestial night
  },
  player: {
    walkSpeed: 4.2,
    runSpeed: 8.6,
    acceleration: 28,
    deceleration: 24,
    airControl: 0.35,
    jumpVelocity: 7.4,
    gravity: -22,
    maxFallSpeed: -40,
    radius: 0.32,
    halfHeight: 0.38, // capsule half-height (cylinder part)
    turnSpeed: 12,
    maxSlopeDeg: 50,
    coyoteTime: 0.12,
    jumpBuffer: 0.14,
    spawn: { x: -3, z: 57.2, yaw: 1.45 },
  },
  camera: {
    distance: 6.5,
    minDistance: 2.2,
    maxDistance: 16,
    minPitch: -0.45,
    maxPitch: 1.25,
    sensitivity: 0.0024,
    targetHeight: 1.25,
    followSharpness: 12,
    collisionPadding: 0.3,
    fov: 55,
  },
  quality: {
    low: { label: 'Low', dpr: 0.85, shadows: false, shadowMapSize: 512, bloom: false, starCount: 3500, detailRadius: 1, vegetationDensity: 0.55, antialias: false },
    medium: { label: 'Medium', dpr: 1, shadows: true, shadowMapSize: 1024, bloom: true, starCount: 6000, detailRadius: 2, vegetationDensity: 0.8, antialias: true },
    high: { label: 'High', dpr: 1.5, shadows: true, shadowMapSize: 2048, bloom: true, starCount: 9000, detailRadius: 2, vegetationDensity: 1, antialias: true },
  },
}

export const PALETTE = {
  midnightBlue: '#263B50',
  auroraTeal: '#668F91',
  dreamViolet: '#9B85BB',
  mossGreen: '#A7BD8A',
  starlightGold: '#E5C991',
  cloudPink: '#D5B6C8',
}
