// Neighbouring settlements, each with its own leader, resources, population
// and interests. They trade, quarrel over land and water, make treaties, raid,
// go to war with each other, change leaders and sometimes collapse.
import { hash, unit, chance, pick, between, clamp, r0, r1 } from './rng.js'
import { chronicle } from './time.js'
import { living, remember } from './people.js'
import { PLACE_WORDS, FORENAMES, SURNAMES } from './lexicon.js'
import { GOODS } from './economy.js'
import { damage } from './buildings.js'

const KINDS = [['hamlet', 30, 80], ['village', 80, 200], ['market town', 200, 600], ['hill fort', 60, 160]]
const SPECIALITY = { grain: 'wheat fields', wood: 'timber', stone: 'quarries', iron: 'iron mines', fish: 'fisheries', wool: 'sheep runs', cloth: 'looms', potions: 'apothecaries' }
const ROADS = ['the north road', 'the river road', 'the high pass', 'the forest track', 'the old causeway']

export function makeRealm(w) {
  const n = 4
  const settlements = []
  for (let i = 0; i < n; i++) {
    const k = 'set' + i
    const [kind, lo, hi] = pick(w, k + 'kind', KINDS)
    const name = pick(w, k + 'a', PLACE_WORDS.pre) + pick(w, k + 'b', PLACE_WORDS.post)
    if (settlements.some((s) => s.name === name)) continue
    const goods = Object.keys(SPECIALITY)
    settlements.push({
      id: k, name, kind, population: between(w, k + 'pop', lo, hi), wealth: between(w, k + 'wealth', 20, 80), makes: pick(w, k + 'make', goods), needs: pick(w, k + 'need', goods),
      leader: makeLeader(w, k + 'lead'), attitude: between(w, k + 'att', -20, 40), road: ROADS[i % ROADS.length], distance: between(w, k + 'dist', 1, 4), danger: between(w, k + 'danger', 5, 30),
      status: 'standing', treaty: null, war: null, history: [],
    })
  }
  return { settlements, caravans: 0, wars: [] }
}
function makeLeader(w, key) {
  const sex = chance(w, key + 's', 0.5) ? 'f' : 'm'
  return { name: pick(w, key + 'f', FORENAMES[sex]) + ' ' + pick(w, key + 'l', SURNAMES), title: pick(w, key + 't', ['Reeve', 'Lady', 'Lord', 'Elder', 'Warden', 'Mayor']), temper: pick(w, key + 'tmp', ['generous', 'ambitious', 'cautious', 'proud', 'greedy', 'fair']), since: w.day }
}
const note = (s, w, text) => { s.history.unshift({ day: w.day, text }); if (s.history.length > 8) s.history.pop() }
const full = (s) => s.leader.title + ' ' + s.leader.name

export function realmDay(w) {
  const R = w.realm, g = w.economy.goods
  for (const s of R.settlements) {
    if (s.status === 'ruined') continue
    const k = 'realm' + w.day + s.id
    // Their own fortunes drift with harvests, wars and leadership.
    const fortune = (unit(w, k + 'fortune') - 0.48) * 4 - (s.war ? 3 : 0) + (s.leader.temper === 'greedy' ? -0.5 : 0) + (s.treaty ? 0.4 : 0)
    s.wealth = r1(clamp(s.wealth + fortune * 0.5))
    s.population = r0(Math.max(0, s.population * (1 + (s.wealth - 45) / 6000 + (s.war ? -0.004 : 0))))
    s.danger = r0(clamp(s.danger + (w.threat && w.day - w.threat.day < 5 ? 1 : -0.3), 0, 60))
    if (s.population < 25 && s.status === 'standing') {
      s.status = 'ruined'
      w.heroes.ruins.push({ id: 'ruin-' + s.id, name: 'the ruins of ' + s.name, depth: 2, danger: 3, explored: 0, lost: [] })
      chronicle(w, 'politics', s.name + ' is abandoned', 'The last families have left ' + s.name + '. Its houses stand empty on ' + s.road + ', and already adventurers talk of what was left behind.', { weight: 3 })
      continue
    }
    // Leadership changes.
    if (chance(w, k + 'succession', 0.008) || (s.wealth < 15 && chance(w, k + 'coup', 0.05))) {
      const old = full(s)
      s.leader = makeLeader(w, k + 'new')
      s.attitude = r0(clamp(s.attitude + between(w, k + 'shift', -25, 25), -100, 100))
      note(s, w, s.leader.name + ' replaced ' + old + '.')
      chronicle(w, 'politics', 'New ' + s.leader.title.toLowerCase() + ' in ' + s.name, (s.wealth < 15 ? 'Hungry and angry, the people of ' + s.name + ' drove out ' + old + '. ' : old + ' has stepped down. ') + full(s) + ' is ' + s.leader.temper + ', people say.', { weight: 1 })
    }
    // Trade: caravans carry what we have too much of and what we lack.
    if (s.attitude > -30 && chance(w, k + 'caravan', 0.18 + (s.treaty ? 0.1 : 0) - s.danger / 200 + (w.prosperUntil > w.day ? 0.12 : 0))) caravan(w, s, k)
    // Disputes grow out of our forest, fish and roads.
    const grievance = (w.ecology.forest < 40 && s.makes === 'wood' ? 4 : 0) + (w.ecology.fish < 35 && s.makes === 'fish' ? 4 : 0) + (s.leader.temper === 'ambitious' || s.leader.temper === 'proud' ? 1 : 0) - (s.treaty ? 2 : 0)
    s.attitude = r0(clamp(s.attitude - grievance * 0.4 + (s.attitude < 0 ? 0.2 : -0.1), -100, 100))
    if (!s.treaty && s.attitude > 45 && chance(w, k + 'treaty', 0.04)) {
      s.treaty = { day: w.day, kind: pick(w, k + 'tk', ['a trade pact', 'a pact of mutual aid', 'a shared road watch']) }
      chronicle(w, 'politics', 'A treaty with ' + s.name, w.name + '’s council and ' + full(s) + ' signed ' + s.treaty.kind + ' at the boundary stone.', { place: 'square' })
    }
    if (s.treaty && s.attitude < 0) { s.treaty = null; chronicle(w, 'politics', 'The pact with ' + s.name + ' is broken', full(s) + ' tore up the agreement.', {}) }
    if (s.attitude < -55 && s.wealth < 40 && chance(w, k + 'raid', 0.05)) raid(w, s, k)
  }
  // Neighbours fight neighbours over land and roads.
  const [a, b] = R.settlements.filter((s) => s.status === 'standing')
  if (a && b && !a.war && chance(w, 'war' + w.day, 0.004 + ((a.leader.temper === 'ambitious' || b.leader.temper === 'proud') ? 0.004 : 0))) {
    a.war = b.id; b.war = a.id
    R.wars.push({ a: a.id, b: b.id, start: w.day })
    chronicle(w, 'war', a.name + ' and ' + b.name + ' at war', 'A quarrel over ' + pick(w, 'cause' + w.day, ['grazing rights', 'a toll bridge', 'a murdered envoy', 'the river fords', 'an insult at a wedding']) + ' has become a war between ' + a.name + ' and ' + b.name + '. Refugees may come over ' + a.road + '.', { weight: 2 })
  }
  for (const war of R.wars.filter((x) => !x.end)) {
    const A = R.settlements.find((s) => s.id === war.a), B = R.settlements.find((s) => s.id === war.b)
    A.population = r0(A.population * 0.995); B.population = r0(B.population * 0.995)
    if (chance(w, 'refugee' + w.day, 0.05)) w.pendingSettlers = (w.pendingSettlers || 0) + 1
    if (w.day - war.start > 8 && chance(w, 'peace' + w.day, 0.06)) {
      war.end = w.day
      const winner = A.wealth > B.wealth ? A : B, loser = winner === A ? B : A
      winner.wealth = r1(clamp(winner.wealth + 10)); loser.wealth = r1(clamp(loser.wealth - 15))
      A.war = null; B.war = null
      note(winner, w, 'Won the war with ' + loser.name + '.'); note(loser, w, 'Lost the war with ' + winner.name + '.')
      chronicle(w, 'war', 'Peace between ' + A.name + ' and ' + B.name, 'After ' + (w.day - war.start) + ' days the fighting has stopped. ' + winner.name + ' kept the disputed land.', { weight: 1 })
    }
  }
}

function caravan(w, s, k) {
  const g = w.economy.goods, e = w.economy
  R_note(w)
  // Export our biggest surplus, import their speciality if it is dear here.
  const surplus = Object.entries(g).filter(([n, v]) => v.stock > Math.max(20, v.used * 8) && n !== 'meals').sort((a, b) => b[1].stock - a[1].stock)[0]
  const want = g[s.makes]
  let text = 'A caravan from ' + s.name + ' came over ' + s.road + '.'
  if (surplus) {
    const [n, v] = surplus, qty = r0(Math.min(v.stock * 0.3, 40)), value = r1(qty * v.price * (s.needs === n ? 1.3 : 0.9))
    v.stock = r1(v.stock - qty); e.market = r1(e.market + value * 0.6); e.treasury = r1(e.treasury + value * 0.4); e.ledger.exports += value
    text += ' They bought ' + qty + ' ' + GOODS[n].label.toLowerCase() + ' for ' + r0(value) + ' coins.'
    s.attitude = r0(clamp(s.attitude + 2, -100, 100))
  }
  if (want && want.price > GOODS[s.makes].base * 1.25) {
    const qty = r0(10 + s.wealth / 4), cost = r1(qty * GOODS[s.makes].base * 1.1)
    if (e.treasury > cost) { e.treasury = r1(e.treasury - cost); want.stock = r1(want.stock + qty); e.ledger.imports += cost; text += ' The council bought ' + qty + ' ' + GOODS[s.makes].label.toLowerCase() + '.' }
  }
  if (w.pendingSettlers > 0 || (w.migrateUntil > w.day && chance(w, k + 'settler', 0.5))) { w.pendingSettlers = Math.max(0, (w.pendingSettlers || 0) - 1); w.settlersArriving = (w.settlersArriving || 0) + 1; text += ' A family travelled with them, looking for a new home.' }
  // Roads are dangerous when creatures are about.
  if (chance(w, k + 'ambush', s.danger / 250)) {
    text += ' On the way home they were attacked on ' + s.road + ' and lost half the cargo.'
    s.attitude = r0(clamp(s.attitude - 3, -100, 100))
  }
  if (surplus || want) chronicle(w, 'trade', 'Caravan from ' + s.name, text, { place: 'square', weight: 0.6 })
}
const R_note = (w) => { w.realm.caravans++ }

function raid(w, s, k) {
  const guards = living(w).filter((p) => p.role === 'Guard' && !p.ill)
  const defence = guards.reduce((n, p) => n + p.skill / 20, 0) + (w.wardUntil > w.day ? 6 : 0) + (w.heroes.parties.filter((p) => p.status === 'resting').length * 3)
  const force = s.population / 30 + unit(w, k + 'force') * 4
  const target = pick(w, k + 'tgt', ['barn', 'store', 'bakery', 'shed'].map((id) => w.buildings[id]).filter(Boolean))
  if (defence > force) {
    for (const p of guards) { p.renown += 2; remember(w, p, 'Held the gate against raiders from ' + s.name + '.', { v: 1, i: 3, k: 'heroics' }) }
    chronicle(w, 'war', 'Raiders turned back', 'Riders from ' + s.name + ' tried to take ' + target.name + ' at dawn. The watch held the lane and sent them home bruised.', { people: guards.map((p) => p.id).slice(0, 3), place: target.id })
    s.attitude = r0(clamp(s.attitude - 5, -100, 100))
    return
  }
  damage(w, target, between(w, k + 'dmg', 15, 35), 'raiders from ' + s.name)
  const g = w.economy.goods
  const stolen = r0(g.grain.stock * 0.25)
  g.grain.stock = r1(g.grain.stock - stolen); s.wealth = r1(clamp(s.wealth + 5))
  for (const p of living(w)) { p.needs.safety = clamp(p.needs.safety - 20); if (p.fear === 'war') remember(w, p, 'Raiders from ' + s.name + ' came in the night.', { v: -2, i: 3, k: 'dread' }) }
  chronicle(w, 'war', s.name + ' raids ' + w.name, 'Riders from ' + s.name + ' broke into ' + target.name + ' and carried off ' + stolen + ' grain. ' + full(s) + ' denies everything.', { place: target.id, weight: 2 })
}
