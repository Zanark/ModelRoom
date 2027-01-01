"""Retain the open face; shape the closed lids. Only the Ink copy gets a new headset palette."""

from io import BytesIO

import numpy as np
from PIL import Image

from .body import unit


def curve_lids(asset, cat):
    (eyes,) = [(m, p) for name, m, p in asset.surface if name.startswith("Eyes -")]
    mesh, primitive = eyes
    a = primitive["attributes"]
    positions = asset.attribute(a["POSITION"])
    normals = asset.attribute(a["NORMAL"])
    center, radius, extra, drop = (
        (0.175, 0.100, 0.023, 0.009) if cat else (0.181, 0.065, 0.027, 0.012)
    )
    names = mesh["extras"]["targetNames"]
    for side, sign in (("L", 1), ("R", -1)):
        target = primitive["targets"][names.index("TR_Blink_" + side)]
        ids, delta = asset.sparse(target["POSITION"])
        x = positions[ids, 0]
        assert np.all(sign * x > 0)
        u = (np.abs(x) - center) / radius
        # Carry the full lash, including the cat's compressed iris, along
        # a smooth arch. Leave the outer flicks tangent to the same tips.
        rise = extra * np.maximum(0, 1 - u * u) - drop
        delta[:, 1] += rise
        if not cat:
            delta[:, 1] += 0.035 * (positions[ids, 1] - 1.208)
        delta[:, 2] += 0.034 * rise
        asset.bounds(target["POSITION"], delta, sparse=True)
        indices, normal_delta = asset.sparse(target["NORMAL"])
        x = positions[indices, 0]
        u = (np.abs(x) - center) / radius
        changed = (sign * x > 0) & (np.abs(u) < 1)
        closed = normals[indices[changed]] + normal_delta[changed]
        slope = -2 * sign * extra * u[changed] / radius
        closed[:, 0] -= slope * (closed[:, 1] + 0.034 * closed[:, 2])
        normal_delta[changed] = unit(closed) - normals[indices[changed]]
    return round((0.025 if cat else 0.007) + extra, 3)


# RGB samples from the eight swatches on the supplied headphone blueprint.
SHELL = (216, 193, 170)
BAND = (185, 156, 131)
SLIDER = (163, 136, 115)
CUSHION = (40, 39, 42)
LINER = (34, 35, 37)
INNER = (79, 75, 77)
INK = (31, 34, 37)
METAL = (140, 133, 130)


def headphones(asset):
    image = Image.open(BytesIO(asset.image()))
    assert image.size == (2048, 2048) and image.mode in ("RGB", "RGBA")
    pixels = np.array(image)
    # Only the shell owned this top-right island. Redrawing the old warm
    # graphite region would also recolor the fingertips, jaw and shoes.
    tile = pixels[:384, 1536:, :3]
    y, x = np.mgrid[:384, :512]
    grain = pixels[256:640, :512, 0].astype(float)
    grain = np.clip((grain - grain.mean()) / max(1, grain.std()), -2, 2)
    tile[:] = SHELL
    u, v = (x - 164) / 112, (y - 188) / 118
    edge = np.maximum.reduce((np.abs(u), np.abs(v), (0.99 * np.abs(u) + np.abs(v)) / 1.52))
    side = (v > 0.55) | (u < -0.78)
    tile[edge > 1] = BAND
    tile[(edge > 1) & side] = SLIDER
    tile[edge > 1.22] = INNER
    tile[(edge > 0.84) & (edge <= 1) & side] = (197, 169, 144)
    tile[(edge > 0.84) & (edge <= 1) & ~side] = (231, 208, 185)
    stroke = np.abs(edge - 1.01) < 0.036 + 0.009 * grain
    tile[stroke] = np.clip(np.array(INNER) + grain[stroke, None] * 12, 0, 255)
    # Separate strips for the band, two recessed sliders and dry outlines.
    band = tile[:, 336:424]
    band[:] = BAND
    band[:, 11:70] = SHELL
    band[:, 70:] = SLIDER
    band[280:] = SLIDER
    band[280:297] = METAL
    band[297:305] = INNER
    band[344:] = INNER
    band[363:] = INK
    tile[:, 424:] = np.clip(np.array(INK) + grain[:, 424:, None] * 9, 0, 255)
    tile[10:92, 440:501] = CUSHION
    tile[107:184, 440:501] = LINER

    roles = 0
    for name, _, p in asset.surface:
        attrs = p["attributes"]
        uv = asset.attribute(attrs["TEXCOORD_0"])
        if not name.startswith("Supplied headphones"):
            assert not np.any((uv[:, 0] > 0.75) & (uv[:, 1] < 0.1875))
            continue
        roles += 1
        _, height, depth = asset.attribute(attrs["POSITION"]).T
        shell = "ivory" in name
        surface = uv[:, 1] < 0.1875 if shell else uv[:, 0] > 0.75
        triangles = asset.attribute(p["indices"]).reshape(-1, 3)
        assert np.all(np.ptp(surface[triangles].astype(int), axis=1) == 0)
        local = np.empty_like(uv)
        if shell:
            arch = surface & (height > 1.46)
            cup = surface & ~arch
            local[cup, 0] = 164 + np.clip((depth[cup] + 0.052) * 723, -154, 154)
            local[cup, 1] = 188 - np.clip((height[cup] - 1.201) * 895, -178, 178)
            local[arch, 0] = 380 + np.clip((depth[arch] + 0.052) * 435, -40, 40)
            local[arch, 1] = np.clip(370 - (height[arch] - 1.49) * 716, 7, 376)
        else:
            local[surface, 0] = 470
            local[surface, 1] = np.where(height[surface] > 1.48, 145, 51)
        # Reuse the existing oblique mapping for pressure on the reversed hull.
        outline = uv[~surface]
        t = (outline - outline.min(axis=0)) / np.ptp(outline, axis=0)
        local[~surface] = [431, 193] + t * [72, 181]
        uv[:] = (local + [1536, 0]) / 2048
    assert roles == 2
    stream = BytesIO()
    Image.fromarray(pixels).save(stream, format="PNG")
    return stream.getvalue()
