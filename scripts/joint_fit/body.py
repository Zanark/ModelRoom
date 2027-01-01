"""Fit the moving soft tissue and clothing around the new rest landmarks (mm)."""

import numpy as np
from scipy.spatial import ConvexHull

from .asset import SIDES, SLOTS

# Pelvis, socket, knee, upper arm, elbow and wrist centers. Keep each
# family's ankle, foot, torso, neck, face and finger proportions.
FITS = {
    "original": (
        813,
        (105, 771, -12),
        (170, 468, 18),
        (206, 1273, -12),
        (444, 1266, -28),
        (684, 1256, -16),
    ),
    "detailed": (
        838,
        (113, 773, -9),
        (177, 474, 18),
        (188, 1291, 0),
        (395, 1287, -20),
        (603, 1281, -10),
    ),
    "retro": (
        841,
        (117, 776, -5),
        (178, 474, 24),
        (191, 1332, 0),
        (408, 1309, -20),
        (617, 1280, -4),
    ),
    "chibi": (470, (117, 433, -5), (143, 268, 19), (216, 788, 0), (408, 781, -18), (642, 769, -8)),
    "cat": (466, (116, 431, -5), (140, 268, 18), (216, 788, 0), (408, 781, -18), (642, 769, -8)),
    "signature": (
        794,
        (108, 748, -7),
        (166, 448, 21),
        (183, 1296, 0),
        (401, 1264, -20),
        (600, 1233, -2),
    ),
}


def smooth(a, b, x):
    f = np.clip((x - a) / (b - a), 0, 1)
    return f * f * (3 - 2 * f)


def landmarks(style):
    pelvis, *points = FITS[style]
    result = {"Hips": (0, pelvis, 0)}
    for sign, side in SIDES:
        for name, (x, y, z) in zip(
            ("UpperLeg", "LowerLeg", "UpperArm", "LowerArm", "Hand"), points, strict=True
        ):
            result[name + side] = (sign * x, y, z)
    return result


def unit(v):
    return v / np.maximum(1e-10, np.linalg.norm(v, axis=1, keepdims=True))


def seat(points, style):
    """Round the cloth behind the sockets, fading out before the waist and pockets."""
    _, (cx, cy, _), *_ = FITS[style]
    small = style in ("cat", "chibi")
    r = 0.62 if small else 1
    depth = {"cat": 16, "chibi": 24, "original": 30, "retro": 39, "signature": 34, "detailed": 60}[
        style
    ]

    def displacement(p):
        x, y, z = p.T
        x = np.abs(x) / cx
        h = (y - cy) / r
        shape = (0.58 + 0.42 * np.exp(-(((x - 0.84) / 0.61) ** 2))) * (1 - smooth(1.22, 1.99, x))
        profile = smooth(-165, -42, h) * (1 - smooth(-34, 61, h))
        delta = depth * shape * profile
        drop = 0
        if style == "detailed":
            # Ease the sharp shelf below the waistband. Drop the central
            # seam a little further than the sides instead of stretching
            # the upper thigh directly into a horizontal belt.
            delta += 14 * np.exp(-(((h - 68) / 19) ** 2)) * (1 - smooth(1.14, 1.69, x))
            drop = -(14 + 23 * np.exp(-((x / 0.61) ** 2))) * np.exp(-(((h + 23) / 82) ** 2))
            drop *= (1 - smooth(1.10, 1.8, x)) * (1 - smooth(32, 86, h))
            drop *= 0.49 + 0.51 * smooth(-50, 50, -z)
        shift = np.zeros_like(p)
        shift[:, 1] = drop
        shift[:, 2] = -delta * smooth(8, 87, -z)
        return shift

    shift = displacement(points)
    jacobian = np.stack(
        [(displacement(points + axis) - displacement(points - axis)) * 0.5 for axis in np.eye(3)],
        axis=2,
    ) + np.eye(3)
    if np.any(np.linalg.det(jacobian) <= 0):
        raise ValueError("Folded seat surface.")
    points += shift
    return shift, jacobian


def set_weights(slots, weights, selection, x, roles):
    active = selection.nonzero()[0]
    if not len(active):
        return
    slots[active] = 0
    weights[active] = 0
    for j, (role, influence) in enumerate(roles):
        value = np.clip(influence[active], 0, 1)
        value[value < 1e-6] = 0
        side = (
            SLOTS[role]
            if role in SLOTS
            else np.where(x[active] > 0, SLOTS[role + ".L"], SLOTS[role + ".R"])
        )
        slots[active, j] = np.where(value > 0, side, 0)
        weights[active, j] = value
    weights[active] /= weights[active].sum(axis=1)[:, None]


def support_ankles(asset):
    """Bridge the PS1 copy's disconnected heel and sole fragments under the ankle."""
    shoe = [p["attributes"] for name, _, p in asset.surface if name.startswith("Sneakers")]
    coords, normals, indices, slots, weights = [], [], [], [], []
    for sign, _ in SIDES:
        points = np.concatenate([asset.attribute(a["POSITION"]) for a in shoe])
        chosen = np.flatnonzero(points[:, 0] * sign > 0)
        center = points[chosen].mean(axis=0)
        shell = center + (points[chosen] - center) * [0.89, 0.91, 0.90]
        hull = ConvexHull(shell)
        faces = hull.simplices.copy()
        tri = shell[faces]
        normal = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        flip = (normal * hull.equations[:, :3]).sum(axis=1) < 0
        faces[flip] = faces[flip, ::-1]
        ids = faces.ravel()
        indices.extend(range(len(coords), len(coords) + len(ids)))
        coords.extend(shell[ids])
        normals.extend(np.repeat(hull.equations[:, :3], 3, axis=0))
        for field, dest in (("JOINTS_0", slots), ("WEIGHTS_0", weights)):
            dest.extend(np.concatenate([asset.attribute(a[field]) for a in shoe])[chosen[ids]])
    attrs = {
        "POSITION": asset.append(coords, "VEC3", 5126),
        "NORMAL": asset.append(normals, "VEC3", 5126),
        "JOINTS_0": asset.append(slots, "VEC4", 5121),
        "WEIGHTS_0": asset.append(weights, "VEC4", 5126),
    }
    asset.bounds(attrs["POSITION"], np.asarray(coords, dtype=np.float32))
    asset.add_surface(
        "Sneakers - ankle lining", attrs, indices, {"baseColorFactor": [0.38, 0.29, 0.23, 1]}
    )
    return len(indices) // 3


def center_sleeves(asset, attributes, points):
    # The two Assembled cuffs were cut on different diagonals. The back
    # of the right sleeve misses the forearm centerline by almost 100 mm.
    x, y, z = points.T
    along = np.abs(x)
    mask = (along > 215) & (y > 1100)
    t = np.clip((along[mask] - 215) / 336, 0, 1)
    sign = np.sign(x[mask])
    blend = t * t * (3 - 2 * t)
    slope = sign * 6 * t * (1 - t) / 336
    vector = np.column_stack(
        (sign * 33, np.where(sign < 0, 8, 19), np.where(sign < 0, 82, -28) - 0.18 * z[mask])
    )
    asset.attribute(attributes["POSITION"])[mask] = (points[mask] + blend[:, None] * vector) * 0.001
    jacobian = np.tile(np.eye(3), (len(t), 1, 1))
    jacobian[:, :, 0] += slope[:, None] * vector
    jacobian[:, 2, 2] -= 0.18 * blend
    normals = asset.attribute(attributes["NORMAL"])
    normals[mask] = unit(np.einsum("ni,nij->nj", normals[mask], np.linalg.inv(jacobian)))
    tangent = asset.attribute(attributes["TANGENT"])
    tangent[mask, :3] = unit(np.einsum("nij,nj->ni", jacobian, tangent[mask, :3]))


def fit(asset, style, *, asymmetric=False):
    _, (_, hip, _), (_, knee, _), _, (elbow, _, _), (wrist, _, _) = FITS[style]
    asset.set_binds(landmarks(style))
    small = style in ("cat", "chibi")
    seat_points = 0
    max_depth = 0
    for name, _, prim in asset.surface:
        a = prim["attributes"]
        position = asset.attribute(a["POSITION"])
        slots = asset.attribute(a["JOINTS_0"])
        weights = asset.attribute(a["WEIGHTS_0"])
        if np.any(asset.origin):
            position[:] -= asset.origin
        p = position.astype(float) * 1000
        x, y, z = p.T
        ax = np.abs(x)
        if asymmetric and name.startswith("Hoodie -"):
            center_sleeves(asset, a, p)
        if style == "cat":
            if name.startswith("Slippers"):
                toe = smooth(51, 145, z)
                set_weights(slots, weights, y < 110, x, [("Foot", 1 - toe), ("Toes", toe)])
            elif name.startswith("Hood -"):
                # The cat's neck is sewn into the hood mesh. Keep the rolled
                # edge on Chest, not on the turning head.
                neck = smooth(882, 952, y)
                set_weights(
                    slots,
                    weights,
                    (y > 880) & (ax < 125) & (np.abs(z) < 125),
                    x,
                    [("Chest", 1 - neck), ("Neck", neck)],
                )
        if style == "original" and name.startswith("Hoodie"):
            # The original single cloth atlas shares shirt, skin and laces.
            # Thigh heat had reached the back of the sweatshirt.
            spine = smooth(894, 1000, y)
            chest = smooth(1010, 1140, y)
            set_weights(
                slots,
                weights,
                (y > 810) & (y < 1150),
                x,
                [("Hips", 1 - spine), ("Spine", spine - chest), ("Chest", chest)],
            )
        if name.startswith(("Cargo", "Pants")):
            if style == "detailed":
                # The original cuff ends above the shoe collar. Give the back
                # more overlap than the lace side as the ankle plantarflexes.
                depth = 38 - 13 * smooth(-28, 82, z)
                position[:, 1] -= 0.001 * depth * (1 - smooth(186, 275, y))
            upper = (y > knee - 109) & (y < 910)
            rest = p[upper].copy()
            shift, jacobian = seat(rest, style)
            moved = np.any(shift != 0, axis=1)
            change = upper.nonzero()[0][moved]
            if len(change):
                max_depth = max(max_depth, float(-shift[:, 2].min()))
                seat_points += len(change)
                position[change] = rest[moved] * 0.001
                d = jacobian[moved]
                normals = asset.attribute(a["NORMAL"])
                n = normals[change].astype(float)
                normals[change] = unit(np.einsum("ni,nij->nj", n, np.linalg.inv(d)))
                if "TANGENT" in a:
                    tangents = asset.attribute(a["TANGENT"])
                    t = tangents[change, :3].astype(float)
                    tangents[change, :3] = unit(np.einsum("nij,nj->ni", d, t))
            length = hip - knee
            level = (y - hip) / length
            rear = smooth(-20, 87, -z)
            pelvis = smooth(-0.26 - 0.28 * rear, 0.17 - 0.24 * rear, level)
            # The center seam belongs to the pelvis, not to one arbitrary thigh.
            pelvis = np.maximum(pelvis, (1 - smooth(12, 68, ax)) * smooth(-0.37, -0.10, level))
            shin = 1 - smooth(knee - 0.27 * length, knee + 0.27 * length, y)
            set_weights(
                slots,
                weights,
                upper,
                x,
                [("Hips", pelvis), ("UpperLeg", 1 - pelvis - shin), ("LowerLeg", shin)],
            )
        if name.startswith(("Hoodie", "Sleeve", "Hands", "Paws", "Skin", "Body", "Cuffs")):
            # The cuff and loose cloth rotate with the forearm. The palm
            # takes over across the wrist, reaching full control at the knuckles.
            arm = (ax > elbow - 97) & (y > FITS[style][3][1] - 205) & (y < FITS[style][3][1] + 165)
            if small and name.startswith(("Paws", "Hands")):
                arm[:] = False
            lower = smooth(elbow - 72, elbow + 72, ax)
            hand = (
                smooth(wrist - 24, wrist + 46, ax)
                if name.startswith(("Body", "Hands", "Skin")) or style == "original"
                else np.zeros_like(x)
            )
            set_weights(
                slots,
                weights,
                arm,
                x,
                [("UpperArm", 1 - lower), ("LowerArm", lower - hand), ("Hand", hand)],
            )
        if not np.all(np.isfinite(weights)) or not np.allclose(weights.sum(axis=1), 1, atol=1e-5):
            raise ValueError(f"Bad weights in {name}")
        asset.bounds(a["POSITION"], position)
    if not seat_points:
        raise ValueError("No trouser seat found.")
    return {
        "pivotsMm": landmarks(style),
        "seatVertices": seat_points,
        "maxSeatDepthChangeMm": max_depth,
    }
