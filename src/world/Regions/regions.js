// Hand-authored world layout. Procedural noise shapes the land; this file decides
// WHERE things are so the geography reads as a deliberate composition.
// Coordinates: +x = east, -z = north. Playable area is [-200, 200] on both axes.

export const REGIONS = [
  { id: 'village', name: 'Mossmere Village', subtitle: 'Warm windows and quiet lanes', x: -18, z: 58, radius: 34, priority: 3 },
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
  // village -> east bridge -> Fernwood Hills
  [[-18, 58], [4, 52], [40, 47], [76, 50], [108, 58]],
  // village -> Heart Glade -> Whispering Woods
  [[-18, 58], [-28, 36], [-42, 16], [-66, 0], [-96, -6]],
  // woods -> ruins
  [[-96, -6], [-100, -46], [-108, -82], [-112, -110]],
  // Heart Glade -> lake observatory
  [[-42, 16], [-16, -14], [10, -44], [20, -80], [28, -104]],
  // hills -> lake north-east shore
  [[108, 58], [118, 12], [112, -36], [100, -54]],
  // village -> Mirror Pond
  [[-18, 58], [-20, 90], [-34, 124], [-40, 146]],
  // southern meadow loop across the second bridge
  [[-20, 90], [16, 104], [60, 110], [104, 96]],
]
export const PATH_WIDTH = 1.8

export const HEART_TREE = { x: -44, z: 12 }
export const OBSERVATORY = { x: 30, z: -112 }
export const RUINS_CIRCLE = { x: -112, z: -122 }

// Village layout around the square. rot = facing angle (radians, y-axis).
export const VILLAGE = {
  square: { x: -18, z: 58, radius: 9 },
  cottages: [
    { x: -4, z: 46, rot: -2.3, w: 4.4, d: 3.6, h: 2.6, style: 0 },
    { x: -8, z: 72, rot: -0.6, w: 5.2, d: 4, h: 2.8, style: 1 },
    { x: -32, z: 68, rot: 0.9, w: 4.2, d: 3.8, h: 2.4, style: 2 },
    { x: -34, z: 48, rot: 2.2, w: 4.8, d: 3.6, h: 2.7, style: 0 },
    { x: -20, z: 38, rot: 3.1, w: 4, d: 3.4, h: 2.5, style: 1 },
    { x: 2, z: 62, rot: -1.4, w: 3.8, d: 3.4, h: 2.3, style: 2, shop: true },
    { x: -26, z: 82, rot: 0.2, w: 4.6, d: 3.8, h: 2.6, style: 0 },
    { x: -42, z: 60, rot: 1.6, w: 3.8, d: 3.2, h: 2.3, style: 1, shop: true },
  ],
}

export const WINDMILLS = [
  { x: 96, z: 30, rot: 0.6 },
  { x: 132, z: 74, rot: -0.4 },
  { x: 74, z: 86, rot: 1.2 },
]
