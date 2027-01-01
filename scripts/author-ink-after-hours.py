"""Cut a layered streetwear outfit on the fitted, black-haired Ink character."""

import argparse
import hashlib
import json
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

from joint_fit.asset import Asset
from joint_fit.body import landmarks, set_weights, smooth, unit

LOCAL = Path(__file__).resolve().parents[1] / ".local"
SOURCE = LOCAL / "zanark-ink-final" / "Zanark-Ink-Final.glb"
EXPECTED = "5b9a1fe5dce77c51f08459a88a8e40ecc9f7aa7076e4e1fe9aea73153208a693"
STEM = "Zanark-Ink-After-Hours"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def paint(asset):
    pixels = np.array(Image.open(BytesIO(asset.image())))
    assert pixels.shape == (2048, 2048, 3)
    # The removed hoodie releases this column. Preserve the face, hair,
    # mitten and headset islands, including the dark hair strip below it.
    panel = pixels[:1024, 1024:1536]
    wax = pixels[:1024, :512, 0].astype(float)
    wax = np.clip((wax - wax.mean()) / wax.std(), -2, 2)
    dark, light = panel[:128], panel[128:256]
    dark[:] = (29 + 12 * wax[:128, :, None])
    light[:] = (107 + 26 * wax[128:256, :, None])
    inner, outer, body = panel[256:384], panel[384:512], panel[512:]
    inner[:] = (246, 245, 249)
    outer[:] = body[:] = (67, 65, 70)

    y, x = np.mgrid[:128, :512]
    grain = wax[256:384]
    for t, bend in [(421, 0.21), (502, -0.14), (565, 0.12), (594, 0)]:
        d = 260 + x * .8 - t - bend * (y - 64)
        taper = 1 if t == 594 else np.maximum(0, 1 - ((y - 66) / 53) ** 2)
        line = np.abs(d) < (4 + 1.6 * grain) * taper
        inner[line] = (175 + 19 * grain[line, None])
    sleeve_hem = np.abs(80 + x * .8 - 396) < 6 + grain * 2
    outer[sleeve_hem] = 105 + 15 * grain[sleeve_hem, None]

    y, x = np.mgrid[:512, :512]
    h = 960 - y * 1.25
    x = (x - 256) * 1.5
    seam = abs(h - 410) < 5 + 2 * wax[512:]
    for x0, y0, dx, dy, bow in [(-315, 439, 194, 63, 9), (318, 497, -186, -8, 21),
                                (-256, 714, 102, -86, 9), (240, 692, -112, -68, -12)]:
        t = np.clip((x - x0) / dx, 0, 1)
        wave = np.sin(np.pi * t)
        seam |= abs(h - y0 - t * dy - wave * bow) < wave * (6 + wax[512:] * 2)
    body[seam] = (103 + 16 * wax[512:][seam, None])
    for x, y, color in [
        (1632, 416, (31, 30, 34)), (1696, 416, (239, 239, 244)),
        (1760, 416, (53, 51, 58)), (1568, 416, (185, 185, 196)),
        (1888, 480, (247, 246, 249)), (1952, 480, (224, 224, 232)),
        (2016, 480, (255, 255, 255)),
    ]:
        pixels[y - 30:y + 30, x - 30:x + 30] = color
    pixels[626:828, 376:648] = 81 + 22 * wax[626:828, :272, None]
    pixels[876:964, 1720:1872] = 112 + 26 * wax[876:964, :152, None]
    stream = BytesIO()
    Image.fromarray(pixels).save(stream, format="PNG")
    return stream.getvalue()


def section(profile, role, width, sides=48, sign=0):
    """Loft a closed cloth cross-section, including the turn inside each opening."""
    rows = len(profile)
    along, radius, depth = np.repeat(np.array(profile, float), sides, axis=0).T
    angle = np.tile(np.arange(sides) * (2 * np.pi / sides), rows)
    s, c = np.sin(angle), np.cos(angle)
    d = along
    if sign:
        long = role in ("inner", "cuff")
        lean = (7 * s + 11 * c) * smooth(504, 628, d) if long else 12 * s - 5 * c
        x = sign * (d + lean)
        y = 790 - d * .04 + radius * s
        z = depth * c - 14 * smooth(110, 365, d) + 6 * smooth(430, 615, d)
        if role == "inner":
            uv = np.column_stack((1024 + (d - 260) / .8, 320 + s * 57))
        elif role == "outer":
            uv = np.column_stack((1024 + (d - 80) / .8, 448 + s * 57))
        else:
            uv = np.tile([1696, 416], (len(d), 1))
    else:
        x = radius * s
        z = depth * c
        y = d - smooth(708, 865, d) * (64 * np.maximum(c, 0) ** 2 + 12 * c)
        if role == "tee":
            y += (1 - smooth(410, 635, d)) * (21 * s + 9 * np.cos(3 * angle) + 5 * np.sin(6 * angle))
            z += 5 * np.sin(angle * 7 + d / 110) * (1 - smooth(417, 705, d))
            uv = np.column_stack((1280 + x / 1.5, 512 + (960 - d) / 1.25))
        else:
            uv = np.tile([1696 if role == "neck" else 1760, 416], (len(d), 1))
    xyz = np.column_stack((x, y, z))
    a = np.arange(len(x))
    b = np.roll(a.reshape(rows, sides), -1, axis=1).ravel()
    e, f = (a + sides) % len(x), (b + sides) % len(x)
    faces = np.vstack((np.column_stack((a, b, e)), np.column_stack((e, b, f))))
    if sign == 1:
        faces = faces[:, ::-1]
    triangles = xyz[faces]
    cross = np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])
    normals = np.zeros_like(xyz)
    for i in range(3):
        np.add.at(normals, faces[:, i], unit(cross))
    normals = unit(normals)
    assert np.allclose(np.linalg.norm(normals, axis=1), 1)
    joints = np.zeros((len(x), 4), dtype=np.uint8)
    weights = np.zeros_like(joints, dtype=float)
    if sign:
        upper = smooth(126, 281, d)
        lower = smooth(336, 480, d)
        influences = [("Shoulder", 1 - upper), ("UpperArm", upper - lower), ("LowerArm", lower)]
    else:
        spine, chest = smooth(520, 592, d), smooth(605, 716, d)
        influences = [("Hips", 1 - spine), ("Spine", spine - chest), ("Chest", chest)]
    set_weights(joints, weights, np.ones(len(x), bool), x, influences)
    stroke = width * (1 + .09 * np.sin(.095 * x + .043 * z) + .083 * np.cos(.092 * y - .085 * x))
    shell = xyz + normals * stroke[:, None]
    line = 192 if role in ("inner", "neck", "cuff") else 64
    ink = np.column_stack((1280 + .27 * (x + z * .56), line + .095 * (y - 665 - z * .52)))
    return {
        "POSITION": np.vstack((xyz, shell)) * .001,
        "NORMAL": np.vstack((normals, -normals)),
        "TEXCOORD_0": np.vstack((uv, ink)) / 2048,
        "JOINTS_0": np.vstack((joints, joints)),
        "WEIGHTS_0": np.vstack((weights, weights)),
        "indices": np.vstack((faces, faces[:, ::-1] + len(xyz))),
    }


def rename(asset, mesh, prim, name):
    asset.doc["materials"][prim["material"]]["name"] = name + " / illustration"
    mesh["name"] = name
    for node in asset.doc["nodes"]:
        if "mesh" in node and asset.doc["meshes"][node["mesh"]] is mesh:
            node["name"] = name


def garment(asset, old, name, profile, role, width, sides, arms=False):
    (part,) = [(m, p) for label, m, p in asset.surface if label.startswith(old + " -")]
    mesh, prim = part
    pieces = [section(profile, role, width, sides, sign) for sign in ((-1, 1) if arms else (0,))]
    if arms:
        pieces[1]["indices"] += len(pieces[0]["POSITION"])
    # These six surfaces have dedicated, tightly packed buffers. Shorten each
    # view to the new cut; Asset.save repacks it without the old hoodie bytes.
    for key, index in {**prim["attributes"], "indices": prim["indices"]}.items():
        field = asset.attribute(index)
        values = np.vstack([piece[key] for piece in pieces]).reshape(-1, field.shape[1])
        assert len(values) <= len(field) and np.isfinite(values).all(), (name, key, len(values))
        if key == "indices":
            assert values.max() < sum(len(piece["POSITION"]) for piece in pieces) < 65536
        if key == "WEIGHTS_0":
            assert np.allclose(values.sum(axis=1), 1)
        if key == "TEXCOORD_0":
            assert np.all((values > 0) & (values < 1))
        field[:len(values)] = values
        acc = asset.doc["accessors"][index]
        acc["count"] = len(values)
        asset.doc["bufferViews"][acc["bufferView"]]["byteLength"] = field[:len(values)].nbytes
        if key == "POSITION":
            asset.bounds(index, field[:len(values)])
    rename(asset, mesh, prim, name)


def trousers(asset):
    (part,) = [(m, p) for label, m, p in asset.surface if label.startswith("Cargos")]
    mesh, prim = part
    a = prim["attributes"]
    points = asset.attribute(a["POSITION"])
    normals = asset.attribute(a["NORMAL"])
    # Flare only the cinched ankle back out over the low-tops. Keep the
    # weighted knee, cargo pockets and the fitted hip sockets where they are.
    hem = points[:, 1] < .19
    x, y, z = points[hem].astype(float).T * 1000
    t = np.clip((y - 118) / 72, 0, 1)
    ease = 1 - t * t * (3 - 2 * t)
    slope = -6 * t * (1 - t) / 72
    dx, dz = (x - np.sign(x) * 155) * .47, (z + 19) * .46
    points[hem] += np.column_stack((dx * ease, -14 * ease, dz * ease)) * .001
    nx, ny, nz = normals[hem].astype(float).T
    nx /= 1 + .47 * ease
    nz /= 1 + .46 * ease
    ny = (ny - slope * (dx * nx + dz * nz)) / (1 - 14 * slope)
    normals[hem] = unit(np.column_stack((nx, ny, nz)))
    asset.bounds(a["POSITION"], points)
    rename(asset, mesh, prim, "Cargos - washed black wide leg")
    colors = ("padded dove collar", "white laces", "white leather", "chalk rubber sole")
    shoes = [(m, p) for label, m, p in asset.surface if label.startswith("Sneakers -")]
    for (m, p), color in zip(shoes, colors, strict=True):
        rename(asset, m, p, "Sneakers - " + color)


def outfit(asset):
    # Profiles in mm: station, transverse radius, front radius. Each returns
    # inside the garment so neither short sleeve nor wrist has a solid end cap.
    garment(asset, "Hoodie", "Tee - oversized charcoal", [
        (380, 310, 197), (384, 320, 202), (410, 317, 204), (478, 304, 204),
        (540, 288, 199), (580, 279, 197), (622, 270, 195), (674, 262, 189),
        (722, 252, 184), (772, 248, 179), (812, 232, 170), (845, 197, 153),
        (855, 164, 130), (848, 152, 116), (810, 202, 147), (724, 225, 158),
        (620, 245, 167), (524, 263, 172), (406, 289, 179), (383, 293, 181),
    ], "tee", 15, 72)
    garment(asset, "Hood", "Tee sleeves - dropped shoulder", [
        (106, 56, 60), (158, 95, 103), (205, 117, 120), (254, 131, 129),
        (290, 137, 133), (330, 143, 136), (365, 146, 140), (389, 151, 144),
        (412, 153, 146), (418, 147, 141), (417, 134, 128), (405, 128, 122),
        (365, 120, 116), (325, 113, 110), (250, 98, 92), (110, 25, 28),
    ], "outer", 14, 52, True)
    garment(asset, "Ink", "Crew neck - charcoal binding", [
        (826, 201, 170), (829, 211, 177), (841, 208, 177), (855, 198, 169),
        (865, 181, 156), (860, 169, 138), (839, 177, 143), (828, 192, 156),
    ], "binding", 7, 64)
    garment(asset, "Hoodie cords", "Crew neck - white underlayer", [
        (850, 180, 159), (857, 187, 165), (879, 174, 155), (899, 147, 135),
        (904, 127, 111), (899, 112, 91), (874, 129, 113), (854, 160, 143),
    ], "neck", 6, 64)
    garment(asset, "Sleeves", "Long sleeves - soft white jersey", [
        (300, 59, 56), (342, 85, 80), (386, 98, 92), (420, 102, 94),
        (444, 109, 100), (457, 102, 93), (483, 108, 99), (506, 101, 94),
        (534, 110, 98), (554, 105, 98), (568, 110, 101), (586, 106, 99),
        (600, 98, 90), (600, 82, 75), (543, 77, 70), (480, 75, 68),
        (392, 66, 62), (310, 27, 25),
    ], "inner", 10, 46, True)
    garment(asset, "Cuffs", "Cuffs - open white rib", [
        (581, 96, 90), (590, 100, 96), (628, 94, 88), (636, 92, 86),
        (636, 84, 78), (627, 81, 76), (585, 82, 78), (578, 89, 83),
    ], "cuff", 7, 42, True)
    trousers(asset)


def build(folder):
    folder = folder.resolve()
    if folder.exists() or not folder.is_relative_to(LOCAL.resolve()) or digest(SOURCE) != EXPECTED:
        raise ValueError("Use the exact Ink Final GLB and a new output directory under .local.")
    asset = Asset(SOURCE)
    image = paint(asset)
    outfit(asset)
    owner = next(n for n in asset.doc["nodes"] if asset.ids[0] in n.get("children", []))
    owner["name"] = STEM + " - humanoid"
    owner["extras"].update(edition=STEM, source=SOURCE.stem, wardrobe="After Hours")
    folder.mkdir(parents=True)
    model = folder / (STEM + ".glb")
    asset.save(model, image)
    check = Asset(model)
    shapes = [k for m in check.doc["meshes"] for k in m.get("extras", {}).get("targetNames", [])]
    assert len(shapes) == 18 and len(set(shapes)) == 12 and digest(SOURCE) == EXPECTED
    edition = {
        "name": STEM, "input": EXPECTED, "sha256": digest(model), "bytes": model.stat().st_size,
        "meshes": len(check.surface), "fit": {"pivotsMm": landmarks("chibi")},
        "triangles": sum(len(check.attribute(p["indices"])) // 3 for _, _, p in check.surface),
        "bindings": len(shapes), "controls": len(set(shapes)),
    }
    report = {"source": SOURCE.name, "script": digest(Path(__file__)), "editions": [edition]}
    (folder / "authoring.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(STEM, edition["triangles"], edition["sha256"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    build(parser.parse_args().output)
