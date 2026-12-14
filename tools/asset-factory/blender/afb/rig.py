"""Animation Specialist: armature from a creature skeleton, automatic skin weights and
procedural animation clips (walk, idle, fly/flap, attack) exported as glTF animations.

Weights: each vertex is bound to its nearest bone segments with inverse-distance^4 falloff
(top 3 influences), restricted to the bone chains of the body region the vertex was built for
when the generator tagged it. Deterministic and robust in background mode.
"""
from __future__ import annotations

import math

import bpy
from mathutils import Vector


def _seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length


import os
FALLOFF = float(os.environ.get('AF_RIG_FALLOFF', 3))  # inverse-distance power for skin weights


def build_rig(ob, rig: dict, log):
    """rig = {"bones": [{"name", "head", "tail", "parent", "region"}], "clips": [...], "vert_region": {vi: region}}"""
    arm_data = bpy.data.armatures.new(ob.name.replace("_lod0", "") + "_rig")
    arm = bpy.data.objects.new(ob.name.replace("_lod0", "") + "_rig", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    for o in bpy.context.scene.objects:
        o.select_set(False)
    arm.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for b in rig["bones"]:
        e = arm_data.edit_bones.new(b["name"])
        e.head = Vector(b["head"])
        e.tail = Vector(b["tail"])
        e.roll = 0.0
        eb[b["name"]] = e
    for b in rig["bones"]:
        if b.get("parent"):
            eb[b["name"]].parent = eb[b["parent"]]
            eb[b["name"]].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')

    # weights
    bones = [(b["name"], Vector(b["head"]), Vector(b["tail"]), b.get("region")) for b in rig["bones"]]
    groups = {n: ob.vertex_groups.new(name=n) for n, *_ in bones}
    vreg = rig.get("vert_region") or {}
    me = ob.data
    for v in me.vertices:
        reg = vreg.get(v.index)
        cands = [b for b in bones if reg is None or b[3] is None or b[3] == reg or (isinstance(reg, (list, tuple)) and b[3] in reg)]
        if not cands:
            cands = bones
        ds = sorted(((max(_seg_dist(v.co, h, t), 1e-4), n) for n, h, t, r in cands))[:4]
        ws = [1 / d ** FALLOFF for d, _ in ds]
        s = sum(ws)
        for (d, n), w in zip(ds, ws):
            if w / s > 0.02:
                groups[n].add([v.index], w / s, 'REPLACE')
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    ob.parent = arm

    # clips
    clips = []
    arm.animation_data_create()
    fps = 24
    bpy.context.scene.render.fps = fps
    for clip in rig.get("clips", []):
        act = bpy.data.actions.new(clip["name"])
        act.use_fake_user = True
        arm.animation_data.action = act
        frames = int(clip["seconds"] * fps)
        for pb in arm.pose.bones:
            pb.rotation_mode = 'XYZ'
        for f in range(frames + 1):
            ph = f / frames * math.tau
            for pb in arm.pose.bones:
                pb.rotation_euler = (0, 0, 0)
                pb.location = (0, 0, 0)
            for (bone, axis, amp, freq, offset, kind) in clip["channels"]:
                pb = arm.pose.bones.get(bone)
                if pb is None:
                    continue
                val = amp * math.sin(ph * freq + offset)
                if kind == "rot":
                    e = list(pb.rotation_euler)
                    e["xyz".index(axis)] += val
                    pb.rotation_euler = e
                else:
                    l = list(pb.location)
                    l["xyz".index(axis)] += val
                    pb.location = l
            for pb in arm.pose.bones:
                pb.keyframe_insert("rotation_euler", frame=f)
                if pb.parent is None:
                    pb.keyframe_insert("location", frame=f)
        track = arm.animation_data.nla_tracks.new()
        track.name = clip["name"]
        strip = track.strips.new(clip["name"], 0, act)
        strip.name = clip["name"]
        track.mute = True
        arm.animation_data.action = None
        clips.append({"name": clip["name"], "seconds": clip["seconds"], "loop": clip.get("loop", True)})
    for pb in arm.pose.bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
    log(f"  rig: {len(rig['bones'])} bones, clips {[c['name'] for c in clips]}")
    return arm, clips
