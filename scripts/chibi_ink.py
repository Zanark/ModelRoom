"""Solid color blocks and skinned dry-crayon contours for the oversized copy."""

import math

import bmesh
import bpy
import numpy as np
from chibi_atlas import rgb
from chibi_crayon import paper

PALETTE = {
    "skin": "d89260",
    "brows": "532636",
    "hair": "59343b",
    "headband": "f4d6aa",
    "foam": "362134",
    "sole": "fde4be",
    "suede": "b78670",
    "laces": "fff0ce",
    "trim": "8d5650",
    "olive": "818151",
    "black": "000000",
}


def fill(name):
    row, col = divmod(list(PALETTE).index(name), 8)
    return (1568 + 64 * col) / 2048, (1568 + 64 * row) / 2048


def fringe(plane, pigment, wax):
    """Taper the inside seams along the actual swept locks in front projection."""
    plane[:] = rgb(PALETTE["hair"])
    paths = [
        [(-448, 1583), (-341, 1562), (-222, 1573), (-128, 1631)],
        [(-259, 1418), (-246, 1494), (-220, 1546), (-184, 1576)],
        [(11, 1406), (-12, 1479), (-30, 1541), (9, 1615)],
        [(-113, 1727), (-51, 1648), (118, 1653), (202, 1676)],
        [(195, 1676), (280, 1695), (340, 1756), (393, 1799)],
        [(253, 1591), (321, 1552), (373, 1495), (400, 1378)],
        [(-103, 1740), (-207, 1709), (-302, 1744), (-375, 1802)],
        [(374, 1364), (350, 1285), (369, 1207), (389, 1171)],
        [(-355, 1365), (-327, 1297), (-352, 1239), (-375, 1179)],
    ]
    for path in paths:
        for t in np.linspace(0, 1, 125):
            x, y = np.dot(
                [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t**3], path
            )
            u, v = (x + 630) * 1024 / 1260, (y - 895) * 1024 / 1260
            i, j = int(u), int(v)
            region = np.s_[j - 12 : j + 13, i - 12 : i + 13]
            dy, dx = np.ogrid[j - 12 : j + 13, i - 12 : i + 13]
            r = (2 + 5 * np.sin(t * math.pi) ** 0.67) + 2.5 * wax[region]
            stroke = (dx - u) ** 2 + (dy - v) ** 2 < r * r
            plane[region][stroke] = pigment[region][stroke]


def hoodie_ink(pixels, wax, pits):
    # The hoodie owns one monochrome atlas column. Black stays unmarked
    # except for the pocket, hem and shoulder lines, even between UV islands.
    graphite = np.clip(0.46 + 0.39 * wax + 0.32 * pits, 0.14, 0.78)
    pixels[1664:, 1024:1536, :3] = graphite[:384, :512, None]
    top = pixels[1024:1536, 1024:1536, :3]
    top[:] = 0
    y, x = np.mgrid[:512, :512].astype(np.float32)
    x = np.abs((x + 0.5) / 512 - 0.5) * 800
    y = 220 + (y + 0.5) / 512 * 780
    pocket = np.minimum.reduce([y - 418, 586 - y, (202 - 0.5 * (y - 418) - x) * 0.89])
    grain = wax[:512, :512]
    seam = (abs(y - 372) < 8 + 4 * grain) | (abs(pocket) < 8 + 4 * grain)
    # Raglan seams separate the lowered, black-on-black sleeves from the chest.
    side = 183 + 0.31 * (744 - y) + 9 * np.sin((y - 420) / 107)
    taper = np.clip(np.minimum(y - 396, 754 - y) / 40, 0, 1)
    seam |= abs(x - side) < taper * (9 + 4 * grain)
    top[seam] = graphite[:512, :512][seam, None]
    cuffs = pixels[1536:1664, 1024:1536, :3]
    cuffs[:] = 0
    dist = np.abs(np.arange(512) - 255)
    bands = np.abs(dist - 90) < 19 + 9 * grain[:128]
    cuffs[bands] = graphite[:128, :512][bands, None]


def drawing():
    pixels = np.ones((2048, 2048, 4), dtype=np.float32)
    for name, color in PALETTE.items():
        x, y = (int(v * 2048) for v in fill(name))
        pixels[y - 32 : y + 32, x - 32 : x + 32, :3] = rgb(color)
    wax, pits = paper()
    dark = pixels[1024:, :1024, :3]
    dark[:] = (
        rgb("2c192f") + wax[..., None] * rgb("321f34") + pits[..., None] * rgb("603f55")
    )
    warm = pixels[1024:1536, 1536:, :3]
    warm[:] = (
        rgb("6c3435")
        + wax[:512, :512, None] * rgb("543336")
        + pits[:512, :512, None] * rgb("80554e")
    )
    fringe(pixels[:1024, 1024:, :3], dark, wax)
    # Pigment is confined to the perimeter and seam masks. The face, cloth
    # and pocket interiors use constant swatches, never a grain overlay.
    y, x = np.mgrid[:1024, :1024].astype(np.float32)
    x = ((x + 0.5) / 1024 - 0.5) * 960
    y = 880 + (y + 0.5) / 1024 * 960
    face = pixels[:1024, :1024, :3]
    face[:] = rgb(PALETTE["skin"])
    jaw = 979 + 69 * (np.abs(x) / 370) ** 3.2
    blocks = np.floor(np.abs(x) / 15)
    line = y < jaw + 7 * np.sin(blocks * 2.57) + 5 * np.cos(blocks * 1.85) + wax * 6
    face[line] = (rgb("663434") + wax[..., None] * rgb("553333"))[line]
    face[(np.abs(x) < 14) & (y > 1135) & (y < 1159 - np.abs(x) * 1.68)] = rgb("b86c47")
    hoodie_ink(pixels, wax, pits)
    # A separate side projection follows the outer headphone panels.
    cup = pixels[1664:2048, 1536:2048, :3]
    dy, dx = np.mgrid[:384, :512].astype(np.float32)
    d = ((np.abs(dx - 256) / 123) ** 3 + (np.abs(dy - 192) / 114) ** 3) ** (1 / 3)
    cup[:] = rgb(PALETTE["headband"])
    cup[d < 1] = rgb("ffeaca")
    border = np.abs(d - 1) < 0.065 + 0.025 * wax[:384, :512]
    cup[border] = warm[:384][border]
    image = bpy.data.images.new(
        "Zanark - ink contours and flat color", 2048, 2048, alpha=False
    )
    image.pixels.foreach_set(np.clip(pixels, 0, 1).ravel())
    image.update()
    image.pack()
    return image


def material(obj, image):
    mat = bpy.data.materials.new(obj.name + " / illustration")
    mat.use_nodes = True
    mat.use_backface_culling = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    # A standard emissive color map keeps the graphic fills flat in both
    # renderers without an unlit extension or a local-only shader.
    shader.inputs["Base Color"].default_value = (0, 0, 0, 1)
    shader.inputs["Metallic"].default_value = 1
    shader.inputs["Roughness"].default_value = 1
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    mat.node_tree.links.new(tex.outputs["Color"], shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = 1
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def stroke_width(p):
    x, y, z = p
    return (
        1
        + 0.065 * math.sin(98 * x + 36 * z)
        + 0.09 * math.sin(111 * y - 65 * x)
        + 0.055 * math.cos(142 * z + 51 * y)
    )


def expand_existing(obj, width):
    """Thicken the inside-out shell and carry the change into every key."""
    mesh = obj.data
    half = len(mesh.vertices) // 2
    for i in range(half):
        original, shell = mesh.vertices[i], mesh.vertices[half + i]
        direction = shell.co - original.co
        shift = (
            direction.normalized() * (width * 0.001 * stroke_width(original.co))
            - direction
        )
        shell.co += shift
        if mesh.shape_keys:
            for key in mesh.shape_keys.key_blocks:
                key.data[half + i].co += shift
    mesh.update()
    return half


def outline(obj, width):
    """Keep the stroke and the original in the same four-slot skin surface."""
    mesh = obj.data
    if mesh.has_custom_normals:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    count = len(mesh.vertices)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    copy = bmesh.ops.duplicate(bm, geom=[*bm.verts, *bm.edges, *bm.faces])["geom"]
    bm.normal_update()
    shell = [item for item in copy if isinstance(item, bmesh.types.BMVert)]
    rim = [item for item in copy if isinstance(item, bmesh.types.BMFace)]
    for v in shell:
        v.co += v.normal * (0.001 * width * stroke_width(v.co))
        if obj.name.startswith("Sneakers"):
            v.co.z = max(0, v.co.z)
    bmesh.ops.reverse_faces(bm, faces=rim)
    bm.verts.index_update()
    assert len(shell) == count and all(v.index >= count for v in shell)
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    return count


def line_uv(x, y, z, ink="plum"):
    # Oblique mapping keeps the marks readable on a thin, almost edge-on hull.
    u = 0.5 + 0.34 * (x + 0.61 * z)
    v = 0.5 + 0.32 * (y - 1 - 0.54 * z)
    if ink == "grey":
        return 0.5 + u * 0.25, 0.8125 + v * 0.1875
    if ink == "warm":
        return 0.75 + u * 0.25, 0.5 + v * 0.25
    return u * 0.5, 0.5 + v * 0.5


def finish(obj, image, role, split, ink="plum"):
    mesh = obj.data
    points = np.empty((len(mesh.vertices), 3), dtype=np.float32)
    mesh.vertices.foreach_get("co", points.ravel())
    x, y, z = points[:, 0], points[:, 2], -points[:, 1]
    uv = np.zeros((len(points), 2), dtype=np.float32)
    if role == "face":
        uv[:, 0] = np.clip(0.5 + x / 0.96, 0.01, 0.99) * 0.5
        uv[:, 1] = np.clip((y - 0.88) / 0.96, 0.01, 0.99) * 0.5
    elif role == "hair":
        uv[:, 0] = 0.5 + 0.5 * np.clip((x + 0.63) / 1.26, 0.01, 0.99)
        uv[:, 1] = 0.5 * np.clip((y - 0.895) / 1.26, 0.01, 0.99)
    elif role == "headband":
        uv[:, 0] = 0.75 + 0.25 * np.clip((z + 0.052) / 0.54 + 0.5, 0.01, 0.99)
        uv[:, 1] = 0.8125 + 0.1875 * np.clip((y - 1.215) / 0.405 + 0.5, 0.01, 0.99)
    elif role == "cuffs":
        uv[:, 0] = 0.5 + 0.25 * np.clip((np.abs(x) - 0.560) / 0.2, 0.01, 0.99)
        uv[:, 1] = 0.75 + 0.0625 * np.clip((y - 0.55) / 0.42, 0.04, 0.96)
    elif role == "shirt":
        uv[:, 0] = 0.5 + 0.25 * (0.5 + x / 0.8)
        uv[:, 1] = 0.5 + 0.25 * np.clip((y - 0.22) / 0.78, 0.01, 0.99)
    elif role:
        uv[:] = fill(role)
    uv[split:, 0], uv[split:, 1] = line_uv(x[split:], y[split:], z[split:], ink)
    loops = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get("vertex_index", loops)
    layer = mesh.uv_layers.active
    if role is None:
        coords = np.empty((len(loops), 2), dtype=np.float32)
        layer.data.foreach_get("uv", coords.ravel())
        mask = loops >= split
        coords[mask] = uv[loops[mask]]
    else:
        coords = uv[loops]
        if role in ("hair", "shirt"):
            # Switch regions per triangle, never through an intervening tile.
            centers = np.empty((len(mesh.polygons), 3), dtype=np.float32)
            counts = np.empty(len(mesh.polygons), dtype=np.int32)
            mesh.polygons.foreach_get("center", centers.ravel())
            mesh.polygons.foreach_get("loop_total", counts)
            if role == "hair":
                coords[(loops < split) & np.repeat(centers[:, 1] > -0.074, counts)] = (
                    fill("hair")
                )
            else:
                # Continue the ribbed hem, but not the pocket, around the back.
                back = (centers[:, 1] > 0) & (centers[:, 2] > 0.394)
                coords[(loops < split) & np.repeat(back, counts), 0] = 0.74
    assert np.isfinite(coords).all() and coords.min() >= 0 and coords.max() <= 1
    layer.data.foreach_set("uv", coords.ravel())
    material(obj, image)


def outfit(Part, torso_weights, sleeve_weights):
    body = Part("Hoodie - oversized black", torso_weights, 20, 0)
    body.loft(
        [
            (294, 0, 0, 290, 183),
            (301, 0, 0, 317, 201),
            (327, 0, 0, 329, 209),
            (372, 0, 0, 341, 218),
            (401, 0, 0, 336, 221),
            (530, 0, 0, 291, 201),
            (662, 0, 0, 254, 184),
            (775, 0, 0, 228, 171),
            (826, 0, 0, 206, 156),
            (861, 0, 0, 177, 130),
            (893, 0, 0, 120, 110),
        ],
        fill("black"),
        56,
        4,
        2.55,
    )
    for i, (x, y, z) in enumerate(body.points):
        amount = max(0, min(1, (476 - y) / 166))
        body.points[i] = (
            x,
            y
            + amount * (11 * math.cos(x * 0.033) + 3 * math.sin(x * 0.045 + z * 0.03)),
            z,
        )
    sleeves = Part("Sleeves - balloon cut", sleeve_weights, 19, 0)
    cuffs = Part("Cuffs - folded knit", sleeve_weights, 13, 0)
    hood = Part("Hood - envelope collar", "Chest", 15, 0)
    drawstrings = Part("Hoodie cords - graphite", "Chest", 7, 0)

    def seam_weights(x, y, z):
        return {"Chest": 1} if z < 0 else sleeve_weights(x, y, z)

    seams = Part("Ink - garment seams", seam_weights, 0, 0)

    def pen(x, y, z):
        return line_uv(x / 1000, y / 1000, z / 1000, "grey")

    hood.oval((0, 768, -151), (263, 151, 154), fill("black"), 48, 20)
    # The rear fold sits on the curved hood, not on the torso behind it.
    fold = []
    for t in np.linspace(-1.65, 1.65, 49):
        x, y = 225 * math.sin(t), -125 * math.cos(t)
        z = -151 - 154 * math.sqrt(1 - (x / 263) ** 2 - (y / 151) ** 2)
        fold.append((x, 768 + y, z, 10 - 7 * (t / 1.65) ** 6, 9))
    seams.tube(fold, pen, 10, 1)
    cowl, cord, trim = [], [], []
    for j in range(72):
        t = j * math.tau / 72
        s, c = math.sin(t), math.cos(t)
        h = 846 - 70 * c + 32 * abs(s)
        cowl.append((204 * s, h, 182 * c, 53, 58))
        cord.append((252 * s, h + 15, 234 * c, 10, 10))
        trim.append((248 * s, h - 31, 230 * c, 8, 8))
    hood.tube(cowl, fill("black"), 20, 1, True, (0, 1, 0))
    hood.tube(cord, pen, 10, 1, True, (0, 1, 0))
    hood.tube(trim, pen, 10, 1, True, (0, 1, 0))
    for s in (-1, 1):
        sleeves.tube(
            [
                (129 * s, 785, 0, 62, 70),
                (191 * s, 784, 0, 100, 110),
                (273 * s, 775, -5, 124, 125),
                (397 * s, 760, -9, 144, 138),
                (517 * s, 743, -11, 163, 159),
                (589 * s, 742, -9, 159, 150),
                (633 * s, 754, -7, 135, 127),
                (645 * s, 762, -7, 116, 111),
            ],
            fill("black"),
            36,
            4,
        )
        seams.tube(
            [
                (244 * s, 779, 122, 3, 5),
                (269 * s, 729, 115, 8, 10),
                (316 * s, 692, 99, 9, 10),
                (396 * s, 664, 98, 10, 11),
                (494 * s, 636, 104, 10, 12),
                (581 * s, 631, 100, 9, 12),
                (619 * s, 650, 101, 6, 10),
            ],
            pen,
            12,
            4,
        )
        cuffs.tube(
            [
                (596 * s, 753, -9, 146, 144),
                (621 * s, 756, -9, 154, 151),
                (676 * s, 762, -10, 149, 146),
                (699 * s, 765, -9, 125, 121),
            ],
            fill("black"),
            36,
            3,
        )
        drawstrings.oval((s * 70, 808, 244), (22, 22, 12), fill("black"), 20, 10)
        drawstrings.tube(
            [
                (s * 70, 809, 252, 13, 12),
                (s * 75, 758, 239, 13, 12),
                (s * 89, 705, 212, 12, 12),
                (s * 88, 627, 210, 12, 12),
            ],
            fill("black"),
            12,
            5,
        )
        drawstrings.oval((s * 88, 626, 211), (16, 22, 16), fill("black"), 16, 10)
    return body, sleeves, cuffs, hood, drawstrings, seams


def illustrate(rig, Part, torso_weights, sleeve_weights):
    image = drawing()
    styles = {
        "Hair - chestnut facets": ("hair", 21, "plum"),
        "Supplied headphones - ivory shell": ("headband", 17, "warm"),
        "Supplied headphones - woven cushions": ("foam", 12, "plum"),
        "Cargos - olive woven canvas": ("olive", 11, "plum"),
        "Sneakers - warm rubber sole": ("sole", 9, "warm"),
        "Sneakers - taupe suede": ("suede", 7, "warm"),
        "Sneakers - ecru laces": ("laces", 0, "warm"),
        "Sneakers - darker collar": ("trim", 6, "warm"),
    }
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH" or obj.name.startswith("Eyes"):
            continue
        if obj.name.startswith("Hoodie"):
            bpy.data.objects.remove(obj, do_unlink=True)
        elif obj.name.startswith("Brows"):
            finish(obj, image, "brows", len(obj.data.vertices))
        elif obj.name.startswith(("Hands", "Neck", "Face")):
            face = obj.name.startswith("Face")
            finish(
                obj,
                image,
                "face" if face else "skin",
                expand_existing(obj, 17 if face else 9),
                "warm",
            )
        else:
            role, width, ink = styles[obj.name]
            count = outline(obj, width) if width else len(obj.data.vertices)
            finish(obj, image, role, count, ink)
    for part in outfit(Part, torso_weights, sleeve_weights):
        obj = bpy.data.objects.new(part.name, bpy.data.meshes.new("Empty"))
        obj.parent = rig
        bpy.context.scene.collection.objects.link(obj)
        obj.modifiers.new("Chibi skin", "ARMATURE").object = rig
        part.finish(rig, image, obj)
        role = (
            "shirt"
            if part.name.startswith("Hoodie -")
            else "cuffs"
            if part.name.startswith("Cuffs")
            else None
        )
        split = (
            expand_existing(obj, part.stroke) if part.stroke else len(obj.data.vertices)
        )
        finish(obj, image, role, split, "grey")
