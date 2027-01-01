"""Open shirt pattern in millimetres on Ink's fitted torso, front +Z."""

import numpy as np

from .body import set_weights, smooth, unit

# Height, half-width, depth and half the gap between the two plackets.
PROFILE = np.array([
    (362, 316, 211, 109), (371, 321, 214, 108), (405, 317, 214, 99),
    (469, 305, 210, 90), (514, 299, 210, 83), (545, 294, 208, 80),
    (584, 286, 208, 78), (618, 280, 204, 77), (666, 272, 202, 78),
    (706, 266, 202, 81), (744, 259, 196, 85), (782, 250, 189, 95),
    (815, 241, 184, 110), (849, 216, 166, 127), (875, 178, 148, 134),
], dtype=float)


def palette(pixels, wax):
    panel = pixels[:1024, 1024:1536]
    panel[:128] = 94 + 23 * wax[:128, :, None]
    panel[128:256] = 156 + 21 * wax[128:256, :, None]
    pixels[386:446, 1602:1662] = (109, 112, 78)
    pixels[386:446, 1730:1790] = (226, 226, 230)
    pixels[386:446, 1794:1854] = (23, 23, 29)
    pixels[626:828, 376:648] = [46, 47, 36] + 15 * wax[626:828, :272, None]
    sleeve = panel[256:384]
    sleeve[:] = (16, 16, 21)
    y, x = np.mgrid[:128, :512]
    grain = wax[256:384]
    for start, slope in [(424, .33), (470, -.27), (562, .17)]:
        length = np.maximum(0, 1 - ((y - 64) / 56) ** 2)
        line = abs(68 + x * 1.1 - start - slope * (y - 64)) < length * (4 + grain)
        sleeve[line] = 63 + 17 * grain[line, None]

    cloth = panel[512:]
    cloth[:] = (15, 15, 19)
    y, x = np.mgrid[:512, :512]
    edge = np.minimum(x, 511 - x)
    line = (abs(edge - 25) < 1.55 + .55 * wax[512:]) | (abs(y - 483) < 2 + wax[512:])
    cloth[line] = 70 + 17 * wax[512:][line, None]
    # One reusable, four-hole button face in the former short-sleeve tile.
    y, x = np.mgrid[-64:64, -64:64]
    radius = np.hypot(x, y)
    button = panel[384:512, :128]
    button[:] = (55, 55, 62)
    button[radius > 37] = (123, 124, 133)
    button[radius > 48] = (30, 29, 36)
    button[np.hypot(abs(x) - 13, abs(y) - 13) < 7] = (12, 12, 15)
    waist = pixels[384:512, 1152:1536]
    y, x = np.mgrid[:128, -192:192]
    h = 568 - (y - 6) * 1.9
    waist[:] = (109, 112, 78)
    stitch = (abs(h - 492) < 4) | ((abs(x - 23) < 3) & (h > 420) & (h < 492))
    stitch |= (abs(np.hypot(x, h - 420) - 23) < 3) & (x > 0) & (h < 420)
    waist[stitch] = [58, 61, 43] + 12 * wax[:128, :384][stitch, None]
    stud = np.hypot(x, h - 512)
    waist[stud < 13] = (60, 61, 48)
    waist[stud < 8] = (145, 143, 104)


def waist_uv(asset):
    (pants,) = [p for label, _, p in asset.surface if label.startswith("Cargos -")]
    attributes = pants["attributes"]
    uv = asset.attribute(attributes["TEXCOORD_0"])
    base = uv[:, 0] > .75
    faces = asset.attribute(pants["indices"]).reshape(-1, 3)
    assert not np.any(np.ptp(base[faces].astype(int), axis=1))
    x, y, _ = asset.attribute(attributes["POSITION"])[base].T * 1000
    uv[base] = np.column_stack((1344 + np.clip(x, -171, 171), 390 + np.clip((568 - y) / 1.9, 0, 111))) / 2048


def grid(rows, columns):
    ids = np.arange(rows * columns).reshape(rows, columns)
    a, b = ids[:-1, :-1].ravel(), ids[:-1, 1:].ravel()
    c, d = a + columns, b + columns
    return np.vstack((np.column_stack((a, b, c)), np.column_stack((c, b, d))))


def fabric(points, uv, width, thickness):
    """Join the two faces around their perimeter, not across the open front."""
    rows, columns, _ = points.shape
    front = points.reshape(-1, 3)
    inside = (points - thickness).reshape(-1, 3)
    ids = np.arange(len(front)).reshape(rows, columns)
    rim = np.concatenate((ids[0, :-1], ids[:-1, -1], ids[-1, :0:-1], ids[:0:-1, 0]))
    a, b = rim, np.roll(rim, -1)
    c, d = a + len(front), b + len(front)
    faces = grid(rows, columns)
    closed = np.vstack((faces, faces[:, ::-1] + len(front),
                        np.column_stack((b, a, c)), np.column_stack((b, c, d))))
    coords = np.broadcast_to(uv, points.shape[:2] + (2,)).reshape(-1, 2)
    return surface(np.vstack((front, inside)), closed, np.tile(coords, (2, 1)), width)


def surface(xyz, faces, uv, width=0):
    tri = xyz[faces]
    cross = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    assert np.min(np.linalg.norm(cross, axis=1)) > .001
    normals = np.zeros_like(xyz)
    for ids in faces.T:
        np.add.at(normals, ids, unit(cross))
    normals = unit(normals)
    x, y, z = xyz.T
    spine, chest = smooth(520, 592, y), smooth(605, 716, y)
    joints = np.zeros((len(x), 4), dtype=np.uint8)
    weights = np.zeros_like(joints, dtype=float)
    set_weights(joints, weights, np.ones(len(x), bool), x,
                [("Hips", 1 - spine), ("Spine", spine - chest), ("Chest", chest)])
    if width:
        stroke = width * (1 + .10 * np.sin(.089 * x + .057 * y) + .07 * np.cos(.11 * z))
        ink = np.column_stack((1280 + .29 * (x + z * .4), 64 + .10 * (y - 642 - z * .5)))
        faces = np.vstack((faces, faces[:, ::-1] + len(x)))
        xyz = np.vstack((xyz, xyz + normals * stroke[:, None]))
        normals = np.vstack((normals, -normals))
        joints, weights = np.tile(joints, (2, 1)), np.tile(weights, (2, 1))
        uv = np.vstack((uv, ink))
    return {"POSITION": xyz * .001, "NORMAL": normals, "TEXCOORD_0": uv / 2048,
            "JOINTS_0": joints, "WEIGHTS_0": weights, "indices": faces}


def install(asset, name, pieces):
    fields = {key: np.vstack([p[key] for p in pieces]) for key in pieces[0] if key != "indices"}
    offsets = np.cumsum([0] + [len(p["POSITION"]) for p in pieces[:-1]])
    faces = np.vstack([p["indices"] + offset for offset, p in zip(offsets, pieces, strict=True)])
    assert faces.max() < len(fields["POSITION"]) < 65536
    assert np.allclose(np.linalg.norm(fields["NORMAL"], axis=1), 1)
    assert np.allclose(fields["WEIGHTS_0"].sum(axis=1), 1)
    attrs = {key: asset.append(values, f"VEC{values.shape[1]}", 5121 if key == "JOINTS_0" else 5126)
             for key, values in fields.items()}
    asset.bounds(attrs["POSITION"], fields["POSITION"].astype(np.float32))
    asset.add_surface(name, attrs, faces, {})
    asset.doc["materials"][-1] = {**asset.doc["materials"][7], "name": name + " / illustration"}


def at(y, column):
    return np.interp(y, PROFILE[:, 0], PROFILE[:, column])


def front(x, y, lift):
    # Sample the shirt's own changing cross-section for pockets and buttons.
    z = at(y, 2) * np.sqrt(1 - (x / at(y, 1)) ** 2)
    return np.stack((x, y, z + lift), axis=-1)


def button(anchor, radius):
    angle = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    circle = np.column_stack((np.cos(angle), np.sin(angle)))
    pts = np.vstack(([0, 0, 3], np.column_stack((circle * radius, np.zeros(24)))))
    ids = np.arange(1, 25)
    faces = np.column_stack((np.zeros(24, int), ids, np.roll(ids, -1)))
    return surface(pts + anchor, faces, [1090, 448] + np.vstack(([0, 0], circle * 51)))


def overshirt(asset):
    pockets, collar, buttons = [], [], []
    # The stand passes behind the neck and under both points. Leave the
    # front open so the tee's white rib is visible below the chin.
    angle = np.linspace(.46, 2 * np.pi - .46, 64)
    s, c = np.sin(angle), np.cos(angle)
    rings = np.array([np.column_stack((rx * s, y - 42 * np.maximum(c, 0) ** 2, rz * c))
                      for y, rx, rz in [(832, 218, 193), (874, 205, 183), (916, 169, 147)]])
    collar.append(fabric(rings, [1824, 416], 7, np.column_stack((11 * s, 0 * s, 11 * c))))
    for sign in (-1, 1):
        x, t = np.meshgrid(sign * 177 + np.linspace(-54, 54, 15), np.linspace(0, 1, 7))
        across = abs(x - sign * 177) / 54
        y = 583 + 121 * t + 12 * across ** 4 * (1 - t)
        pockets.append(fabric(front(x, y, 10), [1824, 416], 5, [0, 0, 14]))
        y = 666 + 45 * t + 12 * across * (1 - t)
        pockets.append(fabric(front(x, y, 22), [1824, 416], 6, [0, 0, 16]))
        buttons.append(button(front(sign * 177, 685, 27), 10))
        # Each folded point turns outward from the white neckline.
        u = np.linspace(0, 1, 9)[:, None]
        t = np.linspace(0, 1, 7)[:, None, None]
        low = [136, 718, 210] + u * [83, 67, -66]
        high = [79, 859, 167] + u * [74, 41, -81]
        wing = (low * (1 - t) + high * t) * [sign, 1, 1]
        wing[:, :, 2] += 23 * np.sin(np.pi * u.T)
        collar.append(fabric(wing[:, ::sign], [1824, 416], 9, [0, 0, 23]))
    for y in (416, 492, 568, 644, 720):
        buttons.append(button(front(-at(y, 3) - 17, y, 7), 12))
    install(asset, "Overshirt - pointed collar", collar)
    install(asset, "Overshirt - twin flap pockets", pockets)
    install(asset, "Overshirt - graphite buttons", buttons)
    waist_uv(asset)

    h, rx, rz, gap = PROFILE.T[:, :, None]
    opening = np.arcsin(gap / rx)
    u = np.linspace(0, 1, 85)
    angle = opening + (2 * np.pi - 2 * opening) * u
    s, c = np.sin(angle), np.cos(angle)
    hem = (1 - smooth(385, 498, h)) * (25 * s ** 4 - 6 * np.cos(5 * angle))
    y = h + hem - 57 * smooth(742, 875, h) * np.maximum(c, 0) ** 2
    xyz = np.stack((rx * s, y, rz * c), axis=-1)
    uv = np.stack(np.broadcast_arrays(1034 + 492 * u, 1014 - (h - 362) * .94), axis=-1)
    return fabric(xyz, uv, 12, np.stack((12 * s, np.zeros_like(s), 12 * c), axis=-1))
