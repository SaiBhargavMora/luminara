// A procedural bestiary. Each world generates its own species from body plans,
// coverings, diets, minds and temperaments, then names notable individuals.
// Creatures have motives: hunger, territory, curiosity, migration, kinship.
// Only some of them ever trouble the village.
import { hash, unit, chance, pick, between, clamp, r0, r1, weighted } from './rng.js'
import { chronicle } from './time.js'
import { living, remember, first, nudge, ageOf } from './people.js'
import { damage } from './buildings.js'

const PLANS = {
  drake: { word: ['drake', 'wyrm', 'dragon'], legs: 4, wings: 2, size: [6, 14], covering: ['scales', 'plates'], archetype: 'dragon' },
  wyvern: { word: ['wyvern', 'skyrender'], legs: 2, wings: 2, size: [3, 7], covering: ['scales', 'leathery hide'], archetype: 'wyvern' },
  stag: { word: ['stag', 'hart', 'elk'], legs: 4, wings: 0, size: [2, 4], covering: ['fur', 'moss', 'bark'], archetype: 'guardian' },
  hound: { word: ['hound', 'wolf', 'stalker'], legs: 4, wings: 0, size: [1, 2], covering: ['fur', 'smoke'], archetype: 'beast' },
  serpent: { word: ['serpent', 'eel', 'naga'], legs: 0, wings: 0, size: [3, 9], covering: ['scales', 'pearl skin'], archetype: 'beast' },
  moth: { word: ['moth', 'lantern-wing', 'dusk-flitter'], legs: 6, wings: 4, size: [0.5, 2], covering: ['dust', 'feathers'], archetype: 'spirit' },
  burrower: { word: ['delver', 'mole-king', 'tunneler'], legs: 6, wings: 0, size: [1, 3], covering: ['chitin', 'stone'], archetype: 'underground' },
  colossus: { word: ['colossus', 'cairn-walker', 'old one'], legs: 2, wings: 0, size: [8, 20], covering: ['stone', 'roots'], archetype: 'ancient' },
  wisp: { word: ['wisp', 'shade', 'will-o’'], legs: 0, wings: 0, size: [0.3, 1], covering: ['light', 'mist'], archetype: 'spirit' },
  heron: { word: ['heron', 'stilt-walker', 'crane'], legs: 2, wings: 2, size: [1, 3], covering: ['feathers'], archetype: 'beast' },
}
const PREFIX = ['Ash', 'Bramble', 'Cinder', 'Dusk', 'Ember', 'Frost', 'Gloam', 'Hollow', 'Iron', 'Moon', 'Moss', 'Pale', 'Reed', 'Salt', 'Star', 'Thorn', 'Umber', 'Velvet', 'Willow', 'Brine']
const HABITATS = { woods: 'the Whispering Woods', hills: 'Fernwood Hills', lake: 'Starfall Lake', ruins: 'the Old Ruins', caves: 'the deep caves', sky: 'the high air', river: 'Silverstream' }
const DIETS = ['grazes on meadow grass', 'hunts deer', 'eats fish', 'eats sheep given half a chance', 'drinks moonlight', 'feeds on fallen stars', 'eats iron ore', 'eats old memories', 'eats fruit and honey']
const ABILITIES = ['breathes cold fire', 'walks unseen in fog', 'sings in a voice that calms storms', 'turns to stone by day', 'speaks in borrowed voices', 'glows when it is afraid', 'remembers every face', 'can heal wounded trees', 'calls the rain', 'tunnels through granite', 'sees in starlight']
const TEMPERS = ['shy', 'curious', 'territorial', 'peaceful', 'hostile', 'proud']
const SYL = ['Ar', 'Bel', 'Cor', 'Dra', 'Eth', 'Fal', 'Gor', 'Hal', 'Ith', 'Kel', 'Lir', 'Mor', 'Nym', 'Or', 'Quel', 'Ryn', 'Sar', 'Thal', 'Ul', 'Vey', 'Zir']
const END = ['ax', 'iel', 'oth', 'una', 'ar', 'is', 'ion', 'eth', 'ra', 'ok', 'yss', 'en']

export function makeBestiary(w) {
  const species = []
  const plans = Object.keys(PLANS)
  const want = ['drake', 'stag', 'wisp', 'burrower', ...[0, 1, 2, 3].map((i) => pick(w, 'plan' + i, plans))]
  for (const [i, plan] of want.entries()) {
    if (species.some((s) => s.plan === plan)) continue
    species.push(makeSpecies(w, 'sp' + i, plan))
  }
  // Rivalries: species sharing a habitat compete for it.
  for (const a of species) for (const b of species) if (a !== b && a.habitat === b.habitat && a.size > 1 && b.size > 1) a.rival = b.id
  return species
}
function makeSpecies(w, key, plan) {
  const P = PLANS[plan]
  const size = r1(P.size[0] + unit(w, key + 'size') * (P.size[1] - P.size[0]))
  const archetype = P.archetype
  const mind = archetype === 'dragon' || archetype === 'ancient' ? 'sapient' : archetype === 'spirit' || archetype === 'guardian' ? pick(w, key + 'mind', ['cunning', 'sapient']) : pick(w, key + 'mind', ['beast', 'beast', 'cunning'])
  const habitat = archetype === 'underground' ? 'caves' : archetype === 'wyvern' ? pick(w, key + 'hab', ['hills', 'sky']) : archetype === 'guardian' ? 'woods' : archetype === 'ancient' ? pick(w, key + 'hab', ['ruins', 'hills']) : plan === 'serpent' || plan === 'heron' ? pick(w, key + 'hab', ['lake', 'river']) : pick(w, key + 'hab', Object.keys(HABITATS))
  const temper = archetype === 'guardian' ? pick(w, key + 'tmp', ['peaceful', 'territorial', 'proud']) : pick(w, key + 'tmp', TEMPERS)
  const s = {
    id: key, plan, archetype, name: pick(w, key + 'pre', PREFIX) + ' ' + pick(w, key + 'word', P.word), size,
    anatomy: { legs: P.legs, wings: P.wings, covering: pick(w, key + 'cov', P.covering), eyes: pick(w, key + 'eyes', [2, 2, 2, 4, 6, 1]), tail: plan !== 'stag' && plan !== 'moth' },
    habitat, diet: pick(w, key + 'diet', DIETS), mind, temper, social: size > 6 ? 'solitary' : pick(w, key + 'soc', ['solitary', 'pairs', 'small herds', 'packs', 'great swarms']),
    activity: pick(w, key + 'act', ['by day', 'at dusk', 'by night']), abilities: [pick(w, key + 'ab1', ABILITIES), pick(w, key + 'ab2', ABILITIES)].filter((v, i, a) => a.indexOf(v) === i),
    migratory: chance(w, key + 'mig', 0.4), lifespan: r0(10 + size * 12 + unit(w, key + 'life') * 40),
    population: r0(size > 6 ? 1 + unit(w, key + 'pop') * 2 : 6 + unit(w, key + 'pop') * 30), present: true, trust: 0, rival: null,
  }
  s.legend = size > 6 || archetype === 'ancient'
  s.description = 'A ' + (size > 6 ? 'vast' : size > 2 ? 'large' : 'small') + ' ' + s.anatomy.covering + '-covered ' + PLANS[plan].word[0] + ' of ' + HABITATS[habitat] + ' that ' + s.diet + '. ' + cap(s.temper) + ', ' + s.mind + ', active ' + s.activity + '. It ' + s.abilities.join(' and ') + '.'
  s.individuals = []
  const named = s.legend ? 1 : 2
  for (let i = 0; i < named; i++) s.individuals.push(makeIndividual(w, s, key + 'ind' + i))
  if (s.legend && chance(w, key + 'away', 0.6)) { s.present = false; s.returnDay = between(w, key + 'ret', 30, 90) }
  return s
}
const cap = (x) => x[0].toUpperCase() + x.slice(1)
function makeIndividual(w, s, key) {
  const name = pick(w, key + 'a', SYL) + pick(w, key + 'b', END).toLowerCase() + (s.legend ? ' the ' + pick(w, key + 'ep', ['Old', 'Pale', 'Unbroken', 'Patient', 'Ever-Hungry', 'Ninefold', 'Last']) : '')
  return { id: key, name, age: r0(unit(w, key + 'age') * s.lifespan * 0.6), hunger: 30, wounds: 0, mood: pick(w, key + 'mood', ['restless', 'calm', 'wary']), deeds: [], friend: null, alive: true }
}

export function creaturesDay(w) {
  const wl = w.ecology.wildlife
  for (const s of w.species) {
    // Migration and returns.
    if (!s.present) {
      if (s.returnDay && w.day >= s.returnDay) {
        s.present = true; s.returns = (s.returns || 0) + 1
        const lead = s.individuals.find((i) => i.alive)
        chronicle(w, 'wilds', (lead ? lead.name : 'The ' + s.name) + (s.returns > 1 ? ' returns' : ' comes to the valley'), 'A ' + s.name + ' has been seen over ' + HABITATS[s.habitat] + '. ' + s.description + (s.returns > 1 ? ' The old ones remember the last time.' : ''), { place: s.habitat === 'woods' ? 'woodscamp' : 'gatetower', weight: s.legend ? 3 : 1 })
        for (const p of living(w)) if (p.fear === 'beasts') remember(w, p, 'They say the ' + s.name + ' is back.', { v: -1, i: 2, k: 'dread' })
      }
      continue
    }
    if (s.migratory && w.season === 3 && !s.legend && chance(w, 'migrate' + w.day + s.id, 0.15)) {
      s.present = false; s.returnDay = w.day + between(w, 'back' + w.day + s.id, 10, 16)
      chronicle(w, 'wilds', 'The ' + s.name + 's fly south', 'The ' + s.name + 's have left ' + HABITATS[s.habitat] + ' for the winter.', { weight: 0.5 })
      continue
    }
    if (s.legend && chance(w, 'leave' + w.day + s.id, 0.012)) { s.present = false; s.returnDay = w.day + between(w, 'ret' + w.day + s.id, 40, 120); continue }
    // Population follows food.
    const food = s.diet.includes('deer') ? wl.deer / 60 : s.diet.includes('fish') ? w.ecology.fish / 70 : s.diet.includes('grass') || s.diet.includes('fruit') ? w.ecology.forest / 70 : 1
    if (!s.legend) s.population = r0(clamp(s.population + s.population * 0.02 * (food - 0.8), 0, 120))
    if (!s.legend && s.population === 0) {
      s.present = false; s.extinct = w.day
      chronicle(w, 'wilds', 'The last ' + s.name, 'No one has seen a ' + s.name + ' in ' + HABITATS[s.habitat] + ' for many days. They may be gone from the valley for good.', { weight: 2 })
      continue
    }
    if (s.diet.includes('deer')) wl.deer = Math.round(Math.max(4, wl.deer * (1 - (s.legend ? 0.01 : Math.min(0.04, s.population * 0.0015)))) * 100) / 100
    for (const c of s.individuals) {
      if (!c.alive) continue
      c.hunger = r0(clamp(c.hunger + 6 - food * 5))
      c.age += 1 / 40
      behave(w, s, c)
    }
  }
  rivalries(w)
}

function behave(w, s, c) {
  const k = 'cr' + w.day + c.id
  const hostile = s.temper === 'hostile' || (s.temper === 'territorial' && w.ecology.forest < 50) || (c.hunger > 80 && s.mind === 'beast')
  const near = ['woods', 'hills', 'river'].includes(s.habitat) ? 0.08 : 0.03
  if (hostile && chance(w, k + 'raid', near + c.hunger / 1000 - (w.wardUntil > w.day ? 0.08 : 0))) return incursion(w, s, c)
  if (s.temper === 'curious' && chance(w, k + 'visit', 0.05)) {
    const p = pick(w, k + 'who', living(w))
    if (!p) return
    remember(w, p, 'Saw ' + c.name + ', a ' + s.name + ', watching from the trees. It did not run.', { v: 1, i: 2, k: 'wonder' })
    c.deeds.unshift({ day: w.day, text: 'Watched ' + p.name + ' at work.' })
    if (p.beliefs.includes('wild') && chance(w, k + 'friend', 0.4)) {
      c.friend = p.id; s.trust = clamp(s.trust + 10)
      p.renown += 2
      chronicle(w, 'wilds', first(p) + ' and the ' + s.name, p.name + ' left food out for ' + c.name + ', and the creature came back the next evening. ' + first(p) + ' believes every creature has its place.', { people: [p.id], place: 'woodscamp' })
    }
  }
  if (s.temper === 'peaceful' && s.archetype === 'guardian' && w.ecology.forest < 45 && chance(w, k + 'grieve', 0.08)) {
    w.ecology.forest = r1(clamp(w.ecology.forest + 2))
    chronicle(w, 'magic', c.name + ' tends the woods', 'Woodcutters found new saplings ringed around the stumps of the clearing, and tracks too large for any deer. ' + c.name + ' is mending the forest.', { place: 'woodscamp' })
  }
  if (c.wounds > 0) c.wounds = Math.max(0, c.wounds - 1)
  if (c.age > s.lifespan) { c.alive = false; chronicle(w, 'wilds', c.name + ' is dead', c.name + ', the old ' + s.name + ', has died of age in ' + HABITATS[s.habitat] + '.', { weight: s.legend ? 2 : 0.5 }) }
}

function incursion(w, s, c) {
  const k = 'inc' + w.day + c.id
  const guards = living(w).filter((p) => p.role === 'Guard' && !p.ill)
  const heroes = w.heroes.parties.filter((x) => x.status === 'resting')
  const defence = guards.reduce((n, p) => n + p.skill / 25, 0) + heroes.reduce((n, x) => n + x.power, 0) + (w.wardUntil > w.day ? 6 : 0)
  const threat = s.size * 1.2 + (c.hunger / 30) - c.wounds
  const target = pick(w, k + 'target', Object.values(w.buildings).filter((b) => b.kind !== 'site' && !b.project))
  c.hunger = 20
  if (defence > threat * (0.7 + unit(w, k + 'luck') * 0.8)) {
    c.wounds += 3
    const hero = guards[0] || null
    if (hero) { hero.renown += 4; remember(w, hero, 'Drove ' + c.name + ' back from ' + target.name + '.', { v: 1, i: 3, k: 'heroics' }) }
    chronicle(w, 'wilds', c.name + ' driven off', 'A ' + s.name + ' came for ' + target.name + ' ' + s.activity + ', but ' + (heroes.length ? heroes[0].name + ' and ' : '') + (guards.length ? 'the watch' : 'the villagers') + ' drove it back to ' + HABITATS[s.habitat] + '.', { people: hero ? [hero.id] : [], place: target.id })
    c.deeds.unshift({ day: w.day, text: 'Driven back from ' + target.name + '.' })
    return
  }
  damage(w, target, r0(10 + s.size * 4), 'the ' + s.name)
  const g = w.economy.goods
  const loss = s.diet.includes('sheep') ? 'wool' : s.diet.includes('iron') ? 'iron' : s.diet.includes('fish') ? 'fish' : 'grain'
  g[loss].stock = r1(g[loss].stock * 0.7)
  w.ecology.forest = r1(clamp(w.ecology.forest - s.size * 0.3))
  const victims = living(w).filter((p) => p.home === target.id || (p.role === 'Guard' && !p.ill))
  let hurt = null
  if (victims.length && chance(w, k + 'hurt', 0.4)) {
    hurt = pick(w, k + 'v', victims)
    if (w.protected?.[hurt.id] > w.day) { remember(w, hurt, 'Something unseen turned the claws aside. I should be dead.', { v: 2, i: 4, k: 'wonder' }); hurt = null }
    else { hurt.health = r0(clamp(hurt.health - 25 - s.size * 2)); remember(w, hurt, 'Was hurt when ' + c.name + ' tore into ' + target.name + '.', { v: -2, i: 4, k: 'dread' }) }
  }
  for (const p of living(w)) {
    p.needs.safety = clamp(p.needs.safety - (p.fear === 'beasts' ? 25 : 10))
    if (p.fear === 'beasts' || p.home === target.id) remember(w, p, c.name + ' attacked ' + target.name + '.', { v: -1, i: p.fear === 'beasts' ? 3 : 2, k: 'dread' })
  }
  c.deeds.unshift({ day: w.day, text: 'Attacked ' + target.name + '.' })
  w.threat = { species: s.id, creature: c.id, day: w.day }
  chronicle(w, 'disaster', c.name + ' attacks ' + target.name, 'The ' + s.name + ' came out of ' + HABITATS[s.habitat] + ' ' + s.activity + ' and tore into ' + target.name + '. ' + (hurt ? hurt.name + ' was badly hurt. ' : '') + 'The stores lost a third of their ' + loss + '.', { people: hurt ? [hurt.id] : [], place: target.id, weight: 2 })
  // The council posts a bounty: the hero parties take it from here.
  w.heroes.contracts.push({ id: 'k' + w.day + c.id, kind: 'hunt', species: s.id, creature: c.id, title: 'Drive off ' + c.name, reward: r0(30 + s.size * 10), posted: w.day, danger: r0(s.size * 1.5 + 2) })
}

function rivalries(w) {
  for (const a of w.species) {
    const b = w.species.find((x) => x.id === a.rival)
    if (!b || !a.present || !b.present || !chance(w, 'feud' + w.day + a.id, 0.02)) continue
    const win = a.size * (a.population || 1) ** 0.3 > b.size * (b.population || 1) ** 0.3 * (0.7 + unit(w, 'fw' + w.day + a.id) * 0.6) ? a : b
    const lose = win === a ? b : a
    lose.population = r0(Math.max(0, lose.population * 0.8))
    if (!lose.legend && lose.population < 3) { lose.habitat = pick(w, 'flee' + w.day + lose.id, Object.keys(HABITATS)); lose.rival = null; }
    w.ecology.forest = r1(clamp(w.ecology.forest - 1))
    w.feuds = w.feuds || {}
    w.feuds[a.id + ':' + b.id] = (w.feuds[a.id + ':' + b.id] || 0) + 1
    chronicle(w, 'wilds', 'Battle in ' + HABITATS[a.habitat], 'The ' + a.name + 's and the ' + b.name + 's fought over ' + HABITATS[a.habitat] + '. Broken trees mark where they met. The ' + win.name + 's held the ground.', { place: 'woodscamp' })
  }
}
export { HABITATS }
