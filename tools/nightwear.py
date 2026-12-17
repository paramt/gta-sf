"""North Beach evening cast. Blender -b --factory-startup -P tools/nightwear.py

Nine articulated parts per look, using the walking rig from people.py.
_DYE marks the main fabric for per-instance color changes after baking.
"""

from pathlib import Path
import sys
from math import sin, cos, pi, sqrt
import bpy
import bmesh
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

# people.py runs the whole cast when no actor is selected.
sys.path.insert(0, str(Path(__file__).resolve().parent))
args = sys.argv
try:
    sys.argv = [args[0], "--", "nightwear"]
    import people as p
finally:
    sys.argv = args

GOLD, IVORY, INK = "ffcb68", "fff2d9", "231d2a"
# Portrait, complexion, hair, fabric, trousers, trim, footwear
CAST = [
    ("ped1", "bf7756", "201723", "ec2549", INK, GOLD, "271723"),
    ("ped2", "804539", "241a1b", "0896a6", "f3dbb8", "ffbe61", "743621"),
    ("ped4", "7a422f", "332029", "ffac33", "ffac33", IVORY, "9d622d"),
    ("ped8", "d0976f", "27191b", "313243", "b3a89c", IVORY, "2f201f"),
    ("ped6", "f3b28f", "9a442d", "14956e", INK, IVORY, "b76737"),
    ("ped2", "d78957", "532b20", "ed6531", "373855", "ffdfa8", "ede4d6"),
    ("ped4", "dc995f", "b17737", "ad79fa", "302539", "f1dcff", "30223a"),
    ("ped8", "97543d", "251c21", "4a65e5", "354762", "ffaf94", "fff5d7"),
]


def dyed(part, start=0):
    if not hasattr(part, "fabric"):
        part.fabric = set()
    part.fabric.update(range(start, len(part.points)))


def distant(b, vertices, color):
    """Keep bold prints and facial features readable after decimation."""
    if not hasattr(b, "details"):
        b.details = []
    b.details.append((vertices, p.color(color)))


def dress(b, i, cloth, trim):
    # Flared flutes ease the skirt away from the advancing knees. A rising
    # side seam and rolled piping give the wrap dress a different silhouette.
    hem = 0.673 if i == 0 else 0.641
    profile = [
        (hem, 0.218, 0.232),
        (hem + 0.009, 0.22, 0.232),
        (0.753, 0.202, 0.194),
        (0.852, 0.188, 0.141),
        (0.93, 0.179, 0.125),
        (1, 0.157, 0.111),
        (1.058, 0.143, 0.109),
    ]

    def skirt(a, z, w, d):
        t = p.unit((1 - z) / (1 - hem))
        flare = (0.011 * cos(12 * a + z * 1.9) + 0.005 * sin(7 * a)) * t * t
        lift = (0.012 * cos(6 * a) if i == 0 else 0.054 * sin(a + 0.25) + 0.012 * cos(3 * a)) * t
        # The lower sections flatten in front of the knees and flare further
        # at the longer edge, clearing the advancing thigh of a brisk walker.
        depth = d + flare - 0.44 * lift
        return (
            (w + flare) * sin(a),
            -0.005 + 0.012 * t + depth * p.rounded_square(cos(a), 1 - 0.47 * t),
            z + lift,
        )

    b.grid(
        [
            [b.point(skirt(a, z, w, d), p.dye(cloth, 1 + 0.14 * cos(12 * a + z * 1.9))) for a in p.arc(60)]
            for z, w, d in profile
        ],
        caps=True,
    )
    dyed(b)
    b.path(trim, [skirt(a, *profile[1]) for a in p.arc(60) + [0]], 0.003, 5)
    if i == 4:
        b.path(trim, [skirt(0.18 + 0.92 * j / 6, *row) for j, row in enumerate(profile)], 0.0045, 6, curve=2)
        # Scatter flowers along the flounce, positioned on the pleats.
        for a in p.arc(15):
            for angle in p.arc(5):
                bloom = []
                for r, t in [(0, 0), (0.85, -0.53), (1, 0), (0.85, 0.53)]:
                    z = hem + 0.058 + 0.022 * r * sin(angle + t + a)
                    u = a + 0.116 * r * cos(angle + t + a)
                    w, d = p.section(profile, z)
                    bloom.append(skirt(u, z, w + 0.004, d + 0.004))
                b.panel(bloom, trim, flip=True)


def top(b, i, skin, cloth, pants, trim):
    woman = i % 2 == 0
    width = 0.157 if woman else 0.176
    waist = 0.133 if woman else 0.163
    if i in (0, 4):
        dress(b, i, cloth, trim)
    else:
        b.finish = 1
        # Blend the two leg sections into a continuous yoke. The center seam
        # tapers up between the thighs to allow for a full walking stride.
        hip = [
            (0.813, 0, -0.01, 0.02, 0.018),
            (0.851, 0, -0.01, 0.096, 0.051),
            (0.904, 0, -0.01, 0.162, 0.094),
            (0.946, 0, -0.008, 0.167, 0.106),
        ]
        if woman:
            hip.extend([(1.026, 0, -0.005, waist + 0.012, 0.111), (1.06, 0, -0.002, waist, 0.096)])
        else:
            hip.append((0.982, 0, -0.006, 0.151, 0.088))
        b.loft(pants, hip, 24)
        if i == 2:
            dyed(b)
    b.finish = 0
    bottom = 1.025 if woman else 0.968 if i == 3 else 0.928
    depth = 0.113 if woman else 0.137
    rows = p.smooth(
        [
            (bottom, 0, 0, waist + 0.013, depth),
            (bottom + 0.02, 0, 0, waist + 0.014, depth + 0.003),
            (1.10, 0, 0.003, waist, 0.108),
            (1.146, 0, 0.004, waist, 0.106),
            (1.24, 0, 0.009, width - 0.019, 0.116),
            (1.304, 0, 0.012, width - 0.009, 0.131),
            (1.345, 0, 0.012, width - 0.005, 0.126),
            (1.401, 0, 0.011, width, 0.109),
            (1.428, 0, 0.009, width - 0.008, 0.097),
            (1.459, 0, 0.009, 0.112, 0.078),
            (1.481, 0, 0.018, 0.068, 0.064),
        ],
        2,
    )

    def point(z, a, extra=0):
        _, y, w, d = p.section(rows, z)
        r = 0.003 * sin(a * 9 + z * 19) + 0.003 * cos(6 * a - z * 13) + extra
        return ((w + r) * sin(a), y + (d + r) * cos(a), z)

    start = len(b.points)
    b.grid(
        [
            [
                b.point(
                    point(z, a), p.dye(cloth, 1 + 0.073 * cos(a * 9 + z * 19) + 0.035 * sin(6 * a - z * 13))
                )
                for a in p.arc(32)
            ]
            for z, *_ in rows
        ],
        caps=True,
    )
    dyed(b, start)
    b.finish = 2
    b.loft(
        skin,
        [
            (1.425, 0, 0.012, 0.078, 0.065),
            (1.483, 0, 0.019, 0.061, 0.061),
            (1.537, 0, 0.023, 0.055, 0.058),
            (1.591, 0, 0.031, 0.062, 0.064),
        ],
        16,
    )
    b.finish = 0

    def ribbon(col, path, width, h=0.004):
        b.grid([[b.point(point(z, a + side * width, h), col) for side in p.SIDES] for z, a in path], loop=False)

    def piping(col, path, radius=0.003):
        b.path(col, [point(z, a, 0.006) for z, a in path], radius, 5, curve=2)

    if woman:
        # Cinched waist with a clasp, evening chain and pendant.
        belt = INK if i in (0, 6) else trim
        b.loft(
            belt,
            [
                (1.021, 0, 0, 0.154, 0.122),
                (1.028, 0, 0, 0.157, 0.126),
                (1.064, 0, 0, 0.157, 0.126),
                (1.073, 0, 0, 0.151, 0.12),
            ],
            26,
        )
        if i in (0, 6):
            b.oval(GOLD, (0, 0.127, 1.045), 0.028, 0.006, 0.023, 12, 4)
            b.oval(INK, (0, 0.132, 1.045), 0.015, 0.003, 0.012, 10, 4)
        elif i == 4:
            b.oval(trim, (0.129, 0.087, 1.048), 0.026, 0.022, 0.023)
            for s in p.SIDES:
                b.path(
                    trim,
                    [
                        (0.132, 0.088, 1.048),
                        (0.151, 0.08 + s * 0.043, 1.09),
                        (0.174, 0.082 + s * 0.048, 1.062),
                        (0.132, 0.088, 1.048),
                    ],
                    0.009,
                    6,
                    curve=3,
                    depth=1.65,
                )
                b.path(
                    trim,
                    [(0.132, 0.088, 1.04), (0.144, 0.101, 0.97), (0.157, 0.1 + s * 0.04, 0.88)],
                    [0.008, 0.015, 0.019],
                    6,
                    curve=3,
                    axis=V((0, 1, 0)),
                    depth=0.29,
                )
        else:
            for z in [1.029, 1.061]:
                b.loft(GOLD, [(z, 0, 0, 0.158, 0.128), (z + 0.006, 0, 0, 0.158, 0.128)], 24)
        if i in (0, 2):
            for s in p.SIDES:
                piping(
                    GOLD, [(1.338, 0), (1.37, 0.25 * s), (1.419, 0.48 * s), (1.454, 0.63 * s), (1.48, 1 * s)]
                )
            b.oval(GOLD, point(1.335, 0, 0.009), 0.012, 0.006, 0.018, 9, 5)
        if i == 4:
            piping(trim, [(1.075, 1.15), (1.24, 0.37), (1.344, -0.1), (1.403, -0.49), (1.448, -0.95)], 0.007)
        elif i == 2:
            for s in p.SIDES:
                ribbon(trim, [(z, 1.21 * s) for z, *_ in rows], 0.069)
            for k in range(3):
                b.oval(GOLD, point(1.146 + 0.058 * k, 0, 0.004), 0.008, 0.006, 0.008, 7, 4)
        elif i == 6:
            for j in range(8):
                piping(
                    trim, [(1.135 + j * 0.032 + 0.055 * (a / 6) ** 2, a * 0.18) for a in range(-6, 7)], 0.0028
                )
        if i == 6:
            # The bag hangs in front of the hip to stay clear of swinging hands.
            front = [(1.038, 0.86), (1.133, 0.55), (1.255, 0.08), (1.371, -0.42), (1.45, -0.98)]
            strap = [point(z, a, 0.013) for z, a in p.smooth(front)]
            strap += [(-0.103, 0.013, 1.468)]
            strap += [point(z, pi - a, 0.013) for z, a in p.smooth(front)[::-1]]
            b.path(INK, strap, 0.011, 6)
            b.loft(
                INK,
                [
                    (0.864, 0.099, 0.109, 0.068, 0.028),
                    (0.876, 0.099, 0.109, 0.082, 0.036),
                    (1.012, 0.099, 0.109, 0.082, 0.037),
                    (1.028, 0.099, 0.109, 0.07, 0.027),
                ],
                14,
                e=0.48,
            )
            b.loft(
                "653961",
                [
                    (0.943, 0.099, 0.109, 0.084, 0.041),
                    (0.967, 0.099, 0.109, 0.085, 0.042),
                    (1.022, 0.099, 0.109, 0.079, 0.036),
                ],
                14,
                e=0.45,
            )
            b.oval(GOLD, (0.099, 0.151, 0.954), 0.017, 0.007, 0.01)
        elif i in (0, 2):
            b.loft(
                INK if i == 2 else GOLD, [(1.484, 0, 0.019, 0.064, 0.065), (1.495, 0, 0.019, 0.064, 0.065)], 20
            )
    else:
        # Open camp collar with contrasting facing, inset tee and pearl buttons.
        open_to = bottom if i == 7 else 1.352 if i == 3 else 1.283
        inset = [
            (
                z,
                (
                    0.32 + 0.3 * p.unit((z - 1.25) / 0.2)
                    if i == 7
                    else 0.021 + 0.69 * (z - open_to) / (1.477 - open_to)
                ),
            )
            for z, *_ in rows
            if z >= open_to
        ]
        under = IVORY if i in (3, 7) else skin
        b.grid(
            [[b.point(point(z, a * w / 4, 0.004), under) for a in range(-4, 5)] for z, w in inset], loop=False
        )
        if i != 7:
            for s in p.SIDES:
                distant(
                    b,
                    [point(z, s * a, 0.014) for z, a in [(open_to, 0), (1.357, 0), (1.357, 0.205)]][::s],
                    under,
                )
                distant(
                    b,
                    [
                        point(z, s * a, 0.014)
                        for z, a in [(1.357, 0), (1.414, 0), (1.414, 0.46), (1.357, 0.205)]
                    ][::s],
                    under,
                )
                distant(
                    b,
                    [point(z, s * a, 0.011) for z, a in [(1.414, 0), (1.475, 0), (1.475, 0.71), (1.414, 0.46)]][
                        ::s
                    ],
                    under,
                )
        for s in p.SIDES:
            lapel = [
                (1.374, 0.71, 0.73),
                (1.404, 0.58, 0.86),
                (1.428, 0.45, 0.99),
                (1.453, 0.49, 1.06),
                (1.48, 0.69, 1.08),
            ]
            b.grid(
                [
                    [b.point(point(z, s * (lo + t * (hi - lo)), 0.014), trim) for t in (0, 0.5, 1)]
                    for z, lo, hi in lapel
                ],
                loop=False,
                flip=s < 0,
            )
            distant(
                b,
                [point(z, s * a, 0.021) for z, a in [(1.374, 0.72), (1.45, 1.08), (1.48, 0.81), (1.455, 0.39)]][
                    ::s
                ],
                trim,
            )
            piping(trim, [(z, s * w) for z, w in inset], 0.004)
        if i in (1, 5):
            for s in p.SIDES:
                piping(GOLD, [(1.364, 0), (1.4, 0.31 * s), (1.444, 0.48 * s), (1.478, 0.69 * s)], 0.003)
        if i == 3:
            # Double welts and a folded square on the breast pocket.
            ribbon(cloth, [(z, -0.5) for z in (1.193, 1.22, 1.258, 1.295)], 0.313, 0.014)
            b.panel(
                [
                    point(z, a, 0.011)
                    for z, a in [(1.296, -0.77), (1.338, -0.63), (1.307, -0.50), (1.32, -0.35), (1.296, -0.24)]
                ],
                IVORY,
            )
            piping(trim, [(1.297, a) for a in (-0.81, -0.66, -0.5, -0.34, -0.18)], 0.005)
            piping(trim, [(1.293, -0.81), (1.204, -0.81), (1.184, -0.5), (1.204, -0.18), (1.293, -0.18)], 0.002)
        for j in range(6):
            b.oval(
                GOLD if i == 3 else IVORY,
                point(0.997 + j * 0.055, 0.39 if i == 7 else 0, 0.008),
                0.006,
                0.004,
                0.006,
                7,
                4,
            )
        if i in (3, 5):
            for j in range(14):
                a = (j + 0.5) * 2 * pi / 14
                if i == 3 and (abs(sin(a)) > 0.87 or abs(sin(a)) < 0.27):
                    continue
                end = 1.284 if i == 5 and cos(a) > 0.9 else 1.432
                ribbon(trim, [(z, a) for z, *_ in rows if z < end], 0.018 if i == 3 else 0.076)
                if abs(sin(a)) < 0.9:
                    zs = [bottom + 0.01, 1.119, 1.287, min(1.397, end + 0.013)]
                    w = 0.03 if i == 3 else 0.086
                    for z0, z1 in zip(zs, zs[1:]):
                        distant(
                            b,
                            [point(z, a + u * w, 0.012) for z, u in [(z0, -1), (z1, -1), (z1, 1), (z0, 1)]],
                            trim,
                        )
    if i == 1:
        for j in range(4):
            for k in range(10):
                a = 2 * pi * (k + 0.5 * (j % 2)) / 10
                z = bottom + 0.057 + j * 0.086
                if abs(sin(a)) < 0.85:
                    distant(
                        b,
                        [
                            point(z + v, a + u, 0.012)
                            for v, u in [(-0.031, 0), (0.03, -0.16), (0.018, 0), (0.03, 0.16)]
                        ],
                        trim,
                    )
                for s in p.SIDES:
                    # A cut-paper bird-of-paradise motif, repeated in offset rows.
                    b.panel(
                        [
                            point(z + v, a + u * s, 0.004)
                            for v, u in [(-0.032, 0), (0.012, 0.054), (0.036, 0.204), (0.004, 0.16)]
                        ],
                        trim if s == 1 else IVORY,
                        flip=s < 0,
                    )
    if i in (4, 7):
        # Printed petals hug the fabric at the shoulders and around the back.
        for j in range(4):
            for k in range(11):
                a = 2 * pi * (k + 0.5 * (j % 2)) / 11
                z = bottom + 0.072 + j * 0.087 + 0.012 * sin(5 * a)
                if i == 7 and abs(sin(a)) < 0.61 and cos(a) > 0:
                    continue
                if abs(sin(a)) < 0.81:
                    distant(
                        b,
                        [
                            point(z + v, a + u, 0.012)
                            for v, u in [(-0.023, 0), (0, -0.14), (0.023, 0), (0, 0.14)]
                        ],
                        trim,
                    )
                for l in p.arc(5):
                    b.panel(
                        [
                            point(z + 0.026 * r * sin(l + t + a), a + 0.17 * r * cos(l + t + a), 0.0045)
                            for r, t in [(0, 0), (0.78, -0.51), (1, 0), (0.78, 0.51)]
                        ],
                        trim,
                        flip=True,
                    )
                b.oval(GOLD, point(z, a, 0.005), 0.007, 0.007, 0.007, 5, 3)
    return width


def limbs(i, side, suffix, width, skin, cloth, pants, trim, shoe):
    woman = i % 2 == 0
    p.sleeves("ped4" if i in (1, 3, 6, 7) else "ped3", width, skin, cloth, trim, woman, side, suffix)
    arm, fore = p.parts[-2:]
    if woman:
        # Sleeveless looks use a continuous deltoid rather than a sleeve cuff.
        for seq in (arm.points, arm.colors, arm.surfaces, arm.faces):
            seq.clear()
        shoulder, elbow = arm.pivot.x, fore.pivot.x
        arm.finish = 2
        arm.loft(
            skin,
            [
                (1.102, elbow, -0.022, 0.031, 0.035),
                (1.126, elbow, -0.026, 0.039, 0.042),
                (1.185, elbow, -0.025, 0.041, 0.046),
                (1.27, shoulder + 0.028 * side, -0.01, 0.044, 0.05),
                (1.337, shoulder + 0.014 * side, -0.002, 0.05, 0.055),
                (1.39, shoulder, 0, 0.052, 0.055),
                (1.424, shoulder - side * 0.028, 0.009, 0.045, 0.049),
                (1.437, shoulder - side * 0.045, 0.011, 0.025, 0.033),
            ],
            14,
        )
        if i == 4:
            start = len(arm.points)
            arm.finish = 0
            arm.loft(
                cloth,
                [
                    (1.298, shoulder + side * 0.024, -0.008, 0.068, 0.072),
                    (1.365, shoulder, 0, 0.065, 0.069),
                    (1.403, shoulder - side * 0.008, 0, 0.059, 0.061),
                    (1.429, shoulder - side * 0.021, 0.008, 0.048, 0.049),
                    (1.44, shoulder - side * 0.056, 0.01, 0.033, 0.035),
                ],
                18,
            )
            dyed(arm, start)
            arm.loft(
                trim,
                [
                    (1.295, shoulder + 0.024 * side, -0.008, 0.069, 0.073),
                    (1.306, shoulder + 0.024 * side, -0.008, 0.069, 0.073),
                ],
                18,
            )
        if i == 2 and side < 0:
            arm.loft(
                GOLD,
                [
                    (1.23, elbow - 0.005 * side, -0.017, 0.045, 0.051),
                    (1.258, elbow - 0.012 * side, -0.012, 0.047, 0.054),
                ],
                16,
            )
        for j in range(3 if side > 0 else 1):
            x, z = elbow - 0.011 * side, 0.894 + j * 0.014
            fore.loft(
                GOLD if j != 1 else trim, [(z, x, 0.025, 0.034, 0.042), (z + 0.009, x, 0.025, 0.034, 0.042)], 12
            )
    else:
        arm.fabric = {j for j, t in enumerate(arm.surfaces) if t == 0}
        x = fore.pivot.x
        arm.loft(trim, [(1.208, x, -0.027, 0.06, 0.068), (1.224, x, -0.027, 0.064, 0.071)], 14)
    if i not in (0, 4):
        p.legs("ped3" if i == 5 else "ped8" if i in (1, 3) else "ped6", side, suffix, skin, pants, shoe, woman)
        leg, shin = p.parts[-2:]
        for pt in leg.points:
            t = p.unit((pt.z - 0.813) / 0.11)
            # Widen the inside of the cut up to the fly.
            pt.x -= 0.019 * t * side
            pt.z += 0.018 * t
            pt.y += (pt.y + 0.011) * 0.085 * t
        if i == 2:
            dyed(leg)
            shin.fabric = {j for j, t in enumerate(shin.surfaces) if t == 1}
        if i in (2, 6, 7):
            # Two distinct cuts below the knee, with the same shin origin.
            for j, pt in enumerate(shin.points):
                if shin.surfaces[j] != 1:
                    continue
                flare = p.unit((0.425 - pt.z) / 0.31) ** 2 * {2: 0.38, 6: 0.15, 7: 0}[i]
                if shin.colors[j] == p.dye(pants, 1.31):
                    flare += 0.115
                    shin.colors[j] = p.dye(pants, 1.13)
                pt.x += (pt.x - side * 0.097) * flare
                pt.y += (pt.y + 0.016) * flare
        if i in (1, 3, 6, 7):
            leg.path(
                p.dye(pants, 0.76),
                [(0.158 * side, 0.047, 0.861), (0.142 * side, 0.054, 0.831), (0.113 * side, 0.082, 0.787)],
                0.0024,
                5,
                curve=2,
            )
        if i == 5:
            leg.loft(
                trim,
                [(0.642, side * 0.091, 0.007, 0.084, 0.098), (0.655, side * 0.091, 0.007, 0.084, 0.098)],
                16,
            )
            for j, pt in enumerate(shin.points):
                if shin.colors[j] == p.color(skin) and pt.z < 0.235:
                    pt.x += (side * 0.102 - pt.x) * 0.15
                    pt.y -= (pt.y + 0.019) * 0.15
        return
    x = side * 0.087
    k, f = x * 1.08, x * 1.12
    thigh = p.Part("leg" + suffix, (x, 0, 0.902))
    thigh.finish = 2
    thigh.loft(
        skin,
        [
            (0.459, k, 0.03, 0.039, 0.042),
            (0.483, k, 0.03, 0.052, 0.057),
            (0.516, k, 0.028, 0.056, 0.059),
            (0.605, x, 0.014, 0.06, 0.072),
            (0.699, x, 0.004, 0.07, 0.082),
            (0.777, x, 0, 0.072, 0.082),
        ],
        14,
    )
    shin = p.Part("shin" + suffix, (k, 0.031, 0.491))
    shin.finish = 2
    shin.loft(
        skin,
        [
            (0.077, f, -0.013, 0.034, 0.04),
            (0.134, f, -0.02, 0.035, 0.041),
            (0.177, f, -0.02, 0.032, 0.039),
            (0.243, f, -0.019, 0.038, 0.046),
            (0.303, k, -0.014, 0.046, 0.06),
            (0.375, k, -0.004, 0.054, 0.066),
            (0.43, k, 0.016, 0.048, 0.056),
            (0.479, k, 0.027, 0.051, 0.059),
            (0.512, k, 0.029, 0.044, 0.048),
        ],
        14,
    )
    shin.finish = 0
    shin.loft(shoe, [(0.003, f, -0.043, 0.029, 0.029), (0.065, f, -0.043, 0.031, 0.035)], 10, e=0.54)
    shin.loft(
        shoe,
        [
            (0.004, f, 0.101, 0.042, 0.069),
            (0.021, f, 0.092, 0.05, 0.084),
            (0.056, f, 0.051, 0.05, 0.118),
            (0.078, f, 0.031, 0.048, 0.111),
            (0.103, f, -0.014, 0.042, 0.054),
        ],
        14,
        e=0.79,
    )
    shin.loft(shoe, [(0.126, f, -0.019, 0.039, 0.045), (0.143, f, -0.019, 0.039, 0.045)], 14)
    shin.oval(GOLD, (f + side * 0.039, -0.016, 0.134), 0.003, 0.011, 0.011, 7, 4)


def build(i, face, skin, hair, cloth, pants, trim, shoe):
    woman = i % 2 == 0
    b = p.Part()
    width = top(b, i, skin, cloth, pants, trim)
    p.portrait(b, face, skin, hair, woman)
    for s in p.SIDES:
        lens = i == 7
        w, h = (0.032, 0.021) if lens else (0.017, 0.006)
        distant(
            b,
            [
                (s * (0.032 + w * u), 0.145 - 0.011 * u, 1.637 + h * v)
                for u, v in [(-1, 0), (-0.58, 1), (0.82, 1), (1, 0), (0.55, -1), (-0.65, -0.84)]
            ][::s],
            INK,
        )
        if not lens:
            distant(
                b,
                [
                    (s * x, y, z)
                    for x, y, z in [
                        (0.014, 0.147, 1.649),
                        (0.038, 0.142, 1.663),
                        (0.055, 0.122, 1.65),
                        (0.037, 0.142, 1.656),
                    ]
                ][::s],
                p.dye(hair, 0.71),
            )
    distant(
        b,
        [(-0.024, 0.139, 1.568), (0, 0.145, 1.573), (0.024, 0.139, 1.568), (0, 0.145, 1.56)],
        p.mix(skin, "95162e", 0.65 if woman else 0.44),
    )
    if i == 7:
        p.sunglasses(b, False)
        b.loft(
            hair,
            [
                (1.511, 0, 0.102, 0.014, 0.019),
                (1.524, 0, 0.098, 0.037, 0.043),
                (1.54, 0, 0.081, 0.055, 0.061),
                (1.556, 0, 0.077, 0.053, 0.052),
            ],
            16,
        )
    if i == 5:
        # Shallow woven pork pie with a two-color grosgrain band.
        b.finish = 0
        b.loft(
            "dba760",
            [
                (1.683, 0, 0.016, 0.164, 0.189),
                (1.693, 0, 0.016, 0.165, 0.19),
                (1.703, 0, 0.019, 0.114, 0.143),
                (1.801, 0, 0.016, 0.107, 0.133),
                (1.817, 0, 0.016, 0.094, 0.124),
                (1.818, 0, 0.016, 0.078, 0.107),
                (1.804, 0, 0.016, 0.067, 0.09),
            ],
            28,
            warp=lambda pt, z, a, k: pt + V((0, 0, 0.013 * sin(2 * a))) if k < 2 else pt,
        )
        b.loft(INK, [(1.704, 0, 0.019, 0.12, 0.149), (1.735, 0, 0.018, 0.118, 0.148)], 26)
        b.loft(trim, [(1.715, 0, 0.019, 0.122, 0.15), (1.72, 0, 0.019, 0.122, 0.15)], 26)
    if i == 2:
        for t in p.arc(18):
            x, y = 0.091 * sin(t), 0.117 * cos(t) + 0.021
            b.path(
                p.dye(hair, 1.5),
                [
                    (x, y, 1.659 + 0.041 * cos(t)),
                    (x * 0.98, y * 0.96, 1.715),
                    (x * 0.73, y * 0.71, 1.76),
                    (x * 0.35, -0.055, 1.755),
                    (x * 0.23, -0.103, 1.716),
                ],
                [0.0014, 0.0035, 0.004, 0.004, 0.002],
                5,
                curve=2,
            )
        b.path(GOLD, [(0, -0.103, 1.713), (0, -0.123, 1.706)], 0.038, 16)
    if i == 6:
        b.oval(hair, (0, -0.065, 1.754), 0.066, 0.073, 0.075, 14, 8)
        b.path(
            p.dye(hair, 1.19),
            [
                (0.012, 0.105, 1.72),
                (-0.031, 0.119, 1.708),
                (-0.069, 0.092, 1.661),
                (-0.085, 0.081, 1.598),
                (-0.078, 0.097, 1.56),
            ],
            [0.012, 0.015, 0.012, 0.006, 0.001],
            8,
            curve=2,
        )
        for t in p.arc(12):
            b.path(
                p.dye(hair, 1.35),
                [
                    (0.052 * sin(t), -0.062 + 0.062 * cos(t), 1.733),
                    (0.066 * sin(t), -0.068 + 0.072 * cos(t), 1.77),
                    (0.045 * sin(t), -0.065 + 0.051 * cos(t), 1.806),
                    (0, -0.066, 1.829),
                ],
                0.004,
                5,
                curve=2,
            )
    for s, suffix in [(-1, "L"), (1, "R")]:
        if woman:
            b.path(
                GOLD,
                [
                    (s * (0.093 + 0.016 * cos(t)), 0.043 + 0.012 * cos(t), 1.571 + 0.024 * sin(t))
                    for t in p.arc(14) + [0]
                ],
                0.0027,
                5,
            )
        limbs(i, s, suffix, width, skin, cloth, pants, trim, shoe)


def bake(parts, look, material):
    points, faces = [], []
    for part in parts:
        offset = len(points)
        points.extend(part.points)
        faces.extend(tuple(offset + j for j in face) for face in part.faces)
    bvh = BVHTree.FromPolygons(points, faces)
    rays = [
        V((cos(t * 2.4) * sqrt(1 - (t / 8) ** 2), sin(t * 2.4) * sqrt(1 - (t / 8) ** 2), t / 8))
        for t in range(8)
    ]
    for part in parts:
        name = f"look{look}_{part.name}"
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([pt - part.pivot for pt in part.points], [], part.faces, shade_flat=False)
        mesh.update()
        assert not mesh.validate(), name
        col = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
        for vertex, entry, pt, c in zip(mesh.vertices, col.data, part.points, part.colors):
            n = vertex.normal
            sample = pt + n * 0.0028
            ao = 0
            for r in rays:
                ray = (n + r if r.dot(n) > 0 else n - r).normalized()
                dist = bvh.ray_cast(sample, ray, 0.105)[3]
                if dist is not None:
                    ao += 1 - dist / 0.105
            entry.color_srgb = (*p.dye(c, (1 - 0.44 * ao / len(rays)) * (0.96 + 0.04 * n.z)), 1)
        mesh.color_attributes.active_color_index = 0
        mask = getattr(part, "fabric", set())
        mesh.attributes.new(name="_DYE", type="FLOAT", domain="POINT")
        mesh.attributes["_DYE"].data.foreach_set("value", [float(j in mask) for j in range(len(part.points))])
        p.unwrap(mesh, part)
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = part.pivot


def simplify(obj, details):
    part = obj.name.split("_")[1].rstrip("LR")
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    # Keep large cloth and limb sections. Drop fine piping, jewelry, etc.
    visited, remove = set(), []
    for v in bm.verts:
        if v in visited:
            continue
        island = [v]
        visited.add(v)
        for vert in island:
            for edge in vert.link_edges:
                other = edge.other_vert(vert)
                if other not in visited:
                    visited.add(other)
                    island.append(other)
        area = sum(f.calc_area() for f in {f for u in island for f in u.link_faces})
        if part == "forearm" and max(u.co.z for u in island) < -0.31:
            # Individual fingers collapse at different rates. Extend the palm
            # in their place so a distant gesture keeps a full hand silhouette.
            remove.extend(island)
        elif part == "forearm" and min(u.co.z for u in island) < -0.34:
            for vert in island:
                vert.co.z -= 0.051 * p.unit((-0.303 - vert.co.z) / 0.041)
        elif area < (0.026 if part == "body" else 0.005) or (len(island) > 220 and area < 0.03):
            remove.extend(island)
        elif part == "body" and min(u.co.z for u in island) > 1.02 and max(u.co.z for u in island) < 1.08:
            # Keep the belt outside the blouse when collapsing the waist.
            for vert in island:
                vert.co.x *= 1.044
                vert.co.y *= 1.069
    bmesh.ops.delete(bm, geom=remove, context="VERTS")
    bm.to_mesh(mesh)
    bm.free()
    mesh.uv_layers.remove(mesh.uv_layers[0])
    budget = {"body": 575, "arm": 80, "forearm": 98, "leg": 99, "shin": 134}[part]
    mod = obj.modifiers.new("Distance", "DECIMATE")
    mod.ratio = min(1, budget / sum(len(f.vertices) - 2 for f in mesh.polygons))
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.validate()
    if part == "body":
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        hull = BVHTree.FromBMesh(bm)
        color = bm.verts.layers.color["Color"]
        for patch, c in details:
            verts = []
            for pt in patch:
                # Fit the printed face to the simplified cheekbones and brow.
                if pt[2] > 1.5:
                    hit = hull.ray_cast((pt[0], 0.2, pt[2]), (0, -1, 0), 0.2)[0]
                    if hit:
                        pt = hit + p.Y * 0.0045
                v = bm.verts.new(pt)
                v[color] = (*c, 1)
                verts.append(v)
            bm.faces.new(verts).smooth = True
        bm.normal_update()
        bm.to_mesh(obj.data)
        bm.free()
        assert not obj.data.validate(), obj.name
    uv = obj.data.uv_layers.new(name="Tailoring")
    for entry in uv.data:
        entry.uv = (0.23, 0.16)


def export(name):
    for i in range(len(CAST)):
        pieces = [o for o in bpy.context.scene.objects if o.name.startswith(f"look{i}_")]
        triangles = sum(len(f.vertices) - 2 for o in pieces for f in o.data.polygons)
        assert len(pieces) == 9, (i, len(pieces))
        if name.endswith("-low"):
            assert 700 <= triangles <= 1500, (i, triangles)
        print(name, i, triangles, "triangles")
    bpy.ops.export_scene.gltf(
        filepath=str(p.OUT / (name + ".glb")),
        export_format="GLB",
        export_texcoords=True,
        export_attributes=True,
        export_vertex_color="ACTIVE",
        export_animations=False,
        export_yup=True,
    )


def main():
    p.start("nightwear")
    mat = bpy.data.materials.new("Evening")
    mat.use_backface_culling = True
    tree = mat.node_tree
    shader = tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 0.61
    attr = tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Color"
    tree.links.new(attr.outputs["Color"], shader.inputs["Base Color"])
    details = {}
    for i, look in enumerate(CAST):
        p.parts.clear()
        build(i, *look)
        details[f"look{i}_body"] = p.parts[0].details
        bake(p.parts, i, mat)
    export("nightwear")
    for obj in list(bpy.context.scene.objects):
        simplify(obj, details.get(obj.name))
    export("nightwear-low")


if __name__ == "__main__":
    main()
