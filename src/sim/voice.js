// What a villager might say, drawn from their actual life in the simulation.
// Returns null when there is nothing in particular on their mind, so the
// authored lines in villagers.js remain the default.
import { hash } from './rng.js'
import { byVillager, describeIntent } from './world.js'
import { first } from './people.js'

const lower = (s) => s[0].toLowerCase() + s.slice(1)
export function dialogueFor(w, villagerId, salt = 0) {
  const p = w && byVillager(w, villagerId)
  if (!p) return null
  const o = w.people[p.intent.target]
  const roll = hash(w.seed, 'say' + p.id + w.day + ':' + salt) % 100
  const lines = []
  if (p.ill) lines.push('Forgive me, I have ' + p.ill.name + '. Keep your distance.', 'The alchemist says rest and broth. I say this ' + p.ill.name + ' can go back where it came from.')
  if (p.grief) lines.push('I keep setting a place for ' + p.grief.name.split(' ')[0] + '.', p.grief.name + ' used to sit right where you are standing.')
  if (o && p.intent.k === 'court') lines.push('Have you seen ' + first(o) + ' today? No reason. Just asking.')
  if (o && p.intent.k === 'propose') lines.push('If I asked ' + first(o) + ' a certain question, what do you think the answer would be?')
  if (o && (p.intent.k === 'avoid' || p.intent.k === 'scheme')) lines.push('If you see ' + first(o) + ', you did not see me.', 'I would not trust ' + o.name + ' with a bucket of water.')
  if (o && p.intent.k === 'mend') lines.push('I said things to ' + first(o) + ' I should not have. I mean to put it right.')
  if (o && p.intent.k === 'guard') lines.push(o.name + ' has been spending a lot of time at our door lately.')
  if (p.intent.k === 'scrape') lines.push('Bread is ' + w.economy.goods.bread.price + ' coins a loaf now. I remember when it was one.')
  if (p.intent.k === 'master') lines.push('I am close to something with my work. Very close.')
  if (p.intent.k === 'leave') lines.push('Sometimes I think about packing a cart and leaving the valley.')
  if (w.threat && w.day - w.threat.day < 3) { const s = w.species.find((x) => x.id === w.threat.species); if (s) lines.push('Did you hear? A ' + s.name + ' came out of ' + (s.habitat === 'woods' ? 'the woods' : 'the wild') + '. Lock your door tonight.') }
  if (w.illness && !p.ill) lines.push('Half the lane has ' + w.illness.name + '. Wash your hands, traveller.')
  const news = w.chronicle.find((e) => e.weight >= 2 && w.day - e.day <= 2 && !e.people.includes(p.id))
  if (news) lines.push('Have you heard? ' + news.title + '.')
  const mem = p.mem.find((m) => m.i >= 3 && w.day - m.day <= 3)
  if (mem && (mem.k === 'love' || mem.k === 'family')) lines.push('Best week of my life. ' + mem.text)
  if (lines.length && roll >= 35) return lines[(roll + salt) % lines.length]
  // Nothing pressing: everyday talk from their wants, work, weather and people.
  const daily = everyday(w, p)
  if (!daily.length || roll < 20) return null
  return daily[((roll >> 2) + salt) % daily.length]
}

const WANTS = {
  love: 'Do you believe a person can find love late? I ask for a friend.', family: 'I would like a house full of children one day. Noisy ones.',
  wealth: 'One good season and I could put coin aside for once.', renown: 'One day they will tell stories about me in that inn. You watch.',
  mastery: 'There is always one more thing to learn about the work.', knowledge: 'Nobody knows who raised the old stones. Doesn\'t that bother you?',
  peace: 'A quiet day is the best kind of day.', adventure: 'I envy you travellers. The furthest I have been is the next valley.',
  belonging: 'This valley has been good to me. I would not live anywhere else.', stars: 'Some nights the sky is so bright I think I could reach up and take a star.',
}
const FEARS_SAID = {
  beasts: 'I do not go past the treeline after dusk. Not for anyone.', dark: 'Never walk near the old stones at night.', poverty: 'Every coin counts in my house.',
  sickness: 'Wash your hands before you eat. I am serious.', loneliness: 'Stay a while, if you like. It is nice to have someone to talk to.',
  loss: 'Hold on to the people you love, traveller.', war: 'They say there is trouble on the roads. I hope it stays there.',
  storms: 'I hate thunder. My grandmother said it was the hills arguing.', forgotten: 'Do you think anyone will remember us in a hundred years?', fire: 'Watch your lantern near the hay.',
}
const WEATHER_SAID = { rain: 'Good for the fields, bad for my boots.', storm: 'Stay off the hills when it is like this.', snow: 'Snow already. Bring the goats in.', fog: 'You could lose a cow in this fog.', clear: 'A fine day. The kind you remember in winter.' }
function everyday(w, p) {
  const out = []
  if (WANTS[p.desire]) out.push(WANTS[p.desire])
  if (FEARS_SAID[p.fear]) out.push(FEARS_SAID[p.fear])
  if (WEATHER_SAID[w.weather.kind]) out.push(WEATHER_SAID[w.weather.kind])
  if (p.hobby && p.hobby[1] > 25) out.push('If you ever want to learn ' + p.hobby[0].toLowerCase() + ', come and find me.')
  if (p.skill > 70) out.push('Twenty years at this trade and my hands still surprise me.')
  else if (p.skill < 30 && p.role !== 'Child') out.push('I am still learning the work. Do not tell anyone.')
  if (p.needs.rest < 30) out.push('I could sleep standing up.')
  if (p.needs.company > 75) out.push('Good to see a friendly face.')
  let best = null, bestAff = 40, worst = null, worstRes = 40
  for (const [id, v] of Object.entries(p.bonds)) {
    const o = w.people[id]; if (!o) continue
    if (v[0] > bestAff) { bestAff = v[0]; best = o }
    if (v[3] > worstRes) { worstRes = v[3]; worst = o }
  }
  if (best) out.push('If you need anything, ask ' + first(best) + '. Good heart, that one.')
  if (worst) out.push('Between us, ' + first(worst) + ' and I do not see eye to eye.')
  return out
}
export { describeIntent }
