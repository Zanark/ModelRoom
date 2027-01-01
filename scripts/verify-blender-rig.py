"""Opt-in native Blender qualification; writes only to the supplied evidence folder."""
import json
import sys
import argparse
from pathlib import Path

import bpy

args = sys.argv[sys.argv.index("--") + 1:]
parser = argparse.ArgumentParser()
parser.add_argument("source")
parser.add_argument("output")
parser.add_argument("--bones", type=int, default=22)
parser.add_argument("--name", default="ari")
options = parser.parse_args(args)
if options.bones < 1 or not options.name or any(char not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_" for char in options.name):
    raise RuntimeError("Use a positive bone count and a plain output name.")
source = Path(options.source).resolve()
output = Path(options.output).resolve()
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
armatures = [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]
meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
assert len(armatures) == 1, f"Expected one armature, found {len(armatures)}"
armature = armatures[0]
helpers = {bone.custom_shape for bone in armature.pose.bones if bone.custom_shape is not None}
meshes = [obj for obj in meshes if obj not in helpers]
assert len(armature.data.bones) == options.bones
print("IMPORTED_OBJECTS " + json.dumps([
    {"name": obj.name, "type": obj.type, "modifiers": [
        {"name": mod.name, "type": mod.type, "armature": getattr(getattr(mod, "object", None), "name", None)}
        for mod in obj.modifiers
    ]} for obj in bpy.context.scene.objects
]))
assert meshes and all(any(mod.type == "ARMATURE" and mod.object == armature for mod in obj.modifiers) for obj in meshes)
assert all(len(obj.vertex_groups) >= 20 for obj in meshes)
actions = list(bpy.data.actions)
walk = next((action for action in actions if "Walk" in action.name), None)
assert walk is not None, "Walking action did not survive import"
assert len(actions) >= 6
animation = armature.animation_data
assert animation is not None
for track in animation.nla_tracks:
    track.mute = True
animation.action = walk
if walk.slots:
    animation.action_slot = walk.slots[0]


def sample(frame):
    bpy.context.scene.frame_set(int(frame), subframe=frame - int(frame))
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    points = []
    for obj in meshes:
        evaluated = obj.evaluated_get(graph)
        geometry = evaluated.to_mesh()
        try:
            for index in range(0, len(geometry.vertices), 17):
                points.extend(evaluated.matrix_world @ geometry.vertices[index].co)
        finally:
            evaluated.to_mesh_clear()
    return points


start, end = walk.frame_range
a = sample(start)
b = sample(start + (end - start) * 0.25)
deformation = max(abs(x - y) for x, y in zip(a, b))
assert deformation > 0.01, f"No meaningful evaluated skin deformation: {deformation}"
animation.action = None
for track in animation.nla_tracks:
    track.mute = False
bpy.context.scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(output / f"{options.name}-qualified.blend"))
destination = output / f"{options.name}-blender-roundtrip.glb"
bpy.ops.object.select_all(action="DESELECT")
for obj in bpy.context.scene.objects:
    if obj not in helpers:
        obj.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(destination),
    export_format="GLB",
    export_animations=True,
    export_animation_mode="NLA_TRACKS",
    export_force_sampling=True,
    export_skins=True,
    use_selection=True,
)
assert destination.is_file() and destination.stat().st_size > 1000
report = {
    "blender": bpy.app.version_string,
    "source": str(source),
    "armatures": len(armatures),
    "bones": len(armature.data.bones),
    "meshes": len(meshes),
    "vertex_groups": [len(obj.vertex_groups) for obj in meshes],
    "materials": [material.name for material in bpy.data.materials],
    "actions": [action.name for action in actions],
    "evaluated_max_vertex_change_m": deformation,
    "roundtrip": str(destination),
}
(output / "blender-qualification.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
print("MODEL_ROOM_BLENDER_QUALIFICATION " + json.dumps(report))
