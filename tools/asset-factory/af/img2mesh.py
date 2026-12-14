"""Image-to-3D experimentation pipeline (TripoSR, local).

  image -> background removal (rembg, CPU) -> TripoSR reconstruction (GPU if it fits, else CPU)
        -> Blender repair job (generators/imported.py: clean, voxel-remesh, decimate, UV, materials,
           LODs, previews) -> GLB -> the same QA as every other asset, but the status is capped at
           'needs_review': a single-image reconstruction is never marked production-ready automatically.

TripoSR lives in its own folder and virtualenv (setup-triposr.ps1) and runs as a subprocess, so
its memory is fully released when it exits.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

from . import comfy, master, resources
from .paths import FACTORY, REFERENCES, WORK

SETTINGS = WORK / "settings.json"


def _settings():
    return json.loads(SETTINGS.read_text()) if SETTINGS.exists() else {}


def remove_background(src: Path, dst: Path) -> Path:
    try:
        from rembg import remove  # type: ignore
        from PIL import Image
        out = remove(Image.open(src).convert("RGBA"))
        out.save(dst)
        return dst
    except ImportError:
        print("img2mesh: rembg not installed; TripoSR will do its own foreground step")
        return src


def reconstruct(image: Path, outdir: Path) -> Path:
    s = _settings()
    tsr_dir = Path(s.get("triposr_dir", ""))
    tsr_py = Path(s.get("triposr_python", ""))
    if not (tsr_dir / "run.py").exists():
        raise SystemExit("TripoSR is not installed. Run tools/asset-factory/setup/windows/setup-triposr.ps1 first.")
    models = {m["id"]: m for m in json.loads((FACTORY / "config" / "models.json").read_text())["models"]}
    dev, why = resources.fits(models["triposr"])
    print(f"img2mesh: TripoSR on {dev} ({why})")
    if dev == "no":
        raise SystemExit("TripoSR cannot run now: " + why)
    # one heavy model at a time: make ComfyUI drop its checkpoint first
    resources.ModelSlot().acquire("triposr:base", {"comfyui": comfy.free_vram})
    comfy.free_vram()
    chunk = "8192" if dev == "cuda" else "2048"
    env = dict(os.environ)
    args = [str(tsr_py), "run.py", str(image), "--output-dir", str(outdir), "--model-save-format", "obj",
            "--chunk-size", chunk, "--mc-resolution", "256", "--no-remove-bg"]
    if s.get("triposr_model") and Path(s["triposr_model"], "model.ckpt").exists():
        args += ["--pretrained-model-name-or-path", s["triposr_model"]]  # local weights, no hub download
    if dev == "cpu":
        args += ["--device", "cpu"]
    t0 = time.time()
    r = subprocess.run(args, cwd=str(tsr_dir), env=env, capture_output=True, text=True)
    resources.ModelSlot().release()
    if r.returncode != 0:
        print(r.stdout[-2000:], r.stderr[-2000:])
        raise SystemExit("TripoSR failed")
    mesh = next(outdir.rglob("mesh.obj"))
    print(f"img2mesh: reconstructed in {time.time() - t0:.0f}s -> {mesh}")
    return mesh


def run(image: Path, name: str | None = None, category: str = "references/img2mesh", mesh: Path | None = None):
    name = name or image.stem.lower().replace(" ", "_").replace("-", "_")
    work = REFERENCES / "img2mesh" / name
    work.mkdir(parents=True, exist_ok=True)
    if mesh is None:
        clean = remove_background(image, work / "input_nobg.png")
        mesh = reconstruct(clean, work / "triposr")
    aid = f"img2mesh_{name}"
    job = {
        "asset_id": aid, "recipe": "img2mesh", "category": category, "generator": "imported.repair", "kind": "img2mesh",
        "seed": 0, "params": {"path": str(mesh), "target_size": 1.5, "voxel": 0.02, "tris": 8000},
        "out_dir": str(work / "factory"), "materials_dir": str(FACTORY / "library" / "materials"),
        "budget": {"tris": 12000, "texture_px": 1024}, "lods": [1.0, 0.5, 0.2], "lod_mode": "decimate",
        "render": {"res": 384, "samples": 16}, "qa": {"allow_open": False}, "fit_budget": True,
    }
    reps = master.run_blender([job], f"img2mesh_{name}")
    rep = reps[0]
    print(json.dumps({k: rep.get(k) for k in ("asset_id", "stats", "repairs", "error")}, indent=2))
    print("status: needs_review (image-to-3D results always need a human/AI visual review before approval)")
    return rep
