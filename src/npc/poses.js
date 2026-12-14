// Procedural animation clips and blending for villagers (the ozz-animation idea
// in miniature): every clip samples a local-space pose (euler rotations per bone
// plus a hip offset) at a time t; the animator cross-fades clip weights and
// blends the sampled poses joint by joint before writing them to the bones.
import { BONES } from './rig.js'

const S = Math.sin, C = Math.cos

const empty = () => { const p = { hipY: 0, hipZ: 0 }; for (const b of BONES) p[b] = [0, 0, 0]; return p }

function idle(p, t, r) {
  const br = S(t * 1.6 + r * 6) * 0.025
  p.chest[0] = br; p.spine[0] = br * 0.5
  p.hips[2] = S(t * 0.25 + r * 3) * 0.03
  p.head[1] = S(t * 0.31 + r * 9) * 0.35 * Math.max(0, S(t * 0.13 + r * 4))
  p.head[0] = S(t * 0.21 + r * 5) * 0.06
  p.armL[2] = 0.07; p.armR[2] = -0.07
  p.foreL[0] = -0.12; p.foreR[0] = -0.12
  p.thighL[2] = 0.02; p.thighR[2] = -0.02
}

function walk(p, t, r, phase, speed) {
  const k = Math.min(1.4, speed / 1.4)
  const s = S(phase), c = C(phase)
  const run = Math.max(0, (speed - 2.5) / 2.5)
  p.thighL[0] = -s * 0.5 * k; p.thighR[0] = s * 0.5 * k
  p.shinL[0] = Math.max(0, C(phase - 1.2)) * (0.75 + run * 0.6) * k; p.shinR[0] = Math.max(0, C(phase + Math.PI - 1.2)) * (0.75 + run * 0.6) * k
  p.footL[0] = s * 0.2 * k; p.footR[0] = -s * 0.2 * k
  p.armL[0] = s * 0.42 * k; p.armR[0] = -s * 0.42 * k
  p.armL[2] = 0.08; p.armR[2] = -0.08
  p.foreL[0] = -0.25 - run * 0.9 - Math.max(0, s) * 0.2; p.foreR[0] = -0.25 - run * 0.9 - Math.max(0, -s) * 0.2
  p.hips[1] = s * 0.08 * k; p.chest[1] = -s * 0.12 * k
  p.spine[0] = 0.04 + run * 0.15
  p.hipY = (Math.abs(c) - 0.6) * 0.035 * k
  p.head[0] = -0.03; p.head[1] = S(t * 0.4 + r * 7) * 0.15
}

function sit(p, t, r) {
  idle(p, t, r)
  p.thighL[0] = -1.5; p.thighR[0] = -1.5
  p.shinL[0] = 1.5; p.shinR[0] = 1.5
  p.thighL[2] = 0.08; p.thighR[2] = -0.08
  p.armL[0] = -0.35; p.armR[0] = -0.35; p.foreL[0] = -0.9; p.foreR[0] = -0.9
  p.hipY = -0.44
}

function talk(p, t, r) {
  idle(p, t, r)
  const g = Math.max(0, S(t * 0.9 + r * 4))
  p.armR[0] = -0.3 - g * 0.5 + S(t * 3.1) * 0.12 * g
  p.foreR[0] = -0.9 - g * 0.4
  p.armR[2] = -0.2
  p.armL[0] = -0.15 - Math.max(0, S(t * 0.7 + 2)) * 0.4
  p.foreL[0] = -0.6
  p.head[0] = S(t * 2.3) * 0.06
  p.head[1] *= 0.3
}

function wave(p, t, r) {
  idle(p, t, r)
  p.armR[2] = -2.5; p.armR[0] = -0.2
  p.foreR[2] = S(t * 9) * 0.45; p.foreR[0] = -0.3
  p.head[1] = 0
}

function hammer(p, t) {
  const c = (t * 1.3) % 1
  const up = c < 0.65 ? c / 0.65 : 1 - (c - 0.65) / 0.35
  p.spine[0] = 0.18; p.chest[0] = 0.1
  p.armR[0] = -0.6 - up * 1.9; p.foreR[0] = -0.5 - up * 0.6
  p.armL[0] = -0.7; p.foreL[0] = -0.7; p.armL[2] = 0.15
  p.head[0] = 0.3
  p.thighL[0] = -0.15; p.thighR[0] = 0.15
}

function knead(p, t) {
  const s = S(t * 3.2)
  p.spine[0] = 0.25; p.chest[0] = 0.12
  p.armL[0] = -0.9 + s * 0.15; p.armR[0] = -0.9 - s * 0.15
  p.foreL[0] = -0.4; p.foreR[0] = -0.4
  p.armL[2] = -0.1; p.armR[2] = 0.1
  p.head[0] = 0.35
}

function stir(p, t) {
  p.spine[0] = 0.1
  p.armR[0] = -0.9 + S(t * 2.4) * 0.25; p.armR[2] = -0.2 + C(t * 2.4) * 0.25; p.foreR[0] = -0.6
  p.armL[0] = -0.3; p.foreL[0] = -0.4
  p.head[0] = 0.3
}

function farm(p, t) {
  const c = (t * 0.8) % 1
  const s = S(c * Math.PI * 2)
  p.spine[0] = 0.35 + s * 0.12; p.chest[0] = 0.2
  p.armL[0] = -1.1 - s * 0.4; p.armR[0] = -1.0 - s * 0.4
  p.foreL[0] = -0.3; p.foreR[0] = -0.3
  p.thighL[0] = -0.35; p.thighR[0] = 0.2; p.shinL[0] = 0.4
  p.hipY = -0.06
  p.head[0] = 0.3
}

function read(p, t, r) {
  idle(p, t, r)
  p.armL[0] = -0.6; p.armR[0] = -0.6; p.foreL[0] = -1.2; p.foreR[0] = -1.2
  p.armL[2] = -0.2; p.armR[2] = 0.2
  p.head[0] = 0.45; p.head[1] = 0
}

function sleepPose(p, t) {
  p.chest[0] = S(t * 0.9) * 0.02
  p.armL[2] = 0.15; p.armR[2] = -0.15
  p.head[1] = 0.4
}

function sweep(p, t) {
  const s = S(t * 2.2)
  p.spine[0] = 0.2; p.chest[1] = s * 0.3
  p.armL[0] = -0.7; p.armR[0] = -0.5; p.foreL[0] = -0.5; p.foreR[0] = -0.8
  p.armL[2] = -0.2 + s * 0.2; p.armR[2] = 0.2 + s * 0.2
  p.head[0] = 0.2
}

export const CLIPS = { idle, walk, sit, talk, wave, hammer, knead, stir, farm, read, sleep: sleepPose, sweep }

/**
 * Animator state per villager: clip weights fade toward the requested clip over
 * `fade` seconds; poses are sampled and blended every frame.
 */
export function createAnimator(seed) {
  return { weights: { idle: 1 }, target: 'idle', fade: 0.35, t: seed * 10, phase: 0, r: seed, pose: empty(), tmp: empty() }
}

export function setClip(an, clip, fade = 0.35) { if (an.target !== clip) { an.target = clip; an.fade = fade } }

export function stepAnimator(an, dt, speed) {
  an.t += dt
  an.phase += dt * (speed > 0.05 ? 2.4 + speed * 2.0 : 0)
  // fade weights
  const w = an.weights
  const k = Math.min(1, dt / Math.max(0.01, an.fade))
  if (w[an.target] === undefined) w[an.target] = 0
  let sum = 0
  for (const c in w) { w[c] += ((c === an.target ? 1 : 0) - w[c]) * Math.min(1, k * 2.2); if (w[c] < 0.002 && c !== an.target) delete w[c]; else sum += w[c] }
  // sample and blend
  const out = an.pose
  for (const b of BONES) { out[b][0] = 0; out[b][1] = 0; out[b][2] = 0 }
  out.hipY = 0
  for (const c in w) {
    const p = an.tmp
    for (const b of BONES) { p[b][0] = 0; p[b][1] = 0; p[b][2] = 0 }
    p.hipY = 0
    if (c === 'walk') walk(p, an.t, an.r, an.phase, Math.max(speed, 0.6))
    else CLIPS[c](p, an.t, an.r)
    const f = w[c] / sum
    for (const b of BONES) { out[b][0] += p[b][0] * f; out[b][1] += p[b][1] * f; out[b][2] += p[b][2] * f }
    out.hipY += p.hipY * f
  }
  return out
}

/** Write a blended pose onto a rig's bones. */
export function applyPose(rig, pose, look = null) {
  const B = rig.bones
  for (const name in B) { const e = pose[name]; B[name].rotation.set(e[0], e[1], e[2]) }
  B.hips.position.y = rig.rest.hips[1] + pose.hipY
  if (look) { B.head.rotation.y += look.yaw * 0.7; B.neck.rotation.y += look.yaw * 0.3; B.head.rotation.x += look.pitch }
}
