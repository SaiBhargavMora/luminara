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

Next: villagers with daily schedules, ground wildlife and farm animals, weather.
