#!/usr/bin/env python3
"""Luminara Asset Factory command line.

  python factory.py doctor                      check tools, hardware, models
  python factory.py materials [--size 1024]     (re)build the PBR material library
  python factory.py request "a ruined stone tower and three oak trees"
  python factory.py run [--batch 6] [--samples 16] [--res 384] [--no-validate]
  python factory.py make "two taverns"          request + run in one go
  python factory.py status                      queue + library summary
  python factory.py pause | resume              pause/resume between batches (state is kept)
  python factory.py review                      contact sheet of assets waiting for review
  python factory.py approve <id> [--note ...]   copy into approved/<category>/<id>/vNNN
  python factory.py publish                     copy approved assets + materials into public/assets/factory
  python factory.py agents                      list the specialist roles
  python factory.py comfy <workflow> --prompt "…" [--seed N]   local image generation (ComfyUI)
  python factory.py img2mesh <image> [--name id]               local TripoSR -> Blender repair pipeline
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from af import agents, manifest, master, resources  # noqa: E402
from af.paths import MATERIALS, PAUSE_FLAG, WORK  # noqa: E402


def cmd_doctor(a):
    import shutil
    import subprocess
    s = resources.snapshot()
    print("hardware:", json.dumps(s.as_dict()))
    print("python:", sys.version.split()[0])
    try:
        import numpy, PIL, scipy  # noqa
        print("numpy/pillow/scipy: ok")
    except Exception as e:
        print("MISSING python packages:", e)
    cmd = master.blender_command(Path("x.json"))
    print("blender:", " ".join(cmd[:2]))
    if cmd[0] == sys.executable:
        try:
            import bpy  # noqa
            print("  bpy module:", bpy.app.version_string)
        except Exception:
            print("  no Blender found: set AF_BLENDER to blender.exe or put {\"blender\": \"…\"} in work/settings.json")
    print("node:", shutil.which("node") or "MISSING")
    nm = Path(__file__).resolve().parent / "node_modules"
    print("node deps (gltfpack, gltf-validator):", "ok" if (nm / "gltfpack").exists() else "MISSING: run npm install in tools/asset-factory")
    models = json.loads((Path(__file__).resolve().parent / "config" / "models.json").read_text())
    print("\nlocal model fit on this machine:")
    for m in models["models"]:
        dev, why = resources.fits(m, s)
        print(f"  {m['id']:<28} {dev:<13} {why}")


def cmd_materials(a):
    from af import textures
    for n in textures.PRESETS:
        textures.build_preset(n, MATERIALS, a.size)
        print("built", n)
    textures.contact_sheet(MATERIALS, list(textures.PRESETS), MATERIALS / "_contact.png")


def cmd_request(a):
    master.enqueue(a.text, a.seed)


def cmd_run(a):
    if PAUSE_FLAG.exists():
        PAUSE_FLAG.unlink()
    r = master.run(batch_size=a.batch, render_cfg={"res": a.res, "samples": a.samples, "device": a.device},
                   validate=not a.no_validate, max_batches=a.max_batches)
    print(r)


def cmd_make(a):
    master.enqueue(a.text, a.seed)
    cmd_run(a)


def cmd_status(a):
    q = master.load_queue()
    from collections import Counter
    c = Counter(it["status"] for it in q["items"])
    print("queue:", dict(c), "| paused" if PAUSE_FLAG.exists() else "")
    m = manifest.load()
    c2 = Counter(e["quality_status"] for e in m["assets"].values())
    print("library:", dict(c2))
    for it in q["items"][-40:]:
        print(f"  {it['asset_id']:<24} {it['status']:<13} attempt {it['iteration'] + 1}  {it['agent']}")


def cmd_pause(a):
    PAUSE_FLAG.write_text("paused by user")
    print("will pause after the current batch")


def cmd_resume(a):
    if PAUSE_FLAG.exists():
        PAUSE_FLAG.unlink()
    cmd_run(a)


def cmd_review(a):
    from af import imageqa
    from af.paths import REPO
    m = manifest.load()
    rows = []
    for aid, e in sorted(m["assets"].items()):
        att = e["attempts"][-1] if e["attempts"] else None
        newer = (e["quality_status"] == "approved" and att and att["status"] in ("qa_passed", "needs_review")
                 and e["versions"] and att.get("time", "") > e["versions"][-1]["time"])
        if e["quality_status"] in ("qa_passed", "needs_review") or newer or (a.all and att):
            if newer:
                e = dict(e, quality_status=f"update for v{len(e['versions']):03d}: {att['status']}")
            paths = [str(REPO / att["previews"][k]) for k in ("front34", "side", "back34", "top") if k in att["previews"]]
            rows.append((f"{aid} ({att['polycount']} tris, {att.get('glb_kb')} KB)", paths, e["quality_status"]))
    per = 10
    for k in range(0, len(rows), per):
        out = WORK / "review" / f"review_{k // per + 1:02d}.jpg"
        imageqa.contact_sheet(rows[k:k + per], out)
        print(f"{len(rows[k:k + per])} assets -> {out}")


def cmd_approve(a):
    m = manifest.load()
    ids = a.ids
    if ids == ["all-passed"]:
        ids = [k for k, e in m["assets"].items() if e["quality_status"] == "qa_passed"]
    for aid in ids:
        v = manifest.approve(m, aid, a.reviewer, a.note)
        print(f"approved {aid} v{v['version']:03d}")
    manifest.save(m)


def cmd_publish(a):
    m = manifest.load()
    manifest.publish(m, a.ids or None)


def cmd_agents(a):
    for k, v in agents.AGENTS.items():
        print(f"{k:<24} {v}")


def cmd_comfy(a):
    from af import comfy
    comfy.run_workflow(a.workflow, a.prompt, a.seed, a.negative, a.out, batch=a.batch, input_image=a.image,
                       denoise=a.denoise, template=a.template)


def cmd_img2mesh(a):
    from af import img2mesh
    img2mesh.run(Path(a.image), a.name, a.category)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = p.add_subparsers(dest="cmd", required=True)
    sp.add_parser("doctor").set_defaults(f=cmd_doctor)
    s = sp.add_parser("materials"); s.add_argument("--size", type=int, default=512); s.set_defaults(f=cmd_materials)
    s = sp.add_parser("request"); s.add_argument("text"); s.add_argument("--seed", type=int); s.set_defaults(f=cmd_request)
    for name, fn in (("run", cmd_run), ("resume", cmd_resume), ("make", cmd_make)):
        s = sp.add_parser(name)
        if name == "make":
            s.add_argument("text"); s.add_argument("--seed", type=int)
        s.add_argument("--batch", type=int, default=6)
        s.add_argument("--res", type=int, default=384)
        s.add_argument("--samples", type=int, default=16)
        s.add_argument("--device", default="CPU", help="CPU, or CUDA/OPTIX for the Blender app on an NVIDIA GPU")
        s.add_argument("--no-validate", action="store_true")
        s.add_argument("--max-batches", type=int)
        s.set_defaults(f=fn)
    sp.add_parser("status").set_defaults(f=cmd_status)
    sp.add_parser("pause").set_defaults(f=cmd_pause)
    s = sp.add_parser("review"); s.add_argument("--all", action="store_true"); s.set_defaults(f=cmd_review)
    s = sp.add_parser("approve"); s.add_argument("ids", nargs="+"); s.add_argument("--reviewer", default="human")
    s.add_argument("--note", default=""); s.set_defaults(f=cmd_approve)
    s = sp.add_parser("publish"); s.add_argument("ids", nargs="*"); s.set_defaults(f=cmd_publish)
    sp.add_parser("agents").set_defaults(f=cmd_agents)
    s = sp.add_parser("comfy"); s.add_argument("workflow"); s.add_argument("--prompt", required=True)
    s.add_argument("--negative", default=""); s.add_argument("--seed", type=int, default=1); s.add_argument("--out")
    s.add_argument("--image", help="reference picture for img2img workflows"); s.add_argument("--batch", type=int, default=1)
    s.add_argument("--denoise", type=float, default=0.55); s.add_argument("--template", help="prompt template from comfyui/prompts.json")
    s.set_defaults(f=cmd_comfy)
    s = sp.add_parser("img2mesh"); s.add_argument("image"); s.add_argument("--name"); s.add_argument("--category", default="references/img2mesh")
    s.set_defaults(f=cmd_img2mesh)
    a = p.parse_args()
    a.f(a)


if __name__ == "__main__":
    main()
