"""Quality Assurance Inspector (image side): judges the actual rendered previews.

Metrics per asset (computed from the transparent-film renders):
  coverage      fraction of the frame the asset fills (too small => broken/degenerate geometry)
  aspect        silhouette bounding-box aspect
  exposure      mean luminance of the asset pixels (too dark => missing/black materials)
  magenta       share of pink "missing texture" pixels
  contrast      luminance std-dev (flat grey blob => textures/normals not showing)
  colourfulness Hasler-Süsstrunk metric (dead grey vs. over-saturated)
  lod_iou       silhouette IoU between LOD0 and the last LOD from the same camera
  hash          8x8 silhouette signature for variation checks across seeds
"""
from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


def _load(path):
    im = Image.open(path).convert("RGBA")
    a = np.asarray(im).astype(np.float32) / 255.0
    return a[..., :3], a[..., 3]


def view_metrics(path) -> dict:
    rgb, alpha = _load(path)
    mask = alpha > 0.5
    cov = float(mask.mean())
    out = {"coverage": round(cov, 4)}
    if cov < 1e-4:
        out.update(exposure=0, contrast=0, magenta=0, colourfulness=0, aspect=0)
        return out
    px = rgb[mask]
    lum = px @ np.array([0.2126, 0.7152, 0.0722])
    out["exposure"] = round(float(lum.mean()), 4)
    out["contrast"] = round(float(lum.std()), 4)
    r, g, b = px[:, 0], px[:, 1], px[:, 2]
    mag = (r > 0.7) & (b > 0.7) & (g < 0.3)
    out["magenta"] = round(float(mag.mean()), 4)
    rg = r - g
    yb = 0.5 * (r + g) - b
    out["colourfulness"] = round(float(math.sqrt(rg.std() ** 2 + yb.std() ** 2) + 0.3 * math.sqrt(rg.mean() ** 2 + yb.mean() ** 2)), 4)
    ys, xs = np.nonzero(mask)
    h = ys.max() - ys.min() + 1
    w = xs.max() - xs.min() + 1
    out["aspect"] = round(float(w / h), 3)
    out["bbox_fill"] = round(float(mask.sum() / (w * h)), 3)
    return out


def silhouette(path, size=32):
    _, alpha = _load(path)
    mask = alpha > 0.5
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        return np.zeros((size, size), bool)
    crop = mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    im = Image.fromarray((crop * 255).astype(np.uint8)).resize((size, size))
    return np.asarray(im) > 127


def iou(a, b):
    inter = np.logical_and(a, b).sum()
    uni = np.logical_or(a, b).sum()
    return float(inter / uni) if uni else 1.0


def lod_iou(lod0_path, lodn_path, screen_px=None):
    """Silhouette IoU of the last LOD vs LOD0. With screen_px, both renders are first reduced to the size the
    object really has on screen when that LOD switches in, so a far LOD is judged the way a player sees it."""
    _, a0 = _load(lod0_path)
    _, a1 = _load(lodn_path)
    if screen_px:
        ys, _ = np.nonzero(a0 > 0.5)
        obj_px = (ys.max() - ys.min() + 1) if len(ys) else a0.shape[0]
        f = min(1.0, max(24.0, screen_px) / obj_px)
        if f < 1.0:
            size = (max(8, int(a0.shape[1] * f)), max(8, int(a0.shape[0] * f)))
            a0 = np.asarray(Image.fromarray((a0 * 255).astype(np.uint8)).resize(size, Image.BOX)) / 255.0
            a1 = np.asarray(Image.fromarray((a1 * 255).astype(np.uint8)).resize(size, Image.BOX)) / 255.0
            # soft IoU on pixel coverage: thin foliage turns into partial pixels at distance, as on screen
            return round(float(np.minimum(a0, a1).sum() / max(1e-6, np.maximum(a0, a1).sum())), 4)
    return round(iou(a0 > 0.5, a1 > 0.5), 4)


def screen_height_px(size_m: float, distance: float, fov_deg=60.0, screen_h=1080) -> float | None:
    """Height in pixels of an object of size_m at distance on a 1080p screen with the game's 60 degree FOV."""
    if not distance or distance <= 0:
        return None
    return size_m / (2 * distance * np.tan(np.radians(fov_deg / 2))) * screen_h


def assess(report: dict, thresholds: dict | None = None) -> tuple[list, dict]:
    """Image checks for one asset report. Returns (checks, metrics)."""
    th = {"coverage_min": 0.004, "coverage_best_min": 0.01, "exposure_min": 0.06, "exposure_max": 0.92, "magenta_max": 0.002,
          "contrast_min": 0.02, "lod_iou_min": 0.80}
    th.update(thresholds or {})
    views = report.get("files", {}).get("views", {})
    checks, metrics = [], {}
    for name, path in views.items():
        if Path(path).exists():
            metrics[name] = view_metrics(path)
    if not metrics:
        return [{"name": "previews_rendered", "status": "fail", "value": 0, "limit": 4, "detail": "no previews"}], {}
    checks.append({"name": "previews_rendered", "status": "pass", "value": len(metrics), "limit": 4, "detail": ""})
    # thin props (fences, posts) are legitimately small end-on, so: no view may be (nearly) empty,
    # and the best view must show a real object
    cov = min(m["coverage"] for m in metrics.values())
    best = max(m["coverage"] for m in metrics.values())
    ok = cov >= th["coverage_min"] and best >= th["coverage_best_min"]
    checks.append({"name": "visible_in_all_views", "status": "pass" if ok else "fail",
                   "value": round(cov, 4), "limit": th["coverage_min"],
                   "detail": f"min frame coverage across views (best view {best:.3f})"})
    exp = float(np.mean([m["exposure"] for m in metrics.values()]))
    ok = th["exposure_min"] <= exp <= th["exposure_max"]
    checks.append({"name": "exposure", "status": "pass" if ok else "fail", "value": round(exp, 3),
                   "limit": [th["exposure_min"], th["exposure_max"]], "detail": "mean luminance of asset pixels"})
    mag = max(m["magenta"] for m in metrics.values())
    checks.append({"name": "no_missing_textures", "status": "pass" if mag <= th["magenta_max"] else "fail",
                   "value": mag, "limit": th["magenta_max"], "detail": "pink pixel share"})
    con = float(np.mean([m["contrast"] for m in metrics.values()]))
    checks.append({"name": "surface_detail_visible", "status": "pass" if con >= th["contrast_min"] else "warn",
                   "value": round(con, 3), "limit": th["contrast_min"], "detail": "luminance std-dev"})
    lod_path = report.get("files", {}).get("lod_last")
    if lod_path and "front34" in views and Path(lod_path).exists():
        lods = report.get("lods") or []
        size = max((report.get("stats") or {}).get("size_m") or [0])
        px = screen_height_px(size, lods[-1].get("distance")) if lods and size else None
        li = lod_iou(views["front34"], lod_path, px)
        metrics["lod_iou"] = li
        checks.append({"name": "lod_silhouette_kept", "status": "pass" if li >= th["lod_iou_min"] else "fail",
                       "value": li, "limit": th["lod_iou_min"],
                       "detail": "IoU of last LOD vs LOD0 silhouette" + (f" at its on-screen size (~{px:.0f}px tall)" if px else "")})
    return checks, metrics


def variation_matrix(paths_by_id: dict) -> dict:
    """Pairwise silhouette IoU across assets of the same recipe, front34 + side views.
    High IoU in *every* view means the assets are the same shape (a recolour is not a variant)."""
    sils = {}
    for aid, views in paths_by_id.items():
        sils[aid] = [silhouette(views[v]) for v in ("front34", "side", "top") if v in views]
    ids = list(sils)
    out = {}
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            s = min(iou(x, y) for x, y in zip(sils[a], sils[b])) if sils[a] and sils[b] else 0
            out[(a, b)] = round(s, 4)
    return out


def contact_sheet(rows: list[tuple[str, list[str], str]], out_path: Path, cell=240):
    """rows: (label, [image paths], status). One row per asset, views left to right."""
    ncol = max(len(r[1]) for r in rows) if rows else 1
    W = ncol * cell + 260
    H = len(rows) * cell
    sheet = Image.new("RGB", (W, max(H, 1)), (38, 59, 80))  # Luminara deep blue #263B50
    d = ImageDraw.Draw(sheet)
    for r, (label, paths, status) in enumerate(rows):
        y = r * cell
        col = {"qa_passed": (167, 189, 138), "approved": (229, 201, 145), "needs_review": (213, 182, 200),
               "rejected": (220, 100, 90)}.get(status, (200, 200, 200))
        d.rectangle([0, y, 255, y + cell - 2], fill=(30, 45, 60))
        d.text((10, y + 10), label, fill=(240, 240, 240))
        d.text((10, y + 30), status, fill=col)
        for c, p in enumerate(paths):
            if not Path(p).exists():
                continue
            im = Image.open(p).convert("RGBA").resize((cell - 4, cell - 4))
            bg = Image.new("RGBA", im.size, (92, 110, 120, 255))
            sheet.paste(Image.alpha_composite(bg, im).convert("RGB"), (260 + c * cell, y + 2))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, quality=88)
    return out_path
