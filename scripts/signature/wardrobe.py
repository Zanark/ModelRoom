"""Pattern-cut pullover, hands, cargo legs and pockets in the new rest pose."""

import math

from .surface import SIDES, TAU, Surface, chamfer, interpolate, section, smooth, spline


def torso(x, y, z):
    pelvis = 1 - smooth(881, 1002, y)
    chest = smooth(1013, 1175, y)
    return {"Hips": pelvis, "Spine": 1 - pelvis - chest, "Chest": chest}


def arm(x, y, z):
    side = ".L" if x > 0 else ".R"
    x = abs(x)
    cap = smooth(131, 268, x + 0.13 * (y - 1295))
    elbow = smooth(341, 480, x)
    chest = 1 - smooth(109, 172, x)
    return {
        "Chest": chest * (1 - cap),
        "Shoulder" + side: (1 - chest) * (1 - cap),
        "UpperArm" + side: cap * (1 - elbow),
        "LowerArm" + side: elbow,
    }


def leg(x, y, z):
    side = ".L" if x > 0 else ".R"
    pelvis = smooth(657, 794, y)
    shin = 1 - smooth(392, 557, y)
    return {"Hips": pelvis, "UpperLeg" + side: 1 - pelvis - shin, "LowerLeg" + side: shin}


def pullover():
    body = Surface("Hoodie - charcoal fleece", torso, 0.96)
    details = Surface("Hoodie - pouch and welts", torso, 0.94)
    trim = Surface("Hoodie - rib knit", torso, 0.92)
    neck = Surface("Hood - folded cowl", "Chest", 0.94)
    cords = Surface("Drawcords - oat braid", "Chest", 0.89)
    metal = Surface("Drawcords - antiqued tips", "Chest", 0.52, 0.34)
    pattern = [
        (874, 199, 129),
        (891, 211, 139),
        (908, 219, 146),
        (936, 218, 146),
        (1000, 208, 141),
        (1095, 190, 132),
        (1174, 182, 131),
        (1231, 184, 133),
        (1290, 194, 123),
        (1325, 164, 111),
        (1342, 111, 91),
        (1348, 80, 75),
    ]
    rings = []
    for h, rx, rz in spline(pattern, 4):
        ring = []
        for u, v in section(60, 2.64):
            side = abs(u) ** 3
            tuck = math.exp(-(((h - 926 - 29 * v + 13 * u) / 30) ** 2))
            gather = math.sin(11 * v + 4 * u - 0.009 * h) + 0.6 * math.cos(18 * v + 0.013 * h)
            flare = side * (4 + 5 * tuck) * gather
            bottom = 1 - smooth(893, 1084, h)
            x = u * (rx + flare)
            y = h + bottom * (4 * math.cos(4 * u) + 5 * v) + side * 5 * math.sin(5 * v)
            y -= 48 * max(0, v) ** 2 * smooth(1220, 1342, h)
            z = v * (rz + flare) + bottom * 4
            ring.append((x, y, z))
        rings.append(ring)
    body.join(rings, "carbon")
    trim.loft(
        [
            (839, 0, 0, 192, 119),
            (842, 0, 0, 202, 127),
            (849, 0, 0, 205, 128),
            (879, 0, 1, 206, 131),
            (892, 0, 1, 205, 132),
            (900, 0, 1, 198, 130),
        ],
        ["seam", "hem", "hem", "hem", "seam"],
        section(56, 2.7),
    )

    def pocket_z(x, y):
        width, depth = interpolate(pattern, y)
        return depth * (1 - abs(x / width) ** 2.64) ** (1 / 2.64) + 4 * (1 - smooth(893, 1084, y))

    # The pocket follows the bowed chest, including its center. A flat
    # trapezoid clears the edges but disappears through the sweatshirt.
    sides = []
    for h, w, d in [
        (907, 171, 9),
        (913, 173, 14),
        (927, 170, 17),
        (968, 148, 20),
        (1013, 125, 18),
        (1049, 109, 14),
        (1055, 105, 10),
    ]:
        front = [(j * w / 12, h, pocket_z(j * w / 12, h) + d) for j in range(-12, 13)]
        back = [(x, y, pocket_z(x, y) - 7) for x, y, _ in reversed(front)]
        sides.append(front + back)
    details.join(sides, ["hem", "black", "black", "black", "black", "welt"])
    for s, _ in SIDES:
        edge = [
            (s * x, h, pocket_z(x, h) + z)
            for x, h, z in [
                (166, 919, 16),
                (158, 939, 18),
                (135, 985, 21),
                (114, 1032, 18),
                (105, 1052, 12),
            ]
        ]
        details.tube([(*p, 9, 4) for p in edge], "welt", chamfer(0.24), steps=3)
        details.cord([(x - 6 * s, y, z + 3) for x, y, z in edge], 1.1, "stitch")
    for y, w, r in [(1052, 106, 4), (917, 156, 1.3)]:
        details.cord([(x, y, pocket_z(x, y) + 15) for x in range(-w, w + 1, 4)], r, "welt", steps=1)

    # The back is a dropped, hood-shaped bag below the rolled V opening.
    neck.loft(
        [
            (1121, 0, -137, 22, 10),
            (1138, 0, -143, 61, 27),
            (1198, 0, -151, 132, 55),
            (1280, 0, -139, 179, 77),
            (1354, 0, -101, 183, 85),
            (1392, 0, -79, 153, 70),
        ],
        "black",
        section(40, 2.48),
        steps=3,
    )
    neck.cord(
        [(0, 1126, -150), (0, 1162, -186), (0, 1215, -210), (0, 1278, -217), (0, 1340, -201)],
        2.2,
        "hem",
    )
    hood = []
    for w, h, depth, drop in [
        (99, 1286, 103, 35),
        (127, 1277, 143, 33),
        (175, 1304, 169, 39),
        (191, 1335, 179, 53),
        (191, 1372, 180, 66),
        (179, 1399, 165, 79),
        (165, 1408, 151, 84),
        (145, 1404, 139, 80),
        (125, 1375, 124, 52),
        (101, 1320, 103, 38),
    ]:
        ring = []
        for j in range(72):
            a = TAU * j / 72
            u, v = math.sin(a), math.cos(a)
            vee = max(0, 1 - abs(u)) if v > 0 else 0
            ring.append((u * w, h - vee * drop + v * (-5) + 2 * u, depth * v - 12 + vee * 20))
        hood.append(ring)
    neck.join(
        hood,
        ["lining", "black", "black", "hem", "carbon", "fluff", "black", "hem", "lining", "lining"],
        loop=True,
    )
    for s, _ in SIDES:
        # Braided cords and gunmetal eyelets are actual raised surfaces.
        ring = [
            (s * 50 + 15 * math.cos(t), 1313 + 15 * math.sin(t), 170)
            for t in (i * TAU / 24 for i in range(24))
        ]
        metal.cord(ring, 3.5, "metal", loop=True, steps=1)
        path = [
            (s * 50, 1316, 166),
            (s * 49, 1295, 181),
            (s * 50, 1268, 177),
            (s * 52, 1210, 157),
            (s * 54, 1175 + 4 * s, 151),
            (s * 55, 1148 + 4 * s, 151),
        ]
        cords.tube([(*p, 12, 5) for p in path], "cord", chamfer(0.23), steps=4)
        metal.tube(
            [
                (s * 55, h + 4 * s, 151, w, d)
                for h, w, d in [
                    (1169, 11, 7),
                    (1166, 12, 8),
                    (1150, 12, 8),
                    (1147, 9, 6),
                    (1130, 9, 5),
                    (1128, 7, 4),
                ]
            ],
            ["side", "cap", "metal", "cord", "side"],
            chamfer(0.21),
        )
    return [body, trim, details, neck, cords, metal]


def arms():
    sleeves = Surface("Sleeves - dropped shoulders", arm, 0.95)
    cuffs = Surface("Cuffs - charcoal rib", arm, 0.9)
    hands = Surface("Hands - warm clay", arm, 0.86)
    for sign, side in SIDES:
        path = [
            (sign * x, y, z, h, d)
            for x, y, z, h, d in [
                (112, 1280, 1, 63, 72),
                (143, 1290, 0, 78, 92),
                (179, 1296, 0, 90, 100),
                (212, 1290, 0, 93, 99),
                (263, 1280, -4, 91, 94),
                (324, 1276, -10, 92, 93),
                (380, 1268, -17, 95, 94),
                (413, 1259, -18, 97, 96),
                (447, 1255, -15, 94, 92),
                (500, 1248, -10, 97, 94),
                (531, 1242, -8, 101, 91),
                (546, 1240, -6, 99, 89),
                (555, 1241, -5, 90, 83),
                (560, 1242, -4, 71, 68),
            ]
        ]
        sleeves.tube(path, "black", section(36, 2.78), steps=3)
        for x, h, d in [(245, 94, 98), (538, 102, 93)]:
            t = (x - 188) / 426
            sleeves.tube(
                [
                    (sign * (x + offset), 1293 - 59 * t, -4 - 6 * math.sin(math.pi * t), h * v, d * v)
                    for offset, v in [(-4, 0.96), (-2, 1), (2, 1), (4, 0.96)]
                ],
                ["black", "hem", "carbon"],
                section(36, 2.75),
            )
        # An inward turn changes the material, not the orientation of a ring.
        cuffs.join(
            [
                [(sign * (x + 0.13 * u * h), y + u * h, -3 + v * d) for u, v in section(40, 2.92)]
                for x, y, h, d in [
                    (545, 1242, 65, 65),
                    (557, 1240, 74, 75),
                    (564, 1239, 74, 74),
                    (590, 1236, 69, 68),
                    (596, 1235, 67, 65),
                    (598, 1234, 63, 63),
                    (597, 1234, 49, 49),
                    (544, 1242, 46, 46),
                ]
            ],
            ["seam", "hem", "hem", "hem", "carbon", "hem", "lining", "lining"],
            loop=True,
        )

        def wrist(x, y, z, side=side):
            hand = smooth(594, 659, abs(x))
            return {"Hand" + side: hand, "LowerArm" + side: 1 - hand}

        hands.tube(
            [
                (sign * x, y, z, h, d)
                for x, y, z, h, d in [
                    (563, 1238, 0, 36, 39),
                    (602, 1233, 1, 35, 39),
                    (632, 1229, 3, 36, 43),
                    (662, 1225, 5, 34, 45),
                    (684, 1222, 6, 27, 40),
                ]
            ],
            "skin",
            section(24, 3.1),
            owner=wrist,
            steps=3,
        )
        for j, length in enumerate([48, 58, 62, 55]):
            z = -25 + 20 * j
            hands.tube(
                [
                    (sign * (670 + u * length), 1226 - u * 8 - 10 * u * u, z + 4 * u, h, w)
                    for u, h, w in [
                        (0, 27, 11),
                        (0.44, 24, 10.45),
                        (0.84, 20, 9.7),
                        (0.96, 17, 8.9),
                        (1, 11, 6),
                    ]
                ],
                "skin",
                section(16, 2.8),
                owner="Hand" + side,
                steps=2,
            )
        hands.tube(
            [
                (sign * x, y, z, h, d)
                for x, y, z, h, d in [
                    (614, 1230, 28, 18, 15),
                    (643, 1220, 45, 20, 17),
                    (666, 1206, 55, 17, 15),
                    (683, 1199, 57, 12, 10),
                    (688, 1199, 56, 5, 6),
                ]
            ],
            "skin",
            section(16, 2.4),
            owner="Hand" + side,
            steps=3,
        )
    return [sleeves, cuffs, hands]


# The outside seam leans away from the hips, then turns in above the shoe.
PANTS = [
    (144, 217, -25, 104, 117),
    (165, 216, -28, 114, 124),
    (185, 216, -22, 138, 136),
    (212, 215, -17, 146, 147),
    (241, 209, -9, 131, 138),
    (290, 199, -3, 126, 133),
    (353, 192, 2, 128, 127),
    (425, 181, 10, 121, 123),
    (480, 169, 16, 119, 121),
    (540, 156, 8, 113, 118),
    (620, 138, 4, 111, 116),
    (697, 117, 0, 106, 116),
    (748, 108, -2, 104, 117),
]
HIP = [
    (748, 214, 120),
    (766, 209, 121),
    (788, 200, 121),
    (815, 190, 117),
    (854, 181, 111),
    (872, 179, 108),
]


def hip(h, a, offset=0):
    w, d = interpolate(HIP, h)
    u, v = math.sin(a), math.cos(a)
    r = (abs(u) ** 2.75 + abs(v) ** 2.75) ** (-1 / 2.75)
    return (u * r * (w + offset), h, -3 + v * r * (d + offset))


def trouser(sign, y, j):
    """A 48-point leg opens to a half-waist and a 12-edge inseam."""
    x, z, w, d = interpolate(PANTS, y)
    a = (j - 6) * TAU / 48
    u, v = math.sin(a), math.cos(a)
    r = (abs(u) ** 2.59 + abs(v) ** 2.59) ** (-1 / 2.59)
    u, v = u * r, v * r
    rise = max(0, v)
    crease = 16 * math.exp(-(((y - 241 - 44 * u + 30 * v) / 15) ** 2))
    crease += 12 * math.exp(-(((y - 292 + 43 * u - 14 * v) / 18) ** 2))
    crease += 13 * math.exp(-(((y - 457 - 37 * u - 19 * v) / 18) ** 2))
    crease *= 0.37 + 0.63 * rise
    seam = u * 4 * math.sin(0.021 * y + 0.85 * v)
    h = y + smooth(350, 122, y) * (29 * rise**2 + sign * 5 * v - 13 * u)
    h += 4 * u * math.cos(0.019 * y + sign)
    px = x + u * (w - crease + seam)
    pz = z + v * (d - crease)
    if j <= 36:
        hx, hy, hz = hip(748, j * math.pi / 36)
    else:
        t = (j - 42) / 6
        hx, hy, hz = 0, 748 - 28 * (1 - t * t), 120 * t - 3
    f = smooth(610, 748, y)
    return sign * (px + (hx - px) * f), h + (hy - 748 + y - h) * f, pz + (hz - pz) * f


def patch_pocket(pants, sign):
    # Roll the sides of the pleat *into* the twill. A tangent-plane flap
    # separates from the thigh when viewed down the outside seam.
    def pocket(t, y, depth):
        x, h, z = trouser(sign, y, 16 - 5.25 * t)
        return x + sign * depth * 0.97, h - 3 * t, z + depth * 0.23

    span = [i / 10 for i in range(-10, 11)]

    def row(y, w, depth, back, dip=0):
        outer = [pocket(t * w, y + dip * abs(t), depth - 4 * t**4) for t in span]
        inner = [pocket(t * w, y + dip * abs(t), back) for t in reversed(span)]
        return outer + inner

    pants.join(
        [
            row(*pattern)
            for pattern in [
                (496, 0.90, 7, -8),
                (500, 0.98, 17, -10),
                (507, 1, 25, -10),
                (527, 1, 28, -9),
                (567, 0.98, 27, -9),
                (611, 0.98, 26, -9),
                (635, 0.96, 18, -9),
                (645, 0.93, 10, -9),
            ]
        ],
        ["gusset", "cuff", "olive", "olive", "olive", "cuff", "gusset"],
    )
    pants.join(
        [
            row(*pattern)
            for pattern in [
                (599, 0.94, 32, 19, 10),
                (601, 1.01, 39, 17, 10),
                (605, 1.03, 40, 14, 10),
                (624, 1.03, 37, 10, 6),
                (652, 1.02, 33, -8, 2),
                (666, 1, 24, -8),
                (670, 0.96, 9, -7),
            ]
        ],
        ["fold", "piping", "leaf", "leaf", "leaf", "piping"],
    )
    for t in (-0.92, 0.92):
        pants.cord(
            [pocket(t, y, r) for y, r in [(511, 24), (533, 26), (593, 24), (615, 24)]],
            1.45,
            "piping",
            normal=(sign, 0, 0),
        )
    pants.cord(
        [pocket(t, 608 + 10 * abs(t), 40 - 4 * t**4) for t in span[1:-1]],
        1.25,
        "thread",
        steps=1,
        normal=(sign, 0, 0),
    )


def cargos():
    pants = Surface("Cargos - olive twill", leg, 0.93)
    waist = Surface("Waist - belt loops and fly", "Hips", 0.88)
    # The two legs reuse the same vertex IDs at the crotch. No third
    # overlapping pelvis, open center seam or independent floating belt.
    seam = pants.ring([trouser(1, 748, j) for j in range(36, 49)], "Hips")
    rim = []
    for sign, _ in SIDES:
        previous = None
        for y, *_ in spline(PANTS, 4)[:-1]:
            row = pants.ring([trouser(sign, y, j) for j in range(48)])
            if previous is None:
                pants.face(row[::-1], "fold")
            else:
                pants.stitch(previous, row, "cuff" if y < 168 else "olive")
            previous = row
        half = pants.ring([trouser(sign, 748, j) for j in range(1, 36)])
        pants.stitch(previous, [seam[-1], *half, *seam[:-1]], "olive")
        rim.extend([seam[-1], *half] if sign == 1 else [seam[0], *reversed(half)])

        cuff = []
        for y, x, z, w, d in [
            (168, 216, -26, 108, 116),
            (164, 216, -26, 116, 129),
            (144, 216, -26, 115, 128),
            (139, 216, -26, 111, 123),
            (150, 216, -26, 100, 110),
        ]:
            cuff.append(
                [
                    (sign * (x + u * w), y + 29 * max(0, v) ** 2 - 13 * u + sign * 5 * v, z + v * d)
                    for u, v in section(44, 2.55)
                ]
            )
        pants.join(cuff, ["cuff", "cuff", "fold", "gusset", "gusset"], loop=True)
        patch_pocket(pants, sign)

        for a in (0.44, 1.45, 2.44):
            waist.tube(
                [
                    (*hip(y, sign * a, d), 11, 8)
                    for y, d in [(798, 1), (804, 7), (820, 9), (842, 8), (847, 2)]
                ],
                "cuff",
                chamfer(0.3),
            )
        pants.cord(
            [hip(y, sign * a, 1) for y, a in [(803, 0.65), (794, 0.8), (770, 1.1), (751, 1.34)]],
            2.5,
            "cuff",
            normal=(sign, 0, 1),
        )
        pants.cord(
            [hip(783 - 6 * u, sign * (2.19 + 0.61 * u), 1) for u in [i / 12 for i in range(13)]],
            4,
            "cuff",
            steps=1,
        )
    for y, _, _ in HIP[1:]:
        row = pants.ring([hip(y, j * TAU / 72) for j in range(72)])
        pants.stitch(rim, row, "olive")
        rim = row
    pants.face(rim, "fold")
    waist.join(
        [
            [hip(y, j * TAU / 72, d) for j in range(72)]
            for y, d in [(804, -5), (805, 3), (809, 6), (842, 5), (848, -4)]
        ],
        ["cuff", "cuff", "olive", "cuff"],
    )
    waist.oval(hip(822, 0, 6), (6, 6, 3), "metal", n=16)
    pants.cord(
        [hip(y, a, 1) for y, a in [(805, 0.08), (770, 0.08), (759, 0.05), (754, 0)]], 1.6, "cuff"
    )
    return [pants, waist]
