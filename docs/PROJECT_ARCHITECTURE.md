# Luminara: Project Architecture

Luminara is a browser-based, third-person open world built with **React 19, Vite 8,
three.js 0.180, React Three Fiber 9, Rapier 2 (via @react-three/rapier) and Zustand 5**.
It runs in Chromium on mid-range GPUs (target: RTX 3050) with no downloads beyond the
JavaScript bundle: every mesh, texture pattern and animation is generated in code.

## Engine decision

The skill list for this project points mostly at Godot and C++ repositories
(Terrain3D, Foliage3D, TCA Weather, godotwind, ozz-animation). Luminara stays in
the browser: the reference it is measured against (a browser game) runs there,
and a Godot port would throw away a working world. Each repository was studied
for its *technique*, and a browser-native equivalent was built (see
`SKILL_REGISTRY.md`). Where a project ships a real JavaScript build
(meshoptimizer), it can be used directly.

## Layers

```
src/
  app/          App (menus, save/continue, debug hook), Game (the R3F scene)
  core/         CONFIG, runtime (per-frame mutable state), noise, rng, geometry utils, gameTime
  store/        Zustand store: low-frequency UI state only (phase, prompt, reading, fade, interior)
  celestial/    Sky dome, stars, planets, aurora, celestial clock (time of day)
  environment/  Lighting, post-processing, shared materials (surface detail, wind, glow)
  world/
    Terrain/    Heightfield (pure function of x,z), chunk terrain, far ring
    Streaming/  ChunkManager + WorldStreamer: terrain/vegetation/colliders per 40 m chunk
    Vegetation/ 20 species, placement by biome, far tree impostors
    Water/      Lake, river, streams, waterfalls
    Regions/    Hand-planned data: regions, paths, settlements (buildings, market, fields)
    Structures/ Building kit, village, sites, landmarks, street doors (+ door state)
    Interiors/  Room kit, furniture, layouts per building, interior cells, pickups
    Wildlife/   Shader-animated fliers, ground animals (fauna brains + instanced posing), fish
    Weather/    Clouds, rain, splashes, snow, lightning; pushes weather into shared uniforms
  npc/          Villagers: rig, poses, navgraph, schedules, VillagerSystem, Villagers.jsx
  player/       Movement model, Rapier character controller, camera, Explorer character, surface detection
  systems/      Input, Interaction (E to use), Travel (doors, sleep), Weather, Discovery, Save, Events
  ui/           HUD (prompt, books, dialogue), menus, loading, settings
tools/          Headless-Chrome test scenarios (screenshots + logged assertions)
docs/           These documents
```

## Key decisions

| Decision | Why |
|---|---|
| Per-frame state in `core/runtime.js`, not Zustand | Positions, input and time change every frame and must never trigger React renders. Zustand holds only what the UI shows. |
| Merged, vertex-coloured geometry | A whole village is one draw call. Material identity travels as a per-vertex `surf` code, so one shader can draw wood, stone, plaster, shingles, metal and cloth differently. |
| Procedural surface detail instead of texture files | The asset hosts (Poly Haven, ambientCG, Kenney) are not reachable from the build sandbox, and procedural world-space patterns never tile or need UVs. See `ASSET_REGISTRY.md`. |
| Interiors as separate cells (y = -300) entered through doors | The approach of large RPGs (Morrowind and godotwind's interiors): rooms can be sized for a third-person camera, the outdoor world is hidden while inside (about 110 draw calls and 20k triangles indoors versus 200 calls and 2M triangles outside), and doors are real hinged objects on both sides. |
| Kinematic character controller (Rapier) | Slopes, steps, snapping and collision come from Rapier; the movement model (`player/Movement.js`) stays pure and testable. |
| Physics bodies only simulate in the player's space | Pickups freeze where they were left when the player is in another room or far away, so nothing falls through unloaded terrain. |
| Data-first layout | Settlements, interiors and books are data or pure builders; `tools/layoutcheck.mjs` validates placement. |

## Frame order

1. `CelestialDriver` (priority -2): advances the clock, writes sky uniforms and fog.
2. `Player` (-5): consumes teleports, sitting, movement, collision, surface detection.
3. `CameraController` (-1): orbit, collision ray, terrain clearance (outdoors only).
4. `WeatherUniforms` (-3) pushes weather into shared uniforms; `Villagers` (-4) runs schedules and paths; `Fauna` runs animal brains.
5. Systems (`GameplaySystems`): interaction focus and E, weather, discovery, autosave.
6. Rendering, post-processing.

## Spaces

`runtime.interior` is `null` outdoors or `{ id, origin, building }` inside. Everything
that lives outdoors is wrapped in `<Outdoors>` and hidden while inside. Interactables
and pickups carry a `space` (`'world'` or an interior id) and only respond in the
player's current space.
