// Buildings age, get damaged, are repaired, upgraded and built. Each one keeps
// an architectural identity the renderer can draw from, and a history.
import { hash, unit, chance, pick, between, clamp, r0, r1 } from './rng.js'
import { chronicle } from './time.js'
import { living, first, ageOf } from './people.js'
import { SURNAMES } from './lexicon.js'

const STYLES = ['timber-framed', 'fieldstone', 'whitewashed cob', 'slate-hung', 'brick and beam', 'river-stone', 'shingled', 'half-timbered with jetties']
const ROOFS = ['thatch', 'slate', 'terracotta tile', 'oak shingle', 'turf', 'copper-capped']
const FEATURES = ['window boxes', 'a round turret', 'a deep porch', 'a dovecote', 'twin chimneys', 'a herb garden', 'a carved lintel', 'a sundial', 'stained-glass lights', 'a rain barrel', 'a lantern bracket', 'a balcony over the lane', 'a weathervane shaped like a comet', 'a mossy stone wall']
const UPGRADES = ['a second storey', 'a new slate roof', 'a glazed bay window', 'a stone extension', 'a walled garden', 'a carved oak door', 'a copper weathervane', 'an outdoor oven']

// Plots where new homes can rise, nearest the square first. Each was checked
// against paths, water, slopes and existing buildings (tools/plotcheck.mjs);
// rot turns the front door toward the nearest path.
export const PLOTS = [
  { id: 'p1', x: -2, z: 34, rot: 0.28, name: 'Gate Hill' }, { id: 'p2', x: -20, z: 14, rot: -2.05, name: 'Southgate' },
  { id: 'p3', x: -52, z: 26, rot: 2.44, name: 'Bramble Rise' }, { id: 'p4', x: -6, z: 4, rot: -2.53, name: 'Southgate' },
  { id: 'p5', x: 26, z: 96, rot: -0.02, name: 'Orchard End' }, { id: 'p6', x: -50, z: 112, rot: 1.11, name: 'Pond Walk' },
  { id: 'p7', x: 16, z: 116, rot: 2.9, name: 'Orchard End' }, { id: 'p8', x: 4, z: -10, rot: -2.13, name: 'Low Meadow' },
  { id: 'p9', x: -24, z: -20, rot: 0.82, name: 'Low Meadow' }, { id: 'p10', x: 34, z: 118, rot: 3.12, name: 'Orchard End' },
  { id: 'p11', x: -56, z: 128, rot: 0.91, name: 'Pond Walk' }, { id: 'p12', x: 10, z: -26, rot: -2.17, name: 'Low Meadow' },
]

export function architecture(w, key, kind) {
  return {
    style: pick(w, key + 'style', STYLES), roof: pick(w, key + 'roof', ROOFS), storeys: kind === 'cottage' || kind === 'house' ? 1 + (hash(w.seed, key + 'st') % 2) : 2,
    features: [pick(w, key + 'f1', FEATURES), pick(w, key + 'f2', FEATURES)].filter((v, i, a) => a.indexOf(v) === i),
    hue: hash(w.seed, key + 'hue') % 360,
  }
}

export function makeBuilding(w, { id, name, kind, capacity = 0, x, z, built = w.day, level = 1 }) {
  const b = { id, name: name || defaultName(w, id, kind), kind, condition: 100, level, capacity, households: [], x, z, built, look: architecture(w, id, kind), upgrades: [], damage: [], project: null, history: [] }
  w.buildings[id] = b
  return b
}
function defaultName(w, id, kind) {
  if (kind === 'cottage' || kind === 'house') return pick(w, id + 'n1', ['Rose', 'Ivy', 'Hollyhock', 'Bramble', 'Ember', 'Wren', 'Thimble', 'Kettle', 'Moth', 'Candle', 'Lark', 'Primrose', 'Juniper', 'Fennel']) + ' ' + pick(w, id + 'n2', ['Cottage', 'House', 'End', 'Nook', 'Corner', 'Lodge'])
  if (kind === 'homestead') return pick(w, id + 'n', SURNAMES) + ' Homestead'
  return id
}
const log = (b, w, text) => { b.history.unshift({ day: w.day, text }); if (b.history.length > 10) b.history.pop() }

export function damage(w, b, amount, cause) {
  if (!b) return
  const ward = w.wardUntil > w.day ? 0.4 : 1
  amount = r0(amount * ward)
  b.condition = r0(clamp(b.condition - amount))
  b.damage.unshift({ day: w.day, cause, amount })
  if (b.damage.length > 6) b.damage.pop()
  log(b, w, 'Damaged by ' + cause + ' (−' + amount + ').')
  if (b.condition < 35 && !b.ruined) for (const hid of b.households) for (const id of w.households[hid]?.members || []) { const p = w.people[id]; if (p) p.needs.safety = clamp(p.needs.safety - 25) }
}

// Daily: wear and weather, then builders choose the most urgent work.
export function buildingsDay(w) {
  const storm = w.weather.kind === 'storm', snow = w.weather.kind === 'snow'
  for (const b of Object.values(w.buildings)) {
    const age = (w.day - b.built) / 40
    b.condition = r1(clamp(b.condition - (0.06 + age * 0.004 + (storm ? 0.6 : 0) + (snow ? 0.15 : 0)) * (b.kind === 'site' ? 0.5 : 1)))
    if (storm && chance(w, 'stormhit' + w.day + b.id, 0.05)) damage(w, b, between(w, 'stormdmg' + w.day + b.id, 6, 22), 'a storm')
    if (b.id === 'smith' && w.season === 1 && w.weather.drought > 8 && chance(w, 'fire' + w.day, 0.015)) {
      damage(w, b, 30, 'fire')
      chronicle(w, 'disaster', 'Fire at the forge', 'Sparks caught the dry thatch above ' + b.name + '. Neighbours formed a bucket line from the river.', { place: b.id })
    }
  }
  // Housing: households without a home, or homes over capacity, create demand.
  const homes = Object.values(w.buildings).filter((b) => b.capacity > 0 && !b.ruined)
  w.housingDemand = 0
  for (const b of homes) {
    const people = b.households.reduce((n, hid) => n + (w.households[hid]?.members.length || 0), 0)
    if (people >= b.capacity) w.housingDemand++
  }
  w.housingDemand += Object.values(w.households).filter((h) => !w.buildings[h.home]).length
  plan(w)
  work(w)
}

function plan(w) {
  const eco = w.economy
  const open = Object.values(w.buildings).filter((b) => b.project)
  if (open.length >= 3) return
  // Repairs first, worst first.
  const worn = Object.values(w.buildings).filter((b) => !b.project && b.condition < 62 && b.kind !== 'site').sort((a, b) => a.condition - b.condition)[0]
  if (worn) {
    worn.project = { kind: 'repair', need: { wood: 8 + r0((100 - worn.condition) / 6), stone: r0((100 - worn.condition) / 10) }, paid: false, progress: 0, started: w.day, workers: [] }
    log(worn, w, 'Scaffolding went up for repairs.')
    return
  }
  // A new house when people need homes and the treasury can afford it.
  if (w.housingDemand > 0 && eco.treasury > 60 && !open.some((b) => b.project.kind === 'build')) {
    const used = new Set(Object.values(w.buildings).map((b) => b.plot).filter(Boolean))
    const plot = PLOTS.find((p) => !used.has(p.id))
    if (plot) {
      const b = makeBuilding(w, { id: 'n' + plot.id, kind: 'house', capacity: 5, x: plot.x, z: plot.z, level: 0 })
      b.plot = plot.id; b.street = plot.name; b.condition = 0
      b.project = { kind: 'build', need: { wood: 40, stone: 24 }, paid: false, progress: 0, started: w.day, workers: [] }
      log(b, w, 'Foundations marked out on ' + plot.name + '.')
      chronicle(w, 'growth', 'A new house on ' + plot.name, 'The council has marked out foundations for ' + b.name + ' (' + b.look.style + ', ' + b.look.roof + ' roof). The village has outgrown its homes.', { place: b.id })
      return
    }
  }
  // Prosperous households improve their homes.
  for (const h of Object.values(w.households)) {
    const b = w.buildings[h.home]
    if (!b || b.project || b.level >= 4 || b.kind === 'site' || b.condition < 70) continue
    const wealth = h.members.reduce((n, id) => n + (w.people[id]?.coins || 0), 0)
    if (wealth > 90 + b.level * 60) {
      const what = pick(w, 'up' + b.id + b.level, UPGRADES.filter((u) => !b.upgrades.includes(u)))
      b.project = { kind: 'upgrade', what, need: { wood: 14 + b.level * 6, stone: 8 + b.level * 4 }, paid: false, progress: 0, started: w.day, workers: [], payer: h.id, cost: 40 + b.level * 30 }
      log(b, w, 'Work began on ' + what + '.')
      return
    }
  }
}

function work(w) {
  const eco = w.economy, g = eco.goods
  const builders = living(w).filter((p) => (p.role === 'Builder' || p.role === 'Mason') && !p.ill && !p.away)
  const projects = Object.values(w.buildings).filter((b) => b.project).sort((a, b) => (a.project.kind === 'repair' ? 0 : 1) - (b.project.kind === 'repair' ? 0 : 1) || a.condition - b.condition)
  for (const b of projects) {
    const pr = b.project
    if (!pr.paid) {
      // Materials must be on hand: shortages stall construction.
      if (g.wood.stock < pr.need.wood || g.stone.stock < pr.need.stone) { pr.stalled = (pr.stalled || 0) + 1; continue }
      const cost = pr.need.wood * g.wood.price + pr.need.stone * g.stone.price
      const payer = pr.payer && w.households[pr.payer]
      if (payer) {
        let due = pr.cost
        for (const id of payer.members) { const p = w.people[id]; const share = Math.min(p.coins, due); p.coins -= share; due -= share }
      } else {
        if (eco.treasury < cost) { pr.stalled = (pr.stalled || 0) + 1; continue }
        eco.treasury = r1(eco.treasury - cost)
        eco.ledger.construction += cost
      }
      g.wood.stock -= pr.need.wood; g.stone.stock -= pr.need.stone
      pr.paid = true; pr.stalled = 0
    }
    if (w.weather.kind === 'storm') continue
    const crew = builders.filter((p) => !pr.workers.includes(p.id) || true).slice(0, 3)
    const help = crew.reduce((n, p) => n + 6 + p.skill / 8, 0) || 3 // neighbours lend a hand without builders
    pr.progress = r0(Math.min(100, pr.progress + help))
    for (const p of crew) { if (!pr.workers.includes(p.id)) pr.workers.push(p.id); p.coins += 2; eco.ledger.wages += 2 }
    if (pr.progress >= 100) finish(w, b, crew)
  }
}
function finish(w, b, crew) {
  const pr = b.project
  b.project = null
  const names = crew.map(first)
  if (pr.kind === 'repair') {
    b.condition = 100
    log(b, w, 'Repaired by ' + (names.join(' and ') || 'neighbours') + '.')
    const recent = b.damage[0]
    if (recent && w.day - recent.day < 20) chronicle(w, 'growth', b.name + ' restored', (names.join(' and ') || 'Neighbours') + ' finished mending ' + b.name + ' after ' + recent.cause + '.', { people: crew.map((p) => p.id), place: b.id })
    b.scar = recent ? { cause: recent.cause, day: recent.day } : b.scar // a mended building remembers
  } else if (pr.kind === 'build') {
    b.level = 1; b.condition = 100; b.built = w.day
    // The most crowded household moves in.
    const crowded = Object.values(w.households).filter((h) => !w.buildings[h.home] || h.members.length > 3).sort((a, b) => b.members.length - a.members.length)[0]
    if (crowded) moveIn(w, crowded, b)
    log(b, w, 'Finished by ' + (names.join(', ') || 'the village') + '.')
    chronicle(w, 'growth', b.name + ' is finished', 'The last ' + b.look.roof + ' went onto ' + b.name + ' on ' + b.street + '. ' + (crowded ? 'The ' + crowded.name + ' family moved in that evening.' : 'It waits for a family.'), { people: crew.map((p) => p.id), place: b.id })
  } else if (pr.kind === 'upgrade') {
    b.level++; b.upgrades.push(pr.what); b.condition = 100
    log(b, w, 'Gained ' + pr.what + '.')
    chronicle(w, 'growth', b.name + ' grows', b.name + ' now has ' + pr.what + '. Business has been good.', { people: crew.map((p) => p.id), place: b.id, weight: 0.5 })
  }
  for (const p of crew) p.renown += pr.kind === 'build' ? 3 : 1
}
export function moveIn(w, h, b) {
  const old = w.buildings[h.home]
  if (old && h.members.length > 3) {
    // Split: a young couple or the eldest grown child takes the new house.
    const movers = h.members.map((id) => w.people[id]).filter((p) => p && ageOf(w, p) >= 18 && ageOf(w, p) < 40)
    if (movers.length) {
      const p = movers[0], q = w.people[p.partner]
      const nh = { id: 'h' + ++w.nextId, name: p.name.split(' ').slice(1).join(' '), home: b.id, members: [] }
      w.households[nh.id] = nh
      for (const x of [p, q].filter(Boolean)) {
        const from = w.households[x.household]
        if (from) from.members = from.members.filter((id) => id !== x.id)
        nh.members.push(x.id); x.household = nh.id; x.home = b.id
      }
      b.households.push(nh.id)
      return
    }
  }
  if (old) old.households = old.households.filter((x) => x !== h.id)
  h.home = b.id
  for (const id of h.members) if (w.people[id]) w.people[id].home = b.id
  b.households.push(h.id)
}
