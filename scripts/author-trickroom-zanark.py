"""Build either pair directly from the neutral Expressions master, never another edition."""

import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

import bpy  # isort: split

import bmesh
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".local" / "urban-neck-expressions" / "Urban-Beat-Expressions.blend"
MASTER = "824a385b49ff5c7ff2cd3c538e0884096a42ccda96c7eb4a8954865da61f88d7"
GLB = "2bed557fdd288c33a95aaccbd4aaecac645e759d1c2c3faf4d0f2e090fbcd8e5"
SIDES = ((1, ".L"), (-1, ".R"))
OUTLINE = [
    (-0.70, 1),
    (0.70, 1),
    (1, 0.56),
    (1, -0.56),
    (0.70, -1),
    (-0.70, -1),
    (-1, -0.56),
    (-1, 0.56),
]
PALETTE = {
    "face": "b8754a",
    "skin": "b5724b",
    "neck": "98593a",
    "eye": "110d12",
    "brow": "593827",
    "nose": "ac6845",
    "nostril": "77412d",
    "inner": "24151b",
    "rose": "8a443a",
    "stache": "714536",
    "root": "1b141b",
    "hair": "271a20",
    "fringe": "302024",
    "lock": "241820",
    "ridge": "3b272a",
    "tip": "322329",
    "nape": "21161c",
    "shell": "bba08e",
    "rim": "d8b69e",
    "inset": "a68b77",
    "band": "bda28e",
    "pad": "292328",
    "inside": "141217",
    "hinge": "3a3130",
    "trim": "65554a",
    "cotton": "211d24",
    "sleeve": "242028",
    "hem": "16141b",
    "fold": "2a2429",
    "lining": "100f15",
    "pouch": "231e25",
    "welt": "3c3436",
    "cord": "928071",
    "stop": "736258",
    "seam": "19161c",
    "shade": "121016",
    "olive": "43472b",
    "moss": "4c4d2f",
    "khaki": "535333",
    "gusset": "343721",
    "canvas": "3e4028",
    "cuff": "3c4027",
    "stitch": "666443",
    "rubber": "b89d89",
    "edge": "cdb098",
    "tread": "6b584c",
    "suede": "846c62",
    "toe": "a28671",
    "strap": "534447",
    "collar": "473b39",
    "lace": "d1b49b",
    "tongue": "887669",
    "heel": "7c6a61",
    "sole": "a38c76",
}
TILES = {name: (index % 8, index // 8) for index, name in enumerate(PALETTE)}
TINTS = {
    "Hair - chestnut facets": (0.29, 0.27, 0.46),
    "Hoodie - charcoal cotton": (0.40, 0.35, 0.33),
    "Hoodie cords - warm ecru": (0.49, 0.42, 0.39),
    "Cargos - olive woven canvas": (0.51, 0.46, 0.39),
    "Supplied headphones - ivory shell": (0.87, 0.78, 0.71),
    "Sneakers - taupe suede": (0.81, 0.73, 0.70),
    "Sneakers - warm rubber sole": (0.91, 0.85, 0.78),
}


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def xyz(co):
    """Drawing coordinates: millimeters, Y up, +Z toward camera, anatomical left +X."""
    return Vector((co.x, co.z, -co.y)) * 1000


def native(point):
    x, y, z = point
    return Vector((x, -z, y)) / 1000


def fade(lo, hi, a):
    t = min(1.0, max(0.0, (a - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)


def pigment():
    # One small hand-palette atlas. Draw the jaw as broken square steps, not
    # noise over the whole face. Neither version has a mouth in this texture.
    rng = np.random.default_rng(231)
    pixels = np.ones((256, 256, 4), dtype=np.float32)
    for name, (i, j) in TILES.items():
        rgb = np.array(list(bytes.fromhex(PALETTE[name]))) / 255.0
        cell = pixels[j * 32 : j * 32 + 32, i * 32 : i * 32 + 32, :3]
        weave = name in (
            "moss",
            "canvas",
            "khaki",
            "olive",
            "cotton",
            "sleeve",
            "pouch",
        )
        grain = rng.uniform(-1, 1, (14, 14, 1))
        cell[:] = rgb * (
            1 + np.tile(grain, (3, 3, 1))[:32, :32] * (0.078 if weave else 0.024)
        )
        if name == "face":
            for col in range(32):
                x = abs(col - 15.5)
                height = (6, 5, 5, 6, 5, 6, 6, 7, 7, 8, 8, 9, 10, 10, 11, 11)[int(x)]
                cell[:height, col] = [0.235, 0.165, 0.165]
                cell[:3, col] = [0.53, 0.30, 0.20]
                cell[height - 1, col] = np.array([0.325, 0.223, 0.193]) * rng.uniform(
                    0.88, 1.16
                )
                cell[height, col] = np.array([0.52, 0.31, 0.225]) * rng.uniform(
                    0.80, 1.16
                )
                for row in range(height + 1, 32):
                    shadow = max(
                        0.66, 1 - 0.03 * max(0, row - 14) - 0.032 * max(0, x - 6)
                    )
                    cell[row, col] *= shadow
    image = bpy.data.images.new("Zanark - matte pixel atlas", 256, 256, alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    return image


def paint(obj, image, colors, face_offset=0):
    mesh = obj.data
    mesh.materials.clear()
    mat = bpy.data.materials.new(
        obj.name.split(" - ")[0] + " / " + obj.name.split(" - ")[-1]
    )
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 1
    texture = mat.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.interpolation = "Closest"
    mat.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    mesh.materials.append(mat)
    layer = mesh.uv_layers.active or mesh.uv_layers.new()
    for face, role in zip(mesh.polygons, colors, strict=True):
        i, j = TILES[role]
        face.use_smooth = False
        face.material_index = 0
        nx, ny, nz = map(abs, xyz(face.normal))

        def project(point, nx=nx, ny=ny, nz=nz):
            x, y, z = xyz(point)
            return (x, z) if ny > max(nx, nz) else ((z, y) if nx > nz else (x, y))

        cx, cy = project(face.center)
        for loop in face.loop_indices:
            x, y, z = xyz(mesh.vertices[mesh.loops[loop].vertex_index].co)
            if role == "face":
                u = 16 + (x + math.copysign(0.22 * max(0, 126 - z), x)) / 14
                v = (y - face_offset - 1467) / 13
            else:
                a, b = project(mesh.vertices[mesh.loops[loop].vertex_index].co)
                # Wrap whole faces, not individual corners across an atlas seam.
                u, v = (
                    16 + a / 24 - round(cx / 336) * 14,
                    16 + b / 24 - round(cy / 336) * 14,
                )
            layer.data[loop].uv = (
                (32 * i + min(30, max(2, u))) / 256,
                (32 * j + min(30, max(2, v))) / 256,
            )


def assign(obj, index, weights):
    if isinstance(weights, str):
        weights = {weights: 1}
    for name, weight in weights.items():
        if weight > 1e-7:
            group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
            group.add([index], weight, "REPLACE")


def pose_keys(obj, names, change):
    obj.shape_key_add(name="Basis")
    for name in names:
        key = obj.shape_key_add(name=name, from_mix=False)
        for i, point in enumerate(key.data):
            updated = native(change(name, i, xyz(point.co)))
            if (updated - point.co).length > 5e-7:
                point.co = updated


class Part:
    """Closed, flat-faced garment panels or accessory pieces in bind space."""

    def __init__(self, weight):
        self.points, self.faces, self.colors = [], [], []
        self.weight = weight

    def face(self, indices, color):
        self.faces.append(indices)
        self.colors.append(color)

    def join(self, rings, colors, caps=True):
        n = len(rings[0])
        start = len(self.points)
        for i, ring in enumerate(rings):
            assert len(ring) == n
            self.points.extend(ring)
            if not i:
                continue
            for j in range(n):
                a, b = start + (i - 1) * n + j, start + (i - 1) * n + (j + 1) % n
                color = colors if isinstance(colors, str) else colors[i - 1]
                self.face([a, b, b + n, a + n], color)
        if caps:
            self.face(
                list(reversed(range(start, start + n))),
                colors if isinstance(colors, str) else colors[0],
            )
            self.face(
                list(range(len(self.points) - n, len(self.points))),
                colors if isinstance(colors, str) else colors[-1],
            )

    def loft(self, rows, colors, outline=OUTLINE):
        self.join(
            [
                [(cx + x * rx, h + tilt * x, cz + z * rz) for x, z in outline]
                for h, cx, cz, rx, rz, tilt in rows
            ],
            colors,
        )

    def slab(self, boundary, offset, color, edge=None):
        self.join(
            [boundary, [Vector(p) + Vector(offset) for p in boundary]], edge or color
        )
        self.colors[-1] = color

    def ridge(self, boundary, crest, colors):
        start = len(self.points)
        n = len(boundary)
        self.points.extend([*boundary, crest])
        self.face(list(range(start, start + n)), colors[-1])
        for i in range(n):
            self.face(
                [start + i, start + (i + 1) % n, start + n], colors[i % len(colors)]
            )

    def finish(self, obj, image):
        mesh = bpy.data.meshes.new(obj.name)
        mesh.from_pydata([native(p) for p in self.points], [], self.faces)
        assert not mesh.validate()
        mesh.update()
        obj.data = mesh
        obj.vertex_groups.clear()
        for i, p in enumerate(self.points):
            assign(obj, i, self.weight(*p) if callable(self.weight) else self.weight)
        paint(obj, image, self.colors)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bmesh.ops.triangulate(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()


def joint_layout(rig, retro):
    # Retain the original armature, hierarchy, bone roll and anatomical sides.
    # A signed elbow plane avoids the shared +Z fallback on mirrored straight arms.
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    bones = rig.data.edit_bones
    if retro:
        bones["Chest"].tail.z = bones["Neck"].head.z = 1.395
        bones["Neck"].tail.z = bones["Head"].head.z = 1.536
    for sign, side in SIDES:
        shoulder = bones["Shoulder" + side]
        if retro:
            shoulder.head.z = 1.345
        # The tracker keeps lengths but straightens the wide bind stance.
        # Place the hip sockets under each trouser leg, not under the crotch.
        bones["UpperLeg" + side].head.x = (0.146 if retro else 0.137) * sign
        for a, b, point in (
            (
                "Shoulder",
                "UpperArm",
                (201 * sign, 1335, 0) if retro else (204 * sign, 1290, 0),
            ),
            (
                "UpperArm",
                "LowerArm",
                (421 * sign, 1312, -18) if retro else (410 * sign, 1290, -19),
            ),
            (
                "LowerArm",
                "Hand",
                (612 * sign, 1282, -4) if retro else (610 * sign, 1282, -10),
            ),
            ("UpperLeg", "LowerLeg", (188 * sign, 510, -12)),
            ("LowerLeg", "Foot", (235 * sign, 157, -55)),
            ("Foot", "Toes", (293 * sign, 65, 124)),
        ):
            bones[a + side].tail = bones[b + side].head = native(point)
        bones["Hand" + side].tail = native(
            (749 * sign, 1264, -4) if retro else (730 * sign, 1282, -10)
        )
        bones["Toes" + side].tail = native((312 * sign, 64, 205))
    bpy.ops.object.mode_set(mode="OBJECT")


def reshape_body(obj, atlas, offset):
    # Keep the master skin, hands and neck. The two dark eye inserts share
    # boundaries with raised skin walls. Remove only the walls and close both
    # loops so moving the narrower eyes cannot uncover a hole.
    names = list(obj.data.shape_keys.key_blocks.keys())[1:]
    obj.shape_key_clear()
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    for sign, _ in SIDES:

        def socket(v, sign=sign):
            x, y, z = v.co
            return abs(x - 0.059 * sign) < 0.032 and 1.53 < z < 1.626 and y < -0.145

        bmesh.ops.delete(
            bm,
            geom=[v for v in bm.verts if socket(v) and v.co.y < -0.1502],
            context="VERTS",
        )
        ring = [
            e for e in bm.edges if e.is_boundary and all(socket(v) for v in e.verts)
        ]
        assert len(ring) in (25, 27)
        patch = bmesh.ops.holes_fill(bm, edges=ring, sides=0)["faces"]
        assert len(patch) == 1
        bmesh.ops.triangulate(bm, faces=patch)
    bm.to_mesh(mesh)
    bm.free()
    obj.vertex_groups.clear()
    for v in mesh.vertices:
        x, y, z = xyz(v.co)
        a = abs(x)
        if offset and a > 500:
            palm = fade(578, 670, a)
            v.co = native(
                (
                    x,
                    1287 - 5 * palm + (y - 1274) * (0.85 + 0.16 * palm),
                    (z + 15) * (0.56 + 0.30 * palm) - 6 - 6 * palm,
                )
            )
            hand = fade(597, 705, a)
            side = ".L" if x > 0 else ".R"
            assign(obj, v.index, {"Hand" + side: hand, "LowerArm" + side: 1 - hand})
        elif a > 500:
            # Flatten the original mitten surfaces and seat them inside the cuffs.
            u = 590 + (a - 563) * 0.99
            v.co = native(
                (
                    math.copysign(u, x),
                    1285 - 0.126 * (u - 590) + (y - 1274) * 0.88,
                    (z + 15) * 0.61 - 4,
                )
            )
            hand = fade(605, 688, u)
            side = ".L" if x > 0 else ".R"
            assign(obj, v.index, {"Hand" + side: hand, "LowerArm" + side: 1 - hand})
        elif y < 1425:
            height = (
                y + 21 * fade(1341, 1423, y)
                if offset
                else y + 35 + 48 * fade(1340, 1425, y)
            )
            neck = fade(1330, 1380, y)
            head = fade(1390, 1425, y)
            v.co = native((x, min(1503, height), z))
            assign(obj, v.index, {"Chest": 1 - neck, "Neck": neck - head, "Head": head})
        else:
            # Keep the planar front clear for the two existing eye carriers.
            if z > 145 and a < 107 and 1438 < y < 1627:
                z = 149.55
            jaw = 0 if offset else (1 - fade(1435, 1500, y)) * 12 * (a / 150) ** 2
            v.co = native((x, y + 83 + offset + jaw, z))
            assign(obj, v.index, "Head")
    mesh.update()
    paint(
        obj,
        atlas,
        [
            "skin"
            if abs(f.center.x) > 0.5
            else "face"
            if f.center.z * 1000 > 1459 + offset
            else "neck"
            for f in mesh.polygons
        ],
        offset,
    )

    def move(key, _, p):
        x, y, z = p
        y -= offset
        if abs(x) > 160 or y < 1505 or z < 55:
            return p
        f = fade(55, 130, z) * (1 - fade(115, 155, abs(x)))
        if key == "TR_Jaw_Open":
            p.y -= 16 * f * (1 - fade(1545, 1620, y))
        elif key == "TR_Smile":
            p.y += (
                7 * f * math.exp(-(((abs(x) - 53) / 42) ** 2) - ((y - 1590) / 38) ** 2)
            )
        else:
            local = f * math.exp(-(((abs(x) - 69) / 28) ** 2) - ((y - 1664) / 42) ** 2)
            if key == ("TR_Blink_L" if x > 0 else "TR_Blink_R"):
                p.y -= (y - 1664) * 0.08 * local
            p.x += 1.6 * local * ((key == "TR_Look_Left") - (key == "TR_Look_Right"))
            p.y += 1.6 * local * ((key == "TR_Look_Up") - (key == "TR_Look_Down"))
        return p

    pose_keys(obj, names, move)


def eyes_and_brows(eyes, brows, atlas, offset):
    # The old left rim has a four-way junction. Project the insert's points
    # onto its four corners and triangulate in the plane, not along that rim.
    mesh = eyes.data
    names = list(mesh.shape_keys.key_blocks.keys())[1:]
    eyes.shape_key_clear()
    panel = Part("Head")
    for sign, _ in SIDES:
        pts = np.array([(v.co.x, v.co.z) for v in mesh.vertices if v.co.x * sign > 0])
        pts = (pts - pts.min(0)) / np.ptp(pts, axis=0)
        corners = [(0, 0), (1, 0), (1, 1), (0, 1)]
        anchors = {
            int(np.argmin(np.linalg.norm(pts - c, axis=1))): np.array(c)
            for c in corners
        }
        assert len(anchors) == 4
        points = [Vector(anchors.get(i, 0.04 + 0.92 * uv)) for i, uv in enumerate(pts)]
        vertices, _, faces, *_ = delaunay_2d_cdt(points, [], [], 0, 1e-6)
        start = len(panel.points)
        panel.points.extend(
            (
                sign * (61 if offset else 69) + (u - 0.5) * 21,
                1664 + offset + (w - 0.5) * 48,
                151.7 if offset else 151,
            )
            for u, w in vertices
        )
        for face in faces:
            panel.face([start + i for i in face], "eye")
    panel.finish(eyes, atlas)

    def eye_move(key, _, p):
        if key == ("TR_Blink_L" if p.x > 0 else "TR_Blink_R"):
            p.y = 1661 + offset + (p.y - 1664 - offset) * 0.074
        p.x += 8 * ((key == "TR_Look_Left") - (key == "TR_Look_Right"))
        p.y += 6 * ((key == "TR_Look_Up") - (key == "TR_Look_Down"))
        return p

    pose_keys(eyes, names, eye_move)
    for key in brows.data.shape_keys.key_blocks:
        for point in key.data:
            x, y, _ = xyz(point.co)
            point.co = native(
                (
                    math.copysign((61 if offset else 69) + (abs(x) - 56) * 0.91, x),
                    1698 + offset + y - 1619 - (abs(x) - 56) * 0.1,
                    151,
                )
            )
    for point, v in zip(brows.data.shape_keys.key_blocks[0].data, brows.data.vertices):
        v.co = point.co
    paint(brows, atlas, ["brow"] * len(brows.data.polygons))


def extra(rig, name):
    obj = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = rig
    obj.modifiers.new("Follow Head", "ARMATURE").object = rig
    return obj


def nose(rig, atlas, offset):
    part = Part("Head")
    part.ridge(
        [
            (-3, 1631, 148),
            (3, 1631, 148),
            (12, 1605, 149),
            (0, 1601, 149),
            (-12, 1605, 149),
        ],
        (0, 1608, 163),
        ["skin", "nose", "nostril", "nostril", "nose"],
    )
    part.points = [(x, y + offset, z) for x, y, z in part.points]
    part.finish(extra(rig, "Face - bridge"), atlas)


def mouth(rig, atlas, offset):
    part = Part("Head")
    mouth = extra(rig, "Mouth - angular speech")
    for u in (-1, -0.72, -0.38, 0, 0.38, 0.72, 1):
        y = 1581 - 2 * abs(u)
        part.points.extend(
            [(32 * u, y + v * (1 - 0.52 * abs(u)), 151.3) for v in (-2.4, -1.9, 2.1)]
        )
    for i in range(6):
        for j, tone in enumerate(("rose", "inner")):
            a = 3 * i + j
            part.face([a, a + 3, a + 4, a + 1], tone)
    for sign, _ in SIDES:
        part.slab(
            [
                (sign * x, y, 150.1)
                for x, y in [
                    (1, 1594),
                    (14, 1593),
                    (28, 1587),
                    (28, 1584),
                    (12, 1588),
                    (1, 1589),
                ]
            ],
            (0, 0, 0.6),
            "stache",
        )
    part.points = [(x, y + offset, z) for x, y, z in part.points]
    part.finish(mouth, atlas)

    def move(key, i, p):
        u = abs(p.x) / 32
        if key == "TR_Smile":
            p.y += 10 * u * u - 1
            p.x *= 1.15
        elif i < 21:
            p.y -= 2 + (18, 14, 0)[i % 3] * (1 - 0.89 * u * u)
        else:
            p.y -= 1
        return p

    pose_keys(mouth, ["TR_Jaw_Open", "TR_Smile"], move)


def hair(rig, obj, atlas):
    # Recess the source crown under a few broad locks. Keep the original
    # ear cutouts and the hairline where the two supplied surfaces meet.
    for vertex in obj.data.vertices:
        x, y, z = xyz(vertex.co)
        f = fade(1640, 1840, y)
        h = y + 83 - 138 * f
        h = max(h, 1630 + 87 * fade(90, 173, z)) if z > 90 and abs(x) < 116 else h
        vertex.co = native(
            (
                max(-161, min(161, x * (1 - 0.30 * f))),
                h,
                max(-181, min(166, z * (1 - 0.31 * f))),
            )
        )
    obj.data.update()
    bpy.context.view_layer.objects.active = obj
    low = obj.modifiers.new("Reduce recessed scalp", "DECIMATE")
    low.ratio = 0.016
    low.use_collapse_triangulate = True
    bpy.ops.object.modifier_move_to_index(modifier=low.name, index=0)
    bpy.ops.object.modifier_apply(modifier=low.name)
    obj.vertex_groups.clear()
    obj.vertex_groups.new(name="Head").add(
        list(range(len(obj.data.vertices))), 1, "REPLACE"
    )
    paint(obj, atlas, ["root"] * len(obj.data.polygons))

    p = Part("Head")
    p.loft(
        [
            (1654, 0, -39, 149, 116, 0),
            (1755, -2, -14, 169, 173, 0),
            (1844, -6, -7, 142, 152, 0),
            (1899, 0, -9, 85, 77, 0),
        ],
        ["root", "hair", "lock"],
    )
    p.loft(
        [
            (1520, 0, -103, 94, 40, 0),
            (1553, 0, -97, 138, 63, 0),
            (1698, 0, -97, 153, 70, 0),
        ],
        "nape",
    )
    # Deliberately asymmetric from the front: a long left rake, a central
    # pointed part and a shorter lock overlapping the right temple.
    for contour, crest, shade in (
        (
            [
                (-24, 1898, 65),
                (-114, 1907, 25),
                (-279, 1849, 113),
                (-202, 1797, 144),
                (-65, 1811, 145),
            ],
            (-135, 1864, 172),
            "lock",
        ),
        (
            [
                (9, 1883, 130),
                (-141, 1843, 153),
                (-223, 1806, 141),
                (-297, 1723, 189),
                (-188, 1737, 210),
                (-80, 1799, 187),
            ],
            (-153, 1801, 229),
            "fringe",
        ),
        (
            [
                (-23, 1852, 112),
                (-128, 1813, 110),
                (-182, 1733, 96),
                (-147, 1580, 90),
                (-102, 1700, 154),
            ],
            (-150, 1732, 181),
            "lock",
        ),
        (
            [
                (-40, 1879, 151),
                (-116, 1814, 189),
                (-211, 1653, 225),
                (-110, 1678, 219),
                (-22, 1738, 197),
                (23, 1819, 148),
            ],
            (-76, 1773, 239),
            "fringe",
        ),
        (
            [
                (-73, 1844, 167),
                (18, 1683, 211),
                (81, 1763, 193),
                (108, 1877, 107),
                (25, 1911, 94),
            ],
            (7, 1816, 229),
            "hair",
        ),
        (
            [
                (46, 1846, 150),
                (72, 1747, 163),
                (118, 1681, 184),
                (181, 1773, 118),
                (143, 1855, 72),
            ],
            (114, 1789, 188),
            "lock",
        ),
        (
            [
                (108, 1842, 80),
                (137, 1701, 145),
                (151, 1608, 98),
                (178, 1710, 71),
                (187, 1796, 43),
            ],
            (165, 1765, 133),
            "hair",
        ),
        (
            [(-178, 1849, 80), (-239, 1917, 33), (-101, 1885, 40), (-24, 1833, 94)],
            (-148, 1871, 123),
            "fringe",
        ),
        (
            [
                (-156, 1861, 94),
                (-109, 1937, 66),
                (-29, 1914, 111),
                (8, 1875, 148),
                (-60, 1845, 162),
            ],
            (-92, 1896, 169),
            "ridge",
        ),
        (
            [(-100, 1947, 67), (12, 1926, 12), (68, 1889, 75), (-14, 1857, 163)],
            (-30, 1916, 132),
            "hair",
        ),
        (
            [
                (-18, 1877, 122),
                (51, 1920, 54),
                (193, 1939, 55),
                (143, 1867, 99),
                (76, 1857, 157),
            ],
            (106, 1901, 158),
            "fringe",
        ),
        (
            [(87, 1874, 40), (144, 1902, 5), (237, 1843, -29), (159, 1806, 30)],
            (164, 1851, 82),
            "hair",
        ),
    ):
        p.ridge(contour, crest, [shade, "lock", "root", "hair", "fringe", "hair"])

    # Stagger the nape, middle and crown rows. End the side locks behind
    # the ear pads, leaving a real gap for the top of the band.
    for layer, (top, bottom, width, r, count) in enumerate(
        [(1728, 1499, 68, 194, 8), (1825, 1594, 78, 209, 7), (1902, 1706, 81, 194, 6)]
    ):
        for i in range(count):
            t = (i / (count - 1) - 0.5) * 2.62 + 0.045 * math.sin(3 * i + layer)
            out = np.array([math.sin(t), 0, -math.cos(t)])
            side = np.array([math.cos(t), 0, math.sin(t)])

            def point(u, h, radius, out=out, side=side):
                return out * radius + side * u + [0, h, 0]

            mid = (top + bottom) / 2
            boundary = [
                point(-width * 0.45, top, 134),
                point(width * 0.5, top - 7, 134),
                point(width, mid + 21, r - 17),
                point(24 - 11 * i % 46, bottom + 19 * (i % 3), r + 14),
                point(-width, mid - 1, r - 14),
            ]
            p.ridge(
                boundary,
                point(6, mid + 20, r + 40),
                ["hair", "fringe", "lock", "nape", "hair"],
            )
    for s, _ in SIDES:
        p.ridge(
            [
                (s * 115, 1713, 151),
                (s * 119, 1669, 150),
                (s * 146, 1574, 111),
                (s * 157, 1658, 68),
                (s * 161, 1755, 73),
            ],
            (s * 147, 1682, 149),
            ["hair", "root", "lock", "hair"],
        )
        p.ridge(
            [
                (s * 129, 1732, 77),
                (s * 158, 1662, 51),
                (s * 186, 1742, 11),
                (s * 172, 1811, 61),
            ],
            (s * 176, 1751, 96),
            ["root", "lock", "hair", "nape"],
        )
        p.ridge(
            [
                (s * 71, 1900, -55),
                (s * 147, 1847, -66),
                (s * 249, 1861, -156),
                (s * 135, 1770, -158),
                (s * 52, 1830, -163),
            ],
            (s * 117, 1861, -167),
            ["fringe", "hair", "lock", "nape"],
        )
    p.finish(extra(rig, "Hair - swept locks"), atlas)


def headset(shell, cushion, atlas):
    hard, soft = Part("Head"), Part("Head")
    # X-axis sections; inset cushion well, fabric lip, dark driver and stepped shell.
    for s, _ in SIDES:

        def cup(x, h, d, s=s):
            return [
                (s * x, 1635 + u * h + 0.08 * v * d, -5 + v * d - 0.08 * u * h)
                for u, v in OUTLINE
            ]

        soft.join(
            [
                cup(150, 52, 39),
                cup(142, 56, 45),
                cup(143, 76, 61),
                cup(153, 87, 70),
                cup(181, 87, 70),
                cup(190, 80, 65),
            ],
            ["inside", "pad", "hinge", "pad", "inside"],
        )
        hard.join(
            [
                cup(185, 84, 65),
                cup(199, 87, 69),
                cup(228, 84, 66),
                cup(246, 68, 52),
                cup(248, 64, 49),
            ],
            ["hinge", "inset", "rim", "shell"],
        )
        hard.slab(
            [
                (s * 177, 1702, -38),
                (s * 216, 1702, -38),
                (s * 220, 1751, -38),
                (s * 182, 1751, -38),
            ],
            (0, 0, 70),
            "hinge",
        )
    arch = [
        (-201, 1738),
        (-192, 1800),
        (-157, 1862),
        (-95, 1903),
        (-40, 1916),
        (40, 1916),
        (95, 1903),
        (157, 1862),
        (192, 1800),
        (201, 1738),
    ]

    def band(offset, width):
        rings = []
        for x, y in arch:
            a = math.atan2(x, y - 1710)
            rings.append(
                [
                    (x + u * math.sin(a), y + u * math.cos(a), -9 + v * width)
                    for u, v in [
                        (offset[0], -1),
                        (offset[1], -1),
                        (offset[1], 1),
                        (offset[0], 1),
                    ]
                ]
            )
        return rings

    hard.join(
        band((-7, 16), 38),
        ["shell", "band", "shell", "rim", "shell", "rim", "shell", "band", "shell"],
    )
    soft.join(band((-21, -7), 33), "pad")
    hard.finish(shell, atlas)
    soft.finish(cushion, atlas)


def body_weights(_, y, __):
    hips = 1 - fade(951, 1040, y)
    chest = fade(1040, 1170, y)
    return {"Hips": hips, "Spine": 1 - hips - chest, "Chest": chest}


def hoodie(obj, cords, atlas):
    torso = Part(body_weights)
    torso.loft(
        [
            (887, 0, 0, 216, 136, 0),
            (927, 0, 0, 220, 139, 0),
            (938, 0, 1, 238, 151, 0),
            (976, 0, 3, 239, 153, 0),
            (1047, 0, 2, 220, 147, 0),
            (1123, 0, 1, 205, 141, 0),
            (1230, 0, 0, 198, 139, 0),
            (1335, 0, 0, 196, 136, 0),
            (1394, 0, 0, 182, 117, 0),
            (1423, 0, 0, 134, 101, 0),
        ],
        [
            "hem",
            "seam",
            "fold",
            "cotton",
            "cotton",
            "cotton",
            "cotton",
            "cotton",
            "fold",
        ],
    )
    # Raised trapezoidal pouch, with the two diagonal welts stepped in whole pixels.
    torso.slab(
        [(-175, 966, 134), (175, 966, 134), (112, 1130, 134), (-112, 1130, 134)],
        (0, 0, 31),
        "pouch",
        "seam",
    )
    for i in range(6):
        x = 171 - i * 12
        y = 970 + i * 25
        for s in (-1, 1):
            torso.slab(
                [
                    (s * (x - 17), y, 162),
                    (s * x, y, 162),
                    (s * x, y + 25, 162),
                    (s * (x - 17), y + 25, 162),
                ],
                (0, 0, 6),
                "welt",
                "fold",
            )
    torso.slab(
        [(-113, 1119, 162), (113, 1119, 162), (113, 1134, 162), (-113, 1134, 162)],
        (0, 0, 6),
        "welt",
    )
    torso.loft(
        [
            (1150, 0, -136, 46, 16, 0),
            (1215, 0, -153, 114, 45, 0),
            (1331, 0, -154, 159, 79, 0),
            (1458, 0, -106, 179, 94, 0),
            (1494, 0, -82, 153, 80, 0),
        ],
        ["hem", "cotton", "sleeve", "fold"],
    )
    edge = [
        (0, 1402, 162),
        (99, 1441, 122),
        (170, 1464, 61),
        (187, 1471, -46),
        (122, 1470, -155),
        (0, 1470, -178),
        (-122, 1470, -155),
        (-187, 1471, -46),
        (-170, 1464, 61),
        (-99, 1441, 122),
    ]
    torso.join(
        [
            [(x * k, y + dy, z * k) for x, y, z in edge]
            for k, dy in [
                (0.72, -105),
                (0.90, -61),
                (0.94, -31),
                (1.06, -10),
                (1, 32),
                (0.83, 36),
                (0.67, -75),
            ]
        ],
        ["hem", "cotton", "seam", "fold", "sleeve", "lining"],
        caps=False,
    )
    # Close the visible V below the neck without putting a flat lid across the hood.
    torso.slab(
        [
            (-98, 1428, 112),
            (0, 1382, 148),
            (98, 1428, 112),
            (74, 1418, 51),
            (-74, 1418, 51),
        ],
        (0, -15, 0),
        "lining",
    )
    torso.finish(obj, atlas)
    strings = Part("Chest")
    for s, _ in SIDES:
        strings.loft(
            [
                (1227, s * 64, 158, 10, 5, 0),
                (1246, s * 64, 158, 10, 5, 0),
                (1250, s * 64, 158, 14, 7, 0),
                (1273, s * 63, 158, 14, 7, 0),
                (1276, s * 63, 158, 12, 5, 0),
                (1436, s * 52, 144, 12, 5, 0),
            ],
            ["cord", "stop", "stop", "stop", "cord"],
        )
    strings.finish(cords, atlas)


def sleeves(rig, atlas):
    for sign, side in SIDES:

        def weights(x, _, __, side=side):
            cap = fade(121, 276, abs(x))
            elbow = fade(356, 480, abs(x))
            return {
                "Shoulder" + side: 1 - cap,
                "UpperArm" + side: cap * (1 - elbow),
                "LowerArm" + side: cap * elbow,
            }

        part = Part(weights)
        rows = [
            (117, 73, 70),
            (164, 94, 95),
            (209, 98, 103),
            (249, 97, 104),
            (320, 95, 104),
            (366, 97, 102),
            (395, 98, 101),
            (420, 97, 101),
            (448, 97, 102),
            (480, 100, 102),
            (533, 99, 100),
            (550, 94, 92),
            (554, 72, 65),
            (609, 69, 62),
            (618, 63, 57),
        ]
        part.join(
            [
                [
                    (
                        sign * (x + u * ry * 0.128),
                        1361 - x * 0.128 + u * ry,
                        rz * v - 7 * math.sin(x * 0.005),
                    )
                    for u, v in OUTLINE
                ]
                for x, ry, rz in rows
            ],
            [
                "cotton",
                "cotton",
                "sleeve",
                "cotton",
                "cotton",
                "sleeve",
                "sleeve",
                "sleeve",
                "cotton",
                "cotton",
                "fold",
                "seam",
                "hem",
                "seam",
            ],
        )
        part.finish(extra(rig, "Hoodie - sleeve" + side), atlas)


def trousers(obj, atlas):
    def weight(x, y, _):
        side = ".L" if x > 0 else ".R"
        hips = fade(762, 867, y)
        shin = 1 - fade(427, 589, y)
        return {
            "Hips": hips,
            "UpperLeg" + side: 1 - hips - shin,
            "LowerLeg" + side: shin,
        }

    p = Part(weight)
    p.loft(
        [
            (809, 0, 0, 158, 87, 0),
            (852, 0, 0, 194, 112, 0),
            (908, 0, 0, 193, 112, 0),
            (922, 0, 0, 190, 109, 0),
        ],
        ["canvas", "olive", "gusset"],
    )
    for s, _ in SIDES:
        rows = [
            (157, 235, -25, 127, 124, 15),
            (180, 236, -19, 140, 138, 17),
            (224, 237, -11, 166, 160, 20),
            (268, 234, -11, 158, 145, 8),
            (337, 212, -20, 138, 132, -9),
            (415, 189, -8, 132, 123, -7),
            (473, 184, -3, 131, 128, 15),
            (519, 171, 1, 127, 125, -7),
            (562, 162, 0, 128, 128, 2),
            (620, 151, 0, 124, 123, -1),
            (753, 120, 0, 117, 119, -4),
            (804, 108, 0, 111, 114, 0),
            (886, 100, 0, 100, 112, 0),
        ]
        p.loft(
            [(y, s * x, z, w, d, s * tilt) for y, x, z, w, d, tilt in rows],
            [
                "cuff",
                "canvas",
                "moss",
                "olive",
                "olive",
                "canvas",
                "olive",
                "moss",
                "olive",
                "olive",
                "olive",
                "canvas",
            ],
        )

        # The pocket's back edge sits inside the thigh at every section.
        def pocket_row(h, offset, depth, half, s=s):
            c = 241 + (740 - h) * 0.24
            return [
                (s * (c + offset + depth * u), h + u * 7, 40 + half * v - 16 * u)
                for u, v in OUTLINE
            ]

        p.join(
            [
                pocket_row(*r)
                for r in [
                    (522, 16, 32, 71),
                    (533, 19, 37, 76),
                    (682, 12, 35, 77),
                    (727, 10, 35, 79),
                ]
            ],
            ["gusset", "moss", "canvas"],
        )
        p.join(
            [
                pocket_row(*r)
                for r in [
                    (674, 21, 40, 79),
                    (681, 23, 41, 82),
                    (736, 17, 39, 81),
                    (743, 14, 32, 79),
                ]
            ],
            ["gusset", "khaki", "stitch"],
        )
        p.slab(
            [
                (s * x, y, -108)
                for x, y in [(58, 794), (173, 777), (185, 822), (59, 836)]
            ],
            (0, 0, -16),
            "canvas",
            "gusset",
        )
    p.finish(obj, atlas)


def sneakers(objects, atlas):
    def shoe_weight(x, _, z):
        side = ".L" if x > 0 else ".R"
        toe = fade(122, 219, z)
        return {"Foot" + side: 1 - toe, "Toes" + side: toe}

    sole, upper, collar, laces = (Part(shoe_weight) for _ in range(4))
    for sign, _ in SIDES:

        def foot(x, y, z, sign=sign):
            return (
                sign * (235 + 0.966 * x + 0.259 * (z + 55)),
                y,
                -55 + 0.966 * (z + 55) - 0.259 * x,
            )

        def section(h, w, front, back):
            return [
                foot(
                    u * w,
                    h,
                    front
                    if v == 1
                    else back
                    if v == -1
                    else (front - 43 if v > 0 else back + 40),
                )
                for u, v in OUTLINE
            ]

        sole.join(
            [
                section(*r)
                for r in [
                    (6, 103, 234, -151),
                    (16, 112, 244, -155),
                    (58, 112, 244, -155),
                    (66, 109, 239, -152),
                ]
            ],
            ["sole", "rubber", "edge"],
        )
        for x in (-64, 0, 64):
            for z in (-110, -41, 26, 94, 161, 206):
                sole.slab(
                    [foot(x + u * 24, 6, z + v * 19) for u, v in OUTLINE],
                    (0, -6, 0),
                    "tread",
                )

        def cross(z, height, width):
            return [
                foot(u * width, 63 + (v + 1) * 0.5 * (height - 63), z)
                for u, v in OUTLINE
            ]

        upper.join(
            [
                cross(*r)
                for r in [
                    (-148, 137, 87),
                    (-121, 168, 97),
                    (-52, 175, 99),
                    (15, 173, 99),
                    (61, 164, 101),
                    (130, 132, 104),
                    (179, 115, 104),
                    (207, 109, 94),
                    (231, 83, 76),
                ]
            ],
            ["heel", "suede", "suede", "suede", "suede", "toe", "toe", "toe"],
        )
        collar.join(
            [
                section(*r)
                for r in [
                    (131, 100, 29, -151),
                    (168, 102, 25, -150),
                    (189, 96, 20, -142),
                    (196, 86, 11, -127),
                ]
            ],
            ["heel", "collar", "tongue"],
        )
        for s in (-1, 1):
            for u, role in ((19, "strap"), (72, "heel")):
                upper.slab(
                    [
                        foot(s * 99, h, u + v)
                        for h, v in [(66, 0), (66, 37), (140, 3), (151, -35)]
                    ],
                    (sign * s * 7, 0, -s * 2),
                    role,
                )
        laces.slab(
            [
                foot(x, h, z)
                for x, h, z in [
                    (-58, 117, 163),
                    (58, 117, 163),
                    (57, 175, 45),
                    (-57, 175, 45),
                ]
            ],
            (0, 8, 0),
            "tongue",
        )
        for z, h in [(91, 171), (127, 152), (158, 135)]:
            laces.slab(
                [
                    foot(x, h + dy, z + dz)
                    for x, dy, dz in [
                        (-64, 0, -11),
                        (64, 0, -11),
                        (64, -10, 12),
                        (-64, -10, 12),
                    ]
                ],
                (0, 11, 3),
                "lace",
                "toe",
            )
    for part, role in zip(
        (sole, upper, collar, laces),
        ("warm rubber sole", "taupe suede", "darker collar", "ecru laces"),
    ):
        part.finish(objects["Sneakers - " + role], atlas)


def tint(obj, linear):
    mat = obj.data.materials[0]
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    base = nodes.get("Principled BSDF").inputs["Base Color"]
    source = base.links[0].from_socket
    multiply = nodes.new("ShaderNodeMixRGB")
    multiply.blend_type = "MULTIPLY"
    multiply.inputs[0].default_value = 1.0
    multiply.inputs[2].default_value = (*linear, 1.0)
    links.new(source, multiply.inputs[1])
    links.new(multiply.outputs[0], base)


def detailed(parts):
    """Use the original surfaces and the fit of the second Godot portrait."""
    for name, obj in parts.items():
        if name.startswith(("Hair -", "Supplied headphones -")):
            for vertex in obj.data.vertices:
                vertex.co.z += 0.021
            obj.data.update()
        if name.startswith("Hoodie"):
            # The cotton and the drawstrings share the same upper seam.
            obj.vertex_groups.clear()
            for v in obj.data.vertices:
                x, y, h = v.co
                side = ".L" if x > 0 else ".R"
                x = abs(x)
                rise = max(0, h - 1.28)
                collar = (1 - fade(0.161, 0.234, x)) * (
                    0.43 + 0.075 * fade(0.08, 0.16, -y)
                )
                v.co.z -= collar * rise**2 / (rise + 0.047)
                if h < 1.175:
                    assign(obj, v.index, body_weights(0, h * 1000, 0))
                    continue
                elbow = fade(0.354, 0.466, x)
                cap = (
                    fade(0.149, 0.296, x)
                    * fade(1.145, 1.243, h)
                    * (1 - fade(1.395, 1.45, h))
                )
                if x >= 0.285:
                    cap = 1.0
                shoulder = (1 - cap) * fade(0.099, 0.211, x) * fade(1.178, 1.262, h)
                assign(
                    obj,
                    v.index,
                    {
                        "Chest": 1 - cap - shoulder,
                        "Shoulder" + side: shoulder,
                        "UpperArm" + side: cap * (1 - elbow),
                        "LowerArm" + side: cap * elbow,
                    },
                )
            obj.data.update()
    # Keep the supplied pixels, UVs, roughness and tangent-space detail.
    for name, factor in TINTS.items():
        tint(parts[name], factor)


def prepare(retro, offset):
    if digest(SOURCE) != MASTER or digest(SOURCE.with_suffix(".glb")) != GLB:
        raise ValueError("Expected the unmodified Expressions master and neutral GLB.")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    rig = next(o for o in scene.objects if o.type == "ARMATURE")
    parts = {o.name: o for o in scene.objects if o.type == "MESH"}
    assert len(parts) == 13 and len(rig.data.bones) == 22
    assert all(o.matrix_world.is_identity for o in [rig, *parts.values()])
    for obj in list(scene.objects):
        if obj.type not in ("MESH", "ARMATURE"):
            bpy.data.objects.remove(obj, do_unlink=True)
    parents = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
    channels = {
        k.name
        for obj in parts.values()
        if obj.data.shape_keys
        for k in list(obj.data.shape_keys.key_blocks)[1:]
    }
    assert len(channels) == 12
    rig.animation_data_clear()
    for bone in rig.pose.bones:
        bone.matrix_basis.identity()
    joint_layout(rig, retro)
    assert parents == {
        b.name: b.parent.name if b.parent else None for b in rig.data.bones
    }
    atlas = pigment()
    reshape_body(parts["Body - warm tan skin"], atlas, offset)
    eyes_and_brows(
        parts["Eyes - dark brown"], parts["Face - expression brows"], atlas, offset
    )
    nose(rig, atlas, offset)
    if retro:
        hair(rig, parts["Hair - chestnut facets"], atlas)
        headset(
            parts["Supplied headphones - ivory shell"],
            parts["Supplied headphones - woven cushions"],
            atlas,
        )
        hoodie(
            parts["Hoodie - charcoal cotton"], parts["Hoodie cords - warm ecru"], atlas
        )
        sleeves(rig, atlas)
        trousers(parts["Cargos - olive woven canvas"], atlas)
        sneakers(parts, atlas)
    else:
        detailed(parts)
    for obj in parts.values():
        if obj.data.has_custom_normals and (
            retro or obj.name.startswith(("Body -", "Eyes -"))
        ):
            bpy.context.view_layer.objects.active = obj
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        for key in list(obj.keys()):
            if key in ("source", "fitting"):
                del obj[key]
    bpy.data.orphans_purge(do_recursive=True)
    bpy.context.view_layer.update()
    return rig, atlas, channels


def export(rig, folder, stem, channels, retro):
    rig.name = rig.data.name = stem + " - humanoid"
    rig["edition"] = stem
    rig["source"] = "Urban Beat / Expressions"
    rig["contract"] = (
        "TrickRoom Godot stage, 12 morph controls, canonical direct parents"
    )
    bpy.context.view_layer.update()
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        assert len(obj.modifiers) == 1 and obj.modifiers[0].object == rig
        for vertex in obj.data.vertices:
            weights = [g.weight for g in vertex.groups if g.weight > 0]
            assert 1 <= len(weights) <= 4 and abs(sum(weights) - 1) < 0.00001
        if obj.data.shape_keys:
            basis, *targets = obj.data.shape_keys.key_blocks
            for key in targets:
                assert key.relative_key == basis and key.value == 0
                assert any(
                    (a.co - b.co).length > 1e-6 for a, b in zip(basis.data, key.data)
                )
    model = folder / (stem + ".glb")
    editable = model.with_suffix(".blend")
    bpy.ops.wm.save_as_mainfile(filepath=str(editable), copy=True, relative_remap=False)
    result = bpy.ops.export_scene.gltf(
        filepath=str(model),
        export_format="GLB",
        export_yup=True,
        export_animations=False,
        export_lights=False,
        export_cameras=False,
        export_influence_nb=4,
        export_all_influences=False,
        export_tangents=not retro,
        export_attributes=False,
        export_morph=True,
        export_morph_normal=True,
        export_extras=True,
    )
    assert result == {"FINISHED"}
    data = model.read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20 : 20 + length])
    assert not doc.get("extensionsUsed") and len(doc["images"]) == (1 if retro else 7)
    assert len(doc["skins"]) == 1 and len(doc["skins"][0]["joints"]) == 22
    assert {
        n for m in doc["meshes"] for n in m.get("extras", {}).get("targetNames", [])
    } == channels
    # Only the pixel atlas uses nearest sampling. Preserve all PBR map bindings.
    atlas = next(
        i
        for i, im in enumerate(doc["images"])
        if im["name"] == "Zanark - matte pixel atlas"
    )
    textures, remap = [], []
    for texture in doc["textures"]:
        if texture["source"] == atlas:
            sampler = doc["samplers"][texture["sampler"]]
            assert sampler["magFilter"] == 9728
            sampler["minFilter"] = 9728
        if texture not in textures:
            textures.append(texture)
        remap.append(textures.index(texture))
    doc["textures"] = textures
    for mat in doc["materials"]:
        pbr = mat["pbrMetallicRoughness"]
        # Blender can export the linked bitmap but omit its MixRGB multiplier.
        if not retro and mat["name"] in TINTS:
            pbr["baseColorFactor"] = [*TINTS[mat["name"]], 1.0]
        for info in (
            pbr["baseColorTexture"],
            pbr.get("metallicRoughnessTexture"),
            mat.get("normalTexture"),
        ):
            if info is not None:
                info["index"] = remap[info["index"]]
    if not retro:
        assert TINTS.keys() <= {m["name"] for m in doc["materials"]}
    encoded = json.dumps(doc, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    binary_chunk = data[20 + length :]
    model.write_bytes(
        struct.pack(
            "<4sIIII",
            b"glTF",
            2,
            20 + len(encoded) + len(binary_chunk),
            len(encoded),
            0x4E4F534A,
        )
        + encoded
        + binary_chunk
    )
    return {
        "name": stem,
        "master": digest(editable),
        "sha256": digest(model),
        "bytes": model.stat().st_size,
        "accessorElements": sum(a["count"] for a in doc["accessors"]),
        "triangles": sum(
            doc["accessors"][p["indices"]]["count"] // 3
            for m in doc["meshes"]
            for p in m["primitives"]
        ),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--retro", action="store_true", help="Use the separate hand-faceted wardrobe"
    )
    parser.add_argument(
        "--output", required=True, type=Path, help="New directory inside .local"
    )
    args = parser.parse_args()
    output = args.output.resolve()
    if not output.is_relative_to((ROOT / ".local").resolve()) or output.exists():
        raise ValueError(
            "Choose a new local directory; do not replace a prior edition."
        )
    offset = 0 if args.retro else -62
    stem = "TrickRoomModelZanark-Retro" if args.retro else "TrickRoomModelZanark"
    armature, image, names = prepare(args.retro, offset)
    output.mkdir(parents=True)
    editions = [export(armature, output, stem, names, args.retro)]
    mouth(armature, image, offset)
    editions.append(export(armature, output, stem + "-Mouth", names, args.retro))
    assert digest(SOURCE) == MASTER and digest(SOURCE.with_suffix(".glb")) == GLB
    receipt = {
        "blender": bpy.app.version_string,
        "source": MASTER,
        "originalGLB": GLB,
        "editions": editions,
    }
    (output / "authoring.json").write_text(
        json.dumps(receipt, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(receipt))
