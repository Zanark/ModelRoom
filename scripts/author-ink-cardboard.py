"""Fit a pixel-textured carton and rounded headphones onto the published Ink rig."""

import argparse
import hashlib
import json
from io import BytesIO
from math import cos, pi, sin, tau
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
REPLACE = {
    "Brows - chestnut", "Eyes - black dots", "Face - Zanark", "Hair - ink black facets",
    "Supplied headphones - ivory shell", "Supplied headphones - woven cushions",
}
WALL, EDGE = .436, .017
BOTTOM, WALL_TOP, LID = 1.078, 1.852, 1.871
BACK, FRONT = -.344, .387
TILE = 128


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def keep(table, indices):
    ordered = sorted(indices)
    return [table[i] for i in ordered], {i: j for j, i in enumerate(ordered)}


def remove_portrait(asset):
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
    owner["name"] = STEM + " - humanoid"
    owner["extras"].update(edition=STEM, source=DONOR.stem)


def paper_atlas():
    rng = np.random.default_rng(287)
    swatches = [(185, 123, 62), (155, 97, 48), (169, 110, 55), (192, 137, 75),
                (126, 77, 39), (113, 71, 37), (166, 109, 55), (25, 18, 13)]
    atlas = Image.new("RGB", (4 * TILE, 2 * TILE))
    y, x = np.mgrid[0:TILE, 0:TILE]
    for i, tone in enumerate(swatches):
        block = rng.integers(-5, 6, (32, 32)).repeat(4, 0).repeat(4, 1)
        grain = block + rng.integers(-3, 4, (TILE, TILE)) + 3 * ((x + y) % 2) - 1
        if i == 5:
            grain += np.where(x % 5 < 2, -26, 27)
        if i == 7:
            grain //= 3
        else:
            grain += (3 - 6 * (x / TILE + y / TILE)).astype(int)
        pixels = np.clip(np.array(tone) + grain[..., None], 0, 255).astype(np.uint8)
        patch = Image.fromarray(pixels)
        draw = ImageDraw.Draw(patch)
        if i in (0, 1, 2, 4, 6):
            draw.line([(1, 1), (1, 126)], fill=tuple(min(255, c + 14) for c in tone), width=2)
            draw.line([(126, 2), (126, 126), (2, 126)], fill=tuple(c - 23 for c in tone), width=2)
        if i == 0:
            draw.polygon([(55, 0), (75, 0), (75, 18), (70, 18), (70, 23), (64, 20), (57, 23)],
                         fill=(101, 96, 79))
            draw.line([(61, 0), (62, 15)], fill=(124, 111, 91), width=2)
            ink = (56, 38, 22)
            draw.rectangle([9, 8, 32, 32], outline=ink, width=2)
            for center in (16, 25):
                draw.polygon([(center - 4, 18), (center, 13), (center + 4, 18),
                              (center + 1, 18), (center + 1, 27), (center - 1, 27), (center - 1, 18)], fill=ink)
            for xx, yy, length in ((7, 106, 9), (111, 111, 8), (99, 19, 15), (19, 119, 16)):
                draw.line([(xx, yy), (xx + length, yy + 1)], fill=(159, 100, 46), width=1)
        elif i == 3:
            draw.line([(65, 0), (65, 127)], fill=(130, 90, 46), width=3)
            draw.polygon([(53, 0), (72, 0), (75, 127), (55, 127)], fill=(115, 106, 85))
            draw.line([(55, 0), (57, 127)], fill=(137, 121, 97), width=2)
            draw.line([(69, 1), (72, 127)], fill=(98, 88, 69), width=2)
        elif i == 4:
            draw.line([(65, 10), (65, 126)], fill=(105, 62, 30), width=2)
            draw.polygon([(55, 0), (75, 0), (75, 13), (68, 15), (56, 12)], fill=(94, 85, 69))
            for xx, width in ((87, 1), (90, 2), (94, 1), (98, 3), (103, 1), (106, 2), (111, 1)):
                draw.rectangle([xx, 99, xx + width, 113], fill=(90, 54, 28))
        elif i == 6:
            draw.line([(1, 4), (126, 4)], fill=(129, 82, 43), width=4)
            draw.line([(3, 9), (124, 9)], fill=(186, 126, 65), width=2)
        atlas.paste(patch, ((i % 4) * TILE, (i // 4) * TILE))
    return atlas


def uv(tile, u, v):
    return (((tile % 4) * TILE + .5 + u * (TILE - 1)) / (4 * TILE),
            ((tile // 4) * TILE + .5 + v * (TILE - 1)) / (2 * TILE))


class Surface:
    def __init__(self):
        self.points, self.normals, self.uvs, self.triangles = [], [], [], []

    def polygon(self, points, outward, tex=None, normals=None):
        v = np.asarray(points, dtype=float)
        normal = np.cross(v[1] - v[0], v[2] - v[0])
        if normal @ outward < 0:
            v = v[::-1]
            tex = None if tex is None else tex[::-1]
            normals = None if normals is None else normals[::-1]
            normal = -normal
        size = np.linalg.norm(normal)
        assert size > 1e-10
        base = len(self.points)
        self.points.extend(v)
        self.normals.extend(normals if normals is not None else [normal / size] * len(v))
        if tex is not None:
            self.uvs.extend(tex)
        self.triangles.extend((base, base + k, base + k + 1) for k in range(1, len(v) - 1))

    def quad(self, points, outward, tile):
        self.polygon(points, outward, [uv(tile, u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])

    def add(self, asset, name, material):
        n = len(self.points)
        assert 0 < n < 65536 and (not self.uvs or len(self.uvs) == n)
        p = asset.append(self.points, "VEC3", 5126)
        asset.bounds(p, np.asarray(self.points, dtype=np.float32))
        fields = {
            "POSITION": p, "NORMAL": asset.append(self.normals, "VEC3", 5126),
            "JOINTS_0": asset.append(np.tile((SLOTS["Head"], 0, 0, 0), (n, 1)), "VEC4", 5121),
            "WEIGHTS_0": asset.append(np.tile((1, 0, 0, 0), (n, 1)), "VEC4", 5126),
        }
        if self.uvs:
            fields["TEXCOORD_0"] = asset.append(self.uvs, "VEC2", 5126)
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
    crown = ring(LID, .012)
    inner = ring(BOTTOM, .023)
    inside_top = ring(LID - .027, .023)
    for i, tile in enumerate((0, 5, 1, 5, 4, 5, 2, 5)):
        j = (i + 1) % 8
        a, b = shoulder[i], shoulder[j]
        normal = ((a[0]+b[0])*.5, 0, (a[2]+b[2]-BACK-FRONT)*.5)
        surface.quad([a, b, bottom[j], bottom[i]], normal, tile)
        surface.quad([crown[i], crown[j], b, a], normal, 3 if tile == 0 else tile)
        surface.quad([bottom[i], bottom[j], inner[j], inner[i]], (0, -1, 0), 5)
        surface.quad([inside_top[i], inside_top[j], inner[j], inner[i]], -np.asarray(normal), 4)
    for points, outward, tile in ((crown, (0, 1, 0), 3), (inside_top, (0, -1, 0), 4)):
        surface.polygon(points, outward, [uv(tile, (x + WALL)/(2*WALL), (z-BACK)/(FRONT-BACK))
                                         for x, _, z in points])


def flaps(surface):
    def strip(center, axis, outward, width, drop, flare, notched=False):
        along = np.asarray(axis, dtype=float)
        normal = np.asarray(outward, dtype=float)
        origin = np.asarray(center, dtype=float)
        ends = [(-.5, .93), (-.468, 1), (.463, 1.016), (.5, .89)]
        if notched:
            ends[2:2] = [(-.049, 1), (-.039, .87), (.028, .875), (.043, 1.007)]
        span = [origin + width * u * along for u, _ in ends]
        edge = [p + flare * normal * d + [0, -drop * d, 0] for p, (_, d) in zip(span, ends)]
        thickness = .016 * normal
        for i in range(1, len(span)):
            a, b, c, d = span[i-1], span[i], edge[i], edge[i-1]
            surface.polygon([a, b, c, d], normal, [
                uv(6, ends[i-1][0]+.5, 0), uv(6, ends[i][0]+.5, 0),
                uv(6, ends[i][0]+.5, ends[i][1]/1.02), uv(6, ends[i-1][0]+.5, ends[i-1][1]/1.02),
            ])
            surface.quad([a-thickness, b-thickness, c-thickness, d-thickness], -normal, 4)
            surface.quad([d, c, c-thickness, d-thickness], (0, -1, 0), 5)
        for i, side in ((0, -along), (-1, along)):
            surface.quad([span[i], edge[i], edge[i]-thickness, span[i]-thickness], side, 5)
        surface.quad([span[0], span[-1], span[-1]-thickness, span[0]-thickness], (0, 1, 0), 5)

    strip((0, BOTTOM+.011, FRONT-.001), (1, 0, 0), (0, 0, 1), .816, .113, .063, True)
    strip((0, BOTTOM+.010, BACK+.003), (-1, 0, 0), (0, 0, -1), .795, .097, .081)
    for sign in (-1, 1):
        strip((sign*(WALL-.002), BOTTOM+.006, .014), (0, 0, -sign), (sign, 0, 0),
              .668, .125 if sign < 0 else .134, .105)


def lettering():
    ink = Surface()
    characters = [
        [(18, 41), (29, 41), (29, 64), (46, 41), (61, 41), (41, 69), (63, 100),
         (49, 100), (32, 77), (29, 82), (29, 100), (18, 100)],
        [(87, 41), (100, 41), (110, 47), (115, 54), (106, 61), (101, 54),
         (96, 52), (90, 52), (84, 57), (81, 64), (81, 77), (84, 85), (90, 90),
         (98, 90), (107, 83), (115, 90), (108, 98), (100, 102), (87, 102),
         (77, 96), (71, 88), (68, 78), (68, 64), (72, 53), (78, 46)],
    ]
    for outline in characters:
        mask = Image.new("1", (TILE, TILE))
        ImageDraw.Draw(mask).polygon(outline, fill=1)
        for row, pattern in enumerate(np.asarray(mask, dtype=np.int8)):
            cuts = np.flatnonzero(np.diff(np.pad(pattern, 1)))
            for start, end in cuts.reshape(-1, 2):
                px = [(start, row), (end, row), (end, row + 1), (start, row + 1)]
                ink.polygon([
                    ((2*x/TILE-1) * (WALL-EDGE), WALL_TOP - y/TILE * (WALL_TOP-BOTTOM), FRONT+.0018)
                    for x, y in px
                ], (0, 0, 1), [uv(7, x/TILE, y/TILE) for x, y in px])
    return ink


def expressions(asset, mesh, vertices):
    p = np.asarray(vertices, dtype=np.float32)
    middle = 1.43
    upper = np.clip((p[:, 1] - middle) / .16, 0, 1)
    lower = np.clip((middle - p[:, 1]) / .17, 0, 1)
    blend = {}
    for side, mask in (("L", p[:, 0] > 0), ("R", p[:, 0] < 0)):
        blend[f"TR_Blink_{side}"] = (0, -.40 * (p[:, 1] - middle) * mask)
        blend[f"TR_Brow_Up_{side}"] = (0, .049 * upper * mask)
        blend[f"TR_Brow_Down_{side}"] = (0, -.045 * upper * mask)
    blend.update(TR_Jaw_Open=(0, -.067 * lower),
                 TR_Smile=(np.sign(p[:, 0]) * .027 * lower, .034 * lower),
                 TR_Look_Left=(.045, 0), TR_Look_Right=(-.045, 0),
                 TR_Look_Up=(0, .041), TR_Look_Down=(0, -.036))
    targets = []
    for x, y in blend.values():
        d = np.zeros_like(p)
        d[:, 0], d[:, 1] = x, y
        a = asset.append(d, "VEC3", 5126)
        asset.bounds(a, d)
        targets.append({"POSITION": a})
    mesh["primitives"][0]["targets"] = targets
    mesh["extras"] = {"targetNames": list(blend)}


def rounded_band(surface, inset, half, width):
    # Sweep a smooth elliptical section along two rounded turns and a flat crown.
    corner = .421
    radius = .060
    side_y = 1.849
    path = [(-corner-radius, 1.492, -1, 0)]
    for angle in np.linspace(pi, pi/2, 15):
        path.append((-corner+radius*cos(angle), side_y+radius*sin(angle), cos(angle), sin(angle)))
    for angle in np.linspace(pi/2, 0, 15):
        path.append((corner+radius*cos(angle), side_y+radius*sin(angle), cos(angle), sin(angle)))
    path.append((corner+radius, 1.492, 1, 0))
    points, normals = [], []
    for x, y, nx, ny in path:
        positions, directions = [], []
        for a in np.linspace(0, tau, 20, endpoint=False):
            c, s = cos(a), sin(a)
            offset = half*c - inset
            positions.append((x+nx*offset, y+ny*offset, -.081+width*s))
            d = np.array((nx*c/half, ny*c/half, s/width))
            directions.append(d / np.linalg.norm(d))
        points.append(positions)
        normals.append(directions)
    for i in range(1, len(points)):
        for j in range(len(points[i])):
            k = (j+1) % len(points[i])
            ns = [normals[i-1][j], normals[i-1][k], normals[i][k], normals[i][j]]
            surface.polygon([points[i-1][j], points[i-1][k], points[i][k], points[i][j]],
                            sum(ns), normals=ns)
    for row in (points[0], points[-1]):
        surface.polygon(row, (0, -1, 0))


def cups(surface, profile, y=1.364, z=-.084, height=.184, depth=.158):
    angles = np.linspace(0, tau, 48, endpoint=False)
    for side in (-1, 1):
        rings, directions = [], []
        for k, (distance, r) in enumerate(profile):
            near, far = profile[max(0, k-1)], profile[min(len(profile)-1, k+1)]
            slope = (far[1] - near[1]) / (far[0] - near[0])
            points, normals = [], []
            for theta in angles:
                c, s = cos(theta), sin(theta)
                points.append((side*distance, y+height*r*c, z+depth*r*s))
                n = np.array((-side*slope, c/height, s/depth))
                normals.append(n / np.linalg.norm(n))
            rings.append(points)
            directions.append(normals)
        for i in range(1, len(profile)):
            for j in range(len(angles)):
                k = (j+1) % len(angles)
                ns = [directions[i-1][j], directions[i-1][k], directions[i][k], directions[i][j]]
                surface.polygon([rings[i-1][j], rings[i-1][k], rings[i][k], rings[i][j]],
                                sum(ns), normals=ns)
        for j, outward in ((0, (-side, 0, 0)), (-1, (side, 0, 0))):
            surface.polygon(rings[j], outward)


def enamel(rgb):
    linear = [(c / 255 / 12.92 if c <= 10 else ((c / 255 + .055) / 1.055)**2.4) for c in rgb]
    return {"pbrMetallicRoughness": {"baseColorFactor": [*(.64*v for v in linear), 1],
                                     "metallicFactor": 0, "roughnessFactor": .9},
            "emissiveFactor": [.47*v for v in linear]}


def headset(asset):
    for label, shape, color in [
        ("ivory headband", lambda s: rounded_band(s, 0, .019, .063), (236, 219, 191)),
        ("padded headband", lambda s: rounded_band(s, .026, .014, .050), (63, 50, 39)),
        ("woven cushions", lambda s: cups(s, [(.433, .81), (.438, .94), (.449, 1),
                                               (.469, 1), (.484, .94), (.490, .82)]), (90, 70, 53)),
        ("warm ivory cups", lambda s: cups(s, [(.476, .84), (.483, .94), (.495, 1),
                                                (.537, 1), (.558, .94), (.567, .82)]), (233, 212, 176)),
        ("graphite cup rims", lambda s: cups(s, [(.552, .90), (.558, .94), (.566, .92),
                                                 (.572, .81)]), (72, 56, 44)),
        ("ecru outer panels", lambda s: cups(s, [(.569, .78), (.575, .82), (.585, .80),
                                                 (.593, .70)]), (247, 231, 201)),
    ]:
        surface = Surface()
        shape(surface)
        surface.add(asset, "Headphones - " + label, enamel(color))


def material_with_atlas(asset):
    doc = asset.doc
    output = BytesIO()
    paper_atlas().save(output, "PNG")
    payload = output.getvalue()
    view = len(doc["bufferViews"]) + len(asset.extra)
    asset.extra.append(({"buffer": 0, "byteLength": len(payload)}, payload))
    doc["images"].append({"name": "Cardboard - pixel kraft and print", "mimeType": "image/png", "bufferView": view})
    doc["samplers"].append({"magFilter": 9728, "minFilter": 9728, "wrapS": 33071, "wrapT": 33071})
    doc["textures"].append({"sampler": len(doc["samplers"])-1, "source": len(doc["images"])-1})
    index = len(doc["textures"])-1
    return {"pbrMetallicRoughness": {"baseColorFactor": [0, 0, 0, 1],
                                     "metallicFactor": 0, "roughnessFactor": 1},
            "emissiveTexture": {"index": index}, "emissiveFactor": [1, 1, 1]}


def build(source, output):
    source, output = source.resolve(), output.resolve()
    if (output.exists() or not output.is_relative_to(LOCAL.resolve()) or sha(source) != SOURCE_SHA):
        raise ValueError("Use the pinned Ink Drape and a new output directory within .local.")
    asset = Asset(source)
    remove_portrait(asset)
    material = material_with_atlas(asset)
    for name, build_form in (("printed kraft carton", carton), ("folded bottom flaps", flaps)):
        surface = Surface()
        build_form(surface)
        surface.add(asset, "Cardboard - " + name, material)
    stamp = lettering()
    carrier = stamp.add(asset, "Cardboard - KC ink stamp", material)
    expressions(asset, carrier, stamp.points)
    headset(asset)
    doc = asset.doc
    triangles = sum(doc["accessors"][p["indices"]]["count"]//3 for m in doc["meshes"] for p in m["primitives"])
    samples = sum(a["count"] for a in doc["accessors"])
    assert samples < 6_000_000 and sha(source) == SOURCE_SHA
    output.mkdir(parents=True)
    dest = output / (STEM + ".glb")
    asset.save(dest)
    item = {"name": STEM, "input": SOURCE_SHA, "sha256": sha(dest), "bytes": dest.stat().st_size,
            "meshes": len(doc["meshes"]), "triangles": triangles, "accessorSamples": samples,
            "fit": {"pivotsMm": landmarks("chibi")}, "bindings": 12, "controls": 12}
    (output / "authoring.json").write_text(json.dumps(
        {"source": DONOR.as_posix(), "script": sha(Path(__file__)), "editions": [item]}, indent=2) + "\n",
        encoding="utf-8")
    print(STEM, triangles, "triangles;", samples, "accessor samples;", item["sha256"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "models" / DONOR)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build(args.source, args.output)
