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
| Villagers with daily schedules | Planned | | Next PR |
| Deer, rabbits, fish, farm animals | Planned | | Next PR |
| Weather: rain, storms, fog, snow, wet surfaces | Partial | | Material hooks exist; weather system is the following PR |
| Spatial audio and music | Out of scope here | | Built in a separate thread |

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
