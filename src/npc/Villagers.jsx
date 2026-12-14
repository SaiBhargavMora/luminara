// Draws the villagers where the player can see them: on the streets when the
// player is outdoors, or at their spots (behind the counter, by the hearth, at a
// table, in bed) inside the building the player is in. Each villager has a
// kinematic capsule so the player bumps into people rather than through them,
// and a "Talk to" interaction.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RigidBody, CapsuleCollider } from '@react-three/rapier'
import { createVillagerMesh } from './rig.js'
import { createAnimator, setClip, stepAnimator, applyPose } from './poses.js'
import { villagers, updateVillagers, villagerClip, talkTo } from './VillagerSystem.js'
import { interiorById, interiorLayout } from '../world/Interiors/registry.js'
import { addInteractable } from '../systems/Interaction.js'
import { runtime } from '../core/runtime.js'
import { useWorldStore } from '../store/worldStore.js'

/** Where each villager inside `id` stands, sits or sleeps (world space). */
function placeInside(id) {
  const r = interiorById[id]
  const ctx = interiorLayout(id)
  const o = r.origin
  const used = { seat: 0, bed: 0 }
  const spotUse = {}
  const out = new Map()
  for (const v of villagers) {
    if (v.mode !== 'inside' || v.building !== id) continue
    let p = null, lying = false, clip = v.clip
    if (v.spot === 'bed' && ctx.beds.length) {
      const b = ctx.beds[used.bed % ctx.beds.length], k = Math.floor(used.bed / ctx.beds.length)
      used.bed++
      const side = k ? 0.32 : (ctx.beds.length === 1 && villagers.filter((u) => u.mode === 'inside' && u.building === id && u.spot === 'bed').length > 1 ? -0.32 : 0)
      const fx = Math.sin(b.facing), fz = Math.cos(b.facing), rx = Math.cos(b.facing), rz = -Math.sin(b.facing)
      p = { x: b.x + fx * 0.85 + rx * side, y: b.y - 0.12, z: b.z + fz * 0.85 + rz * side, yaw: b.facing }
      lying = true; clip = 'sleep'
    } else if (v.spot === 'seat' && ctx.seats.length) {
      const s = ctx.seats[(used.seat * 3 + v.i) % ctx.seats.length]
      used.seat++
      p = { x: s.x, y: s.y - 0.48, z: s.z, yaw: s.facing }
      clip = 'sit'
    } else {
      let s = ctx.spots.find((q) => q.name === v.spot) ?? ctx.spots.find((q) => q.name === 'living') ?? ctx.spots[0]
      const n = (spotUse[v.spot] = (spotUse[v.spot] ?? 0) + 1) - 1
      if (s) {
        const rx = Math.cos(s.facing), rz = -Math.sin(s.facing)
        const off = n ? (n % 2 ? 0.75 : -0.75) * Math.ceil(n / 2) : 0
        p = { x: s.x + rx * off, y: 0, z: s.z + rz * off, yaw: s.facing }
      } else p = { x: 0, y: 0, z: 0, yaw: 0 }
      if (clip === 'sleep' || clip === 'sit') clip = 'idle'
    }
    out.set(v, { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z, yaw: p.yaw, lying, clip })
  }
  return out
}

function Villager({ v }) {
  const rig = useMemo(() => createVillagerMesh(v.def.look), [v])
  const an = useMemo(() => createAnimator(v.i * 0.37 + 0.1), [v])
  const group = useRef(), inner = useRef(), body = useRef()
  useEffect(() => addInteractable({
    id: `npc:${v.def.id}`,
    get space() { return v.mode === 'out' ? 'world' : v.building },
    get x() { return v.renderX ?? v.x }, get y() { return (v.renderY ?? v.y) + 1.2 }, get z() { return v.renderZ ?? v.z },
    radius: 3.0, priority: -1.6,
    prompt: () => (v.visible && villagerClip(v) !== 'sleep' ? { verb: 'Talk to', label: v.def.name } : null),
    use: () => {
      const text = talkTo(v)
      const st = useWorldStore.getState()
      st.setDialogue({ name: v.def.name, role: v.def.role, text })
      clearTimeout(v.dlgTimer)
      v.dlgTimer = setTimeout(() => { if (useWorldStore.getState().dialogue?.name === v.def.name) useWorldStore.getState().setDialogue(null) }, 4000 + text.length * 70)
    },
  }), [v])
  useEffect(() => () => rig.geometry?.dispose?.(), [rig])
  useFrame((_, dt) => {
    const g = group.current
    if (!g) return
    const vis = v.visible
    g.visible = vis
    const b = body.current
    if (!vis) { b?.setNextKinematicTranslation({ x: v.i * 3, y: -1000, z: 0 }); return }
    g.position.set(v.renderX, v.renderY, v.renderZ)
    g.rotation.y = v.renderYaw
    inner.current.rotation.x = v.lying ? -Math.PI / 2 : 0
    setClip(an, v.lying ? 'sleep' : v.renderClip)
    const pose = stepAnimator(an, Math.min(dt, 0.1), v.mode === 'out' && v.path ? v.speed : 0)
    applyPose(rig, pose, v.lying ? null : v.look)
    b?.setNextKinematicTranslation({ x: v.renderX, y: v.renderY + (v.lying ? -5 : 0.85 * rig.height), z: v.renderZ })
  })
  return (
    <>
      <group ref={group}>
        <group ref={inner}><primitive object={rig.mesh} /></group>
      </group>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[v.i * 3, -1000, 0]}>
        <CapsuleCollider args={[0.45 * rig.height, 0.26]} />
      </RigidBody>
    </>
  )
}

export default function Villagers() {
  useFrame((_, dt) => {
    updateVillagers(Math.min(dt, 0.1))
    const inside = runtime.interior?.id
    const placed = inside ? placeInside(inside) : null
    for (const v of villagers) {
      if (inside) {
        const p = placed.get(v)
        v.visible = !!p
        if (p) { v.renderX = p.x; v.renderY = p.y; v.renderZ = p.z; v.renderYaw = p.yaw; v.lying = p.lying; v.renderClip = v.talkUntil > runtime.elapsed && !p.lying ? (p.clip === 'sit' ? 'sit' : 'talk') : p.clip }
      } else {
        v.visible = v.mode === 'out'
        v.renderX = v.x; v.renderY = v.y; v.renderZ = v.z; v.renderYaw = v.yaw; v.lying = false
        v.renderClip = villagerClip(v)
      }
    }
  }, -4)
  return villagers.map((v) => <Villager key={v.def.id} v={v} />)
}
