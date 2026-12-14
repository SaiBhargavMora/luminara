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
| M | Mute / unmute all sound |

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
                CameraController.jsx, MenuCamera.jsx, Explorer.jsx (procedural character)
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
- **Rendering budget**: one instanced draw call per vegetation species, one per landmark group; sky ≈ 15 draws. Typical frame on Medium after the living-world overhaul: ~120–200 draw calls (all passes, including shadows, and about 60 for the character) and 1.5–2.8 M triangles, mostly instanced grass.
- **No per-frame React state.** Per-frame values live in `core/runtime.js` and in shared shader uniforms (`celestialUniforms.js`); Zustand holds phase, settings, discoveries and toasts.
- **Celestial sky** (custom, no skybox): gradient atmosphere with horizon glow and sun; four aurora curtain layers (GLSL, uniforms for time, speed, intensity, colours, amplitude, opacity, noise scale); ~6–9k GPU stars with colours, sizes and twinkle; five lore constellations; procedural nebula band; four planets (Auralis with rings, Velora, Solune, Nymera) as real spheres with terminator shading, atmosphere rims and halos; pooled shooting stars. Stars, nebula and planets sit on a slowly turning celestial sphere. A celestial clock blends six keyframes (Golden Twilight, Starfall Evening, Celestial Night, Rose Dawn) and an event system triggers meteor showers, aurora surges and rare planetary glows at night.

## Implemented features

- Seamless 400×400 world with all six regions laid out (Mossmere Village, Whispering Woods, Silverstream, Fernwood Hills, The Old Ruins, Starfall Lake) plus the Heart Glade and Mirror Pond, connected by paths, two bridges and a river.
- Procedural terrain, biome colouring, boundary mountains, level building pads, cobbled village streets.
- **Living village (Mossmere)** built from a procedural building kit (`Structures/kit.js`): stone plinths, timber framing, jettied upper floors, shingled roofs with courses, ridge caps and moss, dormers, cross gables, chimneys with smoke, mullioned glowing windows with shutters and flower boxes, doors with hinges and lanterns, porches, ivy, hanging signs and striped awnings. Named places: The Sleeping Comet Inn, The Starlit Archive (library with reading tower), Bramblewick General Store, The Violet Alembic (potion shop), Petal & Root (flower shop with glasshouse), Honeycrust Bakery (bread oven), Emberfall Forge (open smithy), eight cottages with fenced gardens, laundry lines and vegetable beds, and Thistledown Farm (barn, shed, crop fields, animal pen, well). The square has a tiered crystal fountain, benches, planters, lamps, bunting, a well, noticeboard and signpost; the market has four stalls with cloth canopies and goods. Layout data lives in `Regions/settlements.js`.
- **Out in the world** (`Structures/sites.js`): two watchtowers, three camps with tents, campfires and lantern strings, three docks with rowing boats, wells, a shepherd's shelter, the Comet Point overlook with a telescope, a hidden walled garden and a mossy forest shrine. Every named place gives a "Place found" toast the first time you reach it.
- **Nature**: 20 instanced species in three layers. Canopy: oak (with roots), pine, maple (green, amber, crimson), birch, willow (by water) and blossom trees. Understory: saplings, bushes, ferns, fallen logs with shelf fungi, stumps, giant glowing storybook mushrooms, small mushrooms. Ground cover: dense grass tufts coloured by the ground beneath them, clover, leaf litter, flowers. Water's edge: reeds with cattails and lily pads with flowers. Groves and clearings come from low-frequency noise; everything sways in the wind.
- **Water**: Silverstream with a visible downstream current, a forest stream that runs downhill from the Whisperfall waterfall into a woodland pond, two waterfalls (Starfall Falls into the lake, Whisperfall below the ruins) with upper pools, foam and spray, plus the lake and Mirror Pond.
- **Wildlife**: butterflies over meadows and gardens, dragonflies over water, fireflies in the woods and by water at night, bird flocks circling the valley.
- **Lights**: a pool of six point lights follows the nearest warm sources (forge, oven, campfires, potion cauldron, fountain, Heart tree), so lighting cost stays flat.
- Landmarks kept from the prototype: 3 turning windmills, arched bridges, the Heart of Luminara tree with drifting light motes, stone circle and colonnade, lakeside observatory, path lanterns, lake wisps.
- Full celestial sky (above), day/night lighting and fog driven by the clock.
- Player: kinematic capsule with Rapier character controller (slopes up to 50°, autostep, ground snap), walk/run with acceleration and deceleration, jump with coyote time and buffering, collision with buildings, trees, large rocks, fences and ruins, deep-water edge (cross rivers on bridges), world boundary.
- Third-person camera: orbit, pitch limits, zoom, smooth follow, collision ray cast, terrain clearance.
- Loading screen with real progress, main menu (Enter / Continue / Settings / About), pause menu, region discovery notifications, celestial event notifications, phase indicator.
- Settings: quality (Low/Medium/High: resolution, shadows, bloom, star count, detail radius, vegetation density), mouse sensitivity, invert Y, flow of time, performance overlay. Settings persist.
- Save system (localStorage, versioned, validated): position, orientation, time of day, discovered regions; autosaves every 10 s and on pause/exit.

## Audio

Everything lives in `src/audio/`. The audio context starts on the first click or key press.

| Layer | What it does |
|---|---|
| `AudioEngine.js` | One context, buses for music, ambience, effects and menu sounds, two reverbs (music hall, outdoor space), glue compressor and limiter, listener on the camera, pause muffling. Volumes come from Settings. |
| `composer.js` | Generative score. Each region has its own key, mode, tempo, metre, progression and instruments (piano, harp, flute, strings, choir, celesta, horn, drone). Phrases are written live with a returning motif and cadences, in sections separated by 14 to 32 s of rest so the ambience can breathe. Night slows the tempo and swaps flute for celesta and strings for choir. |
| `MusicDirector.js` | Chooses the theme from the current region and the menu state, waits 3.5 s after you settle before changing, then crossfades over 6 s. Uses recorded tracks instead when the manifest has them. |
| `AmbienceDirector.js` | Wind (gusts, stronger on high ground), forest leaves, crickets and frogs at night, ruins drone and drips, and spatial sources at their real positions: Silverstream, forest streams, both waterfalls, lake and pond shores, campfires and the forge fire. Life around you: birds by region (warbler, whistle, skylark, wood pigeon, cuckoo), owls at night, the smith's anvil, windmill creaks, wind chimes at the Violet Alembic, a distant village bell, water plops, magic twinkles in the Heart Glade and by the lake at night. |
| `SfxDirector.js`, `surface.js` | Footsteps on the stride, chosen by surface (grass, forest floor, dirt path, cobbles and stone, wooden bridges and piers, shallow water), jump and landing sounds, discovery chimes (new place, new region, revisit), celestial event sounds, shooting stars, menu hover and click. |

Regions and their musical identity: Mossmere Village (F major waltz, flute, harp, strings), Whispering Woods (D dorian, harp, flute, choir at night), Silverstream (E flat major, flowing piano), Fernwood Hills (G major, flute melody, horns, strings), The Old Ruins (A aeolian, drone, choir, sparse flute), Starfall Lake (D flat lydian, harp, celesta, choir at night), the Heart Glade (E lydian, choir and celesta), open country between regions, and the title screen.

**Swapping in recorded audio.** Download any assets listed in `AUDIO_CREDITS.md` into one folder (zips are fine) and run `node tools/audio-import.mjs <folder>` (add `--all` for non-starter assets). It converts them to Ogg, loudness-normalises music and ambience, copies them to `public/audio/` and writes `public/audio/manifest.json`. Each listed file replaces its procedural slot; anything missing keeps the procedural sound. You can also edit the manifest by hand.

**Auditioning.** With `npm run dev` running, open `/tools/audio-lab.html` to play every theme by day and night and an effects reel. `node tools/render-audio.mjs <outDir> [seconds] [ids]` renders them to WAV. `node tools/shot.mjs 'http://127.0.0.1:5173/?autostart&debug&quality=low' a.png 3000 tools/audio.mjs` tours the regions, prints the audio state at each stop and, with `AUDIO_OUT=tour.webm`, records the mix.

## Temporary assets and known limitations

- **The Explorer** (`player/Explorer.jsx`) is built procedurally from the concept sheet (black coat with purple lining and gold trim, star brooch, compass-star back emblem, high collar, hood, messy black hair, violet eyes, sword, violet magic light) and animated procedurally. A rigged glTF model can replace it later using the same `anim` contract.
- Audio is fully procedural until recorded assets are imported (see Audio below). No ground animals (rabbits, deer, foxes) or fish yet. No interactions, collectibles or journal yet (Phase 5). No mobile controls yet (Phase 6).
- Water reflections are approximated from sky colours (no planar reflection pass).
- Terrain LOD is two-level (near chunks / distant ring); trees switch to the distant model at the edge of the detail radius.
- Tested in headless Chrome with software rendering (SwiftShader), which verifies correctness and visuals but not real frame rate. Frame rate on the target RTX 3050 still needs a check on real hardware.

## Asset sources and licences

All geometry, materials, shaders and UI art are procedural and original to this project. The GLSL simplex noise in `celestial/glsl.js` is the Ashima Arts / Stefan Gustavson implementation (MIT). No external models, textures or fonts are used. All sound in the current build is generated in code; licence-checked recordings that can replace it are listed in [AUDIO_CREDITS.md](AUDIO_CREDITS.md).

## Deployment

`npm run build` produces a static site in `dist/` with relative asset paths (`base: './'`), so it can be hosted from any static host or sub-folder (GitHub Pages, Netlify, Cloudflare Pages, S3). The Rapier physics engine is bundled as inline WebAssembly in `assets/physics-*.js`.

## Testing

```bash
npm run dev &
node tools/shot.mjs 'http://127.0.0.1:5173/?quality=low' out.png             # screenshot of the menu
node tools/shot.mjs 'http://127.0.0.1:5173/?autostart&pos=-4,56' out.png 3000 tools/move.mjs   # walk/collide/jump/run test
node tools/shot.mjs 'http://127.0.0.1:5173/?quality=low' out.png 1500 tools/ui.mjs              # menu, settings, pause, save/continue
VIEWS='[{"t":0.58,"yaw":0,"pitch":-0.45}]' node tools/shot.mjs 'http://127.0.0.1:5173/?autostart&speed=0' sky.png 3000 tools/sky.mjs
node tools/layoutcheck.mjs   # settlement layout: overlaps, buildings on paths or in water, uneven pads
node tools/shot.mjs 'http://127.0.0.1:5173/?autostart&speed=0&pos=-18,66' c.png 6000 tools/char.mjs   # character turnaround
```

`shot.mjs` expects Chrome at `/usr/bin/google-chrome`; edit `executablePath` for your machine.

## Development checklist

- [x] Phase 1 — Visual foundation (terrain, vegetation, landmarks, full celestial sky, lighting, fog)
- [x] Phase 2 — Player exploration (character, controller, camera, gravity, jumping, collision)
- [ ] Phase 3 — Living environment (grass, wildlife, waterfalls, flowing river and dynamic audio done; weather to do)
- [~] Phase 4 — World expansion (regions, streaming, LOD and persistent landmarks done; region-specific detail to deepen)
- [ ] Phase 5 — Interactions and discovery (E interactions, letters, collectibles, journal; event system exists)
- [~] Phase 6 — Polish (menu, loading, settings, save done; audio, mobile, optimisation pass outstanding)
