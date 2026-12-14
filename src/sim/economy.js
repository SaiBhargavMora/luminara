// The village economy: production by trade, a market whose prices follow
// supply, demand and the money in circulation, wages, taxes, household budgets,
// a public treasury, shortages and, when things go badly, a black market.
import { hash, unit, chance, pick, clamp, r0, r1 } from './rng.js'
import { chronicle } from './time.js'
import { living, ageOf, remember, first, nudge } from './people.js'
import { ROLES } from './lexicon.js'

export const GOODS = {
  grain: { base: 1, label: 'Grain' }, bread: { base: 1.6, label: 'Bread' }, fish: { base: 1.8, label: 'Fish' }, cider: { base: 2, label: 'Cider' },
  meals: { base: 3, label: 'Inn meals' }, wood: { base: 1.2, label: 'Timber' }, stone: { base: 1.5, label: 'Stone' }, iron: { base: 4, label: 'Iron' },
  tools: { base: 9, label: 'Tools' }, wool: { base: 2, label: 'Wool' }, cloth: { base: 5, label: 'Cloth' }, herbs: { base: 2.2, label: 'Herbs' },
  potions: { base: 12, label: 'Potions' }, flowers: { base: 1.5, label: 'Flowers' },
}
const FOOD = [['bread', 1], ['fish', 1], ['grain', 1.2]]
// Daily spoilage: fresh food does not keep.
const SPOIL = { bread: 0.15, fish: 0.2, meals: 0.6, grain: 0.004, herbs: 0.03, flowers: 0.12, cider: 0.01 }

export function makeEconomy() {
  const goods = {}
  for (const [g, v] of Object.entries(GOODS)) goods[g] = { stock: { grain: 160, bread: 40, fish: 30, wood: 90, stone: 60, iron: 12, tools: 14, wool: 20, cloth: 10, herbs: 14, potions: 6, flowers: 10, cider: 20, meals: 0 }[g] ?? 10, price: v.base, made: 0, used: 0 }
  return { goods, treasury: 180, market: 260, taxRate: 0.12, index: 1, gini: 0, shortage: [], shortDays: {}, black: null, ledger: blank(), history: [] }
}
const blank = () => ({ taxes: 0, wages: 0, construction: 0, imports: 0, exports: 0, guard: 0, charity: 0 })

// Seasonal and environmental yield of each trade.
function yieldOf(w, p, good) {
  const s = w.season, eco = w.ecology, wx = w.weather
  let k = 0.5 + p.skill / 100
  if (good === 'grain') k *= [0.6, 1.1, 1.9, 0.15][s] * (eco.soil / 70) * (wx.drought > 6 ? 0.45 : 1) * (wx.kind === 'storm' ? 0.6 : 1) * (w.harvestUntil > w.day ? 1.8 : 1)
  if (good === 'fish') k *= (eco.fish / 70) * (wx.kind === 'storm' ? 0.2 : 1) * (eco.river < 30 ? 0.6 : 1)
  if (good === 'wood') k *= Math.min(1.2, eco.forest / 60) * (w.council.fellingBan ? 0.4 : 1)
  if (good === 'herbs' || good === 'flowers') k *= [1.2, 1.3, 0.8, 0.2][s] * (wx.drought > 6 ? 0.6 : 1)
  if (good === 'wool') k *= [1.4, 0.9, 0.9, 0.6][s]
  if (good === 'cider') k *= [0, 0.3, 2.2, 0.2][s]
  if (w.prosperUntil > w.day) k *= 1.3
  return k
}

export function economyDay(w) {
  const e = w.economy, g = e.goods, people = living(w)
  for (const v of Object.values(g)) { v.demand = r1((v.demand ?? Math.max(1, v.used)) * 0.7 + v.used * 0.3); v.made = 0; v.used = 0 }
  e.ledger = blank()
  // Production: each worker makes goods from inputs. What they earn is their
  // share of the day's market purse, in proportion to the value of what they
  // made. A glutted good is worth little, so its makers earn little.
  const work = []
  for (const p of people) {
    if (p.ill || p.away || p.role === 'Child' || p.role === 'Elder' || ageOf(w, p) < 16) continue
    const [, makes, , needs] = ROLES[p.role] || []
    if (!makes) continue
    let scale = 1
    for (const [inp, n] of Object.entries(needs || {})) if (g[inp].stock < n) scale = Math.min(scale, g[inp].stock / n)
    for (const [inp, n] of Object.entries(needs || {})) { const used = n * scale; g[inp].stock = r1(g[inp].stock - used); g[inp].used += used }
    let value = 0
    for (const [good, n] of Object.entries(makes)) {
      if (!g[good]) continue
      const made = n * scale * yieldOf(w, p, good)
      // Paid for what the market can absorb, with a floor for a glutted trade.
      const sold = Math.max(made * 0.25, Math.min(made, Math.max(1, g[good].demand * 1.3) * (made / Math.max(made, n))))
      g[good].stock = r1(g[good].stock + made); g[good].made += made
      value += sold * g[good].price
    }
    if (p.role === 'Shopkeeper' || p.role === 'Market trader') value += 3 + people.length * 0.08
    if (p.role === 'Builder') value += 2
    work.push([p, value])
  }
  const purse = e.market * 0.4
  const totalValue = work.reduce((n, [, v]) => n + v, 0) || 1
  for (const [p, value] of work) {
    const earned = (purse * value) / totalValue
    const tax = earned * e.taxRate
    p.coins = r1(p.coins + earned - tax)
    p.lastPay = r1(earned)
    e.treasury = r1(e.treasury + tax)
    e.ledger.wages += earned; e.ledger.taxes += tax
  }
  e.market = r1(e.market - purse)
  // Public servants are paid from the treasury.
  for (const p of people) {
    if (p.ill || p.away || !['Guard', 'Librarian', 'Stargazer', 'Healer'].includes(p.role)) continue
    const pay = Math.min(p.role === 'Guard' ? 2.5 : 1.5, Math.max(0, e.treasury))
    e.treasury = r1(e.treasury - pay); p.coins = r1(p.coins + pay); p.lastPay = pay
    e.ledger[p.role === 'Guard' ? 'guard' : 'wages'] += pay
  }
  // People stuck in a glutted trade move to one the village is short of.
  if (w.day % 5 === 0) for (const [p] of work) {
    if (p.villagerId || p.lastPay > 2 || !chance(w, 'switch' + w.day + p.id, 0.3)) continue
    const want = e.shortage.find((r) => r !== p.role)
    if (want) { const was = p.role; p.role = want; p.skill = r1(p.skill * 0.5); remember(w, p, 'Gave up ' + was.toLowerCase() + ' work to become a ' + want.toLowerCase() + '. It pays.', { v: 0, k: 'work' }) }
  }
  // Woodcutting thins the forest; fishing draws down the river.
  w.ecology.forest = r1(clamp(w.ecology.forest - g.wood.made * (w.council.fellingBan ? 0.004 : 0.012)))
  w.ecology.fish = r1(clamp(w.ecology.fish - g.fish.made * 0.04))
  // Consumption: every household eats, keeps warm and wears out its tools.
  const hungry = []
  for (const h of Object.values(w.households)) {
    const members = h.members.map((id) => w.people[id]).filter(Boolean)
    for (const p of members) {
      let fed = false
      // Food producers feed their own household from what they grow or catch.
      const grower = members.find((q) => ['Farmer', 'Fisherman', 'Baker'].includes(q.role) && !q.ill)
      if (grower) {
        const own = grower.role === 'Fisherman' ? 'fish' : grower.role === 'Baker' ? 'bread' : 'grain'
        const units = own === 'grain' ? 1.2 : 1
        if (g[own].stock >= units) { g[own].stock = r1(g[own].stock - units); g[own].used += units; fed = true }
      }
      const menu = FOOD.slice().sort((a, b) => a[1] * g[a[0]].price - b[1] * g[b[0]].price)
      for (const [good, units] of fed ? [] : menu) {
        if (g[good].stock < units) continue
        const cost = units * g[good].price
        const payer = p.coins >= cost ? p : members.find((q) => q.coins >= cost)
        if (!payer) continue
        payer.coins = r1(payer.coins - cost); e.market = r1(e.market + cost)
        g[good].stock = r1(g[good].stock - units); g[good].used += units
        fed = true; break
      }
      if (!fed && charity(w, p)) fed = true
      // Poor relief: the council's soup kettle, while the treasury lasts.
      if (!fed && e.treasury > 5 && g.grain.stock >= 1.2) { const cost = 1.2 * g.grain.price; e.treasury = r1(e.treasury - cost); e.market = r1(e.market + cost); g.grain.stock = r1(g.grain.stock - 1.2); e.ledger.charity += cost; fed = true }
      p.needs.food = r0(clamp(p.needs.food + (fed ? 18 : -22)))
      if (!fed) hungry.push(p)
    }
    const warmth = [0.3, 0, 0.6, 1.2][w.season]
    if (warmth) {
      const cost = warmth * g.wood.price, payer = members.find((q) => q.coins >= cost)
      if (payer && g.wood.stock >= warmth) { payer.coins = r1(payer.coins - cost); e.market += cost; g.wood.stock = r1(g.wood.stock - warmth); g.wood.used += warmth }
      else for (const p of members) { p.needs.safety = clamp(p.needs.safety - 6); p.health = clamp(p.health - (w.season === 3 ? 1.5 : 0.5)) }
    }
  }
  // Small luxuries for those who can afford them: inn suppers, cider, cloth, flowers.
  for (const p of people) {
    for (const [good, wish, chanceOf] of [['meals', 1, 0.25 + p.e / 300], ['cider', 1, 0.2], ['cloth', 0.3, 0.05], ['flowers', 1, 0.08], ['potions', 1, p.ill ? 0.6 : 0.01]]) {
      const cost = wish * g[good].price
      if (p.coins > cost * 4 && g[good].stock >= wish && chance(w, 'buy' + w.day + p.id + good, chanceOf)) {
        p.coins = r1(p.coins - cost); e.market = r1(e.market + cost); g[good].stock = r1(g[good].stock - wish); g[good].used += wish
        if (good === 'meals') p.needs.company = clamp(p.needs.company + 10)
        if (good === 'potions' && p.ill) p.ill.severity = r1(Math.max(0.5, p.ill.severity - 1.2))
      }
    }
  }
  // The comfortable spend: savings above what a household needs flow back to the market.
  for (const p of people) if (p.coins > 45) { const spend = r1((p.coins - 45) * 0.1); p.coins = r1(p.coins - spend); e.market = r1(e.market + spend) }
  g.tools.stock = r1(Math.max(0, g.tools.stock - people.length * 0.02))
  for (const [k, rate] of Object.entries(SPOIL)) g[k].stock = r1(g[k].stock * (1 - rate))
  // Prices follow stock against a few days of demand, and the money in circulation.
  const money = people.reduce((n, p) => n + p.coins, 0) + e.market
  const moneyFactor = Math.pow(Math.max(0.4, money / (w.moneyBase || money)), 0.35)
  w.moneyBase ??= money
  let index = 0, weightSum = 0
  for (const [k, v] of Object.entries(g)) {
    const demand = Math.max(0.5, v.used, k === 'grain' ? people.length * 0.4 : 0.5)
    const target = demand * 5
    const raw = GOODS[k].base * Math.pow(target / Math.max(1, v.stock), 0.45) * moneyFactor
    v.price = r1(clamp(v.price * 0.7 + clamp(raw, GOODS[k].base * 0.3, GOODS[k].base * 6) * 0.3, 0.1, 999))
    if (['grain', 'bread', 'fish', 'wood', 'cloth', 'tools'].includes(k)) { index += v.price / GOODS[k].base; weightSum++ }
  }
  const prevIndex = e.index
  e.index = Math.round((index / weightSum) * 100) / 100 + 0
  e.inflation = r1(((e.index - prevIndex) / Math.max(0.01, prevIndex)) * 100)
  // Shortages last several days before they become a crisis.
  e.shortage = []
  for (const [k, roles] of [['grain', ['Farmer']], ['wood', ['Woodcutter']], ['stone', ['Mason']], ['fish', ['Fisherman']], ['herbs', ['Florist']], ['iron', ['Miner']]]) {
    const low = g[k].stock < Math.max(4, g[k].used * 1.5)
    e.shortDays[k] = low ? (e.shortDays[k] || 0) + 1 : 0
    if (e.shortDays[k] >= 3) e.shortage.push(...roles)
    if (e.shortDays[k] === 5) chronicle(w, 'economy', 'A shortage of ' + GOODS[k].label.toLowerCase(), 'The stores are nearly bare of ' + GOODS[k].label.toLowerCase() + '. The price has climbed to ' + g[k].price + ' coins.', { place: 'square' })
  }
  if (hungry.length >= 3 && hungry.length > people.length * 0.15) {
    w.stats.hungryDays++
    if (w.stats.hungryDays === 3) chronicle(w, 'economy', 'Hunger in ' + w.name, hungry.length + ' people went without a meal today. ' + (g.grain.stock < 10 ? 'The granary is empty.' : 'Bread costs more than they can pay.'), { people: hungry.slice(0, 4).map((p) => p.id), place: 'bakery' })
  } else w.stats.hungryDays = 0
  // Wealth distribution.
  const coins = people.filter((p) => ageOf(w, p) >= 16).map((p) => Math.max(0, p.coins)).sort((a, b) => a - b)
  const total = coins.reduce((a, b) => a + b, 0) || 1
  let cum = 0, area = 0
  for (const c of coins) { cum += c; area += cum / total }
  e.gini = Math.round((1 - (2 * area) / coins.length + 1 / coins.length) * 100) / 100 + 0
  // In a lean season the council buys grain from the lowlands, at a price.
  if (g.grain.stock + g.bread.stock < people.length * 3 && e.treasury > 40) {
    const qty = r0(Math.min(people.length * 4, (e.treasury * 0.5) / (GOODS.grain.base * 1.6)))
    if (qty > 0) {
      e.treasury = r1(e.treasury - qty * GOODS.grain.base * 1.6); g.grain.stock = r1(g.grain.stock + qty); e.ledger.imports += qty * GOODS.grain.base * 1.6
      e.relief = (e.relief || 0) + 1
      if (e.relief === 1 || e.relief % 10 === 0) chronicle(w, 'economy', 'Grain from the lowlands', 'The council spent ' + r0(qty * GOODS.grain.base * 1.6) + ' coins on ' + qty + ' sacks of lowland grain to keep bread on the tables.', { place: 'barn', weight: 0.6 })
    }
  }
  blackMarket(w)
  council(w)
  // History for charts: one row per day.
  e.history.push({ d: w.day, t: r0(e.treasury), m: r0(money), i: e.index, pop: people.length, gr: r0(g.grain.stock), bp: g.bread.price, gp: g.grain.price, wp: g.wood.price, gini: e.gini, hungry: hungry.length })
  if (e.history.length > 160) e.history.shift()
}

// Neighbours help those who go hungry, more often if they are warm and fond.
function charity(w, p) {
  const g = w.economy.goods
  const giver = living(w).filter((q) => q !== p && q.coins > 12 && q.a > 55 && (q.bonds[p.id]?.[0] || 0) > 20).sort((a, b) => b.a - a.a)[0]
  if (!giver || g.bread.stock < 1 || !chance(w, 'alms' + w.day + p.id, 0.5)) return false
  const cost = g.bread.price
  giver.coins = r1(giver.coins - cost); w.economy.market += cost; g.bread.stock = r1(g.bread.stock - 1)
  w.economy.ledger.charity += cost
  nudge(w, p, giver, { affection: 4, trust: 4 })
  if (chance(w, 'almsnote' + w.day + p.id, 0.3)) remember(w, p, first(giver) + ' paid for my bread when I had nothing.', { with: [giver.id], v: 1, i: 2, k: 'care' })
  return true
}

// When a staple runs short and someone unscrupulous has coin, goods move off the books.
function blackMarket(w) {
  const e = w.economy
  const scarce = ['grain', 'wood', 'potions', 'herbs'].find((k) => (e.shortDays[k] || 0) >= 3 || (k === 'grain' && e.taxRate > 0.2))
  if (!e.black && scarce) {
    const dealer = living(w).filter((p) => p.a < 40 && (p.desire === 'wealth' || p.c < 40) && p.coins > 15 && ageOf(w, p) >= 18).sort((a, b) => a.a - b.a)[0]
    if (dealer && chance(w, 'black' + w.day, 0.25)) {
      e.black = { dealer: dealer.id, name: dealer.name, good: scarce, since: w.day, profit: 0, buyers: 0 }
      remember(w, dealer, 'Started selling ' + GOODS[scarce].label.toLowerCase() + ' from the back of the cart. Twice the price, no questions.', { v: 1, k: 'scheme' })
    }
  }
  if (e.black) {
    const dealer = w.people[e.black.dealer]
    if (!dealer || ((e.shortDays[e.black.good] || 0) === 0 && w.day - e.black.since > 4)) { e.black = null; return }
    const buyers = living(w).filter((p) => p.needs.food < 40 && p.coins > 6).slice(0, 4)
    for (const b of buyers) { const cost = e.goods[e.black.good].price * 2; b.coins = r1(b.coins - cost); dealer.coins = r1(dealer.coins + cost); e.black.profit += cost; e.black.buyers++ }
    const guards = living(w).filter((p) => p.role === 'Guard' && !p.ill)
    if (guards.length && chance(w, 'caught' + w.day, 0.06 * guards.length)) {
      const g = guards[0]
      dealer.coins = r1(dealer.coins * 0.3); e.treasury = r1(e.treasury + dealer.coins)
      nudge(w, dealer, g, { resentment: 30 })
      dealer.renown -= 5
      chronicle(w, 'crime', 'Smuggler caught', first(g) + ' caught ' + dealer.name + ' selling ' + GOODS[e.black.good].label.toLowerCase() + ' off the books to ' + e.black.buyers + ' desperate customers. The council fined them heavily.', { people: [dealer.id, g.id], place: 'square' })
      e.black = null
    }
  }
}

// The council sets taxes and decides what the treasury is for. Its leader's
// temperament and the town's mood shape every decision.
function council(w) {
  const e = w.economy, c = w.council
  const leader = w.people[c.leader]
  if (!leader || w.day - c.since >= 40) return elect(w)
  const discontent = living(w).filter((p) => p.mood < -15 || p.needs.food < 30).length / Math.max(1, living(w).length)
  const greedy = leader.desire === 'wealth' || leader.a < 35
  let rate = e.taxRate
  if (e.treasury < 60) rate += 0.01
  else if (e.treasury > 400 && !greedy) rate -= 0.01
  if (greedy && chance(w, 'greed' + w.day, 0.1)) rate += 0.01
  if (discontent > 0.3) rate -= 0.015
  e.taxRate = r1(clamp(rate, 0.02, 0.4) * 100) / 100
  if (greedy && e.treasury > 120 && chance(w, 'skim' + w.day, 0.03)) {
    const take = r0(e.treasury * 0.08)
    e.treasury -= take; leader.coins += take; c.skimmed = (c.skimmed || 0) + take
  }
  c.discontent = r1(discontent * 100)
  // Protect the woods when they are failing; lift the ban when they recover.
  const forest = w.ecology.forest
  if (!c.fellingBan && forest < 35 && (leader.beliefs.includes('wild') || leader.c > 45 || forest < 22)) {
    c.fellingBan = w.day
    chronicle(w, 'politics', 'The council bans felling', leader.name + ' has forbidden cutting live trees in the Whispering Woods until they recover. The woodcutters are furious; timber will be dear.', { people: [leader.id], place: 'woodscamp' })
    for (const p of living(w)) if (p.role === 'Woodcutter') { nudge(w, p, leader, { resentment: 15 }); remember(w, p, 'The council banned felling. How am I to feed my family?', { with: [leader.id], v: -1, i: 2, k: 'politics' }) }
  } else if (c.fellingBan && forest > 55) {
    c.fellingBan = null
    chronicle(w, 'politics', 'The woods reopen', 'The forest has recovered enough for the council to lift the felling ban.', { place: 'woodscamp' })
  }
  if (discontent > 0.35 && e.taxRate > 0.18) {
    c.unrest = (c.unrest || 0) + 1
    if (c.unrest >= 6) {
      chronicle(w, 'politics', 'The village turns on its leader', 'With taxes at ' + r0(e.taxRate * 100) + '% and empty bellies, the village gathered on the square and demanded ' + leader.name + ' step down.' + (c.skimmed ? ' Missing coin from the treasury was the last straw.' : ''), { people: [leader.id], place: 'square' })
      leader.renown -= 20
      for (const p of living(w)) nudge(w, p, leader, { trust: -15, respect: -10 })
      c.unrest = 0
      return elect(w, leader.id)
    }
  } else c.unrest = Math.max(0, (c.unrest || 0) - 1)
}
export function elect(w, exclude) {
  const c = w.council
  const voters = living(w).filter((p) => ageOf(w, p) >= 18)
  const score = (p) => p.renown + voters.reduce((n, v) => n + (v.bonds[p.id]?.[2] || 0) * 0.3 + (v.bonds[p.id]?.[1] || 0) * 0.2, 0) / Math.max(1, voters.length) * 4 + p.c * 0.2 + ageOf(w, p) * 0.2 + unit(w, 'vote' + w.day + p.id) * 10
  const candidates = voters.filter((p) => p.id !== exclude && ageOf(w, p) >= 25).sort((a, b) => score(b) - score(a))
  const winner = candidates[0]
  if (!winner) return
  const before = w.people[c.leader]
  c.leader = winner.id; c.since = w.day; c.skimmed = 0
  c.past.unshift({ id: winner.id, name: winner.name, from: w.day }); if (c.past.length > 20) c.past.pop()
  winner.renown += 5
  for (const p of [winner]) remember(w, p, 'Chosen to lead the village council.', { v: 2, i: 3, k: 'politics' })
  if (!before || before.id !== winner.id) chronicle(w, 'politics', winner.name + ' leads the council', 'The village chose ' + winner.name + ', ' + winner.role.toLowerCase() + ', to lead the council' + (before ? ' after ' + before.name : '') + '. ' + (winner.a > 60 ? 'People expect a gentle hand.' : winner.a < 35 ? 'Some are already worried.' : 'Time will tell.'), { people: [winner.id], place: 'square' })
}
