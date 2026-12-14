# Luminara Asset Factory

A local-first, free-only pipeline that designs, builds, checks and ships 3D assets for Luminara.
Everything here runs on your own machine with free and open tools. It never calls paid APIs,
cloud inference or subscription services.

```
request ("a tavern, two oak trees and a well")
  -> master agent: parse, pick recipes, seeds and specialist agents, queue
  -> Blender (headless): procedural generator -> materials -> repair -> pivot/scale -> budget fit
                         -> QA inspection -> rig + clips (creatures) -> LODs -> Cycles previews -> GLB
  -> gltfpack (meshoptimizer) -> Khronos glTF-Validator -> load and render in the game's own Three.js
  -> QA inspector: geometry + image checks on the real renders + size + LOD silhouette + variation
  -> pass / needs_review / fail -> automatic repair attempt (up to 3) -> contact sheet for review
  -> approve (versioned copy) -> publish into public/assets/factory for the game
```

An asset is never "done" because its script ran: it has to pass the checks on its rendered previews
and on its Three.js render, and a person (or Claude, recorded as reviewer) has to approve it.

## Quick start (Windows, PowerShell)

Open PowerShell in the repo folder (`luminara`). These scripts ask before every install and download.

```powershell
# 1. What does this laptop have? (read-only, installs nothing)
powershell -ExecutionPolicy Bypass -File tools\asset-factory\setup\windows\hardware-check.ps1

# 2. Blender, Python, Node, and the factory's own packages (asks first, ~2 GB)
powershell -ExecutionPolicy Bypass -File tools\asset-factory\setup\windows\setup.ps1

# 3. Build the material library, then make something
cd tools\asset-factory
.\.venv\Scripts\python factory.py materials
.\.venv\Scripts\python factory.py make "a tavern, two oak trees and a well"
.\.venv\Scripts\python factory.py review          # opens nothing; writes work\review\*.jpg
.\.venv\Scripts\python factory.py approve tavern_12345 --note "good"
.\.venv\Scripts\python factory.py publish
```

Optional AI parts (both need the GPU check from step 1 and ask before downloading models):

```powershell
powershell -ExecutionPolicy Bypass -File tools\asset-factory\setup\windows\setup-comfyui.ps1   # concept art, references, textures
powershell -ExecutionPolicy Bypass -File tools\asset-factory\setup\windows\run-comfyui.ps1     # start it (127.0.0.1 only)
powershell -ExecutionPolicy Bypass -File tools\asset-factory\setup\windows\setup-triposr.ps1   # rough image-to-3D
```

## Commands

| Command | What it does |
|---|---|
| `factory.py doctor` | Hardware (RAM, VRAM), Python packages, Blender, Node, which models fit now |
| `factory.py materials [--size 1024]` | Rebuild the 43 tileable PBR presets (albedo, normal, ORM, height) |
| `factory.py request "<text>"` / `run` / `make "<text>"` | Queue / process / both. Groups: village, forest, furniture, interior, ruins, creatures, water |
| `factory.py status` | Queue and library summary |
| `factory.py pause` / `resume` | Stops after the current batch; the queue survives restarts |
| `factory.py review [--all]` | Contact sheet of assets waiting for a decision |
| `factory.py approve <ids>... [--reviewer] [--note]` | Versioned copy to `library/approved/<category>/<id>/vNNN` (never overwrites) |
| `factory.py publish [ids]` | Copy approved GLBs + used materials (webp) into `public/assets/factory`, write its manifest |
| `factory.py comfy <workflow> --prompt "..." [--image ref.png] [--template ...]` | Local ComfyUI image generation |
| `factory.py img2mesh <image> [--name id]` | TripoSR reconstruction, then Blender repair; always `needs_review` |
| `python -m af.pbr_import polyhaven/ambientcg/folder ...` | Import CC0 PBR sets into the material library |

## What it can build (61 recipes)

- **Architecture:** house, cabin, tavern, shop, blacksmith, warehouse, church, tower, castle, bridge,
  ruined house/tower/church. Wall openings, framing, windows with shutters and flower boxes, doors,
  gable/hip/cone/pyramid roofs, chimneys, signs, porches, awnings, wings, belfries, crenellations.
- **Nature:** oak, birch, willow, dead tree, pine, bush, grass, flowers (7 species), rocks (boulder,
  slab, spire, cluster), cliff, mushrooms (5), logs and stumps, vegetation clusters.
- **Furniture:** tables, chairs, bench, bed, shelves, barrel, crate, chest, cupboard, anvil, cauldron.
- **Environment:** fences (4 styles), well, market stall, woodpile, haystack, signpost, lamppost,
  cart, farm plots (5 crops), roads, pond, waterfall, stream, cave, terrain patch.
- **Creatures (rigged, with idle/walk/attack and fly clips):** deer, wolf, boar, bird, dragon,
  wyvern, troll, spider, villager.

Every recipe is seed-based. Seeds change proportions, layout, openings, roof type, materials and
details, not just colour; the variation check renders silhouettes across seeds and reseeds any asset
that is more than 93% identical to a sibling.

## Folder layout

```
factory.py               CLI
af/                      orchestration (plain Python: numpy, pillow, scipy, psutil)
  master.py              request parsing, queue, batches, repair loop
  agents.py              the 10 specialist roles, QA evaluation, gltfpack, Three.js validation
  textures.py            procedural tileable PBR synthesis
  imageqa.py             checks on rendered previews (exposure, coverage, LOD silhouettes, variation)
  manifest.py            asset manifest, approval/versioning, publishing
  resources.py           RAM/VRAM snapshot, "does this model fit", single heavy model at a time
  comfy.py               local ComfyUI client (refuses non-local URLs)
  img2mesh.py            TripoSR runner + repair job
  pbr_import.py          CC0 Poly Haven / ambientCG importer
blender/                 runs inside Blender (or pip bpy)
  job.py                 one batch of jobs: build, repair, QA, rig, LOD, render, export
  afb/                   mesh builder, materials, walls, QA, render, export, rig
  generators/            architecture, nature, furniture, environment, creatures, imported
config/recipes.json      recipes, budgets, expected sizes, groups
config/models.json       local models: sizes, VRAM/RAM, licences (read by setup scripts)
comfyui/                 API-format workflows and prompt style
scripts/                 pack.mjs (gltfpack), validate.mjs (glTF-Validator + Three.js render)
viewer/                  Three.js viewer used for validation (reuses the game's loader hook)
setup/windows/           PowerShell setup scripts
library/materials/       PBR presets (meta tracked; PNGs regenerated by `factory.py materials`)
library/generated/       attempts (ignored by git)
library/approved/        approved versions (ignored by git; published copies are in public/)
library/manifest.json    every asset: id, recipe, method, seed, params, attempts, checks, status, versions
work/                    queue, logs, settings.json, review sheets (ignored by git)
```

Game side: `src/assets/factoryAssets.jsx` loads `public/assets/factory/manifest.json`, swaps in the
shared library materials by name, builds `THREE.LOD`s, and exposes `useFactoryAsset(id)` and
`<FactoryAsset id clip>`.

## Starter library (2026-12-14)

59 assets generated (village, forest, furniture, ruins, water, creatures). 50 approved by Claude after
looking at the four Cycles views and the three.js render of each; published to `public/assets/factory`
(8.4 MB, 32 materials) and re-checked there in three.js with the shipped webp materials: 0 errors.
Not approved, waiting for a person: signpost (weak sign), one bush (sparse), waterfall (small sheet),
and the boar, bird, wolf, wyvern, dragon and troll (prototype bodies; dragon and troll stretch at the
shoulders when attacking). Review sheets: `python factory.py review`.

## Hardware rules

- One heavy model at a time (`resources.ModelSlot`): ComfyUI is told to unload before TripoSR runs.
- Before any model runs, `resources.fits()` compares its VRAM/RAM needs with what is free right now
  and picks GPU, GPU low-VRAM, CPU, or refuses.
- The queue waits while system RAM is low and can be paused at any time; Blender renders on the CPU.
- RTX 3050 Laptop comes with 4 GB or 6 GB. On 4 GB: SD 1.5 fits; SDXL only with `--lowvram`;
  TripoSR with a small chunk size. On 6 GB: SD 1.5 and TripoSR fit; SDXL with offloading.
  FLUX.2 klein 4B (Apache-2.0) needs ~8 GB, so it is optional and slow here.

## Licences

| Thing | Licence | Commercial |
|---|---|---|
| Generated assets and materials | yours (made by this code) | yes |
| Blender | GPL-2.0+ (outputs are yours) | yes |
| gltfpack / meshoptimizer | MIT | yes |
| glTF-Validator | Apache-2.0 | yes |
| SD 1.5 | CreativeML OpenRAIL-M | yes, with use restrictions |
| SDXL base | CreativeML OpenRAIL++-M | yes, with use restrictions |
| FLUX.2 klein 4B | Apache-2.0 | yes |
| TripoSR | MIT | yes |
| Poly Haven, ambientCG | CC0 | yes |

Rejected: Hunyuan3D (licence excludes EU/UK/South Korea, 10 GB+), TRELLIS (16-24 GB),
SDXL-Turbo / FLUX.1-dev / FLUX.2 klein 9B (non-commercial), Stable Fast 3D off by default
(revenue cap), all hosted APIs. Details in `config/models.json`.

## Honest limitations

- Buildings, furniture, props, rocks and trees are the strongest. Creatures are rigged and animated
  but still blocky, prototype-grade bodies: good for blockouts and distant wildlife.
- The GPU parts (ComfyUI, TripoSR) were built and tested against a stand-in server and a fake
  reconstruction in the cloud sandbox, not on a real GPU yet. Run the setup scripts on the laptop.
- The sandbox could not reach Hugging Face, Poly Haven or ambientCG, so no third-party model or
  texture has been downloaded. The importers are ready for when you can.
- TripoSR output is never production-ready: it is repaired, remeshed and kept in
  `library/references/img2mesh` as a blockout for a person to judge.
