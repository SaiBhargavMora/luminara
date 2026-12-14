# Development Log

## 2026-12-14: Living-world pass 1 (interiors, interaction, materials)

Base: `overhaul/living-world` (PR 2).

- Inspected the project and the eleven repositories in the brief; wrote the skill registry with licences and engine compatibility. Decided to stay in the browser and port techniques.
- Added per-vertex material codes and a procedural surface shader: wood now has grain and plank seams, stone has mortar and lichen, plaster is mottled, roofs have tiles, metal is glossy; all with bump-mapped normals. Hooks for wet surfaces and snow are in place.
- Made 15 buildings enterable: street doors are now real hinged leaves; entering fades into a furnished interior cell. Cottages have a living room with a fire, a kitchen, a bedroom and a bathroom, separated by inner doors that swing on kinematic hinges.
- Interaction system (E): sit on chairs, benches, stools and sofas; sleep in beds (skips the night); read books; light and snuff candles and lanterns; open and close doors; leave.
- Physics pickups: carry, put down and throw apples, mugs, bread, books, bottles, potions, pumpkins and crates, indoors and at the market. Objects stay where they are left.
- Footstep surface detection for the audio work.
- Lighting indoors follows daylight through the windows plus a pool of flickering lamp lights; the outdoor world is hidden while inside.

## 2026-12-14: Living-world pass 2 (villagers, wildlife, weather)

- Villagers: 14 people with homes, jobs, looks and hour-by-hour days. Skinned 15-bone rigs with per-joint clip blending (ozz-animation's idea, written in JS), A* paths over a navgraph built from the village colliders, doors that open as they pass, work poses at counters, anvils, stalls and fields, chats on the square, evenings at the inn, sleep at home, shelter from rain, greetings and talk (E).
- Wildlife: deer herds, rabbits, sheep, cows, a goat, chickens and ground birds, each species one instanced draw call posed in the vertex shader, with grazing, alertness, fleeing, resting, flying off and hiding. Fish circle and leap in the lake and ponds.
- Weather and seasons: Markov weather with seasonal odds; clouds, rain, splashes, storms with lightning, mist, snow; wet ground, puddles, snow cover, rain rings on water; light, fog and wind all follow the weather.

Next: seasonal foliage colours, rain occlusion under roofs, footstep and thunder audio hooks for the audio thread, real-GPU performance pass.

## 2026-12-14: Living-world pass 3 (overnight polish)

- Rain and splashes stop under roofs, porches and stall canopies: a shelter height map is rasterised from the village colliders (`navgraph.obstacleColliders()`, updated through `addObstacles()` when other systems add buildings).
- Seasons recolour the world: broadleaf foliage and meadows turn gold and red in autumn and dull in winter, with fresher greens in spring; dark conifers stay evergreen.
- Ground detail: cobbled setts with mossy joints on the village streets, square and ruins paths, pebbled dirt tracks elsewhere, all bump-mapped and wet-aware (puddles collect in the joints).
- Village density: every cottage garden now has flower borders, stepping stones from the gate, potted shrubs by the door and (in vegetable gardens) a fruit tree; every lamp post has a hanging flower basket.
