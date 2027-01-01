"""Paint original, smoothly filtered skin, cotton, twill, suede and hardware swatches."""

import math

import bpy
import numpy as np

SIZE = 2048
CELL = 256
COLORS = {
    "skin": "a96038",
    "warm": "8b482e",
    "neck": "88492b",
    "under": "8a4427",
    "nose": "a45a36",
    "tip": "bf7248",
    "brow": "321b15",
    "eyes": "100e13",
    "root": "161115",
    "nape": "1e1417",
    "deep": "211719",
    "chestnut": "30201d",
    "espresso": "281a19",
    "mahogany": "35231f",
    "ivory": "c1a68c",
    "rim": "d4bda6",
    "shell": "a18a78",
    "side": "866f61",
    "pad": "211e24",
    "padedge": "332e33",
    "felt": "14131a",
    "hinge": "41383a",
    "metal": "716055",
    "welt": "373031",
    "seam": "131115",
    "hem": "1a171a",
    "fluff": "312b2b",
    "black": "201d1f",
    "carbon": "211e20",
    "lining": "131116",
    "cord": "837368",
    "cap": "635349",
    "stitch": "4a403e",
    "olive": "47472e",
    "leaf": "515135",
    "cuff": "3b3c28",
    "fold": "303021",
    "gusset": "2c2d20",
    "piping": "565639",
    "thread": "6b6346",
    "sole": "b89d81",
    "wall": "927b6a",
    "cream": "d5b896",
    "oat": "ad9078",
    "stone": "887060",
    "saddle": "65534a",
    "stripe": "4d3f36",
    "laces": "cebaa0",
    "tread": "514139",
    "rubber": "896f5a",
    "collar": "463530",
    "footbed": "302529",
}


def rgb(value):
    return np.array(tuple(bytes.fromhex(value)), dtype=np.float32) / 255


def wash(tile, color, mask):
    tile += (rgb(color) - tile) * np.clip(mask, 0, 1)[..., None]


def skin(tile, rng):
    y, x = np.mgrid[:512, :512].astype(np.float32)
    x = (x - 255.5) * 360 / 512
    y = 1392 + (y + 0.5) * 400 / 512
    a = abs(x)
    tile[:] = rgb("a85b35")
    wash(tile, "d78b54", 0.47 * np.exp(-((x / 114) ** 2) - ((y - 1543) / 110) ** 2))
    wash(tile, "69321f", 0.61 * np.clip((y - 1562) / 98, 0, 1) + 0.51 * (a / 153) ** 3)
    wash(tile, "83462b", 0.28 * np.exp(-(((a - 65) / 36) ** 2) - ((y - 1587) / 39) ** 2))
    wash(tile, "e49461", 0.25 * np.exp(-(((a - 80) / 60) ** 2) - ((y - 1527) / 27) ** 2))
    wash(tile, "774022", 0.35 * np.exp(-((x / 16) ** 2) - ((y - 1506) / 6) ** 2))
    # Vary the length of the squared tufts rather than pixelating the skin.
    line = np.interp(
        a,
        [0, 10, 17, 29, 37, 53, 58, 74, 82, 97, 104, 117, 122, 134, 141],
        [1453, 1453, 1445, 1446, 1440, 1440, 1450, 1450, 1459, 1460, 1470, 1471, 1485, 1486, 1529],
    )
    line += 1.8 * np.sin(0.23 * x) + 1.1 * np.sin(0.53 * x)
    fuzz = rng.normal(size=x.shape).astype(np.float32)
    wash(tile, "633929", 0.67 * np.clip((line + 11 - y + fuzz * 2) / 16, 0, 1))
    wash(tile, "3c2623", np.clip((line + 4 - y + fuzz * 1.5) / 8, 0, 1) * 0.92)
    wash(tile, "352125", 0.92 * np.clip((a - 122) / 16, 0, 1) * np.clip((1597 - y) / 70, 0, 1))
    for _ in range(520):
        i = int(rng.integers(62, 450))
        j = int((line[0, i] + rng.uniform(-15, 10) - 1392) * 512 / 400)
        color = "7e4b32" if rng.random() < 0.4 else "362123"
        tile[j : j + int(rng.integers(1, 6)), i : i + 2] += 0.32 * (
            rgb(color) - tile[j : j + 5, i : i + 2].mean((0, 1))
        )
    tile += 0.004 * fuzz[..., None]


def paint():
    pixels = np.ones((SIZE, SIZE, 4), dtype=np.float32)
    rng = np.random.default_rng(43617)
    skin(pixels[:512, :512, :3], rng)
    y, x = np.mgrid[:CELL, :CELL].astype(np.float32)
    squares = [(i, j) for j in range(8) for i in range(8) if i > 1 or j > 1]
    offsets = {}
    for name, (i, j) in zip(COLORS, squares):
        tile = pixels[j * CELL : (j + 1) * CELL, i * CELL : (i + 1) * CELL, :3]
        offsets[name] = (i, j)
        tile[:] = rgb(COLORS[name])
        grain = rng.normal(size=x.shape).astype(np.float32)
        frequency = math.tau / CELL
        tone = 0.009 * grain
        if name in {"olive", "leaf", "cuff", "fold", "gusset", "piping"}:
            tone += 0.022 * np.sin((x + 2 * y) * frequency * 51) + 0.012 * np.cos(
                (2 * x - y) * frequency * 27
            )
            tone += 0.017 * np.sin(x * frequency * 3) * np.cos(y * frequency * 2)
            tone += 0.023 * np.cos((x + y * 0.3) * frequency) * np.sin(y * frequency * 1.5)
        elif name in {"carbon", "fluff", "welt", "black", "seam", "lining", "felt", "pad", "padedge"}:
            tone += 0.041 * grain + 0.028 * np.sin(x * frequency * 55) * np.cos(y * frequency * 64)
            tone += 0.027 * np.cos((x + 0.1 * y) * frequency * 2) * np.cos(y * frequency)
        elif name in {"hem", "cord", "laces"}:
            tone += 0.059 * np.cos(x * frequency * 37) + 0.026 * np.sin(y * frequency * 84)
        elif name in {"stone", "saddle", "oat", "stripe", "collar"}:
            tone += 0.019 * grain + 0.013 * np.cos((x + y) * frequency * 5)
        elif name in {"deep", "espresso", "nape", "mahogany", "chestnut", "root"}:
            tone += 0.026 * np.cos((x + 5 * np.sin(y * 0.028)) * 0.59)
            tone += 0.075 * np.cos((x + 11 * np.sin(y * 0.019 + 1)) * 0.062)
            tone += 0.19 * np.exp(-(((y - 155) / 44) ** 2)) - 0.17 * (1 - y / 256)
        elif name == "neck":
            tone -= 0.46 * ((y - 115) / 123) ** 2
        elif name == "eyes":
            tone = -0.1 + 0.37 * (1 - y / CELL) ** 4
        tile *= 1 + tone[..., None]
    assert len(offsets) == len(COLORS)
    image = bpy.data.images.new("Signature - painted cloth and skin", SIZE, SIZE, alpha=False)
    image.pixels.foreach_set(np.clip(pixels, 0, 1).ravel())
    image.update()
    image.pack()
    return image, offsets


class Atlas:
    def __init__(self):
        self.image, self.offsets = paint()

    def material(self, name, roughness, metal):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.use_backface_culling = True
        shader = mat.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = roughness
        shader.inputs["Metallic"].default_value = metal
        bitmap = mat.node_tree.nodes.new("ShaderNodeTexImage")
        bitmap.image = self.image
        bitmap.interpolation = "Linear"
        mat.node_tree.links.new(bitmap.outputs["Color"], shader.inputs["Base Color"])
        return mat

    def polygon(self, name, points, normal):
        if name == "face":
            return [a for x, y, z in points for a in ((x + 180) / 1440, (y - 1392) / 1600)]
        i, j = self.offsets[name]
        side = max(range(3), key=lambda k: abs(normal[k]))
        axis = (2, 1) if side == 0 else (0, 2) if side == 2 else (0, 1)
        uvs = [(p[axis[0]] / 205, p[axis[1]] / 205) for p in points]
        if name in {"root", "nape", "deep", "chestnut", "espresso", "mahogany"}:
            uvs = [(u, (p[1] - 1410) / 468) for (u, _), p in zip(uvs, points, strict=True)]
        if name == "neck":
            uvs = [((x + 130) / 260, max(0.05, min(0.95, (y - 1264) / 203))) for x, y, _ in points]
        if name == "eyes":
            uvs = [(0.5, (y - 1546) / 70) for _, y, _ in points]
        # Wrap the entire polygon together so a seam never samples an adjacent tile.
        u0, v0 = [math.floor(sum(a) / len(a)) for a in zip(*uvs)]
        return [
            v
            for u, w in uvs
            for v in ((i + max(0.04, min(0.96, u - u0))) / 8, (j + max(0.04, min(0.96, w - v0))) / 8)
        ]
