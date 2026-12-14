"""Asset library manifest + versioned approval + publishing to the game.

library/manifest.json holds one entry per asset id with every generated attempt and every
approved version. Approved versions are copied to library/approved/<category>/<id>/vNNN/ and are
never overwritten: approving again creates the next version.
"""
from __future__ import annotations

import json
import shutil
import time
from pathlib import Path

from PIL import Image

from .paths import APPROVED, GAME_PUBLIC, MANIFEST, MATERIALS, REPO

LICENCE_GENERATED = ("Original asset generated procedurally by the Luminara Asset Factory from code in this "
                     "repository; no third-party geometry. Textures: procedural (CC0-equivalent, generated) "
                     "unless the material entry says otherwise.")


def load() -> dict:
    if MANIFEST.exists():
        return json.loads(MANIFEST.read_text())
    return {"schema": 1, "assets": {}}


def save(m: dict):
    MANIFEST.write_text(json.dumps(m, indent=2, sort_keys=True))


def rel(p) -> str:
    try:
        return str(Path(p).resolve().relative_to(REPO)).replace("\\", "/")
    except ValueError:
        return str(p)


def record_attempt(m: dict, rep: dict, status: str, evaluation: dict):
    job = rep["job"]
    aid = job["asset_id"]
    e = m["assets"].setdefault(aid, {
        "id": aid, "name": job.get("name") or aid.replace("_", " "), "category": job.get("category"),
        "recipe": job.get("recipe"), "generation_method": f"procedural:{job['generator']}",
        "agent": job.get("agent"), "licence": LICENCE_GENERATED, "attempts": [], "versions": [],
        "quality_status": "generated",
    })
    files = rep.get("files", {})
    stats = rep.get("stats", {})
    materials = stats.get("materials", [])
    e["attempts"].append({
        "time": time.strftime("%Y-%m-%dT%H:%M:%S"), "seed": job["seed"], "params": job.get("params", {}),
        "iteration": job.get("iteration", 0), "blender_source": rel(files.get("blend", "")),
        "glb": rel(evaluation.get("glb_packed") or files.get("glb_raw", "")),
        "previews": {k: rel(v) for k, v in (files.get("views") or {}).items()},
        "polycount": stats.get("tris"), "lods": rep.get("lods"), "materials": materials,
        "texture_paths": [rel(MATERIALS / mname.split("__")[0]) for mname in materials],
        "status": status, "failed": [c["name"] for c in evaluation.get("checks", []) if c["status"] == "fail"],
        "warnings": [c["name"] for c in evaluation.get("checks", []) if c["status"] == "warn"],
        "glb_kb": evaluation.get("glb_kb"), "meta": rep.get("meta"),
    })
    e["seed"] = job["seed"]
    e["quality_status"] = status if e["quality_status"] != "approved" else "approved"
    e["latest_attempt"] = len(e["attempts"]) - 1
    return e


def approve(m: dict, aid: str, reviewer: str, note: str = "") -> dict:
    """Copy the latest passing attempt into approved/<category>/<id>/vNNN (never overwrite)."""
    e = m["assets"][aid]
    att = next((a for a in reversed(e["attempts"]) if a["status"] in ("qa_passed", "needs_review")), None)
    if att is None:
        raise SystemExit(f"{aid}: no attempt has passed automated QA; nothing to approve")
    ver = len(e["versions"]) + 1
    dest = APPROVED / e["category"] / aid / f"v{ver:03d}"
    if dest.exists():
        raise SystemExit(f"{dest} already exists; refusing to overwrite an approved version")
    dest.mkdir(parents=True)
    src_glb = REPO / att["glb"]
    shutil.copy2(src_glb, dest / f"{aid}.glb")
    prev = att["previews"].get("front34")
    if prev:
        Image.open(REPO / prev).convert("RGBA").save(dest / "preview.png")
        Image.open(REPO / prev).convert("RGB").resize((256, 256)).save(dest / "thumb.jpg", quality=85)
    v = {"version": ver, "time": time.strftime("%Y-%m-%dT%H:%M:%S"), "seed": att["seed"], "params": att["params"],
         "glb": rel(dest / f"{aid}.glb"), "preview": rel(dest / "preview.png"), "polycount": att["polycount"],
         "lods": att["lods"], "materials": att["materials"], "texture_paths": att["texture_paths"],
         "reviewer": reviewer, "note": note, "blender_source": att["blender_source"], "meta": att["meta"],
         "glb_kb": round((dest / f"{aid}.glb").stat().st_size / 1024, 1)}
    (dest / "version.json").write_text(json.dumps(v, indent=2))
    e["versions"].append(v)
    e["quality_status"] = "approved"
    e["approved_version"] = ver
    return v


def publish(m: dict, ids=None, log=print) -> Path:
    """Copy approved assets + the materials they use into public/assets/factory for the game."""
    GAME_PUBLIC.mkdir(parents=True, exist_ok=True)
    out = {"schema": 1, "generated": time.strftime("%Y-%m-%dT%H:%M:%S"), "materials": {}, "assets": {}}
    used = set()
    for aid, e in sorted(m["assets"].items()):
        if ids and aid not in ids:
            continue
        if e.get("quality_status") != "approved" or not e.get("versions"):
            continue
        v = e["versions"][-1]
        dst_rel = f"{e['category']}/{aid}.v{v['version']:03d}.glb"
        dst = GAME_PUBLIC / dst_rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        if not dst.exists():
            shutil.copy2(REPO / v["glb"], dst)
        out["assets"][aid] = {"url": dst_rel, "category": e["category"], "version": v["version"],
                              "lods": v["lods"], "materials": v["materials"], "polycount": v["polycount"],
                              "meta": v.get("meta"), "recipe": e.get("recipe")}
        used.update(mn.split("__")[0] for mn in v["materials"])
    for name in sorted(used):
        src = MATERIALS / name
        meta = json.loads((src / "meta.json").read_text())
        dst = GAME_PUBLIC / "materials" / name
        dst.mkdir(parents=True, exist_ok=True)
        for mapn in ("albedo", "normal", "orm"):
            im = Image.open(src / f"{mapn}.png")
            target = dst / f"{mapn}.webp"
            if mapn == "albedo" and meta.get("alpha"):
                im.save(target, quality=90, method=4, exact=True)
            else:
                im.convert("RGB").save(target, quality=90 if mapn == "albedo" else 95, method=4)
        out["materials"][name] = {"path": f"materials/{name}", "tile_size_m": meta["tile_size_m"],
                                  "alpha": meta.get("alpha", False), "licence": meta.get("licence"),
                                  "source": meta.get("source")}
    if not ids:
        # the game folder holds only the current version of each asset (history stays in library/approved)
        keep = {GAME_PUBLIC / a["url"] for a in out["assets"].values()}
        stale = [p for p in GAME_PUBLIC.rglob("*.glb") if p not in keep]
        for p in stale:
            p.unlink()
        if stale:
            log(f"removed {len(stale)} superseded GLBs from {rel(GAME_PUBLIC)}")
    (GAME_PUBLIC / "manifest.json").write_text(json.dumps(out, indent=2))
    log(f"published {len(out['assets'])} assets and {len(out['materials'])} materials to {rel(GAME_PUBLIC)}")
    return GAME_PUBLIC / "manifest.json"
