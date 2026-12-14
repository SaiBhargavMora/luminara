// Residents: identity, family, personality, needs, skills, health, memories,
// relationships and the daily decisions that grow out of them.
import { hash, unit, chance, pick, between, clamp, r0, r1, weighted } from './rng.js'
import { FORENAMES, SURNAMES, ROLES, TRADES, TRAIT_WORDS, TRAIT_BIAS, FACETS, FEARS, DESIRES, BELIEFS, HOBBIES, DISEASES } from './lexicon.js'
import { YEAR, dayOf, chronicle, when } from './time.js'

const BELIEF_KEYS = Object.keys(BELIEFS)
const JOB_FEAR = { Guard: 'war', Woodcutter: 'beasts', Librarian: 'forgotten', Shopkeeper: 'poverty', Healer: 'sickness', Fisherman: 'storms', Smith: 'fire', Miner: 'dark' }
const JOB_DESIRE = { Smith: 'mastery', Mason: 'mastery', Builder: 'mastery', Librarian: 'knowledge', Alchemist: 'knowledge', Shopkeeper: 'wealth', 'Market trader': 'wealth', Stargazer: 'stars', Guard: 'renown', Child: 'adventure' }
const JOB_BELIEF = { Stargazer: 'stars', Alchemist: 'share', Librarian: 'guard', Woodcutter: 'wild', Guard: 'hunt', Shopkeeper: 'coin', Farmer: 'old', Mason: 'elders' }
const START_FEEL = { spouse: [72, 66, 40, 0], parent: [66, 60, 45, 0], child: [72, 56, 20, 0], sibling: [48, 45, 20, 8], friend: [38, 34, 20, 0], rival: [-25, -20, 15, 52] }

export const first = (p) => p.name.split(' ')[0]
export const ageOf = (w, p) => Math.floor((w.day - p.born) / YEAR)
export const living = (w) => Object.values(w.people)
export const byId = (w, id) => w.people[id]
export const adult = (w, p) => ageOf(w, p) >= 16

export function makePerson(w, { name, sex, role, home, household, age, villagerId, surname, parents = [] }) {
  const id = ++w.nextId
  const k = 'person' + id
  sex ??= chance(w, k + 'sex', 0.5) ? 'f' : 'm'
  surname ??= pick(w, k + 'sur', SURNAMES)
  if (!name) {
    const taken = new Set(living(w).map(first))
    const pool = FORENAMES[sex].filter((n) => !taken.has(n))
    name = pick(w, k + 'fore', pool.length ? pool : FORENAMES[sex]) + ' ' + surname
  }
  const trait = pick(w, k + 'trait', TRAIT_WORDS), bias = TRAIT_BIAS[trait] || {}
  const p = { id, name, sex, role, home, household, born: w.day - (age ?? 0) * YEAR - between(w, k + 'bday', 0, YEAR - 1), trait, parents: [...parents], children: [], partner: null }
  if (villagerId) p.villagerId = villagerId
  for (const [f] of FACETS) p[f] = r0(clamp(28 + unit(w, k + f) * 44 + (bias[f] || 0), 3, 97))
  p.fear = (chance(w, k + 'fj', 0.5) && JOB_FEAR[role]) || pick(w, k + 'fear', Object.keys(FEARS))
  p.desire = (chance(w, k + 'dj', 0.5) && JOB_DESIRE[role]) || pick(w, k + 'desire', Object.keys(DESIRES))
  const b1 = (chance(w, k + 'bj', 0.55) && JOB_BELIEF[role]) || pick(w, k + 'b1', BELIEF_KEYS)
  const b2 = pick(w, k + 'b2', BELIEF_KEYS)
  p.beliefs = BELIEFS[b2][1] === BELIEFS[b1][1] ? [b1] : [b1, b2]
  const years = Math.max(0, (age ?? 0) - 15)
  p.skill = r1(clamp(role === 'Child' ? 5 : 15 + Math.min(55, years * 1.5) + unit(w, k + 'skill') * 18, 1, 92))
  p.hobby = [pick(w, k + 'hobby', HOBBIES), r0(5 + unit(w, k + 'hob') * 35)]
  p.health = r0(clamp(97 - Math.max(0, (age ?? 0) - 45) * 0.8 - unit(w, k + 'hp') * 10, 30, 100))
  p.mood = 0
  p.needs = { food: 80, rest: 80, company: 60, safety: 80 }
  p.coins = role === 'Child' ? 0 : between(w, k + 'coins', 4, 30)
  p.renown = 0
  p.ill = null
  p.bonds = {}
  p.mem = []
  p.life = []
  p.intent = { k: 'routine', since: w.day }
  w.people[id] = p
  return p
}

// ---- feelings -------------------------------------------------------------
// Bond fields: affection, trust, respect, resentment, jealousy, times met, first met (day)
const F = { affection: 0, trust: 1, respect: 2, resentment: 3, jealousy: 4, met: 5 }
export function bond(w, a, b) {
  if (!a || !b || a.id === b.id) return null
  return (a.bonds[b.id] ??= [0, 0, 0, 0, 0, 0, w.day])
}
export const feeling = (a, b, field) => a?.bonds[b?.id]?.[F[field]] || 0
export function nudge(w, a, b, change) {
  const v = bond(w, a, b)
  if (!v) return
  for (const [k, d] of Object.entries(change)) {
    const i = F[k]
    v[i] = k === 'met' ? v[i] + d : r0(clamp(v[i] + d, i <= 2 ? -100 : 0, 100))
  }
}
export function tie(w, a, b, kind, back = kind) {
  for (const [x, y, t] of [[a, b, kind], [b, a, back]]) {
    const base = START_FEEL[t]
    const j = unit(w, 'tie' + x.id + ':' + y.id + t) * 16 - 8
    x.bonds[y.id] = [r0(base[0] + j), r0(base[1] + j / 2), base[2], base[3] ? r0(base[3] + j) : 0, 0, 3, w.day]
  }
}
export const kin = (a, b) => a.parents.includes(b.id) || b.parents.includes(a.id) || (a.parents.length && a.parents.some((x) => b.parents.includes(x)))
export function remember(w, p, text, { with: others = [], v = 0, i = 1, k = 'life' } = {}) {
  if (!p || p.mem[0]?.text === text) return
  if (text.length > 130) text = text.slice(0, text.lastIndexOf(' ', 126)) + '…'
  p.mem.unshift({ day: w.day, hour: w.hour % 24, k, text, with: others, v, i })
  if (p.mem.length > 10) {
    // The faintest memory fades first, never the strongest.
    let weakest = p.mem.length - 1
    for (let j = p.mem.length - 1; j > 2; j--) if (p.mem[j].i < p.mem[weakest].i) weakest = j
    p.mem.splice(weakest, 1)
  }
  p.mood = r1(clamp(p.mood + v * i * 4, -60, 60))
}
export function milestone(w, p, text) {
  p.life.push({ day: w.day, text })
  if (p.life.length > 12) p.life.splice(1, 1)
}
function shared(a, b) {
  let n = 0
  for (const x of a.beliefs) for (const y of b.beliefs) { if (x === y) n++; else if (BELIEFS[x][1] === BELIEFS[y][1]) n-- }
  return n
}
export function clash(a, b) {
  for (const x of a.beliefs) for (const y of b.beliefs) if (x !== y && BELIEFS[x][1] === BELIEFS[y][1]) return [x, y]
  return null
}

// ---- encounters -------------------------------------------------------------
// Where someone is at a given hour, following simple routines.
export function placeOf(w, p, hour) {
  const age = ageOf(w, p)
  if (hour < 7 || hour >= 22 || p.ill) return 'home:' + p.home
  if (hour >= 18) return ['inn', 'square', 'home:' + p.home][hash(w.seed, w.day + 'eve' + p.id) % 3]
  if (age < 16) return hour < 13 ? 'library' : 'square'
  return ROLES[p.role]?.[0] || 'square'
}
const WARM = ['shared a joke about the council', 'swapped recipes', 'talked about the harvest until the lamps were lit', 'traded stories about the old ruins',
  'sang the river song together', 'mended a fence side by side', 'shared a pot of nettle tea', 'watched the aurora from the bridge', 'argued happily about which planet is brightest']
const SUBJECT = { sky: 'what the planets mean', magic: 'who may learn magic', wild: 'the creatures in the woods', coin: 'an unpaid debt', order: 'the council', change: 'the new houses' }
const placeName = (w, at) => at.startsWith('home:') ? 'at home' : at === 'square' ? 'on the square' : 'at ' + (w.buildings[at]?.name || 'the ' + at)

export function encounters(w, hour) {
  const groups = {}
  for (const p of living(w)) {
    if (p.away) continue
    const at = placeOf(w, p, hour)
    ;(groups[at] ??= []).push(p)
  }
  const key = w.day + ':' + hour
  for (const [at, here] of Object.entries(groups)) {
    if (here.length < 2) continue
    const talks = Math.min(here.length - 1, 1 + (hash(w.seed, key + at) % 3))
    for (let n = 0; n < talks; n++) {
      const a = here[hash(w.seed, key + at + 'a' + n) % here.length]
      if (unit(w, key + a.id + 'mood') * 100 > 40 + a.e * 0.7) continue
      // People seek out those they like, and sometimes the ones they resent.
      let b = null, best = -1e9
      for (const q of here) {
        if (q === a) continue
        const v = a.bonds[q.id]
        const pull = (v ? v[0] * 0.5 + v[3] * 0.25 : 8) + unit(w, key + a.id + '>' + q.id) * 40 + (a.intent.target === q.id ? 40 : 0)
        if (pull > best) { best = pull; b = q }
      }
      meet(w, a, b, at, key)
    }
  }
}
function meet(w, a, b, at, key) {
  const va = bond(w, a, b), vb = bond(w, b, a)
  const warmth = (a.a + b.a) / 2 + shared(a, b) * 12 + (va[0] + vb[0]) * 0.2 - (va[3] + vb[3]) * 0.35 + (a.mood + b.mood) * 0.2 - (a.n + b.n) * 0.12
  const roll = unit(w, key + a.id + '*' + b.id) * 100
  const firstMeeting = !va[5]
  if (roll < warmth) {
    const lift = (2 + b.e / 50) * (1 - Math.max(0, va[0]) / 110)
    nudge(w, a, b, { affection: lift, trust: 1.2, met: 1, resentment: -1.5 })
    nudge(w, b, a, { affection: lift, trust: 1.2, met: 1, resentment: -1.5 })
    a.needs.company = clamp(a.needs.company + 8); b.needs.company = clamp(b.needs.company + 8)
    if (firstMeeting || (va[0] > 49 && va[0] < 53) || chance(w, key + 'note' + a.id, 0.05)) {
      const text = (firstMeeting ? 'Got to know ' : 'With ') + b.name + ' ' + placeName(w, at) + ': ' + pick(w, key + 'topic' + a.id, WARM) + '.'
      remember(w, a, text, { with: [b.id], v: 1, k: 'talk' })
      remember(w, b, text.replace(b.name, a.name), { with: [a.id], v: 1, k: 'talk' })
    }
  } else if (roll > warmth + 38) {
    const c = clash(a, b)
    const subject = c ? SUBJECT[BELIEFS[c[0]][1]] : pick(w, key + 'sub' + a.id, ['a borrowed ladder', 'the price of bread', 'a game of stones', 'whose turn it was at the well', 'a wandering goat'])
    const sting = 4 + a.n / 20
    nudge(w, a, b, { resentment: sting, affection: -2, trust: -1, met: 1 })
    nudge(w, b, a, { resentment: sting * (b.a > 60 ? 0.5 : 1), affection: -2, met: 1 })
    const text = pick(w, key + 'cold' + a.id, ['Argued about ', 'Traded sharp words over ', 'Fell out over ']) + subject + ' with ' + b.name + '.'
    remember(w, a, text, { with: [b.id], v: -1, i: 2, k: 'quarrel' })
    remember(w, b, text.replace(b.name, a.name), { with: [a.id], v: -1, i: 2, k: 'quarrel' })
  } else { nudge(w, a, b, { met: 1, affection: 0.5 }); nudge(w, b, a, { met: 1, affection: 0.5 }); a.needs.company = clamp(a.needs.company + 4); b.needs.company = clamp(b.needs.company + 4) }
  // A partner may notice fondness given elsewhere.
  const partner = w.people[b.partner]
  if (partner && partner !== a && va[0] > 45 && !kin(a, b)) nudge(w, partner, a, { jealousy: partner.n / 40 })
}

// ---- intentions -------------------------------------------------------------
export const INTENTS = {
  routine: (w, p) => routineWords(p),
  rest: (w, p) => p.ill ? 'Abed with ' + p.ill.name : 'Resting to get strength back',
  scrape: () => 'Counting every coin for tomorrow’s bread',
  mourn: (w, p) => 'Missing ' + p.grief.name.split(' ')[0],
  court: (w, p, o) => 'Finding reasons to pass ' + first(o) + '’s door',
  propose: (w, p, o) => 'Working up the courage to ask ' + first(o) + ' to marry',
  avoid: (w, p, o) => 'Keeping out of ' + first(o) + '’s way',
  scheme: (w, p, o) => 'Quietly turning neighbours against ' + first(o),
  mend: (w, p, o) => 'Looking for a way to make peace with ' + first(o),
  comfort: (w, p, o) => 'Bringing broth to ' + first(o),
  confide: (w, p, o) => 'Confiding in ' + first(o),
  company: () => 'Looking for company at the Sleeping Comet',
  master: (w, p) => 'Practising ' + (ROLES[p.role]?.[2] || 'a craft').toLowerCase() + ' late into the evening',
  wander: () => 'Listening to travellers’ tales at the inn',
  pray: () => 'Leaving candles at the Mossy Shrine',
  guard: (w, p, o) => 'Watching ' + first(o) + ' with narrowed eyes',
  save: () => 'Saving every coin for a home of their own',
  leave: () => 'Thinking about leaving the valley',
  adventure: () => 'Asking adventurers if they need another hand',
}
const routineWords = (p) => ({ Child: 'Running errands and getting into mischief', Elder: 'Telling stories to anyone who will listen' }[p.role] || 'Going about the day as a ' + p.role.toLowerCase())
export const describeIntent = (w, p) => {
  const o = w.people[p.intent.target]
  return p.intent.target && !o ? routineWords(p) : (INTENTS[p.intent.k] || INTENTS.routine)(w, p, o)
}

export function decide(w) {
  const d = w.day
  for (const p of living(w)) {
    const opts = [['routine', null, 20]]
    const add = (k, o, score) => opts.push([k, o?.id ?? null, score + unit(w, d + k + p.id) * 8])
    const grown = adult(w, p)
    if (p.ill || p.health < 40) add('rest', null, 90 - p.health * 0.5)
    if (grown && (p.needs.food < 30 || p.coins < 2)) add('scrape', null, 70 - p.coins * 2 + (p.fear === 'poverty' ? 15 : 0))
    if (p.grief) add('mourn', null, 30 + p.grief.depth * 0.4)
    const frightened = p.mem.slice(0, 4).some((m) => m.k === 'dread' && d - m.day < 3)
    if (frightened && p.beliefs.includes('stars')) add('pray', null, 40 + p.n * 0.3)
    if (p.needs.company < 30) add('company', null, 30 + p.e * 0.3 + (p.fear === 'loneliness' ? 20 : 0))
    if (p.desire === 'mastery' && p.skill < 90 && grown) add('master', null, 22 + p.c * 0.2)
    if ((p.desire === 'adventure' || p.desire === 'renown') && grown && ageOf(w, p) < 40) add('adventure', null, 14 + p.o * 0.15 + (w.heroes?.parties.some((x) => x.status === 'resting') ? 10 : 0))
    if (grown && !p.partner && w.households[p.household]?.members.length > 3 && ageOf(w, p) > 20) add('save', null, 18 + p.c * 0.15)
    if (grown && p.mood < -30 && p.needs.safety < 30) add('leave', null, 30 - p.mood * 0.3)
    for (const [id, v] of Object.entries(p.bonds)) {
      const o = w.people[id]
      if (!o) continue
      const [aff, trust, , res, jeal] = v
      const free = !p.partner && !o.partner && grown && adult(w, o) && !kin(p, o)
      if (free && aff > 55 && feeling(o, p, 'affection') > 30) add(aff > 75 && feeling(o, p, 'affection') > 60 ? 'propose' : 'court', o, aff * 0.7 + (['love', 'family', 'belonging'].includes(p.desire) ? 15 : 0))
      if (res > 45 && p.a >= 55) add('mend', o, res * 0.5 + p.a * 0.2)
      if (res > 45 && p.a < 55 && p.a >= 35) add('avoid', o, res * 0.6)
      if (res > 55 && p.a < 35) add('scheme', o, res * 0.7 - p.c * 0.1)
      if (jeal > 35) add('guard', o, jeal * 0.9)
      if (aff > 40 && (o.ill || o.grief) && p.a > 50) add('comfort', o, 30 + aff * 0.4)
      if (trust > 50 && p.mood < -10) add('confide', o, 25 + trust * 0.3 - p.mood * 0.3)
    }
    opts.sort((x, y) => y[2] - x[2])
    const [k, target] = opts[0]
    if (p.intent.k !== k || p.intent.target !== target) {
      // People rarely drop an intention after a single day.
      if (p.intent.k !== 'routine' && d - p.intent.since < 2 && opts.some((o) => o[0] === p.intent.k && o[1] === p.intent.target)) { act(w, p, w.people[p.intent.target]); continue }
      p.intent = { k, target, since: d }
    }
    act(w, p, w.people[target])
  }
}
// The consequences of each intention, once a day.
function act(w, p, o) {
  const k = p.intent.k, d = w.day
  if (k === 'court' && o) {
    nudge(w, o, p, { affection: 2 + p.e / 40 })
  } else if (k === 'propose' && o) {
    const yes = feeling(o, p, 'affection') > 55 && feeling(o, p, 'trust') > 30
    if (chance(w, 'ask' + d + p.id, 0.35)) {
      if (yes) marry(w, p, o)
      else {
        nudge(w, p, o, { affection: -10 }); p.mood = r1(clamp(p.mood - 15, -60, 60))
        remember(w, p, 'Asked ' + o.name + ' to marry, and was gently refused.', { with: [o.id], v: -1, i: 3, k: 'love' })
        remember(w, o, p.name + ' asked to marry. I said no.', { with: [p.id], v: -1, i: 2, k: 'love' })
        p.intent = { k: 'routine', since: d }
      }
    }
  } else if (k === 'mend' && o) {
    nudge(w, p, o, { resentment: -4 })
    if (chance(w, 'mend' + d + p.id, 0.35)) {
      nudge(w, o, p, { resentment: -10, trust: 4 })
      remember(w, p, 'Offered ' + o.name + ' an olive branch.', { with: [o.id], v: 1, i: 2, k: 'peace' })
      remember(w, o, p.name + ' came to make amends.', { with: [p.id], v: 1, i: 2, k: 'peace' })
    }
  } else if (k === 'avoid' && o) nudge(w, p, o, { resentment: -1.5 })
  else if (k === 'scheme' && o) {
    // A rumour reaches someone the schemer trusts and colours their view of the target.
    const ears = Object.entries(p.bonds).filter(([id, v]) => v[1] > 20 && Number(id) !== o.id && w.people[id])
    if (ears.length && chance(w, 'rumour' + d + p.id, 0.55)) {
      const listener = w.people[ears[hash(w.seed, 'ear' + d + p.id) % ears.length][0]]
      nudge(w, listener, o, { trust: -6, affection: -3 })
      p.rumours = (p.rumours || 0) + 1
      w.stats.rumours++
      remember(w, listener, 'Heard from ' + first(p) + ' that ' + o.name + ' can’t be trusted.', { with: [o.id, p.id], v: -1, k: 'rumour' })
      if (chance(w, 'found' + d + o.id, 0.15)) {
        nudge(w, o, p, { resentment: 12, trust: -15 })
        remember(w, o, 'Learned that ' + p.name + ' has been spreading stories.', { with: [p.id], v: -1, i: 3, k: 'quarrel' })
        p.exposed = d
      }
    }
  } else if (k === 'comfort' && o) {
    nudge(w, o, p, { affection: 3, trust: 3 })
    if (o.ill) o.health = r0(clamp(o.health + 2))
    if (o.grief) o.mood = r1(clamp(o.mood + 6, -60, 60))
    if (chance(w, 'broth' + d + p.id, 0.3)) remember(w, o, p.name + ' looked in with a warm bowl.', { with: [p.id], v: 1, k: 'care' })
  } else if (k === 'confide' && o) {
    nudge(w, p, o, { trust: 3, affection: 2 }); nudge(w, o, p, { trust: 2, affection: 2 })
    p.mood = r1(clamp(p.mood + 8, -60, 60))
  } else if (k === 'pray') p.mood = r1(clamp(p.mood + 5, -60, 60))
  else if (k === 'guard' && o) nudge(w, p, o, { resentment: 1.5 })
  else if (k === 'leave' && chance(w, 'go' + d + p.id, 0.15)) emigrate(w, p)
}

// ---- life events ------------------------------------------------------------
export function marry(w, a, b) {
  a.partner = b.id; b.partner = a.id
  nudge(w, a, b, { affection: 10, trust: 10 }); nudge(w, b, a, { affection: 10, trust: 10 })
  // The couple sets up together: in the larger household, or a new one if one is free.
  const ha = w.households[a.household], hb = w.households[b.household]
  const into = (ha?.members.length || 0) <= (hb?.members.length || 0) ? ha : hb
  const from = into === ha ? hb : ha
  if (from && into && from !== into) moveHousehold(w, into === ha ? b : a, into)
  for (const x of [a, b]) {
    const o = x === a ? b : a
    milestone(w, x, 'Married ' + o.name + '.')
    remember(w, x, 'Married ' + o.name + ' under the lanterns on the square.', { with: [o.id], v: 2, i: 4, k: 'love' })
    x.intent = { k: 'routine', since: w.day }
  }
  for (const p of living(w)) if (p !== a && p !== b && (feeling(p, a, 'affection') > 60 || feeling(p, b, 'affection') > 60)) p.mood = r1(clamp(p.mood + 4, -60, 60))
  chronicle(w, 'love', 'A wedding on the square', a.name + ' and ' + b.name + ' were married beneath the lanterns. Half the village danced until the planets set.', { people: [a.id, b.id], place: 'square' })
}
export function moveHousehold(w, p, h) {
  const old = w.households[p.household]
  if (old) { old.members = old.members.filter((id) => id !== p.id); if (!old.members.length) dissolve(w, old) }
  h.members.push(p.id); p.household = h.id; p.home = h.home
}
function dissolve(w, h) {
  if (w.buildings[h.home]?.households) w.buildings[h.home].households = w.buildings[h.home].households.filter((x) => x !== h.id)
  delete w.households[h.id]
}
export function birth(w, mother, father) {
  const h = w.households[mother.household]
  const surname = (father || mother).name.split(' ').slice(1).join(' ')
  const child = makePerson(w, { role: 'Child', home: mother.home, household: h.id, age: 0, surname, parents: [mother.id, father?.id].filter(Boolean) })
  child.born = w.day
  h.members.push(child.id)
  for (const parent of [mother, father].filter(Boolean)) {
    parent.children.push(child.id)
    tie(w, parent, child, 'child', 'parent')
    milestone(w, parent, 'Welcomed ' + first(child) + '.')
    remember(w, parent, 'Held little ' + first(child) + ' for the first time.', { with: [child.id], v: 2, i: 4, k: 'family' })
  }
  for (const sib of mother.children.map((id) => w.people[id]).filter((s) => s && s !== child)) tie(w, sib, child, 'sibling')
  milestone(w, child, 'Born in ' + w.name + '.')
  chronicle(w, 'family', 'A new arrival', first(mother) + (father ? ' and ' + first(father) : '') + ' welcomed little ' + first(child) + '. Neighbours left a knitted blanket by the door.', { people: [mother.id, father?.id, child.id].filter(Boolean), place: mother.home })
  return child
}
export function die(w, p, cause) {
  const age = ageOf(w, p)
  if (p.ill && w.illness) w.illness.deaths++
  w.dead.unshift({ id: p.id, name: p.name, born: p.born, died: w.day, age, role: p.role, cause, renown: p.renown, children: p.children.length })
  if (w.dead.length > 160) w.dead.pop()
  const partner = w.people[p.partner]
  if (partner) partner.partner = null
  for (const q of living(w)) {
    const v = q.bonds[p.id]
    if (v && v[0] > 25) {
      remember(w, q, p.name + ' is gone (' + cause + '). ' + (v[0] > 60 ? 'Nothing feels the same.' : 'The village is smaller now.'), { with: [p.id], v: -2, i: v[0] > 60 ? 4 : 2, k: 'grief' })
      q.grief = { name: p.name, id: p.id, since: w.day, depth: v[0] }
    }
    delete q.bonds[p.id]
  }
  const h = w.households[p.household]
  if (h) { h.members = h.members.filter((id) => id !== p.id); if (h.members.length) { const heir = w.people[h.members[0]]; heir.coins += p.coins } else dissolve(w, h) }
  delete w.people[p.id]
  chronicle(w, 'loss', p.name + ' has died', p.name + ', ' + p.role.toLowerCase() + ', died ' + cause + ' at ' + age + '.' + (p.renown > 30 ? ' The whole valley mourns.' : ''), { people: [p.id], names: [p.name], place: p.home })
}
export function emigrate(w, p) {
  const dest = w.realm?.settlements?.length ? pick(w, 'dest' + w.day + p.id, w.realm.settlements).name : 'the lowlands'
  w.emigrants.unshift({ id: p.id, name: p.name, day: w.day, to: dest })
  if (w.emigrants.length > 40) w.emigrants.pop()
  if (p.villagerId) return // the hand-drawn villagers stay; their unhappiness shows in other ways
  for (const q of living(w)) {
    const v = q.bonds[p.id]
    if (v && v[0] > 40) remember(w, q, p.name + ' left for ' + dest + '. We promised to write.', { with: [p.id], v: -1, i: 2, k: 'grief' })
    delete q.bonds[p.id]
  }
  const partner = w.people[p.partner]
  if (partner) partner.partner = null
  const h = w.households[p.household]
  if (h) { h.members = h.members.filter((id) => id !== p.id); if (!h.members.length) dissolve(w, h) }
  delete w.people[p.id]
  chronicle(w, 'society', p.name + ' leaves the valley', p.name + ' packed a cart and set off for ' + dest + '. ' + (p.coins < 3 ? 'There was no work worth staying for.' : 'Some say it was a broken heart.'), { names: [p.name], place: 'square' })
}

// ---- body and mind, once a day -------------------------------------------------
export function dailyBody(w) {
  const winter = w.season === 3
  const healers = living(w).filter((p) => p.role === 'Healer' || p.role === 'Alchemist')
  const care = healers.reduce((n, p) => n + p.skill, 0) / 100
  for (const p of living(w)) {
    const age = ageOf(w, p)
    // Ageing: roles change with life stage.
    if (p.role === 'Child' && age >= 16) {
      const role = chooseTrade(w, p)
      p.role = role
      milestone(w, p, 'Came of age and became a ' + role.toLowerCase() + '.')
      chronicle(w, 'society', first(p) + ' comes of age', p.name + ' is sixteen and has taken up work as a ' + role.toLowerCase() + '.', { people: [p.id], place: ROLES[role][0] })
    }
    if (age >= 70 && p.role !== 'Elder' && !p.villagerId && chance(w, 'retire' + w.day + p.id, 0.1)) {
      milestone(w, p, 'Retired after a life as a ' + p.role.toLowerCase() + '.'); p.role = 'Elder'
    }
    const drift = (p.needs.food < 25 ? -2 : 1.2) - Math.max(0, age - 60) * 0.06 + (p.ill ? -p.ill.severity : 0) + (p.intent.k === 'rest' ? 2 : 0)
    p.health = r0(clamp(p.health + drift, 0, 100 - Math.max(0, age - 50) * 0.7))
    p.mood = r1(p.mood * 0.85 + (p.needs.food < 30 ? -3 : 0) + (p.needs.safety < 30 ? -2 : 0))
    if (p.grief && w.day - p.grief.since > 6 + p.grief.depth / 10) delete p.grief
    if (p.ill) {
      p.ill.days++
      if (chance(w, 'mend' + w.day + p.id, 0.12 + care * 0.06 + p.health / 400 + p.ill.days * 0.03)) {
        remember(w, p, 'Recovered from ' + p.ill.name + '.', { v: 1, k: 'health' }); p.ill = null
      }
    }
    // Death comes for the very old and the very sick. The 14 villagers are
    // spared so the explorable village keeps its faces; their families are not.
    const frailty = Math.max(0, age - 68) * 0.004 + (p.health < 10 ? (age < 16 ? 0.02 : 0.05) : 0)
    if (!p.villagerId && frailty && chance(w, 'death' + w.day + p.id, frailty)) die(w, p, p.ill ? 'of ' + p.ill.name : p.needs.food < 25 ? 'of hunger' : p.health < 12 ? 'after a long decline' : 'peacefully in their sleep')
  }
  // Skills grow with practice.
  for (const p of living(w)) {
    if (p.ill || p.role === 'Child') continue
    const before = p.skill
    p.skill = r1(clamp(p.skill + ((100 - p.skill) / 100) * (0.05 + p.c / 900 + (p.intent.k === 'master' ? 0.12 : 0) + (ageOf(w, p) < 30 ? 0.04 : 0))))
    if (before < 90 && p.skill >= 90) {
      milestone(w, p, 'Became a master of ' + (ROLES[p.role]?.[2] || 'their craft').toLowerCase() + '.')
      p.renown += 15
      chronicle(w, 'achievement', 'A master ' + p.role.toLowerCase(), p.name + ' has mastered ' + (ROLES[p.role]?.[2] || 'the craft').toLowerCase() + '. People walk from other villages to watch.', { people: [p.id], place: ROLES[p.role]?.[0] })
    }
    if (chance(w, 'hobby' + w.day + p.id, 0.3)) p.hobby[1] = r0(clamp(p.hobby[1] + 1))
  }
  // Partners notice where each other's fondness goes.
  for (const x of living(w)) {
    const y = w.people[x.partner]
    if (!y) continue
    for (const [id, v] of Object.entries(y.bonds)) {
      const c = w.people[id]
      if (!c || c === x || v[0] < 55 || kin(y, c) || kin(x, c)) continue
      const seen = x.home === c.home || ROLES[x.role]?.[0] === ROLES[c.role]?.[0] || chance(w, 'notice' + w.day + x.id + ':' + c.id, 0.35)
      if (seen) nudge(w, x, c, { jealousy: ((v[0] - 50) / 8) * (0.4 + x.n / 100) })
    }
  }
  // Families grow when there is food, room and love.
  for (const p of living(w)) {
    const q = w.people[p.partner]
    if (!q || p.sex !== 'f' || ageOf(w, p) > 44 || ageOf(w, p) < 18) continue
    const h = w.households[p.household]
    const room = (w.buildings[h?.home]?.capacity || 4) + 2 > (h?.members.length || 9)
    const fed = w.economy.goods.grain.stock + w.economy.goods.bread.stock > living(w).length * 2
    if (room && fed && chance(w, 'baby' + w.day + p.id, 0.012 + (p.desire === 'family' ? 0.01 : 0))) birth(w, p, q)
  }
  // Bonds fade toward their natural level, and minds hold only so many people.
  for (const p of living(w)) {
    for (const [id, v] of Object.entries(p.bonds)) {
      const q = w.people[id]
      const floor = q && (q.id === p.partner || kin(p, q)) ? 60 : 0
      if (v[0] > floor) v[0] = r0(v[0] - (v[0] - floor) * 0.01)
      v[3] = r0(v[3] * 0.97); v[4] = r0(v[4] * 0.95)
      if (!q) delete p.bonds[id]
    }
    const ids = Object.keys(p.bonds)
    if (ids.length > 18) {
      const weight = (v) => Math.abs(v[0]) + v[3] + v[4] * 2 + Math.min(30, v[5])
      ids.sort((a, b) => weight(p.bonds[b]) - weight(p.bonds[a]))
      for (const id of ids.slice(18)) if (Number(id) !== p.partner && !kin(p, w.people[id])) delete p.bonds[id]
    }
  }
  contagion(w, winter, care)
}
function chooseTrade(w, p) {
  const counts = {}
  for (const q of living(w)) counts[q.role] = (counts[q.role] || 0) + 1
  const short = w.economy?.shortage || []
  return weighted(w, 'trade' + p.id, TRADES.map((r) => [r, 10 / (1 + (counts[r] || 0)) + (short.includes(r) ? 20 : 0) + (r === 'Builder' && w.housingDemand > 0 ? 10 : 0)])) || 'Farmer'
}

// Illness spreads through homes and workplaces. Healers slow it.
function contagion(w, winter, care) {
  const sick = living(w).filter((p) => p.ill)
  const hungry = w.economy.goods.grain.stock + w.economy.goods.bread.stock < living(w).length
  if (!w.illness && !sick.length) {
    const risk = (winter ? 0.04 : 0.01) + (hungry ? 0.05 : 0) + (w.ecology.pollution > 40 ? 0.04 : 0) + (w.curse > w.day ? 0.08 : 0)
    if (chance(w, 'outbreak' + w.day, risk)) {
      const [name, sign] = DISEASES[hash(w.seed, 'disease' + w.day) % DISEASES.length]
      const all = living(w), host = all[hash(w.seed, 'patient' + w.day) % all.length]
      w.illness = { name, sign, since: w.day, first: host.id, firstName: host.name, cases: 0, deaths: 0, cause: w.curse > w.day ? 'curse' : hungry ? 'hunger' : w.ecology.pollution > 40 ? 'water' : winter ? 'winter' : 'unknown' }
      infect(w, host)
    }
  } else if (w.illness) {
    for (const p of sick) for (const q of living(w)) {
      if (q.ill || q === p) continue
      const close = q.home === p.home ? 0.22 : placeOf(w, q, 10) === placeOf(w, p, 10) ? 0.08 : 0
      if (close && chance(w, 'spread' + w.day + p.id + ':' + q.id, (close * (1.4 - q.health / 100)) / (1 + care * 0.35))) infect(w, q)
    }
    if (!living(w).some((p) => p.ill)) {
      w.illnessLog.unshift({ ...w.illness, ended: w.day })
      if (w.illnessLog.length > 8) w.illnessLog.pop()
      if (w.illness.cases >= 2) chronicle(w, 'health', w.illness.name[0].toUpperCase() + w.illness.name.slice(1) + ' has passed', w.illness.cases + ' fell ill' + (w.illness.deaths ? ' and ' + w.illness.deaths + ' died' : ', and every one of them recovered') + '.', { place: 'potion' })
      w.illness = null
    }
  }
}
function infect(w, p) {
  p.ill = { name: w.illness.name, days: 0, severity: r1(1 + unit(w, 'sev' + p.id + w.illness.since) * 3 + (ageOf(w, p) > 65 ? 1.5 : 0)) }
  w.illness.cases++
  w.stats.cases++
  remember(w, p, 'Fell ill with ' + w.illness.name + '.', { v: -1, i: p.fear === 'sickness' ? 3 : 2, k: 'health' })
}

export { FEARS, DESIRES, BELIEFS, FACETS }
