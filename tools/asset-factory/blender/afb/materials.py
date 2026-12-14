"""Material assignment: builds glTF-friendly Principled BSDF materials from the PBR library.

The node layout is the one Blender's glTF exporter understands, so every map survives export:
  albedo  -> Base Color (alpha -> Alpha for leaf cards)
  orm     -> Separate Color: G -> Roughness, B -> Metallic, R -> glTF Material Output.Occlusion
  normal  -> Normal Map -> Normal
"""
from __future__ import annotations

import json
from pathlib import Path

import bpy

_cache: dict = {}


def _img(path: Path, non_color: bool):
    key = str(path)
    im = bpy.data.images.get(path.parent.name + "_" + path.stem)
    if im is None:
        im = bpy.data.images.load(key, check_existing=True)
        im.name = path.parent.name + "_" + path.stem
    im.colorspace_settings.name = "Non-Color" if non_color else "sRGB"
    return im


def _gltf_output_group():
    name = "glTF Material Output"
    g = bpy.data.node_groups.get(name)
    if g:
        return g
    g = bpy.data.node_groups.new(name, "ShaderNodeTree")
    g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    g.interface.new_socket("Thickness", in_out="INPUT", socket_type="NodeSocketFloat")
    return g


def preset_meta(lib: Path, preset: str) -> dict:
    p = lib / preset / "meta.json"
    return json.loads(p.read_text()) if p.exists() else {"tile_size_m": 1.0, "alpha": False}


def make_material(lib: Path, preset: str, name: str | None = None, emissive=None, double_sided=None,
                  roughness_scale=1.0):
    """Create (or reuse) a material for a library preset."""
    name = name or preset
    if name in _cache and _cache[name].name in bpy.data.materials:
        return _cache[name]
    meta = preset_meta(lib, preset)
    folder = lib / preset
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (600, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (300, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    alb = nt.nodes.new("ShaderNodeTexImage")
    alb.image = _img(folder / "albedo.png", False)
    alb.location = (-500, 250)
    # albedo x vertex colour: the exporter writes COLOR_0, Three.js multiplies it in
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    vc.location = (-500, 420)
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.location = (-150, 300)
    nt.links.new(alb.outputs["Color"], mix.inputs[6])
    nt.links.new(vc.outputs["Color"], mix.inputs[7])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    if meta.get("alpha"):
        nt.links.new(alb.outputs["Alpha"], bsdf.inputs["Alpha"])
        m.blend_method = "CLIP" if hasattr(m, "blend_method") else None
        try:
            m.surface_render_method = "DITHERED"
        except Exception:
            pass
        m.alpha_threshold = 0.5 if hasattr(m, "alpha_threshold") else None

    orm = nt.nodes.new("ShaderNodeTexImage")
    orm.image = _img(folder / "orm.png", True)
    orm.location = (-500, -50)
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.location = (-200, -50)
    nt.links.new(orm.outputs["Color"], sep.inputs["Color"])
    if roughness_scale != 1.0:
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        mul.inputs[1].default_value = roughness_scale
        nt.links.new(sep.outputs["Green"], mul.inputs[0])
        nt.links.new(mul.outputs[0], bsdf.inputs["Roughness"])
    else:
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    grp = nt.nodes.new("ShaderNodeGroup")
    grp.node_tree = _gltf_output_group()
    grp.location = (300, -300)
    nt.links.new(sep.outputs["Red"], grp.inputs["Occlusion"])

    nrm = nt.nodes.new("ShaderNodeTexImage")
    nrm.image = _img(folder / "normal.png", True)
    nrm.location = (-500, -350)
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.location = (-200, -350)
    nt.links.new(nrm.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    if emissive:
        col, strength = emissive
        bsdf.inputs["Emission Color"].default_value = (*col, 1)
        bsdf.inputs["Emission Strength"].default_value = strength
    if double_sided is None:
        double_sided = bool(meta.get("alpha"))
    m.use_backface_culling = not double_sided
    m["af_preset"] = preset
    m["af_tile_m"] = meta.get("tile_size_m", 1.0)
    _cache[name] = m
    return m


def material_set(lib: Path, spec: dict):
    """spec: key -> preset name or dict(preset=..., emissive=((r,g,b), s), roughness_scale=..).
    Returns (materials dict, uv tile dict)."""
    mats, tiles = {}, {}
    for key, v in spec.items():
        if isinstance(v, str):
            v = {"preset": v}
        preset = v["preset"]
        variant = v.get("variant")
        name = preset if not variant else f"{preset}__{variant}"
        mats[key] = make_material(lib, preset, name=name,
                                  emissive=v.get("emissive"), roughness_scale=v.get("roughness_scale", 1.0))
        tiles[key] = v.get("tile_m", preset_meta(lib, preset).get("tile_size_m", 1.0))
    return mats, tiles


def reset_cache():
    _cache.clear()
