// The living world: creation, the hourly clock, persistence and a small public
// API. Pure JavaScript with no rendering, so every system can be tested in Node
// and the world can keep running while the player is indoors or away.
import { hash, unit, chance, pick, between, clamp, r0, r1, weighted } from './rng.js'
import { YEAR, seasonIndexOf, dayOf, calendarOf, chronicle, when, listeners } from './time.js'
import { makePerson, tie, living, ageOf, encounters, decide, dailyBody, describeIntent, first, remember, milestone } from './people.js'
import { makeBuilding, buildingsDay } from './buildings.js'
import { makeEconomy, economyDay, elect } from './economy.js'
import { makeEcology, makeWeather, weatherDay, ecologyDay } from './ecology.js'
import { makeBestiary, creaturesDay } from './creatures.js'
import { makeHeroes, heroesDay } from './heroes.js'
import { makeRealm, realmDay } from './realm.js'
import { makeTales, talesDay } from './tales.js'
import { TRADES, SURNAMES } from './lexicon.js'
import { VILLAGERS } from '../npc/villagers.js'
import { BUILDINGS, SITES } from '../world/Regions/settlements.js'

export const VERSION = 1
const ROLE_OF = { "Rosa's son": 'Child' }
const AGES = { marla: 41, tobin: 56, wren: 33, isolde: 38, fern: 27, quillon: 71, brann: 44, hob: 47, nell: 45, rosa: 36, pip: 9, corin: 29, gus: 61, mira: 64 }
const HOMESTEADS = [[96, 44], [118, 92], [-70, 64], [-88, 28], [62, 118], [140, 20], [-20, 140]]

export function createWorld(seed = 'luminara', name = 'Mossmere') {
  const w = {
    version: VERSION, seed: String(seed), name, hour: 6, day: 0, season: 0, nextId: 0, serial: 0,
    people: {}, households: {}, buildings: {}, dead: [], emigrants: [], chronicle: [], annals: [],
    economy: makeEconomy(), ecology: makeEcology(), weather: makeWeather(), council: { leader: null, since: 0, past: [], unrest: 0, discontent: 0 },
    species: [], heroes: null, realm: null, tales: makeTales(),
    illness: null, illnessLog: [], stats: { rumours: 0, cases: 0, births: 0, deaths: 0, hungryDays: 0, weddings: 0 },
    favour: 40, interventions: [], protected: {}, monuments: [], housingDemand: 0,
    harvestUntil: -1, wardUntil: -1, prosperUntil: -1, migrateUntil: -1, curse: -1,
  }
  w.species = makeBestiary(w)
  w.heroes = makeHeroes(w)
  w.realm = makeRealm(w)
  // Places.
  for (const b of BUILDINGS) makeBuilding(w, { id: b.id, name: b.name, kind: b.kind, capacity: b.kind === 'cottage' ? 4 : b.kind === 'inn' ? 3 : 0, x: b.x, z: b.z, built: -between(w, 'age' + b.id, 40, 400) })
  for (const s of SITES.filter((s) => ['woodscamp', 'riverdock', 'gatetower', 'shelter', 'hilltower', 'rivercamp'].includes(s.id))) makeBuilding(w, { id: s.id, name: s.name || { riverdock: 'the river dock', gatetower: 'the gate tower' }[s.id], kind: 'site', x: s.x, z: s.z, built: -200 })
  w.buildings.square = { id: 'square', name: 'Mossmere Square', kind: 'site', condition: 100, level: 1, capacity: 0, households: [], look: null, upgrades: [], damage: [], history: [], built: -400 }
  // The fourteen villagers the player can meet, in their own homes.
  const homes = {}
  for (const v of VILLAGERS) {
    const surname = v.name.split(' ').slice(1).join(' ') || v.name
    const p = makePerson(w, { name: v.name, role: ROLE_OF[v.role] || v.role, home: v.home, age: AGES[v.id] ?? 35, villagerId: v.id, surname, sex: /Marla|Wren|Isolde|Fern|Nell|Rosa|Mira/.test(v.name) ? 'f' : 'm' })
    ;(homes[v.home] ??= []).push(p)
  }
  for (const [home, folk] of Object.entries(homes)) household(w, home, folk, folk[0].name.split(' ').slice(1).join(' '))
  const V = Object.fromEntries(living(w).map((p) => [p.villagerId, p]))
  marryTie(w, V.hob, V.nell); marryTie(w, V.fern, V.corin)
  tie(w, V.rosa, V.pip, 'child', 'parent'); V.rosa.children.push(V.pip.id); V.pip.parents.push(V.rosa.id)
  tie(w, V.isolde, V.mira, 'friend'); tie(w, V.marla, V.gus, 'friend'); tie(w, V.tobin, V.gus, 'friend'); tie(w, V.quillon, V.mira, 'friend'); tie(w, V.wren, V.rosa, 'friend')
  tie(w, V.brann, V.tobin, 'rival') // an old argument about a gate hinge
  // Outlying homesteads: families the player never meets, who still shape the valley.
  for (const [i, [x, z]] of HOMESTEADS.entries()) {
    const b = makeBuilding(w, { id: 'hs' + i, kind: 'homestead', capacity: 6, x, z, built: -between(w, 'hsage' + i, 80, 600) })
    family(w, b.id, 'hs' + i)
  }
  // Friendships and rivalries among everyone.
  const all = living(w).filter((p) => ageOf(w, p) >= 16)
  for (const p of all) for (let k = 0; k < 2; k++) {
    const q = all[hash(w.seed, 'friend' + p.id + k) % all.length]
    if (q !== p && !p.bonds[q.id]) tie(w, p, q, chance(w, 'rival' + p.id + k, 0.12) ? 'rival' : 'friend')
  }
  elect(w)
  chronicle(w, 'growth', 'The chronicle begins', 'Spring comes to ' + name + '. ' + living(w).length + ' people live in the village and its homesteads.', { place: 'square' })
  return w
}
function household(w, home, folk, name) {
  const h = { id: 'h' + ++w.nextId, name, home, members: folk.map((p) => p.id) }
  w.households[h.id] = h
  for (const p of folk) { p.household = h.id; p.home = home }
  w.buildings[home]?.households.push(h.id)
  return h
}
function marryTie(w, a, b) { a.partner = b.id; b.partner = a.id; tie(w, a, b, 'spouse') }
function family(w, home, key) {
  const surname = pick(w, key + 'sur', SURNAMES)
  const elder = makePerson(w, { role: chance(w, key + 'farm1', 0.55) ? 'Farmer' : pick(w, key + 'r1', TRADES), home, age: between(w, key + 'a1', 26, 60), surname })
  const folk = [elder]
  if (chance(w, key + 'pair', 0.8)) {
    const sp = makePerson(w, { role: chance(w, key + 'farm2', 0.45) ? 'Farmer' : pick(w, key + 'r2', TRADES), home, age: clamp(ageOf(w, elder) + between(w, key + 'a2', -6, 6), 20, 70), surname, sex: elder.sex === 'f' ? 'm' : 'f' })
    marryTie(w, elder, sp); folk.push(sp)
    const kids = between(w, key + 'kids', 0, 3)
    for (let i = 0; i < kids; i++) {
      const age = between(w, key + 'ka' + i, 0, Math.min(24, ageOf(w, elder) - 18))
      const c = makePerson(w, { role: age < 16 ? 'Child' : pick(w, key + 'kr' + i, TRADES), home, age, surname, parents: [elder.id, sp.id] })
      for (const par of [elder, sp]) { par.children.push(c.id); tie(w, par, c, 'child', 'parent') }
      for (const sib of folk.slice(2)) tie(w, sib, c, 'sibling')
      folk.push(c)
    }
  }
  if (chance(w, key + 'gran', 0.3)) {
    const g = makePerson(w, { role: 'Elder', home, age: between(w, key + 'ga', 66, 82), surname })
    elder.parents.push(g.id); g.children.push(elder.id); tie(w, g, elder, 'child', 'parent'); folk.push(g)
  }
  household(w, home, folk, surname)
}

// ---- the clock -------------------------------------------------------------
function stepHour(w) {
  w.hour++
  const hour = w.hour % 24
  w.day = dayOf(w.hour)
  w.season = seasonIndexOf(w.day, w.dayOffset || 0)
  for (const p of living(w)) {
    p.needs.company = clamp(p.needs.company - 0.3)
    p.needs.safety = clamp(p.needs.safety + 0.4)
  }
  if (hour === 10 || hour === 14 || hour === 20) encounters(w, hour)
  if (hour === 6) dawn(w)
}
function dawn(w) {
  weatherDay(w)
  ecologyDay(w)
  creaturesDay(w)
  realmDay(w)
  heroesDay(w)
  settlers(w)
  economyDay(w)
  buildingsDay(w)
  dailyBody(w)
  decide(w)
  w.favour = Math.min(100, w.favour + 1.5)
  for (const [id, until] of Object.entries(w.protected)) if (until < w.day) delete w.protected[id]
  if (w.day % YEAR === 0 && w.day > 0) annal(w)
  talesDay(w)
}
function settlers(w) {
  while ((w.settlersArriving || 0) > 0) {
    w.settlersArriving--
    const key = 'settle' + w.day + ':' + w.settlersArriving
    const surname = pick(w, key + 'sur', SURNAMES)
    const n = between(w, key + 'n', 1, 4), folk = []
    for (let i = 0; i < n; i++) folk.push(makePerson(w, { role: i < 2 ? pick(w, key + 'r' + i, TRADES) : 'Child', home: 'rivercamp', age: i < 2 ? between(w, key + 'a' + i, 20, 45) : between(w, key + 'c' + i, 1, 14), surname }))
    if (folk[1] && folk[1].role !== 'Child') { folk[0].partner = folk[1].id; folk[1].partner = folk[0].id; tie(w, folk[0], folk[1], 'spouse') }
    for (const c of folk.slice(2)) for (const par of folk.slice(0, 2)) { par.children.push(c.id); c.parents.push(par.id); tie(w, par, c, 'child', 'parent') }
    const h = household(w, 'rivercamp', folk, surname)
    for (const p of folk) milestone(w, p, 'Arrived in ' + w.name + ' with nothing but a cart.')
    chronicle(w, 'society', 'The ' + surname + ' family arrives', folk.map(first).join(', ') + ' have pitched a tent at Silverstream Camp, hoping to make ' + w.name + ' their home.', { people: folk.map((p) => p.id), place: 'rivercamp' })
  }
}
function annal(w) {
  const year = w.day / YEAR
  const events = w.chronicle.filter((e) => e.day > w.day - YEAR)
  const top = events.slice().sort((a, b) => b.weight - a.weight).slice(0, 5).map((e) => e.title)
  w.annals.unshift({ year, population: living(w).length, treasury: r0(w.economy.treasury), forest: r0(w.ecology.forest), leader: w.people[w.council.leader]?.name, births: events.filter((e) => e.type === 'family').length, deaths: events.filter((e) => e.type === 'loss').length, highlights: top })
  if (w.annals.length > 60) w.annals.pop()
  chronicle(w, 'history', 'The annals of year ' + year, 'Year ' + year + ' is written into the Starlit Archive: ' + top.slice(0, 3).join('; ') + '.', { place: 'library', weight: 2 })
}

/** Advance the world by whole hours. */
export function advance(w, hours) {
  for (let i = 0; i < hours; i++) stepHour(w)
  return w
}

// ---- persistence -------------------------------------------------------------
export const serialize = (w) => JSON.stringify(w)
export function deserialize(text) {
  try {
    const w = JSON.parse(text)
    if (!w || w.version !== VERSION || !w.people || !w.economy) return null
    return w
  } catch { return null }
}

// ---- reading the world -------------------------------------------------------------
export const byVillager = (w, vid) => living(w).find((p) => p.villagerId === vid)
export const calendar = (w) => ({ ...calendarOf(w.day), hour: w.hour % 24 })
export { living, describeIntent, when, listeners, ageOf, first }
