// The people of Mossmere: who they are, what they look like, where they live and
// work, and how they spend a day. Schedules are lists of [hour, activity]; the
// last entry at or before the current hour applies (wrapping past midnight).
//
// Activities
//   { in: buildingId, spot, clip }        inside a building (spot = interior spot name or 'seat'/'bed')
//   { at: navNodeKey, clip, face }        at a place outdoors (face: yaw in radians, or a node key to face)
//   { square: true }                       socialising on the square in small groups
//   { wander: true }                       strolling between lanes, stalls and the square
// Leisure activities (square, wander) move indoors to the inn when it rains.

const SKIN = ['#f1d2b6', '#e3b48f', '#c98e66', '#9a6646', '#f5dcc6', '#d7a37c']
const HAIR = { black: '#1e1a18', brown: '#5a3a24', auburn: '#8a3f24', blond: '#d8b46a', grey: '#a8a29a', white: '#e8e4dc', dark: '#33241a' }

export const VILLAGERS = [
  { id: 'marla', name: 'Marla Honeycrust', role: 'Baker', home: 'c2',
    look: { skin: SKIN[0], hair: HAIR.auburn, hairStyle: 'bun', shirt: '#e8dcc6', skirt: '#8a5a4a', apron: '#f4efe6', sleeves: 'short', height: 0.97, width: 1.08, hat: 'kerchief', hatColor: '#c86f6f' },
    day: [[0, { in: 'c2', spot: 'bed', clip: 'sleep' }], [5, { in: 'bakery', spot: 'workbench', clip: 'knead' }], [9, { in: 'bakery', spot: 'keeper', clip: 'idle' }], [14.5, { at: 'stall:3:vendor', clip: 'idle', face: 'stall' }], [17, { square: true }], [19, { in: 'inn', spot: 'seat', clip: 'sit' }], [21, { in: 'c2', spot: 'living', clip: 'idle' }], [22, { in: 'c2', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['The first loaves came out at dawn. Try the starfall loaf, it is still warm.', 'Flour everywhere, as usual. Mind your coat.'], greet: ['Morning, traveller!', 'You look like someone who needs bread.'], rain: ['Rain is good for the wheat and bad for my hair.'], evening: ['My feet have walked to the moon and back today.'] } },
  { id: 'tobin', name: 'Tobin Ashgrove', role: 'Innkeeper', home: 'inn',
    look: { skin: SKIN[1], hair: HAIR.grey, hairStyle: 'bald', beard: HAIR.grey, shirt: '#f0e6d2', vest: '#5e4434', trousers: '#3b3530', apron: '#d8c8b0', height: 1.0, width: 1.18, belt: '#3a2a20' },
    day: [[0, { in: 'inn', spot: 'bed', clip: 'sleep' }], [6.5, { in: 'inn', spot: 'keeper', clip: 'idle' }], [10, { at: 'well:farmwell', clip: 'idle' }], [10.7, { in: 'inn', spot: 'keeper', clip: 'talk' }], [16, { in: 'inn', spot: 'stove', clip: 'stir' }], [17.5, { in: 'inn', spot: 'keeper', clip: 'talk' }]],
    lines: { work: ['Cider, stew, or a story? I have all three, and only the stew is honest.', 'The Comet has had a fire in that hearth for ninety years.'], greet: ['Welcome to the Sleeping Comet!', 'Come in out of the weather.'], rain: ['Rain brings custom. I do not complain.'], evening: ['The aurora was bright last night. The goat was in here again.'] } },
  { id: 'wren', name: 'Wren Bramblewick', role: 'Shopkeeper', home: 'c1',
    look: { skin: SKIN[4], hair: HAIR.brown, hairStyle: 'short', shirt: '#668F91', trousers: '#4a3a2e', apron: '#7a5a44', height: 1.02, width: 0.98, hat: 'cap', hatColor: '#4d6472' },
    day: [[0, { in: 'c1', spot: 'bed', clip: 'sleep' }], [6.5, { in: 'c1', spot: 'stove', clip: 'stir' }], [7.5, { in: 'store', spot: 'keeper', clip: 'idle' }], [12, { at: 'stall:1:customer', clip: 'talk', face: 'stall' }], [13, { in: 'store', spot: 'keeper', clip: 'idle' }], [18, { square: true }], [20, { in: 'inn', spot: 'seat', clip: 'sit' }], [22.5, { in: 'c1', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['Rope, lamp oil, boots, maps that only mostly lie. What do you need?', 'If I do not stock it, you did not need it.'], greet: ['Ah, a new face!', 'Good day to you.'], rain: ['Lamp oil sells well when it rains. People like a warm window.'], evening: ['Shop is shut. Even shopkeepers need cider.'] } },
  { id: 'isolde', name: 'Isolde Vey', role: 'Alchemist', home: 'c6',
    look: { skin: SKIN[5], hair: HAIR.black, hairStyle: 'long', shirt: '#4b2e6e', skirt: '#2a1a40', sleeves: 'long', height: 1.03, width: 0.94, hat: 'brim', hatColor: '#2a1a40' },
    day: [[0, { in: 'potion', spot: 'cauldron', clip: 'stir' }], [2, { in: 'c6', spot: 'bed', clip: 'sleep' }], [9.5, { in: 'potion', spot: 'workbench', clip: 'stir' }], [13, { in: 'library', spot: 'reader', clip: 'read' }], [15, { in: 'potion', spot: 'cauldron', clip: 'stir' }], [19.5, { wander: true }], [21, { in: 'potion', spot: 'cauldron', clip: 'stir' }]],
    lines: { work: ['Do not touch the teal one. Or the violet one. Honestly, touch nothing.', 'Solune is high tonight. The tinctures will settle beautifully.'], greet: ['You have starlight on your coat.', 'Hm. Curious.'], rain: ['Rainwater from a slate roof makes a fine base. Do not ask why.'], evening: ['The best brewing happens when everyone else is asleep.'] } },
  { id: 'fern', name: 'Fern Petalworth', role: 'Florist', home: 'c3',
    look: { skin: SKIN[2], hair: HAIR.auburn, hairStyle: 'long', shirt: '#a7bd8a', skirt: '#5e7f4a', apron: '#d5b6c8', sleeves: 'short', height: 0.95, width: 0.92 },
    day: [[0, { in: 'c3', spot: 'bed', clip: 'sleep' }], [6, { at: 'field:2:1', clip: 'farm', face: 'field' }], [8, { in: 'flowers', spot: 'workbench', clip: 'knead' }], [11, { in: 'flowers', spot: 'keeper', clip: 'idle' }], [16, { square: true }], [18.5, { in: 'c3', spot: 'stove', clip: 'stir' }], [20, { in: 'c3', spot: 'living', clip: 'idle' }], [21.5, { in: 'c3', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['The starbells only open after dark. Come back tonight!', 'Twilight roses sulk if you water them at noon.'], greet: ['Oh, hello! Mind the seedlings.', 'Lovely day for growing things.'], rain: ['The garden is drinking. So am I. Tea, mostly.'], evening: ['Smell that? Night jasmine.'] } },
  { id: 'quillon', name: 'Archivist Quillon', role: 'Librarian', home: 'c8',
    look: { skin: SKIN[0], hair: HAIR.white, hairStyle: 'short', beard: HAIR.white, shirt: '#26365e', trousers: '#2a2a35', sleeves: 'long', height: 0.96, width: 0.9, belt: '#E5C991' },
    day: [[0, { in: 'c8', spot: 'bed', clip: 'sleep' }], [7.5, { in: 'library', spot: 'keeper', clip: 'read' }], [12, { in: 'inn', spot: 'seat', clip: 'sit' }], [13, { in: 'library', spot: 'reader', clip: 'read' }], [17, { wander: true }], [18.5, { in: 'library', spot: 'keeper', clip: 'read' }], [21, { in: 'c8', spot: 'living', clip: 'read' }], [23, { in: 'c8', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['Every map of Luminara is here, including several that are wrong on purpose.', 'Quiet, please. The books are thinking.'], greet: ['Ah. A reader, I hope.', 'Good day. Wipe your boots.'], rain: ['Rain is the best weather for reading. And for leaking roofs. I must check the east wing.'], evening: ['The constellations have moved two hand-spans since I was a boy. Or I have.'] } },
  { id: 'brann', name: 'Brann Emberfall', role: 'Smith', home: 'c7',
    look: { skin: SKIN[3], hair: HAIR.black, hairStyle: 'short', beard: HAIR.dark, shirt: '#8a5a3c', trousers: '#2e2a28', apron: '#3a2e28', sleeves: 'short', height: 1.07, width: 1.2, belt: '#2a2018' },
    day: [[0, { in: 'c7', spot: 'bed', clip: 'sleep' }], [6, { at: 'anvil', clip: 'hammer', face: 'anvil' }], [12, { in: 'inn', spot: 'seat', clip: 'sit' }], [13, { at: 'anvil', clip: 'hammer', face: 'anvil' }], [18, { in: 'inn', spot: 'seat', clip: 'sit' }], [22, { in: 'c7', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['Hinges for the new barn doors. Then a kettle. Then, if the stars allow, a sword.', 'Stand back from the sparks.'], greet: ['Hah! Strong coat. Good stitching.', 'Mornin\'.'], rain: ['The forge does not care about rain. Neither do I.'], evening: ['Arms like lead. Cider like gold.'] } },
  { id: 'hob', name: 'Hob Thistledown', role: 'Farmer', home: 'c4',
    look: { skin: SKIN[1], hair: HAIR.blond, hairStyle: 'short', shirt: '#c9a36a', trousers: '#5a4a3a', vest: '#6b4a32', height: 1.04, width: 1.1, hat: 'brim', hatColor: '#c6a15c' },
    day: [[0, { in: 'c4', spot: 'bed', clip: 'sleep' }], [5, { in: 'barn', spot: 'workbench', clip: 'hammer' }], [6.5, { at: 'field:0:-1', clip: 'farm', face: 'field' }], [11, { at: 'field:1:-1', clip: 'farm', face: 'field' }], [13, { in: 'barn', spot: 'workbench', clip: 'idle' }], [14, { at: 'field:0:1', clip: 'farm', face: 'field' }], [18, { in: 'inn', spot: 'seat', clip: 'sit' }], [21, { in: 'c4', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['Wheat\'s coming on nicely. The goat disagrees.', 'If you see a goat on a roof, it is ours.'], greet: ['Afternoon!', 'Welcome to Thistledown.'], rain: ['Rain, finally. The pumpkins will be enormous.'], evening: ['A long day in a good field.'] } },
  { id: 'nell', name: 'Nell Thistledown', role: 'Farmer', home: 'c4',
    look: { skin: SKIN[1], hair: HAIR.brown, hairStyle: 'bun', shirt: '#f0e6d2', skirt: '#668F91', apron: '#c9a36a', sleeves: 'short', height: 0.98, width: 1.0, hat: 'kerchief', hatColor: '#E5C991' },
    day: [[0, { in: 'c4', spot: 'bed', clip: 'sleep' }], [5.5, { in: 'barn', spot: 'workbench', clip: 'knead' }], [7, { at: 'field:1:1', clip: 'farm', face: 'field' }], [10, { at: 'stall:0:vendor', clip: 'idle', face: 'stall' }], [15, { at: 'field:3:1', clip: 'farm', face: 'field' }], [17.5, { square: true }], [19, { in: 'c4', spot: 'stove', clip: 'stir' }], [21, { in: 'c4', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['Apples from our orchard, pears from the neighbour\'s. Do not tell her.', 'Fresh today. Fresh yesterday too, if I am honest.'], greet: ['Hello, love.', 'You must be hungry.'], rain: ['Cover the cabbages, Hob! ...He never hears me.'], evening: ['Supper soon. Then bed, then the cows again.'] } },
  { id: 'rosa', name: 'Rosa Dimmock', role: 'Market trader', home: 'c5',
    look: { skin: SKIN[2], hair: HAIR.dark, hairStyle: 'long', shirt: '#c86f6f', skirt: '#4a3a2e', apron: '#efe1c4', sleeves: 'short', height: 0.99, width: 1.0 },
    day: [[0, { in: 'c5', spot: 'bed', clip: 'sleep' }], [7, { at: 'stall:2:vendor', clip: 'idle', face: 'stall' }], [12.5, { in: 'bakery', spot: 'customer', clip: 'talk' }], [13.5, { at: 'stall:2:vendor', clip: 'talk', face: 'stall' }], [17, { square: true }], [19.5, { in: 'inn', spot: 'seat', clip: 'sit' }], [22, { in: 'c5', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['Jars of honey, jars of jam, jars of jars. Take a look!', 'Lavender honey from the Thistledown fields.'], greet: ['Hello, hello!', 'Come and look, no charge for looking.'], rain: ['The awning keeps me dry. Mostly.'], evening: ['Counting coins and counting stars.'] } },
  { id: 'pip', name: 'Pip Dimmock', role: 'Rosa\'s son', home: 'c5',
    look: { skin: SKIN[2], hair: HAIR.dark, hairStyle: 'short', shirt: '#E5C991', trousers: '#4d6472', height: 0.66, width: 0.95, sleeves: 'short' },
    day: [[0, { in: 'c5', spot: 'bed', clip: 'sleep' }], [8, { wander: true }], [11, { square: true }], [13, { in: 'library', spot: 'reader', clip: 'read' }], [15, { wander: true }], [18.5, { in: 'c5', spot: 'living', clip: 'idle' }], [20, { in: 'c5', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['Did you know there are four planets and one of them changes colour? Nympha! It\'s my favourite.', 'I saw a shooting star land in the lake. Really!'], greet: ['Hi! Is that real magic?', 'Hello! Are you an explorer?'], rain: ['Puddles!'], evening: ['Mum says I have to go home when the stars come out.'] } },
  { id: 'corin', name: 'Corin Vale', role: 'Weaver', home: 'c3',
    look: { skin: SKIN[0], hair: HAIR.blond, hairStyle: 'long', shirt: '#9B85BB', trousers: '#3f5f6a', vest: '#D5B6C8', height: 1.01, width: 0.95 },
    day: [[0, { in: 'c3', spot: 'bed', clip: 'sleep' }], [7.5, { at: 'stall:1:vendor', clip: 'idle', face: 'stall' }], [12, { in: 'inn', spot: 'seat', clip: 'sit' }], [13, { at: 'stall:1:vendor', clip: 'talk', face: 'stall' }], [17.5, { wander: true }], [19, { in: 'inn', spot: 'seat', clip: 'sit' }], [23, { in: 'c3', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['Wool dyed with Velora berries. The colour fades into sunset, I promise.', 'Feel that. Softer than a cloud\'s opinion.'], greet: ['Hello there.', 'Nice coat. Who made it?'], rain: ['Covering the cloth. Give me a moment.'], evening: ['The aurora would make a fine scarf.'] } },
  { id: 'gus', name: 'Gus Barrow', role: 'Fisherman', home: 'c2',
    look: { skin: SKIN[3], hair: HAIR.grey, hairStyle: 'short', beard: HAIR.grey, shirt: '#3f5f6a', trousers: '#4a3a2e', height: 1.0, width: 1.05, hat: 'cap', hatColor: '#263B50' },
    day: [[0, { in: 'c2', spot: 'bed', clip: 'sleep' }], [5, { at: 'dock', clip: 'idle', face: 'water' }], [11, { in: 'inn', spot: 'seat', clip: 'sit' }], [12.5, { at: 'dock', clip: 'idle', face: 'water' }], [16.5, { at: 'stall:0:customer', clip: 'talk', face: 'stall' }], [17.5, { in: 'inn', spot: 'seat', clip: 'sit' }], [22, { in: 'c2', spot: 'bed', clip: 'sleep' }]],
    lines: { work: ['They bite at dawn and at dusk. In between, they think.', 'Caught a fish with violet scales once. Threw it back. Felt right.'], greet: ['Mornin\'.', 'Quiet, you\'ll scare the fish.'], rain: ['Fish do not mind rain. I do.'], evening: ['Tell you about the one that got away? It was this big.'] } },
  { id: 'mira', name: 'Mira Lune', role: 'Stargazer', home: 'c6',
    look: { skin: SKIN[4], hair: HAIR.white, hairStyle: 'long', shirt: '#26365e', skirt: '#3b1f5e', sleeves: 'long', height: 0.99, width: 0.92 },
    day: [[0, { at: 'squareOuter:2', clip: 'idle', face: 'sky' }], [2.5, { in: 'c6', spot: 'bed', clip: 'sleep' }], [10, { in: 'library', spot: 'reader', clip: 'read' }], [14, { wander: true }], [16, { square: true }], [19, { at: 'squareOuter:5', clip: 'idle', face: 'sky' }], [21, { in: 'inn', spot: 'seat', clip: 'sit' }], [22.5, { at: 'squareOuter:2', clip: 'idle', face: 'sky' }]],
    lines: { work: ['Watch the north tonight. Auralis rises with a ring of light.', 'Every falling star lands somewhere. I mean to find one.'], greet: ['You came from far away. The stars said so.', 'Hello, wanderer.'], rain: ['Clouds are just the sky keeping secrets.'], evening: ['Look up. Always look up.'] } },
]

export const LEISURE = (a) => a.square || a.wander
