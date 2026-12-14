"""Master Agent: request -> plan -> scheduled batches -> GENERATE/RENDER/INSPECT/REPAIR loop -> library.

State lives in work/queue.json, so a run can be paused (factory pause, Ctrl+C, low RAM) and
resumed later without losing or repeating finished work.
"""
from __future__ import annotations

import hashlib
import json
import os
import random
import re
import subprocess
import sys
import time
from pathlib import Path

from . import agents, imageqa, manifest, resources
from .paths import BLENDER_DIR, FACTORY, GENERATED, MATERIALS, PAUSE_FLAG, QUEUE, REPO, WORK

NUMBER_WORDS = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
                "eight": 8, "nine": 9, "ten": 10, "dozen": 12, "several": 4, "some": 3, "few": 3}


def log(msg):
    line = f"{time.strftime('%H:%M:%S')} {msg}"
    print(line, flush=True)
    with open(WORK / "factory.log", "a", encoding="utf-8") as f:
        f.write(line + "\n")


# ----------------------------------------------------------------------------- request understanding

def parse_request(text: str) -> list[dict]:
    """Turn 'three ruined stone towers and a forest' into [{recipe, count, words}].
    Multi-word keywords win over single words; group names (village, forest...) expand."""
    book = agents.recipes()
    rec, groups = book["recipes"], book["groups"]
    t = text.lower().replace(",", " , ").replace(" and ", " , ")
    chunks = [c.strip() for c in re.split(r"[,;\n]+|\bwith\b|\bplus\b", t) if c.strip()]
    items = []
    for ch in chunks:
        words = ch.split()
        count = 1
        for w in words:
            if w.isdigit():
                count = int(w)
                break
            if w in NUMBER_WORDS:
                count = NUMBER_WORDS[w]
                break
        matched = None
        # group words first
        for g in groups:
            if re.search(rf"\b{g}\b", ch):
                for r in groups[g]:
                    items.append({"recipe": r, "count": 1 if count == 1 else max(1, count // 2), "words": words})
                matched = g
                break
        if matched:
            continue
        best, best_len = None, 0
        for name, r in rec.items():
            for kw in r["keywords"] + [name.replace("_", " ")]:
                if re.search(rf"\b{re.escape(kw)}(s|es)?\b", ch) and len(kw) > best_len:
                    best, best_len = name, len(kw)
        if best:
            # "ruined" + a building => the ruined_ variant
            if ("ruined" in words or "ruin" in words or "abandoned" in words) and f"ruined_{best}" in rec:
                best = f"ruined_{best}"
            items.append({"recipe": best, "count": count, "words": words})
        else:
            log(f"master: no recipe for '{ch}' (try one of: {', '.join(sorted(rec))[:200]}…)")
    return items


def seed_for(text: str, k: int, base=None) -> int:
    h = int(hashlib.sha1(text.encode()).hexdigest()[:8], 16)
    return ((base if base is not None else h) + k * 7919) % 100000


# ----------------------------------------------------------------------------- queue

def load_queue() -> dict:
    if QUEUE.exists():
        q = json.loads(QUEUE.read_text())
        for it in q["items"]:
            if it["status"] == "running":  # interrupted mid-batch: redo it
                it["status"] = "pending"
        return q
    return {"items": [], "requests": []}


def save_queue(q):
    tmp = QUEUE.with_suffix(".tmp")
    tmp.write_text(json.dumps(q, indent=2))
    os.replace(tmp, QUEUE)


def plan(text: str, base_seed=None, max_iter=3) -> list[dict]:
    """Break a request into production items (one per asset), each owned by a specialist."""
    book = agents.recipes()
    items = []
    k = 0
    for req in parse_request(text):
        r = book["recipes"][req["recipe"]]
        for n in range(req["count"]):
            seed = seed_for(text, k, base_seed)
            k += 1
            rng = random.Random(seed)
            items.append({
                "asset_id": f"{req['recipe']}_{seed:05d}", "recipe": req["recipe"], "seed": seed,
                "params": agents.designer_params(req["recipe"], r, rng, req["words"]), "iteration": 0,
                "max_iter": max_iter, "status": "pending", "agent": r.get("agent"), "history": [],
                "request": text,
            })
    return items


def enqueue(text: str, base_seed=None):
    q = load_queue()
    existing = {it["asset_id"] for it in q["items"]}
    new = [it for it in plan(text, base_seed) if it["asset_id"] not in existing]
    q["items"] += new
    q["requests"].append({"text": text, "time": time.strftime("%Y-%m-%dT%H:%M:%S"), "items": len(new)})
    save_queue(q)
    log(f"master: queued {len(new)} assets for '{text}'")
    by_agent = {}
    for it in new:
        by_agent.setdefault(it["agent"], []).append(it["recipe"])
    for a, rs in by_agent.items():
        log(f"  {a}: {', '.join(rs)}")
    return new


# ----------------------------------------------------------------------------- blender

def blender_command(jobfile: Path) -> list[str]:
    """Prefer an explicit Blender install; fall back to the pip 'bpy' module in this Python."""
    exe = os.environ.get("AF_BLENDER")
    cfg = WORK / "settings.json"
    if not exe and cfg.exists():
        exe = json.loads(cfg.read_text()).get("blender")
    script = str(BLENDER_DIR / "job.py")
    if exe:
        return [exe, "--background", "--factory-startup", "--python", script, "--", str(jobfile)]
    return [sys.executable, script, str(jobfile)]


def build_job(it: dict, recipe: dict, defaults: dict, render_cfg: dict) -> dict:
    ver = it["iteration"] + 1
    out = GENERATED / recipe["category"] / it["asset_id"] / f"attempt{ver:02d}"
    job = {
        "asset_id": it["asset_id"], "recipe": it["recipe"], "category": recipe["category"],
        "generator": recipe["generator"], "kind": recipe["kind"], "seed": it["seed"], "params": it["params"],
        "out_dir": str(out), "materials_dir": str(MATERIALS), "agent": it["agent"], "iteration": it["iteration"],
        "budget": {**defaults["budget"], **recipe.get("budget", {})},
        "expected_size": recipe.get("expected_size"), "lods": recipe.get("lods", defaults["lods"]),
        "lod_mode": recipe.get("lod_mode", defaults["lod_mode"]), "lod_cull": recipe.get("lod_cull"),
        "render": render_cfg, "weld": it.get("weld", 0.0), "version": ver,
        "qa": recipe.get("qa") or ({"allow_open": True, "skip": ["texel_density_scale", "texel_density_consistency"]}
                                   if recipe["generator"].split(".")[0] in ("nature", "creatures") else {}),
        "fit_budget": True,
    }
    if it.get("lod_soften"):
        job["lods"] = [1.0] + [min(1.0, r * 1.6) for r in job["lods"][1:]]
        if job.get("lod_cull"):
            job["lod_cull"] = [c * 0.5 for c in job["lod_cull"]]
        else:
            job["lod_cull"] = [0, 0.15, 0.45, 0.8]
    return job


def run_blender(jobs: list[dict], tag: str, timeout=3600) -> list[dict]:
    jobfile = WORK / f"batch_{tag}.json"
    jobfile.write_text(json.dumps({"jobs": jobs}, indent=2))
    cmd = blender_command(jobfile)
    log(f"procedural_modeller: Blender batch of {len(jobs)} ({' '.join(Path(c).name for c in cmd[:2])})")
    with open(WORK / f"batch_{tag}.log", "w", encoding="utf-8") as lf:
        p = subprocess.run(cmd, stdout=lf, stderr=subprocess.STDOUT, timeout=timeout, cwd=str(FACTORY))
    reports = []
    for j in jobs:
        rp = Path(j["out_dir"]) / "report.json"
        if rp.exists():
            reports.append(json.loads(rp.read_text()))
        else:
            reports.append({"asset_id": j["asset_id"], "job": j, "error": f"no report (blender exit {p.returncode})"})
    return reports


# ----------------------------------------------------------------------------- the loop

def next_attempt(it: dict, ev: dict) -> bool:
    """Apply fixes for the deficiencies found. Returns False when out of attempts."""
    if it["iteration"] + 1 >= it["max_iter"]:
        return False
    it["iteration"] += 1
    for d in ev.get("deficiencies", []):
        fix = agents.FIXES.get(d, {"reseed": True})
        if fix.get("reseed"):
            it["seed"] = (it["seed"] + 1009) % 100000
        if "params" in fix:
            for k, v in fix["params"].items():
                it["params"][k] = round(it["params"].get(k, 1.0) * v, 3)
        if "weld" in fix:
            it["weld"] = fix["weld"]
        if fix.get("lod_soften"):
            it["lod_soften"] = True
        if "simplify" in fix:
            it["simplify"] = fix["simplify"]
    it["status"] = "pending"
    return True


def paused() -> bool:
    return PAUSE_FLAG.exists()


def run(batch_size=6, render_cfg=None, validate=True, max_batches=None, min_free_ram_gb=2.0):
    book = agents.recipes()
    defaults = book["defaults"]
    render_cfg = render_cfg or {"res": 384, "samples": 16, "device": "CPU"}
    agents.ensure_all_materials(log=log)
    m = manifest.load()
    batches = 0
    while True:
        if paused():
            log("master: paused (delete work/PAUSE or run 'factory resume')")
            return "paused"
        q = load_queue()
        pending = [it for it in q["items"] if it["status"] == "pending"]
        if not pending:
            log("master: queue empty")
            return "done"
        if max_batches is not None and batches >= max_batches:
            return "stopped"
        if not resources.wait_for_ram(min_free_ram_gb, log):
            PAUSE_FLAG.write_text("low RAM")
            return "paused"
        batch = pending[:batch_size]
        tag = time.strftime("%Y%m%d_%H%M%S")
        for it in batch:
            it["status"] = "running"
        save_queue(q)
        jobs = [build_job(it, book["recipes"][it["recipe"]], defaults, render_cfg) for it in batch]
        t0 = time.time()
        reports = run_blender(jobs, tag)
        log(f"procedural_modeller: batch rendered in {time.time() - t0:.0f}s")
        # optimisation engineer
        packs = {}
        for rep in reports:
            if "error" in rep:
                continue
            raw = Path(rep["files"]["glb_raw"])
            dst = raw.with_name(raw.stem + ".packed.glb")
            it = next(i for i in batch if i["asset_id"] == rep["asset_id"])
            packs[rep["asset_id"]] = agents.gltfpack(raw, dst, log, simplify=it.get("simplify"))
        # integration engineer: Three.js + glTF-Validator on the packed files
        three = {}
        if validate:
            glbs = [Path(p["out"]) for p in packs.values() if p.get("ok")]
            if glbs:
                res = agents.validate_in_three(glbs, WORK / f"three_{tag}.json", WORK / f"three_{tag}", log)
                for r in res.get("assets", []):
                    three[r["id"]] = r
        # QA inspector: verdicts + variation between seeds of the same recipe
        evs = {}
        for rep in reports:
            it = next(i for i in batch if i["asset_id"] == rep["asset_id"])
            rec = book["recipes"][it["recipe"]]
            evs[it["asset_id"]] = agents.evaluate(rep, rec, packs.get(it["asset_id"], {}),
                                                  three.get(it["asset_id"]) if validate else None)
        _variation_check(reports, batch, evs, m)
        q = load_queue()
        for rep in reports:
            aid = rep["asset_id"]
            ev = evs[aid]
            qi = next(i for i in q["items"] if i["asset_id"] == aid)
            for k in ("iteration", "seed", "params"):
                qi[k] = next(i for i in batch if i["asset_id"] == aid)[k]
            qi["history"].append({"iteration": qi["iteration"], "seed": qi["seed"], "status": ev["status"],
                                  "deficiencies": ev.get("deficiencies", []), "warnings": ev.get("warnings", [])})
            if "job" in rep:
                manifest.record_attempt(m, rep, ev["status"], ev)
            if ev["status"] in ("qa_passed", "needs_review"):
                qi["status"] = ev["status"]
                log(f"qa_inspector: {aid} -> {ev['status']}" + (f" (warnings: {', '.join(ev['warnings'])})" if ev.get("warnings") else ""))
            else:
                log(f"qa_inspector: {aid} failed {', '.join(ev.get('deficiencies', []))}")
                if not next_attempt(qi, ev):
                    qi["status"] = "rejected"
                    log(f"master: {aid} rejected after {qi['iteration'] + 1} attempts")
                else:
                    log(f"master: {aid} re-queued (attempt {qi['iteration'] + 1}, seed {qi['seed']})")
        save_queue(q)
        manifest.save(m)
        _sheet(reports, evs)
        batches += 1


def _variation_check(reports, batch, evs, m):
    """'Do not create identical assets with different colours': compare silhouettes of every new
    asset with siblings of the same recipe (this batch + already accepted ones)."""
    by_recipe = {}
    for rep in reports:
        if "error" in rep:
            continue
        r = rep["job"]["recipe"]
        by_recipe.setdefault(r, {})[rep["asset_id"]] = rep["files"]["views"]
    for aid, e in m["assets"].items():
        if e.get("quality_status") in ("qa_passed", "needs_review", "approved") and e["attempts"]:
            att = e["attempts"][-1]
            r = e.get("recipe")
            if r in by_recipe and aid not in by_recipe[r]:
                by_recipe[r][aid] = {k: str(REPO / v) for k, v in att["previews"].items()}
    new_ids = {rep["asset_id"] for rep in reports}
    for r, views in by_recipe.items():
        if len(views) < 2:
            continue
        mat = imageqa.variation_matrix(views)
        for (a, b), s in mat.items():
            if s > 0.93:
                victim = b if b in new_ids else a
                if victim in new_ids and evs[victim]["status"] in ("qa_passed", "needs_review"):
                    evs[victim]["status"] = "qa_failed"
                    evs[victim].setdefault("deficiencies", []).append("too_similar")
                    evs[victim]["checks"].append({"name": "too_similar", "status": "fail", "value": s,
                                                  "limit": 0.93, "detail": f"silhouette IoU vs {a if victim == b else b}"})


def _sheet(reports, evs):
    rows = []
    for rep in reports:
        if "error" in rep:
            continue
        v = rep["files"].get("views", {})
        paths = [v.get(k) for k in ("front34", "side", "back34", "top") if v.get(k)]
        if rep["files"].get("lod_last"):
            paths.append(rep["files"]["lod_last"])
        rows.append((f"{rep['asset_id']} ({rep['stats']['tris']} tris)", paths, evs[rep["asset_id"]]["status"]))
    if rows:
        out = WORK / "review" / f"batch_{time.strftime('%Y%m%d_%H%M%S')}.jpg"
        imageqa.contact_sheet(rows, out)
        log(f"qa_inspector: contact sheet {manifest.rel(out)}")
