// The player's few, costly interventions. Favour grows slowly; each power
// nudges the world rather than controlling it.
import { chronicle } from './time.js'
import { living, remember, first } from './people.js'
import { clamp, between, r0 } from './rng.js'

export const POWERS = {
  bless: { cost: 30, label: 'Bless the village', text: 'Three days of good harvests, lifted spirits and gentle luck.' },
  curse: { cost: 30, label: 'Lay a curse', text: 'Sickness and bad luck stalk the village for five days.' },
  prosper: { cost: 35, label: 'Open the roads', text: 'Ten days of busy trade and richer work.' },
  migrate: { cost: 40, label: 'Call settlers', text: 'Word spreads of a good place to live. New families arrive.' },
  rain: { cost: 20, label: 'Bring rain', text: 'Three days of steady rain end a drought and fill the river.' },
  clear: { cost: 20, label: 'Clear the skies', text: 'Three dry, bright days.' },
  ward: { cost: 35, label: 'Ward the village', text: 'Five days of protection against beasts and raiders.' },
  threat: { cost: 25, label: 'Wake something old', text: 'A legendary creature stirs and comes to the valley.' },
  protect: { cost: 25, label: 'Watch over someone', text: 'One person is shielded from harm for twenty days.' },
  festival: { cost: 25, label: 'Inspire a festival', text: 'A night of music on the square. Friendships form, feuds soften.' },
}

export function use(w, key, targetId) {
  const p = POWERS[key]
  if (!p || w.favour < p.cost) return { ok: false, reason: 'Not enough favour' }
  w.favour -= p.cost
  w.interventions.unshift({ day: w.day, key, target: targetId ?? null }); if (w.interventions.length > 40) w.interventions.pop()
  const d = w.day
  if (key === 'bless') { w.harvestUntil = d + 3; for (const q of living(w)) q.mood = clamp(q.mood + 8, -60, 60); chronicle(w, 'magic', 'A blessing on ' + w.name, 'Golden light lay over the fields at dawn. People woke feeling lucky without knowing why.', { place: 'square' }) }
  if (key === 'curse') { w.curse = d + 5; for (const q of living(w)) q.mood = clamp(q.mood - 8, -60, 60); chronicle(w, 'magic', 'A shadow over ' + w.name, 'Milk soured, dogs howled at noon, and the old women began hanging iron over doors.', { place: 'square' }) }
  if (key === 'prosper') { w.prosperUntil = d + 10; chronicle(w, 'trade', 'The roads are busy', 'Pedlars and carters are suddenly everywhere. Business is good.', { place: 'square' }) }
  if (key === 'migrate') { w.migrateUntil = d + 10; w.settlersArriving = (w.settlersArriving || 0) + 2; chronicle(w, 'society', 'Word spreads', 'Travellers carry stories of ' + w.name + ' to the lowlands. Families are packing their carts.', {}) }
  if (key === 'rain' || key === 'clear') { w.weather.forced = { kind: key === 'rain' ? 'rain' : 'clear', until: d + 3 }; chronicle(w, 'climate', key === 'rain' ? 'The rain comes' : 'The skies clear', key === 'rain' ? 'Clouds rolled in over Fernwood and stayed.' : 'The clouds broke apart and did not come back.', {}) }
  if (key === 'ward') { w.wardUntil = d + 5; chronicle(w, 'magic', 'A ward over ' + w.name, 'A faint shimmer hangs over the rooftops. Beasts and raiders will find the village hard going.', { place: 'gatetower' }) }
  if (key === 'threat') {
    const s = w.species.find((x) => x.legend && !x.present) || w.species.find((x) => x.legend) || w.species[0]
    s.present = false; s.returnDay = d + 1
    const c = s.individuals.find((i) => i.alive); if (c) c.hunger = 70
  }
  if (key === 'protect') {
    const q = w.people[targetId]
    if (q) { w.protected[q.id] = d + 20; remember(w, q, 'Felt, for no reason, that someone was watching over me.', { v: 1, i: 2, k: 'wonder' }) }
  }
  if (key === 'festival') {
    const all = living(w)
    for (const a of all) { a.needs.company = clamp(a.needs.company + 30); a.mood = clamp(a.mood + 10, -60, 60); for (const v of Object.values(a.bonds)) v[3] = r0(v[3] * 0.8) }
    chronicle(w, 'society', 'A festival on the square', 'Lanterns, fiddles and too much cider. ' + (all[between(w, 'fest' + d, 0, all.length - 1)] ? first(all[between(w, 'fest' + d, 0, all.length - 1)]) + ' danced on a table.' : ''), { place: 'square' })
  }
  return { ok: true }
}
