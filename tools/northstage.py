"""Equipment for the small outdoor sets. Run blender -b -P tools/northstage.py.

Local axes are X across the stage, -Y towards the audience, Z up.
Each instrument has its own playing pivot, separate from the riser.
"""

from math import cos, sin, pi, tau
from pathlib import Path
import sys

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from northmesh import begin, detail, box, face, panel, lathe, rod, disc, trim, save

begin(["Riser", "Deco", "Starlight", "Loggia", "Live", "Amp", "Keys", "Horn", "Bass", "Mic"], "Bandstand")

ink = "11111c"
iron = "252430"
wood = "823e21"
ivory = "fff5da"
silver = ("cae1e3", 1)
gold = ("f6b646", 1)
bronze = ("af6327", 1)
bulb = ("ffbc66", 2)
side_l = ("ffffff", 3)
side_r = ("ffffff", 4)
velvet = ("651b36", 5)


def tube(path, radius, tone, n=6, cap=True):
    """Sweep circular tubing with a continuous local frame along a bend."""
    pts = [Vector(p) for p in path]
    u = Vector((1, 0, 0))
    prev = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if abs(t.dot(u)) > 0.99:
            u = Vector((0, 1, 0))
        v = t.cross(u).normalized()
        u = v.cross(t)
        r = radius[i] if type(radius) == list else radius
        ring = [p + r * (u * cos(tau * j / n) + v * sin(tau * j / n)) for j in range(n)]
        if prev:
            for j in range(n):
                face([prev[j - 1], prev[j], ring[j], ring[j - 1]], tone)
        elif cap:
            face(ring[::-1], tone)
        prev = ring
    if cap:
        face(prev, tone)


with detail("Riser"):
    # 4.20 x 1.26 m in its unscaled form. A wool runner, pleated cyclorama,
    # brass footlights, and a fan motif on the back curtain.
    box(0, 0, 4.19, 1.25, -0.62, -0.015, "271826")
    box(0, 0, 4.2, 1.26, -0.062, -0.003, "663431")
    box(0, 0, 4.03, 1.196, -0.004, 0, ("542235", 6))
    panel(0, -0.627, 4.16, -0.142, -0.129, bronze)
    for s in (-1, 1):
        tube(
            [
                (s * 1.85, -0.171, 0.008),
                (s * 1.69, 0.073, 0.009),
                (s * 1.68, 0.294, 0.009),
                (s * 1.51, 0.352, 0.009),
                (s * 0.815, 0.344, 0.009),
                (s * 0.69, 0.281, 0.009),
                (s * 0.58, 0.087, 0.009),
                (s * 0.094, 0.114, 0.009),
            ],
            0.006,
            ink,
            5,
        )
    for i in range(-12, 13):
        disc(0.165 * i, -0.632, -0.093, 0.018, bulb, 7)
    for s in [-1, 1]:
        box(0, 0.545 * s, 3.94, 0.012, 0, 0.002, gold)
        box(1.97 * s, 0, 0.012, 1.10, 0, 0.002, gold)
        rod(2.037 * s, 0.503, 0, 2.02, 0.042, iron)
        for h in (0.085, 1.955):
            rod(2.037 * s, 0.503, h, h + 0.023, 0.051, gold)
        for i in range(11):
            disc(2.04 * s, 0.443, 0.24 + 0.159 * i, 0.024, bulb, 8)
        box(s * 1.981, 0.442, 0.019, 0.032, 0, 1.99, side_l if s < 0 else side_r)
    for i in range(97):
        a = i * tau / 6
        x = (i / 96 - 0.5) * 4.03
        y = 0.554 + 0.043 * cos(a)
        if i:
            face([(u, v, 0), (x, y, 0), (x, y, 2), (u, v, 2)], velvet)
        u, v = x, y
    # Vertical strip behind the players, and cans aimed diagonally across them.
    box(0, 0.38, 4.18, 0.406, 1.978, 2.055, iron)
    panel(0, 0.166, 4.167, 1.997, 2.015, gold)
    for i in [-3, -2, -1, 1, 2, 3]:
        tint = (side_l if i < 0 else side_r) if abs(i) != 2 else bulb
        x = 0.57 * i
        p = Vector((x, 0.307, 1.993))
        aim = Vector((-0.03 * i, -0.118, -0.144))
        tube([p, p + aim], [0.104, 0.079], ink, 10)
        tube([p + aim * 0.84, p + aim], 0.089, bronze, 10)
        tube([p + aim, p + aim * 1.04], 0.072, tint, 12)
        tube([p + aim * 1.04, p + aim * 1.06], 0.046, bulb, 10)


with detail("Deco"):
    for s in [-1, 1]:
        for i in range(7):
            x = s * (1.28 + i * 0.092)
            tube([(s * 0.17, 0.478, 0.38), (x, 0.478, 1.87 - i * 0.105)], 0.006, bronze, 4)
    for r in [0.634, 0.662]:
        trim(0, 0.47, 1.264, r, r + 0.011, gold, 32, tau)
    for s in [-1, 1]:
        for x, h in [(0.729, 1.71), (0.87, 1.794), (0.807, 1.52)]:
            for k in range(8):

                def ray(j):
                    a, r = j * tau / 8, 0.013 if j % 2 else 0.052
                    return (s * x + cos(a) * r, 0.476, h + sin(a) * r)

                face([(s * x, 0.476, h), ray(k), ray(k + 1)], bulb)


with detail("Starlight"):
    # Alternating sweeps of brushed aluminium and blue tubes. Two offset
    # discs form a crescent against the pleats of the curtain.
    for s, tone in [(-1, side_l), (1, side_r)]:
        for j in range(3):
            x = s * (1.847 - j * 0.084)
            tube(
                [(x, 0.45, 0.178), (x, 0.45, 1.272), (s * (1.242 - j * 0.081), 0.45, 1.892)],
                0.009,
                tone if j == 1 else silver,
                5,
            )
        for i in range(7):
            disc(s * (0.45 + 0.426 * cos(i * 2.51)), 0.451, 1.498 + 0.302 * sin(i * 2.06), 0.013, bulb, 6)
    for i in range(28):

        def moon(k, r):
            angle = pi * (0.09 + 1.46 * k / 28)
            return (0.61 + r * cos(angle), 0.434, 1.594 + r * sin(angle))

        face(
            [
                moon(i, 0.269),
                moon(i + 1, 0.269),
                moon(i + 1, 0.269 - 0.098 * sin(pi * (i + 1) / 28) - 0.002),
                moon(i, 0.269 - 0.098 * sin(pi * i / 28) - 0.002),
            ],
            bulb,
        )


with detail("Loggia"):
    for x in [-1.28, 0, 1.28]:
        for r in [0.606, 0.633]:
            trim(x, 0.462, 1.296, r, r + 0.01, gold, 22, pi)
        for i in range(1, 15):
            a = pi * i / 15
            disc(x + 0.574 * cos(a), 0.443, 1.297 + 0.574 * sin(a), 0.012, bulb, 6)
    for x in [-1.92, -0.64, 0.64, 1.92]:
        box(x, 0.47, 0.051, 0.047, 0, 1.307, bronze)
        panel(x, 0.441, 0.022, 0.047, 1.285, gold)
        box(x, 0.47, 0.124, 0.078, 1.249, 1.301, gold)
        box(x, 0.47, 0.122, 0.078, 0, 0.089, bronze)


with detail("Live"):
    # Enamel blade on top of one speaker case, facing the oncoming traffic.
    rod(0, 0, 0, 0.163, 0.017, bronze)
    box(0, 0, 0.244, 0.063, 0.108, 1.103, bronze)
    box(0, -0.016, 0.226, 0.046, 0.121, 1.091, "1f1024")
    for h in [0.092, 1.103]:
        box(0, 0, 0.259, 0.074, h, h + 0.019, gold)
    for s in [-1, 1]:
        panel(s * 0.106, -0.042, 0.006, 0.134, 1.074, gold)
    for h in [0.181, 1.034]:
        for x in [-0.045, 0, 0.045]:
            disc(x, -0.045, h, 0.009, bulb, 7)

    def letter(h, *lines):
        for path in lines:
            tube([(x * 0.0085, -0.055, h + z * 0.0085) for x, z in path], 0.011, ("ff2044", 2), 7)

    letter(0.888, [(-6, 8), (-6, -8), (6, -8)])
    letter(0.697, [(0, 8), (0, -8)], [(-5, 8), (5, 8)], [(-5, -8), (5, -8)])
    letter(0.506, [(-7, 8), (0, -8), (7, 8)])
    letter(0.315, [(6, 8), (-6, 8), (-6, -8), (6, -8)], [(-6, 0), (4, 0)])


with detail("Amp"):
    box(0, 0, 0.363, 0.278, 0.029, 0.641, ink)
    box(0, -0.136, 0.331, 0.021, 0.045, 0.599, "403a42")
    for j in [-1, 1]:
        box(j * 0.168, 0, 0.042, 0.129, 0.343, 0.428, "070815")
        box(j * 0.172, 0, 0.046, 0.094, 0.373, 0.398, iron)
    for s in [-1, 1]:
        box(0.13 * s, 0, 0.032, 0.227, 0, 0.03, iron)
        box(0.171 * s, -0.132, 0.009, 0.034, 0.038, 0.611, bronze)
        for h in [0.031, 0.581]:
            box(0.168 * s, -0.135, 0.041, 0.036, h, h + 0.051, silver)
    for h, r in [(0.234, 0.146), (0.477, 0.084)]:
        disc(0, -0.153, h, r, ink, 20)
        trim(0, -0.157, h, r * 0.89, r * 0.945, "69606b", 20, tau)
        trim(0, -0.161, h, r * 0.19, r * 0.82, "242131", 20, tau, dy=0.008)
        disc(0, -0.162, h, r * 0.29, iron, 12)
    for j in range(-3, 4):
        disc(0.032 * j, -0.161, 0.607, 0.007, side_l if j == 3 else silver, 7)
    tube([(-0.066, 0, 0.638), (-0.06, 0, 0.671), (0.06, 0, 0.671), (0.066, 0, 0.638)], 0.012, iron)


with detail("Keys"):
    # X stand, sustain switch and a red stage piano. The key bed faces +Y,
    # with the player .40 m behind the origin and the high notes on their right.
    for s in [-1, 1]:
        tube([(-s * 0.358, -0.021 * s, 0.022), (s * 0.347, -0.021 * s, 0.81)], 0.022, ink)
        for h in [0.023, 0.816]:
            tube([(s * 0.354, -0.17, h), (s * 0.354, 0.17, h)], 0.024, iron)
        box(s * 0.517, 0, 0.038, 0.336, 0.839, 0.939, "69241d")
        box(s * 0.517, 0, 0.041, 0.337, 0.932, 0.946, bronze)
    disc(0, -0.049, 0.426, 0.044, silver)
    disc(0, -0.051, 0.426, 0.027, ink)
    box(0, 0, 1.02, 0.323, 0.832, 0.899, "951526")
    box(0, -0.085, 1, 0.158, 0.892, 0.951, "ce2231")
    box(0, -0.075, 0.89, 0.103, 0.947, 0.953, iron)
    for i in range(36):
        x = (i - 17.5) * 0.026
        box(x, 0.078, 0.0247, 0.155, 0.89, 0.926, ivory)
        if i % 7 in (0, 1, 3, 4, 5) and i < 35:
            box(x + 0.013, 0.04, 0.014, 0.088, 0.925, 0.95, ink)
    for i in range(-9, 10):
        if abs(i) < 2:
            continue
        rod(0.044 * i, -0.061, 0.947, 0.967, 0.009, silver if i % 3 else iron)
        box(0.044 * i, -0.092, 0.012, 0.008, 0.952, 0.954, side_r if i % 2 else bulb)
    box(0, -0.071, 0.102, 0.043, 0.952, 0.955, side_l)
    for i in range(-3, 4):
        x = 0.013 * i
        h = 0.016 - 0.003 * abs(i)
        panel(x, -0.168, 0.009, 0.892 - h, 0.892 + h, ivory)
    box(0, 0.22, 0.064, 0.132, 0, 0.027, ink)
    box(0, 0.24, 0.048, 0.11, 0.026, 0.038, silver)
    tube(
        [
            (0.44, 0, 0.866),
            (0.44, 0.14, 0.744),
            (0.34, 0.12, 0.186),
            (0.352, 0.13, 0.009),
            (0.137, 0.207, 0.006),
            (0, 0.225, 0.011),
        ],
        0.006,
        ink,
        5,
    )


with detail("Horn"):
    # Alto saxophone. The mouthpiece at the origin keeps contact as the
    # player's upper body moves. The bow returns to an open flared bell.
    tube([(0, 0, 0), (0, -0.049, -0.022), (0, -0.083, -0.022)], [0.01, 0.014, 0.012], ink, 10)
    arc = [
        (0.016 * (1 - sin(a)), -0.298 + 0.078 * sin(a), -0.508 + 0.079 * cos(a))
        for a in [pi * 0.5 + i * pi / 12 for i in range(13)]
    ]
    # Join the crook to the near side of the bow.
    path = [
        (0, -0.075, -0.022),
        (0, -0.104, -0.023),
        (0, -0.129, -0.038),
        (0, -0.142, -0.07),
        (0, -0.171, -0.241),
        (0, -0.209, -0.42),
    ]
    tube(
        path + arc,
        [0.012, 0.012, 0.013, 0.014, 0.019, 0.026] + [0.031 + 0.001 * i for i in range(13)],
        gold,
        12,
    )
    tube([arc[-1], (0.038, -0.378, -0.467), (0.045, -0.393, -0.429)], [0.043, 0.044, 0.047], gold, 12)
    # The bell faces forward and slightly up.
    p = Vector((0.045, -0.393, -0.429))
    aim = Vector((0.069, -0.113, 0.097))
    tube([p, p + aim * 0.5, p + aim * 0.88, p + aim], [0.047, 0.052, 0.072, 0.091], gold, 18, False)
    tube([p + aim * 0.52, p + aim * 0.86, p + aim], [0.048, 0.065, 0.087], ("914424", 1), 18, False)
    tube([p + aim * 0.51, p + aim * 0.63], 0.049, "301920", 18)
    tube([p + aim * 0.96, p + aim, p + aim * 1.01], [0.094, 0.094, 0.087], gold, 18, False)
    tube([(0, -0.208, -0.459), (0.026, -0.342, -0.473)], 0.008, bronze)
    for z in [-0.468, -0.529]:
        tube([(0.034, -0.382, z), (0.075, -0.382, z)], 0.017, bronze, 8)
    for s in [-1, 1]:
        tube([(s * 0.027, -0.153, -0.119), (s * 0.036, -0.216, -0.476)], 0.004, silver)
    for i in range(11):
        h = -0.123 - 0.031 * i
        y = -0.133 + 0.178 * h
        s = 1 if i < 5 else -1
        tube([(0, y, h), (s * 0.036, y - 0.004, h), (s * 0.04, y - 0.029, h)], 0.004, gold)
        disc(s * 0.04, y - 0.032, h, 0.01, ivory, 8)
        disc(0, y - 0.032, h, 0.013 + i * 0.00052, gold, 10)
        disc(0, y - 0.034, h, 0.008, bronze, 8)


with detail("Bass"):
    # Carved maple body built around nested contours. The translation of
    # the bridge and the neck keep the four strings above the soundboard.
    rod(0, 0, 0.012, 0.32, 0.01, silver)
    rod(0, 0, 0, 0.024, 0.023, ink)
    side = [
        (0, 0.177),
        (0.115, 0.193),
        (0.209, 0.241),
        (0.268, 0.329),
        (0.279, 0.412),
        (0.266, 0.493),
        (0.227, 0.561),
        (0.19, 0.588),
        (0.179, 0.626),
        (0.158, 0.66),
        (0.154, 0.708),
        (0.171, 0.768),
        (0.209, 0.791),
        (0.19, 0.841),
        (0.192, 0.924),
        (0.166, 0.989),
        (0.12, 1.046),
        (0.049, 1.092),
        (0, 1.095),
    ]
    outline = side + [(-x, h) for x, h in side[-2:0:-1]]
    rings = [
        (1, 0.09, wood),
        (1, -0.09, "61230e"),
        (1.018, -0.096, gold),
        (1.018, -0.101, "b55715"),
        (0.95, -0.107, bronze),
        (0.928, -0.111, "532117"),
        (0.81, -0.127, "863414"),
        (0.72, -0.131, "b34f1b"),
        (0.35, -0.143, "c9611b"),
    ]
    for j, (r, y, tone) in enumerate(rings):
        edge = [(x * r, y, 0.645 + (h - 0.645) * r) for x, h in outline]
        if j:
            for i in range(len(edge)):
                face([prev[i - 1], prev[i], edge[i], edge[i - 1]], tone)
        else:
            face(edge[::-1], wood)
        prev = edge
    face(edge, "ce7329")
    tube([(0, 0, 1.02), (0, -0.01, 1.598), (0, 0, 1.785)], [0.058, 0.033, 0.041], wood, 10)
    disc(0, -0.045, 1.783, 0.053, wood)
    disc(0, -0.046, 1.783, 0.033, bronze)
    disc(0, -0.048, 1.783, 0.019, wood)
    for s in [-1, 1]:
        for i in range(2):
            h = 1.611 + 0.077 * i + 0.023 * s
            tube([(0, 0, h), (s * 0.065, 0, h + 0.022)], 0.008, silver)
            disc(s * 0.065, -0.008, h + 0.022, 0.02, gold, 8)
        x = 0.093 * s
        tube(
            [
                (x - 0.016 * s, -0.145, 0.52),
                (x, -0.145, 0.508),
                (x + 0.022 * s, -0.145, 0.511),
                (x, -0.145, 0.63),
                (x - 0.016 * s, -0.145, 0.703),
                (x + 0.012 * s, -0.145, 0.703),
            ],
            0.007,
            ink,
            5,
        )
        disc(x - 0.016 * s, -0.148, 0.52, 0.012, ink, 9)
        disc(x + 0.012 * s, -0.148, 0.703, 0.012, ink, 9)
        box(s * 0.039, -0.161, 0.022, 0.044, 0.528, 0.579, "ffbd6d")
    box(0, -0.184, 0.123, 0.046, 0.569, 0.601, "ffca8e")
    for s in [-1, 1]:
        tube([(s * 0.055, -0.155, 0.858), (s * 0.031, -0.068, 1.59)], 0.004, bronze, 5)
    # Slightly relieved fingerboard. Even the lowest string clears the wood.
    tube([(0, -0.137, 0.858), (0, -0.045, 1.592)], [0.058, 0.029], ink, 10)
    tube([(0, -0.091, 0.164), (0, -0.152, 0.38)], [0.012, 0.043], ink)
    for k in [-1.5, -0.5, 0.5, 1.5]:
        tube(
            [(k * 0.017, -0.20, 0.362), (k * 0.021, -0.238, 0.59), (k * 0.011, -0.083, 1.587)],
            0.0021,
            silver,
            4,
        )


with detail("Mic"):
    lathe(0, 0, [(0, 0.137, None), (0.018, 0.136, ink), (0.042, 0.033, iron), (0.05, 0.003, ink)], 12)
    rod(0, 0, 0.026, 0.937, 0.013, silver)
    rod(0, 0, 0.901, 0.965, 0.022, ink)
    tube([(0, 0, 0.941), (-0.188, 0.154, 1.191)], 0.011, silver)
    tube([(0.039, -0.044, 0.877), (-0.013, 0.016, 0.971)], 0.019, ink)
    tube([(-0.146, 0.124, 1.13), (-0.215, 0.173, 1.222)], [0.015, 0.026], ink, 8)
    tube(
        [(-0.215, 0.173, 1.222), (-0.238, 0.192, 1.251), (-0.247, 0.2, 1.262)],
        [0.027, 0.031, 0.019],
        silver,
        10,
    )
    tube(
        [
            (-0.155, 0.125, 1.14),
            (-0.108, 0.123, 0.996),
            (-0.02, 0.023, 0.873),
            (0.022, 0.014, 0.33),
            (0.141, 0.152, 0.008),
            (0.311, 0.133, 0.008),
            (0.388, 0.182, 0.008),
            (0.374, 0.271, 0.008),
            (0.301, 0.337, 0.008),
            (-0.231, 0.516, 0.008),
        ],
        0.005,
        ink,
        5,
    )

save(Path(__file__).resolve().parents[1] / "public/models/northstage.glb")
