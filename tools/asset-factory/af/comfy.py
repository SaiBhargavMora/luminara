"""Local image generation through a ComfyUI server on this machine (http://127.0.0.1:8188).

* checks the server's own VRAM report (/system_stats) and the model's needs before queueing
* one heavy model at a time: the model slot asks ComfyUI to unload (/free) before TripoSR runs
* every request is recorded next to its images (workflow, prompt, seed, model) for reproducibility
* texture mode turns the result into a seamless PBR set in the material library
No cloud endpoints: the URL is refused unless it points at localhost.
"""
from __future__ import annotations

import json
import time
import urllib.parse
import uuid
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

from . import resources, textures
from .paths import CONFIG, FACTORY, MATERIALS, REFERENCES

SERVER = "http://127.0.0.1:8188"
WORKFLOWS = FACTORY / "comfyui" / "workflows"
PROMPTS = json.loads((FACTORY / "comfyui" / "prompts.json").read_text())


def _local_only(url):
    host = urllib.parse.urlparse(url).hostname
    if host not in ("127.0.0.1", "localhost", "::1"):
        raise SystemExit("refusing a non-local ComfyUI URL: the factory never uses remote inference")


def _get(path):
    _local_only(SERVER)
    with urllib.request.urlopen(SERVER + path, timeout=30) as r:
        return json.loads(r.read())


def _post(path, data):
    _local_only(SERVER)
    req = urllib.request.Request(SERVER + path, data=json.dumps(data).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        body = r.read()
        return json.loads(body) if body else {}


def upload_image(path: Path) -> str:
    """Copy a local reference image into ComfyUI's input folder (POST /upload/image); returns its name there."""
    _local_only(SERVER)
    path = Path(path)
    boundary = "----luminara" + uuid.uuid4().hex
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{path.name}\"\r\n"
            f"Content-Type: application/octet-stream\r\n\r\n").encode() + path.read_bytes() + \
        f"\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"overwrite\"\r\n\r\ntrue\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(SERVER + "/upload/image", data=body,
                                 headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(req, timeout=60) as r:
        info = json.loads(r.read())
    return (info.get("subfolder") + "/" if info.get("subfolder") else "") + info["name"]


def free_vram(_slot=None):
    """Ask ComfyUI to unload models and free VRAM (used before TripoSR / Blender GPU renders)."""
    try:
        _post("/free", {"unload_models": True, "free_memory": True})
    except Exception:
        pass


def server_vram():
    st = _get("/system_stats")
    dev = (st.get("devices") or [{}])[0]
    return dev.get("name"), dev.get("vram_total", 0) / 2**30, dev.get("vram_free", 0) / 2**30


def model_for_workflow(wf: dict):
    for node in wf.values():
        if node["class_type"] == "CheckpointLoaderSimple":
            return node["inputs"]["ckpt_name"]
    return None


def run_workflow(name: str, prompt: str, seed: int = 1, negative: str = "", out: str | None = None, batch: int = 1,
                 input_image: str | None = None, denoise: float = 0.55, template: str | None = None, subject: str | None = None):
    wf = json.loads((WORKFLOWS / f"{name}.json").read_text())
    if template:
        prompt = PROMPTS["templates"][template].replace("%STYLE%", PROMPTS["style"]).replace("%SUBJECT%", subject or prompt)
    negative = negative or PROMPTS["negative"]
    ckpt = model_for_workflow(wf)
    models = {f["name"]: m for m in json.loads((CONFIG / "models.json").read_text())["models"] for f in m["files"]}
    m = models.get(ckpt)
    try:
        gpu, vt, vf = server_vram()
    except Exception:
        raise SystemExit("ComfyUI is not running. Start it with tools/asset-factory/setup/windows/run-comfyui.ps1 and retry.")
    if m:
        snap = resources.snapshot()
        snap.vram_free_gb = vf
        snap.vram_total_gb = vt
        dev, why = resources.fits(m, snap)
        print(f"comfy: {ckpt} on {gpu}: {dev} ({why})")
        if dev == "no":
            raise SystemExit(f"{ckpt} does not fit right now: {why}")
    slot = resources.ModelSlot()
    slot.acquire(f"comfyui:{ckpt}", {"triposr": lambda s: None})
    if input_image and Path(input_image).exists():
        input_image = upload_image(Path(input_image))
    if "%INPUT_IMAGE%" in json.dumps(wf) and not input_image:
        raise SystemExit(f"workflow {name} needs --image <reference picture>")
    prefix = f"luminara/{name}_{seed}"
    text = json.dumps(wf)
    for k, v in {"%PROMPT%": prompt, "%NEGATIVE%": negative, "%PREFIX%": prefix, "%INPUT_IMAGE%": input_image or ""}.items():
        text = text.replace(k, json.dumps(v)[1:-1])
    wf = json.loads(text)
    for node in wf.values():
        for k, v in list(node["inputs"].items()):
            if v == "%SEED%":
                node["inputs"][k] = seed
            elif v == "%BATCH%":
                node["inputs"][k] = batch
            elif v == "%DENOISE%":
                node["inputs"][k] = denoise
    pid = _post("/prompt", {"prompt": wf})["prompt_id"]
    print(f"comfy: queued {pid}")
    t0 = time.time()
    while True:
        h = _get(f"/history/{pid}")
        if pid in h and h[pid].get("outputs"):
            break
        if time.time() - t0 > 1800:
            raise SystemExit("comfy: timed out")
        time.sleep(1.5)
    outdir = Path(out) if out else REFERENCES / "comfyui" / time.strftime("%Y%m%d")
    outdir.mkdir(parents=True, exist_ok=True)
    saved = []
    for node_out in h[pid]["outputs"].values():
        for im in node_out.get("images", []):
            q = urllib.parse.urlencode({"filename": im["filename"], "subfolder": im["subfolder"], "type": im["type"]})
            with urllib.request.urlopen(f"{SERVER}/view?{q}") as r:
                p = outdir / im["filename"]
                p.write_bytes(r.read())
                saved.append(p)
    record = {"workflow": name, "prompt": prompt, "negative": negative, "seed": seed, "model": ckpt,
              "licence": m["licence"] if m else "unknown", "images": [str(p) for p in saved], "seconds": round(time.time() - t0, 1)}
    (outdir / f"{name}_{seed}.json").write_text(json.dumps(record, indent=2))
    print(f"comfy: {len(saved)} images in {outdir} ({record['seconds']} s)")
    return saved


# ----------------------------------------------------------------------------- AI texture -> PBR set

def make_tileable(img: np.ndarray, blend=0.25) -> np.ndarray:
    """Seamless by offset-and-crossfade: swap quadrants, then feather the seam cross with the original."""
    h, w = img.shape[:2]
    shifted = np.roll(np.roll(img, h // 2, 0), w // 2, 1)
    yy, xx = np.mgrid[0:h, 0:w]
    dx = np.abs(xx - w / 2) / (w * blend / 2)
    dy = np.abs(yy - h / 2) / (h * blend / 2)
    m = np.clip(np.minimum(dx, dy), 0, 1)
    m = m * m * (3 - 2 * m)
    return shifted * m[..., None] + img * (1 - m[..., None])


def texture_from_image(src: Path, name: str, tile_m: float = 2.0, rough: float = 0.8, metal: float = 0.0, size=512):
    """Albedo from an AI image -> normal/ORM/height derived from luminance, saved as a library preset."""
    im = np.asarray(Image.open(src).convert("RGB").resize((size, size), Image.LANCZOS)).astype(np.float64) / 255
    im = make_tileable(im)
    lum = im @ np.array([0.2126, 0.7152, 0.0722])
    height = textures.blur(lum, 2) * 0.01
    pbr = textures.PBR(im, height, np.clip(rough + (0.5 - lum) * 0.2, 0.05, 1), np.full(lum.shape, metal))
    out = MATERIALS / name
    out.mkdir(parents=True, exist_ok=True)
    nrm = textures.normal_from_height(pbr.height, 1.0, tile_m, size)
    ao = textures.ao_from_height(pbr.height, size, 6)
    textures._save_png(out / "albedo.png", im)
    textures._save_png(out / "normal.png", nrm * 0.5 + 0.5)
    textures._save_png(out / "orm.png", np.stack([ao, pbr.rough, pbr.metal], -1))
    Image.fromarray((textures.norm01(height) * 65535).astype(np.uint16)).save(out / "height.png")
    meta = {"name": name, "description": f"AI texture from {src.name}", "tile_size_m": tile_m, "resolution": size,
            "alpha": False, "source": f"comfyui:{src.name}", "licence": "generated locally; see the model licence in the .json beside the source image",
            "seam_score": textures.tile_check(out / "albedo.png")}
    (out / "meta.json").write_text(json.dumps(meta, indent=2))
    return out
