"""Open the folded sleeves on a new copy of the installed Zanark / Ink master."""

import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

import bpy
from chibi_ink import fill, line_uv, stroke_width

LOCAL = Path(__file__).resolve().parents[1] / ".local"
REVIEW = LOCAL / "ink-cuff-review"
INK = "TrickRoomModelZanark-Chibi-Ink"
SOURCE = LOCAL / "trickroom-zanark-chibi-ink" / (INK + ".blend")
MASTER = "df3f2a4d0ed55d1c65fd8396752c49638eccdc990d234517ee73fda0018ba6f5"
GLB = "cb5ed4f126c2bd632f842f8fbbdc12366f434447181ff2c5d9115ca72eb0e0b9"
STEM = "Zanark-Ink-Cuffs"
SLEEVES = "Sleeves - balloon cut"
CUFFS = "Cuffs - folded knit"
SIDES = 36

# Reuse the original rings and weights. Millimetres along the arm, height,
# vertical and front radii. The sleeve turns inward behind the rolled knit.
LINING = (
    (571, 742, 162, 153),
    (579, 744, 157, 149),
    (582, 747, 151, 145),
    (580, 750, 145, 142),
    (570, 753, 141, 140),
    (551, 757, 137, 136),
    (527, 762, 132, 131),
    (507, 766, 110, 109),
    (493, 768, 69, 68),
    (480, 769, 4, 4),
)
FOLD = (
    (565, 749, 151, 148),
    (571, 750, 159, 155),
    (579, 751, 164, 160),
    (591, 753, 166, 162),
    (614, 755, 165, 161),
    (629, 758, 161, 157),
    (636, 760, 156, 153),
    (636, 760, 149, 147),
    (629, 758, 146, 145),
    (575, 750, 146, 145),
)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def bridge(bm, start, end, reverse=False):
    for j in range(SIDES):
        k = (j + 1) % SIDES
        corners = [bm.verts[i] for i in (start + j, start + k, end + k, end + j)]
        face = bm.faces.new(corners[::-1] if reverse else corners)
        face.smooth = True


def fit(obj, profile):
    import bmesh  # Registered by the standalone bpy module at import time.

    mesh = obj.data
    cuff = obj.name == CUFFS
    span = (10 if cuff else 29) * SIDES
    shell = 2 * span
    assert len(mesh.vertices) == 2 * shell and not mesh.shape_keys
    weights = [[(g.group, g.weight) for g in v.groups] for v in mesh.vertices]
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    uv = bm.loops.layers.uv.active
    caps = [
        f
        for f in bm.faces
        if len(f.verts) == SIDES and (cuff or abs(f.calc_center_median().x) > 0.5)
    ]
    removed = [f.index for f in caps]
    assert len(removed) == (8 if cuff else 4)
    bmesh.ops.delete(bm, geom=caps, context="FACES_ONLY")

    for start, sign, side in [(0, -1, ".R"), (span, 1, ".L")]:
        last = start + span - SIDES
        first = start + span - len(profile) * SIDES
        forearm = obj.vertex_groups["LowerArm" + side].index
        for row, (x, h, ry, rz) in enumerate(profile):
            for j in range(SIDES):
                i = first + row * SIDES + j
                assert weights[i] == weights[i + shell] == [(forearm, 1.0)]
                a = math.tau * j / SIDES
                u, v = -sign * math.sin(a), math.cos(a)
                # Ease the back and underside of the opening towards the elbow.
                lean = (13 * u + 29 * v) * (x - 565) / 71 if cuff else 0
                bm.verts[i].co = (
                    sign * (x + lean) / 1000,
                    (9 - rz * v) / 1000,
                    (h + ry * u) / 1000,
                )
        if cuff:
            bridge(bm, last, start)
            bridge(bm, last + shell, start + shell, True)
        bm.normal_update()
        # A full-width stroke inside the fold catches the mitten's own outline
        # in a strongly flexed wrist. Thin it inside, not on the silhouette.
        for i in range(first, start + span):
            p = bm.verts[i]
            row = (i - first) // SIDES
            if cuff:
                width = 6 if row >= 7 else 12
            else:
                width = 2 if row == 9 else 16
            thickness = 0.001 * width * stroke_width(p.co)
            bm.verts[i + shell].co = p.co + p.normal * thickness
        if not cuff:
            bridge(bm, last, last + shell)

    # Keep graphite on the inverted hull and one narrow band only.
    # No UV interpolation across the mouth or between unrelated atlas tiles.
    for face in bm.faces:
        rows = {v.index % span // SIDES for v in face.verts}
        if not cuff and max(rows) < span // SIDES - len(profile):
            continue
        graphite = all(v.index >= shell for v in face.verts) or (
            cuff and rows == {2, 3}
        )
        for loop in face.loops:
            x, z, y = loop.vert.co
            loop[uv].uv = line_uv(x, y, -z, "grey") if graphite else fill("black")
    assert all(edge.is_contiguous for edge in bm.edges)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    assert not mesh.validate() and all(f.area > 0 for f in mesh.polygons)
    assert weights == [[(g.group, g.weight) for g in v.groups] for v in mesh.vertices]
    return {
        "removedCaps": removed,
        "bridgeQuads": (4 if cuff else 2) * SIDES,
        "refitVertices": 4 * SIDES * len(profile),
        "weightsChanged": 0,
    }


def read_glb(path):
    data = path.read_bytes()
    end = 20 + struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:end]), memoryview(data)[end:]


def verify_copy(model):
    """Check skin, atlas and every payload outside cuffs/sleeves against Ink."""
    before, old = read_glb(SOURCE.with_suffix(".glb"))
    doc, binary = read_glb(model)
    for key in ("meshes", "materials", "images", "textures", "samplers"):
        assert doc[key] == before[key], key
    (skin,) = doc["skins"]
    joints = skin["joints"]
    assert joints == before["skins"][0]["joints"] and len(joints) == 22
    assert all(doc["nodes"][i] == before["nodes"][i] for i in joints)
    edited = {
        i
        for mesh in doc["meshes"]
        if mesh["name"] in (SLEEVES, CUFFS)
        for p in mesh["primitives"]
        for i in (p["indices"], *p["attributes"].values())
    }
    for i, a in enumerate(doc["accessors"]):
        if i not in edited:
            assert a == before["accessors"][i], i
    changed = {doc["accessors"][i]["bufferView"] for i in edited}

    def payload(data, view):
        start = 8 + view["byteOffset"]  # Skip the BIN chunk header.
        return data[start : start + view["byteLength"]]

    for i, (a, b) in enumerate(
        zip(before["bufferViews"], doc["bufferViews"], strict=True)
    ):
        if i not in changed:
            assert payload(old, a) == payload(binary, b), i
    return doc


def export(path):
    if path.exists():
        raise ValueError("Never replace a GLB.")
    result = bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_animations=False,
        export_yup=True,
        export_lights=False,
        export_cameras=False,
        export_all_influences=False,
        export_influence_nb=4,
        export_morph=True,
        export_morph_normal=True,
        export_extras=True,
        export_attributes=False,
    )
    if result != {"FINISHED"}:
        raise RuntimeError("Blender did not finish the GLB.")
    doc, binary = read_glb(path)
    assert len(doc["images"]) == 1 and "bufferView" in doc["images"][0]
    assert all(t == doc["textures"][0] for t in doc["textures"])
    doc["textures"] = doc["textures"][:1]
    for mat in doc["materials"]:
        if "emissiveTexture" in mat:
            assert not mat.get("doubleSided")
            mat["emissiveTexture"]["index"] = 0
        else:
            assert mat["name"].startswith("Eyes")
    encoded = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
    encoded += b" " * (-len(encoded) % 4)
    size = 20 + len(encoded) + len(binary)
    assert not doc.get("extensionsUsed") and size <= 64 * 1024**2
    header = struct.pack("<4sIIII", b"glTF", 2, size, len(encoded), 0x4E4F534A)
    path.write_bytes(header + encoded + binary)
    return doc


def build(folder):
    folder = folder.resolve()
    if folder.exists() or not folder.is_relative_to(REVIEW.resolve()):
        raise ValueError("Choose a fresh directory under .local\\ink-cuff-review.")
    if digest(SOURCE) != MASTER or digest(SOURCE.with_suffix(".glb")) != GLB:
        raise ValueError("Use the unedited installed Ink edition.")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE), load_ui=False, use_scripts=False)
    (rig,) = (o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    assert len(rig.data.bones) == 22 and not bpy.data.libraries
    (image,) = bpy.data.images
    assert image.packed_file
    rig.name = rig.data.name = STEM + " - humanoid"
    rig["edition"] = STEM
    rig["source"] = INK
    changes = {
        SLEEVES: fit(bpy.data.objects[SLEEVES], LINING),
        CUFFS: fit(bpy.data.objects[CUFFS], FOLD),
    }
    bpy.context.view_layer.update()
    folder.mkdir(parents=True)
    master = folder / (STEM + ".blend")
    model = master.with_suffix(".glb")
    result = bpy.ops.wm.save_as_mainfile(
        filepath=str(master), copy=True, relative_remap=False
    )
    if result != {"FINISHED"}:
        raise RuntimeError("Blender did not save the new master.")
    export(model)
    doc = verify_copy(model)
    targets = [
        n for m in doc["meshes"] for n in m.get("extras", {}).get("targetNames", [])
    ]
    elements = sum(a["count"] for a in doc["accessors"])
    assert len(set(targets)) == 12 and len(targets) == 18
    assert len(doc["meshes"]) == 19 and elements <= 6_000_000
    assert digest(SOURCE) == MASTER and digest(SOURCE.with_suffix(".glb")) == GLB
    receipt = {
        "blender": bpy.app.version_string,
        "source": MASTER,
        "originalGLB": GLB,
        "sourceEdition": INK,
        "scriptSHA256": digest(Path(__file__)),
        "changes": changes,
        "editions": [
            {
                "name": STEM,
                "master": digest(master),
                "sha256": digest(model),
                "bytes": model.stat().st_size,
                "accessorElements": elements,
                "meshes": len(doc["meshes"]),
                "bindings": len(targets),
                "triangles": sum(
                    doc["accessors"][p["indices"]]["count"] // 3
                    for m in doc["meshes"]
                    for p in m["primitives"]
                ),
            }
        ],
    }
    (folder / "authoring.json").write_text(
        json.dumps(receipt, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(receipt))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    build(parser.parse_args().output)
