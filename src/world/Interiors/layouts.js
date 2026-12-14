// Interior layouts for every enterable building. Each layout is built in the
// interior's local frame: origin at floor centre, the street-side wall (with the
// way out) along +z, matching the building's own front, so walking out of the
// door puts you on the doorstep facing the street.
//
// Interiors are hand-planned room by room (living rooms, kitchens, bedrooms,
// bathrooms, shop floors, store rooms) and varied per house by seed, so no two
// cottages are furnished the same way.
import { MAT } from '../Structures/kit.js'
import { SURF } from '../../core/geometryUtils.js'
import { rngFor } from '../../core/random.js'
import * as K from './roomKit.js'

const PI = Math.PI

function ctxFor(size) {
  return { ...K.newItem(), doors: [], exit: null, size }
}

/**
 * Wall plus doors: openings of kind 'door' get a hinged, animated leaf.
 * opts.exit marks the opening as the way back outside.
 */
function wallWithDoors(ctx, ax, az, bx, bz, opts) {
  const { ry, dx, dz } = K.wall(ctx, ax, az, bx, bz, opts)
  for (const o of opts.openings ?? []) {
    if (o.kind !== 'door') continue
    const cx = ax + dx * o.at, cz = az + dz * o.at
    // the hinge sits on one edge of the opening; the leaf spans the opening along the wall
    const hinge = { x: cx - dx * o.w / 2, z: cz - dz * o.w / 2 }
    const door = { hinge, ry, w: o.w, h: o.h, center: { x: cx, z: cz }, normal: { x: -dz, z: dx }, exit: !!o.exit, color: o.color ?? MAT.door, swing: o.swing ?? 1 }
    if (o.exit) {
      // inside spawn: a step into the room, facing in (away from the front wall)
      const inward = -1 // the front wall is +z, so inside is -z
      ctx.exit = { ...door, spawn: { x: cx, z: cz + inward * 1.1 }, facing: PI }
    } else ctx.doors.push(door)
  }
}

const shell = (ctx, x0, z0, x1, z1, h, { floorKind = 'plank', ceil = {}, rng }) => {
  K.floor(ctx, x0, z0, x1, z1, floorKind, rng)
  K.ceiling(ctx, x0, z0, x1, z1, h, ceil)
}

// ---------------------------------------------------------------------------
// Cottages: open living room + kitchen, bedroom, bathroom
// ---------------------------------------------------------------------------
const COTTAGE_LOOKS = [
  { wall: MAT.plaster, wains: '#6b4a32', sofa: '#5f7a8a', blanket: '#7d6a96', rug: ['#8a4f4a', '#d8c39a', '#3f5f6a'] },
  { wall: MAT.plasterWarm, wains: '#7a5636', sofa: '#8a5a8f', blanket: '#668F91', rug: ['#3f5f6a', '#e6d6b0', '#9B85BB'] },
  { wall: '#e8e2d4', wains: '#5e4434', sofa: '#6f8a5a', blanket: '#a4583f', rug: ['#5e7f4a', '#d8c39a', '#a4583f'] },
  { wall: '#e2d3b8', wains: '#8a6448', sofa: '#9b5f4c', blanket: '#4d6472', rug: ['#7a3f33', '#e6d6b0', '#668F91'] },
]

export function cottage(b) {
  const rng = rngFor(Math.round(b.x * 7), Math.round(b.z * 7), 501)
  const look = COTTAGE_LOOKS[(b.style ?? 0) % COTTAGE_LOOKS.length]
  const m = (b.style ?? 0) % 2 ? -1 : 1 // mirror the plan for half the houses
  const X = (x) => x * m, R = (r) => (m > 0 ? r : -r)
  const W = 5.2, D = 4.2, H = 2.95, P = 1.2 // half-width, half-depth, height, partition x
  const ctx = ctxFor({ x0: -W, z0: -D, x1: W, z1: D, h: H })
  shell(ctx, -W, -D, W, D, H, { rng })
  const wopt = { h: H, color: look.wall, wainscot: look.wains, rng }
  // outer walls (front has the door and windows)
  wallWithDoors(ctx, X(-W), D, X(W), D, { ...wopt, openings: [
    { at: W - 1.4, w: 1.0, h: 2.05, kind: 'door', exit: true },
    { at: 1.4, w: 0.9, h: 1.0, kind: 'window' }, { at: W + P + 1.9, w: 0.8, h: 0.9, kind: 'window' } ] })
  K.wall(ctx, X(-W), -D, X(W), -D, { ...wopt, openings: [{ at: 2.0, w: 1.0, h: 1.0, kind: 'window' }, { at: W + P + 2.0, w: 0.8, h: 0.9, kind: 'window' }] })
  K.wall(ctx, X(-W), -D, X(-W), D, { ...wopt, openings: [{ at: D + 1.8, w: 0.9, h: 1.0, kind: 'window' }] })
  K.wall(ctx, X(W), -D, X(W), D, { ...wopt, openings: [{ at: 2.2, w: 0.8, h: 0.9, kind: 'window' }, { at: D + 2.6, w: 0.6, h: 0.6, sill: 1.3, kind: 'window' }] })
  // partitions: living | bedroom + bathroom
  wallWithDoors(ctx, X(P), -D, X(P), D, { ...wopt, t: 0.14, wainscot: null, openings: [{ at: 2.6, w: 0.9, h: 2.0, kind: 'door' }, { at: D + 2.7, w: 0.85, h: 2.0, kind: 'door' }] })
  K.wall(ctx, X(P), 1.0, X(W), 1.0, { ...wopt, t: 0.14, wainscot: null })

  // --- living room: hearth on the outer side wall, seating facing the fire
  K.place(ctx, K.fireplace(rng, { w: 1.7 }), X(-W + 0.32), -0.2, R(PI / 2))
  K.place(ctx, K.rug(rng, { w: 2.0, d: 2.2, colors: look.rug }), X(-3.5), -0.2, 0)
  K.place(ctx, K.sofa(rng, { color: look.sofa, w: 1.8 }), X(-2.2), -0.2, R(-PI / 2))
  K.place(ctx, K.table(rng, { w: 0.7, d: 0.5, h: 0.42 }), X(-3.4), -0.2, R(PI / 2))
  K.place(ctx, K.armchair(rng, { color: look.sofa }), X(-4.1), 1.25, R(-3 * PI / 4))
  ctx.books.push({ x: X(-3.4), y: 0.5, z: -0.2, book: ['diary', 'farm', 'planets', 'aurora'][(b.style ?? 0) % 4] })
  ctx.pickups.push({ kind: 'book', x: X(-3.3), y: 0.48, z: -0.05 })
  K.place(ctx, K.painting(rng, { scene: b.style ?? 0 }), X(P - 0.09), 0.5, R(-PI / 2), 1.6)
  K.place(ctx, K.pottedPlant(rng, { big: true }), X(-W + 0.45), D - 0.5, 0)
  K.lanternOn(ctx, X(-2.6), 2.2, 0.6, { hanging: true, ceil: H })
  // --- kitchen along the back wall
  K.place(ctx, K.stove(rng), X(-W + 0.75), -D + 0.4, 0)
  K.place(ctx, K.kitchenCounter(rng, { w: 2.2 }), X(-2.2), -D + 0.36, 0)
  K.place(ctx, K.hangingPots(rng, { w: 1.4 }), X(-2.2), -D + 0.3, 0)
  K.place(ctx, K.wallShelf(rng, { w: 1.1, goods: 'kitchen' }), X(-0.4), -D + 0.12, 0)
  K.place(ctx, K.barrelItem(rng, { s: 0.75 }), X(P - 0.45), -D + 0.45, 0)
  // dining table by the front window
  const tx = X(-3.4), tz = 2.95
  K.place(ctx, K.table(rng, { w: 1.2, d: 0.8 }), tx, tz, 0)
  K.place(ctx, K.chair(rng), tx - 0.33, tz - 0.62, 0)
  K.place(ctx, K.chair(rng), tx + 0.33, tz - 0.62, 0)
  K.place(ctx, K.chair(rng), tx + X(0.85), tz, R(-PI / 2))
  K.candleOn(ctx, tx, 0.78, tz, rng)
  ctx.pickups.push({ kind: 'apple', x: tx + 0.3, y: 0.86, z: tz + 0.1 }, { kind: 'mug', x: tx - 0.3, y: 0.86, z: tz })
  ctx.spots.push({ name: 'living', x: X(-1.4), y: 0, z: 1.2, facing: R(-PI / 2) })

  // --- bedroom (back corner)
  const bx0 = P, bx1 = W
  K.place(ctx, K.bed(rng, { w: 1.4, l: 2.0, blanket: look.blanket }), X((bx0 + bx1) / 2 + 0.3), -D + 1.12, 0)
  K.place(ctx, K.nightstand(rng), X(bx1 - 0.35), -D + 0.35, 0)
  K.place(ctx, K.wardrobe(rng, { w: 1.0 }), X(bx0 + 0.45), -D + 0.9, R(PI / 2))
  K.place(ctx, K.chest(rng), X((bx0 + bx1) / 2 + 0.3), -D + 2.5, PI)
  K.place(ctx, K.rug(rng, { w: 1.4, d: 1.0, colors: [look.blanket, '#e6d6b0', look.rug[0]] }), X((bx0 + bx1) / 2 + 0.3), -0.4, 0)
  // --- bathroom (front corner)
  K.place(ctx, K.bathtub(rng), X((P + W) / 2 + 0.25), D - 0.62, 0)
  K.place(ctx, K.washstand(rng), X(W - 0.3), 1.75, R(-PI / 2))
  K.place(ctx, K.pottedPlant(rng), X(P + 0.35), 1.4, 0)
  K.candleOn(ctx, X(W - 0.3), 0.8, 1.5, rng)
  return ctx
}

// ---------------------------------------------------------------------------
// The Sleeping Comet Inn: common room with bar and hearth, kitchen, guest room
// ---------------------------------------------------------------------------
export function inn(b) {
  const rng = rngFor(11, 22, 33)
  const W = 8, D = 5.6, H = 3.3, P = 3.6
  const ctx = ctxFor({ x0: -W, z0: -D, x1: W, z1: D, h: H })
  shell(ctx, -W, -D, W, D, H, { rng, ceil: { beamColor: '#4d3624' } })
  const wopt = { h: H, color: MAT.plasterWarm, wainscot: '#5e4434', rng }
  wallWithDoors(ctx, -W, D, W, D, { ...wopt, openings: [{ at: W, w: 1.1, h: 2.1, kind: 'door', exit: true }, { at: 2.5, w: 1.0, h: 1.1, kind: 'window' }, { at: 5.4, w: 1.0, h: 1.1, kind: 'window' }, { at: W + P + 2.2, w: 1.0, h: 1.0, kind: 'window' }] })
  K.wall(ctx, -W, -D, W, -D, { ...wopt, openings: [{ at: W + P + 2.2, w: 0.9, h: 1.0, kind: 'window' }] })
  K.wall(ctx, -W, -D, -W, D, { ...wopt, openings: [{ at: 1.5, w: 0.9, h: 1.0, kind: 'window' }, { at: 2 * D - 1.5, w: 0.9, h: 1.0, kind: 'window' }] })
  K.wall(ctx, W, -D, W, D, { ...wopt, openings: [{ at: 2.6, w: 0.9, h: 1.0, kind: 'window' }, { at: 2 * D - 2.2, w: 0.9, h: 1.0, kind: 'window' }] })
  wallWithDoors(ctx, P, -D, P, D, { ...wopt, t: 0.16, openings: [{ at: 2.0, w: 1.0, h: 2.05, kind: 'door' }, { at: 2 * D - 2.2, w: 1.0, h: 2.05, kind: 'door' }] })
  K.wall(ctx, P, 0.2, W, 0.2, { ...wopt, t: 0.16, wainscot: null })

  // common room: bar along the back, hearth on the west wall
  K.place(ctx, K.bar(rng, { w: 4.6 }), -1.6, -D + 1.6, 0)
  K.place(ctx, K.wallShelf(rng, { w: 3.2, goods: 'bottles', h: 1.35 }), -1.6, -D + 0.12, 0)
  for (let i = 0; i < 3; i++) K.place(ctx, K.barrelItem(rng, { s: 0.9, tap: true }), 1.4 + i * 0.7 - 0.2, -D + 0.5, 0)
  for (let i = 0; i < 4; i++) K.place(ctx, K.stool(rng), -3.4 + i * 1.1, -D + 2.4, PI)
  K.place(ctx, K.fireplace(rng, { w: 2.2 }), -W + 0.32, 0.8, PI / 2)
  K.place(ctx, K.rug(rng, { w: 2.6, d: 2.2, colors: ['#7a3f33', '#e6d6b0', '#3f5f6a'] }), -5.6, 0.8, 0)
  K.place(ctx, K.armchair(rng, { color: '#7a3f33' }), -5.2, -0.6, PI / 2 + 0.6)
  K.place(ctx, K.armchair(rng, { color: '#3f5f6a' }), -5.2, 2.2, PI / 2 - 0.6)
  // tables
  const tables = [[-3.2, 1.2], [-0.2, 0.6], [-1.8, 3.6], [1.6, 3.2]]
  for (const [x, z] of tables) {
    K.place(ctx, K.table(rng, { w: 1.4, d: 0.9 }), x, z, 0)
    K.place(ctx, K.bench(rng, { w: 1.3 }), x, z - 0.75, 0)
    K.place(ctx, K.chair(rng, { cushion: '#9B85BB' }), x - 0.3, z + 0.72, PI)
    K.place(ctx, K.chair(rng), x + 0.35, z + 0.72, PI)
    K.candleOn(ctx, x, 0.78, z, rng)
  }
  ctx.pickups.push({ kind: 'mug', x: -3.0, y: 0.86, z: 1.1 }, { kind: 'mug', x: -0.4, y: 0.86, z: 0.5 }, { kind: 'bread', x: 1.8, y: 0.86, z: 3.3 }, { kind: 'apple', x: -1.6, y: 0.86, z: 3.6 })
  for (const [x, z] of [[-3, 2], [0.5, 2.2], [-4.5, -1.5]]) K.lanternOn(ctx, x, 2.5, z, { hanging: true, ceil: H })
  K.place(ctx, K.painting(rng, { scene: 2, w: 1.2, h: 0.8 }), -3.8, D - 0.13, PI, 1.7)
  K.place(ctx, K.painting(rng, { scene: 1 }), -W + 0.13, -2.8, PI / 2, 1.8)
  ctx.books.push({ x: 0.3, y: 1.1, z: -D + 1.5, book: 'inn' })
  // kitchen behind the partition
  K.place(ctx, K.stove(rng), W - 0.6, -D + 0.45, 0)
  K.place(ctx, K.kitchenCounter(rng, { w: 2.0 }), P + 1.4, -D + 0.36, 0)
  K.place(ctx, K.hangingPots(rng), P + 1.4, -D + 0.3, 0)
  K.place(ctx, K.table(rng, { w: 1.2, d: 0.7 }), P + 2.2, -2.3, 0)
  K.place(ctx, K.sackItem(rng), W - 0.4, -1.0, 0)
  K.place(ctx, K.sackItem(rng), W - 0.45, -0.4, 0)
  K.place(ctx, K.barrelItem(rng), P + 0.45, -0.4, 0)
  ctx.pickups.push({ kind: 'bread', x: P + 2.0, y: 0.86, z: -2.3 }, { kind: 'apple', x: P + 2.4, y: 0.86, z: -2.2 })
  // guest room
  K.place(ctx, K.bed(rng, { w: 1.2, l: 2.0, blanket: '#668F91' }), W - 1.0, 2.4, -PI / 2)
  K.place(ctx, K.nightstand(rng), W - 0.35, 0.65, -PI / 2)
  K.place(ctx, K.chest(rng), P + 0.6, D - 0.5, PI)
  K.place(ctx, K.chair(rng), P + 0.6, 1.0, PI / 2)
  K.place(ctx, K.rug(rng, { w: 1.6, d: 1.2 }), W - 2.4, 2.6, 0)
  ctx.spots.push({ name: 'patron', x: -0.2, y: 0, z: 2.0, facing: PI })
  return ctx
}

// ---------------------------------------------------------------------------
// Shops
// ---------------------------------------------------------------------------
function shopShell(rng, { W, D, H, wall = MAT.plaster, wainscot = '#6b4a32', floorKind = 'plank', stone = false, backRoom = 0, backDoorAt = null, windows = 2 }) {
  const ctx = ctxFor({ x0: -W, z0: -D, x1: W, z1: D, h: H })
  shell(ctx, -W, -D, W, D, H, { rng, floorKind })
  const wopt = { h: H, color: wall, wainscot: stone ? null : wainscot, rng, stone }
  const front = [{ at: W, w: 1.1, h: 2.1, kind: 'door', exit: true }]
  for (let i = 0; i < windows; i++) front.push({ at: i % 2 ? W + W * 0.55 : W - W * 0.55, w: 1.3, h: 1.3, sill: 0.8, kind: 'window' })
  wallWithDoors(ctx, -W, D, W, D, { ...wopt, openings: front })
  K.wall(ctx, -W, -D, W, -D, { ...wopt })
  K.wall(ctx, -W, -D, -W, D, { ...wopt, openings: [{ at: D + (backRoom ? backRoom / 2 : 0), w: 0.9, h: 1.0, kind: 'window' }] })
  K.wall(ctx, W, -D, W, D, { ...wopt, openings: [{ at: D + (backRoom ? backRoom / 2 : 0), w: 0.9, h: 1.0, kind: 'window' }] })
  if (backRoom) wallWithDoors(ctx, -W, -D + backRoom, W, -D + backRoom, { ...wopt, t: 0.16, openings: [{ at: backDoorAt ?? W * 1.5, w: 1.0, h: 2.05, kind: 'door' }] })
  return ctx
}

export function store(b) {
  const rng = rngFor(3, 5, 7)
  const W = 5.6, D = 4.6, H = 3.1, BR = 2.6
  const ctx = shopShell(rng, { W, D, H, backRoom: BR, backDoorAt: W * 1.6 })
  K.place(ctx, K.counter(rng, { w: 2.8 }), -2.2, -D + BR + 1.6, 0)
  K.place(ctx, K.wallShelf(rng, { w: 3.6, goods: 'goods', h: 1.2 }), -2.0, -D + BR + 0.1, 0)
  for (const [x, g] of [[-W + 0.15, 'jars'], [W - 0.15, 'tools']]) K.place(ctx, K.wallShelf(rng, { w: 3.2, goods: g, h: 1.0 }), x, 0.6, x < 0 ? PI / 2 : -PI / 2)
  for (const [x, g] of [[0.6, 'goods'], [2.8, 'jars']]) K.place(ctx, K.shelfUnit(rng, { w: 1.5, h: 1.8, goods: g }), x, 0.6, 0)
  for (let i = 0; i < 3; i++) K.place(ctx, K.barrelItem(rng, { s: 0.85 }), -W + 0.5 + i * 0.75, D - 0.55, 0)
  K.place(ctx, K.sackItem(rng), W - 0.6, D - 0.6, 0)
  K.place(ctx, K.sackItem(rng), W - 1.15, D - 0.5, 0)
  K.lanternOn(ctx, -1.5, 2.3, 0.5, { hanging: true, ceil: H })
  K.lanternOn(ctx, 2, 2.3, 2.0, { hanging: true, ceil: H })
  ctx.pickups.push({ kind: 'apple', x: -2.6, y: 1.12, z: -D + BR + 1.6 }, { kind: 'bottle', x: -1.8, y: 1.12, z: -D + BR + 1.5 }, { kind: 'crate', x: 1.6, y: 0.2, z: 2.6 })
  // back store room
  for (let i = 0; i < 5; i++) K.place(ctx, K.crateItem(rng, { s: 0.55 + rng() * 0.2 }), -W + 0.5 + i * 0.8, -D + 0.5, rng() * 0.4)
  K.place(ctx, K.crateItem(rng, { s: 0.5 }), -W + 0.9, -D + 0.5, 0.2, 0.62)
  K.place(ctx, K.ladder(rng), W - 0.6, -D + 0.35, 0)
  for (let i = 0; i < 2; i++) K.place(ctx, K.barrelItem(rng), W - 1.5 - i * 0.7, -D + 0.6, 0)
  K.lanternOn(ctx, 0, 2.2, -D + 1.3, { hanging: true, ceil: H })
  ctx.books.push({ x: -1.5, y: 1.1, z: -D + BR + 1.6, book: 'maps' })
  return ctx
}

export function bakery(b) {
  const rng = rngFor(9, 4, 2)
  const W = 5.2, D = 4.2, H = 3.0, BR = 2.4
  const ctx = shopShell(rng, { W, D, H, wall: MAT.plasterWarm, wainscot: '#8a6448', backRoom: BR, backDoorAt: W * 1.7, floorKind: 'tile' })
  // display counter and bread racks
  K.place(ctx, K.counter(rng, { w: 3.0, top: '#cfc6b5' }), -1.2, 0.2, 0)
  const disp = K.newItem(); K.shelfGoods(disp, 'bread', 2.8, 1.06, 0.15, rng); K.place(ctx, disp, -1.2, 0.2, 0)
  K.place(ctx, K.wallShelf(rng, { w: 3.4, goods: 'bread', h: 1.1 }), -1.0, -D + BR + 0.1, 0)
  K.place(ctx, K.wallShelf(rng, { w: 2.4, goods: 'jars', h: 1.2 }), W - 0.15, 1.6, -PI / 2)
  // bread oven (fireplace with a brick dome feel) and work table at the side
  K.place(ctx, K.fireplace(rng, { w: 1.8 }), -W + 0.32, 1.8, PI / 2)
  K.place(ctx, K.workbench(rng, { w: 1.8, tools: 'bakery' }), 2.6, 1.0, PI)
  // a small café corner by the window
  K.place(ctx, K.table(rng, { w: 0.8, d: 0.8 }), 2.6, D - 1.1, 0)
  K.place(ctx, K.chair(rng, { cushion: '#E5C991' }), 2.05, D - 1.1, PI / 2)
  K.place(ctx, K.chair(rng, { cushion: '#E5C991' }), 3.15, D - 1.1, -PI / 2)
  ctx.pickups.push({ kind: 'bread', x: -0.4, y: 1.12, z: 0.25 }, { kind: 'bread', x: 2.6, y: 0.86, z: D - 1.1 }, { kind: 'mug', x: 2.75, y: 0.86, z: D - 1.0 })
  K.lanternOn(ctx, 0, 2.3, 1.5, { hanging: true, ceil: H })
  // pantry
  for (let i = 0; i < 5; i++) K.place(ctx, K.sackItem(rng), -W + 0.5 + i * 0.6, -D + 0.45, 0)
  K.place(ctx, K.wallShelf(rng, { w: 2.4, goods: 'jars', h: 1.1 }), W - 1.5, -D + 0.12, 0)
  K.place(ctx, K.barrelItem(rng), W - 0.5, -D + 0.5 + 1.2, 0)
  ctx.books.push({ x: 2.6, y: 0.98, z: 1.0, book: 'bread' })
  return ctx
}

export function potion(b) {
  const rng = rngFor(6, 6, 6)
  const W = 4.6, D = 4.6, H = 3.6
  const ctx = shopShell(rng, { W, D, H, stone: true, floorKind: 'flag', windows: 2 })
  K.place(ctx, K.cauldron(rng), 0, -0.6, 0)
  K.place(ctx, K.wallShelf(rng, { w: 3.6, goods: 'potions', h: 1.0 }), 0, -D + 0.15, 0)
  K.place(ctx, K.wallShelf(rng, { w: 2.6, goods: 'potions', h: 1.6 }), -W + 0.15, 0.2, PI / 2)
  K.place(ctx, K.workbench(rng, { w: 2.0, tools: 'alchemy' }), W - 0.55, -0.2, -PI / 2)
  K.place(ctx, K.herbRack(rng, { w: 2.4 }), 0, 1.4, 0)
  K.place(ctx, K.bookshelf(rng, { w: 1.2, h: 2.2, books: ['alchemy', 'planets', 'aurora'] }), -W + 0.3, -D + 1.3, PI / 2)
  K.place(ctx, K.counter(rng, { w: 2.0, color: '#4d3a5a' }), 1.6, 2.2, PI)
  K.place(ctx, K.armchair(rng, { color: '#6c5486' }), -W + 1.0, D - 1.1, PI * 0.8)
  K.place(ctx, K.rug(rng, { w: 2.4, d: 2.4, colors: ['#3b1f5e', '#c9b8ff', '#26365e'] }), 0, -0.6, 0)
  K.place(ctx, K.painting(rng, { scene: 2 }), W - 0.13, 2.4, -PI / 2, 1.7)
  ctx.pickups.push({ kind: 'potion', x: W - 0.55, y: 1.0, z: -0.8 }, { kind: 'potion', x: 1.2, y: 1.12, z: 2.2 }, { kind: 'book', x: W - 0.55, y: 0.98, z: 0.4 })
  K.candleOn(ctx, 2.2, 1.06, 2.25, rng)
  K.lanternOn(ctx, -1.5, 2.6, 2.0, { hanging: true, color: '#d8c0ff', ceil: H })
  return ctx
}

export function flowers(b) {
  const rng = rngFor(8, 1, 8)
  const W = 5.0, D = 4.2, H = 3.0
  const ctx = shopShell(rng, { W, D, H, wall: MAT.plasterRose, wainscot: '#668F91', floorKind: 'tile', windows: 2 })
  K.place(ctx, K.workbench(rng, { w: 2.2, tools: 'flowers' }), -2.2, 0.4, 0)
  K.place(ctx, K.workbench(rng, { w: 2.2, tools: 'flowers' }), 1.8, 0.4, 0)
  K.place(ctx, K.wallShelf(rng, { w: 3.6, goods: 'plants', h: 1.2 }), -1.0, -D + 0.12, 0)
  K.place(ctx, K.wallShelf(rng, { w: 2.6, goods: 'seeds', h: 1.1 }), W - 0.15, 0.2, -PI / 2)
  K.place(ctx, K.counter(rng, { w: 2.0, color: '#5e7f4a' }), 2.6, -D + 1.5, 0)
  for (const [x, z] of [[-W + 0.5, D - 0.5], [-W + 0.5, -D + 0.6], [W - 0.6, D - 0.6], [-0.2, D - 0.6]]) K.place(ctx, K.pottedPlant(rng, { big: true }), x, z, 0)
  K.place(ctx, K.herbRack(rng, { w: 3.0 }), -0.6, -1.4, 0)
  ctx.books.push({ x: 2.6, y: 1.1, z: -D + 1.5, book: 'flowers' })
  ctx.pickups.push({ kind: 'pot', x: -2.6, y: 0.95, z: 0.6 }, { kind: 'apple', x: 2.2, y: 1.12, z: -D + 1.5 })
  K.lanternOn(ctx, 0, 2.2, 0.5, { hanging: true, ceil: H })
  return ctx
}

export function library(b) {
  const rng = rngFor(12, 12, 12)
  const W = 7.0, D = 6.0, H = 4.2
  const ctx = ctxFor({ x0: -W, z0: -D, x1: W, z1: D, h: H })
  shell(ctx, -W, -D, W, D, H, { rng, floorKind: 'flag', ceil: { color: '#ddd3c2', beamColor: '#4d3624' } })
  const wopt = { h: H, color: '#ddd3c2', rng, stone: true }
  wallWithDoors(ctx, -W, D, W, D, { ...wopt, openings: [{ at: W, w: 1.3, h: 2.4, kind: 'door', exit: true }, { at: 2.5, w: 1.2, h: 2.0, sill: 1.0, kind: 'window' }, { at: 2 * W - 2.5, w: 1.2, h: 2.0, sill: 1.0, kind: 'window' }] })
  K.wall(ctx, -W, -D, W, -D, { ...wopt, openings: [{ at: W, w: 1.6, h: 2.4, sill: 1.2, kind: 'window' }] })
  K.wall(ctx, -W, -D, -W, D, { ...wopt })
  K.wall(ctx, W, -D, W, D, { ...wopt, openings: [{ at: D, w: 1.2, h: 2.0, sill: 1.0, kind: 'window' }] })
  const BOOKS_ALL = ['planets', 'aurora', 'heartTree', 'ruins', 'maps', 'alchemy', 'flowers', 'farm']
  // wall shelves on both side walls and the back
  for (let i = 0; i < 4; i++) K.place(ctx, K.bookshelf(rng, { w: 1.5, h: 3.2, shelves: 7, books: BOOKS_ALL }), -W + 0.22, -D + 1.2 + i * 1.6, PI / 2)
  for (let i = 0; i < 4; i++) if (i !== 2) K.place(ctx, K.bookshelf(rng, { w: 1.5, h: 3.2, shelves: 7, books: BOOKS_ALL }), W - 0.22, -D + 1.2 + i * 1.6 + (i > 2 ? 1.6 : 0), -PI / 2)
  for (const x of [-4.6, -3.0, 3.0, 4.6]) K.place(ctx, K.bookshelf(rng, { w: 1.5, h: 3.2, shelves: 7, books: BOOKS_ALL }), x, -D + 0.22, 0)
  // two freestanding stacks back to back
  for (const x of [-2.6, 2.6]) for (const s of [-1, 1]) K.place(ctx, K.bookshelf(rng, { w: 2.2, h: 2.3, shelves: 5, books: BOOKS_ALL }), x, -1.6 + s * 0.2, s > 0 ? 0 : PI)
  K.place(ctx, K.ladder(rng, { h: 3.0 }), -W + 0.7, -D + 2.8, PI / 2)
  // reading tables with lamps
  for (const [x, z] of [[-3.0, 2.6], [3.0, 2.6]]) {
    K.place(ctx, K.table(rng, { w: 2.0, d: 1.0 }), x, z, 0)
    for (const s of [-1, 1]) { K.place(ctx, K.chair(rng, { cushion: '#4d6472' }), x + s * 0.5, z - 0.72, 0); K.place(ctx, K.chair(rng, { cushion: '#4d6472' }), x + s * 0.5, z + 0.72, PI) }
    K.lanternOn(ctx, x, 0.78, z)
    ctx.books.push({ x: x - 0.4, y: 0.85, z, book: BOOKS_ALL[Math.floor(rng() * BOOKS_ALL.length)] })
  }
  ctx.pickups.push({ kind: 'book', x: -2.6, y: 0.86, z: 2.4 }, { kind: 'book', x: 3.3, y: 0.86, z: 2.8 })
  K.place(ctx, K.globe(rng), 0, -3.4, 0)
  K.place(ctx, K.counter(rng, { w: 2.4, color: '#4d3624' }), 0, 0.6, PI)
  K.place(ctx, K.rug(rng, { w: 3.4, d: 5.0, colors: ['#26365e', '#E5C991', '#3f5f6a'] }), 0, 1.8, 0)
  for (const [x, z] of [[-2.5, 0], [2.5, 0], [0, 3.5], [0, -2.5]]) K.lanternOn(ctx, x, 3.2, z, { hanging: true, ceil: H })
  ctx.spots.push({ name: 'reader', x: -3.0, y: 0, z: 2.0, facing: 0 })
  return ctx
}

// ---------------------------------------------------------------------------
// Thistledown barn: stalls, hay, tools, loft ladder
// ---------------------------------------------------------------------------
export function barn(b) {
  const rng = rngFor(46, 78, 9)
  const W = 5.0, D = 6.5, H = 4.6
  const ctx = ctxFor({ x0: -W, z0: -D, x1: W, z1: D, h: H })
  shell(ctx, -W, -D, W, D, H, { rng, floorKind: 'earth', ceil: { color: '#8a6a50', beamColor: '#4d3624' } })
  const wopt = { h: H, color: '#9a7656', rng, surf: SURF.wood } // plank walls
  wallWithDoors(ctx, -W, D, W, D, { ...wopt, openings: [{ at: W, w: 1.6, h: 2.6, kind: 'door', exit: true, color: '#7a3f33' }] })
  for (const [a, bb] of [[[-W, -D], [W, -D]], [[-W, -D], [-W, D]], [[W, -D], [W, D]]]) K.wall(ctx, a[0], a[1], bb[0], bb[1], { ...wopt, openings: [{ at: a[0] === bb[0] ? D : W, w: 0.8, h: 0.8, sill: 2.0, kind: 'window' }] })
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) K.place(ctx, K.stall(rng, { w: 2.6, d: 2.6 }), s * (W - 1.35), -D + 1.4 + i * 2.8, s > 0 ? -PI / 2 : PI / 2)
  const bales = [[-1.2, -D + 0.6, 0], [0, -D + 0.6, 0], [1.2, -D + 0.6, 0], [-0.6, -D + 0.6, 0.5], [0.6, -D + 0.6, 0.5], [0, -D + 0.6, 1.0]]
  for (const [x, z, y] of bales) K.place(ctx, K.hayBale(rng), x, z, 0, y)
  K.place(ctx, K.hayBale(rng), -W + 1.6, D - 1.2, 0.4)
  K.place(ctx, K.trough(rng), 0, -1.6, 0)
  K.place(ctx, K.ladder(rng, { h: 4.2 }), W - 1.2, D - 0.4, PI)
  K.place(ctx, K.wallShelf(rng, { w: 2.2, goods: 'tools', h: 1.0 }), -W + 0.12, 2.2, PI / 2)
  K.place(ctx, K.workbench(rng, { w: 1.6 }), W - 0.55, 2.0, -PI / 2)
  for (let i = 0; i < 3; i++) K.place(ctx, K.sackItem(rng), -1 + i * 0.6, D - 0.6, 0)
  for (const z of [-4, -1, 2.5]) K.lanternOn(ctx, 0, 3.4, z, { hanging: true, ceil: H })
  K.lanternOn(ctx, -W + 1.4, 3.2, -D + 2.8, { hanging: true, ceil: H })
  K.lanternOn(ctx, W - 1.4, 3.2, -D + 2.8, { hanging: true, ceil: H })
  ctx.books.push({ x: W - 0.55, y: 1.0, z: 2.0, book: 'farm' })
  ctx.pickups.push({ kind: 'pumpkin', x: 1.6, y: 0.3, z: D - 1.2 }, { kind: 'pumpkin', x: 2.2, y: 0.3, z: D - 0.9 }, { kind: 'apple', x: W - 0.55, y: 1.0, z: 1.6 })
  return ctx
}

export const LAYOUTS = { cottage, inn, store, bakery, potion, flowers, library, barn }
export const isEnterable = (b) => !!LAYOUTS[b.kind]
