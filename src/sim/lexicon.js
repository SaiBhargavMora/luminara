// Word banks for procedural people, places, creatures and events. Original to Luminara.
export const FORENAMES = {
  f: 'Alys Briony Calla Dessa Elowyn Fenna Gisla Hesper Ilse Juno Kestrel Liesel Marigold Nim Odile Perrin Quilla Rhosyn Saffi Tamsin Ulla Verity Wenna Yarrow Zinnia Agnes Bettony Clem Dulcie Edda Fable Greta Honor Ivy Jessamy Linnet Merry Nettle Orla Posy Rue Sorrel Tilda Una Vesper Willa'.split(' '),
  m: 'Aldo Bastian Caddoc Dunstan Emrys Fitz Garrick Hal Ivo Jory Kester Lowen Madoc Niall Osric Penhal Quent Rafe Silas Teague Ulric Vance Wystan Yorick Abner Barnaby Cuthbert Digory Ebb Falk Gideon Hollis Isak Jasper Lark Merrick Ned Orrin Piers Rook Sennen Tobias Wat Bramwell'.split(' '),
}
export const SURNAMES = 'Applewhite Barleycorn Candlewick Dewberry Eelgrass Fallowmere Gorsedale Hearthstone Inkwell Juniper Kettleby Lanternfield Millrace Nettlebed Oakapple Pennywhistle Quillfeather Rushlight Saltmarsh Tallowby Underbough Vellum Willowmere Yewdale Coldharbour Dimbleby Fernsby Greycloak Hollowell Larkspur Mossbank Orchard Puddlefoot Ravensdale Starling Thimble Wainwright'.split(' ')

export const ROLES = {
  // role: [workplace, goods produced per day, skill name]
  Baker: ['bakery', { bread: 6 }, 'Baking', { grain: 3 }],
  Innkeeper: ['inn', { meals: 6 }, 'Hospitality', { bread: 2, fish: 1, cider: 1 }],
  Shopkeeper: ['store', { tools: 0.6 }, 'Trade', {}],
  Alchemist: ['potion', { potions: 1.2 }, 'Alchemy', { herbs: 1 }],
  Florist: ['flowers', { herbs: 2, flowers: 2 }, 'Gardening', {}],
  Librarian: ['library', { lore: 1 }, 'Scholarship', {}],
  Smith: ['smith', { tools: 1.2 }, 'Smithing', { iron: 1, wood: 0.5 }],
  Farmer: ['barn', { grain: 13, cider: 1 }, 'Husbandry', {}],
  'Market trader': ['square', { trade: 1 }, 'Haggling', {}],
  Weaver: ['square', { cloth: 1.5 }, 'Weaving', { wool: 1 }],
  Fisherman: ['riverdock', { fish: 5 }, 'Fishing', {}],
  Stargazer: ['library', { lore: 0.6 }, 'Starlore', {}],
  Woodcutter: ['woodscamp', { wood: 6 }, 'Forestry', {}],
  Mason: ['square', { stone: 3 }, 'Masonry', {}],
  Shepherd: ['shelter', { wool: 3 }, 'Shepherding', {}],
  Miner: ['hilltower', { iron: 2, stone: 2 }, 'Mining', {}],
  Builder: ['square', {}, 'Building', {}],
  Healer: ['potion', {}, 'Healing', { herbs: 0.5 }],
  Guard: ['gatetower', {}, 'Swordwork', {}],
  Child: [null, {}, 'Play', {}],
  Elder: [null, {}, 'Storytelling', {}],
}
// Roles a new adult may take, weighted by what the town needs.
export const TRADES = ['Farmer', 'Woodcutter', 'Mason', 'Builder', 'Fisherman', 'Weaver', 'Shepherd', 'Miner', 'Healer', 'Guard', 'Baker', 'Smith']

export const TRAIT_WORDS = ['Kind', 'Bold', 'Curious', 'Dreamy', 'Patient', 'Wry', 'Stubborn', 'Shy', 'Cheerful', 'Daring', 'Generous', 'Meticulous', 'Restless', 'Gentle', 'Sly', 'Loyal']
export const TRAIT_BIAS = {
  Kind: { a: 22, n: -6 }, Bold: { e: 16, n: -16 }, Curious: { o: 24 }, Dreamy: { o: 18, c: -14 }, Patient: { c: 14, n: -14, a: 8 },
  Wry: { o: 8, a: -8 }, Stubborn: { a: -16, c: 8 }, Shy: { e: -26, n: 10 }, Cheerful: { e: 18, n: -18 }, Daring: { e: 10, o: 12, n: -10, c: -8 },
  Generous: { a: 20 }, Meticulous: { c: 26 }, Restless: { o: 12, c: -16, n: 8 }, Gentle: { a: 16, e: -6 }, Sly: { a: -22, o: 6 }, Loyal: { a: 10, c: 12 },
}
export const FACETS = [['o', 'Openness', 'Curious', 'Set in their ways'], ['c', 'Diligence', 'Careful', 'Careless'], ['e', 'Sociability', 'Outgoing', 'Reserved'],
  ['a', 'Warmth', 'Warm', 'Prickly'], ['n', 'Nerves', 'Anxious', 'Steady']]

export const FEARS = {
  beasts: 'Creatures from the wild', dark: 'The dark under the old stones', poverty: 'An empty purse', sickness: 'Falling ill', loneliness: 'Being alone',
  loss: 'Losing family', war: 'Soldiers on the road', storms: 'Thunderstorms', forgotten: 'Being forgotten', fire: 'Fire',
}
export const DESIRES = {
  love: 'To be loved', family: 'A family of their own', wealth: 'A comfortable fortune', renown: 'A name the valley remembers', mastery: 'Mastery of their craft',
  knowledge: 'Answers to old questions', peace: 'A quiet life', adventure: 'Adventure beyond the hills', belonging: 'A place to belong', stars: 'To touch a fallen star',
}
// Opposed beliefs share a theme and differ in sign.
export const BELIEFS = {
  stars: ['The four planets guide our lives', 'sky', 1], chance: ['The sky is just weather and light', 'sky', -1],
  guard: ['Magic should be kept by the few', 'magic', -1], share: ['Magic belongs to everyone', 'magic', 1],
  wild: ['Every creature has its place', 'wild', 1], hunt: ['Beasts must be kept beyond the walls', 'wild', -1],
  coin: ['Coin settles every argument', 'coin', 1], gift: ['A gift binds better than a debt', 'coin', -1],
  elders: ['The council knows best', 'order', 1], free: ['No one should rule a free village', 'order', -1],
  old: ['The old ways are best', 'change', -1], new: ['Tomorrow is better than yesterday', 'change', 1],
}
export const HOBBIES = ['Fiddle music', 'Storytelling', 'Herb lore', 'Woodcarving', 'Swordplay', 'Old runes', 'Cooking', 'Gardening', 'Boating', 'Stargazing', 'Knitting', 'Kite flying']
export const DISEASES = [['the grey cough', 'A dry cough that settles in the chest for days'], ['marsh fever', 'Chills and fever that rise from the wet ground'],
  ['the slumber sickness', 'A heavy drowsiness that keeps people abed past noon'], ['ember pox', 'Hot red spots that itch and burn'], ['the weeping chill', 'Streaming eyes and a cold no hearth can reach']]

export const PLACE_WORDS = {
  pre: 'Amber Bracken Cinder Dusk Ember Fern Gloam Heather Iron Lantern Moss Nettle Oak Pale Quiet Rook Salt Thorn Umber Vale Wick Yew Star Brook'.split(' '),
  post: 'ford stead hollow wick mere combe field holt brook ley ridge cross well bury'.split(' '),
}
