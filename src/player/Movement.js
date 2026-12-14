// Pure movement model: camera-relative input -> velocity, with smooth acceleration,
// deceleration, air control, coyote time, jump buffering and gravity.
// No rendering and no physics engine calls here.
import { CONFIG } from '../core/GameConfig.js'

const P = CONFIG.player

export function createMoverState() {
  return { vx: 0, vy: 0, vz: 0, grounded: false, sinceGrounded: 0, lastJumpAt: -1, facing: 0, landedImpact: 0, jumping: false }
}

const approach = (cur, target, maxDelta) => (cur < target ? Math.min(cur + maxDelta, target) : Math.max(cur - maxDelta, target))

/** Returns the desired displacement {x,y,z} for this step and updates state. */
export function stepMovement(s, input, camYaw, dt, now) {
  let ix = (input.right ? 1 : 0) - (input.left ? 1 : 0)
  let iz = (input.forward ? 1 : 0) - (input.back ? 1 : 0)
  const il = Math.hypot(ix, iz)
  if (il > 1) { ix /= il; iz /= il }
  // camera basis on the ground plane
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw)
  const rx = Math.cos(camYaw), rz = -Math.sin(camYaw)
  const speed = input.run ? P.runSpeed : P.walkSpeed
  const tx = (fx * iz + rx * ix) * speed
  const tz = (fz * iz + rz * ix) * speed
  const control = s.grounded ? 1 : P.airControl
  const hasInput = il > 0.01
  // accelerate along the target, decelerate the rest
  const rate = (hasInput ? P.acceleration : P.deceleration) * control * dt
  const dx = tx - s.vx, dz = tz - s.vz
  const dl = Math.hypot(dx, dz)
  if (dl > 0) { const k = Math.min(1, rate / dl); s.vx += dx * k; s.vz += dz * k }

  // jumping: buffered press + coyote time
  if (input.jumpPressedAt > s.lastJumpAt && now - input.jumpPressedAt < P.jumpBuffer * 1000 && (s.grounded || s.sinceGrounded < P.coyoteTime)) {
    s.vy = P.jumpVelocity
    s.lastJumpAt = input.jumpPressedAt
    s.grounded = false
    s.sinceGrounded = P.coyoteTime
    s.jumping = true
  }
  if (s.grounded && s.vy <= 0) s.vy = -1.5 // keep contact on slopes
  else {
    // shorter hop if the key is released early
    const g = P.gravity * (s.vy > 0 && !input.jump ? 1.8 : 1)
    s.vy = Math.max(P.maxFallSpeed, s.vy + g * dt)
  }

  // facing follows horizontal velocity
  const hs = Math.hypot(s.vx, s.vz)
  if (hs > 0.3 && hasInput) {
    const target = Math.atan2(s.vx, s.vz)
    let d = target - s.facing
    d = Math.atan2(Math.sin(d), Math.cos(d))
    s.facing += d * Math.min(1, P.turnSpeed * dt)
  }
  return { x: s.vx * dt, y: s.vy * dt, z: s.vz * dt }
}

export function afterCollision(s, desired, corrected, grounded, dt) {
  const wasGrounded = s.grounded
  if (grounded && !wasGrounded) { s.landedImpact = Math.min(1, Math.max(0, -s.vy / 14)); s.jumping = false }
  s.grounded = grounded
  s.sinceGrounded = grounded ? 0 : s.sinceGrounded + dt
  if (grounded && s.vy < 0) s.vy = -1.5
  if (s.vy > 0 && corrected.y < desired.y * 0.5) s.vy = 0 // bumped head
  // lose horizontal speed into walls (no sliding along at full speed into obstacles)
  if (dt > 0) {
    const ax = corrected.x / dt, az = corrected.z / dt
    if (Math.abs(ax) < Math.abs(s.vx)) s.vx = approach(s.vx, ax, 40 * dt)
    if (Math.abs(az) < Math.abs(s.vz)) s.vz = approach(s.vz, az, 40 * dt)
  }
}
