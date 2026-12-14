// Imperative collider management. Colliders for streamed chunks and landmarks are
// created directly in the Rapier world (no React component per collider).
import * as THREE from 'three'
import { CONFIG } from '../core/GameConfig.js'

const CS = CONFIG.world.chunkSize

export function createStaticColliders(world, rapier, list) {
  const body = world.createRigidBody(rapier.RigidBodyDesc.fixed())
  for (const c of list) {
    let desc
    if (c.type === 'cylinder') desc = rapier.ColliderDesc.cylinder(c.halfHeight, c.radius).setTranslation(c.x, c.y + c.halfHeight, c.z)
    else if (c.type === 'ball') desc = rapier.ColliderDesc.ball(c.radius).setTranslation(c.x, c.y, c.z)
    else if (c.type === 'box') {
      desc = rapier.ColliderDesc.cuboid(c.hx, c.hy, c.hz).setTranslation(c.x, c.y, c.z)
      const rx = c.rx || 0, ry = c.ry || 0, rz = c.rz || 0
      if (rx || ry || rz) desc.setRotation(eulerToQuat(rx, ry, rz))
    }
    if (desc) world.createCollider(desc.setFriction(0.6), body)
  }
  return body
}

export function createChunkHeightfield(world, rapier, chunk) {
  const { heights, n, minX, minZ } = chunk.terrain
  const body = world.createRigidBody(rapier.RigidBodyDesc.fixed().setTranslation(minX + CS / 2, 0, minZ + CS / 2))
  world.createCollider(rapier.ColliderDesc.heightfield(n, n, heights, { x: CS, y: 1, z: CS }).setFriction(0.8), body)
  return body
}

export function removeBody(world, body) {
  if (body && world.getRigidBody(body.handle)) world.removeRigidBody(body)
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler()
function eulerToQuat(x, y, z) {
  // YXZ order, identical to geometryUtils.place()
  _q.setFromEuler(_e.set(x, y, z, 'YXZ'))
  return { x: _q.x, y: _q.y, z: _q.z, w: _q.w }
}
