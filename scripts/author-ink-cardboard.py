"""Fit Chibi Ink headphones over either the pixel or hand-drawn carton on Ink Drape."""

import argparse
import hashlib
import json
from io import BytesIO
from math import cos, radians, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from joint_fit.asset import Asset, SLOTS
from joint_fit.body import landmarks


ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / ".local"
STEM = "Zanark-Ink-Cardboard"
DONOR = Path("ink-studies/zanark-ink-drape/Zanark-Ink-Drape.glb")
SOURCE_SHA = "77e940f124853b027a76c70cadadd0e18c5ca7298bafb3b73fc1f123e981e30a"
INK = ROOT / "models" / "trickroom-zanark-chibi-ink" / "TrickRoomModelZanark-Chibi-Ink.glb"
INK_SHA = "cb5ed4f126c2bd632f842f8fbbdc12366f434447181ff2c5d9115ca72eb0e0b9"
REPLACE = {"Brows - chestnut", "Eyes - black dots", "Face - Zanark", "Hair - ink black facets"}
WALL, EDGE = .432, .015
BOTTOM, WALL_TOP, LID = 1.101, 1.776, 1.810
BACK, FRONT = -.301, .418
TILE = 64
ROLL = radians(5.5)
TILT = np.array([[cos(ROLL), -sin(ROLL), 0], [sin(ROLL), cos(ROLL), 0], [0, 0, 1]])
PIVOT = np.array([0, 1.245, 0])


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def keep(table, indices):
    ordered = sorted(indices)
    return [table[i] for i in ordered], {i: j for j, i in enumerate(ordered)}


def remove_portrait(asset, stem):
    doc = asset.doc
    meshes, materials, nodes = (doc[k] for k in ("meshes", "materials", "nodes"))
    selected = [node for node in nodes if node.get("name") in REPLACE]
    assert {node["name"] for node in selected} == REPLACE
    removed = {node["mesh"] for node in selected}
    doc["meshes"], mesh_map = keep(meshes, set(range(len(meshes))) - removed)
    doc["nodes"], node_map = keep(nodes, [i for i, n in enumerate(nodes) if n.get("mesh") not in removed])
    for node in doc["nodes"]:
        if "mesh" in node:
            node["mesh"] = mesh_map[node["mesh"]]
        if "children" in node:
            node["children"] = [node_map[i] for i in node["children"] if i in node_map]
    (scene,) = doc["scenes"]
    scene["nodes"] = [node_map[i] for i in scene["nodes"]]
    (skin,) = doc["skins"]
    asset.ids = skin["joints"] = [node_map[i] for i in skin["joints"]]
    if "skeleton" in skin:
        skin["skeleton"] = node_map[skin["skeleton"]]

    (image,) = doc["images"]
    parts = [p for mesh in doc["meshes"] for p in mesh["primitives"]]
    assert all(not p.get("targets") for p in parts)
    doc["materials"], mat_map = keep(materials, {p["material"] for p in parts})
    retained = {i for p in parts for i in [p["indices"], *p["attributes"].values()]}
    retained.add(skin["inverseBindMatrices"])
    doc["accessors"], acc_map = keep(doc["accessors"], retained)
    skin["inverseBindMatrices"] = acc_map[skin["inverseBindMatrices"]]
    for p in parts:
        p.update(material=mat_map[p["material"]], indices=acc_map[p["indices"]],
                 attributes={k: acc_map[v] for k, v in p["attributes"].items()})
    assert all("sparse" not in a for a in doc["accessors"])
    retained = {item["bufferView"] for item in [image, *doc["accessors"]]}
    doc["bufferViews"], view_map = keep(doc["bufferViews"], retained)
    data = bytearray()
    for view in doc["bufferViews"]:
        old = view.get("byteOffset", 0)
        data.extend(b"\0" * (-len(data) % 4))
        view["byteOffset"] = len(data)
        data.extend(asset.binary[old:old + view["byteLength"]])
    for item in [image, *doc["accessors"]]:
        item["bufferView"] = view_map[item["bufferView"]]
    asset.binary = data
    doc["buffers"][0]["byteLength"] = len(data)
    owner = doc["nodes"][scene["nodes"][0]]
    owner["name"] = stem + " - humanoid"
    owner["extras"].update(edition=stem, source=DONOR.stem)


def paper_atlas():
    # The paper grain is a 32-cell field. Use the finer grid only for the
    # printing, torn tape, contact shadows and the cut ends of the flutes.
    rng = np.random.default_rng(287)
    swatches = [
        (180, 109, 44), (140, 81, 32), (159, 94, 36), (199, 134, 64),
        (148, 86, 35), (108, 63, 28), (192, 118, 46), (25, 19, 15),
        (64, 36, 17), (205, 141, 65), (112, 61, 23), (209, 144, 68),
        (129, 71, 23), (151, 86, 30), (131, 71, 26), (73, 40, 16),
    ]
    atlas = Image.new("RGB", (4 * TILE, 4 * TILE))
    y, x = np.mgrid[:TILE, :TILE]
    for i, tone in enumerate(swatches):
        flap = i in (6, 12, 13, 14)
        height = 8 if flap else 2
        blocks = rng.integers(-1, 2, (TILE//height, 32)).repeat(height, 0).repeat(2, 1)
        levels = blocks + ((x//2 + y//height) % 2) - y//24
        if i in (1, 2):
            # The two sides have opposite UV directions under the same pads.
            dx = x - (39 if i == 1 else 24)
            levels -= np.clip(5 - (dx**2 + (y-41)**2)//165, 0, 5)
            levels -= ((abs(dx) < 10) & (y < 29)) * 2
        if i == 3:
            levels -= np.clip(4 - abs(y-25)//3, 0, 4)
        if i == 5:
            levels += np.where(x % 4 < 2, -5, 5)
        if i in (7, 8):
            levels //= 3
        pixels = np.clip(tone + levels[..., None] * np.array([7, 5, 3]), 0, 255).astype(np.uint8)
        patch = Image.fromarray(pixels)
        draw = ImageDraw.Draw(patch)
        if i in (0, 1, 2, 4):
            draw.line([(0, 0), (0, 63)], fill=tuple(c+12 for c in tone))
            draw.line([(63, 0), (63, 63), (0, 63)], fill=tuple(c-19 for c in tone))
        if i == 0:
            ink = (41, 27, 16)
            draw.rectangle([2, 2, 16, 15], outline=ink)
            for center in (6, 12):
                draw.line([(center, 6), (center, 12)], fill=ink)
                draw.polygon([(center-2, 8), (center, 5), (center+2, 8)], fill=ink)
            draw.polygon([(28, 0), (36, 0), (36, 12), (34, 12), (34, 10),
                          (31, 10), (31, 13), (28, 13)], fill=(96, 82, 65))
            draw.rectangle([28, 0, 29, 11], fill=(113, 97, 74))
            draw.line([(32, 0), (32, 8)], fill=(84, 71, 58))
        elif i in (3, 11):
            draw.rectangle([28, 0, 36, 63], fill=(120, 107, 84))
            draw.rectangle([28, 0, 29, 63], fill=(135, 122, 97))
            draw.line([(32, 0), (32, 63)], fill=(91, 79, 61))
        elif i == 4:
            draw.line([(31, 0), (31, 63)], fill=(105, 62, 30))
            draw.rectangle([27, 0, 35, 8], fill=(93, 78, 60))
            for xx in (44, 46, 47, 49, 52, 54, 55, 58):
                draw.line([(xx, 49), (xx, 55)], fill=(76, 44, 22))
        elif flap:
            draw.rectangle([0, 0, 63, 3], fill=(112, 59, 22))
            draw.rectangle([0, 4, 63, 7], fill=tuple(c+15 for c in tone))
            draw.rectangle([0, 60, 63, 63], fill=tuple(c-21 for c in tone))
        atlas.paste(patch, ((i % 4) * TILE, (i // 4) * TILE))
    return atlas


def uv(tile, u, v):
    return (((tile % 4) * TILE + .5 + u * (TILE - 1)) / (4 * TILE),
            ((tile // 4) * TILE + .5 + v * (TILE - 1)) / (4 * TILE))


class Surface:
    def __init__(self):
        self.points, self.normals, self.uvs, self.triangles = [], [], [], []

    def polygon(self, points, outward, tex):
        v = np.asarray(points, dtype=float)
        normal = np.cross(v[1] - v[0], v[2] - v[0])
        if normal @ outward < 0:
            v = v[::-1]
            tex = tex[::-1]
            normal = -normal
        size = np.linalg.norm(normal)
        assert size > 1e-10
        base = len(self.points)
        self.points.extend(v)
        self.normals.extend([normal / size] * len(v))
        self.uvs.extend(tex)
        self.triangles.extend((base, base + k, base + k + 1) for k in range(1, len(v) - 1))

    def quad(self, points, outward, tile):
        self.polygon(points, outward, [uv(tile, u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])

    def add(self, asset, name, material):
        n = len(self.points)
        assert 0 < n < 65536 and len(self.uvs) == n
        points = ((self.points - PIVOT) @ TILT.T + PIVOT).astype(np.float32)
        p = asset.append(points, "VEC3", 5126)
        asset.bounds(p, points)
        fields = {
            "POSITION": p, "NORMAL": asset.append(self.normals @ TILT.T, "VEC3", 5126),
            "TEXCOORD_0": asset.append(self.uvs, "VEC2", 5126),
            "JOINTS_0": asset.append(np.tile((SLOTS["Head"], 0, 0, 0), (n, 1)), "VEC4", 5121),
            "WEIGHTS_0": asset.append(np.tile((1, 0, 0, 0), (n, 1)), "VEC4", 5126),
        }
        asset.add_surface(name, fields, self.triangles, {})
        asset.doc["materials"][-1].update(material)
        return asset.doc["meshes"][-1]


def carton(surface):
    def ring(y, inset):
        x, z, b, c = WALL - inset, FRONT - inset, BACK + inset, EDGE
        return [(-x+c, y, z), (x-c, y, z), (x, y, z-c), (x, y, b+c),
                (x-c, y, b), (-x+c, y, b), (-x, y, b+c), (-x, y, z-c)]

    bottom = ring(BOTTOM, 0)
    shoulder = ring(WALL_TOP, 0)
    crown = ring(LID, .031)
    inner = ring(BOTTOM, .023)
    inside_top = ring(LID - .027, .023)
    for i, tile in enumerate((0, 10, 1, 10, 4, 10, 2, 9)):
        j = (i + 1) % 8
        a, b = shoulder[i], shoulder[j]
        normal = ((a[0]+b[0])*.5, 0, (a[2]+b[2]-BACK-FRONT)*.5)
        surface.quad([a, b, bottom[j], bottom[i]], normal, tile)
        surface.quad([crown[i], crown[j], b, a], normal, 11 if i in (0, 4) else 9)
        surface.quad([bottom[i], bottom[j], inner[j], inner[i]], (0, -1, 0), 5)
        surface.quad([inside_top[i], inside_top[j], inner[j], inner[i]], -np.asarray(normal), 8)
    for points, outward, tile in ((crown, (0, 1, 0), 3), (inside_top, (0, -1, 0), 8)):
        half = points[1][0]
        surface.polygon(points, outward, [uv(tile, np.clip(.5 + x/(2*half), 0, 1), (z-BACK)/(FRONT-BACK))
                                         for x, _, z in points])


def flaps(surface):
    def strip(center, axis, outward, width, drop, flare, tile):
        along = np.asarray(axis, dtype=float)
        normal = np.asarray(outward, dtype=float)
        origin = np.asarray(center, dtype=float)
        ends = [(-.5, .88), (-.465, 1), (.475, .98), (.5, .93)]
        if tile == 6:
            ends[2:2] = [(-.052, 1), (-.043, .74), (-.005, .74), (.002, .98)]
        span = [origin + width * u * along for u, _ in ends]
        edge = [p + flare * normal * d + [0, -drop * d, 0] for p, (_, d) in zip(span, ends)]
        thickness = .019 * normal
        for i in range(1, len(span)):
            a, b, c, d = span[i-1], span[i], edge[i], edge[i-1]
            surface.polygon([a, b, c, d], normal, [
                uv(tile, ends[i-1][0]+.5, 0), uv(tile, ends[i][0]+.5, 0),
                uv(tile, ends[i][0]+.5, ends[i][1]), uv(tile, ends[i-1][0]+.5, ends[i-1][1]),
            ])
            surface.quad([a-thickness, b-thickness, c-thickness, d-thickness], -normal, 8)
            surface.quad([d, c, c-thickness, d-thickness], (0, -1, 0), 15)
        for i, side in ((0, -along), (-1, along)):
            surface.quad([span[i], edge[i], edge[i]-thickness, span[i]-thickness], side, 5)
        surface.quad([span[0], span[-1], span[-1]-thickness, span[0]-thickness], (0, 1, 0), 5)

    strip((0, BOTTOM+.004, FRONT-.001), (1, 0, 0), (0, 0, 1), .836, .156, .086, 6)
    strip((0, BOTTOM+.004, BACK+.001), (-1, 0, 0), (0, 0, -1), .824, .111, .070, 12)
    for sign in (-1, 1):
        strip((sign*(WALL-.002), BOTTOM+.004, (FRONT+BACK)/2), (0, 0, -sign), (sign, 0, 0),
              FRONT-BACK-.034, .115 if sign < 0 else .157, .132 if sign < 0 else .146, 13 if sign < 0 else 14)


def lettering():
    ink = Surface()
    closed = []
    rows = [
        "###......###   ....######..",
        "###.....####   ...########.",
        "###....####.   ..##########",
        "###...####..   .####....###",
        "###..####...   .###......#.",
        "###.####....   ###.........",
        "#######.....   ###.........",
        "######......   ###.........",
        "#######.....   ###.........",
        "###.####....   ###.........",
        "###..####...   .###......#.",
        "###...####..   .####....###",
        "###....####.   ..##########",
        "###.....####   ...########.",
        "###......###   ....######..",
    ]
    for row, marks in enumerate(rows):
        for center, glyph in zip((-.1725, .1725), marks.split(), strict=True):
            cuts = np.flatnonzero(np.diff(np.pad([char == "#" for char in glyph], 1)))
            spans = cuts.reshape(-1, 2)
            for i, (start, end) in enumerate(spans):
                corners = [(0, 1), (1, 1), (1, 0), (0, 0)]
                px = [((start, end)[u], row+v) for u, v in corners]
                ink.polygon([(center+(x-6)*.023, 1.538-y*.025, FRONT+.0018) for x, y in px],
                            (0, 0, 1), [uv(7, x/12, y/15) for x, y in px])
                # Each row's disjoint runs tile a solid strip when closed.
                # A vertical squash alone leaves a hole in C and forks in K.
                closed.extend((center+((i+u)/len(spans)-.5)*.230, 1.373-(row+v)*.003)
                              for u, v in corners)
    return ink, np.array(closed)


def expressions(asset, mesh, vertices, closed):
    p = np.asarray(vertices, dtype=np.float32)
    blink_x, blink_y = (closed - p[:, :2]).T
    blend = {}
    # Head-on, K is the actor's right eye and C is the left. Other signals
    # translate a whole eye so a simultaneous blink stays a continuous dash.
    for side, mask in (("L", p[:, 0] > 0), ("R", p[:, 0] < 0)):
        blend[f"TR_Blink_{side}"] = (blink_x * mask, blink_y * mask)
        blend[f"TR_Brow_Up_{side}"] = (0, .026 * mask)
        blend[f"TR_Brow_Down_{side}"] = (0, -.030 * mask)
    blend.update(TR_Jaw_Open=(-np.sign(p[:, 0]) * .008, -.023),
                 TR_Smile=(np.sign(p[:, 0]) * .014, .016),
                 TR_Look_Left=(.036, 0), TR_Look_Right=(-.036, 0),
                 TR_Look_Up=(0, .025), TR_Look_Down=(0, -.022))
    targets = []
    for x, y in blend.values():
        d = np.zeros_like(p)
        d[:, 0], d[:, 1] = x, y
        d = (d @ TILT.T).astype(np.float32)
        a = asset.append(d, "VEC3", 5126)
        asset.bounds(a, d)
        targets.append({"POSITION": a})
    mesh["primitives"][0]["targets"] = targets
    mesh["extras"] = {"targetNames": list(blend)}


def fit_headset(points):
    x, y, z = points.T
    # The donor's cushion slopes out by 19 mm per 100 mm of rise. Rotate
    # each whole cup onto a flat wall, including its recessed panel and ink.
    c, s = np.array([1, .19]) / np.hypot(1, .19)
    u, v = abs(x) - .420, y - 1.215
    side = WALL + c*u - s*v
    up = 1.327 + s*u + c*v
    # The hinge still belongs to the cup. Ease back to the original curved
    # band above it instead of turning the band into three straight bars.
    t = np.clip((y - 1.51) / .22, 0, 1)
    side += (abs(x) - side) * t*t*(3 - 2*t)
    up += (y - .012 - up) * np.clip((y - 1.51) / .495, 0, 1)
    fitted = np.column_stack((np.sign(x) * side, up, z + .036))
    return (fitted - PIVOT) @ TILT.T + PIVOT


def add_texture(asset, name, payload, sampler):
    doc = asset.doc
    view = len(doc["bufferViews"]) + len(asset.extra)
    asset.extra.append(({"buffer": 0, "byteLength": len(payload)}, payload))
    doc["images"].append({"name": name, "mimeType": "image/png", "bufferView": view})
    doc["textures"].append({"sampler": sampler, "source": len(doc["images"])-1})
    return len(doc["textures"])-1


def headset(asset, ink):
    # Ink Drape reused this topology but changed the UVs and palette. Keep
    # the wardrobe atlas byte-exact and bind the original art separately.
    assert ink.doc["samplers"] == asset.doc["samplers"]
    texture = add_texture(asset, "Chibi Ink - headset illustration", ink.image(), 0)
    original = {name: p for name, _, p in ink.surface if name.startswith("Supplied headphones - ")}
    assert len(original) == 2
    for name, _, p in asset.surface:
        if name not in original:
            continue
        source = original.pop(name)
        attrs, donor = p["attributes"], source["attributes"]
        assert np.array_equal(asset.attribute(p["indices"]), ink.attribute(source["indices"]))
        for key in ("POSITION", "NORMAL", "JOINTS_0", "WEIGHTS_0"):
            assert np.array_equal(asset.attribute(attrs[key]), ink.attribute(donor[key]))
        asset.attribute(attrs["TEXCOORD_0"])[:] = ink.attribute(donor["TEXCOORD_0"])
        asset.doc["materials"][p["material"]]["emissiveTexture"]["index"] = texture
        points = ink.attribute(donor["POSITION"]).astype(float)
        fitted = asset.attribute(attrs["POSITION"])
        fitted[:] = fit_headset(points)
        asset.bounds(attrs["POSITION"], fitted)
        # Transport smooth normals through the non-rigid arch fit.
        h = 1e-5
        jacobian = np.stack([(fit_headset(points+d) - fit_headset(points-d))/(2*h)
                             for d in h*np.eye(3)], axis=1)
        assert np.all(np.linalg.det(jacobian) > 0)
        n = np.linalg.solve(jacobian, ink.attribute(donor["NORMAL"])[..., None])[..., 0]
        asset.attribute(attrs["NORMAL"])[:] = n / np.linalg.norm(n, axis=1, keepdims=True)
    assert not original


def material_with_atlas(asset, image, name, pixelated):
    doc = asset.doc
    output = BytesIO()
    image.save(output, "PNG")
    sampler = 0
    if pixelated:
        sampler = len(doc["samplers"])
        doc["samplers"].append({"magFilter": 9728, "minFilter": 9728, "wrapS": 33071, "wrapT": 33071})
    index = add_texture(asset, name, output.getvalue(), sampler)
    return {"pbrMetallicRoughness": {"baseColorFactor": [0, 0, 0, 1],
                                     "metallicFactor": 0, "roughnessFactor": 1},
            "emissiveTexture": {"index": index}, "emissiveFactor": [1, 1, 1]}


def build(source, output, sketch=False):
    source, output = source.resolve(), output.resolve()
    if (output.exists() or not output.is_relative_to(LOCAL.resolve()) or
            sha(source) != SOURCE_SHA or sha(INK) != INK_SHA):
        raise ValueError("Use the pinned Ink Drape, original Chibi Ink and a fresh directory within .local.")
    stem = STEM + "-Sketch" if sketch else STEM
    asset = Asset(source)
    remove_portrait(asset, stem)
    headset(asset, Asset(INK))
    box, folds = Surface(), Surface()
    if sketch:
        from joint_fit import cardboard_sketch

        outline, stamp = Surface(), Surface()
        material = material_with_atlas(asset, cardboard_sketch.atlas(), "Cardboard - hand-drawn kraft", False)
        cardboard_sketch.carton(box, outline, WALL, BOTTOM, LID, BACK, FRONT)
        cardboard_sketch.flaps(folds, WALL, BOTTOM, BACK, FRONT)
        closed = cardboard_sketch.eyes(stamp, FRONT)
    else:
        material = material_with_atlas(asset, paper_atlas(), "Cardboard - pixel kraft and print", True)
        carton(box)
        flaps(folds)
        stamp, closed = lettering()
    box.add(asset, "Cardboard - printed kraft carton", material)
    folds.add(asset, "Cardboard - folded bottom flaps", material)
    if sketch:
        outline.add(asset, "Cardboard - crayon contour", material)
        asset.doc["nodes"][-1]["extras"] = {"inkStroke": True}
    carrier = stamp.add(asset, "Cardboard - KC ink stamp", material)
    expressions(asset, carrier, stamp.points, closed)
    doc = asset.doc
    triangles = sum(doc["accessors"][p["indices"]]["count"]//3 for m in doc["meshes"] for p in m["primitives"])
    samples = sum(a["count"] for a in doc["accessors"])
    assert samples < 6_000_000 and sha(source) == SOURCE_SHA
    output.mkdir(parents=True)
    dest = output / (stem + ".glb")
    asset.save(dest)
    item = {"name": stem, "input": SOURCE_SHA, "sha256": sha(dest), "bytes": dest.stat().st_size,
            "meshes": len(doc["meshes"]), "triangles": triangles, "accessorSamples": samples,
            "fit": {"pivotsMm": landmarks("chibi")}, "bindings": 12, "controls": 12}
    report = {"source": DONOR.as_posix(), "headset": INK_SHA, "script": sha(Path(__file__)), "editions": [item]}
    if sketch:
        report["sketch"] = sha(Path(cardboard_sketch.__file__))
    (output / "authoring.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(stem, triangles, "triangles;", samples, "accessor samples;", item["sha256"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "models" / DONOR)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--sketch", action="store_true", help="Build the separate all-Ink carton edition.")
    args = parser.parse_args()
    build(args.source, args.output, args.sketch)
