# Skill Registry

Every repository in the brief was inspected on 2026-12-14 (README and LICENSE read
directly from GitHub). "Integration status" says only what has been verified in the
running game.

| Skill | Source | Licence | Engine / language | Compatibility with Luminara | Integration status |
|---|---|---|---|---|---|
| Terrain3D | github.com/TokisanGames/Terrain3D | MIT | Godot 4 GDExtension (C++) | Not usable directly (no Godot runtime) | Techniques studied: region-based heightmaps, LOD, texture blending, wetness painting. Luminara equivalents: chunked heightfield terrain with far ring (existing), wetness/snow hooks in materials (this PR). Terrain material blending upgrade planned with weather. |
| meshoptimizer | github.com/zeux/meshoptimizer | MIT | C/C++ with official JS/Wasm build (`meshoptimizer` on npm, 1.3.0) | Directly usable in the browser | Not installed yet. Planned: simplifier LODs for merged village geometry in the performance pass. |
| ozz-animation | github.com/guillaumeblanc/ozz-animation | MIT | C++ runtime | Not usable directly (would need an Emscripten port of the runtime) | Technique studied: sampling local-space poses and blending them by weight per joint. Ported idea, original code: `src/npc/poses.js` samples procedural clips into local-space joint rotations and blends them per joint by weight on a three.js `SkinnedMesh` (`src/npc/rig.js`). Working for the 14 villagers. |
| scenario-labs/skills (scenario-godot-*) | github.com/scenario-labs/skills | MIT | Agent skills for the Scenario asset-generation API (Godot workflows) | Needs a paid Scenario API key; outputs are Godot-oriented | Studied as production checklists (3d-world, animation, rendering-lighting, shaders, vfx, performance-export all exist in the repo). Not installed: no API key, and all Luminara assets are procedural. |
| Scenario-Agent-Skills | github.com/martjay/Scenario-Agent-Skills | MIT | Same family as above | Same | Studied; not installed. |
| Foliage3D | github.com/Rivridis/Foliage3D-GDScript | MIT | Godot 4.7 GDExtension written in GD++ | Not usable directly | Techniques studied: quad-tree chunks, per-chunk MultiMesh (one draw call per mesh), deterministic placement seeded by position, density by texture/height/slope/noise, swapping close instances for interactive scenes. Luminara already matches the first four (instanced vegetation per chunk, seeded by position, biome rules). |
| Godot-RealisticEnvironments | github.com/itzMeerkat/Godot-RealisticEnvironments | MIT | Godot 4.8 compute shaders (FFT ocean, physical sky, volumetric clouds) | Compute shaders not available in WebGL2 | Techniques studied: wind as a shared contract that waves and clouds follow; physical units. Ported: one wind vector (`weatherUniforms.uWindVec`) now drives vegetation sway, cloud drift, rain and snow angle and water ripples. |
| TCA Weather System | github.com/kS222138/TCA_Weather_System | MIT | Godot 4.6 addon | Not usable directly | Techniques studied: weather signals (type, rain/snow intensity, fog density, gusts), ground wetness via roughness, fog responding to rain, wind driving vegetation. Ported, original code: `systems/WeatherSystem.js` publishes the same kind of signals in `runtime.weather` (kind, rain, snow, fog, storm, wind, gust, wet, snowCover, lightning); wetness lowers roughness and darkens terrain, foliage and buildings; fog density follows rain and mist; snow accumulates on upward faces. |
| Water-Shader (Gerstner) | github.com/LesusX/Water-Shader | MIT | Godot 4 shader | Shader maths portable to GLSL | Planned: Gerstner waves, depth colour and edge foam for the lake and river. |
| godot-realistic-water | github.com/godot-extended-libraries/godot-realistic-water | MIT | Godot 3 demo shader | Portable maths | Studied; nothing installed. Raindrop ring ripples were added to the existing water shader instead. |
| godotwind | github.com/lihogloglo/godotwind | MIT | Godot 4.6 C# framework | Not usable directly | Techniques studied: async cell streaming, pre-merged chunks for distance, impostors, gameplay objects (doors) separated from statics, separate interior cells. Luminara uses the same interior-cell approach (this PR). |

## Installation notes

No new npm dependencies were added in this PR (interiors, villagers, wildlife and weather are all original code). Everything listed as "Working" in
`WORLD_SYSTEMS.md` is original code in this repository.
