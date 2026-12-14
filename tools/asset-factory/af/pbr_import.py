"""Texture Artist: import CC0 PBR materials from Poly Haven or ambientCG into the material library.

  python -m af.pbr_import polyhaven <asset_id> [--as name] [--tile 2.0] [--res 1k]
  python -m af.pbr_import ambientcg <AssetID>  [--as name] [--tile 2.0] [--res 1K]
  python -m af.pbr_import folder <path-to-unzipped-folder> --as name --source "<url>" [--tile 2.0]

Both sites publish under CC0 (public domain); the licence and source URL are written to the
material's meta.json. Downloads show their size first and need --yes to proceed. Maps are
re-packed into the factory layout (albedo / normal (OpenGL) / orm / height) at 512 or 1024 px.
"""
from __future__ import annotations

import argparse
import io
import json
import re
import sys
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from af import textures  # noqa: E402
from af.paths import MATERIALS  # noqa: E402

UA = {"User-Agent": "luminara-asset-factory"}


def _fetch(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def _size(url):
    req = urllib.request.Request(url, headers=UA, method="HEAD")
    with urllib.request.urlopen(req, timeout=60) as r:
        return int(r.headers.get("Content-Length", 0))


def _load(path_or_bytes, size, mode="RGB"):
    im = Image.open(io.BytesIO(path_or_bytes) if isinstance(path_or_bytes, bytes) else path_or_bytes)
    if im.mode in ("I;16", "I"):
        a = np.asarray(im).astype(np.float64)
        a = a / max(a.max(), 1)
        return np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)).astype(np.float64) / 255
    return np.asarray(im.convert(mode).resize((size, size), Image.LANCZOS)).astype(np.float64) / 255


def write_material(name, maps: dict, tile_m: float, source: str, size=1024, normal_dx=False):
    out = MATERIALS / name
    out.mkdir(parents=True, exist_ok=True)
    alb = _load(maps["albedo"], size)
    if "normal" in maps:
        nrm = _load(maps["normal"], size)
        if normal_dx:
            nrm[..., 1] = 1 - nrm[..., 1]  # DirectX -> OpenGL
    else:
        h = _load(maps["height"], size, "L") * 0.01
        nrm = textures.normal_from_height(h, 1.0, tile_m, size) * 0.5 + 0.5
    if "arm" in maps:
        arm = _load(maps["arm"], size)
        ao, rough, metal = arm[..., 0], arm[..., 1], arm[..., 2]
    else:
        ao = _load(maps["ao"], size, "L") if "ao" in maps else np.ones(alb.shape[:2])
        rough = _load(maps["rough"], size, "L") if "rough" in maps else np.full(alb.shape[:2], 0.8)
        metal = _load(maps["metal"], size, "L") if "metal" in maps else np.zeros(alb.shape[:2])
    textures._save_png(out / "albedo.png", alb)
    textures._save_png(out / "normal.png", nrm)
    textures._save_png(out / "orm.png", np.stack([ao, rough, metal], -1))
    if "height" in maps:
        h = _load(maps["height"], size, "L")
        Image.fromarray((h * 65535).astype(np.uint16)).save(out / "height.png")
    meta = {"name": name, "description": f"Imported from {source}", "tile_size_m": tile_m, "resolution": size, "alpha": False,
            "source": source, "licence": "CC0 1.0 (public domain)"}
    (out / "meta.json").write_text(json.dumps(meta, indent=2))
    print(f"imported {name} -> {out}")
    return out


PATTERNS = {
    "albedo": r"(_color|_diff|_albedo|_basecolor)", "normal": r"(_normalgl|_nor_gl)", "normal_dx": r"(_normaldx|_nor_dx)",
    "rough": r"(_roughness|_rough)(?!.*_arm)", "ao": r"(_ambientocclusion|_ao)(?!.*_arm)", "metal": r"(_metalness|_metal)(?!.*_arm)",
    "height": r"(_displacement|_disp|_height)", "arm": r"_arm",
}


def classify(names):
    out = {}
    for n in names:
        low = n.lower()
        if not re.search(r"\.(png|jpe?g|tif|exr)$", low) or "preview" in low:
            continue
        for k, pat in PATTERNS.items():
            if re.search(pat, low) and k not in out:
                out[k] = n
                break
    return out


def from_folder(folder: Path, name, source, tile):
    files = classify([p.name for p in folder.iterdir()])
    maps = {k: folder / v for k, v in files.items() if k != "normal_dx"}
    dx = "normal" not in files and "normal_dx" in files
    if dx:
        maps["normal"] = folder / files["normal_dx"]
    return write_material(name, maps, tile, source, normal_dx=dx)


def polyhaven(asset, name, tile, res, yes):
    info = json.loads(_fetch(f"https://api.polyhaven.com/files/{asset}"))
    want = {"albedo": "Diffuse", "normal": "nor_gl", "arm": "arm", "height": "Displacement"}
    maps, total = {}, 0
    for k, key in want.items():
        entry = info.get(key, {}).get(res, {})
        f = entry.get("png") or entry.get("jpg")
        if f:
            maps[k] = f["url"]
            total += f.get("size", 0)
    print(f"Poly Haven {asset} @ {res}: {len(maps)} maps, {total / 2**20:.1f} MB, licence CC0")
    if not yes:
        print("re-run with --yes to download")
        return
    return write_material(name or asset, {k: _fetch(u) for k, u in maps.items()}, tile, f"https://polyhaven.com/a/{asset}")


def ambientcg(asset, name, tile, res, yes):
    url = f"https://ambientcg.com/get?file={asset}_{res}-PNG.zip"
    size = _size(url)
    print(f"ambientCG {asset} @ {res}: {size / 2**20:.1f} MB zip, licence CC0")
    if not yes:
        print("re-run with --yes to download")
        return
    z = zipfile.ZipFile(io.BytesIO(_fetch(url)))
    files = classify(z.namelist())
    dx = "normal" not in files and "normal_dx" in files
    maps = {k: z.read(v) for k, v in files.items() if k != "normal_dx"}
    if dx:
        maps["normal"] = z.read(files["normal_dx"])
    return write_material(name or asset.lower(), maps, tile, f"https://ambientcg.com/view?id={asset}", normal_dx=dx)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("site", choices=["polyhaven", "ambientcg", "folder"])
    ap.add_argument("asset")
    ap.add_argument("--as", dest="name")
    ap.add_argument("--tile", type=float, default=2.0, help="real-world metres covered by one texture tile")
    ap.add_argument("--res", default=None)
    ap.add_argument("--source", default="")
    ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()
    try:
        if a.site == "polyhaven":
            return polyhaven(a.asset, a.name, a.tile, a.res or "1k", a.yes)
        if a.site == "ambientcg":
            return ambientcg(a.asset, a.name, a.tile, a.res or "1K", a.yes)
    except OSError as e:  # urllib errors are OSErrors
        raise SystemExit(f"could not reach {a.site}: {e}. Download the zip in a browser, unzip it, and use: "
                         f"python -m af.pbr_import folder <unzipped folder> --as <name> --source <page url>")
    if a.site == "folder":
        from_folder(Path(a.asset), a.name or Path(a.asset).name.lower(), a.source or "local folder", a.tile)


if __name__ == "__main__":
    main()
