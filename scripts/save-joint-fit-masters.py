"""Create editable, packed Blender counterparts of the exact joint-fit GLBs."""

import argparse
import hashlib
import json
import math
from pathlib import Path

import bpy

LOCAL = Path(__file__).resolve().parents[1] / ".local"


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def check(item):
    scene = bpy.context.scene
    (rig,) = (o for o in scene.objects if o.type == "ARMATURE")
    parts = [o for o in scene.objects if o.type == "MESH" and o.find_armature() == rig]
    assert len(rig.data.bones) == 22 and len(parts) == item["meshes"]
    assert sum(len(o.data.loop_triangles) for o in parts) == item["triangles"]
    assert not bpy.data.libraries and not bpy.data.lights and not bpy.data.cameras
    images = [im for im in bpy.data.images if im.type == "IMAGE"]
    assert images and all(im.packed_file for im in images)
    bindings = sum(len(o.data.shape_keys.key_blocks) - 1 for o in parts if o.data.shape_keys)
    assert bindings == item["bindings"]
    for key, expected in item["fit"]["pivotsMm"].items():
        part, _, side = key.partition(".")
        name = key if key in rig.pose.bones else ("Left" if side == "L" else "Right") + part
        x, y, z = rig.matrix_world @ rig.data.bones[name].head_local
        assert math.dist((x, z, -y), [v / 1000 for v in expected]) < 1e-4, (item["name"], key)
    return {"parts": len(parts), "images": len(images), "bindings": bindings}


def build(folder, output):
    folder = folder.resolve(strict=True)
    output = output.resolve()
    if (
        not bpy.app.module
        or not bpy.app.background
        or bpy.data.filepath
        or output.exists()
        or not folder.is_relative_to(LOCAL.resolve())
        or not output.is_relative_to(LOCAL.resolve())
    ):
        raise ValueError("Use standalone bpy and a new local output directory.")
    sources = json.loads((folder / "authoring.json").read_text(encoding="utf-8"))
    output.mkdir(parents=True)
    results = []
    for item in sources["editions"]:
        name = item["name"]
        if not name.replace("-", "").isalnum():
            raise ValueError("Invalid model name.")
        source = folder / (name + ".glb")
        dest = output / (name + ".blend")
        if sha(source) != item["sha256"] or dest.exists():
            raise ValueError("Unexpected file identity.")
        bpy.ops.wm.read_factory_settings(use_empty=True)
        result = bpy.ops.import_scene.gltf(filepath=str(source), import_pack_images=True)
        if result != {"FINISHED"}:
            raise RuntimeError(f"Cannot import {name}.")
        check(item)
        if bpy.ops.wm.save_as_mainfile(filepath=str(dest), copy=True, relative_remap=False) != {
            "FINISHED"
        }:
            raise RuntimeError(f"Cannot save {name}.")
        bpy.ops.wm.open_mainfile(filepath=str(dest), load_ui=False, use_scripts=False)
        record = {"name": name, "glb": sha(source), "master": sha(dest), **check(item)}
        results.append(record)
        print("Reopened", name, record["master"][:12], flush=True)
        bpy.ops.wm.read_factory_settings(use_empty=True)
    (output / "masters.json").write_text(
        json.dumps({"blender": bpy.app.version_string, "editions": results}, indent=2) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build(args.folder, args.output)
