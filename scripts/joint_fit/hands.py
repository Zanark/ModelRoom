"""Shape the existing palm, then root four fingers and an opposed thumb in it."""

from io import BytesIO

import numpy as np
from PIL import Image

from .asset import SIDES, SLOTS
from .body import smooth, unit


def swatch(asset, primitive, ids):
    """Use a real warm texel from this hand, not a new material tint."""
    material = asset.doc["materials"][primitive["material"]]
    texture = material["pbrMetallicRoughness"]["baseColorTexture"]
    reference = asset.doc["textures"][texture["index"]]
    view = asset.doc["bufferViews"][asset.doc["images"][reference["source"]]["bufferView"]]
    start = view.get("byteOffset", 0)
    image = Image.open(BytesIO(asset.binary[start : start + view["byteLength"]])).convert("RGB")
    uv = asset.attribute(primitive["attributes"]["TEXCOORD_0"])[ids]
    xy = (uv * image.size).astype(int) % image.size
    colors = np.asarray(image)[xy[:, 1], xy[:, 0]].astype(float)
    target = colors[colors[:, 0] > 0.91 * np.percentile(colors[:, 0], 98)]
    chosen = np.argmin(np.linalg.norm(colors - np.median(target, axis=0), axis=1))
    return texture, (xy[chosen] + 0.5) / image.size


def fingers(asset, style):
    (body,) = [p for name, _, p in asset.surface if name.startswith(("Body", "Skin"))]
    a = body["attributes"]
    positions = asset.attribute(a["POSITION"])
    old = positions.astype(float) * 1000
    x = np.abs(old[:, 0])
    hand = x > 450
    assert np.all(
        np.ptp(hand[asset.attribute(body["indices"]).reshape(-1, 3)].astype(int), axis=1) == 0
    )
    texture, color = swatch(asset, body, hand)
    points, indices, owners = [], [], []
    sections = 8 if style == "retro" else 12

    def digit(rows, sign, side):
        start = len(points)
        for k, (cx, cy, cz, ry, rz) in enumerate(rows):
            d = np.subtract(rows[min(k + 1, len(rows) - 1)][:3], rows[max(k - 1, 0)][:3])
            d = d / np.linalg.norm(d)
            across = unit(np.cross(d, [0, 1, 0])[None, :])[0]
            back = np.cross(across, d)
            for j in range(sections):
                angle = j * np.pi * 2 / sections
                p = np.array([cx, cy, cz]) + ry * np.cos(angle) * back + rz * np.sin(angle) * across
                points.append(p * [sign, 1, 1])
                owners.append(SLOTS["Hand" + side])
        faces = []
        for k in range(len(rows) - 1):
            ring = start + k * sections
            for j in range(sections):
                i = ring + j
                nxt = ring + (j + 1) % sections
                faces.extend([(i, nxt, i + sections), (i + sections, nxt, nxt + sections)])
        end = start + (len(rows) - 1) * sections
        for j in range(1, sections - 1):
            faces.extend([(start, start + j + 1, start + j), (end, end + j, end + j + 1)])
        indices.extend(faces if sign > 0 else [face[::-1] for face in faces])

    for sign, side in SIDES:
        sel = old[:, 0] * sign > 450
        palm = old[sel]
        wrist = asset.bind[SLOTS["Hand" + side], :3, 3] * 1000
        base = abs(wrist[0])
        along = sign * palm[:, 0]
        end = along.max()
        cy, cz = (np.percentile(palm[:, 1:], [1, 99], axis=0)).mean(axis=0)
        spread = np.ptp(palm[:, 2])
        # Keep a buried wrist overlap. Narrow the mitten only after the cuff.
        start = base - 12
        length = 77 if style != "original" else 64
        gain = (base + length - start) / (end - start)
        t = smooth(start, end - 15, along)
        p = palm.copy()
        p[:, 0] = sign * (along + (gain - 1) * np.maximum(along - start, 0))
        p[:, 1] = cy + (palm[:, 1] - cy) * (1 - 0.40 * t) - 3 * t
        p[:, 2] = cz + (palm[:, 2] - cz) * (1 + (96 / spread - 1) * t)
        positions[sel] = p * 0.001
        n = asset.attribute(a["NORMAL"])
        scale = np.column_stack(
            [np.where(along > start, gain, 1.0), 1 - 0.40 * t, 1 + (96 / spread - 1) * t]
        )
        n[sel] = unit(n[sel] / scale)
        if "TANGENT" in a:
            tangent = asset.attribute(a["TANGENT"])
            tangent[sel, :3] = unit(tangent[sel, :3] * scale)
        knuckles = base + length - 20
        for j, reach in enumerate((57, 70, 75, 68)):
            z = cz + 21 * (j - 1.5)
            curve = 10 + 2.5 * (3 - j)
            digit(
                [
                    (knuckles + f * reach, cy - 2 - curve * f * f, z + (j - 1.5) * 3 * f, ry, rz)
                    for f, ry, rz in (
                        (0, 18, 12),
                        (0.26, 18, 11.6),
                        (0.50, 16, 10.9),
                        (0.80, 14, 10),
                        (0.94, 11, 8.7),
                        (1, 5, 4.5),
                    )
                ],
                sign,
                side,
            )
        digit(
            [
                (base + dx, cy + dy, cz + dz, ry, rz)
                for dx, dy, dz, ry, rz in [
                    (22, -4, 24, 17, 15),
                    (36, -10, 38, 18, 15),
                    (50, -15, 51, 16, 14),
                    (66, -21, 59, 14, 12),
                    (78, -27, 60, 12, 11),
                    (84, -28, 59, 6, 6),
                ]
            ],
            sign,
            side,
        )
    asset.bounds(a["POSITION"], positions)
    pos = np.asarray(points) * 0.001
    idx = np.asarray(indices)
    tri = pos[idx]
    normals = np.zeros_like(pos)
    crosses = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    for j in range(3):
        np.add.at(normals, idx[:, j], crosses)
    joints = np.zeros((len(pos), 4), dtype=np.uint8)
    joints[:, 0] = owners
    weights = np.zeros((len(pos), 4))
    weights[:, 0] = 1
    attributes = {
        "POSITION": asset.append(pos, "VEC3", 5126),
        "NORMAL": asset.append(unit(normals), "VEC3", 5126),
        "TEXCOORD_0": asset.append(np.tile(color, (len(pos), 1)), "VEC2", 5126),
        "JOINTS_0": asset.append(joints, "VEC4", 5121),
        "WEIGHTS_0": asset.append(weights, "VEC4", 5126),
    }
    asset.bounds(attributes["POSITION"], pos.astype(np.float32))
    asset.add_surface("Hands - fingers and thumbs", attributes, idx, {"baseColorTexture": texture})
    return len(idx)
