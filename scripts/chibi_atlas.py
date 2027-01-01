"""Paint the chibi UV atlas in sRGB. Coordinates are millimeters, bottom-up."""

import numpy as np

SIZE = 2048
SWATCHES = {
    "ink": "4b262c",
    "line": "7a3a2c",
    "lash": "321d24",
    "lash_light": "794341",
    "brow": "91503a",
    "mouth": "50212b",
    "inside": "933747",
    "tongue": "fa8793",
    "cream": "fff5db",
    "vanilla": "fff4e5",
    "white": "fffdf3",
    "rose": "ef9991",
    "pink": "ffbab1",
    "skin": "fff1e2",
    "copper": "e88143",
    "apricot": "ffab60",
    "cinnamon": "bd552e",
    "toast": "893c29",
    "coffee": "5e3230",
    "ear": "f99757",
    "fluff": "ffecc7",
    "inner_ear": "ef9b82",
    "red": "d93437",
    "wine": "972538",
    "coral": "ff6051",
    "cuff": "ed962f",
    "honey": "ffbc3d",
    "lemon": "ffcf53",
    "gold": "fac353",
    "light": "fff1a4",
    "brass": "bb7334",
    "frame": "8d5032",
    "rim": "d79148",
    "boot": "b55b39",
    "sole": "6d3730",
}
REGIONS = {
    "face": (0, 256, 1024, 768, -460, 922, 920, 770),
    "iris": (1024, 256, 512, 512, -120, -120, 240, 240),
    "chest": (0, 1024, 768, 768, -350, 270, 700, 700),
    "hair": (768, 1024, 1280, 1024, -560, 900, 1120, 1040),
    "nape": (0, 1792, 768, 256, -560, 900, 1120, 1040),
    "ear_tip": (1536, 256, 512, 512, 100, 1450, 450, 600),
}


def uv(name, x=0, y=0):
    if name not in REGIONS:
        return SWATCH_UV[name]
    u, v, width, height, left, low, w, h = REGIONS[name]
    return (
        (u + max(3, min(width - 3, width * (x - left) / w))) / SIZE,
        (v + max(3, min(height - 3, height * (y - low) / h))) / SIZE,
    )


SWATCH_UV = {
    key: ((i % 32 * 64 + 32) / SIZE, (i // 32 * 64 + 32) / SIZE)
    for i, key in enumerate(SWATCHES)
}


def rgb(value):
    return np.array(list(bytes.fromhex(value)), dtype=np.float32) / 255


def blend(pixels, value, mask):
    factor = np.clip(mask, 0, 1)[..., None]
    pixels += (rgb(value) - pixels) * factor


def panel(atlas, name, base):
    u, v, w, h, x0, y0, width, height = REGIONS[name]
    image = atlas[v : v + h, u : u + w, :3]
    image[:] = rgb(base)
    y, x = np.mgrid[:h, :w].astype(np.float32) + 0.5
    return image, x0 + x * width / w, y0 + y * height / h


def face(atlas):
    image, x, y = panel(atlas, "face", "fff4e6")
    x = np.abs(x)
    blend(image, "f4b396", 0.53 * np.clip((y - 1260) / 250, 0, 1))
    blend(image, "ffcaaa", 0.48 * np.clip((1035 - y) / 85, 0, 1))
    blush = np.exp(-(((x - 249) / 96) ** 2) - ((y - 1104) / 64) ** 2)
    blend(image, "ff686c", 1.02 * blush)
    blend(image, "f39e94", 0.38 * np.exp(-((x / 30) ** 2) - ((y - 1136) / 22) ** 2))
    blend(image, "bf735d", (x / 4.6) ** 2 + ((y - 1134) / 3.6) ** 2 < 1)
    for cx, cy in [(224, 1105), (246, 1108), (268, 1110)]:
        blend(
            image,
            "f47074",
            0.58 * (((x - cx - (y - cy) * 0.38) / 3.3) ** 2 + ((y - cy) / 10) ** 2 < 1),
        )
    for cx, cy, r in [(280, 1122, 5), (292, 1118, 2.5)]:
        blend(image, "fff6dd", 0.9 * ((x - cx) ** 2 + (y - cy) ** 2 < r * r))


def eyes(atlas):
    # Highlights are part of the deforming eye, not detached spheres.
    image, x, y = panel(atlas, "iris", "fffdf5")
    blend(image, "e5bebe", (y - 24) / 40)
    r = np.hypot(x / 74, (y - 1) / 82)
    blend(image, "371e29", (1 - r) * 80)
    blend(image, "6a3328", (0.925 - r) * 80)
    inside = r < 0.915
    blend(image, "fba332", inside * (0.21 - y / 69))
    blend(image, "ffdb64", inside * (-0.8 - y / 36))
    angle = np.arctan2(y, x)
    rays = 0.44 + 0.25 * np.sin(29 * angle) + 0.19 * np.cos(57 * angle)
    blend(image, "ffeb9c", 0.39 * rays * inside * (r > 0.60) * (y < 0))
    blend(image, "43202b", inside * ((y + 16) / 58))
    blend(image, "331d29", (1 - np.hypot(x / 45, (y - 11) / 58)) * 28)
    blend(
        image,
        "8b3b2c",
        0.65 * (r < 0.85) * np.exp(-((x / 34) ** 2) - ((y + 42) / 15) ** 2),
    )
    blend(image, "ffe8a1", 0.56 * ((x / 38) ** 2 + ((y + 66) / 18) ** 2 < 1) * inside)
    for cx, cy, radius, color in [
        (-26, 32, 15, "fffdf5"),
        (13, 47, 5.8, "ffeed9"),
        (-43, 8, 4.8, "ffe6cf"),
        (38, -35, 5, "fff5d4"),
    ]:
        blend(image, color, radius + 0.5 - np.hypot(x - cx, y - cy))
    star = np.sqrt(np.abs(x - 30) / 10) + np.sqrt(np.abs(y + 14) / 14)
    blend(image, "ffefa9", (1.04 - star) * 20)


def hair(atlas):
    image, x, y = panel(atlas, "hair", "d36431")
    blend(image, "ef8240", 0.86 * np.exp(-(((y - 1525) / 310) ** 2)))
    blend(image, "ffa654", 0.84 * ((1275 - y) / 305))
    blend(image, "b44928", 0.64 * ((np.abs(x) - 350) / 175))
    blend(
        image,
        "ffac55",
        0.42 * np.exp(-(((x + 158) / 207) ** 2) - ((y - 1690) / 205) ** 2),
    )
    nape, nx, ny = panel(atlas, "nape", "d36431")
    blend(nape, "f59244", 0.8 * np.exp(-(((ny - 1490) / 340) ** 2)))
    blend(nape, "ffa654", 0.75 * ((1275 - ny) / 305))
    blend(nape, "b44928", 0.64 * ((np.abs(nx) - 350) / 175))
    # One curved ribbon of shine across several independent locks.
    line = 1574 + 0.00034 * x * x - 0.034 * x
    w = 17 - 0.00009 * x * x + 2.8 * np.cos(0.025 * x)
    stripe = (np.abs(y - line) < w) & (np.abs(x) < 359)
    for seam in (-291, -184, -139, 53, 170, 254, 275):
        stripe &= np.abs(x - seam + (y - line) * 0.64) > (6 if seam == 53 else 3.8)
    blend(image, "fff4b2", 0.78 * stripe)
    blend(image, "fff5d9", 0.58 * stripe * (np.abs(x + 57) < 63))
    for cx, cy, r in [(-256, 1652, 7), (-227, 1646, 3), (260, 1617, 5)]:
        blend(image, "ffed9b", (x - cx) ** 2 + (y - cy) ** 2 < r * r)
    ear, x, y = panel(atlas, "ear_tip", "f58e46")
    blend(ear, "ffb863", 0.72 * (1930 - y) / 250)
    blend(ear, "542730", y > 1936 + 8 * np.sin(x * 0.05) - 0.4 * (x - 425))


def sweater(atlas):
    image, x, y = panel(atlas, "chest", "ffca4a")
    blend(image, "ffc340", 0.73 * (y - 600) / 230)
    blend(image, "ffdd6f", 0.75 * (465 - y) / 140)
    blend(image, "f1a02a", 0.42 * (np.abs(x) - 205) / 88)
    # Small embroidered fox patch with a cream bib and two star stitches.
    y = y - 556
    a = np.abs(x)
    for scale, color in [(1.08, "ffefb7"), (1, "954327"), (0.935, "e97534")]:
        u, v = a / scale, y / scale
        patch = (u / 89) ** 2 + (v / 66) ** 2 < 1
        patch |= (v < 104 - np.abs(u - 60) * 1.86) & (v > 3) & (u < 80 - 0.15 * v)
        blend(image, color, patch)
    blend(image, "ffefcf", patch & (y < 11 - 30 * np.exp(-((x / 40) ** 2))))
    blend(image, "ffb996", (y > 39) & (y < 76 - 1.8 * np.abs(a - 55)))
    blend(image, "4f2830", ((a - 38) / 6) ** 2 + ((y - 6) / 9) ** 2 < 1)
    blend(image, "f98770", ((a - 54) / 10) ** 2 + ((y + 10) / 6) ** 2 < 1)
    blend(image, "562733", (x / 8) ** 2 + ((y + 16) / 5) ** 2 < 1)
    blend(image, "562733", (a < 16) & (np.abs(y + 25 - 0.11 * (a - 8) ** 2) < 2.3))
    for dx, dy, r in [(-124, 25, 13), (116, 49, 17), (137, -4, 7)]:
        blend(image, "fffae0", np.abs(x - dx) + 0.72 * np.abs(y - dy) < r)


def create_atlas(bpy):
    pixels = np.ones((SIZE, SIZE, 4), dtype=np.float32)
    for name, (u, v) in SWATCH_UV.items():
        x, y = int(SIZE * u), int(SIZE * v)
        pixels[y - 32 : y + 32, x - 32 : x + 32, :3] = rgb(SWATCHES[name])
    face(pixels)
    eyes(pixels)
    hair(pixels)
    sweater(pixels)
    image = bpy.data.images.new(
        "Chibi - marmalade and custard", SIZE, SIZE, alpha=False
    )
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    return image
