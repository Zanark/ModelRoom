"""Transfer Ink's rough crayon edges to the fitted full-size Zanark."""

import argparse
import hashlib
import json
import os
import subprocess
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

from joint_fit.asset import Asset, TYPES
from joint_fit.body import landmarks, smooth, unit

LOCAL = Path(__file__).resolve().parents[1] / ".local"
SOURCE = LOCAL / "joint-fit" / "TrickRoomModelZanark-Fit.glb"
EXPECTED = "2c8e7b8a03a2d92f2a7c8f0b9177cdf99c5e96855144a8633c961c3d7079033b"
STEM = "TrickRoomModelZanark-Ink-Outline"
STAGE_SAMPLE_LIMIT = 6_000_000
PAPER = np.array([(86, 84, 91), (45, 43, 50), (62, 47, 45), (88, 86, 94)], dtype=float)


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def pigment(asset):
    rng = np.random.default_rng(128)
    sample = rng.normal(size=(256, 512))
    wax = gaussian_filter(sample, (.44, 2.4)) * 37 + sample * 13
    stipple = gaussian_filter(rng.random(sample.shape), (.55, 1.15))
    grain = wax - np.maximum(0, .45 - stipple) * 84
    colors = np.vstack([np.clip(base + grain[..., None], 6, 164) for base in PAPER])
    stream = BytesIO()
    Image.fromarray(colors.astype(np.uint8)).save(stream, format="PNG", optimize=True)
    doc = asset.doc
    png = stream.getvalue()
    view = len(doc["bufferViews"]) + len(asset.extra)
    asset.extra.append(({"buffer": 0, "byteLength": len(png)}, png))
    doc["images"].append({"bufferView": view, "mimeType": "image/png", "name": "Dry crayon - three pigments"})
    tex = len(doc["textures"])
    doc["textures"].append({"source": len(doc["images"]) - 1, "sampler": 1})
    return tex


def pen(points, band):
    x, y, z = points.T
    if band == 3:
        u = np.clip(.5 + .93 * x + .56 * z, .01, .99)
        v = np.clip(.5 + 1.36 * (y - 1.71) - .32 * z, .01, .99)
        return np.column_stack((u, (band + v) / len(PAPER)))
    u = .5 + .52 * (x + .63 * z)
    v = .13 + .36 * (y - .8 - .55 * z)
    return np.column_stack((u, (band + v) / len(PAPER)))


def pressure(points):
    x, y, z = points.T
    return 1 + .21 * np.sin(71 * y + 93 * x - 39 * z) + .11 * np.sin(244 * y - 117 * z)


def coat_envelope(asset, p, python):
    a = p["attributes"]
    source = asset.attribute(a["POSITION"])
    points, select, index = np.unique(source, axis=0, return_index=True, return_inverse=True)
    faces = index[asset.attribute(p["indices"]).reshape(-1, 3)]
    with TemporaryDirectory(prefix="coat-", dir=LOCAL) as directory:
        original, output = (Path(directory) / file for file in ("input.npz", "proxy.npz"))
        np.savez(original, points=points, faces=faces)
        helper = Path(__file__).with_name("ink-hood-envelope.py")
        subprocess.run([python, "-B", str(helper), str(original), str(output)], check=True)
        with np.load(output, allow_pickle=False) as mesh:
            p, n, f = mesh["points"].astype(float), mesh["normals"].astype(float), mesh["faces"]
    distances, neighbors = cKDTree(points).query(p, k=5)
    assert distances[:, 0].max() < .028
    ids = asset.attribute(a["JOINTS_0"])[select][neighbors]
    weights = asset.attribute(a["WEIGHTS_0"])[select][neighbors]
    factors = 1 / np.maximum(distances, .001) ** 2
    weights = weights * (factors / factors.sum(axis=1, keepdims=True))[:, :, None]
    influences = np.zeros((len(p), 22))
    np.add.at(influences, (np.arange(len(p))[:, None, None], ids), weights)
    joints = np.argsort(influences, axis=1)[:, -4:][:, ::-1]
    weights = np.take_along_axis(influences, joints, axis=1)
    weights /= weights.sum(axis=1, keepdims=True)
    amount = .0078 * (.78 + .22 * pressure(p))
    stroke = p + unit(n) * amount[:, None]

    def cross(points):
        triangles = points[f]
        return np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])

    f = f[((cross(p) * cross(stroke)).sum(axis=1) > 0)]
    return stroke, -unit(n), f[:, ::-1], np.where(weights > 0, joints, 0), weights


def outline(asset, p, width, resolution=0, mask=None, floor=False, relax=False):
    attrs = p["attributes"]
    points = asset.attribute(attrs["POSITION"])
    joints, weights = (asset.attribute(attrs[k]) for k in ("JOINTS_0", "WEIGHTS_0"))
    faces = asset.attribute(p["indices"]).reshape(-1, 3)
    if mask is not None:
        faces = faces[mask[faces].all(axis=1)]
    used, remap = np.unique(faces.ravel(), return_inverse=True)
    grid = np.rint(points[used] / resolution) if resolution else points[used]
    _, first, indices = np.unique(grid, axis=0, return_index=True, return_inverse=True)
    topology = indices[remap].reshape(-1, 3)
    distinct = np.sort(topology, axis=1)
    keep = np.flatnonzero((np.diff(distinct, axis=1) > 0).all(axis=1))
    topology = topology[np.sort(keep[np.unique(distinct[keep], axis=0, return_index=True)[1]])]
    verts, topology = np.unique(topology.ravel(), return_inverse=True)
    donor = used[first[verts]]
    ids = topology.reshape(-1, 3)
    v = points[donor].astype(float)
    # Weld the stroke, not the mesh. Average duplicate shading normals so a
    # material/UV split cannot open a crack along the expanded silhouette.
    average = np.zeros((len(first), 3))
    np.add.at(average, indices, asset.attribute(attrs["NORMAL"])[used])
    n = average[verts]
    degenerate = np.linalg.norm(n, axis=1) < 1e-8
    n[degenerate] = asset.attribute(attrs["NORMAL"])[donor[degenerate]]
    n = unit(n)
    if relax:
        edges = np.unique(np.vstack((ids[:, [0, 1]], ids[:, [1, 2]], ids[:, [2, 0]],
                                      ids[:, [1, 0]], ids[:, [2, 1]], ids[:, [0, 2]])), axis=0)
        i, j = edges.T
        neighbors = np.bincount(i, minlength=len(n))
        for _ in range(6):
            mixed = np.zeros_like(n)
            np.add.at(mixed, i, n[j])
            n = unit(n + mixed / neighbors[:, None])
    stroke = v + n * (width * pressure(v))[:, None]
    if floor:
        stroke[:, 1] = np.maximum(0, stroke[:, 1])
    def cross(points):
        triangles = points[ids]
        return np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])

    before, expanded = cross(v), cross(stroke)
    # Tight folds can flip during dilation. A flipped, then reversed,
    # triangle would scribble across the front of the garment.
    good = ((before * expanded).sum(axis=1) > 0) & (np.linalg.norm(expanded, axis=1) > 1e-10)
    kept, remap = np.unique(ids[good, ::-1].ravel(), return_inverse=True)
    return stroke[kept], -n[kept], donor[kept], remap.reshape(-1, 3), joints[donor[kept]], weights[donor[kept]]


def add_ink(asset, name, tex, xyz, normals, uv, faces, joints, weights):
    fields = {
        "POSITION": asset.append(xyz, "VEC3", 5126),
        "NORMAL": asset.append(normals, "VEC3", 5126),
        "TEXCOORD_0": asset.append(uv, "VEC2", 5126),
        "JOINTS_0": asset.append(joints, "VEC4", 5121),
        "WEIGHTS_0": asset.append(weights, "VEC4", 5126),
    }
    assert len(xyz) <= 65536 and faces.max() < len(xyz)
    asset.bounds(fields["POSITION"], xyz.astype(np.float32))
    asset.add_surface(name, fields, faces, {"baseColorFactor": [0, 0, 0, 1], "metallicFactor": 1})
    asset.doc["materials"][-1].update(emissiveFactor=[1, 1, 1], emissiveTexture={"index": tex})
    asset.doc["nodes"][-1]["extras"] = {"inkStroke": True}


def cargo(asset, p, replacements):
    xyz, n, donor, faces, _, _ = outline(asset, p, .010, .0075)
    attrs = p["attributes"]
    size = len(asset.attribute(attrs["POSITION"]))
    data = asset.attribute(attrs["TANGENT"])[donor].astype(float)
    direction = data[:, :3] - n * (n * data[:, :3]).sum(axis=1)[:, None]
    parallel = np.linalg.norm(direction, axis=1) < 1e-7
    direction[parallel] = np.cross(n[parallel], np.eye(3)[np.abs(n[parallel]).argmin(axis=1)])
    data[:, :3] = unit(direction)
    layers = {"POSITION": xyz, "NORMAL": n, "TANGENT": data}
    for key, index in {**attrs, "indices": p["indices"]}.items():
        old = asset.attribute(index)
        if key == "indices":
            new = np.vstack((old, (faces + size).reshape(-1, 1)))
            component = 5125
        else:
            new = np.vstack((old, layers.get(key, old[donor])))
            component = asset.doc["accessors"][index]["componentType"]
        enc = np.ascontiguousarray(new, dtype=TYPES[component])
        acc = asset.doc["accessors"][index]
        assert not acc.get("byteOffset")
        replacements[acc["bufferView"]] = enc.tobytes()
        acc.update(count=len(enc), componentType=component)
        if key == "POSITION":
            asset.bounds(index, enc)
    shade = np.clip(33 + 54 * (pressure(xyz) - 1), 8, 63).astype(np.uint8)
    tint = np.full((size + len(xyz), 4), 255, dtype=np.uint8)
    tint[size:, :3] = shade[:, None]
    color = asset.append(tint, "VEC4", 5121)
    asset.doc["accessors"][color]["normalized"] = True
    attrs["COLOR_0"] = color
    asset.doc["materials"][p["material"]]["doubleSided"] = False


class Projector:
    """Project a drawn path onto the foremost triangles from one local view."""

    def __init__(self, asset, p, yaw):
        a = p["attributes"]
        c, s = np.cos(yaw), np.sin(yaw)
        self.basis = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
        self.tri = asset.attribute(p["indices"]).reshape(-1, 3)
        self.xyz = (asset.attribute(a["POSITION"]).astype(float) @ self.basis.T * 1000)[self.tri]
        xy = self.xyz[:, :, :2]
        self.base = xy[:, 0]
        self.u, self.v = xy[:, 1] - self.base, xy[:, 2] - self.base
        self.det = self.u[:, 0] * self.v[:, 1] - self.u[:, 1] * self.v[:, 0]
        self.low, self.high = xy.min(axis=1), xy.max(axis=1)
        self.joints = asset.attribute(a["JOINTS_0"])
        self.weights = asset.attribute(a["WEIGHTS_0"])

    def project(self, xy):
        choices = np.flatnonzero((self.det > .001) &
                                 (self.low <= xy).all(axis=1) & (self.high >= xy).all(axis=1))
        rel = xy - self.base[choices]
        u, v, div = self.u[choices], self.v[choices], self.det[choices]
        ss = (rel[:, 0] * v[:, 1] - rel[:, 1] * v[:, 0]) / div
        tt = (u[:, 0] * rel[:, 1] - u[:, 1] * rel[:, 0]) / div
        tri = np.column_stack((1 - ss - tt, ss, tt))
        hit = (tri >= -1e-6).all(axis=1)
        candidates = choices[hit]
        bary = tri[hit]
        if not len(candidates):
            return None
        depth = (self.xyz[candidates, :, 2] * bary).sum(axis=1)
        k = depth.argmax()
        vertices = self.tri[candidates[k]]
        influences = np.bincount(self.joints[vertices].ravel(),
                                 (np.maximum(bary[k], 0)[:, None] * self.weights[vertices]).ravel(), minlength=22)
        slots = np.argsort(influences)[-4:][::-1]
        w = influences[slots] / influences[slots].sum()
        return np.array([xy[0], xy[1], depth[k] + 1.4]) @ self.basis, np.where(w > 0, slots, 0), w


def trace(asset, primitive, name, texture, band, shots, strict=False):
    xyz, faces, j, w = [], [], [], []
    for angle, curves in shots:
        view = Projector(asset, primitive, angle)
        for points, width in curves:
            p = np.array(points, float)
            d = np.r_[0., np.linalg.norm(np.diff(p, axis=0), axis=1).cumsum()]
            path = PchipInterpolator(d / d[-1], p)
            t = np.linspace(0, 1, int(d[-1] / 2.5) + 2)
            stations = path(t)
            tangent = unit(path.derivative()(t))
            across = tangent[:, [1, 0]] * [-1, 1]
            weight = (.18 + .82 * np.sin(np.pi * t) ** .42) * (1 + .15 * np.sin(t * 43)) * width / 2
            left, right = stations - across * weight[:, None], stations + across * weight[:, None]
            previous = None
            for u, v in zip(left, right, strict=True):
                a, b = view.project(u), view.project(v)
                if a is None or b is None:
                    assert not strict, (name, u, v)
                    previous = None
                    continue
                # The two sides of one pencil mark must land on the same
                # lock. A ray can otherwise jump almost across the head.
                if np.linalg.norm(a[0] - b[0]) > max(9, width * 2.15):
                    previous = None
                    continue
                i = len(xyz)
                if previous is not None and max(np.linalg.norm(xyz[previous] - a[0]),
                                                np.linalg.norm(xyz[previous + 1] - b[0])) < 16:
                    middle = (xyz[previous] + xyz[previous + 1] + a[0] + b[0]) / 4
                    local = middle @ view.basis.T
                    witness = view.project(local[:2])
                    if witness is not None and np.linalg.norm(witness[0] - middle) < 3.2:
                        faces.extend([(previous, i, previous + 1), (i, i + 1, previous + 1)])
                for position, joints, influence in (a, b):
                    xyz.append(position)
                    j.append(joints)
                    w.append(influence)
                previous = i
    points = np.array(xyz) * .001
    faces = np.array(faces)
    used, remap = np.unique(faces.ravel(), return_inverse=True)
    tri = points[faces]
    cross = unit(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]))
    normals = np.zeros_like(points)
    for ids in faces.T:
        np.add.at(normals, ids, cross)
    add_ink(asset, name, texture, points[used], unit(normals[used]), pen(points[used], band),
            remap.reshape(-1, 3), np.array(j)[used], np.array(w)[used])


def stitches(asset, hoodie, texture):
    trace(asset, hoodie, "Crayon - hoodie seams", texture, 0, [(0, [
        ([(-131, 1128), (-74, 1138), (0, 1137), (69, 1139), (133, 1127)], 6.4),
        ([(-131, 1128), (-145, 1066), (-164, 1019), (-187, 986)], 7.1),
        ([(133, 1127), (146, 1070), (163, 1026), (187, 987)], 7.1),
        ([(-182, 949), (-98, 947), (-4, 945), (85, 947), (179, 950)], 6.6),
        ([(-167, 1400), (-120, 1395), (-89, 1381), (-63, 1368), (0, 1349),
          (63, 1368), (89, 1381), (120, 1395), (167, 1400)], 6.2),
    ])], strict=True)


def black_hair(asset, hair, texture):
    material = asset.doc["materials"][hair["material"]]
    pbr = material["pbrMetallicRoughness"]
    pbr.pop("baseColorTexture")
    pbr.update(baseColorFactor=[.0038, .0038, .0044, 1], roughnessFactor=.91)
    trace(asset, hair, "Crayon - sketches inside the locks", texture, 3, [
        (0, [
            ([(-215, 1745), (-170, 1795), (-130, 1815), (-83, 1820), (-46, 1801)], 7),
            ([(-265, 1702), (-202, 1725), (-147, 1744), (-90, 1774)], 8),
            ([(-172, 1630), (-150, 1667), (-127, 1704), (-114, 1738)], 6),
            ([(-91, 1631), (-74, 1665), (-55, 1710), (-56, 1751)], 7),
            ([(-5, 1617), (23, 1651), (46, 1696), (46, 1732), (36, 1767)], 8),
            ([(152, 1624), (143, 1665), (122, 1723), (96, 1761), (66, 1773)], 8),
            ([(-88, 1853), (-45, 1875), (0, 1883), (47, 1876), (75, 1861)], 6),
            ([(39, 1815), (78, 1824), (117, 1844), (165, 1870), (181, 1881)], 7),
            ([(146, 1755), (167, 1739), (205, 1715), (232, 1713)], 5),
        ]),
        (np.pi, [
            ([(-172, 1809), (-130, 1832), (-86, 1861), (-56, 1894)], 7),
            ([(-239, 1719), (-190, 1748), (-144, 1764), (-105, 1791)], 7),
            ([(-148, 1662), (-115, 1710), (-89, 1760), (-62, 1795)], 7),
            ([(-60, 1549), (-81, 1614), (-94, 1659), (-72, 1709)], 7),
            ([(54, 1548), (73, 1600), (102, 1669), (92, 1706)], 8),
            ([(142, 1563), (161, 1618), (181, 1668), (181, 1709)], 6),
            ([(130, 1741), (102, 1776), (66, 1804), (22, 1800)], 8),
            ([(240, 1710), (215, 1743), (193, 1786), (166, 1816)], 7),
        ]),
        (np.pi / 2, [
            ([(-243, 1810), (-219, 1832), (-180, 1854), (-157, 1864)], 6),
            ([(-229, 1646), (-201, 1689), (-178, 1731), (-165, 1779)], 7),
            ([(153, 1640), (155, 1695), (131, 1743), (111, 1768)], 6),
            ([(235, 1744), (204, 1773), (160, 1799), (131, 1821)], 7),
        ]),
        (-np.pi / 2, [
            ([(233, 1780), (191, 1814), (148, 1828), (120, 1847)], 6),
            ([(212, 1617), (193, 1655), (171, 1702), (142, 1735)], 6),
            ([(-245, 1750), (-213, 1768), (-161, 1792), (-126, 1819)], 7),
            ([(-189, 1625), (-166, 1668), (-153, 1701), (-121, 1732)], 6),
        ]),
    ])


def repack(asset, replacements):
    data = bytearray()
    for i, view in enumerate(asset.doc["bufferViews"]):
        start = view.get("byteOffset", 0)
        payload = replacements.get(i, memoryview(asset.binary)[start:start + view["byteLength"]])
        data.extend(b"\0" * (-len(data) % 4))
        view.update(byteOffset=len(data), byteLength=len(payload))
        data.extend(payload)
    asset.binary = data


def build(folder, blender_python):
    folder = folder.resolve()
    if folder.exists() or not folder.is_relative_to(LOCAL.resolve()) or sha(SOURCE) != EXPECTED:
        raise ValueError("Restore the fitted detailed Zanark and choose a new output directory under .local.")
    asset = Asset(SOURCE)
    tex = pigment(asset)
    names = {name.split(" - ")[0]: p for name, _, p in asset.surface}
    specs = [
        (0, "skin at cuffs", .0036, 0, 2),
        (5, "hair", .0072, .0015, 1),
        (7, "drawstrings", .0032, .0015, 2),
        (8, "shoe cuffs", .0038, .0054, 2),
        (10, "shoes", .0052, .009, 2),
        (11, "soles", .0048, .009, 2),
        (12, "earcups and band", .0062, .0019, 2),
        (13, "headphone padding", .0037, .0023, 1),
        (14, "hands", .0028, 0, 2),
    ]
    for i, name, width, step, band in specs:
        p = asset.surface[i][2]
        mask = np.abs(asset.attribute(p["attributes"]["POSITION"])[:, 0]) > .52 if i == 0 else None
        xyz, n, _, faces, joints, weights = outline(
            asset, p, width, step, mask, floor=i in (8, 10, 11), relax=i in (8, 10, 11)
        )
        add_ink(asset, "Crayon - " + name, tex, xyz, n, pen(xyz, band), faces, joints, weights)
    xyz, n, faces, joints, weights = coat_envelope(asset, names["Hoodie"], blender_python)
    add_ink(asset, "Crayon - hoodie", tex, xyz, n, pen(xyz, 0), faces, joints, weights)
    stitches(asset, names["Hoodie"], tex)
    black_hair(asset, names["Hair"], tex)
    replacements = {}
    cargo(asset, names["Cargos"], replacements)
    owner = next(n for n in asset.doc["nodes"] if asset.ids[0] in n.get("children", []))
    owner.update(name=STEM + " - humanoid")
    owner["extras"].update(edition=STEM, source=SOURCE.stem)
    repack(asset, replacements)
    samples = sum(a["count"] for a in asset.doc["accessors"])
    if samples > STAGE_SAMPLE_LIMIT:
        raise ValueError(f"{samples:,} accessor samples exceed TrickRoom's {STAGE_SAMPLE_LIMIT:,} limit")
    folder.mkdir(parents=True)
    target = folder / (STEM + ".glb")
    asset.save(target)
    model = Asset(target)
    shapes = [k for _, m, _ in model.surface for k in m.get("extras", {}).get("targetNames", [])]
    assert len(shapes) == 18 and len(set(shapes)) == 12 and sha(SOURCE) == EXPECTED
    edition = {
        "name": STEM, "input": EXPECTED, "sha256": sha(target), "bytes": target.stat().st_size,
        "meshes": len(model.surface), "fit": {"pivotsMm": landmarks("detailed")},
        "triangles": sum(len(model.attribute(p["indices"])) // 3 for _, _, p in model.surface),
        "bindings": len(shapes), "controls": len(set(shapes)), "accessorSamples": samples,
    }
    (folder / "authoring.json").write_text(json.dumps({
        "source": SOURCE.name, "script": sha(Path(__file__)), "editions": [edition],
        "hoodEnvelope": sha(Path(__file__).with_name("ink-hood-envelope.py")),
    }, indent=2) + "\n", encoding="utf-8")
    print(STEM, edition["triangles"], edition["accessorSamples"], edition["bytes"], edition["sha256"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    python = LOCAL / "zanark-bpy" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    parser.add_argument("--blender-python", type=Path, default=python)
    args = parser.parse_args()
    build(args.output, str(args.blender_python.resolve(strict=True)))
