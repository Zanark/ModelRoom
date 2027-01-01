"""Build Chibi Cat, or dress a separate copy of the installed cat as Zanark."""

import argparse
import hashlib
import json
import math
import struct
from itertools import pairwise
from pathlib import Path

import bpy
from chibi_atlas import create_atlas, uv
from chibi_crayon import coat, create_crayon
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".local" / "trickroom-zanark" / "TrickRoomModelZanark-Mouth.blend"
MASTER = "a9c5a7766257d5bc434b2cec6402e2e40611645d19d56a5722d205c959c8458f"
GLB = "1fbcb7b000a4bd694128eb0f9c4b9a07b3d893807e11aecf60d369a5cafc7cc1"
STEM = "Chibi-Cat"
CAT = ROOT / ".local" / "chibi-cat" / (STEM + ".blend")
ZANARK = "TrickRoomModelZanark-Chibi"
CRAYON = ROOT / ".local" / "trickroom-zanark-chibi" / (ZANARK + ".blend")
INK = ZANARK + "-Ink"
SIDES = ((1, ".L"), (-1, ".R"))
TAU = math.tau


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def native(p):
    # Drawing space is in mm, front +Z and up +Y. Blender is in m, up +Z.
    return Vector((p[0], -p[2], p[1])) / 1000


def fade(low, high, x):
    t = min(1, max(0, (x - low) / (high - low)))
    return t * t * (3 - 2 * t)


def curve(rows, steps=3, loop=False):
    """Sample a Catmull-Rom centerline with the same parameter for its radii."""
    samples = []
    for i in range(len(rows) if loop else len(rows) - 1):
        a = rows[i - 1] if loop or i else rows[0]
        b, c = rows[i], rows[(i + 1) % len(rows)]
        d = rows[(i + 2) % len(rows)] if loop or i + 2 < len(rows) else c
        for k in range(steps):
            t = k / steps
            samples.append(
                tuple(
                    y
                    + 0.5
                    * t
                    * (
                        (z - x)
                        + t
                        * ((2 * x - 5 * y + 4 * z - w) + t * (-x + 3 * y - 3 * z + w))
                    )
                    for x, y, z, w in zip(a, b, c, d, strict=True)
                )
            )
    if not loop:
        samples.append(rows[-1])
    return samples


class Part:
    """A single skinned surface. Disconnected islands share a material and rig."""

    def __init__(self, name, weights, stroke=0, glow=0.18):
        self.name, self.weights, self.stroke, self.glow = name, weights, stroke, glow
        self.points, self.uvs, self.faces, self.keys = [], [], [], {}

    def point(self, pos, paint, targets=None):
        idx = len(self.points)
        self.points.append(tuple(pos))
        color = paint(*pos) if callable(paint) else paint
        self.uvs.append(uv(color) if isinstance(color, str) else color)
        for key, end in (targets or {}).items():
            self.keys.setdefault(key, {})[idx] = native(end)
        return idx

    def join(self, rows, closed=True, caps=True, flip=False, loop=False):
        if flip:
            rows = [row[::-1] for row in rows]
        n = len(rows[0])
        if loop:
            rows = [*rows, rows[0]]
        for lower, upper in pairwise(rows):
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                self.faces.append((lower[j], lower[k], upper[k], upper[j]))
        if caps and not loop:
            self.faces.extend([rows[0][::-1], rows[-1]])

    def ribbon(self, rows, flip=False):
        self.join(rows, closed=False, caps=False, flip=flip)

    def loft(self, rows, paint, sides=32, steps=3, power=2):
        # Sections are height, center X/Z, width/depth radii.
        if rows[-1][0] < rows[0][0]:
            rows = rows[::-1]
        rings = []
        for h, cx, cz, rx, rz in curve(rows, steps):
            ring = []
            for j in range(sides):
                a = j * TAU / sides
                u = math.sin(a)
                v = math.copysign(
                    max(0, 1 - abs(u) ** power) ** (1 / power), math.cos(a)
                )
                ring.append(
                    self.point((cx + u * max(0.5, rx), h, cz + v * max(0.5, rz)), paint)
                )
            rings.append(ring)
        self.join(rings)

    def oval(self, center, scale, paint, sides=24, rows=12):
        x, y, z = center
        rx, ry, rz = scale
        self.loft(
            [
                (y + ry * math.sin(a), x, z, rx * math.cos(a), rz * math.cos(a))
                for a in (math.pi * (i / rows - 0.5) for i in range(rows + 1))
            ],
            paint,
            sides,
            1,
        )

    def tube(self, controls, paint, sides=10, steps=3, loop=False, front=(0, 0, 1)):
        path = curve(controls, steps, loop)
        centers = [Vector(p[:3]) for p in path]
        rings = []
        for i, (_, _, _, width, depth) in enumerate(path):
            before = centers[i - 1] if loop or i else centers[0]
            after = (
                centers[(i + 1) % len(path)]
                if loop or i + 1 < len(path)
                else centers[i]
            )
            tangent = (after - before).normalized()
            side = tangent.cross(Vector(front)).normalized()
            normal = side.cross(tangent)
            ring = []
            for j in range(sides):
                angle = j * TAU / sides
                p = (
                    centers[i]
                    + side * (max(0.4, width) * math.sin(angle))
                    + normal * (max(0.4, depth) * math.cos(angle))
                )
                ring.append(self.point(p, paint))
            rings.append(ring)
        self.join(rings, loop=loop)

    def badge(self, outline, center, layers, steps=2):
        # Concentric bevels in the front plane, ordered from back to front.
        x, y, z = center
        edge = curve(outline, steps, True)
        if sum(a * d - b * c for (a, b), (c, d) in zip(edge, edge[1:] + edge[:1])) < 0:
            edge.reverse()
        self.join(
            [
                [
                    self.point((x + scale * u, y + scale * v, z + depth), color)
                    for u, v in edge
                ]
                for scale, depth, color in layers
            ]
        )

    def finish(self, rig, image, obj):
        mesh = bpy.data.meshes.new(self.name)
        obj.data = mesh
        obj.name = self.name
        obj.vertex_groups.clear()
        obj.modifiers[0].name = "Chibi skin"
        obj.animation_data_clear()
        for key in list(obj.keys()):
            del obj[key]
        coords = [native(p) for p in self.points]
        count = len(coords)
        mesh.from_pydata(coords, [], self.faces)
        mesh.update()
        if self.stroke:
            # An inside-out shell gives a portable ink silhouette. Back-face
            # culling keeps it off the front, including in the native stage.
            contour = [v.co + v.normal * (self.stroke / 1000) for v in mesh.vertices]
            reverse = [tuple(i + count for i in reversed(f)) for f in self.faces]
            mesh.clear_geometry()
            mesh.from_pydata(coords + contour, [], self.faces + reverse)
            self.uvs.extend([uv("line")] * count)
        assert not mesh.validate(), self.name
        mesh.update()
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        layer = mesh.uv_layers.new()
        coordinates = []
        for face in mesh.polygons:
            corners = [self.uvs[i] for i in face.vertices]
            # Do not interpolate across unrelated swatches at a color boundary.
            flat = next((color for color in corners if color[1] < 0.125), None)
            for corner in corners:
                coordinates.extend(flat or corner)
        layer.data.foreach_set("uv", coordinates)
        if isinstance(self.weights, str):
            obj.vertex_groups.new(name=self.weights).add(
                list(range(len(mesh.vertices))), 1, "REPLACE"
            )
        else:
            for i, pos in enumerate(self.points):
                weights = self.weights(*pos)
                assert 1 <= len(weights) <= 4 and abs(sum(weights.values()) - 1) < 1e-6
                for bone, value in weights.items():
                    if value > 1e-7:
                        group = obj.vertex_groups.get(bone) or obj.vertex_groups.new(
                            name=bone
                        )
                        group.add(
                            [i, i + count] if self.stroke else [i], value, "REPLACE"
                        )
        if self.keys:
            obj.shape_key_add(name="Basis")
            for name, edits in self.keys.items():
                key = obj.shape_key_add(name=name, from_mix=False)
                for i, p in edits.items():
                    key.data[i].co = p
                    if self.stroke:
                        key.data[i + count].co = contour[i] + (p - coords[i])
        mat = bpy.data.materials.new(self.name)
        mat.use_nodes = True
        mat.use_backface_culling = True
        nodes = mat.node_tree.nodes
        shader = nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = 0.94
        sample = nodes.new("ShaderNodeTexImage")
        sample.image = image
        mat.node_tree.links.new(sample.outputs["Color"], shader.inputs["Base Color"])
        if self.glow:
            mat.node_tree.links.new(
                sample.outputs["Color"], shader.inputs["Emission Color"]
            )
            shader.inputs["Emission Strength"].default_value = self.glow
        mesh.materials.append(mat)
        assert obj.parent == rig and obj.modifiers[0].object == rig


def refit(rig):
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    bones = rig.data.edit_bones

    def chain(names, points):
        for name, a, b in zip(names, points[:-1], points[1:], strict=True):
            bones[name].head = native(a)
            bones[name].tail = native(b)

    chain(
        ["Hips", "Spine", "Chest", "Neck", "Head"],
        [(0, h, 0) for h in (486, 601, 706, 877, 992, 1560)],
    )
    for sign, suffix in SIDES:
        chain(
            [name + suffix for name in ("Shoulder", "UpperArm", "LowerArm", "Hand")],
            [
                (sign * x, y, z)
                for x, y, z in [
                    (80, 788, 0),
                    (216, 788, 0),
                    (408, 781, -18),
                    (642, 769, -8),
                    (762, 766, -6),
                ]
            ],
        )
        chain(
            [name + suffix for name in ("UpperLeg", "LowerLeg", "Foot", "Toes")],
            [
                (sign * x, y, z)
                for x, y, z in [
                    (122, 486, 0),
                    (143, 278, 24),
                    (147, 104, -22),
                    (163, 53, 108),
                    (170, 52, 170),
                ]
            ],
        )
    bpy.ops.object.mode_set(mode="OBJECT")


CHEEKS = [
    (954, 0, 87, 30, 66),
    (965, 0, 79, 165, 161),
    (985, 0, 65, 276, 235),
    (1018, 0, 54, 349, 279),
    (1069, 0, 44, 389, 307),
    (1142, 0, 30, 412, 332),
    (1238, 0, 18, 423, 348),
    (1340, 0, 8, 418, 351),
    (1445, 0, 4, 405, 335),
    (1540, 0, 0, 375, 304),
    (1650, 0, -12, 292, 244),
    (1710, 0, -14, 150, 125),
    (1733, 0, -14, 6, 7),
]
FACE_ROWS = curve(CHEEKS, 4)


def surface(x, y):
    for lower, upper in pairwise(FACE_ROWS):
        if y <= upper[0]:
            t = (y - lower[0]) / (upper[0] - lower[0])
            z, rx, rz = (a + t * (b - a) for a, b in zip(lower[2:], upper[2:]))
            return z + rz * max(0, 1 - abs(x / rx) ** 3.2) ** (1 / 3.2)
    raise ValueError("Outside the facial surface")


def jaw(y):
    return 24 * (1 - fade(988, 1134, y))


def look(name):
    return (
        (name == "TR_Look_Left") - (name == "TR_Look_Right"),
        (name == "TR_Look_Up") - (name == "TR_Look_Down"),
    )


def cheeks(channels):
    part = Part("Face - peach and cream", "Head", 3.3, 0.24)
    part.loft(
        CHEEKS, lambda x, y, z: uv("face", x, y) if z > 10 else "skin", 88, 4, 3.2
    )
    for i, (x, y, z) in enumerate(part.points):
        front = fade(12, 220, z)
        if not front:
            continue
        eye = front * math.exp(-(((abs(x) - 185) / 90) ** 2) - ((y - 1202) / 85) ** 2)
        for name in channels:
            dx, dy = look(name)
            if name == "TR_Jaw_Open":
                dy = -jaw(y) * front
            elif name == "TR_Smile":
                dy = (
                    12
                    * front
                    * math.exp(-(((abs(x) - 164) / 90) ** 2) - ((y - 1093) / 71) ** 2)
                )
            elif name == ("TR_Blink_L" if x > 0 else "TR_Blink_R"):
                dy = -(y - 1200) * eye * 0.12
            else:
                dx *= 3 * eye
                dy *= 3 * eye
            if abs(dx) + abs(dy) > 0.01:
                part.keys.setdefault(name, {})[i] = native((x + dx, y + dy, z))
    return part


def expression_eyes():
    eyes = Part("Eyes - candied amber", "Head", glow=0.47)
    brows = Part("Brows - chestnut", "Head", glow=0.18)
    for sign, side in SIDES:
        blink = "TR_Blink_" + side[-1]

        def eye(u, y, gap, color, shut, move=0, sign=sign, blink=blink):
            x = sign * (175 + u * 100)
            line = 1193 + 25 * (1 - u * u) - 3 * u
            # Compress into the opaque lash, not through the skin. The rim
            # follows gaze too, so a held glance cannot expose a closed iris.
            closed = (x, line + shut, surface(x, line + shut) + gap)
            targets = {blink: closed}
            flex = max(0, 1 - u**4)
            for name in ("TR_Look_Left", "TR_Look_Right", "TR_Look_Up", "TR_Look_Down"):
                dx, dy = look(name)
                px, py = x + dx * 22 * flex, y + dy * (8 + 5 * move * flex)
                targets[name] = (px, py, surface(px, py) + gap)
            return eyes.point((x, y, surface(x, y) + gap), color, targets)

        iris, lid, gleam = [], [], []
        for j in range(45):
            u = j / 22 - 1
            top = 1244 + 29 * (1 - u * u) - u * 5
            bottom = 1132 + 95 * abs(u) ** 3.6
            for k in range(21):
                if not j:
                    iris.append([])
                v = k / 20
                y = bottom + (top - bottom) * v
                color = uv("iris", sign * 100 * u, y - 1205)
                iris[k].append(
                    eye(u, y, 5.5, color, (v - 0.5) * 0.4, 1 - (2 * v - 1) ** 4)
                )
            thickness = 5 + 16 * (1 - u * u) ** 0.6 + 4 * u
            lid.append(
                [
                    eye(u, top + dy, 10, "lash", -0.4 * thickness + dy)
                    for dy in (-2, thickness)
                ]
            )
            if -0.75 < u < 0.48:
                gleam.append(
                    [
                        eye(
                            u,
                            top + thickness * v,
                            11.5,
                            "lash_light",
                            thickness * (v - 0.4),
                        )
                        for v in (0.68, 0.83)
                    ]
                )
        eyes.ribbon(iris, sign < 0)
        for strip in (lid, gleam):
            eyes.ribbon(strip, sign > 0)
        for start, end, lift in [(0.78, 1.22, 14), (0.63, 0.95, 37)]:
            flick = []
            for j in range(9):
                t = j / 8
                u = start + (end - start) * t
                top = 1244 + 29 * (1 - start * start) - start * 5
                flick.append(
                    [
                        eye(
                            u,
                            top + lift * t**2 + h,
                            10.6,
                            "lash",
                            lift * t * 0.81 + h - 6,
                        )
                        for h in (2, 2 + 14 * (1 - t) + 0.3)
                    ]
                )
            eyes.ribbon(flick, sign > 0)
        rows = []
        for k in range(23):
            t = k / 22
            x = sign * (104 + 133 * t)
            row = []
            for edge in (-1, 1):
                y = (
                    1381
                    + 17 * math.sin(t * math.pi)
                    - 11 * t
                    + edge * (0.5 + 6 * math.sin(math.pi * t) ** 0.7)
                )
                targets = {}
                for action, dy in [("Up", 33 - 11 * t), ("Down", -48 + 28 * t)]:
                    targets["TR_Brow_" + action + "_" + side[-1]] = (
                        x,
                        y + dy,
                        surface(x, y + dy) + 6,
                    )
                row.append(brows.point((x, y, surface(x, y) + 6), "brow", targets))
            rows.append(row)
        brows.ribbon(rows, sign > 0)
    return eyes, brows


def smile():
    part = Part("Mouth - kitten smile", "Head", glow=0.27)
    for layer, color in enumerate(("mouth", "tongue", "inside", "mouth")):
        line = []
        for j in range(41):
            u = j / 20 - 1
            f = 0.06 + 0.94 * max(0, 1 - u * u) ** 0.65
            base = 1085 + 4.5 * math.cos(TAU * u) + 3 * u**4
            row = []
            for i in (layer, layer + 1):
                x = u * 47
                y = base + (i - 2) * 1.85 * f
                mouth_y = 1089 + 6 * u * u + (-61, -56, -35 - 19 * u * u, 1, 6)[i] * f
                smile_y = y + 14 * u * u - 2
                row.append(
                    part.point(
                        (x, y, surface(x, y) + 5),
                        color,
                        {
                            "TR_Jaw_Open": (
                                x,
                                mouth_y,
                                surface(x, mouth_y + jaw(mouth_y)) + 7,
                            ),
                            "TR_Smile": (
                                x * 1.25,
                                smile_y,
                                surface(x * 1.25, smile_y) + 5,
                            ),
                        },
                    )
                )
            line.append(row)
        part.ribbon(line, True)
    return part


def locks():
    cap = Part("Hair - marmalade bob", "Head", 4.8)
    fringe = Part("Hair - swept fringe", "Head", 3.5, 0.24)

    def color(x, y, z):
        return uv("hair", x, y)

    # The bob wraps under the nape but leaves the full face open. Its front
    # edge is covered by individually curved, tapered locks.
    rings = []
    for i in range(-2, 27):
        row = []
        for j in range(100):
            a = j * TAU / 100 - math.pi
            edge = (
                1583 - 130 * fade(0.21, 0.86, abs(a)) - 455 * fade(0.73, 1.14, abs(a))
            )
            edge += (18 * math.cos(9 * a) + 11 * math.sin(13 * a)) * fade(
                1, 1.42, abs(a)
            )
            h = edge + (1844 - edge) * math.sin(max(0, i) / 26 * math.pi / 2)
            radius = math.sqrt(max(0.0002, 1 - (max(0, h - 1368) / 476) ** 2))
            radius *= 0.76 if i == -2 else 0.93 if i == -1 else 1
            radius *= 1 - 0.105 * (1 - fade(960, 1150, h))
            radius *= 1 + 0.024 * math.sin(11 * a + 0.0017 * h) * (
                1 - fade(1085, 1590, h)
            )
            x = 491 * radius * math.sin(a)
            z = 447 * radius * math.cos(a) - 25
            h += 98 if i == -2 else 14 if i == -1 else 0
            row.append(cap.point((x, h, z), uv("nape", x, h)))
        rings.append(row)
    cap.join(rings, caps=False)
    cap.faces.append(rings[-1])
    cap.tube(
        [
            (0, 1813, 48, 12, 11),
            (-9, 1870, 44, 17, 16),
            (31, 1924, 39, 29, 22),
            (96, 1933, 27, 24, 15),
            (145, 1906, 11, 1, 1),
        ],
        color,
        16,
        6,
    )
    for sign, _ in SIDES:

        def lock(rows, sign=sign):
            fringe.loft([(h, sign * x, z, w, d) for h, x, z, w, d in rows], color, 32)

        lock(
            [
                (1620, 315, 94, 34, 55),
                (1496, 403, 141, 69, 96),
                (1290, 458, 127, 65, 99),
                (1199, 507, 115, 40, 62),
                (1179, 548, 102, 2, 3),
            ]
        )
        lock(
            [
                (1580, 327, 145, 64, 63),
                (1425, 392, 218, 97, 90),
                (1288, 414, 236, 94, 102),
                (1130, 416, 232, 105, 106),
                (1022, 382, 251, 90, 83),
                (964, 309, 274, 52, 54),
                (945, 246, 288, 2, 3),
            ]
        )
        lock(
            [
                (1360, 405, 187, 68, 90),
                (1190, 439, 196, 82, 106),
                (1067, 480, 200, 48, 60),
                (1036, 514, 180, 1, 1),
            ]
        )
        lock(
            [
                (1443, 361, 222, 49, 54),
                (1290, 372, 284, 45, 64),
                (1161, 365, 296, 46, 63),
                (1062, 333, 300, 33, 43),
                (1001, 274, 312, 1, 2),
            ]
        )
        lock(
            [
                (1798, 114, 116, 60, 57),
                (1735, 180, 212, 97, 73),
                (1634, 255, 265, 129, 88),
                (1527, 306, 285, 124, 91),
                (1425, 352, 294, 107, 83),
                (1336, 431, 254, 65, 52),
                (1301, 506, 237, 1, 1),
            ]
        )
        lock(
            [
                (1770, 103, 159, 71, 55),
                (1694, 161, 264, 95, 75),
                (1594, 206, 321, 89, 73),
                (1509, 243, 341, 68, 62),
                (1424, 285, 346, 38, 37),
                (1376, 341, 339, 1, 1),
            ]
        )
    for rows in [
        [
            (1752, -101, 194, 54, 48),
            (1633, -137, 307, 82, 81),
            (1534, -141, 359, 62, 52),
            (1447, -127, 384, 43, 29),
            (1375, -84, 402, 1, 2),
        ],
        [
            (1758, 72, 187, 49, 65),
            (1645, 96, 302, 76, 82),
            (1529, 125, 368, 61, 52),
            (1421, 117, 394, 40, 31),
            (1357, 75, 402, 1, 2),
        ],
        [
            (1805, -45, 128, 46, 53),
            (1745, -48, 235, 125, 74),
            (1648, -39, 312, 158, 94),
            (1547, -29, 366, 144, 81),
            (1430, -9, 394, 92, 63),
            (1356, 11, 407, 47, 32),
            (1314, 22, 417, 1, 2),
        ],
    ]:
        fringe.loft(rows, color, 42, 4)
    return cap, fringe


def ears():
    ears = Part("Ears - toasted tips", "Head", 4.7, 0.24)
    for s, _ in SIDES:
        outline = [
            (s * (x - 379), y - 1710)
            for x, y in [
                (176, 1724),
                (264, 1828),
                (399, 1940),
                (465, 1989),
                (492, 1984),
                (512, 1913),
                (521, 1766),
                (507, 1628),
                (462, 1496),
                (348, 1549),
            ]
        ]

        def tip(x, y, z):
            return uv("ear_tip", abs(x), y)

        ears.badge(
            outline,
            (379 * s, 1710, 22),
            [
                (0.65, -180, tip),
                (0.87, -121, tip),
                (1, -45, tip),
                (0.994, 24, tip),
                (0.945, 66, tip),
                (0.754, 79, tip),
                (0.739, 78, "toast"),
                (0.715, 68, "inner_ear"),
                (0.58, 48, "inner_ear"),
            ],
            4,
        )
        tufts = [
            (s * (x - 407), y - 1733)
            for x, y in [
                (324, 1664),
                (347, 1746),
                (377, 1774),
                (388, 1753),
                (416, 1822),
                (443, 1841),
                (450, 1782),
                (477, 1788),
                (465, 1732),
                (481, 1736),
                (475, 1691),
                (440, 1602),
                (390, 1584),
            ]
        ]
        ears.badge(
            tufts,
            (407 * s, 1733, 94),
            [
                (0.88, -25, "fluff"),
                (1, 18, "fluff"),
                (0.88, 32, "cream"),
                (0.44, 56, "white"),
            ],
        )
    ears.points = [
        (
            x,
            y,
            z * (1 - 0.7 * fade(1700, 2010, y))
            - 52 * fade(1650, 2000, y)
            - 0.16 * (abs(x) - 390),
        )
        for x, y, z in ears.points
    ]
    return ears


def specs():
    glasses = Part("Glasses - butterscotch wire", "Head", 1.8, 0.13)
    for sign, _ in SIDES:

        def ring(a, r, sign=sign):
            x = 176 * sign + 153 * math.cos(a)
            return (x, 1203 + 151 * math.sin(a), 402 - 0.00034 * x * x, r, r)

        glasses.tube([ring(i * TAU / 72, 5.8) for i in range(72)], "frame", 10, 1, True)
        for start, end in [(0.49, 1.28), (3.48, 4.36)]:
            shine = []
            for i in range(17):
                x, y, z, _, _ = ring(start + (end - start) * i / 16, 1)
                radius = 0.5 + 1.9 * math.sin(i * math.pi / 16)
                shine.append((x, y, z + 5, radius, radius))
            glasses.tube(shine, "gold", 8, 1)
        glasses.oval((sign * 334, 1214, 364), (14, 8, 7), "rim", 16, 8)
        glasses.tube(
            [
                (sign * 333, 1214, 362, 6, 6),
                (sign * 367, 1225, 339, 7, 6),
                (sign * 408, 1241, 208, 8, 7),
                (sign * 410, 1235, 92, 7, 7),
            ],
            "frame",
            10,
            3,
            front=(0, 1, 0),
        )
    glasses.tube(
        [
            (-24, 1215, 401, 5, 5),
            (-14, 1225, 403, 5, 5),
            (0, 1228, 405, 5, 5),
            (14, 1225, 403, 5, 5),
            (24, 1215, 401, 5, 5),
        ],
        "rim",
    )
    return glasses


def pin():
    part = Part("Barrette - glazed berry star", "Head", 2.6, 0.23)
    points = []
    for i in range(10):
        a = 0.5 * math.pi + i * math.pi / 5 + 0.31
        r = 59 if i % 2 == 0 else 35
        points.append((math.cos(a) * r, math.sin(a) * r))
    part.badge(
        points,
        (-314, 1493, 386),
        [
            (0.82, -50, "wine"),
            (1, -18, "wine"),
            (1, 0, "red"),
            (0.88, 8, "red"),
            (0.57, 12, "coral"),
        ],
        4,
    )
    part.oval((-314, 1493, 402), (15, 15, 7), "light", 16, 8)
    part.oval((-334, 1514, 395), (6, 5, 3), "cream", 12, 6)
    return part


def torso_weights(x, y, z):
    hips = 1 - fade(500, 609, y)
    chest = fade(616, 740, y)
    return {"Hips": hips, "Spine": 1 - hips - chest, "Chest": chest}


def hoodie():
    body = Part("Hoodie - sunshine fox embroidery", torso_weights, 4, 0.23)
    body.loft(
        [
            (311, 0, 0, 250, 158),
            (320, 0, 0, 273, 173),
            (341, 0, 0, 280, 177),
            (366, 0, 0, 282, 180),
            (385, 0, 0, 297, 193),
            (412, 0, 0, 298, 196),
            (513, 0, 0, 274, 188),
            (665, 0, 0, 231, 174),
            (767, 0, 0, 226, 169),
            (812, 0, 0, 208, 149),
            (855, 0, 0, 153, 122),
            (872, 0, 0, 110, 102),
        ],
        lambda x, y, z: uv("chest", x, y) if z > 0 else "honey",
        56,
        3,
        2.45,
    )
    body.loft(
        [
            (338, 0, 0, 280, 177),
            (342, 0, 0, 283, 180),
            (350, 0, 0, 283, 180),
            (352, 0, 0, 279, 177),
        ],
        "cuff",
        56,
        1,
        2.45,
    )
    hood = Part("Hood - buttercream lining", "Chest", 3.3, 0.23)
    hood.oval((0, 768, -138), (238, 143, 133), "honey", 42, 18)
    rim = []
    for i in range(56):
        a = i * TAU / 56
        rim.append(
            (204 * math.sin(a), 854 - 50 * math.cos(a), 178 * math.cos(a) - 23, 36, 41)
        )
    hood.tube(rim, "lemon", 14, 1, True, (0, 1, 0))
    hood.loft(
        [
            (809, 0, 0, 150, 130),
            (851, 0, 0, 170, 144),
            (889, 0, 0, 134, 119),
            (916, 0, 0, 105, 98),
        ],
        "cream",
        46,
    )
    hood.loft(
        [(884, 0, 0, 96, 93), (946, 0, 0, 103, 98), (1024, 0, 0, 117, 109)], "skin"
    )
    return body, hood


def ribbon_and_bell():
    collar = Part("Collar - cranberry and gold", "Chest", 2.9, 0.23)
    collar.loft(
        [
            (835, 0, 17, 143, 139),
            (849, 0, 23, 153, 146),
            (885, 0, 20, 152, 140),
            (897, 0, 15, 136, 127),
        ],
        "red",
        44,
    )
    for sign, _ in SIDES:
        collar.tube(
            [
                (sign * 115, 810, 157, 8, 8),
                (sign * 120, 764, 171, 8, 8),
                (sign * 119, 709, 175, 7, 7),
                (sign * 132, 661, 181, 7, 7),
            ],
            "cream",
            10,
        )
        collar.oval((sign * 132, 651, 182), (12, 17, 12), "brass", 14, 8)
    collar.tube(
        [(0, 859, 169, 10, 8), (0, 828, 192, 10, 8), (0, 803, 196, 8, 7)], "brass"
    )
    collar.oval((0, 766, 207), (57, 56, 22), "gold", 36, 14)
    ring = [
        (51 * math.cos(i * TAU / 44), 766 + 51 * math.sin(i * TAU / 44), 218, 5, 4)
        for i in range(44)
    ]
    collar.tube(ring, "brass", 8, 1, True)
    collar.oval((0, 753, 228), (22, 16, 3), "toast", 20, 9)
    for x, y in [(-26, 773), (-10, 788), (10, 788), (26, 773)]:
        collar.oval((x, y, 226), (7, 9, 4), "toast", 12, 6)
    return collar


def sleeve_weights(x, y, z):
    side = ".L" if x > 0 else ".R"
    x = abs(x)
    shoulder = 1 - fade(151, 289, x)
    elbow = fade(332, 479, x)
    return {
        "Shoulder" + side: shoulder,
        "UpperArm" + side: 1 - shoulder - elbow,
        "LowerArm" + side: elbow,
    }


def sleeves():
    sleeves = Part("Sleeves - oversized honey knit", sleeve_weights, 4.1, 0.22)
    cuffs = Part("Cuffs - ribbed paw prints", sleeve_weights, 2.5, 0.2)
    hands = Part(
        "Paws - soft mittens",
        lambda x, y, z: {"Hand.L" if x > 0 else "Hand.R": 1},
        2.6,
        0.35,
    )
    for s, _ in SIDES:

        def section(part, rows, color, s=s):
            part.tube([(s * x, y, z, r, r * 0.94) for x, y, z, r in rows], color, 28)

        section(
            sleeves,
            [
                (131, 783, 0, 57),
                (178, 781, 0, 93),
                (252, 777, -4, 108),
                (348, 771, -10, 116),
                (416, 766, -16, 122),
                (505, 755, -13, 137),
                (549, 759, -11, 134),
                (567, 763, -10, 117),
                (583, 768, -9, 111),
            ],
            "lemon",
        )
        section(
            cuffs,
            [
                (551, 765, -10, 109),
                (563, 766, -9, 121),
                (628, 769, -8, 118),
                (641, 770, -8, 108),
            ],
            "honey",
        )
        for start in (569, 622):
            section(
                cuffs,
                [
                    (start, 767, -9, 117),
                    (start + 3, 767, -9, 122),
                    (start + 7, 767, -9, 117),
                ],
                "cuff",
            )
        for j in range(16):
            a = j * TAU / 16
            y, z = 117 * math.sin(a), 110 * math.cos(a)
            cuffs.tube(
                [(s * x, 768 + y, z - 9, 2, 2) for x in (579, 614)], "lemon", 6, 1
            )
        cuffs.oval((s * 501, 744, 121), (23, 23, 4), "cuff", 20, 8)
        for x, y, z in [
            (475, 770, 116),
            (495, 786, 114),
            (516, 783, 114),
            (530, 763, 113),
        ]:
            cuffs.oval((s * x, y, z), (8, 10, 6), "cuff", 14, 7)
        hands.oval((s * 686, 769, -8), (86, 61, 54), "vanilla", 24, 12)
        for i in (-1, 0, 1):
            hands.oval(
                (s * (734 - abs(i) * 9), 769 + i * 33, 0), (37, 24, 33), "white", 16, 9
            )
        hands.oval((s * 710, 727, 17), (30, 22, 30), "vanilla", 16, 9)
    return sleeves, cuffs, hands


def leggings():
    def legs(x, y, z):
        side = ".L" if x > 0 else ".R"
        pelvis = fade(425, 495, y)
        shin = 1 - fade(223, 336, y)
        return {
            "Hips": pelvis,
            "UpperLeg" + side: 1 - pelvis - shin,
            "LowerLeg" + side: shin,
        }

    pants = Part("Pants - vanilla fleece", legs, 3, 0.26)
    slippers = Part(
        "Slippers - toffee and cream",
        lambda x, y, z: {"Foot.L" if x > 0 else "Foot.R": 1},
        3,
        0.22,
    )
    for s, _ in SIDES:

        def sections(obj, rows, color, s=s):
            obj.loft([(y, x * s, z, w, d) for y, x, z, w, d in rows], color, 32, 2)

        sections(
            pants,
            [
                (80, 146, -15, 57, 61),
                (144, 145, -10, 70, 65),
                (217, 144, 5, 78, 74),
                (283, 139, 7, 87, 81),
                (385, 126, 2, 95, 95),
                (446, 119, 0, 96, 97),
                (502, 97, 0, 87, 82),
            ],
            "vanilla",
        )
        for y, w in [(184, 80), (204, 82)]:
            sections(
                pants,
                [
                    (y - 2, 144, 0, w - 4, w - 10),
                    (y, 144, 0, w, w - 4),
                    (y + 8, 144, 0, w, w - 4),
                    (y + 10, 144, 0, w - 5, w - 11),
                ],
                "honey",
            )
        sections(
            slippers,
            [
                (7, 155, 34, 80, 112),
                (21, 155, 35, 94, 128),
                (55, 155, 34, 95, 125),
                (88, 153, 30, 87, 107),
                (113, 149, -3, 81, 74),
                (140, 147, -13, 76, 68),
            ],
            "boot",
        )
        sections(
            slippers,
            [
                (3, 155, 34, 83, 116),
                (9, 155, 34, 96, 130),
                (25, 155, 34, 97, 132),
                (32, 155, 34, 91, 124),
            ],
            "sole",
        )
        slippers.oval((s * 157, 60, 109), (78, 49, 58), "cream", 28, 11)
        sections(
            slippers,
            [
                (113, 148, -9, 79, 73),
                (123, 148, -9, 89, 82),
                (153, 148, -9, 88, 80),
                (161, 148, -9, 74, 69),
            ],
            "honey",
        )
        slippers.oval((s * 151, 134, 74), (17, 16, 8), "cream", 16, 8)
    return pants, slippers


def brush_tail():
    part = Part("Tail - dipped fox brush", "Hips", 4, 0.24)
    part.tube(
        [
            (5, 469, -138, 54, 51),
            (102, 413, -259, 76, 72),
            (247, 401, -335, 112, 106),
            (375, 465, -350, 139, 121),
            (429, 580, -365, 116, 100),
            (428, 679, -363, 77, 71),
            (380, 748, -337, 48, 39),
            (358, 809, -317, 1, 1),
        ],
        lambda x, y, z: "cream" if y > 620 + 20 * math.cos(x * 0.052) else "copper",
        36,
        5,
    )
    return part


def open_copy():
    if digest(SOURCE) != MASTER or digest(SOURCE.with_suffix(".glb")) != GLB:
        raise ValueError(
            "Use the original detailed speaking edition, not an edited download."
        )
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE), load_ui=False, use_scripts=False)
    (rig,) = (o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    parts = {o.name: o for o in bpy.context.scene.objects if o.type == "MESH"}
    assert len(parts) == 15 and all(
        obj.matrix_world.is_identity for obj in [rig, *parts.values()]
    )
    parents = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
    assert len(parents) == 22 and parents["Hips"] == "Root"
    keys = {
        name: list(obj.data.shape_keys.key_blocks.keys())[1:]
        for name, obj in parts.items()
        if obj.data.shape_keys
    }
    rig.animation_data_clear()
    for bone in rig.pose.bones:
        bone.matrix_basis.identity()
    refit(rig)
    assert parents == {
        b.name: b.parent.name if b.parent else None for b in rig.data.bones
    }
    rig.name = rig.data.name = STEM + " - humanoid"
    rig["edition"] = STEM
    rig["source"] = SOURCE.stem
    rig["contract"] = "Profile 1 - 22 joints, 12 face controls; tail follows Hips"
    image = create_atlas(bpy)
    eyes, brows = expression_eyes()
    cap, fringe = locks()
    body, hood = hoodie()
    knit, cuffs, paws = sleeves()
    trousers, shoes = leggings()
    replacements = {
        "Body - warm tan skin": cheeks(keys["Body - warm tan skin"]),
        "Eyes - dark brown": eyes,
        "Face - expression brows": brows,
        "Mouth - angular speech": smile(),
        "Hair - chestnut facets": cap,
        "Supplied headphones - ivory shell": ears(),
        "Supplied headphones - woven cushions": specs(),
        "Face - bridge": pin(),
        "Hoodie - charcoal cotton": body,
        "Hoodie cords - warm ecru": ribbon_and_bell(),
        "Cargos - olive woven canvas": trousers,
        "Sneakers - warm rubber sole": shoes,
    }
    assert set(replacements) <= parts.keys()
    for name, part in replacements.items():
        obj = parts.pop(name)
        assert set(part.keys) == set(keys.get(name, [])), name
        part.finish(rig, image, obj)
    for obj in parts.values():
        bpy.data.objects.remove(obj, do_unlink=True)
    for part in (fringe, hood, knit, cuffs, paws, brush_tail()):
        obj = bpy.data.objects.new(part.name, bpy.data.meshes.new("Empty"))
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = rig
        obj.modifiers.new("Chibi skin", "ARMATURE").object = rig
        part.finish(rig, image, obj)
    bpy.data.orphans_purge(do_recursive=True)
    bpy.context.view_layer.update()
    return parents, keys


def dress_up(name, x, y, z):
    """Map the original ten fitted surfaces to the cat's bind landmarks."""
    a = abs(x)
    s = math.copysign(1, x)
    if name.startswith(("Hair -", "Supplied headphones -")):
        # Share the same warp across the band, pads and hair cutouts.
        width = 2.60 * min(a, 150) + 1.49 * max(0, a - 150)
        height = 985 + 2.0 * (y - 1470)
        height += 108 * fade(65, 170, z) * (1 - fade(1640, 1840, y))
        depth = 2.25 * z + 27 if z < 150 else 364.5 + 1.06 * (z - 150)
        if z < -150:
            depth = -310.5 + 1.41 * (z + 150)
        return (s * width, height, depth)
    if name.startswith("Hoodie"):
        sleeve = fade(177, 299, a) * fade(1110, 1195, y)
        width = a * (1.22 - 0.14 * fade(1050, 1285, y))
        if sleeve:
            along = (
                216 + (a - 204) * 192 / 206 if a < 410 else 408 + (a - 410) * 226 / 179
            )
            width += sleeve * (along - width)
        drop = fade(205, 588, a)
        torso_y = 788 + 0.81 * (y - 1290)
        arm_y = 788 - 19 * drop + (y - 1290) * (1.11 + 0.32 * drop)
        depth = (z - 25) * 1.06
        if name.startswith("Hoodie cords"):
            depth -= 22 * (1 - fade(1265, 1338, y))
        return (
            s * width,
            torso_y + sleeve * (arm_y - torso_y),
            depth + sleeve * (z * (1.23 + 0.36 * drop) - 9 - depth),
        )
    if name.startswith("Cargos"):
        if y < 510:
            height = 278 + (y - 510) * 0.46
        else:
            height = 278 + (y - 510) * 0.61
        return (
            x * (0.81 + 0.22 * fade(410, 826, y)),
            height,
            z * 0.90 + 11 * fade(242, 488, y),
        )
    if name.startswith("Sneakers"):
        return s * (153 + (a - 231) * 1.02), 0.78 * y, 0.76 * z + 7
    raise ValueError(name)


def dot_eyes():
    eyes = Part("Eyes - black dots", "Head", glow=0)
    for sign, side in SIDES:
        rings = []
        for radius, depth in [
            (61, -2),
            (65, 1.5),
            (64, 5),
            (57, 10),
            (44, 14),
            (27, 17),
            (10, 18),
        ]:
            ring = []
            for j in range(56):
                angle = j * TAU / 56
                x = sign * 181 + radius * math.cos(angle)
                y = 1208 + radius * math.sin(angle)
                shut = (
                    1208 + (y - 1208) * 0.072 + 7 * (1 - ((x - sign * 181) / 65) ** 2)
                )
                targets = {
                    "TR_Blink_" + side[-1]: (
                        x,
                        shut,
                        surface(x, shut) + 2 + depth * 0.14,
                    )
                }
                for name in (
                    "TR_Look_Left",
                    "TR_Look_Right",
                    "TR_Look_Up",
                    "TR_Look_Down",
                ):
                    dx, dy = look(name)
                    px, py = x + dx * 23, y + dy * 17
                    targets[name] = (px, py, surface(px, py) + depth)
                ring.append(eyes.point((x, y, surface(x, y) + depth), "ink", targets))
            rings.append(ring)
        eyes.join(rings, caps=False)
        eyes.faces.append(rings[-1])
    return eyes


def zanark_copy():
    receipt = json.loads(CAT.with_name("authoring.json").read_text(encoding="utf-8"))
    (cat,) = receipt["editions"]
    if (
        cat["name"] != STEM
        or digest(CAT) != cat["master"]
        or digest(CAT.with_suffix(".glb")) != cat["sha256"]
        or receipt["source"] != MASTER
        or digest(SOURCE) != MASTER
        or digest(SOURCE.with_suffix(".glb")) != GLB
    ):
        raise ValueError("Use the unedited cat and detailed speaking master.")
    bpy.ops.wm.open_mainfile(filepath=str(CAT), load_ui=False, use_scripts=False)
    (rig,) = (o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    parents = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
    rig.name = rig.data.name = ZANARK + " - humanoid"
    rig["edition"] = ZANARK
    rig["source"] = STEM
    rig["wardrobe"] = SOURCE.stem
    rig["contract"] = "Profile 1 - 22 joints, 12 face controls"
    image = create_crayon(bpy)
    keys = {}
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            continue
        if not obj.name.startswith(("Face -", "Brows -", "Paws -")):
            bpy.data.objects.remove(obj, do_unlink=True)
            continue
        if obj.name.startswith("Paws"):
            obj.name = "Hands - warm tan mittens"
        else:
            blocks = obj.data.shape_keys.key_blocks
            keys[obj.name] = list(blocks.keys())[1:]
            if obj.name.startswith("Face"):
                obj.name = "Face - Zanark"
            if obj.name.startswith("Brows"):
                for key in blocks:
                    for i, v in enumerate(key.data):
                        t = (abs(v.co.x) * 1000 - 104) / 133
                        v.co.x = math.copysign(0.129 + 0.101 * t, v.co.x)
                        v.co.z += (
                            -27
                            - 12 * math.sin(t * math.pi)
                            + (i % 2 - 0.5) * 4 * math.sin(t * math.pi)
                        ) / 1000
                        v.co.y = -(surface(v.co.x * 1000, v.co.z * 1000) + 6) / 1000
            for v, point in zip(obj.data.vertices, blocks[0].data, strict=True):
                v.co = point.co
        obj.data.name = obj.name
    neck = Part(
        "Neck - warm tan",
        lambda x, y, z: {"Chest": 1 - fade(802, 889, y), "Neck": fade(802, 889, y)},
        2,
        0.1,
    )
    neck.loft(
        [
            (726, 0, 0, 103, 91),
            (852, 0, 0, 104, 96),
            (969, 0, 0, 111, 94),
            (1056, 0, 0, 129, 106),
        ],
        "skin",
    )
    dots = dot_eyes()
    keys[dots.name] = list(dots.keys)
    for part in (neck, dots):
        obj = bpy.data.objects.new(part.name, bpy.data.meshes.new("Empty"))
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = rig
        obj.modifiers.new("Chibi skin", "ARMATURE").object = rig
        part.finish(rig, image, obj)
    with bpy.data.libraries.load(str(SOURCE), link=False) as (src, local):
        local.objects = [
            name
            for name in src.objects
            if name.startswith(
                ("Hair -", "Supplied headphones -", "Hoodie", "Cargos -", "Sneakers -")
            )
        ]
    assert len(local.objects) == 10
    for obj in local.objects:
        assert obj.matrix_world.is_identity and len(obj.modifiers) == 1
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = rig
        obj.modifiers[0].object = rig
        for vertex in obj.data.vertices:
            x, z, y = vertex.co * 1000
            vertex.co = native(dress_up(obj.name, x, y, -z))
        obj.data.update()
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            coat(bpy, obj, image)
    bpy.data.orphans_purge(do_recursive=True)
    # Appending rather than linking can still leave an empty library ID.
    for library in list(bpy.data.libraries):
        if (
            not library.users_id
            and Path(bpy.path.abspath(library.filepath)).resolve() == SOURCE
        ):
            bpy.data.libraries.remove(library)
    bpy.context.view_layer.update()
    return parents, keys


def ink_copy():
    from chibi_ink import illustrate

    receipt = json.loads(CRAYON.with_name("authoring.json").read_text(encoding="utf-8"))
    (crayon,) = receipt["editions"]
    if (
        crayon["name"] != ZANARK
        or digest(CRAYON) != crayon["master"]
        or digest(CRAYON.with_suffix(".glb")) != crayon["sha256"]
        or digest(CAT) != receipt["catMaster"]
        or digest(CAT.with_suffix(".glb")) != receipt["catGLB"]
    ):
        raise ValueError("Use the unedited installed crayon edition.")
    bpy.ops.wm.open_mainfile(filepath=str(CRAYON), load_ui=False, use_scripts=False)
    (rig,) = (o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    parents = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
    keys = {
        obj.name: list(obj.data.shape_keys.key_blocks.keys())[1:]
        for obj in bpy.context.scene.objects
        if obj.type == "MESH" and obj.data.shape_keys
    }
    rig.name = rig.data.name = INK + " - humanoid"
    rig["source"] = ZANARK
    rig["edition"] = INK
    illustrate(rig, Part, torso_weights, sleeve_weights)
    bpy.data.orphans_purge(do_recursive=True)
    bpy.context.view_layer.update()
    return parents, keys


def build(folder, zanark, ink):
    folder = folder.resolve()
    if folder.exists() or not folder.is_relative_to((ROOT / ".local").resolve()):
        raise ValueError("Choose a new folder under .local; do not replace an edition.")
    if ink:
        parents, keys = ink_copy()
        stem = INK
    elif zanark:
        parents, keys = zanark_copy()
        stem = ZANARK
    else:
        parents, keys = open_copy()
        stem = STEM
    assert sum(i.size[0] * i.size[1] for i in bpy.data.images) <= 32 * 1024 * 1024
    assert not bpy.data.libraries and all(i.packed_file for i in bpy.data.images)
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            assert obj.type == "ARMATURE"
            continue
        assert obj.data.uv_layers.active
        for vertex in obj.data.vertices:
            assert all(math.isfinite(c) for c in vertex.co)
            assert (
                1 <= len(vertex.groups) <= 4
                and abs(sum(g.weight for g in vertex.groups) - 1) < 1e-5
            )
    folder.mkdir(parents=True)
    master = folder / (stem + ".blend")
    glb = master.with_suffix(".glb")
    assert bpy.ops.wm.save_as_mainfile(
        filepath=str(master), copy=True, relative_remap=False
    ) == {"FINISHED"}
    result = bpy.ops.export_scene.gltf(
        filepath=str(glb),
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
    assert result == {"FINISHED"}
    data = glb.read_bytes()
    doc = json.loads(data[20 : 20 + struct.unpack_from("<I", data, 12)[0]])
    assert len(data) <= 64 * 1024**2 and not doc.get("extensionsUsed"), doc.get(
        "extensionsUsed"
    )
    assert len(doc["images"]) == 1 and "bufferView" in doc["images"][0]
    # Blender writes a texture reference per node even when all materials
    # sample the very same packed image with the same sampler.
    assert all(texture == doc["textures"][0] for texture in doc["textures"])
    doc["textures"] = doc["textures"][:1]
    for material in doc["materials"]:
        pbr = material["pbrMetallicRoughness"]
        if stem != STEM and material["name"].startswith("Eyes"):
            assert (
                pbr["baseColorFactor"] == [0, 0, 0, 1] and "baseColorTexture" not in pbr
            )
        elif "baseColorTexture" in pbr:
            pbr["baseColorTexture"]["index"] = 0
        else:
            assert ink and "emissiveTexture" in material
        if "emissiveTexture" in material:
            material["emissiveTexture"]["index"] = 0
    encoded = json.dumps(doc, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    binary = data[20 + struct.unpack_from("<I", data, 12)[0] :]
    data = (
        struct.pack(
            "<4sIIII",
            b"glTF",
            2,
            20 + len(encoded) + len(binary),
            len(encoded),
            0x4E4F534A,
        )
        + encoded
        + binary
    )
    glb.write_bytes(data)
    assert not any(
        m.get("doubleSided") for m in doc["materials"] if "emissiveTexture" in m
    )
    (skin,) = doc["skins"]
    names = {i: doc["nodes"][i]["name"] for i in skin["joints"]}
    graph = {
        child: i for i, n in enumerate(doc["nodes"]) for child in n.get("children", [])
    }
    assert {name: names.get(graph.get(i)) for i, name in names.items()} == parents
    shapes = [
        name
        for m in doc["meshes"]
        for name in m.get("extras", {}).get("targetNames", [])
    ]
    assert sorted(shapes) == sorted(
        name for controls in keys.values() for name in controls
    )
    assert len(set(shapes)) == 12 and len(shapes) == (20 if stem == STEM else 18)
    if stem != STEM:
        assert not any(
            n["name"].startswith(("Mouth", "Tail", "Glasses", "Ears"))
            for n in doc["nodes"]
        )
    elements = sum(a["count"] for a in doc["accessors"])
    assert (
        elements <= 6_000_000
        and digest(SOURCE) == MASTER
        and digest(SOURCE.with_suffix(".glb")) == GLB
    )
    receipt = {
        "blender": bpy.app.version_string,
        "source": MASTER,
        "originalGLB": GLB,
        "editions": [
            {
                "name": stem,
                "master": digest(master),
                "sha256": digest(glb),
                "bytes": len(data),
                "accessorElements": elements,
                "meshes": len(doc["meshes"]),
                "bindings": len(shapes),
                "triangles": sum(
                    doc["accessors"][p["indices"]]["count"] // 3
                    for m in doc["meshes"]
                    for p in m["primitives"]
                ),
            }
        ],
    }
    if stem != STEM:
        receipt.update(catMaster=digest(CAT), catGLB=digest(CAT.with_suffix(".glb")))
    if ink:
        receipt.update(
            crayonMaster=digest(CRAYON), crayonGLB=digest(CRAYON.with_suffix(".glb"))
        )
    (folder / "authoring.json").write_text(
        json.dumps(receipt, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(receipt))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    edition = parser.add_mutually_exclusive_group()
    edition.add_argument(
        "--zanark",
        action="store_true",
        help="Duplicate the installed cat and fit Zanark's wardrobe",
    )
    edition.add_argument(
        "--ink",
        action="store_true",
        help="Duplicate crayon Zanark with bold lines and an oversized hoodie",
    )
    args = parser.parse_args()
    build(args.output, args.zanark, args.ink)
