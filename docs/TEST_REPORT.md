# Test Report

Tests run in headless Chrome (SwiftShader software rendering, so FPS numbers are not
representative of a real GPU) against the Vite dev server. Scenarios live in `tools/`.

## 2026-12-14: interiors and interaction

| Test | Command | Result |
|---|---|---|
| Production build | `npx vite build` | Pass |
| Layout check | `node tools/layoutcheck.mjs` | Pass (`layout OK`) |
| Enter and leave every building type | `ROOMS=inn,store,library,bakery,potion,flowers,barn,c1,c4 node tools/shot.mjs '<url>?autostart' out.png 2000 tools/interior.mjs` | Pass: doorstep prompt "Enter <name>", E enters, player lands on the interior floor (y = -299.97), walks, leaves back to the doorstep. No console errors. |
| Sit / stand | `tools/interact.mjs` | Pass: mode `walk` -> `sit` on E, prompt "Move to stand up", W stands up in front of the seat |
| Read | `tools/interact.mjs` | Pass: book panel opens, E closes |
| Pick up / put down | `tools/interact.mjs` | Pass: carry id set, "Put down the book · F to throw", released body lands on the floor |
| Inner door | `tools/interact.mjs` | Pass: door swings open, prompt flips to "Close door" |
| Sleep | `tools/interact.mjs` | Pass: daytime nap advances the clock by two hours (0.119 -> 0.188) |
| Indoor render cost | stats probe | 113 draw calls, 19k triangles inside a cottage (outdoors: ~200 calls, ~2M triangles) |

## 2026-12-14: villagers, wildlife, weather

| Test | Command | Result |
|---|---|---|
| Production build | `npx vite build` | Pass |
| Navgraph | `tools/npc.mjs` | 364 nodes, 1487 edges, 6 isolated nodes (unused lattice points inside fenced gardens) |
| Schedules at 09:20 and 10:30 | `NPCVIEWS=... tools/npc.mjs` | Pass: baker in the bakery, smith hammering at the anvil, farmers in the fields, alchemist stirring in the potion shop, librarian reading, sleepers in bed |
| Walking at the 17:00 change | `tools/npc-walk.mjs` | Pass: baker, market trader and librarian get paths and walk to the square (positions change every 8 s sample) |
| Talking | `tools/npc-talk.mjs` | Pass: "Talk to Rosa Dimmock" beats the bottle on her stall, E shows her line in the dialogue box |
| Villager inside a building | `NPCVIEWS` with `enter: bakery` | Pass: baker visible behind the counter |
| Wildlife spawn | `tools/fauna.mjs` | 3 stags, 8 does, 15 rabbits, 9 sheep, 2 cows, 1 goat, 6 chickens, 24 birds, plus 40 fish |
| Wildlife behaviour | `FAUNAVIEWS=... tools/fauna.mjs` | Pass: deer graze with heads at the grass, birds take off at 3 m, rabbits flee at 4 m and turn alert at a distance, farm animals stay inside the pen |
| Weather kinds | `tools/weather.mjs` | Pass: clear, rain (streaks, splash rings, wet ground with puddles and reflections), storm at night (lightning flash lights the village), mist, snow (snow on ground, roofs and benches, falling flakes) |
| Interiors regression | `ROOMS=inn,bakery tools/interior.mjs` | Pass: enter, walk, a villager to talk to inside the inn, leave |

Bug found and fixed in testing: rain particles were back-face culled (quad winding faced away from the camera); the rain material is now double-sided.

## 2026-12-14: overnight polish

| Test | Command | Result |
|---|---|---|
| Build and layout | `npx vite build`, `node tools/layoutcheck.mjs` | Pass |
| Seasons | `tools/weather.mjs` with `?season=summer/autumn/winter` | Pass: autumn gold and red broadleaf and meadow, winter dull, conifers green |
| Cobbles dry and wet | `tools/weather.mjs` at the square | Pass: setts with joints; in rain the joints darken and the stones gloss |
| Rain shelter | `tools/weather.mjs` beside the market | Pass by inspection: no streaks under stall canopies |
| Gardens and lamp baskets | `tools/weather.mjs` at cottage c2 and the smithy | Pass |

Known issues
- The camera can still get very close to the character in tight corners of small rooms.
- Real-GPU frame rate has not been measured from the sandbox. Outdoors adds about 10 draw calls for animals and weather.
- Animals do not physically collide with the player; they step away instead.
