# World Systems

Status legend: **Working** (built and verified in the running game), **Partial**,
**Planned**.

| System | Status | Where | Notes |
|---|---|---|---|
| Terrain heightfield, biomes, paths, river, lake, streams | Working | `world/Terrain`, `world/Regions` | Pure function of x,z; chunked meshes + Rapier heightfields |
| Chunk streaming (terrain, vegetation, colliders) | Working | `world/Streaming` | 40 m chunks, detail radius 2, physics radius 1, LRU cache |
| Vegetation (20 species, wind sway) | Working | `world/Vegetation` | Instanced per chunk; far tree impostors |
| Day/night celestial clock | Working | `celestial/` | 0..1 per cycle; `core/gameTime.js` maps it to hours (dawn 06:00 at 0.9) |
| Village, shops, cottages, farm, sites | Working | `world/Structures` | Building kit, merged per area |
| Surface materials (wood, stone, ashlar, plaster, shingle, thatch, metal, cloth, glass) | Working | `environment/materials.js` | Per-vertex `surf` code, triplanar procedural albedo + roughness + bump normals; rain wetness and snow hooks (`surfaceUniforms`) |
| Street doors | Working | `Structures/Doors.jsx`, `doorState.js` | Hinged leaves swing in when anyone enters; one instanced draw call |
| Enterable interiors (15 buildings) | Working | `world/Interiors` | Inn, store, bakery, potion shop, flower shop, library, barn, 8 cottages with living room, kitchen, bedroom and bathroom |
| Interaction (E) | Working | `systems/Interaction.js` | Focus by distance and facing; prompts on the HUD |
| Sit, sleep, read, lamps, inner doors | Working | `Interiors/Interior.jsx` | Sleep skips to 07:00 at night or naps two hours by day |
| Pick up, carry, put down, throw (F) | Working | `Interiors/Pickups.jsx` | Rapier dynamic bodies; carried items become sensors so they never block the player |
| Footstep surface detection | Working | `player/surface.js` | `runtime.player.surface`: grass, path, stone, wood, water, earth, snow (ready for footstep audio) |
| Villagers with daily schedules | Working | `src/npc` | 14 named villagers with homes, jobs and hour-by-hour schedules; 15-bone skinned rigs (one draw call each) with blended procedural clips (walk, run, sit, talk, wave, hammer, knead, stir, farm, read, sleep, sweep); A* over a navgraph built from the village colliders; they enter and leave buildings through doors, work at counters, anvils and stalls, chat on the square, go to the inn in the evening and sleep at home; rain sends them indoors; E to talk |
| Ground wildlife and farm animals | Working | `world/Wildlife/fauna.js`, `Fauna.jsx`, `animalModels.js` | Deer herds with stags, rabbits, a sheep flock, cows, a goat and chickens in the barn pen, ground birds; one instanced draw call per species, legs/head/tail/wings posed in the vertex shader; CPU brains: graze, idle, walk, alert, flee, rest (lying down at night), fly away, hide (coop, burrow, rain); the goat is curious |
| Fish | Working | `Fauna.jsx` | Shader-only schools in the lake and both ponds, orbit paths validated against water depth, occasional leaps |
| Weather | Working | `systems/WeatherSystem.js`, `world/Weather/Weather.jsx` | Markov chain of clear, overcast, mist, drizzle, rain, thunderstorm and snow with seasonal odds (spring, summer, autumn, winter, 3 game days each); blends into `runtime.weather`. Cloud deck, rain streaks and splash rings, snowfall, lightning bolts and flashes, overcast lighting, weather fog, wet ground with puddles on paths, snow cover on terrain, foliage and roofs, raindrop rings and wind on water, wind strength for vegetation. `?weather=rain&season=winter` to force; HUD shows time, weather and season |
| Seasons changing vegetation colour | Working | `environment/materials.js` (`seasonUniforms`), `Weather.jsx` | Smooth blends between seasons; conifers stay green |
| Rain shelter under roofs | Working | `Weather.jsx` (`shelterAt`) | Height map from village colliders |
| Cobbled streets and dirt tracks | Working | `materials.js` terrain shader, `terrainColors.groundKind` | Per-vertex `ground` attribute (paved, dirt) |
| Spatial audio and music | Out of scope here | | Built in a separate thread |

## Weather contract

`runtime.weather` = `{ kind, season, cloud, rain, snow, fog, storm, wind, gust, wet, snowCover, flash, lightning: { n, x, z, at, dist } }`,
all intensities 0..1. Readers never write it. `lightning.n` increments on every strike (thunder can be timed from `dist`).

## Interaction contract

```js
addInteractable({ id, space, x, y, z, radius, priority, prompt: () => ({ verb, label }) | null, use })
```
Lower `priority` wins ties. `prompt()` returning `null` hides the interactable.

## Interior layout contract

Layouts (`world/Interiors/layouts.js`) build in a local frame with the street wall at +z.
Furniture builders return items with `parts`, `cols`, `seats`, `beds`, `books`,
`lamps`, `pickups` and `spots` (named places villagers will use: `keeper`,
`customer`, `hearth`, `stove`, `workbench`, `anvil`, `patron`, `reader`).
