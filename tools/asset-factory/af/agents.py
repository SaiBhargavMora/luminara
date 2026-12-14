"""The ten specialist roles. Each is a small, testable skill the Master Agent calls.

They are deliberately plain Python (no LLM needed to run the factory). An AI assistant (Claude in
this project, or a local model later) acts as the Master's planner and visual reviewer on top of
these skills: it reads contact sheets and reports, then approves, re-queues or edits recipes.
"""
from __future__ import annotations

import json
import random
import subprocess
from pathlib import Path

from . import imageqa, textures
from .paths import CONFIG, FACTORY, MATERIALS, REPO

AGENTS = {
    "master": "Understands requests, plans tasks, schedules batches, tracks quality, handles errors, records results.",
    "architectural_designer": "Buildings, ruins, bridges, castles and interior furniture: footprints, storeys, bays, roofs, openings.",
    "environment_artist": "Trees, bushes, grass, flowers, rocks, cliffs, logs, water features, terrain pieces and landscape props.",
    "procedural_modeller": "Runs the Blender generators: seeded geometry, repair, UVs, LODs, previews and GLB export.",
    "texture_artist": "Builds and maintains the PBR material library (procedural, CC0 imports, ComfyUI textures).",
    "character_designer": "Humanoid characters: proportions, clothing regions, rig and clips.",
    "creature_designer": "Animals, birds, dragons, wyverns, monsters: body plans, wings, horns, rig and clips.",
    "animation_specialist": "Procedural walk/idle/fly clips, checks that clips export and play in Three.js.",
    "optimisation_engineer": "gltfpack/meshoptimizer compression, LOD sanity, file-size budgets.",
    "qa_inspector": "Geometry checks, rendered-image checks, LOD silhouette, variation between seeds; decides pass/fix/reject.",
    "integration_engineer": "Three.js validation in the game's own loader, manifest, publishing to public/assets/factory.",
}


def recipes() -> dict:
    return json.loads((CONFIG / "recipes.json").read_text())


# ----------------------------------------------------------------------------- texture artist

def ensure_materials(names, size=512, log=print):
    built = []
    for n in sorted(set(names)):
        if not (MATERIALS / n / "meta.json").exists():
            if n not in textures.PRESETS:
                log(f"texture_artist: unknown material {n}")
                continue
            textures.build_preset(n, MATERIALS, size)
            built.append(n)
    if built:
        log(f"texture_artist: built {len(built)} materials: {', '.join(built)}")
    return built


def ensure_all_materials(size=512, log=print):
    return ensure_materials(textures.PRESETS.keys(), size, log)


# ----------------------------------------------------------------------------- designers

STYLE_WORDS = {
    "stone": {"style": "stone"}, "brick": {"style": "brick"}, "timber": {"style": "timber_plaster"},
    "half-timbered": {"style": "timber_plaster"}, "wooden": {"style": "plank"}, "plank": {"style": "plank"},
    "thatched": {"roof": "thatch"}, "thatch": {"roof": "thatch"}, "slate": {"roof": "roof_slate"},
    "tiled": {"roof": "roof_tiles"}, "shingled": {"roof": "roof_shingle"},
    "small": {"detail_scale": 0.85}, "large": {"detail_scale": 1.2}, "big": {"detail_scale": 1.2},
    "tall": {"storeys": 3}, "two-storey": {"storeys": 2}, "two-story": {"storeys": 2}, "single-storey": {"storeys": 1},
    "hip": {"roof_kind": "hip"}, "gable": {"roof_kind": "gable"},
}


def params_from_words(words) -> dict:
    p = {}
    for w in words:
        p.update(STYLE_WORDS.get(w, {}))
    return p


def designer_params(recipe_name: str, recipe: dict, rng: random.Random, words=()) -> dict:
    """Architectural/environment/creature designers translate request words into generator params.
    Everything not specified stays seed-driven so variation remains structural."""
    p = dict(recipe.get("params", {}))
    if recipe.get("agent") == "architectural_designer":
        p.update(params_from_words(words))
        p.pop("detail_scale", None)
        if p.get("storeys") and recipe_name in ("cabin", "blacksmith", "church"):
            p.pop("storeys")
    return p


# ----------------------------------------------------------------------------- optimisation engineer

def node_bin():
    import shutil
    return shutil.which("node") or "node"


def gltfpack(src: Path, dst: Path, log=print, simplify=None) -> dict:
    """meshoptimizer's gltfpack: quantise + EXT_meshopt_compression, keep names/extras/materials."""
    script = FACTORY / "scripts" / "pack.mjs"
    args = [node_bin(), str(script), str(src), str(dst)]
    if simplify:
        args.append(str(simplify))
    r = subprocess.run(args, capture_output=True, text=True, cwd=str(FACTORY))
    if r.returncode != 0:
        log(r.stdout[-800:] + r.stderr[-800:])
        return {"ok": False, "error": (r.stderr or r.stdout)[-400:]}
    try:
        return json.loads(r.stdout.strip().splitlines()[-1])
    except Exception:
        return {"ok": dst.exists(), "raw": r.stdout[-300:]}


# ----------------------------------------------------------------------------- integration engineer

def validate_in_three(glbs: list[Path], out_json: Path, shots_dir: Path, log=print) -> dict:
    """Runs scripts/validate.mjs: Khronos glTF-Validator + a real Three.js render through the game's
    own loader hook (src/assets/factoryAssets.js) in headless Chromium."""
    script = FACTORY / "scripts" / "validate.mjs"
    lst = out_json.with_suffix(".list.json")
    lst.write_text(json.dumps([str(p) for p in glbs]))
    r = subprocess.run([node_bin(), str(script), str(lst), str(out_json), str(shots_dir)], capture_output=True,
                       text=True, cwd=str(REPO))
    if r.returncode != 0:
        log("validate.mjs failed:\n" + r.stdout[-1500:] + r.stderr[-1500:])
    try:
        return json.loads(out_json.read_text())
    except Exception:
        return {}


# ----------------------------------------------------------------------------- QA inspector

def evaluate(rep: dict, recipe: dict, pack: dict, three: dict | None) -> dict:
    """Merge geometry, image, size and Three.js checks; produce deficiencies and a verdict."""
    if "error" in rep:
        return {"status": "error", "checks": [{"name": "generator_ran", "status": "fail", "value": rep["error"]}],
                "deficiencies": ["generator_error"]}
    checks = list(rep.get("checks", []))
    img_checks, img_metrics = imageqa.assess(rep)
    checks += img_checks
    budget = {**{"glb_kb": 600}, **recipe.get("budget", {})}
    kb = pack.get("kb")
    if kb is not None:
        checks.append({"name": "file_size", "status": "pass" if kb <= budget["glb_kb"] else "fail", "value": kb,
                       "limit": budget["glb_kb"], "detail": "packed GLB size in KB"})
    checks.append({"name": "gltfpack", "status": "pass" if pack.get("ok") else "fail", "value": pack.get("ok"),
                   "detail": pack.get("error", "")})
    lods = rep.get("lods", [])
    want_lods = len(recipe.get("lods", [1.0, 0.5, 0.2]))
    checks.append({"name": "lods_present", "status": "pass" if len(lods) >= want_lods else "fail",
                   "value": len(lods), "limit": want_lods})
    if len(lods) > 1:
        dec = all(lods[i + 1]["tris"] <= lods[i]["tris"] for i in range(len(lods) - 1))
        red = lods[-1]["tris"] / max(1, lods[0]["tris"])
        small = lods[0]["tris"] < 600  # a few hundred triangles: LODs cannot and need not save much
        checks.append({"name": "lods_reduce", "status": "pass" if dec and (red < 0.95 or small) else "warn",
                       "value": round(red, 3), "detail": "last LOD tris / LOD0 tris" + (" (small asset)" if small else "")})
    if three is not None:
        errs = three.get("errors") or []
        checks.append({"name": "threejs_loads", "status": "pass" if three.get("loaded") and not errs else "fail",
                       "value": three.get("loaded"), "detail": "; ".join(errs)[:300]})
        if three.get("skin_stretch") is not None:
            st = three["skin_stretch"]
            checks.append({"name": "skinning_stretch", "status": "pass" if st <= 2.5 else "warn" if st <= 6 else "fail",
                           "value": st, "limit": 2.5,
                           "detail": "worst edge stretch over all clips vs bind pose " + str(three.get("skin_stretch_at", ""))})
        val = three.get("validator", {})
        checks.append({"name": "gltf_validator", "status": "pass" if val.get("errors", 1) == 0 else "fail",
                       "value": val.get("errors"), "detail": f"{val.get('warnings', 0)} warnings"})
        if three.get("missing_materials"):
            checks.append({"name": "threejs_materials_resolved", "status": "fail",
                           "value": three["missing_materials"], "detail": "material names not found in library"})
        if rep.get("clips"):
            ok = set(three.get("clips", [])) >= set(c["name"] for c in rep["clips"])
            checks.append({"name": "animation_clips_play", "status": "pass" if ok else "fail",
                           "value": three.get("clips"), "detail": "clips exported and found by AnimationMixer"})
    fails = [c["name"] for c in checks if c["status"] == "fail"]
    warns = [c["name"] for c in checks if c["status"] == "warn"]
    status = "qa_passed" if not fails else "qa_failed"
    if status == "qa_passed" and warns:
        status = "needs_review"
    return {"status": status, "checks": checks, "deficiencies": fails, "warnings": warns, "image_metrics": img_metrics,
            "glb_kb": kb, "glb_packed": pack.get("out")}


FIXES = {
    # deficiency -> how the next attempt changes (applied by master.next_attempt)
    "polygon_budget": {"params": {"detail": 0.7}},
    "file_size": {"simplify": 0.6},
    "real_world_scale": {"reseed": True},
    "visible_in_all_views": {"reseed": True},
    "exposure": {"reseed": True},
    "lod_silhouette_kept": {"lod_soften": True},
    "manifold_edges": {"weld": 1e-4},
    "normals_outward": {"weld": 1e-4},
    "generator_error": {"reseed": True},
    "too_similar": {"reseed": True},
    "threejs_loads": {"reseed": True},
    "skinning_stretch": {"reseed": True},
}
