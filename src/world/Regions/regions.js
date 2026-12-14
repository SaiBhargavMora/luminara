// Hand-authored world layout. Procedural noise shapes the land; this file decides
// WHERE things are so the geography reads as a deliberate composition.
// Coordinates: +x = east, -z = north. Playable area is [-200, 200] on both axes.

export const REGIONS = [
  { id: 'village', name: 'Mossmere Village', subtitle: 'Warm windows and quiet lanes', x: -14, z: 64, radius: 44, priority: 3 },
  { id: 'heart', name: 'The Heart Glade', subtitle: 'Where the first light woke', x: -44, z: 12, radius: 16, priority: 4 },
  { id: 'woods', name: 'Whispering Woods', subtitle: 'The trees remember', x: -96, z: -8, radius: 72, priority: 2 },
  { id: 'hills', name: 'Fernwood Hills', subtitle: 'Wind over the meadows', x: 108, z: 58, radius: 78, priority: 1 },
  { id: 'ruins', name: 'The Old Ruins', subtitle: 'Stones older than maps', x: -112, z: -122, radius: 46, priority: 3 },
  { id: 'lake', name: 'Starfall Lake', subtitle: 'The sky, twice', x: 86, z: -100, radius: 58, priority: 3 },
  { id: 'pond', name: 'Mirror Pond', subtitle: 'Still water at the river\'s end', x: -30, z: 158, radius: 20, priority: 3 },
]

// Silverstream: flows out of Starfall Lake, past the village, into Mirror Pond.
export const RIVER = {
  id: 'river', name: 'Silverstream', subtitle: 'It carries the stars downhill',
  points: [
    [62, -66], [44, -46], [26, -20], [22, 8], [30, 34], [26, 60], [12, 90], [-4, 116], [-20, 138], [-30, 158],
  ],
  width: 4.6,
}

export const LAKE = { x: 86, z: -100, radius: 44, depth: -4.6 }
export const POND = { x: -30, z: 160, radius: 15, depth: -3 }

export const ISLANDS = [
  { x: 98, z: -112, radius: 10, height: 7.5 },
  { x: 70, z: -120, radius: 6, height: 5.5 },
  { x: 104, z: -78, radius: 4.5, height: 4.2 },
]

export const PATHS = [
  // village main street -> east bridge -> Fernwood Hills
  [[-18, 58], [-6, 56], [8, 52.2], [22, 48.4], [40, 47], [76, 50], [108, 58]],
  // village -> Heart Glade -> Whispering Woods
  [[-18, 58], [-28, 36], [-42, 16], [-66, 0], [-96, -6]],
  // woods -> ruins
  [[-96, -6], [-100, -46], [-108, -82], [-112, -110]],
  // Heart Glade -> lake observatory
  [[-42, 16], [-16, -14], [10, -44], [20, -80], [28, -104]],
  // hills -> lake north-east shore
  [[108, 58], [118, 12], [112, -36], [100, -54]],
  // village -> Mirror Pond
  [[-18, 58], [-20, 90], [-34, 124], [-44, 140]],
  // southern meadow loop across the second bridge
  [[-20, 90], [16, 104], [60, 110], [104, 96]],
  // farm lane: main street -> Thistledown Farm -> southern loop
  [[40, 47], [37.5, 66], [38.5, 84], [42, 108]],
]
export const PATH_WIDTH = 1.8

// Small forest streams (shallow, wadeable) and cascades where water drops.
export const STREAMS = [
  { id: 'woodstream', points: [[-91, -94], [-86, -80], [-81, -64], [-75, -48], [-70, -36]], width: 1.6 },
  { id: 'lakefalls', points: [[96, -158], [94, -150], [92, -143]], width: 2 },
]
export const FOREST_POND = { x: -69, z: -31, radius: 9, depth: -1.4 }
// Raised rock shelves that create waterfalls; each has a small pool on top.
export const CLIFFS = [
  { id: 'starfallFalls', name: 'Starfall Falls', subtitle: 'The lake is fed by the sky', x: 97, z: -166, radius: 16, height: 15, pool: { x: 96, z: -161, radius: 4.2, level: 13.2 }, fall: { from: [95.5, -157.5], to: [93, -146] } },
  { id: 'ruinsFalls', name: 'Whisperfall', subtitle: 'Water leaving the old stones', x: -98, z: -106, radius: 7, height: 1.5, pool: { x: -97, z: -104, radius: 4, level: 8.2 }, fall: { from: [-95, -100], to: [-90.5, -91] } },
]

export const HEART_TREE = { x: -44, z: 12 }
export const OBSERVATORY = { x: 30, z: -112 }
export const RUINS_CIRCLE = { x: -112, z: -122 }

export const WINDMILLS = [
  { x: 96, z: 30, rot: 0.6 },
  { x: 132, z: 74, rot: -0.4 },
  { x: 74, z: 86, rot: 1.2 },
]
