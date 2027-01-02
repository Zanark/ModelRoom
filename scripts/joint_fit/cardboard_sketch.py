"""Soft paper folds and dry-ink eyes for the non-pixel Ink Cardboard edition."""

from math import cos, pi, sin

import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import CubicSpline

from chibi_crayon import paper


def uv(tile, u, v):
    # Leave a gutter for linear filtering, including where two folds meet.
    return ((tile % 4 + .015 + .97*u) / 4, (tile // 4 + .015 + .97*v) / 2)


def atlas():
    wax, pits = paper()
    atlas = Image.new("RGB", (2048, 1024))
    wheat, toast = (229, 158, 85), (196, 120, 65)
    y, x = np.mgrid[:512, :512]
    for tile, fill in enumerate((wheat, wheat, toast, (246, 189, 119), (237, 169, 95),
                                 wheat, (100, 48, 46), (49, 27, 35))):
        base = Image.new("RGB", (512, 512), fill)
        paint = ImageDraw.Draw(base)
        mask = Image.new("L", base.size)
        pen = ImageDraw.Draw(mask)

        def stroke(points, width=6):
            pen.line(points, fill=255, width=width, joint="curve")

        if tile in (0, 1):
            tape = [(216, 0), (294, 0), (296, 102), (279, 95), (268, 106),
                    (252, 94), (236, 103), (220, 99), (217, 66), (216, 0)]
            paint.polygon(tape, fill=(255, 224, 166))
            stroke(tape[1:], 5)
            paint.line([(226, 0), (229, 87)], fill=(255, 243, 207), width=5)
            stroke([(258, 0), (257, 52), (259, 76)], 2)
            stroke([(14, 478), (31, 467), (56, 464)], 3)
            stroke([(25, 487), (49, 473)], 2)
            stroke([(469, 77), (482, 74), (494, 63)], 3)
        if tile == 0:
            pen.rounded_rectangle((28, 64, 111, 148), radius=15, outline=255, width=5)
            for u in (53, 86):
                stroke([(u+1, 131), (u-1, 89)], 6)
                stroke([(u-11, 102), (u, 83), (u+11, 101)], 6)
            paint.line([(17, 183), (16, 236), (18, 267)], fill=(255, 207, 142), width=5)
        elif tile == 1:
            stroke([(256, 104), (253, 234), (256, 346), (254, 504)], 4)
            for u, width in ((369, 3), (377, 5), (389, 3), (403, 8), (417, 4), (426, 3), (438, 7)):
                stroke([(u, 401), (u-2, 451)], width)
        elif tile == 2:
            stroke([(51, 110), (92, 98)], 4)
            stroke([(73, 114), (101, 106)], 3)
        elif tile == 3:
            paint.polygon([(216, 0), (294, 0), (292, 237), (296, 511), (216, 511)],
                          fill=(255, 224, 166))
            stroke([(216, 0), (218, 136), (216, 511)], 5)
            stroke([(294, 0), (292, 237), (296, 511)], 5)
            stroke([(257, 0), (254, 219), (258, 511)], 3)
        elif tile == 4:
            pen.rounded_rectangle((8, 15, 503, 500), radius=28, outline=255, width=12)
            stroke([(12, 21), (152, 24), (337, 17), (499, 19)], 26)
            stroke([(12, 488), (240, 486), (498, 491)], 30)
            paint.line([(30, 60), (370, 53), (454, 65)], fill=(255, 220, 160), width=15)
            stroke([(41, 432), (74, 388)], 4)
            stroke([(61, 437), (81, 410)], 3)
        elif tile == 5:
            paint.rectangle([251, 0, 511, 511], fill=toast)
            stroke([(248, 0), (241, 78), (253, 172), (243, 343), (248, 511)], 42)
            paint.line([(171, 12), (168, 202), (193, 367)], fill=(255, 211, 145), width=40)

        pixels = np.asarray(base).copy()
        amount = 43 if tile == 6 else 17 if tile == 7 else 0
        if amount:
            pixels[:] = np.clip(fill + amount*(wax[:512, :512] + pits[:512, :512])[..., None], 0, 255)
        else:
            # Keep wax breakup on the drawn marks, not a noise veil over the paper.
            grain = wax[512:, :512]
            ink = np.asarray(mask)[np.clip(y+(grain*4).astype(int), 0, 511),
                                   np.clip(x+(wax[:512, 512:]*4).astype(int), 0, 511)] > 0
            pigment = (102, 51, 43) + (43*grain + 64*pits[512:, :512])[..., None]
            pixels[ink] = np.clip(pigment[ink], 0, 255)
        atlas.paste(Image.fromarray(pixels), ((tile % 4)*512, (tile // 4)*512))
    return atlas


def stroke_uv(points):
    return [uv(6, .5 + .52*(x + .43*z), .5 + .62*(y - 1.36 - .32*z)) for x, y, z in points]


def carton(box, outline, wall, bottom, lid, back, front):
    radius, steps = .068, 12
    flat = wall - radius
    corners = [(flat, front-radius), (flat, back+radius), (-flat, back+radius), (-flat, front-radius)]
    shoulder = lid - radius

    def ring(height, r, border=False):
        points = []
        for i, (cx, cz) in enumerate(corners):
            for j in range(steps+1):
                a = (i+j/steps)*pi/2
                edge = min(.002, r*.025)*sin(73*cx + 11*a + 37*height) if border else 0
                points.append((cx+(r+edge)*sin(a), height, cz+(r+edge)*cos(a)))
        return np.roll(np.array(points), 1, axis=0)

    # Quarter-round rim on a rounded rectangle. Keep the pad seats flat.
    angles = np.linspace(0, pi/2-.08, 10)
    walls = [ring(bottom, radius)] + [ring(shoulder+radius*sin(a), radius*cos(a)) for a in angles]
    hull = [ring(bottom-.013, radius+.014, True)] + [
        ring(shoulder+(radius+.014)*sin(a), (radius+.014)*cos(a), True) for a in angles
    ]
    inside = [ring(y, radius-.021) for y in (bottom, lid-.024)]
    n = len(walls[0])
    for i in range(n):
        j = (i+1) % n
        side, turn = divmod(i, steps+1)
        outward = walls[0][i] + walls[0][j] - [0, 2*bottom, front+back]
        tile = (0, 2, 1, 2)[side]
        left, right = 0, 1
        if turn:
            tile = 5
            left, right = (turn-1)/steps, turn/steps
            if side % 2:
                left, right = 1-left, 1-right
        for layer in range(len(walls)-1):
            lo, hi = walls[layer:layer+2]
            v0, v1 = ((lid-p[i, 1])/(lid-bottom) for p in (lo, hi))
            normal = outward if not layer else outward + [0, 1, 0]
            box.polygon([lo[i], lo[j], hi[j], hi[i]], normal,
                        [uv(tile, left, v0), uv(tile, right, v0), uv(tile, right, v1), uv(tile, left, v1)])
            lo, hi = hull[layer:layer+2]
            quad = [lo[i], lo[j], hi[j], hi[i]]
            outline.polygon(quad, -normal, stroke_uv(quad))
        a, b = inside
        box.polygon([a[i], a[j], b[j], b[i]], -outward, [uv(6, .5, .5)]*4)
        lip = [walls[0][i], walls[0][j], a[j], a[i]]
        box.polygon(lip, (0, -1, 0), stroke_uv(lip))
        lip = [hull[0][i], hull[0][j], a[j], a[i]]
        outline.polygon(lip, (0, 1, 0), stroke_uv(lip))
    # A corner fan across a wavy outline can flip triangles over the tape.
    # Wind every cap triangle from the center, facing the ink inward.
    for surface, points, up in ((box, walls[-1], 1), (box, inside[1], -1), (outline, hull[-1], -1)):
        center = (0, points[0, 1], (front+back)/2)
        for i, point in enumerate(points):
            triangle = [center, point, points[(i+1) % n]]
            tex = ([uv(3, .5+x/(2*flat), (z-back-radius)/(front-back-2*radius)) for x, _, z in triangle]
                   if up > 0 else stroke_uv(triangle))
            surface.polygon(triangle, (0, up, 0), tex)


def flaps(surface, wall, bottom, back, front):
    def fold(center, axis, normal, width, drop, flare, notch=False):
        along, out = np.array(axis), np.array(normal)
        rows = []
        for t in np.linspace(0, 1, 12):
            row = []
            for u in np.linspace(-1, 1, 65):
                corner = max(0, (abs(u)-.89)/.11)
                nick = .21*np.exp(-((u+.058)/.060)**4) if notch else 0
                length = t*(1.025-.03*u*u-.14*(1-(1-corner**2)**.5)-nick)
                p = center + along*(u*width*(1-.03*t*t)/2)
                p += out*(flare*length*(.8+.2*length) + .005*t*sin(5*u))
                p[1] -= drop*length
                row.append((p, uv(4, (u+1)/2, t)))
            rows.append(row)
        thickness = out*.019
        for lo, hi in zip(rows, rows[1:]):
            for i in range(len(lo)-1):
                points, tex = zip(lo[i], lo[i+1], hi[i+1], hi[i])
                surface.polygon(points, out, tex)
                surface.polygon(points-thickness, -out, [uv(6, .2, .2)]*4)
            for i, side in ((0, -along), (-1, along)):
                a, b = lo[i][0], hi[i][0]
                edge = [a, b, b-thickness, a-thickness]
                surface.polygon(edge, side, stroke_uv(edge))
        for row, sign in ((rows[0], 1), (rows[-1], -1)):
            for (a, _), (b, _) in zip(row, row[1:]):
                edge = [a, b, b-thickness, a-thickness]
                surface.polygon(edge, (0, sign, 0), stroke_uv(edge))

    fold((0, bottom+.006, front-.001), (1, 0, 0), (0, 0, 1), .796, .150, .092, True)
    fold((0, bottom+.006, back+.001), (-1, 0, 0), (0, 0, -1), .781, .115, .075)
    for side in (-1, 1):
        fold((side*(wall-.002), bottom+.005, (front+back)/2), (0, 0, -side), (side, 0, 0),
             front-back-.111, .115 if side < 0 else .154, .14)


def letter_rows(letter):
    # Round-tipped pen paths, sampled densely enough to share boundaries
    # between scanlines. The path mask is never applied as a pixel texture.
    mask = Image.new("1", (1280, 1600))
    draw = ImageDraw.Draw(mask)

    def pen(points, width):
        spline = CubicSpline(np.arange(len(points)), points)
        centers = spline(np.linspace(0, len(points)-1, 240))
        for i, (x, y) in enumerate(centers):
            r = width/2 + 4*sin(i*.097) + 2*sin(i*.24)
            draw.ellipse((x-r, y-r, x+r, y+r), fill=1)

    if letter == "K":
        pen([(232, 216), (221, 571), (235, 1050), (219, 1380)], 322)
        pen([(995, 213), (754, 454), (432, 732), (251, 862)], 321)
        pen([(515, 704), (718, 972), (900, 1215), (1058, 1363)], 338)
    else:
        pen([(1021, 359), (812, 219), (458, 282), (242, 591), (227, 972),
             (438, 1290), (771, 1384), (1051, 1234)], 346)
    rows = [np.flatnonzero(np.diff(np.pad(line, 1))).reshape(-1, 2)
            for line in np.asarray(mask)[4::8]]
    return [row for row in rows if len(row)]


def eyes(surface, front):
    closed = []
    for center, letter in ((-.166, "K"), (.166, "C")):
        rows = letter_rows(letter)
        for i, row in enumerate(rows):
            previous = rows[max(0, i-1)]
            following = rows[min(len(rows)-1, i+1)]
            upper = (previous+row)/2 if len(previous) == len(row) else row
            lower = (following+row)/2 if len(following) == len(row) else row
            for j in range(len(row)):
                points, tex = [], []
                for side, end in ((0, 1), (1, 1), (1, 0), (0, 0)):
                    x = (lower if end else upper)[j, side]/1280
                    y = (i+end)/len(rows)
                    points.append((center+(x-.5)*.274, 1.526-y*.319, front+.0018))
                    tex.append(uv(7, x, y))
                    # Disjoint runs meet inside one round-ended horizontal dash.
                    half = .092 + .022*np.sqrt(max(0, 1-(2*y-1)**2))
                    closed.append((center+half*(2*(j+side)/len(row)-1), 1.388-.044*y))
                surface.polygon(points, (0, 0, 1), tex)
    return np.asarray(closed)
