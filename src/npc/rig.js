// Villager rig: a 17-bone skeleton and a single skinned, vertex-coloured mesh
// built procedurally from an appearance description. Each body part is rigidly
// bound to one bone (weight 1), which suits the stylised, faceted look and keeps
// skinning cheap. One villager = one draw call.
//
// Bone frame: character faces +z, its left is +x, rest pose stands on y = 0.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
const PARENT = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armL: 'chest', foreL: 'armL', armR: 'chest', foreR: 'armR', thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR' }

/** Rest offsets of each bone relative to its parent, scaled by build. */
function restOffsets(b) {
  const h = b.height, w = b.width
  return {
    hips: [0, 0.95 * h, 0], spine: [0, 0.12 * h, 0], chest: [0, 0.2 * h, 0], neck: [0, 0.2 * h, 0], head: [0, 0.07 * h, 0],
    armL: [0.19 * w, 0.17 * h, 0], foreL: [0, -0.28 * h, 0], armR: [-0.19 * w, 0.17 * h, 0], foreR: [0, -0.28 * h, 0],
    thighL: [0.095 * w, -0.04 * h, 0], shinL: [0, -0.44 * h, 0], footL: [0, -0.43 * h, 0],
    thighR: [-0.095 * w, -0.04 * h, 0], shinR: [0, -0.44 * h, 0], footR: [0, -0.43 * h, 0],
  }
}

const _c = new THREE.Color()
/** Colour a part, bind it to a bone and place it at the bone's rest world position. */
function part(geo, color, bone, worldPos, t = {}, shade = 0.12) {
  let g = geo.index ? geo.toNonIndexed() : geo
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(worldPos[0] + (t.x ?? 0), worldPos[1] + (t.y ?? 0), worldPos[2] + (t.z ?? 0)),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0)),
    new THREE.Vector3(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1),
  )
  g.applyMatrix4(m)
  if (g.attributes.uv) g.deleteAttribute('uv')
  g.computeVertexNormals()
  const n = g.attributes.position.count
  const col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4)
  g.computeBoundingBox()
  const { min, max } = g.boundingBox
  const bi = BONES.indexOf(bone)
  _c.set(color)
  for (let i = 0; i < n; i++) {
    const y = g.attributes.position.getY(i)
    const k = 1 - shade + shade * (max.y > min.y ? (y - min.y) / (max.y - min.y) : 1)
    col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k
    si[i * 4] = bi; sw[i * 4] = 1
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
  return g
}

const cyl = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s)
const sph = (r, ws = 10, hs = 8, ...a) => new THREE.SphereGeometry(r, ws, hs, ...a)
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)

/**
 * appearance: { height, width, skin, hair, hairStyle, shirt, trousers, shoes, apron,
 *   skirt, hat, hatColor, beard, sleeves ('long'|'short'), belt }
 */
export function buildVillager(a) {
  const b = { height: a.height ?? 1, width: a.width ?? 1 }
  const off = restOffsets(b)
  // world rest positions of each bone
  const pos = {}
  for (const name of BONES) {
    const p = off[name], parent = PARENT[name]
    pos[name] = parent ? [pos[parent][0] + p[0], pos[parent][1] + p[1], pos[parent][2] + p[2]] : [...p]
  }
  const h = b.height, w = b.width
  const parts = []
  const P = (...args) => parts.push(part(...args))
  const skin = a.skin, shirt = a.shirt, trousers = a.trousers ?? '#4a3a2e', shoes = a.shoes ?? '#3a2a20'

  // head and face
  P(sph(0.115 * h, 14, 12), skin, 'head', pos.head, { y: 0.1 * h, sy: 1.08 })
  P(sph(0.03 * h, 6, 5), skin, 'head', pos.head, { y: 0.085 * h, z: 0.11 * h, sz: 0.8 })
  for (const s of [-1, 1]) {
    P(sph(0.018 * h, 6, 5), '#2a2220', 'head', pos.head, { x: s * 0.042 * h, y: 0.12 * h, z: 0.098 * h, sz: 0.5 })
    P(sph(0.022 * h, 6, 5), skin, 'head', pos.head, { x: s * 0.112 * h, y: 0.1 * h, sx: 0.5 })
  }
  // hair
  const hair = a.hair ?? '#3a2a20'
  if (a.hairStyle !== 'bald') P(sph(0.122 * h, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, 'head', pos.head, { y: 0.11 * h, sy: 1.0 })
  if (a.hairStyle === 'long') P(box(0.21 * h, 0.24 * h, 0.08 * h), hair, 'head', pos.head, { y: 0.02 * h, z: -0.08 * h })
  if (a.hairStyle === 'bun') P(sph(0.06 * h, 8, 6), hair, 'head', pos.head, { y: 0.2 * h, z: -0.08 * h })
  if (a.hairStyle === 'short' || a.hairStyle === 'long' || a.hairStyle === 'bun') P(sph(0.123 * h, 12, 8, Math.PI * 1.15, Math.PI * 0.7, 0, Math.PI * 0.7), hair, 'head', pos.head, { y: 0.1 * h })
  if (a.beard) P(sph(0.075 * h, 8, 6, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), a.beard, 'head', pos.head, { y: 0.07 * h, z: 0.045 * h, sz: 0.9 })
  if (a.hat === 'brim') { P(cyl(0.17 * h, 0.17 * h, 0.015 * h, 14), a.hatColor, 'head', pos.head, { y: 0.19 * h }); P(cyl(0.1 * h, 0.115 * h, 0.1 * h, 12), a.hatColor, 'head', pos.head, { y: 0.24 * h }) }
  if (a.hat === 'cap') P(sph(0.128 * h, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), a.hatColor, 'head', pos.head, { y: 0.13 * h })
  if (a.hat === 'kerchief') P(sph(0.127 * h, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), a.hatColor, 'head', pos.head, { y: 0.115 * h })
  if (a.hat === 'chef') P(cyl(0.12 * h, 0.1 * h, 0.18 * h, 12), '#f4f0e6', 'head', pos.head, { y: 0.27 * h })
  // neck and torso
  P(cyl(0.045 * h, 0.05 * h, 0.1 * h), skin, 'neck', pos.neck, { y: 0.02 * h })
  P(cyl(0.16 * w * h, 0.14 * w * h, 0.26 * h, 12), shirt, 'chest', pos.chest, { y: 0.06 * h, sz: 0.72 })
  P(sph(0.16 * w * h, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), shirt, 'chest', pos.chest, { y: 0.18 * h, sy: 0.35, sz: 0.72 })
  P(cyl(0.14 * w * h, 0.15 * w * h, 0.2 * h, 12), shirt, 'spine', pos.spine, { y: 0.06 * h, sz: 0.74 })
  if (a.belt) P(cyl(0.152 * w * h, 0.152 * w * h, 0.035 * h, 12), a.belt, 'spine', pos.spine, { y: -0.03 * h, sz: 0.76 })
  P(cyl(0.15 * w * h, 0.14 * w * h, 0.14 * h, 12), a.skirt ?? trousers, 'hips', pos.hips, { y: 0.0, sz: 0.76 })
  if (a.skirt) P(cyl(0.16 * w * h, 0.27 * w * h, 0.46 * h, 14, 1, true), a.skirt, 'hips', pos.hips, { y: -0.27 * h, sz: 0.85 })
  if (a.apron) { P(box(0.24 * w * h, 0.42 * h, 0.012), a.apron, 'hips', pos.hips, { y: -0.12 * h, z: 0.13 * w * h }); P(box(0.2 * w * h, 0.2 * h, 0.012), a.apron, 'chest', pos.chest, { y: 0.04 * h, z: 0.118 * w * h }) }
  if (a.vest) for (const s of [-1, 1]) P(box(0.1 * w * h, 0.3 * h, 0.02), a.vest, 'chest', pos.chest, { x: s * 0.075 * w * h, y: 0.05 * h, z: 0.105 * w * h })
  // arms
  const sleeve = a.sleeves === 'short' ? skin : shirt
  for (const [arm, fore, s] of [['armL', 'foreL', 1], ['armR', 'foreR', -1]]) {
    P(sph(0.055 * h, 8, 6), shirt, arm, pos[arm], { y: -0.01 * h })
    P(cyl(0.045 * h, 0.04 * h, 0.27 * h), a.sleeves === 'short' ? shirt : shirt, arm, pos[arm], { y: -0.135 * h, sy: 1 })
    P(cyl(0.038 * h, 0.032 * h, 0.24 * h), sleeve, fore, pos[fore], { y: -0.12 * h })
    P(sph(0.038 * h, 8, 6), skin, fore, pos[fore], { y: -0.27 * h, sy: 1.2, sz: 0.8 })
    void s
  }
  // legs
  for (const [th, sh, ft] of [['thighL', 'shinL', 'footL'], ['thighR', 'shinR', 'footR']]) {
    if (!a.skirt) P(cyl(0.065 * w * h, 0.052 * h, 0.44 * h), trousers, th, pos[th], { y: -0.22 * h })
    else P(cyl(0.05 * h, 0.045 * h, 0.4 * h), '#d8c8b0', th, pos[th], { y: -0.22 * h })
    P(cyl(0.05 * h, 0.042 * h, 0.42 * h), a.skirt ? '#d8c8b0' : trousers, sh, pos[sh], { y: -0.21 * h })
    P(cyl(0.047 * h, 0.044 * h, 0.14 * h), shoes, sh, pos[sh], { y: -0.36 * h })
    P(box(0.085 * h, 0.06 * h, 0.2 * h), shoes, ft, pos[ft], { y: -0.0, z: 0.045 * h })
  }

  const geometry = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  geometry.computeBoundingSphere()

  // skeleton
  const bones = {}
  for (const name of BONES) { const bone = new THREE.Bone(); bone.name = name; bone.position.fromArray(off[name]); bones[name] = bone }
  for (const name of BONES) if (PARENT[name]) bones[PARENT[name]].add(bones[name])
  return { geometry, bones, root: bones.hips, list: BONES.map((n) => bones[n]), rest: off, height: h }
}

let sharedMaterial = null
export function villagerMaterial() {
  if (!sharedMaterial) sharedMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 })
  return sharedMaterial
}

/** Create a ready-to-render SkinnedMesh for an appearance. */
export function createVillagerMesh(appearance) {
  const r = buildVillager(appearance)
  const mesh = new THREE.SkinnedMesh(r.geometry, villagerMaterial())
  mesh.add(r.root)
  mesh.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(r.list))
  mesh.castShadow = true
  mesh.frustumCulled = false
  return { mesh, bones: r.bones, rest: r.rest, height: r.height }
}
