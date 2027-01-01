"""Sculpt the five layers of the cut, a warm tapered jaw and a fitted headset."""

import math

from .surface import (
    SIDES,
    TAU,
    Surface,
    chamfer,
    interpolate,
    section,
    smooth,
    soften,
    spline,
)

GAZE = {
    "TR_Look_Left": (1, 0),
    "TR_Look_Right": (-1, 0),
    "TR_Look_Up": (0, 1),
    "TR_Look_Down": (0, -1),
}

# Height, temple half-width, front, back. The cheeks turn into a broad chin,
# not a sphere, and provide a nearly planar inset for the upright eye marks.
PROFILE = spline(
    [
        (1416, 39, 91, -10),
        (1424, 77, 120, -63),
        (1440, 114, 136, -103),
        (1456, 134, 143, -126),
        (1486, 144, 147, -141),
        (1536, 147, 148, -149),
        (1580, 149, 148, -154),
        (1628, 149, 147, -156),
        (1686, 145, 137, -147),
        (1725, 126, 118, -132),
        (1757, 78, 79, -94),
        (1766, 26, 23, -35),
    ],
    4,
)


def front(x, h):
    width, f, r = interpolate(PROFILE, h)
    return ((f + r) + (f - r) * max(0, 1 - (abs(x) / width) ** 4) ** 0.25) / 2


def features():
    head = Surface("Face - sunlit sienna", "Head", 0.90)
    head.loft([(h, 0, (f + r) / 2, w, (f - r) / 2) for h, w, f, r in PROFILE], "face", section(80, 4))

    def influence(x, y, z):
        return smooth(67, 139, z) * (1 - smooth(95, 146, abs(x)))

    def eyelid(x, y, z):
        return influence(x, y, z) * math.exp(-(((abs(x) - 65) / 32) ** 2) - ((y - 1580) / 48) ** 2)

    def smile(x, y, z):
        f = influence(x, y, z) * math.exp(-(((abs(x) - 58) / 54) ** 2) - ((y - 1507) / 45) ** 2)
        return x + 0.09 * x * f, y + 10 * f, z + 3 * f

    def jaw(x, y, z):
        f = smooth(-42, 97, z) * (1 - smooth(1447, 1536, y))
        return x * (1 - 0.026 * f), y - 18 * f, z - 4 * f

    head.morph("TR_Smile", smile)
    head.morph("TR_Jaw_Open", jaw)
    for sign, side in SIDES:

        def blink(x, y, z, s=sign):
            f = eyelid(x, y, z) if x * s > 0 else 0
            return x, y - 0.25 * (y - 1579) * f, z + 0.6 * f

        head.morph("TR_Blink_" + side[-1], blink)
    for name, (dx, dy) in GAZE.items():

        def look(x, y, z, dx=dx, dy=dy):
            f = eyelid(x, y, z)
            return x + 2.6 * dx * f, y + 2.1 * dy * f, z

        head.morph(name, look)

    eyes = Surface("Eyes - espresso inlays", "Head", 0.92)
    brows = Surface("Brows - tapered umber", "Head")
    details = Surface("Face - nose and ears", "Head", 0.89)
    for sign, side in SIDES:
        # Short radiused corners keep the reference's 2:5 vertical marks.
        contour = soften(
            [(-8, -25), (8, -25), (11, -22), (11, 22), (8, 25), (-8, 25), (-11, 22), (-11, -22)], 0.12
        )
        eyes.join(
            [
                [
                    (
                        sign * 65 + x * scale,
                        1580 + y * scale,
                        front(sign * 65 + x * scale, 1580 + y * scale) + depth,
                    )
                    for x, y in contour
                ]
                for scale, depth in [(1.04, -2.5), (1.046, 0.8), (1, 2.2), (0.88, 3.0)]
            ],
            "eyes",
        )
        brows.tube(
            [
                (sign * x, y, front(x, y) + 2.8, r, 1.9)
                for x, y, r in [
                    (39, 1618, 1.3),
                    (47, 1620, 4.4),
                    (70, 1624, 5),
                    (84, 1624, 3.8),
                    (93, 1621, 0.7),
                ]
            ],
            "brow",
            section(10),
            steps=3,
        )
        details.oval((sign * 142, 1547, 4), (23, 44, 28), "skin")
        details.oval((sign * 158, 1547, 7), (9, 28, 19), "warm")

    # Every shape needs the full paired mesh, even for a one-sided wink.
    for sign, side in SIDES:

        def close(x, y, z, s=sign):
            if x * s < 0:
                return x, y, z
            h = 1577 + (y - 1580) * 0.095 + 2 * (1 - ((abs(x) - 65) / 12) ** 2)
            return x, h, front(x, h) + z - front(x, y)

        eyes.morph("TR_Blink_" + side[-1], close)
        for direction in ("Up", "Down"):

            def expression(x, y, z, s=sign, direction=direction):
                if x * s < 0:
                    return x, y, z
                u = (abs(x) - 40) / 52
                h = y + (19 - 7 * u if direction == "Up" else -17 + 8 * u)
                return x, h, front(x, h) + z - front(x, y)

            brows.morph(f"TR_Brow_{direction}_{side[-1]}", expression)
    for name, (dx, dy) in GAZE.items():

        def shift(x, y, z, dx=dx, dy=dy):
            a, b = x + 10 * dx, y + 8 * dy
            return a, b, front(a, b) + z - front(x, y)

        eyes.morph(name, shift)
    details.loft(
        [
            (1504, 0, 146, 5, 5),
            (1508, 0, 150, 13, 10),
            (1510, 0, 150, 15, 12),
            (1514, 0, 150, 14, 11),
            (1528, 0, 147, 9, 8),
            (1551, 0, 145, 3, 4),
        ],
        ["under", "nose", "tip", "nose", "skin"],
        chamfer(0.52, 0.09),
    )
    neck = Surface("Neck - collar transition", neck_weight)
    neck.loft(
        [
            (1232, 0, -7, 112, 104),
            (1319, 0, -4, 103, 94),
            (1368, 0, -6, 90, 83),
            (1419, 0, -7, 76, 74),
            (1467, 0, -9, 83, 81),
        ],
        "neck",
        section(40, 2.52),
        steps=3,
    )
    return [head, details, eyes, brows, neck]


def neck_weight(x, y, z):
    chest = 1 - smooth(1292, 1350, y)
    head = smooth(1400, 1474, y)
    return {"Chest": chest, "Neck": 1 - chest - head, "Head": head}


def band_slot(surface, start, direction):
    """Leave the arch between front and rear locks. Widen the slot at each cup."""
    for i in range(start, len(surface.points)):
        x, y, z = surface.points[i]
        cup = smooth(98, 142, abs(x)) * (1 - smooth(1630, 1680, y))
        clearance = 44 + cup * 54 - direction * 21
        depth = direction * z
        # Compress the concealed roots smoothly without flattening the tips.
        if depth < clearance + 24:
            depth = clearance + 24**2 / (clearance + 48 - depth)
        surface.points[i] = (x, y, direction * depth)


def haircut():
    roots = Surface("Hair - hairline and undercut", "Head", 0.86)
    layers = Surface("Hair - layered nape", "Head", 0.80)
    fringe = Surface("Hair - swept fringe", "Head", 0.78)
    crown = Surface("Hair - crown ridges", "Head", 0.77)
    # The temple fills the space behind each slider; the rounded crown
    # touches the soft underside of the band, not the ivory outer strip.
    cap = [
        (1415, 145, 138),
        (1470, 154, 157),
        (1594, 157, 168),
        (1634, 160, 167),
        (1655, 169, 164),
        (1676, 184, 158),
        (1702, 181, 149),
        (1733, 164, 136),
        (1765, 138, 114),
        (1787, 111, 96),
        (1804, 84, 72),
        (1817, 49, 47),
        (1822, 13, 11),
    ]
    rings = []
    for i in range(31):
        row = []
        for j in range(64):
            a = TAU * j / 64 - math.pi
            base = 1662 - 179 * smooth(0.48, 1.47, abs(a)) - 54 * smooth(1.46, 2.57, abs(a))
            y = base + (1822 - base) * math.sin(i * 1.56 / 30)
            w, d = interpolate(cap, y)
            power = 3.85 - 1.65 * smooth(1633, 1729, y)
            u, v = math.sin(a), math.cos(a)
            r = (abs(u) ** power + abs(v) ** power) ** (-1 / power)
            r *= (0.90, 0.99, 1)[min(i, 2)]
            row.append((w * r * u, y, d * r * v - 9 - 12 * smooth(1635, 1740, y)))
        rings.append(row)
    roots.join(rings, "root")

    # A small flattened ridge on each lock catches light without a hard
    # triangle fan. Width and depth can taper independently along the cut.
    blade = soften(
        [
            (-0.11, 1),
            (0.11, 0.93),
            (0.90, 0.17),
            (1, -0.10),
            (0.72, -0.67),
            (-0.11, -0.97),
            (-0.93, -0.41),
            (-1, 0.09),
        ],
        0.078,
        2,
    )
    for layer, (count, arc, top, bottom, radius, width) in enumerate(
        [
            (7, 1.16, 1651, 1440, 163, 62),
            (8, 1.24, 1761, 1533, 190, 67),
            (7, 1.40, 1810, 1648, 179, 72),
        ]
    ):
        for j in range(count):
            a = arc * (2 * j / (count - 1) - 1)
            dx, dz = math.sin(a), -math.cos(a)
            outer = abs(dx) ** 4
            lean = 36 * math.sin(4 * j + layer * 1.2) + 16 * math.cos(a)
            end = bottom + 27 * math.cos(j * 2.5 + 0.6 * layer) + outer * (52 if layer == 0 else 23)
            span = width * (1 + 0.17 * math.cos(3.8 * j + layer))

            def station(side, h, r, w, d, dx=dx, dz=dz):
                return dx * r - dz * side, h, dz * r + dx * side - 12, w, d

            path = [
                station(-lean, top - 7, radius - 77, span * 0.48, 23),
                station(0, top - 33, radius - 30, span * 0.93, 43),
                station(0.6 * lean, 0.53 * top + 0.47 * end, radius, span, 40),
                station(lean, 0.24 * top + 0.76 * end, radius + 9, span * 0.49, 24),
                station(1.5 * lean, end, radius + (8, 24, 51)[layer], 2.6, 3.0),
            ]
            layers.tube(
                path,
                ("deep", "espresso", "nape", "chestnut")[(j + 2 * layer) % 4],
                blade,
                steps=3,
                normal=(dx, 0, dz),
            )
    band_slot(layers, 0, -1)
    temples = len(layers.points)
    for s, _ in SIDES:
        # The locks in front of the cushion live in a different depth band
        # from the rear fringe. Leave the central ear slot open.
        for tone, lock in [
            (
                "deep",
                [
                    (119, 1720, 43, 45, 28),
                    (154, 1649, 81, 45, 35),
                    (156, 1574, 104, 33, 28),
                    (137, 1497, 113, 2, 2),
                ],
            ),
            (
                "espresso",
                [
                    (113, 1752, 12, 42, 21),
                    (158, 1682, 70, 46, 34),
                    (179, 1613, 95, 34, 24),
                    (183, 1542, 100, 2, 3),
                ],
            ),
            (
                "chestnut",
                [
                    (55, 1793, 44, 46, 36),
                    (117, 1761, 73, 64, 42),
                    (165, 1703, 92, 43, 30),
                    (211, 1667, 122, 2, 2),
                ],
            ),
        ]:
            layers.tube(
                [(s * x, y, z, w, d) for x, y, z, w, d in lock],
                tone,
                blade,
                steps=3,
                normal=(s * 0.62, 0, 0.79),
            )
    band_slot(layers, temples, 1)

    # The large rake sweeps toward the viewer's left; the center tooth
    # ends between the eyes. Each point is a center and two radii in mm.
    for color, lock in [
        (
            "deep",
            [
                (48, 1775, 70, 58, 35),
                (-67, 1734, 128, 71, 40),
                (-142, 1668, 141, 47, 31),
                (-174, 1554, 137, 2, 2),
            ],
        ),
        (
            "espresso",
            [
                (9, 1784, 67, 52, 48),
                (92, 1743, 139, 65, 42),
                (131, 1672, 148, 43, 35),
                (141, 1574, 149, 2.1, 2),
            ],
        ),
        (
            "chestnut",
            [
                (60, 1761, 88, 33, 23),
                (9, 1730, 154, 74, 51),
                (-94, 1704, 180, 67, 36),
                (-184, 1652, 169, 39, 19),
                (-266, 1609, 138, 2, 2),
            ],
        ),
        (
            "deep",
            [
                (48, 1783, 109, 31, 28),
                (90, 1744, 150, 52, 47),
                (123, 1711, 170, 52, 38),
                (156, 1665, 153, 43, 26),
                (189, 1615, 139, 2, 2),
            ],
        ),
        (
            "mahogany",
            [
                (77, 1789, 88, 45, 28),
                (29, 1757, 160, 77, 42),
                (-44, 1702, 182, 60, 44),
                (-109, 1652, 181, 36, 24),
                (-172, 1572, 160, 2, 2),
            ],
        ),
        (
            "espresso",
            [
                (37, 1810, 97, 41, 23),
                (49, 1752, 160, 68, 42),
                (37, 1696, 189, 60, 38),
                (22, 1640, 199, 28, 23),
                (9, 1593, 202, 2, 2),
            ],
        ),
    ]:
        fringe.tube(lock, color, blade, steps=4)
    band_slot(fringe, 0, 1)
    for color, lock in [
        (
            "espresso",
            [
                (102, 1755, 66, 42, 30),
                (16, 1798, 109, 53, 39),
                (-91, 1780, 135, 53, 37),
                (-175, 1731, 135, 35, 26),
                (-249, 1688, 111, 2, 2),
            ],
        ),
        (
            "chestnut",
            [
                (107, 1763, 45, 38, 29),
                (49, 1793, 74, 47, 36),
                (-76, 1796, 74, 45, 45),
                (-164, 1807, 62, 26, 23),
                (-241, 1820, 55, 2, 2),
            ],
        ),
        (
            "deep",
            [
                (-114, 1738, 59, 47, 40),
                (-36, 1802, 70, 44, 54),
                (39, 1823, 59, 34, 38),
                (124, 1874, 39, 2, 2),
            ],
        ),
        (
            "mahogany",
            [
                (60, 1751, 80, 45, 30),
                (3, 1782, 128, 52, 32),
                (-41, 1813, 142, 32, 20),
                (-134, 1857, 85, 2, 2),
            ],
        ),
        (
            "espresso",
            [
                (-9, 1760, 36, 37, 26),
                (85, 1791, 54, 56, 47),
                (159, 1763, 36, 37, 31),
                (228, 1727, 31, 2, 2),
            ],
        ),
        (
            "chestnut",
            [
                (-52, 1773, 55, 19, 20),
                (41, 1806, 111, 49, 36),
                (119, 1812, 97, 32, 18),
                (189, 1833, 79, 2, 2),
            ],
        ),
        (
            "nape",
            [
                (27, 1750, 110, 30, 23),
                (-69, 1777, 143, 42, 34),
                (-136, 1799, 130, 29, 21),
                (-193, 1808, 112, 2, 2),
            ],
        ),
        (
            "deep",
            [
                (67, 1750, -51, 38, 30),
                (18, 1808, -87, 49, 37),
                (-71, 1824, -99, 31, 23),
                (-145, 1813, -147, 2, 2),
            ],
        ),
        (
            "espresso",
            [
                (-34, 1747, -71, 42, 51),
                (71, 1784, -96, 54, 46),
                (133, 1774, -114, 29, 25),
                (204, 1747, -128, 2, 2),
            ],
        ),
    ]:
        start = len(crown.points)
        crown.tube(lock, color, blade, steps=4, normal=(0, 1, 0.24))
        band_slot(crown, start, 1 if lock[0][2] > 0 else -1)
    return [roots, layers, fringe, crown]


def headset():
    shells = Surface("Headphones - pearl housings", "Head", 0.48, 0.16)
    pad = Surface("Headphones - cushioned lining", "Head", 0.91)
    fittings = Surface("Headphones - sliders and pivots", "Head", 0.47, 0.38)
    for s, _ in SIDES:

        def cup(x, h, d, s=s):
            return [
                (s * x, 1544 + h * u + 0.115 * d * v, -4 + d * v - 0.115 * h * u)
                for u, v in chamfer(0.45, 0.105)
            ]

        pad.join(
            [
                cup(*row)
                for row in [
                    (156, 49, 37),
                    (144, 54, 43),
                    (143, 69, 58),
                    (149, 83, 70),
                    (162, 88, 75),
                    (177, 85, 72),
                    (183, 72, 61),
                    (179, 47, 38),
                ]
            ],
            ["felt", "pad", "pad", "padedge", "pad", "pad", "felt", "felt"],
            loop=True,
        )
        pad.join([cup(*row) for row in [(169, 70, 59), (178, 73, 60), (185, 71, 58)]], "felt")
        shells.join(
            [
                cup(*row)
                for row in [
                    (175, 77, 64),
                    (180, 85, 73),
                    (190, 87, 75),
                    (201, 87, 75),
                    (209, 85, 73),
                    (210, 82, 70),
                    (213, 82, 70),
                    (216, 85, 73),
                    (227, 82, 71),
                    (241, 68, 57),
                    (242, 66, 54),
                    (242, 62, 50),
                    (243, 60, 48),
                ]
            ],
            [
                "padedge",
                "side",
                "ivory",
                "side",
                "metal",
                "hinge",
                "ivory",
                "ivory",
                "rim",
                "ivory",
                "shell",
                "ivory",
            ],
        )
        fittings.tube(
            [
                (s * 205, 1620, -11, 24, 32),
                (s * 209, 1631, -12, 24, 32),
                (s * 210, 1635, -12, 19, 26),
                (s * 210, 1688, -18, 17, 25),
            ],
            ["hinge", "padedge", "metal"],
            chamfer(0.23),
        )
        for h in (1643, 1655):
            fittings.oval((s * 228, h, -15), (2.3, 3.4, 3.4), "pad", n=12)
    arch = [
        (-210, 1672),
        (-210, 1689),
        (-195, 1733),
        (-156, 1785),
        (-99, 1822),
        (-46, 1838),
        (0, 1840),
        (46, 1838),
        (99, 1822),
        (156, 1785),
        (195, 1733),
        (210, 1689),
        (210, 1672),
    ]
    shells.tube([(x, y, -21, 12, 33) for x, y in arch], "ivory", chamfer(0.26, 0.21), steps=3)
    pad.tube([(x * 0.946, y - 8, -21, 12, 30) for x, y in arch], "pad", chamfer(0.44, 0.26), steps=3)
    for s, _ in SIDES:
        fittings.tube(
            [
                (s * 210, 1666, -21, 13, 33),
                (s * 210, 1669, -21, 14, 34),
                (s * 210, 1675, -21, 14, 34),
                (s * 210, 1677, -21, 12, 33),
            ],
            ["side", "hinge", "rim"],
            chamfer(0.24),
        )
    return [pad, shells, fittings]
