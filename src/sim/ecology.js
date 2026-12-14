// Climate, land and wildlife. Weather here is the valley's climate record
// (rain, temperature, drought); the renderer's weather system can follow it.
import { hash, unit, chance, pick, between, clamp, r0, r1 } from './rng.js'
const r2 = (x) => Math.round(x * 100) / 100 + 0
import { chronicle } from './time.js'
import { living, remember } from './people.js'
import { damage } from './buildings.js'

export function makeEcology() {
  return { forest: 72, soil: 70, river: 60, fish: 70, pollution: 6, fields: 4, wildlife: { deer: 60, hares: 120, foxes: 14, wolves: 6, birds: 200 }, fires: 0, floods: 0, history: [] }
}
export function makeWeather() { return { kind: 'clear', rain: 0, temp: 12, drought: 0, wet: 0, forced: null } }

const CLIMATE = [ // per season: base temp, rain chance, storm chance
  [11, 0.35, 0.04], [21, 0.22, 0.07], [12, 0.4, 0.05], [1, 0.3, 0.03],
]
export function weatherDay(w) {
  const wx = w.weather, [temp, rainP, stormP] = CLIMATE[w.season]
  const k = 'wx' + w.day
  let kind = 'clear'
  const roll = unit(w, k)
  if (wx.forced && wx.forced.until > w.day) kind = wx.forced.kind
  else if (roll < stormP) kind = 'storm'
  else if (roll < rainP) kind = w.season === 3 && unit(w, k + 's') < 0.6 ? 'snow' : 'rain'
  else if (roll < rainP + 0.12) kind = 'fog'
  // Dry spells feed on themselves: a drought lowers the chance of rain.
  if ((kind === 'rain' || kind === 'storm') && wx.drought > 6 && unit(w, k + 'dry') < 0.5 && !(wx.forced?.until > w.day)) kind = 'clear'
  wx.kind = kind
  wx.rain = kind === 'storm' ? 1 : kind === 'rain' ? 0.6 : 0
  wx.temp = r1(temp + (unit(w, k + 't') - 0.5) * 8 - (kind === 'rain' ? 2 : 0))
  wx.drought = wx.rain ? Math.max(0, wx.drought - 5) : wx.drought + (w.season === 1 ? 1.2 : 0.6)
  wx.wet = r1(clamp(wx.wet * 0.7 + wx.rain * 1.5, 0, 5))
  if (r0(wx.drought) === 10) chronicle(w, 'climate', 'A long dry spell', 'No rain for many days. The river has dropped and the wheat is curling at the edges.', { place: 'barn' })
}

export function ecologyDay(w) {
  const e = w.ecology, wx = w.weather, s = w.season
  // River level and flooding.
  e.river = r1(clamp(e.river + wx.rain * 10 - (e.river - 20) * 0.05 - (wx.drought > 6 ? 0.4 : 0) + (s === 0 ? 0.8 : 0)))
  if (e.river > 92 && wx.rain && chance(w, 'flood' + w.day, 0.5)) {
    e.floods++
    for (const id of ['riverdock', 'c2', 'barn']) damage(w, w.buildings[id], between(w, 'flooddmg' + id + w.day, 8, 25), 'flood')
    e.soil = r1(clamp(e.soil + 6)) // silt
    w.economy.goods.grain.stock = r1(w.economy.goods.grain.stock * 0.85)
    chronicle(w, 'disaster', 'Silverstream bursts its banks', 'Brown water spread across the low fields and lapped at the doors on the river side. Grain was lost, but the silt will feed next year’s wheat.', { place: 'riverdock' })
  }
  // Soil: farming draws it down, fallow and rain restore it.
  e.soil = r1(clamp(e.soil - w.economy.goods.grain.made * 0.004 + (80 - e.soil) * 0.02 + wx.rain * 0.2 - (wx.drought > 8 ? 0.3 : 0), 10, 100))
  // Forest regrowth, faster at the edges of abandoned fields.
  const abandoned = Math.max(0, e.fields - living(w).filter((p) => p.role === 'Farmer').length)
  e.forest = r1(clamp(e.forest + 0.02 * Math.max(8, e.forest) * (1 - e.forest / 100) + abandoned * 0.04 + wx.rain * 0.05 - (wx.drought > 10 ? 0.1 : 0)))
  e.fields = Math.max(1, living(w).filter((p) => p.role === 'Farmer').length + 1)
  // Wildfire in a dry summer forest.
  if (wx.drought > 9 && s === 1 && chance(w, 'wildfire' + w.day, 0.06 + (wx.kind === 'storm' ? 0.2 : 0))) {
    const burnt = between(w, 'burn' + w.day, 6, 16)
    e.forest = r1(clamp(e.forest - burnt)); e.fires++
    e.wildlife.deer = r0(e.wildlife.deer * 0.75); e.wildlife.hares = r0(e.wildlife.hares * 0.7)
    damage(w, w.buildings.woodscamp, 30, 'wildfire')
    for (const p of living(w)) if (p.fear === 'fire') remember(w, p, 'Watched the smoke rise over the Whispering Woods all night.', { v: -1, i: 3, k: 'dread' })
    chronicle(w, 'disaster', 'Fire in the Whispering Woods', 'A wildfire swept through ' + burnt + '% of the woods. Ash fell on the square like grey snow, and the deer fled east.', { place: 'woodscamp' })
  }
  // Fish recover in a clean, full river.
  e.pollution = r1(clamp(e.pollution * 0.97 + living(w).length * 0.012 + (w.economy.goods.tools.made + w.economy.goods.potions.made) * 0.08 - wx.rain * 0.6))
  e.fish = r1(clamp(e.fish + 3 * (1 - e.fish / 100) * Math.min(1.2, 0.4 + e.river / 60) - e.pollution * 0.02))
  // Predator and prey (discrete Lotka-Volterra), bounded by forest habitat.
  const wl = e.wildlife, cap = Math.max(0.2, e.forest / 70), graze = Math.min(1.2, e.soil / 60)
  const h = wl.hares, d = wl.deer, f = wl.foxes, wo = wl.wolves
  wl.hares = r2(clamp(h + h * 0.08 * graze * (1 - h / (260 * cap)) - f * h * 0.0016, 6, 500))
  wl.deer = r2(clamp(d + d * 0.05 * (1 - d / (110 * cap)) - wo * d * 0.0022 - (w.hunters || 0), 4, 220))
  wl.foxes = r2(clamp(f + f * (h * 0.0004 - 0.035), 2, 70))
  wl.wolves = r2(clamp(wo + wo * (d * 0.0006 - 0.03), 1, 40))
  wl.birds = r2(clamp(wl.birds + wl.birds * 0.03 * (1 - wl.birds / (320 * cap)) - e.pollution * 0.2, 20, 600))
  // Migration: when the deer are gone, the wolves come closer to the farms.
  if (wl.deer < 15 && wl.wolves > 4 && chance(w, 'wolves' + w.day, 0.15)) {
    w.economy.goods.wool.stock = r1(w.economy.goods.wool.stock * 0.7)
    chronicle(w, 'wilds', 'Wolves at the sheepfold', 'With the deer thinned out, the wolves came down from the woods and took lambs from the high pasture.', { place: 'shelter' })
  }
  e.history.push({ d: w.day, f: r0(e.forest), s: r0(e.soil), r: r0(e.river), fi: r0(e.fish), p: r0(e.pollution), deer: wl.deer, wolves: wl.wolves })
  if (e.history.length > 160) e.history.shift()
}
