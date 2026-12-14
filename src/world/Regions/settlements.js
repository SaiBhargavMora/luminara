// Hand-planned settlement layout (pure data). Shops face the main street, the
// square is the social centre, cottages sit in quieter clusters with gardens.
// rot: facing direction of the front door (0 = +z/south, PI/2 = +x/east, PI = north, -PI/2 = west).
// Every footprint here also becomes a terrain "pad" so buildings sit on level ground.

import { WINDMILLS } from './regions.js'

const S = 0.278 // main street runs ESE; shops on its north side face this way
const N = S - Math.PI

export const SQUARE = { x: -18, z: 58, radius: 11.5 }

export const BUILDINGS = [
  // --- Around the square ---------------------------------------------------
  { id: 'inn', name: 'The Sleeping Comet Inn', subtitle: 'Warm hearth, cold cider, old stories', kind: 'inn', x: -15.5, z: 41.5, rot: 0, w: 9.5, d: 6.2 },
  { id: 'library', name: 'The Starlit Archive', subtitle: 'Every map of Luminara, and some that lie', kind: 'library', x: -35, z: 58, rot: Math.PI / 2, w: 7, d: 6.5 },
  // --- Main street, north side ----------------------------------------------
  { id: 'store', name: 'Bramblewick General Store', subtitle: 'Rope, lamp oil, and everything else', kind: 'store', x: -1.5, z: 46.5, rot: S, w: 6.2, d: 5 },
  { id: 'potion', name: 'The Violet Alembic', subtitle: 'Potions brewed by starlight', kind: 'potion', x: 8.2, z: 43.6, rot: S, w: 4.6, d: 4.6 },
  { id: 'flowers', name: 'Petal & Root', subtitle: 'Seeds, bulbs and impossible flowers', kind: 'flowers', x: 16.5, z: 41.3, rot: S, w: 5, d: 4.2 },
  // --- Main street, south side ----------------------------------------------
  { id: 'bakery', name: 'Honeycrust Bakery', subtitle: 'The smell reaches the bridge', kind: 'bakery', x: -3, z: 64.5, rot: N, w: 5.6, d: 4.6 },
  { id: 'smith', name: 'Emberfall Forge', subtitle: 'Hammer and spark from dawn to dusk', kind: 'smith', x: 7.5, z: 61.5, rot: N, w: 6.4, d: 5 },
  // --- Residential: south lane ----------------------------------------------
  { id: 'c1', kind: 'cottage', x: -31, z: 76, rot: Math.PI / 2, w: 5, d: 4.2, style: 0 },
  { id: 'c2', kind: 'cottage', x: -8.5, z: 79, rot: -Math.PI / 2, w: 4.6, d: 4, style: 1 },
  { id: 'c3', kind: 'cottage', x: -33, z: 90, rot: Math.PI / 2 - 0.2, w: 4.4, d: 3.8, style: 2 },
  { id: 'c4', kind: 'cottage', x: -12, z: 101, rot: Math.PI - 0.15, w: 5.2, d: 4.2, style: 3 },
  { id: 'c5', kind: 'cottage', x: -40, z: 103, rot: 0.9, w: 4.2, d: 3.6, style: 1 },
  // --- Residential: north lane toward the Heart Glade --------------------------
  { id: 'c6', kind: 'cottage', x: -37, z: 36, rot: Math.PI / 2 + 0.3, w: 4.6, d: 4, style: 2 },
  { id: 'c7', kind: 'cottage', x: -18, z: 27, rot: -Math.PI / 2 - 0.4, w: 4.8, d: 4, style: 0 },
  { id: 'c8', kind: 'cottage', x: -45, z: 48, rot: Math.PI / 2, w: 4.2, d: 3.8, style: 3 },
  // --- Farmstead -----------------------------------------------------------
  { id: 'barn', name: 'Thistledown Farm', subtitle: 'Wheat, pumpkins and one stubborn goat', kind: 'barn', x: 46, z: 78, rot: -Math.PI / 2, w: 7, d: 5.5 },
  { id: 'shed', kind: 'shed', x: 46.5, z: 89, rot: -Math.PI / 2, w: 3, d: 2.6 },
]

export const MARKET = [
  { x: -27, z: 67.5, rot: Math.PI - 0.35, goods: 'fruit', colors: ['#c86f6f', '#efe1c4'] },
  { x: -21.5, z: 69.8, rot: Math.PI - 0.1, goods: 'cloth', colors: ['#668F91', '#efe1c4'] },
  { x: -15.5, z: 70, rot: Math.PI + 0.12, goods: 'jars', colors: ['#9B85BB', '#efe1c4'] },
  { x: -10, z: 68, rot: Math.PI + 0.38, goods: 'bread', colors: ['#E5C991', '#c86f6f'] },
]

export const FIELDS = [
  { x: 32.3, z: 76, rot: 0.05, w: 5, d: 7, crop: 'wheat' },
  { x: 31, z: 86, rot: 0.05, w: 6, d: 6, crop: 'pumpkin' },
  { x: 50, z: 99, rot: 0.1, w: 10, d: 4, crop: 'lavender' },
  { x: -26, z: 83, rot: 0, w: 4, d: 3.5, crop: 'cabbage' },
]

// Structures outside the village: watchtowers, camps, docks, wells, overlooks, hidden places.
export const SITES = [
  { id: 'gatetower', kind: 'watchtower', x: -27, z: 22, rot: 0.6 },
  { id: 'hilltower', name: 'Fernwood Lookout', subtitle: 'The whole valley at your feet', kind: 'watchtower', x: 128, z: 34, rot: -0.4 },
  { id: 'rivercamp', name: 'Silverstream Camp', subtitle: 'Someone left the kettle warm', kind: 'camp', x: 41, z: 16, rot: -1.2 },
  { id: 'woodscamp', name: 'Woodcutters\' Clearing', subtitle: 'Axes rest, the forest listens', kind: 'camp', x: -74, z: 22, rot: 0.5 },
  { id: 'lakecamp', name: 'Stargazers\' Camp', subtitle: 'Best seats for a falling star', kind: 'camp', x: 56, z: -146, rot: 2.2 },
  { id: 'lakedock', name: 'Starfall Pier', subtitle: 'The boats drift toward the light', kind: 'dock', x: 39.5, z: -101, rot: Math.PI / 2 + 0.15, length: 11 },
  { id: 'riverdock', kind: 'dock', x: 31, z: 68, rot: -Math.PI / 2, length: 5 },
  { id: 'ponddock', kind: 'dock', x: -46, z: 143, rot: 0.79, length: 7 },
  { id: 'farmwell', kind: 'well', x: 43.2, z: 68.5, rot: 0.4 },
  { id: 'woodswell', kind: 'well', x: -58, z: 12, rot: 1.1 },
  { id: 'shelter', name: 'Shepherd\'s Rest', subtitle: 'A roof, a bench, a long view', kind: 'shelter', x: 136, z: 80, rot: 2.6 },
  { id: 'overlook', name: 'Comet Point', subtitle: 'Watch the sky turn', kind: 'overlook', x: 86, z: 20, rot: Math.PI },
  { id: 'garden', name: 'The Hidden Garden', subtitle: 'Someone still tends it', kind: 'garden', x: -128, z: 14, rot: 0 },
  { id: 'shrine', name: 'Mossy Shrine', subtitle: 'A candle that never burns down', kind: 'shrine', x: -92, z: -62, rot: 0.7 },
]

// Terrain pads (level building platforms). margin blends the pad into the land.
export const PADS = [
  ...WINDMILLS.map((w) => ({ x: w.x, z: w.z, rot: w.rot, hw: 3, hd: 3, margin: 5 })),
  ...BUILDINGS.map((b) => ({ x: b.x, z: b.z, rot: b.rot, hw: b.w / 2 + 1.6, hd: b.d / 2 + 2.6, margin: 4 })),
  ...SITES.filter((s) => ['watchtower', 'camp', 'well', 'shelter', 'overlook', 'garden', 'shrine'].includes(s.kind)).map((s) => ({ x: s.x, z: s.z, rot: s.rot, hw: s.kind === 'camp' ? 6 : 3, hd: s.kind === 'camp' ? 6 : 3, margin: 5 })),
  ...FIELDS.map((f) => ({ x: f.x, z: f.z, rot: f.rot, hw: f.w / 2 + 0.5, hd: f.d / 2 + 0.5, margin: 3 })),
]

// Named places for discovery toasts (beyond the regions).
export const POIS = [
  ...BUILDINGS.filter((b) => b.name).map((b) => ({ id: b.id, name: b.name, subtitle: b.subtitle, x: b.x, z: b.z, radius: 9 })),
  ...SITES.filter((s) => s.name).map((s) => ({ id: s.id, name: s.name, subtitle: s.subtitle, x: s.x, z: s.z, radius: 10 })),
  { id: 'square', name: 'Mossmere Square', subtitle: 'Market day, every day', x: SQUARE.x, z: SQUARE.z, radius: 7 },
]
