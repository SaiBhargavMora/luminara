// The storyteller watches every system and notices what villagers would gossip
// about. Each tale opens, unfolds and resolves as conditions change, with a
// title, description, the people involved, history, place, consequences and
// status. Detectors only read the world.
import { hash, clamp, r0 } from './rng.js'
import { when } from './time.js'
import { living, feeling, first, kin, clash, describeIntent, ageOf } from './people.js'
import { BELIEFS, ROLES } from './lexicon.js'
import { GOODS } from './economy.js'
import { HABITATS } from './creatures.js'

const pick = (w, key, list) => list[hash(w.seed, 'tale|' + key) % list.length]
export const KINDS = {
  heart: ['Love', '#eda9a3'], feud: ['Conflict', '#ee9d84'], plague: ['Sickness', '#c9d58e'], grief: ['Loss', '#a9b8d8'], hunger: ['Hardship', '#e3bf7d'],
  scheme: ['Intrigue', '#bfb0eb'], beast: ['Wilds', '#d7a575'], land: ['Land', '#a6d897'], lonely: ['Lives', '#a1ccdf'], unlikely: ['Friendship', '#8ed4c3'],
  lineage: ['Family', '#e8c7a0'], hero: ['Heroes', '#f0c27a'], market: ['Economy', '#e3bf7d'], politics: ['Politics', '#b8a6e0'], war: ['War', '#e88f7a'], rebuild: ['Rebuilding', '#9fd0c0'],
}
const memoryOf = (p, id, kinds) => p?.mem.slice().reverse().find((m) => m.with?.includes(id) && (!kinds || kinds.includes(m.k)))
const origin = (p, id, kinds) => { const m = memoryOf(p, id, kinds); return m ? 'It began on ' + when(m.day) + ': “' + m.text + '”' : '' }
const pair = (a, b) => (a.id < b.id ? a.id + '-' + b.id : b.id + '-' + a.id)
const bname = (w, id) => w.buildings[id]?.name || 'the village'

const DETECTORS = [
  function hearts(w) {
    const out = []
    for (const x of living(w)) {
      const y = w.people[x.partner]
      if (!y) continue
      for (const [id, v] of Object.entries(y.bonds)) {
        const c = w.people[id]
        if (!c || c === x || kin(c, y) || v[0] < 60 || feeling(c, y, 'affection') < 60 || v[0] < feeling(y, x, 'affection') - 15) continue
        const jealous = feeling(x, c, 'jealousy')
        out.push({
          key: 'heart:' + [x.id, y.id, c.id].join('-'), kind: 'heart', people: [y.id, c.id, x.id], place: y.home,
          title: pick(w, 'tri' + c.id + y.id, ['A heart divided', 'Three at the well', 'A second spring', 'An unspoken question']),
          text: first(y) + ' is married to ' + x.name + ', yet has grown close to ' + c.name + '. ' + first(c) + ' finds reasons to linger nearby. ' + (jealous > 25 ? first(x) + ' has noticed, and it shows.' : first(x) + ' has not noticed yet.'),
          context: origin(y, c.id) || first(y) + ' and ' + first(c) + ' have met ' + (v[5] || 0) + ' times.',
          consequences: [first(x) + '’s jealousy ' + jealous + '/100', first(y) + '’s fondness for ' + first(c) + ' ' + v[0] + '/100'],
          weight: 60 + jealous * 0.4, resolution: first(y) + ' chose ' + first(x) + '. The lingering stopped.',
        })
      }
    }
    return out
  },
  function feuds(w) {
    const out = [], all = living(w)
    for (const a of all) for (const [id, v] of Object.entries(a.bonds)) {
      const b = w.people[id]
      if (!b || a.id >= b.id || v[3] < 45 || feeling(b, a, 'resentment') < 45) continue
      const c = clash(a, b)
      const sides = all.filter((p) => p !== a && p !== b && Math.abs(feeling(p, a, 'trust') - feeling(p, b, 'trust')) > 25).length
      out.push({
        key: 'feud:' + pair(a, b), kind: 'feud', people: [a.id, b.id], place: 'square', title: 'Bad blood between ' + first(a) + ' and ' + first(b),
        text: a.name + ' and ' + b.name + ' can no longer share a room without sharp words.' + (c ? ' At its heart: ' + first(a) + ' holds that “' + BELIEFS[c[0]][0].toLowerCase() + '”, and ' + first(b) + ' will not hear it.' : ''),
        context: origin(a, b.id, ['quarrel', 'rumour']) || origin(b, a.id, ['quarrel', 'rumour']),
        consequences: [sides ? sides + ' neighbour' + (sides > 1 ? 's have' : ' has') + ' taken sides' : 'The village is staying out of it', 'Resentment ' + v[3] + ' and ' + feeling(b, a, 'resentment')],
        weight: 45 + v[3] / 3 + sides * 3, resolution: first(a) + ' and ' + first(b) + ' have let the quarrel go.',
      })
    }
    return out
  },
  function plague(w) {
    const ill = w.illness
    if (!ill || ill.cases < 2) return []
    const sick = living(w).filter((p) => p.ill)
    const homes = [...new Set(sick.map((p) => p.home))]
    const healers = living(w).filter((p) => (p.role === 'Healer' || p.role === 'Alchemist') && !p.ill)
    const why = { hunger: 'Empty bellies left people weak.', water: 'Some blame the fouled river.', winter: 'It came in with the cold.', curse: 'Some whisper of a curse.', unknown: 'No one knows where it came from.' }[ill.cause]
    return [{
      key: 'plague:' + ill.since, kind: 'plague', people: [ill.first, ...sick.map((p) => p.id)].filter((v, i, a) => a.indexOf(v) === i).slice(0, 6), place: 'potion',
      title: ill.name[0].toUpperCase() + ill.name.slice(1) + ' in ' + w.name,
      text: ill.sign + '. ' + sick.length + (sick.length === 1 ? ' person is' : ' people are') + ' ill across ' + homes.length + ' home' + (homes.length > 1 ? 's' : '') + '. ' + why + (healers.length ? ' ' + healers.map(first).join(' and ') + (healers.length > 1 ? ' go' : ' goes') + ' from door to door.' : ' No healer is well enough to help.'),
      context: 'The first case was ' + ill.firstName + ' on ' + when(ill.since) + '. ' + ill.cases + ' have fallen ill' + (ill.deaths ? ' and ' + ill.deaths + ' have died' : '') + '.',
      consequences: ['Workers abed: ' + sick.filter((p) => p.role !== 'Child').length, 'Potions cost ' + w.economy.goods.potions.price + ' coins'],
      weight: 55 + sick.length * 6 + ill.deaths * 10, resolution: 'The sickness has passed.',
    }]
  },
  function mourning(w) {
    return living(w).filter((p) => p.grief?.depth > 55).map((p) => ({
      key: 'grief:' + p.id + ':' + p.grief.id, kind: 'grief', people: [p.id], place: p.home, title: first(p) + ' mourns ' + p.grief.name.split(' ')[0],
      text: p.grief.name + ' is gone, and ' + p.name + ' feels it most. ' + describeIntent(w, p) + '.', context: origin(p, p.grief.id) || 'They had been close for years.',
      consequences: ['Mood ' + Math.round(p.mood)], weight: 30 + p.grief.depth / 3, resolution: first(p) + ' has found a way to carry on.',
    }))
  },
  function hardship(w) {
    const out = []
    for (const h of Object.values(w.households)) {
      const folk = h.members.map((id) => w.people[id]).filter(Boolean)
      if (!folk.length) continue
      const food = folk.reduce((n, p) => n + p.needs.food, 0) / folk.length, coins = folk.reduce((n, p) => n + p.coins, 0)
      if (food > 35 && coins > 4) continue
      out.push({
        key: 'hunger:' + h.id, kind: 'hunger', people: folk.slice(0, 5).map((p) => p.id), place: h.home, title: 'Hard times for the ' + h.name + ' family',
        text: (folk.length === 1 ? first(folk[0]) + ' at ' + bname(w, h.home) + ' is ' : 'The ' + folk.length + ' people at ' + bname(w, h.home) + ' are ') + (food <= 35 ? 'going without meals' : 'down to their last coins') + '. Bread costs ' + w.economy.goods.bread.price + ' coins.',
        context: w.economy.goods.grain.stock < living(w).length * 2 ? 'The granary is low across the whole village.' : 'Wages here have not kept up with prices.',
        consequences: ['Meals ' + Math.round(food) + '/100', 'Savings ' + Math.round(coins) + ' coins'], weight: 40 + (60 - food) / 2, resolution: 'There is bread on the table again at ' + bname(w, h.home) + '.',
      })
    }
    return out
  },
  function schemes(w) {
    return living(w).filter((p) => p.intent.k === 'scheme' && p.rumours >= 2 && w.people[p.intent.target]).map((p) => {
      const o = w.people[p.intent.target]
      const believers = living(w).filter((q) => q !== p && memoryOf(q, o.id, ['rumour']) && feeling(q, o, 'trust') < 0).length
      return {
        key: 'scheme:' + p.id + ':' + o.id, kind: 'scheme', people: [p.id, o.id], place: 'inn', title: 'Whispers about ' + first(o),
        text: 'Someone has been telling stories about ' + o.name + '. You know who: ' + p.name + ', who has never forgiven ' + first(o) + '. ' + (p.exposed ? first(o) + ' has found out.' : first(o) + ' does not know yet.'),
        context: origin(p, o.id, ['quarrel', 'rumour']), consequences: [believers + ' now distrust ' + first(o), 'Rumours spread: ' + p.rumours],
        weight: 50 + believers * 5 + (p.exposed ? 15 : 0), resolution: first(p) + ' has stopped whispering, but some stories stuck.',
      }
    })
  },
  function smuggling(w) {
    const b = w.economy.black
    if (!b || b.buyers < 3) return []
    return [{ key: 'black:' + b.since, kind: 'scheme', people: [b.dealer], place: 'square', title: 'A cart with no name', text: b.name + ' has been selling ' + GOODS[b.good].label.toLowerCase() + ' off the books at twice the market price. Desperate families keep paying.', context: 'It began on ' + when(b.since) + ', when the stores ran short.', consequences: [b.buyers + ' sales', r0(b.profit) + ' coins made'], weight: 52, resolution: 'The back-of-the-cart trade has stopped.' }]
  },
  function beasts(w) {
    const out = []
    for (const s of w.species) {
      if (!s.present) continue
      const c = s.individuals.find((i) => i.alive)
      const recent = c?.deeds[0] && w.day - c.deeds[0].day < 4
      if (!(s.legend || recent)) continue
      const scared = living(w).filter((p) => p.fear === 'beasts').length
      const friend = c?.friend && w.people[c.friend]
      out.push({
        key: 'beast:' + s.id + ':' + (s.returns || 0), kind: 'beast', people: friend ? [friend.id] : [], place: 'gatetower',
        title: (s.returns ? (c?.name || 'The ' + s.name) + ' has returned' : (c?.name || 'A ' + s.name) + ' in ' + HABITATS[s.habitat]),
        text: s.description + (c?.deeds.length ? ' Lately it ' + c.deeds.slice(0, 2).map((d) => d.text[0].toLowerCase() + d.text.slice(1, -1)).join(', and ') + '.' : '') + (friend ? ' ' + friend.name + ' leaves food out for it.' : ''),
        context: s.returns ? 'It has come back ' + s.returns + ' time' + (s.returns > 1 ? 's' : '') + '.' : 'Nobody alive remembers it so close.',
        consequences: [scared + ' villagers fear beasts above all', 'Forest ' + Math.round(w.ecology.forest) + '/100'], weight: s.legend ? 70 : 45, resolution: (c?.name || 'The creature') + ' has gone back into the wild.',
      })
    }
    const feud = Object.entries(w.feuds || {}).find(([, n]) => n >= 2)
    if (feud) {
      const [a, b] = feud[0].split(':').map((id) => w.species.find((s) => s.id === id))
      if (a?.present && b?.present) out.push({ key: 'rivals:' + feud[0], kind: 'beast', people: [], place: 'woodscamp', title: 'War in ' + HABITATS[a.habitat], text: 'The ' + a.name + 's and the ' + b.name + 's are fighting over ' + HABITATS[a.habitat] + '. Woodcutters find broken trees and stay away.', context: 'They have clashed ' + feud[1] + ' times.', consequences: ['Forest ' + Math.round(w.ecology.forest) + '/100'], weight: 55, resolution: 'One side has given up the ground.' })
    }
    return out
  },
  function land(w) {
    const h = w.ecology.history
    if (h.length < 11) return []
    const now = h[h.length - 1], then = h[h.length - 11], out = []
    const df = now.f - then.f
    if (Math.abs(df) >= 5) out.push({ key: 'land:' + (df > 0 ? 'grow' : 'shrink'), kind: 'land', people: [], place: 'woodscamp', title: df > 0 ? 'The woods are advancing' : 'The woods are shrinking', text: df > 0 ? 'Young birch and hazel are creeping into the old fields. The forest has grown by ' + df + ' points this season.' : 'Stumps line the woodland path. The forest has lost ' + -df + ' points this season.', context: df > 0 ? 'Fewer farmers, more rain.' : 'Felling, fire and creatures all take their toll.', consequences: ['Forest ' + now.f + '/100', 'Deer ' + now.deer], weight: 30 + Math.abs(df), resolution: 'The woodland edge has settled.' })
    if (now.p > 35) out.push({ key: 'land:foul', kind: 'land', people: [], place: 'riverdock', title: 'Silverstream runs foul', text: 'Scum gathers at the dock and the nets come up thin. Pollution stands at ' + now.p + '.', context: 'It was ' + then.p + ' a season ago.', consequences: ['Fish ' + now.fi + '/100', 'Sickness is more likely'], weight: 35 + now.p / 3, resolution: 'The river runs clear again.' })
    if (w.weather.drought > 8) out.push({ key: 'land:drought', kind: 'land', people: [], place: 'barn', title: 'Drought', text: 'The valley has been dry for weeks. The river is down to ' + now.r + ' and the wheat is failing.', context: 'Grain costs ' + w.economy.goods.grain.price + ' coins.', consequences: ['Harvests halved', 'Fire risk in the woods'], weight: 60, resolution: 'The rain has come back.' })
    return out
  },
  function loneliness(w) {
    return living(w).filter((p) => ageOf(w, p) >= 16 && p.needs.company < 22 && !Object.values(p.bonds).some((v) => v[0] > 35)).slice(0, 3).map((p) => ({
      key: 'lonely:' + p.id, kind: 'lonely', people: [p.id], place: p.home, title: 'Alone in a crowded village', text: p.name + ' has no one to talk to. ' + describeIntent(w, p) + '.',
      context: p.fear === 'loneliness' ? 'It is ' + first(p) + '’s oldest fear.' : '', consequences: ['Company ' + Math.round(p.needs.company) + '/100'], weight: 25 + (p.fear === 'loneliness' ? 15 : 0), resolution: first(p) + ' has found a friend.',
    }))
  },
  function unlikely(w) {
    const out = []
    for (const a of living(w)) for (const [id, v] of Object.entries(a.bonds)) {
      const b = w.people[id]
      if (!b || a.id >= b.id || v[0] < 60 || feeling(b, a, 'affection') < 55 || kin(a, b) || a.partner === b.id) continue
      const c = clash(a, b)
      if (c) out.push({ key: 'unlikely:' + pair(a, b), kind: 'unlikely', people: [a.id, b.id], place: 'inn', title: 'An unlikely friendship', text: first(a) + ' believes “' + BELIEFS[c[0]][0].toLowerCase() + '”. ' + first(b) + ' believes “' + BELIEFS[c[1]][0].toLowerCase() + '”. They are inseparable anyway.', context: origin(a, b.id), consequences: ['Fondness ' + v[0]], weight: 30, resolution: 'Still friends, still arguing.' })
    }
    return out.slice(0, 2)
  },
  function lineage(w) {
    for (const g of living(w)) for (const cid of g.children) {
      const k = w.people[cid]
      const grand = k && k.children.map((id) => w.people[id]).find(Boolean)
      if (grand && w.day - grand.born < 30) return [{ key: 'lineage:' + grand.id, kind: 'lineage', people: [g.id, k.id, grand.id], place: g.home, title: 'Three generations of the ' + g.name.split(' ').slice(1).join(' ') + ' family', text: g.name + ' has lived to hold a grandchild: little ' + first(grand) + ', child of ' + k.name + '.', context: first(g) + ' was born on ' + when(g.born) + '.', consequences: [], weight: 40, resolution: 'The family story goes on.' }]
    }
    return []
  },
  function heroes(w) {
    const out = []
    for (const p of w.heroes.parties) {
      if (p.status === 'missing') out.push({ key: 'missing:' + p.id, kind: 'hero', people: p.members.map((m) => m.personId).filter((id) => id && w.people[id]), place: 'inn', title: p.name + ' are missing', text: p.name + ' went into the ruins and never came out. A lamp burns in the Sleeping Comet’s window every night.', context: p.log[0]?.text || '', consequences: [p.members.filter((m) => m.alive).length + ' still unaccounted for'], weight: 62, resolution: 'The lost company has been found.' })
      else if (p.status === 'quest') out.push({ key: 'quest:' + p.id + ':' + p.job.title, kind: 'hero', people: p.members.map((m) => m.personId).filter((id) => id && w.people[id]), place: 'inn', title: p.name + ': ' + p.job.title, text: p.members.filter((m) => m.alive).map((m) => m.name + ' (' + m.cls.toLowerCase() + ')').join(', ') + ' set out to ' + p.job.title[0].toLowerCase() + p.job.title.slice(1) + '. Danger ' + p.job.danger + ' against their strength ' + p.power + '.', context: p.legend ? 'They are already legends here.' : 'Renown ' + p.renown + '.', consequences: ['Return expected by ' + when(p.until)], weight: 34 + p.job.danger * 2, resolution: 'They have come back to the inn.' })
    }
    return out
  },
  function market(w) {
    const e = w.economy, out = []
    if (e.inflation > 4 || e.index > 1.6) out.push({ key: 'market:prices', kind: 'market', people: [], place: 'square', title: 'Prices are climbing', text: 'Everything costs more than it did. The price index stands at ' + e.index + '. Bread is ' + e.goods.bread.price + ' coins, timber ' + e.goods.wood.price + '.', context: e.shortage.length ? 'Short of: ' + [...new Set(e.shortage)].join(', ').toLowerCase() + 's are wanted.' : 'Too much coin is chasing too few goods.', consequences: ['Gini ' + e.gini], weight: 45, resolution: 'Prices have settled.' })
    if (e.gini > 0.45) { const rich = living(w).sort((a, b) => b.coins - a.coins)[0]; out.push({ key: 'market:gap', kind: 'market', people: [rich.id], place: 'square', title: 'The rich and the rest', text: 'A few households hold most of the coin. ' + rich.name + ' alone has ' + r0(rich.coins) + ' coins.', context: 'Wealth inequality (Gini) is ' + e.gini + '.', consequences: ['Hungry today: ' + (e.history.at(-1)?.hungry || 0)], weight: 38, resolution: 'Wealth is spread more evenly again.' }) }
    return out
  },
  function politics(w) {
    const c = w.council, out = [], leader = w.people[c.leader]
    if (leader && c.unrest >= 2) out.push({ key: 'unrest:' + c.since, kind: 'politics', people: [leader.id], place: 'square', title: 'Grumbling against ' + first(leader), text: 'Taxes are at ' + r0(w.economy.taxRate * 100) + '% and ' + c.discontent + '% of the village is unhappy. Meetings on the square run late.', context: leader.name + ' has led the council since ' + when(c.since) + '.', consequences: ['Unrest ' + c.unrest + '/6'], weight: 50 + c.unrest * 4, resolution: 'Tempers have cooled.' })
    for (const s of w.realm.settlements) if (s.war) { const o = w.realm.settlements.find((x) => x.id === s.war); if (s.id < o.id) out.push({ key: 'war:' + s.id + o.id, kind: 'war', people: [], place: 'gatetower', title: 'War on ' + s.road, text: s.name + ' and ' + o.name + ' are fighting. Travellers bring news of burnt barns, and refugees may come our way.', context: s.leader.title + ' ' + s.leader.name + ' is ' + s.leader.temper + '; ' + o.leader.title + ' ' + o.leader.name + ' is ' + o.leader.temper + '.', consequences: ['Trade on ' + s.road + ' is risky'], weight: 48, resolution: 'The war is over.' }) }
    for (const s of w.realm.settlements) if (s.attitude < -40 && s.status === 'standing') out.push({ key: 'enemy:' + s.id, kind: 'politics', people: [], place: 'gatetower', title: 'Cold words from ' + s.name, text: s.leader.title + ' ' + s.leader.name + ' of ' + s.name + ' is no friend to ' + w.name + '. Their riders have been seen on ' + s.road + '.', context: s.history[0]?.text || '', consequences: ['Attitude ' + s.attitude], weight: 40, resolution: 'Relations with ' + s.name + ' have thawed.' })
    return out
  },
  function rebuild(w) {
    return Object.values(w.buildings).filter((b) => b.project && b.project.kind === 'repair' && b.damage[0] && w.day - b.damage[0].day < 15).map((b) => ({
      key: 'rebuild:' + b.id, kind: 'rebuild', people: b.project.workers.filter((id) => w.people[id]), place: b.id, title: 'Mending ' + b.name,
      text: b.name + ' was damaged by ' + b.damage[0].cause + '. ' + (b.project.paid ? 'Scaffolding is up and the work is ' + b.project.progress + '% done.' : 'Work cannot start until there is enough timber and stone.'),
      context: 'Damaged on ' + when(b.damage[0].day) + '.', consequences: ['Condition ' + r0(b.condition) + '/100'], weight: 36 + (b.project.stalled || 0) * 2, resolution: b.name + ' stands whole again.',
    }))
  },
]

export function makeTales() { return { serial: 0, open: [], closed: [], seen: {} } }

export function talesDay(w) {
  const s = w.tales, found = new Map()
  for (const d of DETECTORS) for (const c of d(w)) if (!found.has(c.key)) found.set(c.key, c)
  for (const tale of [...s.open]) {
    const c = found.get(tale.key)
    if (c) {
      found.delete(tale.key)
      const changed = c.text !== tale.text
      Object.assign(tale, { title: c.title, text: c.text, consequences: c.consequences, weight: c.weight, resolution: c.resolution, updated: w.day, missing: 0 })
      if (changed) note(tale, w, c.text)
    } else if (++tale.missing >= 2) {
      tale.status = 'Resolved'; tale.updated = w.day
      note(tale, w, tale.resolution)
      s.open.splice(s.open.indexOf(tale), 1)
      s.closed.unshift(tale)
      if (s.closed.length > 40) s.closed.pop()
    }
  }
  // A few new tales a day, three of a kind at most.
  const fresh = [...found.values()].filter((c) => !s.seen[c.key] || w.day - s.seen[c.key] > 12).sort((a, b) => b.weight - a.weight)
  let opened = 0
  for (const c of fresh) {
    if (opened >= 3) break
    if (s.open.filter((x) => x.kind === c.kind).length >= 3) continue
    if (s.open.length >= 16) {
      const weakest = s.open.reduce((a, b) => (b.weight < a.weight ? b : a))
      if (weakest.weight >= c.weight) break
      s.open.splice(s.open.indexOf(weakest), 1)
    }
    opened++
    s.seen[c.key] = w.day
    const tale = { id: ++s.serial, ...c, names: c.people.map((id) => w.people[id]?.name).filter(Boolean), status: 'Unfolding', opened: w.day, updated: w.day, missing: 0, log: [] }
    note(tale, w, c.text)
    s.open.push(tale)
  }
  for (const [k, d] of Object.entries(s.seen)) if (w.day - d > 40) delete s.seen[k]
}
function note(tale, w, text) { tale.log.push({ day: w.day, text }); if (tale.log.length > 6) tale.log.splice(1, 1) }
export const allTales = (w) => [...w.tales.open.slice().sort((a, b) => b.weight - a.weight), ...w.tales.closed]
