"""Mirrored last, layered sole, quarters, tongue, lace bands and sole blocks."""

from .surface import (
    SIDES,
    Surface,
    chamfer,
    interpolate,
    section,
    smooth,
    soften,
    spline,
)


def shoes():
    def foot(x, y, z):
        side = ".L" if x > 0 else ".R"
        toe = smooth(68, 166, z)
        return {"Foot" + side: 1 - toe, "Toes" + side: toe}

    sole = Surface("Sneakers - vanilla rubber", foot, 0.84)
    sole_detail = Surface("Sneakers - tread", foot, 0.93)
    upper = Surface("Sneakers - suede uppers", foot, 0.93)
    details = Surface("Sneakers - heel and quarter panels", foot, 0.82)
    laces = Surface("Sneakers - flat woven laces", foot, 0.92)
    border = soften(
        [
            (-62, 269),
            (59, 269),
            (89, 244),
            (102, 197),
            (95, 123),
            (81, 53),
            (86, -60),
            (67, -101),
            (29, -113),
            (-40, -111),
            (-73, -93),
            (-84, -53),
            (-80, 61),
            (-95, 143),
            (-99, 219),
        ],
        0.19,
        4,
    )
    last = soften(
        [
            (-0.92, 0),
            (-0.99, 0.17),
            (-1, 0.54),
            (-0.89, 0.79),
            (-0.69, 0.97),
            (-0.58, 1),
            (0.58, 1),
            (0.69, 0.97),
            (0.89, 0.79),
            (1, 0.54),
            (0.99, 0.17),
            (0.92, 0),
        ],
        0.17,
    )
    edge = sorted((v, u) for u, v in last if u > 0)
    profile = spline(
        [
            (-104, 36, 139),
            (-98, 64, 158),
            (-76, 77, 169),
            (-28, 82, 169),
            (36, 78, 158),
            (86, 80, 155),
            (125, 86, 145),
            (171, 92, 123),
            (215, 93, 108),
            (239, 82, 105),
            (253, 69, 98),
            (258, 53, 84),
        ],
        3,
    )
    for s, _ in SIDES:
        # Both shoes turn out about their own ankle, not the center of the body.
        def place(x, y, z, s=s):
            return (s * (215 + 0.9563 * x + 0.2924 * z), y, -44 + 0.9563 * z - 0.2924 * x)

        def sole_ring(h, scale, place=place):
            return [
                place(x * scale, h + 10 * smooth(179, 272, z), 80 + (z - 80) * scale)
                for x, z in border
            ]

        sole.join(
            [
                sole_ring(y, k)
                for y, k in [
                    (6, 0.945),
                    (10, 0.99),
                    (18, 1),
                    (47, 1),
                    (51, 0.997),
                    (54, 0.99),
                    (57, 1),
                    (61, 1),
                    (63, 0.964),
                ]
            ],
            ["rubber", "rubber", "sole", "cream", "wall", "wall", "cream", "wall"],
        )
        for i, z in enumerate((-72, -25, 22, 69, 116, 163, 210, 245)):
            for j in (-1, 0, 1):
                x = j * (40 if i in (0, 7) else 47)
                hw = 17 if i in (0, 7) else 20
                hd = 13 if i == 7 else 18
                sole_detail.join(
                    [
                        [
                            place(
                                x + hw * k * u,
                                h + 9 * smooth(180, 250, z),
                                z + hd * k * v + u * 4 * j,
                            )
                            for u, v in chamfer(0.25)
                        ]
                        for h, k in [(0, 0.89), (2, 1), (13, 1)]
                    ],
                    "tread",
                )
        upper.join(
            [[place(u * rx, 51 + (h - 51) * v, z) for u, v in last] for z, rx, h in profile], "stone"
        )
        # A raised toe bumper, smooth across the top and beveled down the sides.
        upper.join(
            [
                [place(u * w, 54 + (h - 54) * v, z) for u, v in last]
                for z, w, h in [
                    (181, 93, 120),
                    (188, 96, 123),
                    (212, 96, 118),
                    (238, 88, 114),
                    (256, 72, 111),
                    (264, 60, 100),
                    (266, 54, 89),
                ]
            ],
            ["saddle", "oat", "oat", "oat", "oat", "oat"],
        )
        details.join(
            [
                [place(u * w, 54 + (h - 54) * v, z) for u, v in last]
                for z, w, h in [
                    (-108, 46, 138),
                    (-102, 64, 155),
                    (-82, 78, 163),
                    (-44, 84, 153),
                    (-30, 82, 138),
                ]
            ],
            ["saddle", "saddle", "saddle", "stripe"],
        )
        collar = []
        for h, w, d in [
            (140, 80, 84),
            (155, 86, 93),
            (170, 83, 92),
            (176, 74, 86),
            (177, 66, 73),
            (172, 57, 65),
            (140, 54, 60),
        ]:
            collar.append([place(u * w, h + 5 * v, -6 + v * d) for u, v in section(40, 2.7)])
        details.join(
            collar,
            ["saddle", "collar", "saddle", "collar", "footbed", "footbed", "collar"],
            loop=True,
        )
        upper.tube(
            [
                (*place(0, h, z), w, d)
                for h, z, w, d in [
                    (118, 181, 56, 8),
                    (137, 154, 59, 9),
                    (164, 94, 57, 9),
                    (186, 62, 49, 8),
                    (188, 57, 43, 6),
                ]
            ],
            "saddle",
            chamfer(0.23),
            steps=3,
            normal=(0, 1, 0),
        )
        for side in (-1, 1):
            # Trace the actual last so the stripes do not dip through the instep.
            def panel(z, h, depth, side=side, place=place):
                width, rise = interpolate(profile, z)
                (fraction,) = interpolate(edge, (h - 51) / (rise - 51))
                return place(side * (fraction * width + depth), h, z)

            for z in (25, 70, 115):
                details.join(
                    [
                        [
                            panel(z - 0.39 * (h - 65) + 15 * u, h, delta)
                            for u, delta in [
                                (-1, -5),
                                (-1, 2),
                                (-0.94, 4),
                                (-0.84, 4.5),
                                (0, 4.5),
                                (0.84, 4.5),
                                (0.94, 4),
                                (1, 2),
                                (1, -5),
                                (0, -5),
                            ]
                        ]
                        for h in range(58, 143, 4)
                    ],
                    "stripe",
                )
            upper.tube(
                [
                    (*place(side * w, y, z), 10, 13)
                    for y, z, w in [(125, 184, 70), (143, 149, 66), (160, 104, 63), (166, 78, 62)]
                ],
                "stone",
                chamfer(0.28),
                steps=3,
                normal=(0, 1, 0),
            )
        for j, z in enumerate((184, 152, 120, 88)):
            w, h = 72 - 2 * j, 134 + j * 13.5
            path = [
                (u, h + rise, z + shift)
                for u, rise, shift in [
                    (-w, -15, -1),
                    (-w + 7, -5, 0),
                    (-w + 19, 0, 0),
                    (1, 3, 1),
                    (w - 20, 1, 0),
                    (w - 9, -3, -1),
                    (w, -15, -1),
                ]
            ]
            laces.tube(
                [(*place(x, y, d), 5.8, 11.7) for x, y, d in path],
                "laces",
                chamfer(0.23),
                steps=3,
                normal=(s * 0.2924, 0, 0.9563),
            )
    return [sole, sole_detail, upper, details, laces]
