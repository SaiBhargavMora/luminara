// Adventuring parties form, take contracts, explore ruins, fail, lose members,
// grow reputations and come home with stories and artifacts. They act on
// their own; the player only watches.
import { hash, unit, chance, pick, between, clamp, r0, r1 } from './rng.js'
import { chronicle } from './time.js'
import { living, first, ageOf, remember, makePerson, milestone, nudge } from './people.js'
import { FORENAMES, SURNAMES } from './lexicon.js'
import { HABITATS } from './creatures.js'

const CLASSES = { Warden: 'shield and spear', Arcanist: 'starlight and old words', Ranger: 'bow and tracking', Cleric: 'prayer and bandages', Rogue: 'locks and luck', Bard: 'songs and nerve' }
const COMPANY = ['The Lantern Oath', 'The Silver Thimbles', 'The Comet Riders', 'The Mossback Company', 'The Late Bell', 'The Ninefold', 'The Brass Owls', 'The Far Walkers', 'The Ember Hands', 'The Quiet Shield']
const MOTIVES = ['to pay off a family debt', 'to find a lost brother', 'for glory', 'to map the unmapped', 'for coin and nothing else', 'to atone for an old mistake', 'because a dream told them to', 'to see a dragon before they die']
const RUINS = [
  { id: 'circle', name: 'The Old Ruins', depth: 3, danger: 4 }, { id: 'shrine', name: 'the Mossy Shrine vaults', depth: 2, danger: 2 },
  { id: 'observatory', name: 'the drowned observatory', depth: 2, danger: 3 }, { id: 'caves', name: 'the deep caves under Fernwood', depth: 4, danger: 5 },
]
const ART_A = ['Lantern', 'Crown', 'Compass', 'Bell', 'Mirror', 'Spindle', 'Seed', 'Key', 'Astrolabe', 'Harp']
const ART_B = ['of the First Dawn', 'of Quiet Rain', 'of Nympha', 'of the Ninth Star', 'of Auralis', 'of Unspoken Names', 'of the Drowned King', 'of Solune', 'of Velora', 'of Small Mercies']
const POWERS = [['makes crops grow in poor soil', 'soil'], ['wards a house against fire', 'ward'], ['calls the rain', 'rain'], ['heals one wound a day', 'heal'], ['shows the way home', 'luck'], ['draws fish to the nets', 'fish']]

export function makeHeroes(w) {
  return { parties: [], contracts: [], artifacts: [], ruins: RUINS.map((r) => ({ ...r, explored: 0, lost: [] })), fallen: [] }
}
function makeHero(w, key, local) {
  const sex = chance(w, key + 'sex', 0.5) ? 'f' : 'm'
  const cls = pick(w, key + 'cls', Object.keys(CLASSES))
  if (local) return { id: 'L' + local.id, personId: local.id, name: local.name, cls, level: 1, xp: 0, health: 100, alive: true, renown: 0, motive: 'to prove themselves', origin: 'local' }
  return { id: key, name: pick(w, key + 'f', FORENAMES[sex]) + ' ' + pick(w, key + 's', SURNAMES), cls, level: between(w, key + 'lvl', 1, 3), xp: 0, health: 100, alive: true, renown: 0, motive: pick(w, key + 'why', MOTIVES), origin: 'wanderer' }
}

export function heroesDay(w) {
  const H = w.heroes
  // A new company arrives at the inn every so often.
  if (H.parties.filter((p) => p.status !== 'gone').length < 2 && chance(w, 'arrive' + w.day, 0.12)) {
    const id = 'party' + w.day
    const name = COMPANY.find((n) => !H.parties.some((p) => p.name === n)) || pick(w, id, COMPANY) + ' II'
    const members = [0, 1, 2].map((i) => makeHero(w, id + 'm' + i))
    // A restless local may sign on.
    const local = living(w).find((p) => p.intent.k === 'adventure' && ageOf(w, p) >= 18 && !p.villagerId)
    if (local) { members.push(makeHero(w, id + 'local', local)); local.away = true; milestone(w, local, 'Joined ' + name + '.'); chronicle(w, 'heroes', first(local) + ' joins ' + name, local.name + ' signed on with ' + name + ' at the Sleeping Comet. Their family watched from the door.', { people: [local.id], place: 'inn' }) }
    H.parties.push({ id, name, members, status: 'resting', until: w.day + 2, renown: 0, gold: 0, log: [], arrived: w.day })
    chronicle(w, 'heroes', name + ' arrive', name + ' took rooms at the Sleeping Comet: ' + members.map((m) => m.name.split(' ')[0] + ' the ' + m.cls.toLowerCase()).join(', ') + '.', { place: 'inn' })
  }
  for (const party of H.parties) {
    if (party.status === 'gone' || w.day < party.until) continue
    const alive = party.members.filter((m) => m.alive)
    if (!alive.length) { party.status = 'gone'; continue }
    party.power = r1(alive.reduce((n, m) => n + m.level * (m.health / 100), 0) + party.renown / 40)
    if (party.status === 'resting') {
      // Spend coin in town, then choose the next job: posted bounties first, then ruins.
      w.economy.market += party.gold * 0.3; party.gold = r0(party.gold * 0.7)
      for (const m of alive) m.health = Math.min(100, m.health + 30)
      const contract = H.contracts.find((c) => !c.taken && c.danger <= party.power * 2.2)
      const ruin = H.ruins.filter((r) => r.explored < r.depth).sort((a, b) => a.danger - b.danger)[0]
      if (contract) { contract.taken = party.id; party.status = 'quest'; party.job = { kind: 'hunt', contract: contract.id, title: contract.title, danger: contract.danger }; party.until = w.day + between(w, 'qd' + party.id + w.day, 2, 4) }
      else if (ruin && chance(w, 'go' + party.id + w.day, 0.6)) { party.status = 'quest'; party.job = { kind: 'delve', ruin: ruin.id, title: 'Explore ' + ruin.name, danger: ruin.danger + ruin.explored }; party.until = w.day + between(w, 'rd' + party.id + w.day, 3, 6) }
      else if (w.day - party.arrived > 12 && chance(w, 'leave' + party.id + w.day, 0.2)) { leave(w, party); continue }
      else { party.until = w.day + 1; continue }
      note(w, party, 'Set out: ' + party.job.title + '.')
    } else if (party.status === 'quest') resolve(w, party, alive)
  }
  // Missing parties may yet be found.
  for (const r of H.ruins) for (const lost of r.lost) if (!lost.found && w.day - lost.day > 6 && chance(w, 'found' + w.day + lost.name, 0.04)) {
    lost.found = w.day
    const party = H.parties.find((p) => p.id === lost.party)
    if (party) { party.status = 'resting'; party.until = w.day + 3; for (const m of party.members) if (m.alive) m.health = 30 }
    chronicle(w, 'heroes', lost.name + ' found alive', 'Shepherds found ' + lost.name + ' wandering out of ' + r.name + ' after ' + (w.day - lost.day) + ' days, thin and half-blind, with stories nobody believes.', { place: 'inn', weight: 2 })
  }
}

function resolve(w, party, alive) {
  const job = party.job, k = 'res' + party.id + w.day
  const luck = 0.6 + unit(w, k) * 0.9
  const score = (party.power * luck) / Math.max(1, job.danger)
  const H = w.heroes
  party.status = 'resting'; party.until = w.day + between(w, k + 'rest', 2, 4)
  if (job.kind === 'hunt') {
    const contract = H.contracts.find((c) => c.id === job.contract)
    const species = w.species.find((s) => s.id === contract?.species)
    const beast = species?.individuals.find((c) => c.id === contract.creature)
    H.contracts = H.contracts.filter((c) => c.id !== job.contract)
    if (score > 0.9 && beast) {
      const slay = species.mind === 'beast' || beast.wounds > 4
      if (slay) { beast.alive = false; species.population = Math.max(0, species.population - 1) } else { beast.wounds += 6; species.present = false; species.returnDay = w.day + between(w, k + 'ret', 20, 60) }
      reward(w, party, contract.reward, 12)
      chronicle(w, 'heroes', party.name + (slay ? ' slay ' : ' drive off ') + beast.name, party.name + ' tracked ' + beast.name + ' into ' + HABITATS[species.habitat] + ' and ' + (slay ? 'brought back its ' + species.anatomy.covering + ' as proof.' : 'drove it far beyond the hills.') + ' The council paid ' + contract.reward + ' coins.', { place: 'inn', weight: 2 })
    } else return failure(w, party, alive, beast ? beast.name + ' was too strong' : 'the trail went cold', k)
  } else {
    const ruin = H.ruins.find((r) => r.id === job.ruin)
    if (score > 0.85) {
      ruin.explored++
      reward(w, party, between(w, k + 'gold', 20, 60) * ruin.explored, 10)
      let found = ''
      if (chance(w, k + 'art', 0.35 + ruin.explored * 0.1)) {
        const [power, effect] = pick(w, k + 'pw', POWERS)
        const art = { id: 'a' + w.day + party.id, name: 'The ' + pick(w, k + 'aa', ART_A) + ' ' + pick(w, k + 'ab', ART_B), power, effect, from: ruin.name, by: party.name, day: w.day, keeper: 'library' }
        H.artifacts.push(art)
        found = ' They carried home ' + art.name + ', which ' + power + '. It now rests in the Starlit Archive.'
        if (effect === 'soil') w.ecology.soil = r1(clamp(w.ecology.soil + 10))
        if (effect === 'fish') w.ecology.fish = r1(clamp(w.ecology.fish + 10))
      }
      chronicle(w, 'heroes', party.name + ' return from ' + ruin.name, party.name + ' mapped another level of ' + ruin.name + (ruin.explored >= ruin.depth ? ', the deepest anyone has gone.' : '.') + found, { place: 'library', weight: found ? 2 : 1 })
    } else if (score < 0.35 && chance(w, k + 'lost', 0.35)) {
      party.status = 'missing'
      ruin.lost.push({ party: party.id, name: party.name, day: w.day })
      chronicle(w, 'heroes', party.name + ' have vanished', party.name + ' went down into ' + ruin.name + ' ' + (w.day - party.arrived) + ' days after arriving and have not come back. A lamp is kept burning in the inn window.', { place: 'inn', weight: 3 })
    } else return failure(w, party, alive, ruin.name + ' turned them back', k)
  }
}
function failure(w, party, alive, why, k) {
  const victim = alive[hash(w.seed, k + 'who') % alive.length]
  victim.health -= between(w, k + 'dmg', 20, 70)
  let text = party.name + ' came back empty-handed: ' + why + '.'
  if (victim.health <= 0) {
    victim.alive = false
    w.heroes.fallen.unshift({ name: victim.name, cls: victim.cls, party: party.name, day: w.day, cause: why }); if (w.heroes.fallen.length > 30) w.heroes.fallen.pop()
    text += ' ' + victim.name + ' did not come back at all.'
    if (victim.personId) {
      const p = w.people[victim.personId]
      if (p) for (const q of living(w)) if ((q.bonds[p.id]?.[0] || 0) > 30) remember(w, q, p.name + ' died with ' + party.name + '.', { with: [p.id], v: -2, i: 4, k: 'grief' })
    }
  } else text += ' ' + victim.name + ' is badly hurt.'
  party.renown = Math.max(0, party.renown - 3)
  note(w, party, text)
  chronicle(w, 'heroes', 'A hard road for ' + party.name, text, { place: 'inn', weight: victim.alive ? 1 : 2 })
}
function reward(w, party, gold, renown) {
  party.gold += gold; party.renown += renown
  w.economy.treasury = r1(w.economy.treasury - Math.min(w.economy.treasury * 0.5, gold * 0.4))
  for (const m of party.members) if (m.alive) { m.xp += 10; if (m.xp >= m.level * 20) { m.level++; m.xp = 0 }; m.renown += renown / 2
    if (m.personId && w.people[m.personId]) w.people[m.personId].renown += renown / 2 }
  note(w, party, 'Earned ' + gold + ' coins.')
  if (party.renown >= 60 && !party.legend) {
    party.legend = w.day
    w.monuments.push({ id: 'm' + party.id, kind: 'statue', name: 'Statue of ' + party.name, honours: party.name, day: w.day, place: 'square' })
    chronicle(w, 'legend', party.name + ' become legends', 'The village raised a statue to ' + party.name + ' on the square. Children play at being ' + party.members.filter((m) => m.alive).map((m) => m.name.split(' ')[0]).join(' and ') + '.', { place: 'square', weight: 3 })
  }
}
function leave(w, party) {
  party.status = 'gone'
  for (const m of party.members) if (m.personId && w.people[m.personId]) { const p = w.people[m.personId]; p.away = false; remember(w, p, 'Came home from the road with ' + party.name + '.', { v: 1, i: 3, k: 'heroics' }) }
  chronicle(w, 'heroes', party.name + ' move on', party.name + ' left for the high passes with ' + party.gold + ' coins and a promise to return.', { place: 'inn', weight: 0.5 })
}
function note(w, party, text) { party.log.unshift({ day: w.day, text }); if (party.log.length > 8) party.log.pop() }
