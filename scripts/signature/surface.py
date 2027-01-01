"""Local construction tools for Zanark Signature. Drawing space: mm, Y up, +Z front."""

import math
from itertools import pairwise

import bmesh
import bpy
from mathutils import Vector

SIDES = ((1, ".L"), (-1, ".R"))
TAU = math.tau


def world(p):
    return Vector((p[0], -p[2], p[1])) * 0.001


def smooth(lo, hi, t):
    u = max(0, min(1, (t - lo) / (hi - lo)))
    return u * u * (3 - 2 * u)


def interpolate(path, y):
    for a, b in pairwise(path):
        if y <= b[0]:
            t = max(0, (y - a[0]) / (b[0] - a[0]))
            return tuple(p + t * (q - p) for p, q in zip(a[1:], b[1:], strict=True))
    return path[-1][1:]


def spline(nodes, steps, loop=False):
    pts = []
    last = len(nodes) - 1
    for i in range(last + int(loop)):
        before = nodes[i - 1] if i or loop else nodes[0]
        after = nodes[(i + 2) % len(nodes)] if loop else nodes[min(last, i + 2)]
        knots = list(zip(before, nodes[i], nodes[(i + 1) % len(nodes)], after, strict=True))
        for k in range(steps):
            t = k / steps
            pts.append(
                tuple(
                    b
                    + 0.5
                    * t
                    * ((c - a) + t * ((2 * a - 5 * b + 4 * c - d) + t * (-a + 3 * b - 3 * c + d)))
                    for a, b, c, d in knots
                )
            )
    if not loop:
        pts.append(nodes[-1])
    return pts


def section(n=32, power=2.0):
    result = []
    for i in range(n):
        a = TAU * i / n
        x, z = math.sin(a), math.cos(a)
        r = (abs(x) ** power + abs(z) ** power) ** (-1 / power)
        result.append((r * x, r * z))
    return result


def soften(points, amount=0.14, steps=3):
    """Put a short tangent fillet at each corner, keeping long edges flat."""
    result = []
    for i, p in enumerate(points):
        p = Vector(p)
        u, v = Vector(points[i - 1]) - p, Vector(points[(i + 1) % len(points)]) - p
        for j in range(steps + 1):
            t = j / steps
            result.append(tuple(p + amount * (u * (1 - t) ** 2 + v * t * t)))
    return result


def chamfer(cut=0.36, amount=0.16):
    c = 1 - cut
    return soften([(c, 1), (1, c), (1, -c), (c, -1), (-c, -1), (-1, -c), (-1, c), (-c, 1)], amount)


def sweep(path, sides, normal=(0, 0, 1), loop=False):
    centers = [Vector(p[:3]) for p in path]
    for i, (_, _, _, rx, rz) in enumerate(path):
        prev = centers[i - 1] if i or loop else centers[i]
        nxt = centers[(i + 1) % len(path)] if loop or i + 1 < len(path) else centers[i]
        axis = (nxt - prev).normalized()
        right = axis.cross(Vector(normal)).normalized()
        if right.length < 0.99 or min(rx, rz) <= 0:
            raise ValueError(f"Invalid sweep at {path[i]}")
        front = right.cross(axis)
        yield [tuple(centers[i] + right * (rx * u) + front * (rz * v)) for u, v in sides]


class Surface:
    """One named, paintable skin surface with one material and many UV regions."""

    def __init__(self, name, owner, roughness=0.83, metal=0):
        self.name, self.owner = name, owner
        self.roughness, self.metal = roughness, metal
        self.points, self.bindings, self.faces, self.tones = [], [], [], []
        self.keys = {}

    def ring(self, points, owner=None):
        indices = []
        owner = owner or self.owner
        for p in points:
            weights = owner(*p) if callable(owner) else owner
            indices.append(len(self.points))
            self.points.append(tuple(p))
            self.bindings.append({weights: 1} if isinstance(weights, str) else weights)
        return indices

    def face(self, corners, tone):
        self.faces.append(tuple(corners))
        self.tones.append(tone)

    def stitch(self, a, b, tone):
        assert len(a) == len(b) and len(a) >= 3
        for j in range(len(a)):
            k = (j + 1) % len(a)
            self.face([a[j], a[k], b[k], b[j]], tone)

    def join(self, rings, tones, owner=None, loop=False):
        rows = [self.ring(r, owner) for r in rings]
        colors = [tones] * (len(rows) - 1 + int(loop)) if isinstance(tones, str) else tones
        assert len(colors) == len(rows) - 1 + int(loop), self.name
        for i, tone in enumerate(colors):
            self.stitch(rows[i], rows[(i + 1) % len(rows)], tone)
        if not loop:
            self.face(rows[0][::-1], colors[0])
            self.face(rows[-1], colors[-1])
        return rows

    def loft(self, path, tones, shape=None, owner=None, steps=1):
        shape = shape or section()
        rings = [
            [(x + rx * u, h, z + rz * v) for u, v in shape] for h, x, z, rx, rz in spline(path, steps)
        ]
        return self.join(rings, tones, owner)

    def tube(self, path, tones, shape=None, owner=None, steps=1, normal=(0, 0, 1), loop=False):
        rings = sweep(spline(path, steps, loop), shape or section(12), normal, loop)
        return self.join(rings, tones, owner, loop)

    def cord(self, path, radius, tone, owner=None, normal=(0, 0, 1), loop=False, steps=3):
        return self.tube(
            [(*p, radius, radius) for p in path], tone, section(8), owner, steps, normal, loop
        )

    def oval(self, p, scale, tone, owner=None, n=24):
        x, y, z = p
        rx, ry, rz = scale
        path = []
        for k in range(15):
            a = (k / 14 - 0.5) * 3.04
            path.append((y + ry * math.sin(a), x, z, rx * math.cos(a), rz * math.cos(a)))
        return self.loft(path, tone, section(n), owner)

    def morph(self, name, fn):
        self.keys[name] = [tuple(fn(*p)) for p in self.points]

    def build(self, rig, atlas):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([world(p) for p in self.points], [], self.faces)
        assert not mesh.validate(), self.name
        bm = bmesh.new()
        bm.from_mesh(mesh)
        assert all(e.is_manifold for e in bm.edges), self.name
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        assert len(mesh.polygons) == len(self.tones)
        mesh.polygons.foreach_set("use_smooth", [True] * len(self.faces))
        layer = mesh.uv_layers.new(name="Paint")
        coords = []
        for poly, tone in zip(mesh.polygons, self.tones, strict=True):
            points = [self.points[i] for i in poly.vertices]
            coords.extend(atlas.polygon(tone, points, poly.normal))
        layer.data.foreach_set("uv", coords)
        mesh.materials.append(atlas.material(self.name, self.roughness, self.metal))
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = rig
        obj.modifiers.new("Performance skin", "ARMATURE").object = rig
        groups = {}
        for i, weights in enumerate(self.bindings):
            assert (
                1 <= len(weights) <= 4
                and min(weights.values()) >= 0
                and abs(sum(weights.values()) - 1) < 1e-6
            )
            for name, w in weights.items():
                if w < 1e-7:
                    continue
                if name not in groups:
                    assert name in rig.data.bones and name != "Root", name
                    groups[name] = obj.vertex_groups.new(name=name)
                groups[name].add([i], w, "REPLACE")
        if self.keys:
            basis = obj.shape_key_add(name="Basis")
            for name, points in self.keys.items():
                assert len(points) == len(self.points), (self.name, name)
                shape = obj.shape_key_add(name=name, from_mix=False)
                shape.data.foreach_set("co", [v for p in points for v in world(p)])
                assert shape.relative_key == basis and shape.value == 0
                assert any(
                    (a.co - b.co).length > 1e-5 for a, b in zip(shape.data, basis.data, strict=True)
                ), name
        return obj
