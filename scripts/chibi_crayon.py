"""Dry wax on paper, baked into a single portable color atlas for Zanark."""

import numpy as np
from chibi_atlas import blend, rgb, uv

TILE = 1024
PIGMENTS = (
    # Base, light strokes, overlap, pressure
    ("c48252", "f6c28a", "96512e", 0.39),  # Face
    ("332125", "845648", "140d1b", 0.77),  # Hair
    ("26242d", "766a76", "0d0c17", 0.73),  # Hoodie
    ("565b36", "9f9f5f", "2c3624", 0.82),  # Cargos
    ("d7c1a8", "fff4d1", "976543", 0.71),  # Ivory
    ("29242b", "736060", "120e19", 0.64),  # Cushions
    ("937365", "deb28c", "503630", 0.72),  # Suede
    ("bb764c", "ffcb82", "783d2b", 0.48),  # Hands and neck
)


def noise(random, x, y):
    """Bilinear paper fibers at arbitrary grain sizes."""
    ix, iy = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    tx, ty = (x - ix).astype(np.float32), (y - iy).astype(np.float32)
    cells = random.random((512, 512), dtype=np.float32)
    lo = cells[iy % 512, ix % 512] * (1 - tx) + cells[iy % 512, (ix + 1) % 512] * tx
    hi = (
        cells[(iy + 1) % 512, ix % 512] * (1 - tx)
        + cells[(iy + 1) % 512, (ix + 1) % 512] * tx
    )
    return lo * (1 - ty) + hi * ty


def strokes(random, x, y, tilt, width, length):
    # Stagger the ends of adjacent strokes, with a ragged margin and fine
    # striations along the direction of travel, not screen-space noise.
    u = x * np.cos(tilt) + y * np.sin(tilt)
    v = y * np.cos(tilt) - x * np.sin(tilt)
    v += width * 1.08 * (noise(random, x / 85, y / 73) - 0.5)
    v += 2.1 * np.sin(0.043 * u + v * 0.033) + 1.5 * (noise(random, x / 7, y / 8) - 0.5)
    lane = np.floor(v / width).astype(np.int32)
    offset = random.random(2048, dtype=np.float32)[lane % 2048]
    along = u / length + offset
    tone = random.uniform(-1, 1, (256, 256)).astype(np.float32)[
        lane % 256, np.floor(along).astype(np.int32) % 256
    ]
    side = (v / width) % 1 - 0.5
    taper = np.clip(
        (1.04 - 4 * side * side - 3.25 * ((along % 1) - 0.5) ** 2) * 5, 0, 1
    )
    fibers = noise(random, u / 43, v / 1.8)
    return taper * (tone * (0.45 + 0.78 * fibers) + (fibers - 0.5) * 0.77)


def paper():
    random = np.random.default_rng(2517)
    y, x = np.mgrid[:TILE, :TILE].astype(np.float32)
    grain = (
        0.42 * random.random(x.shape, dtype=np.float32)
        + 0.39 * noise(random, x / 2.1, y / 2.4)
        + 0.19 * noise(random, x / 5, y / 6)
    )
    gesture = 0.38 * strokes(random, x, y, 0.48, 17, 124)
    gesture += 0.32 * strokes(random, x, y, 0.77, 7, 91)
    gesture += 0.30 * strokes(random, x, y, -0.88, 6, 95)
    gesture += 0.21 * strokes(random, x, y, 0.54, 2.6, 57)
    wax = gesture * (1.25 - 0.54 * grain) + 0.8 * (grain - 0.5)
    gaps = np.clip((grain - 0.687 + gesture * 0.071) * 6, 0, 1)
    return wax, gaps


def complexion(tile, wax):
    y, x = np.mgrid[:TILE, :TILE].astype(np.float32)
    x = np.abs((x + 0.5) / TILE - 0.5) * 960
    y = 880 + (y + 0.5) / TILE * 960
    blend(
        tile, "81432f", 0.48 * np.clip((y - 1255) / 225, 0, 1) + 0.17 * (x / 400) ** 2
    )
    # The only facial hair is along the jaw. Keep the entire mouth area clear.
    line = 982 + 69 * (x / 370) ** 3.2
    dash = np.floor(x / 13)
    edge = line + 9 * np.sin(dash * 2.6) + 5 * np.cos(dash * 1.7) + wax * 9
    blend(tile, "6f3a27", np.clip((line + 19 - y) / 23, 0, 1) * (0.65 - wax * 0.34))
    blend(tile, "462329", np.clip((edge - y) / 8, 0, 1) * (0.86 - wax * 0.5))
    blend(tile, "522c24", 0.54 * ((y < edge + 14) & (np.cos(dash * 2.6) < -0.15)))
    blend(tile, "5b3029", 0.62 * (x > 379 + wax * 11) * np.clip((1255 - y) / 45, 0, 1))
    blend(tile, "a55c39", 0.73 * (x < 14) * (y > 1137) * (y < 1158 - x * 1.45))
    blend(tile, "eab07e", 0.69 * (x < 9) * (y > 1142) * (y < 1156 - x * 1.5))
    # Reserve the empty corners of the face tile for solid ink.
    tile[-94:, :94] = rgb("070609")
    tile[-94:, -94:] = rgb("432329")


def create_crayon(bpy):
    wax, gaps = paper()
    pixels = np.ones((TILE * 2, TILE * 4, 4), dtype=np.float32)
    for i, (base, highlight, shadow, pressure) in enumerate(PIGMENTS):
        x, y = i % 4 * TILE, i // 4 * TILE
        tile = pixels[y : y + TILE, x : x + TILE, :3]
        tile[:] = rgb(base)
        marks = np.rot90(wax, i % 4)
        gaps_here = np.rot90(gaps, i % 4)
        blend(tile, highlight, marks * pressure)
        blend(tile, shadow, -marks * pressure)
        blend(tile, "ffedc4", gaps_here * 0.38 * pressure)
        if not i:
            complexion(tile, marks)
    image = bpy.data.images.new(
        "Zanark - dry wax on warm paper", TILE * 4, TILE * 2, alpha=False
    )
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    return image


def color_role(name):
    if name.startswith(("Face", "Brows", "Eyes")):
        return 0
    if name.startswith("Hair"):
        return 1
    if name.startswith("Hoodie -"):
        return 2
    if name.startswith("Cargos"):
        return 3
    if "woven cushions" in name:
        return 5
    if "suede" in name or "darker collar" in name:
        return 6
    if name.startswith(("Hands", "Neck")):
        return 7
    return 4


def coat(bpy, obj, image):
    mesh = obj.data
    layer = mesh.uv_layers.active
    role = color_role(obj.name)
    loops = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get("vertex_index", loops)
    points = np.empty((len(mesh.vertices), 3), dtype=np.float32)
    mesh.vertices.foreach_get("co", points.ravel())
    if role == 0:
        coords = (points[loops][:, [0, 2]] - [-0.48, 0.88]) / 0.96
    else:
        # Choose a plane for the whole triangle in bind space. A cheek, a
        # sideways earcup and the top of a shoe all retain visible strokes.
        faces = np.empty((len(mesh.polygons), 3), dtype=np.float32)
        counts = np.empty(len(mesh.polygons), dtype=np.int32)
        mesh.polygons.foreach_get("normal", faces.ravel())
        mesh.polygons.foreach_get("loop_total", counts)
        axes = np.repeat(np.argmax(np.abs(faces), axis=1), counts)
        span = max(0.57, float(np.ptp(points, axis=0).max()) * 1.04)
        center = (points.max(0) + points.min(0)) * 0.5
        local = (points[loops] - center) / span + 0.5
        coords = np.column_stack(
            (
                np.where(axes == 0, local[:, 1], local[:, 0]),
                np.where(axes == 2, local[:, 1], local[:, 2]),
            )
        )
    coords = (np.clip(coords, 0.008, 0.992) + [role % 4, role // 4]) / [4, 2]
    ink = (47 / (4 * TILE), (TILE - 47) / (2 * TILE))
    sepia = ((TILE - 47) / (4 * TILE), (TILE - 47) / (2 * TILE))
    if obj.name.startswith("Eyes"):
        coords[:] = ink
    elif obj.name.startswith("Brows"):
        coords[:] = sepia
    elif role in (0, 7):
        prior = np.empty((len(loops), 2), dtype=np.float32)
        layer.data.foreach_get("uv", prior.ravel())
        coords[np.all(prior == uv("line"), axis=1)] = sepia
    layer.data.foreach_set("uv", coords.astype(np.float32).ravel())
    mat = bpy.data.materials.new(obj.name + " / crayon")
    mat.use_nodes = True
    mat.use_backface_culling = mesh.materials[0].use_backface_culling
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 1
    if obj.name.startswith("Eyes"):
        # Pure black reflectance avoids both atlas bleed and the grey
        # dielectric highlight on the two dots under studio lighting.
        shader.inputs["Base Color"].default_value = (0, 0, 0, 1)
        shader.inputs["Metallic"].default_value = 1
    else:
        pigment = mat.node_tree.nodes.new("ShaderNodeTexImage")
        pigment.image = image
        mat.node_tree.links.new(pigment.outputs["Color"], shader.inputs["Base Color"])
    mesh.materials[0] = mat
