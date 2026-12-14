# LUMINARA
*The Little World of Endless Wonder.*

A browser-based, third-person 3D fantasy exploration world: a seamless miniature landscape under a living celestial sky.

**Status: first playable prototype (Phases 1 and 2 complete, parts of 4–6 scaffolded).**

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve the production build
```

Requires a browser with WebGL 2 and WebAssembly (any current Chromium, Firefox or Safari).

Useful URL parameters (dev builds, or add `?debug` to a production build to expose `window.__luminara`):

| Parameter | Effect |
|---|---|
| `autostart` | Skip the menu and enter the world |
| `t=0.55` | Start at a time of day (0 twilight, 0.36 evening, 0.55 night, 0.9 dawn) |
| `speed=0` | Freeze (0), normal (1) or speed up time |
| `quality=low\|medium\|high` | Force a quality preset |
| `pos=x,z` / `yaw=r` | Spawn position / camera yaw (with `autostart`) |

## Controls

| Input | Action |
|---|---|
| W A S D / arrows | Move (camera-relative) |
| Shift | Run |
| Space | Jump (tap for a short hop, hold for full height) |
| Mouse | Rotate camera (click the world to capture the mouse; drag also works) |
| Wheel | Camera distance |
| Esc | Pause |
| F3 | Performance overlay |

`E` (interact) is reserved for the Phase 5 interaction system and does nothing yet, so it is not shown in the HUD.

## Dependencies (pinned in package.json)

React 19.2 · Three.js 0.180 · @react-three/fiber 9.8 · @react-three/drei 10.7 (installed, not used yet) · @react-three/rapier 2.2 (Rapier 0.19) · @react-three/postprocessing 3.2 / postprocessing 6.39 · Zustand 5.1 · Vite 8.4. Dev only: puppeteer-core (headless visual tests).

## Project structure

```
src/
  app/          App.jsx (phases, menus, save/continue), Game.jsx (the R3F scene)
  core/         GameConfig.js (all tunables + quality presets), runtime.js (per-frame mutable state),
                WorldManager.js (world preparation with real loading progress), noise/random/geometry helpers
  world/
    Regions/    regions.js – hand-authored layout: regions, river, paths, landmark positions
    Terrain/    heightfield.js (single source of truth for height + biome masks), TerrainBuilder.js,
                terrainColors.js, TerrainChunks.jsx (near), FarTerrain.jsx (distant ring + mountains)
    Vegetation/ geometries.js (procedural species), placement.js (deterministic biome placement),
                VegetationLayer.jsx (near, instanced), FarTrees.jsx (distant LOD)
    Water/      Water.jsx (lake, river, pond shader)
    Structures/ buildings.js (village, windmills, bridges, Heart Tree, ruins, observatory, lanterns),
                layout.js (bridges computed where paths cross the river; exclusion zones), Landmarks.jsx, Motes.jsx
    Streaming/  ChunkManager.js (chunk sets, build queue, LRU cache, disposal), WorldStreamer.jsx
  celestial/    CelestialClock.js, celestialUniforms.js, CelestialDriver.jsx, CelestialSky.jsx, SkyDome.jsx,
                AuroraShader.js + Aurora.jsx, Starfield.jsx (stars + constellations), Planets.jsx, Nebula.jsx,
                ShootingStars.jsx, glsl.js
  environment/  Lighting.jsx, PostFX.jsx, materials.js (shared stylised materials, wind, glow, LOD mask)
  physics/      CollisionSystem.js (imperative Rapier colliders), PhysicsChunks.jsx
  player/       Player.jsx (Rapier character controller), Movement.js (pure movement model),
                CameraController.jsx, MenuCamera.jsx, PlaceholderWanderer.jsx (TEMPORARY character)
  systems/      InputSystem.js, EventSystem.js (celestial events), DiscoverySystem.js, SaveSystem.js
  store/        worldStore.js (Zustand: low-frequency UI/game state only)
  ui/           LoadingScreen, MainMenu, HUD, PauseMenu, Settings, About, StatsProbe, styles.css
tools/          shot.mjs + scenario scripts for headless screenshot / movement / UI tests
```

## Architecture notes

- **One height function** (`heightfield.js`) feeds the visual terrain, Rapier heightfields, vegetation placement, the camera's ground clearance and a baked heightmap used by the water shader, so nothing can disagree about where the ground is.
- **World coordinates**: +x east, −z north, playable area 400×400 centred on the origin, 40×40 chunks (10×10 grid). New regions are entries in `regions.js`; masks blend them into the land.
- **Streaming**: `ChunkManager` keeps a detail set (5×5 chunks on Medium/High, 3×3 on Low) plus one row preloaded in the direction of travel, and a 3×3 physics set. Chunks are built one per frame, cached (LRU, 48) and their geometry disposed on eviction. Placement is deterministic per chunk, so nothing changes when you leave and return. Landmarks are not streamed: they are persistent and cheap (merged geometry).
- **LOD**: a low-res terrain ring (4 m spacing, extends to ±320 for the mountains) and a low-poly distant forest are always drawn; a 10×10 "near mask" texture hides them on the GPU wherever detailed chunks are present. Near chunks have skirts to hide seams.
- **Rendering budget**: one instanced draw call per vegetation species, one per landmark group; sky ≈ 15 draws. Typical frame on Medium: ~100 draw calls (all passes, including shadows) and 0.3–0.7 M triangles.
- **No per-frame React state.** Per-frame values live in `core/runtime.js` and in shared shader uniforms (`celestialUniforms.js`); Zustand holds phase, settings, discoveries and toasts.
- **Celestial sky** (custom, no skybox): gradient atmosphere with horizon glow and sun; four aurora curtain layers (GLSL, uniforms for time, speed, intensity, colours, amplitude, opacity, noise scale); ~6–9k GPU stars with colours, sizes and twinkle; five lore constellations; procedural nebula band; four planets (Auralis with rings, Velora, Solune, Nymera) as real spheres with terminator shading, atmosphere rims and halos; pooled shooting stars. Stars, nebula and planets sit on a slowly turning celestial sphere. A celestial clock blends six keyframes (Golden Twilight, Starfall Evening, Celestial Night, Rose Dawn) and an event system triggers meteor showers, aurora surges and rare planetary glows at night.

## Implemented features

- Seamless 400×400 world with all six regions laid out (Mossmere Village, Whispering Woods, Silverstream, Fernwood Hills, The Old Ruins, Starfall Lake) plus the Heart Glade and Mirror Pond, connected by paths, two bridges and a river.
- Procedural terrain, biome colouring, boundary mountains; 8 procedural plant/rock species with wind sway; glowing mushrooms.
- Landmarks: 8 cottages with glowing windows and gardens, fountain, 3 turning windmills, arched bridges, the Heart of Luminara tree with drifting light motes, stone circle and colonnade, lakeside observatory, path lanterns, lake wisps.
- Full celestial sky (above), day/night lighting and fog driven by the clock.
- Player: kinematic capsule with Rapier character controller (slopes up to 50°, autostep, ground snap), walk/run with acceleration and deceleration, jump with coyote time and buffering, collision with buildings, trees, large rocks, fences and ruins, deep-water edge (cross rivers on bridges), world boundary.
- Third-person camera: orbit, pitch limits, zoom, smooth follow, collision ray cast, terrain clearance.
- Loading screen with real progress, main menu (Enter / Continue / Settings / About), pause menu, region discovery notifications, celestial event notifications, phase indicator.
- Settings: quality (Low/Medium/High: resolution, shadows, bloom, star count, detail radius, vegetation density), mouse sensitivity, invert Y, flow of time, performance overlay. Settings persist.
- Save system (localStorage, versioned, validated): position, orientation, time of day, discovered regions; autosaves every 10 s and on pause/exit.

## Temporary assets and known limitations

- **The wanderer is a procedural placeholder** (`PlaceholderWanderer.jsx`) with procedural idle/walk/run/jump/fall/land/turn poses. Replace it with a rigged glTF model exposing the same `anim` contract; the controller does not need to change.
- No audio yet (Phase 3). No grass blades, birds, butterflies, fireflies or waterfalls yet (Phase 3). No interactions, collectibles or journal yet (Phase 5). No mobile controls yet (Phase 6).
- Water reflections are approximated from sky colours (no planar reflection pass).
- Terrain LOD is two-level (near chunks / distant ring); trees switch to the distant model at the edge of the detail radius.
- Tested in headless Chrome with software rendering (SwiftShader), which verifies correctness and visuals but not real frame rate. Frame rate on the target RTX 3050 still needs a check on real hardware.

## Asset sources and licences

All geometry, materials, shaders and UI art are procedural and original to this project. The GLSL simplex noise in `celestial/glsl.js` is the Ashima Arts / Stefan Gustavson implementation (MIT). No external models, textures, fonts or sounds are used.

## Deployment

`npm run build` produces a static site in `dist/` with relative asset paths (`base: './'`), so it can be hosted from any static host or sub-folder (GitHub Pages, Netlify, Cloudflare Pages, S3). The Rapier physics engine is bundled as inline WebAssembly in `assets/physics-*.js`.

## Testing

```bash
npm run dev &
node tools/shot.mjs 'http://127.0.0.1:5173/?quality=low' out.png             # screenshot of the menu
node tools/shot.mjs 'http://127.0.0.1:5173/?autostart&pos=-4,56' out.png 3000 tools/move.mjs   # walk/collide/jump/run test
node tools/shot.mjs 'http://127.0.0.1:5173/?quality=low' out.png 1500 tools/ui.mjs              # menu, settings, pause, save/continue
VIEWS='[{"t":0.58,"yaw":0,"pitch":-0.45}]' node tools/shot.mjs 'http://127.0.0.1:5173/?autostart&speed=0' sky.png 3000 tools/sky.mjs
```

`shot.mjs` expects Chrome at `/usr/bin/google-chrome`; edit `executablePath` for your machine.

## Development checklist

- [x] Phase 1 — Visual foundation (terrain, vegetation, landmarks, full celestial sky, lighting, fog)
- [x] Phase 2 — Player exploration (character, controller, camera, gravity, jumping, collision)
- [ ] Phase 3 — Living environment (grass, wildlife, waterfalls, flowing river, ambient audio, weather)
- [~] Phase 4 — World expansion (regions, streaming, LOD and persistent landmarks done; region-specific detail to deepen)
- [ ] Phase 5 — Interactions and discovery (E interactions, letters, collectibles, journal; event system exists)
- [~] Phase 6 — Polish (menu, loading, settings, save done; audio, mobile, optimisation pass outstanding)
