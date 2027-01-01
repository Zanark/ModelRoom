"""Construct Zanark Signature in an empty Blender process. No asset files are read."""

import argparse
import hashlib
import json
import math
import struct
from collections import Counter
from pathlib import Path

import bpy
from mathutils.bvhtree import BVHTree
from signature.footwear import shoes
from signature.palette import Atlas
from signature.portrait import features, haircut, headset
from signature.surface import SIDES, world
from signature.wardrobe import arms, cargos, pullover

STEM = "Zanark-Signature"
SCRIPTS = Path(__file__).resolve().parent
LOCAL = SCRIPTS.parent / ".local"


def fingerprint(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def skeleton():
    data = bpy.data.armatures.new("Signature - performance rig")
    rig = bpy.data.objects.new(data.name, data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")

    def bone(name, head, tail, parent=None):
        joint = data.edit_bones.new(name)
        joint.head, joint.tail = world(head), world(tail)
        joint.roll = 0
        if parent:
            joint.parent = data.edit_bones[parent]
        else:
            joint.use_deform = False

    bone("Root", (0, 0, 0), (0, 100, 0))
    spine = ("Root", "Hips", "Spine", "Chest", "Neck", "Head")
    heights = (830, 962, 1127, 1345, 1446, 1730)
    for i, name in enumerate(spine[1:]):
        bone(name, (0, heights[i], 0), (0, heights[i + 1], 0), spine[i])
    # Anatomical left is +X. Give each two-link limb a signed rest plane.
    for s, side in SIDES:
        for chain, parent, points in [
            (
                ("Shoulder", "UpperArm", "LowerArm", "Hand"),
                "Chest",
                [(72, 1311, 0), (188, 1296, 0), (413, 1263, -20), (607, 1233, -2), (740, 1216, 7)],
            ),
            (
                ("UpperLeg", "LowerLeg", "Foot", "Toes"),
                "Hips",
                [(121, 830, 0), (169, 481, 20), (215, 138, -44), (268, 62, 128), (291, 52, 205)],
            ),
        ]:
            for i, name in enumerate(chain):
                start, end = [(s * x, y, z) for x, y, z in points[i : i + 2]]
                bone(name + side, start, end, parent)
                parent = name + side
    bpy.ops.object.mode_set(mode="OBJECT")
    assert len(data.bones) == 22
    assert all(abs(v - 1) < 1e-5 for b in data.bones for v in b.matrix_local.to_scale())
    rig["edition"] = STEM
    rig["contract"] = "Metric, facing +Z; anatomical left +X. 22 joints; 12 expression channels."
    return rig


def check_headset(meshes):
    """Test the soft seat and the rigid hardware separately in the neutral pose."""

    def tree(parts):
        vertices, triangles = [], []
        for mesh in parts:
            base = len(vertices)
            vertices.extend(v.co[:] for v in mesh.vertices)
            triangles.extend(tuple(base + i for i in t.vertices) for t in mesh.loop_triangles)
        return BVHTree.FromPolygons(vertices, triangles, all_triangles=True)

    hair = tree(m for m in meshes if m.name.startswith("Hair -"))
    face = tree(m for m in meshes if m.name.startswith("Face -"))
    (lining,) = (m for m in meshes if m.name == "Headphones - cushioned lining")
    pads = tree([lining])
    hard = tree(m for m in meshes if m.name.startswith("Headphones -") and m != lining)
    if hard.overlap(hair) or hard.overlap(face):
        raise ValueError("Head penetrates a rigid headphone surface.")
    contacts = [lining.loop_triangles[i].center for i, _ in pads.overlap(face)]
    for sign, side in SIDES:
        if not any(sign * p.x > 0.13 and 1.45 < p.z < 1.65 for p in contacts):
            raise ValueError(f"Unseated ear cushion {side}")
    if not any(lining.loop_triangles[i].center.z > 1.79 for i, _ in pads.overlap(hair)):
        raise ValueError("Unseated headband.")


def export(rig, folder):
    master = folder / (STEM + ".blend")
    model = master.with_suffix(".glb")
    result = bpy.ops.wm.save_as_mainfile(filepath=str(master), copy=True, relative_remap=False)
    if result != {"FINISHED"}:
        raise RuntimeError("Blender did not save a master.")
    result = bpy.ops.export_scene.gltf(
        filepath=str(model),
        export_format="GLB",
        export_yup=True,
        export_skins=True,
        export_morph=True,
        export_morph_normal=True,
        export_animations=False,
        export_all_influences=False,
        export_influence_nb=4,
        export_def_bones=False,
        export_leaf_bone=False,
        export_cameras=False,
        export_lights=False,
        export_extras=True,
    )
    if result != {"FINISHED"}:
        raise RuntimeError("Blender did not finish the GLB.")
    data = model.read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20 : 20 + length])
    assert not doc.get("extensionsUsed") and not doc.get("cameras") and not doc.get("animations")
    assert len(doc["buffers"]) == 1 and "uri" not in doc["buffers"][0]
    assert len(doc["images"]) == 1 and "bufferView" in doc["images"][0]
    # The Blender exporter can emit a redundant texture for each material.
    # Merge only identical references to the one packed image and sampler.
    texture = doc["textures"][0]
    assert all(t == texture for t in doc["textures"])
    doc["textures"] = [texture]
    for mat in doc["materials"]:
        mat["pbrMetallicRoughness"]["baseColorTexture"]["index"] = 0
    encoded = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
    encoded += b" " * (-len(encoded) % 4)
    binary = data[20 + length :]
    data = (
        struct.pack("<4sIIII", b"glTF", 2, 20 + len(encoded) + len(binary), len(encoded), 0x4E4F534A)
        + encoded
        + binary
    )
    (skin,) = doc["skins"]
    names = {i: doc["nodes"][i]["name"] for i in skin["joints"]}
    parents = {c: i for i, n in enumerate(doc["nodes"]) for c in n.get("children", [])}
    assert {name: names.get(parents.get(i)) for i, name in names.items()} == {
        b.name: b.parent.name if b.parent else None for b in rig.data.bones
    }
    surfaces = [p for m in doc["meshes"] for p in m["primitives"]]
    shapes = Counter(s for m in doc["meshes"] for s in m.get("extras", {}).get("targetNames", []))
    expected = {"TR_Smile": 1, "TR_Jaw_Open": 1}
    for suffix in ("L", "R"):
        expected[f"TR_Blink_{suffix}"] = 2
        expected[f"TR_Brow_Up_{suffix}"] = 1
        expected[f"TR_Brow_Down_{suffix}"] = 1
    expected.update({f"TR_Look_{direction}": 2 for direction in ("Up", "Down", "Left", "Right")})
    assert shapes == expected
    assert len(surfaces) <= 64 and all(
        {"JOINTS_0", "WEIGHTS_0"} <= p["attributes"].keys() for p in surfaces
    )
    elements = sum(a["count"] for a in doc["accessors"])
    assert elements <= 6_000_000 and len(data) <= 64 * 1024**2
    model.write_bytes(data)
    return {
        "name": STEM,
        "master": fingerprint(master),
        "sha256": hashlib.sha256(data).hexdigest(),
        "bytes": len(data),
        "accessorElements": elements,
        "meshes": len(doc["meshes"]),
        "bindings": shapes.total(),
        "joints": len(names),
        "controls": dict(shapes),
        "triangles": sum(doc["accessors"][p["indices"]]["count"] // 3 for p in surfaces),
    }


def build(output):
    output = output.resolve()
    if output.exists() or not output.is_relative_to(LOCAL.resolve()):
        raise ValueError("Use a fresh directory inside .local. Do not overwrite an edition.")
    # The standalone bpy wheel reports its unsaved factory cube as dirty.
    if not bpy.app.module or not bpy.app.background or bpy.data.filepath:
        raise RuntimeError("Use a fresh background bpy process, never an open Blender project.")
    if {obj.name for obj in bpy.data.objects} - {"Camera", "Cube", "Light"}:
        raise RuntimeError("Unexpected objects in the startup scene.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert not bpy.data.objects and not bpy.data.meshes and not bpy.data.armatures
    rig = skeleton()
    atlas = Atlas()
    panels = [*features(), *haircut(), *headset(), *pullover(), *arms(), *cargos(), *shoes()]
    assert len({p.name for p in panels}) == len(panels)
    meshes = []
    for panel in panels:
        assert all(math.isfinite(v) for p in panel.points for v in p)
        meshes.append(panel.build(rig, atlas).data)
    bpy.context.view_layer.update()
    assert len(bpy.data.images) == 1 and atlas.image.packed_file and not bpy.data.libraries
    assert len(bpy.context.scene.objects) == 1 + len(panels)
    check_headset(meshes)
    sources = [Path(__file__).resolve(), *sorted((SCRIPTS / "signature").glob("*.py"))]
    limits = [(min(axis), max(axis)) for axis in zip(*(p for panel in panels for p in panel.points))]
    assert abs(limits[1][0]) < 0.01
    output.mkdir(parents=True)
    receipt = {
        "blender": bpy.app.version_string,
        "source": "empty scene",
        "scripts": {str(p.relative_to(SCRIPTS)): fingerprint(p) for p in sources},
        "boundsMm": limits,
        "editions": [export(rig, output)],
    }
    (output / "authoring.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(receipt))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    build(parser.parse_args().output)
