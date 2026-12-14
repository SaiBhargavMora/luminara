"""Blender-side job runner.

Run either way:
  blender --background --factory-startup --python blender/job.py -- jobfile.json   (Blender app)
  python blender/job.py jobfile.json                                                (pip 'bpy' module)

For each job: GENERATE -> REPAIR -> INSPECT -> LODs -> RENDER -> EXPORT, then write report.json.
The outside-Blender master (af/master.py) reads the report, runs image QA, gltfpack, Three.js
validation, and decides whether to accept, repair-and-retry, or reject.
"""
from __future__ import annotations

import importlib
import json
import sys
import time
import traceback
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import bpy  # noqa: E402

from afb import materials as M  # noqa: E402
from afb import qa, render, export  # noqa: E402


def log(msg):
    print(f"[af] {msg}", flush=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M.reset_cache()


REGION_PREFIX = "afreg::"


def _regions_to_groups(ob, rig):
    """Store the generator's per-vertex weight regions as vertex groups (indices change during repair)."""
    by_key = {}
    for vi, allowed in rig["vert_region"].items():
        key = "*" if allowed is None else "|".join("~" if r is None else r for r in allowed)
        by_key.setdefault(key, []).append(int(vi))
    for key, vs in by_key.items():
        ob.vertex_groups.new(name=REGION_PREFIX + key).add(vs, 1.0, "REPLACE")
    rig["vert_region"] = {}


def _groups_to_regions(ob, rig):
    groups = {g.index: g.name[len(REGION_PREFIX):] for g in ob.vertex_groups if g.name.startswith(REGION_PREFIX)}
    out = {}
    for v in ob.data.vertices:
        best = max((g for g in v.groups if g.group in groups), key=lambda g: g.weight, default=None)
        if best is None or best.weight < 0.25:
            continue
        key = groups[best.group]
        out[v.index] = None if key == "*" else [None if r == "~" else r for r in key.split("|")]
    for gi in sorted(groups, reverse=True):
        ob.vertex_groups.remove(ob.vertex_groups[gi])
    rig["vert_region"] = out


def run_job(job: dict) -> dict:
    t0 = time.time()
    reset()
    out = Path(job["out_dir"])
    out.mkdir(parents=True, exist_ok=True)
    lib = Path(job["materials_dir"])
    mod_name, fn_name = job["generator"].rsplit(".", 1)
    mod = importlib.import_module(f"generators.{mod_name}")
    importlib.reload(mod)
    fn = getattr(mod, fn_name)
    params = dict(job.get("params") or {})
    log(f"{job['asset_id']}: generating {job['generator']}({job.get('kind')}, seed={job['seed']})")
    res = fn(job["seed"], job.get("kind"), params)
    rig = None
    if isinstance(res, dict):
        mb, spec, meta, rig = res["mesh"], res["materials"], res["meta"], res.get("rig")
    else:
        mb, spec, meta = res
    mats, tiles = M.material_set(lib, spec)
    # alpha cards plus single-sheet glass panes and water surfaces are open on purpose
    alpha_names = {m.name for m in mats.values()
                   if M.preset_meta(lib, m["af_preset"]).get("alpha") or m["af_preset"] in ("glass", "water")}
    ob = mb.build(mats, name=job["asset_id"], uv_tile=tiles, uv_seed=job["seed"])
    collision = list(mb.collision)
    if rig and rig.get("vert_region"):
        _regions_to_groups(ob, rig)  # survive weld/decimate, which renumber vertices
    actions = qa.repair(ob, log, merge_dist=float(job.get("weld", 0.0)), open_ok_materials=alpha_names)
    if job.get("pivot", "bottom_centre") == "bottom_centre":
        off = qa.set_pivot_bottom_centre(ob)
        if off.length > 1e-3:
            actions.append(f"moved pivot by {tuple(round(x, 3) for x in off)}")
            if rig:
                for b in rig["bones"]:
                    b["head"] = [b["head"][0] - off.x, b["head"][1] - off.y, b["head"][2] - off.z]
                    b["tail"] = [b["tail"][0] - off.x, b["tail"][1] - off.y, b["tail"][2] - off.z]
            for c in collision:
                if "center" in c:
                    c["center"] = [c["center"][0] - off.x, c["center"][1] - off.y, c["center"][2] - off.z]
    budget = job.get("budget", {})
    # Optimisation engineer, inside Blender: if the generator overshot the triangle budget,
    # collapse-decimate to fit rather than fail (cards and rig weights survive; recorded as a repair)
    tris0 = qa.tri_count(ob)
    if job.get("fit_budget") and budget.get("tris") and tris0 > budget["tris"]:
        ratio = budget["tris"] / tris0 * 0.95
        mod = ob.modifiers.new("fit", "DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        with bpy.context.temp_override(object=ob, active_object=ob):
            bpy.ops.object.modifier_apply(modifier=mod.name)
        actions.append(f"decimated {tris0} -> {qa.tri_count(ob)} tris to fit budget {budget['tris']}")
    exp = job.get("expected_size")
    qopt = job.get("qa", {})
    checks, stats = qa.inspect(ob, budget, tuple(exp) if exp else None, open_ok_materials=alpha_names,
                               allow_open=qopt.get("allow_open", False), skip=tuple(qopt.get("skip", ())))

    # rig + animation (creatures / characters)
    armature = None
    clips = []
    if rig:
        from afb import rig as R
        _groups_to_regions(ob, rig)
        armature, clips = R.build_rig(ob, rig, log)

    # LOD chain
    lod_ratios = job.get("lods", [1.0, 0.5, 0.2])
    alpha_slots = {i for i, m in enumerate(ob.data.materials) if m and m.name in alpha_names}
    lods = [ob]
    ob.name = f"{job['asset_id']}_lod0"
    lod_info = [{"level": 0, "ratio": 1.0, "tris": qa.tri_count(ob)}]
    if not rig:
        tris0 = lod_info[0]["tris"]
        for k, r in enumerate(lod_ratios[1:], start=1):
            r = max(r, min(1.0, 200.0 / max(1, tris0)))  # never below ~200 tris: tiny props keep their shape
            lo = export.make_lod(ob, r, f"{job['asset_id']}_lod{k}", alpha_slots, seed=job["seed"] + k,
                                 mode=job.get("lod_mode", "decimate"),
                                 cull_size=(job.get("lod_cull") or [None, 0.35, 0.9, 1.6])[min(k, 3)])
            lods.append(lo)
            lod_info.append({"level": k, "ratio": r, "tris": qa.tri_count(lo)})
    # LOD switch distances from the asset's size (screen-size heuristic)
    mn, mx = qa.bounds(ob)
    radius = max((mx - mn).length / 2, 0.1)
    for li in lod_info:
        li["distance"] = round(radius * [0, 6, 16, 40][min(li["level"], 3)], 1)

    # previews
    rcfg = job.get("render", {})
    files = {}
    if rcfg.get("enabled", True):
        render.setup_scene(rcfg.get("res", 384), rcfg.get("samples", 16), rcfg.get("device", "CPU"))
        render.ground_disc(radius * 3)
        vis = [ob] + ([armature] if armature else [])
        render.cull_backfaces_like_the_game(lods)
        render.isolate(vis)
        files["views"] = render.render_views(vis, out, "view", res=rcfg.get("res", 384), samples=rcfg.get("samples", 16))
        if len(lods) > 1:
            render.isolate([lods[-1]])
            files["lod_last"] = render.render_views([lods[-1]], out, f"lod{len(lods) - 1}",
                                                    views={"front34": render.VIEWS["front34"]}, frame_objs=[ob],
                                                    res=rcfg.get("res", 384), samples=rcfg.get("samples", 16))["front34"]
        render.restore_backfaces()
        render.isolate(lods + ([armature] if armature else []))
        for o in ("af_ground",):
            if o in bpy.data.objects:
                bpy.data.objects.remove(bpy.data.objects[o])

    # export (extras use glTF / Three.js axes: Y up, Blender -Y becomes +Z)
    def yup(v):
        return [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]

    def yup_shape(c):
        c = dict(c)
        if "center" in c:
            c["center"] = yup(c["center"])
        if "size" in c:
            c["size"] = [round(abs(x), 3) for x in (c["size"][0], c["size"][2], c["size"][1])]
        return c
    collision = [yup_shape(c) for c in collision]
    if "collision" in ob.keys():
        del ob["collision"]
    bmin, bmax = yup(mn), yup(mx)
    extras = {
        "id": job["asset_id"], "category": job.get("category"), "generator": job["generator"], "kind": job.get("kind"),
        "seed": job["seed"], "version": job.get("version", 1), "lods": lod_info, "collision": collision,
        "bounds": {"min": [bmin[0], bmin[1], min(bmin[2], bmax[2])], "max": [bmax[0], bmax[1], max(bmin[2], bmax[2])]},
        "clips": clips, "meta": meta,
    }
    for name in ("af_sun", "af_rim", "af_cam"):
        if name in bpy.data.objects:
            bpy.data.objects.remove(bpy.data.objects[name])
    roots = ([armature] if armature else []) + [o for o in lods if not (armature and o.parent == armature)]
    # game build: no embedded images, materials are matched by name to the shared library at runtime
    glb = export.export_glb(roots, out / f"{job['asset_id']}.glb", extras, animations=bool(rig))
    if job.get("standalone", False):
        # portable build with embedded WebP textures, for viewers outside the game
        export.export_glb(roots, out / f"{job['asset_id']}.standalone.glb", extras, animations=bool(rig),
                          embed_textures=True)
    blend = out / "source.blend"
    if job.get("save_blend", True):
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), check_existing=False, compress=True)
    report = {
        "asset_id": job["asset_id"], "job": job, "meta": meta, "stats": stats, "checks": checks,
        "repairs": actions, "lods": lod_info, "clips": clips, "files": {"glb_raw": str(glb), "blend": str(blend), **files},
        "collision": collision, "seconds": round(time.time() - t0, 2),
    }
    (out / "report.json").write_text(json.dumps(report, indent=2))
    log(f"{job['asset_id']}: done in {report['seconds']}s, {stats['tris']} tris, "
        f"{sum(c['status'] == 'fail' for c in checks)} failed checks")
    return report


def main():
    argv = sys.argv
    args = argv[argv.index("--") + 1:] if "--" in argv else argv[1:]
    jobfile = Path(args[0])
    spec = json.loads(jobfile.read_text())
    results = []
    for job in spec["jobs"]:
        try:
            results.append(run_job(job))
        except Exception as e:  # one bad job never kills the batch
            traceback.print_exc()
            out = Path(job["out_dir"])
            out.mkdir(parents=True, exist_ok=True)
            rep = {"asset_id": job["asset_id"], "job": job, "error": f"{type(e).__name__}: {e}",
                   "trace": traceback.format_exc()}
            (out / "report.json").write_text(json.dumps(rep, indent=2))
            results.append(rep)
    (jobfile.with_suffix(".done.json")).write_text(json.dumps([r.get("asset_id") for r in results]))


if __name__ == "__main__":
    main()
