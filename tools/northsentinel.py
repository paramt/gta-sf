"""Sentinel Building (Columbus Tower), survey 46496 at Kearny and Columbus.
Blender -b -P tools/northsentinel.py. The origin is the centre of the rotunda.
Elevations and rooftop plan interpreted from sheets A-6 through A-8 of
https://sfplanning.s3.amazonaws.com/commissions/cpcpackets/2019-019722CUA.pdf
Photo references (geometry and palette only)
https://commons.wikimedia.org/wiki/File:Columbus_Tower,_916_Kearny_St,_San_Francisco.jpg
https://commons.wikimedia.org/wiki/File:Columbus_Tower_San_Francisco.jpg
https://commons.wikimedia.org/wiki/File:Cafe_Zoetrope_Wide.jpg
"""

import sys
from pathlib import Path
from math import sin, cos, tau, pi, hypot, atan2
from random import Random

sys.path.insert(0, str(Path(__file__).resolve().parent))
from northmesh import begin, save, detail, placement, face, box, panel, lathe, rod, trim, arch

begin(["ColumbusTower", "Sashes", "Cafe"], "Copper")
out = Path(__file__).resolve().parents[1] / "public/models/northsentinel.glb"
rng = Random(46496)
tile = "ede2cd", 1
aqua = "559780", 2
edge = "8ab698", 2
deep = "2f6759", 2
black = "203134", 2
bronze = "b78a50"
gold = "ecc15e", 3
iron = "302c2b"
red = "9d1328", 4
pitch = 3.54
front = pi + 0.516
# XY tangent intersections around the cylindrical corner bay. Walk the outside
# counter-clockwise, with the public sidewalk on each wall's negative local Y.
a = (-1.925, 0.08)
b = (0.48, -14.055)
c = (15.94, -11.05)
d = (0.956, 1.742)
outline = [a, b, c, d]


def shell(shape, z, Z, col, top):
    for i, (u, v) in enumerate(shape):
        x, y = shape[i - 1]
        face([(x, y, z), (u, v, z), (u, v, Z), (x, y, Z)], col)
    face([(x, y, Z) for x, y in shape], top)


def rib(x, y, z, w, col):
    box(x, y, w, 0.067, z, z + 0.069, col)


def window(x, y, w, z, h, lit=None):
    # Two relief planes for each sash and a separately seeded window behind.
    panel(x, y, w, z, z + h, black)
    panel(x, y - 0.023, w - 0.087, z + 0.047, z + h - 0.045, bronze)
    seed = rng.random() if lit is None else lit
    pane = ("324149", 20 + seed)
    panel(x, y - 0.034, w - 0.184, z + 0.102, z + h - 0.102, pane)
    panel(x, y - 0.044, w - 0.07, z + h * 0.628, z + h * 0.663, bronze)
    with detail("Sashes"):
        for side in [-1, 1]:
            box(x + side * w * 0.471, y - 0.049, 0.099, 0.13, z - 0.061, z + h + 0.042, deep)
        rib(x, y - 0.107, z - 0.039, w + 0.083, edge)
        rib(x, y - 0.112, z + h, w + 0.083, aqua)


def tracery(x, y, z, w):
    # The copper spandrel has repeated pressed lancets on either side of a rib.
    r = w * 0.473
    face(
        [(x - r, y, z), (x + r, y, z), (x + r, y, z + 0.294), (x, y, z + 0.566), (x - r, y, z + 0.294)], deep
    )
    for dx in [-1, 1]:
        face(
            [
                (x, y - 0.016, z + 0.568),
                (x + dx * r, y - 0.016, z + 0.288),
                (x + dx * r, y - 0.082, z + 0.371),
                (x, y - 0.082, z + 0.65),
            ],
            edge,
        )
        panel(x + dx * r, y - 0.061, 0.035, z, z + 0.358, aqua)
    panel(x, y - 0.025, 0.049, z + 0.037, z + 0.425, aqua)


def straight_bay(x, w, floor, curved=False, escape=False):
    z = 4.44 + floor * pitch
    upper = floor == 5
    depth = 0.106 if upper or escape else 0.847
    if upper:
        if curved:
            arch(x, -0.083, w - 0.21, z + 0.86, z + 1.92, deep, 17)
            trim(x, -0.138, z + 1.91, w * 0.46, w * 0.5, edge, 16, dy=0.05)
            arch(x, -0.127, w - 0.43, z + 0.83, z + 1.93, ("445968", 20 + rng.random()), 15)
            for s in [-1, 1]:
                panel(x + s * 0.52, -0.177, 0.09, z + 0.85, z + 3.28, bronze)
            panel(x, -0.199, w - 0.27, z + 1.904, z + 1.985, bronze)
        else:
            for i in (-1, 1):
                window(x + i * w * 0.192, -0.139, w * 0.383, z + 0.79, 2.067)
        return
    if curved:
        # The central oriel on each frontage is rounded. Project the glass
        # onto three chords and the copper cornices onto finer curved facets.
        mid = 1.356
        r = 2.268
        angle = 0.817
        for j in range(12):
            a = angle * (j / 6 - 1)
            b = a + angle / 6
            for d0, d1, h0, h1, col in [
                (0, 0, 0.071, 3.52, aqua),
                (0.11, 0.11, 0.184, 0.275, deep),
                (0.156, 0.156, 0.306, 0.364, edge),
                (0.093, 0.093, 1.123, 1.205, deep),
                (0.14, 0.14, 1.201, 1.267, edge),
            ]:
                face(
                    [
                        (x + sin(t) * (r + q), mid - cos(t) * (r + q), z + h)
                        for t, q, h in [(a, d0, h0), (b, d0, h0), (b, d1, h1), (a, d1, h1)]
                    ],
                    col,
                )
        for j in [-1, 0, 1]:
            a = j * angle * 0.667
            u = x + r * sin(a)
            v = mid - r * cos(a)
            # Each tangent plane uses real offsets to meet its neighbours.
            for dx, h0, h1, col in [
                (1.218, 1.27, 3.41, deep),
                (1.052, 1.31, 3.37, bronze),
                (0.927, 1.38, 3.30, ("2c434c", 20 + rng.random())),
                (1, 2.56, 2.625, bronze),
            ]:
                shift = 0.011 + 0.037 * (1.25 - dx) + (0.05 if h0 > 2 else 0)
                face(
                    [
                        (u + t * cos(a) + shift * sin(a), v + t * sin(a) - shift * cos(a), z + k)
                        for t, k in [(-dx / 2, h0), (dx / 2, h0), (dx / 2, h1), (-dx / 2, h1)]
                    ],
                    col,
                )
            with detail("Sashes"):
                for t in [-0.615, 0.615]:
                    rod(u + t * cos(a), v + t * sin(a), z + 0.29, z + 3.52, 0.067, edge, 5)
        return
    box(x, -depth / 2, w, depth, z + 0.01, z + 3.55, aqua if not escape else tile)
    for h, dy, col in [
        (0.10, 0.143, deep),
        (0.274, 0.172, edge),
        (1.115, 0.129, deep),
        (1.21, 0.165, edge),
        (3.414, 0.109, black),
    ]:
        box(x, -depth, w + 0.122, dy * 2, z + h, z + h + 0.083, col)
    for dx in (-1, 1):
        window(x + dx * w * 0.206, -depth - 0.023, w * 0.39, z + 1.31, 2.018)
        if not escape:
            # Narrow return lights look sideways down Columbus.
            xx = x + dx * (w * 0.5 + 0.016)
            for offset, k0, k1, tint in [
                (0.0, 1.32, 3.36, bronze),
                (0.012, 1.41, 3.29, ("32454c", 20 + rng.random())),
            ]:
                face(
                    [
                        (xx + offset * dx, y, z + h)
                        for y, h in [(-0.746, k0), (-0.092, k0), (-0.092, k1), (-0.746, k1)]
                    ],
                    tint,
                )
    with detail("Sashes"):
        for i in range(6):
            tracery(x + (i - 2.5) * w / 6, -depth - 0.044, z + 0.409, w / 6)
        for dx in [-w * 0.476, 0, w * 0.476]:
            box(x + dx, -depth - 0.11, 0.103, 0.106, z + 1.36, z + 3.446, edge)


def staircase(x):
    # Steel escape on the long Columbus side.
    with detail("Sashes"):
        for i in range(6):
            z = 5.39 + i * pitch
            box(x, -0.79, 4.57, 1.38, z - 0.148, z, iron)
            for h in [0.095, 0.918, 1.012]:
                rib(x, -1.47, z + h, 4.55, iron)
            for t in range(25):
                panel(x - 2.18 + 0.182 * t, -1.479, 0.032, z, z + 1, iron)
            for side in [-1, 1]:
                box(x + side * 2.222, -0.74, 0.069, 1.47, z + 1, z + 1.071, iron)
                box(x + side * 2.222, -1.448, 0.065, 0.065, z, z + 1.024, iron)
            for h in [0, 0.91]:
                face(
                    [
                        (x + u, -1.29, z + v + h)
                        for u, v in [(-1.58, 0), (-1.466, 0), (0.91, pitch), (0.79, pitch)]
                    ],
                    iron,
                )
            for j in range(16):
                box(x - 1.517 + 0.149 * j, -0.94, 0.157, 0.55, z + j * 0.221, z + j * 0.221 + 0.043, iron)
        rod(x + 2.22, -1.29, 5.41, 27.32, 0.067, iron, 6)


shell(outline, -2.5, 4.64, "302629", "353737")
shell(outline, 4.58, 26.34, tile, "45504e")
penthouse = [(x * 0.876 + 0.42, y * 0.872 - 0.47) for x, y in outline]
shell(penthouse, 26.36, 28.27, deep, "60706b")
box(5.1, -9.91, 4.37, 3.62, 28.26, 30.26, "7c7e73")
box(5.1, -9.91, 4.56, 3.88, 30.18, 30.4, black)
for i in range(3):
    box(2.43 + i * 2.29, -6.76, 1.67, 1.96, 28.28, 28.82, "9ca29f")
    rod(2.43 + i * 2.29, -6.76, 28.77, 28.96, 0.497, iron, 10)
for start, end, n in [(a, b, 3), (c, d, 3), (b, c, 0)]:
    x, y = start
    u, v = end
    L = hypot(u - x, v - y)
    with placement(x, y, atan2(v - y, u - x)):
        for h, r, depth, col in [
            (25.64, 0.19, 0.31, deep),
            (25.78, 0.17, 0.55, aqua),
            (25.93, 0.188, 0.729, black),
            (26.13, 0.256, 0.812, aqua),
            (26.39, 0.113, 0.838, edge),
            (26.51, 0.156, 0.72, deep),
        ]:
            box(L / 2, 0.025, L + 0.38, depth * 2, h, h + r, col)
        if not n:
            for i in range(6):
                for j in range(5):
                    window(2.3 + j * 2.83, -0.015, 1.48, 5.81 + pitch * i, 1.86)
            continue
        columbus = start == c
        bays = (
            [(3.04, 3.44), (8.11, 3.41), (13.95, 2.997)]
            if columbus
            else [(3.39, 3.03), (7.49, 3.21), (11.89, 3.41)]
        )
        for j, (p, w) in enumerate(bays):
            for i in range(6):
                straight_bay(p, w, i, j == 1, columbus and j == 2)
            box(p, 0.028, 1.959, 1.831, 26.64, 28.15, deep)
            box(p, 0.028, 2.016, 1.869, 28.12, 28.26, edge)
            window(p, -0.906, 1.329, 26.81, 1.124)
        if columbus:
            staircase(13.94)
            for i in range(6):
                window(11.16, -0.023, 0.645, 5.822 + pitch * i, 1.364)
        else:
            box(L - 0.38, -0.169, 0.24, 0.263, 4.22, 25.78, edge)
        # Cafe transoms and fabric awnings.
        count = 7 if columbus else 5
        x0, x1 = (0, L - 1) if columbus else (1.0, L)
        span = (x1 - x0) / count
        for k in range(count):
            p = x0 + span * (k + 0.5)
            box(p, -0.084, span - 0.125, 0.19, -0.18, 3.79, "221f1a")
            panel(p, -0.199, span - 0.297, 0.91, 3.31, ("302824", 30 + rng.random()))
            for i in [-1, 0, 1]:
                panel(p + i * (span - 0.37) * 0.487, -0.227, 0.061, 0.94, 3.24, bronze)
            for h in [0.128, 0.778, 2.677, 3.32]:
                rib(p, -0.222, h, span - 0.096, bronze)
            with detail("Cafe"):
                # Silhouettes and shelf lights behind the storefront glass.
                for t in [1.58, 2.134]:
                    rib(p, -0.234, t, span - 0.264, "342c24")
                    for j in range(9):
                        XX = p - 0.866 + j * 0.213
                        H = 0.183 + 0.093 * rng.random()
                        panel(XX, -0.216, 0.114, t + 0.033, t + H, rng.choice(["192124", "482311", "271e19"]))
                        panel(XX, -0.22, 0.038, t + H, t + H + 0.078, iron)
                        panel(XX, -0.223, 0.091, t + 0.06, t + 0.118, ("c59662" if j % 3 == 1 else "a35b3b"))
                for side in [-1, 1]:
                    box(p + side * span * 0.468, -0.214, 0.11, 0.128, -0.239, 3.221, iron)
                    panel(p + side * span * 0.468, -0.283, 0.016, 0.84, 3.126, bronze)
                for i in range(10):
                    h = 0.156 + rng.random() * 0.186
                    px = p - 0.9 + i * 0.187
                    panel(px, -0.209, 0.099, 0.966, 0.966 + h, rng.choice(["191a18", "5a361a", "291a13"]))
                    panel(px, -0.211, 0.043, 0.976 + h, 1.089 + h, iron)
                for dx in [-0.55, 0.55]:
                    panel(p + dx, -0.215, 0.014, 2.34, 3.24, iron)
                    panel(p + dx, -0.216, 0.215, 2.28, 2.41, ("ffe8a3", 3))
        face([(x0, -0.18, 4.463), (x1, -0.18, 4.463), (x1, -1.46, 3.564), (x0, -1.46, 3.564)], red)
        panel((x0 + x1) / 2, -1.46, x1 - x0, 3.076, 3.564, red)
        for k in range(count + 1):
            p = x0 + k * span
            face(
                [
                    (p + dx, y, z)
                    for dx, y, z in [
                        (-0.023, -0.187, 4.468),
                        (0.023, -0.187, 4.468),
                        (0.023, -1.488, 3.56),
                        (-0.023, -1.488, 3.56),
                    ]
                ],
                "731523",
            )
        with detail("Cafe"):
            for k in range(3):
                panel(x0 + (x1 - x0) * (k + 0.5) / 3, -1.473, 3.027, 3.116, 3.524, ("fdf7e1", 5))

# Round corner. The five tangent windows span the exposed 140 degrees.
rod(0, 0, -1.06, 4.62, 1.981, iron, 20)
lathe(0, 0, [(3.092, 3.528, None), (3.578, 3.53, red), (4.284, 2.75, red), (4.51, 2.18, "671428")], 36)
for i in range(5):
    with placement(0, 0, front + (i - 2) * 0.47):
        panel(0, -1.982, 0.819, 0.164, 3.18, "52241f")
        panel(0, -1.994, 0.666, 0.933, 2.94, ("322525", 30 + rng.random()))
        for dx in [-0.372, 0.372]:
            box(dx, -2.009, 0.064, 0.064, 0.134, 3.221, black)
        if i == 2:
            with detail("Cafe"):
                box(0, -2.015, 0.814, 0.079, 0.28, 2.889, black)
                panel(0, -2.072, 0.748, 0.592, 2.634, ("fdf0c4", 6))
                trim(0, -2.055, 2.634, 0, 0.372, red, 12)
        if i in [1, 3]:
            box(0, -2.041, 0.611, 0.06, 0.142, 0.736, bronze)
            box(0.201, -2.078, 0.047, 0.057, 1.162, 1.598, gold)

for i in range(6):
    z = 4.44 + i * pitch
    lathe(
        0,
        0,
        [
            (z, 2.214, None),
            (z + 0.125, 2.458, deep),
            (z + 0.24, 2.549, aqua),
            (z + 0.367, 2.47, edge),
            (z + 1.105, 2.437, aqua),
            (z + 1.184, 2.553, deep),
            (z + 1.28, 2.535, edge),
            (z + 1.34, 2.388, aqua),
            (z + 3.44, 2.388, aqua),
            (z + 3.54, 2.51, deep),
        ],
        24,
    )
    for j in range(5):
        with placement(0, 0, front + (j - 2) * 0.521):
            window(0, -2.411, 1.044, z + 1.41, 1.949)
            with detail("Sashes"):
                rod(0.607, -2.342, z + 1.38, z + 3.40, 0.071, edge, 6)
                for k in [-0.307, 0.307]:
                    tracery(k, -2.454, z + 0.419, 0.568)

lathe(
    0,
    0,
    [
        (25.33, 2.421, None),
        (25.63, 2.489, aqua),
        (25.88, 2.95, deep),
        (26.12, 3.059, aqua),
        (26.26, 3.086, edge),
        (26.44, 2.98, deep),
        (26.57, 2.254, edge),
        (28.11, 2.19, aqua),
        (28.19, 2.337, black),
        (28.32, 2.324, edge),
        (28.409, 2.115, deep),
    ],
    32,
)
for j in range(10):
    with placement(0, 0, front + j * tau / 10):
        window(0, -2.249, 0.951, 26.675, 1.221)
dome = [
    (28.377, 2.108),
    (28.661, 2.066),
    (29.11, 1.948),
    (29.77, 1.622),
    (30.24, 1.205),
    (30.69, 0.746),
    (30.78, 0.477),
]
lathe(0, 0, [(z, r, aqua) for z, r in dome], 32)
for i in range(8):
    with placement(0, 0, front + i * tau / 8):
        for (z, r), (t, R) in zip(dome, dome[1:]):
            face(
                [
                    (-0.067, -r - 0.05, z),
                    (0.067, -r - 0.05, z),
                    (0.067, -R - 0.05, t),
                    (-0.067, -R - 0.05, t),
                ],
                edge,
            )
        rod(0, -2.393, 28.154, 28.56, 0.06, black, 6)
lathe(
    0,
    0,
    [
        (30.61, 0.73, None),
        (30.78, 0.979, deep),
        (30.946, 0.995, edge),
        (31.05, 0.759, black),
        (31.59, 0.724, aqua),
        (31.682, 0.852, edge),
        (31.74, 0.729, black),
        (32.04, 0.491, gold),
        (32.246, 0.203, gold),
        (32.43, 0.201, bronze),
        (32.55, 0.304, gold),
        (32.818, 0.058, bronze),
        (34.690, 0.023, iron),
    ],
    16,
)
# Paired bentwood chairs, small bistro tables, planters and the folding
# menu boards at the doors. The Kearny side has four metres beyond the tables.
with detail("Cafe"):
    with placement(0, 0, front):
        for s in [-1, 1]:
            x = s * 1.64
            z = 0.23 if s == 1 else 0.25
            for dx in [-0.269, 0.269]:
                for y in [-3.32, -2.966]:
                    box(x + dx, y, 0.047, 0.052, z - 0.041, z + 1.04, "4d2418")
            box(x, -3.32, 0.629, 0.053, z + 0.12, z + 1.123, "6d4231")
            panel(x, -3.366, 0.54, z + 0.169, z + 1.06, ("fff9e6", 7))
            trim(x, -3.371, z + 1.065, 0, 0.297, iron, 10)
            panel(x, -3.375, 0.50, z + 1.082, z + 1.211, ("ffdb9a", 5))
            # Brass sconces set against the red canvas.
            box(x * 0.56, -2.073, 0.115, 0.22, 2.601, 2.69, black)
            lathe(
                x * 0.56,
                -2.154,
                [
                    (2.314, 0.084, None),
                    (2.459, 0.144, ("ffdf93", 3)),
                    (2.539, 0.127, ("ffdf93", 3)),
                    (2.685, 0.046, bronze),
                ],
                8,
            )
    with placement(a[0], a[1], atan2(b[1] - a[1], b[0] - a[0])):
        for p, z in [(3.35, 0.15), (5.8, 0.078), (8.25, -0.017), (10.8, -0.083)]:
            y = -1.012
            lathe(
                p,
                y,
                [
                    (z - 0.055, 0.243, None),
                    (z + 0.062, 0.214, iron),
                    (z + 0.091, 0.051, iron),
                    (z + 0.72, 0.05, iron),
                    (z + 0.74, 0.411, bronze),
                    (z + 0.798, 0.419, "70442c"),
                    (z + 0.802, 0.001, "8b5639"),
                ],
                12,
            )
            lathe(
                p,
                y,
                [(z + 0.802, 0.082, None), (z + 0.981, 0.082, ("ffdf9c", 3)), (z + 0.99, 0.001, bronze)],
                7,
            )
            for s in [-1, 1]:
                x = p + s * 0.664
                for dy in [-0.151, 0.151]:
                    for dx in [-0.131, 0.131]:
                        rod(x + dx, y + dy, z - 0.044, z + 0.454, 0.023, iron, 5)
                    rod(x + s * 0.164, y + dy, z + 0.43, z + 0.918, 0.019, iron, 5)
                box(x, y, 0.422, 0.427, z + 0.424, z + 0.484, "702e1e")
                box(x + s * 0.174, y, 0.047, 0.48, z + 0.797, z + 0.914, "773e28")
                box(x + s * 0.17, y, 0.043, 0.451, z + 0.661, z + 0.711, bronze)
        for x, z in [(1.94, 0.19), (12.36, -0.144)]:
            lathe(
                x,
                -1.051,
                [
                    (z - 0.09, 0.278, None),
                    (z + 0.671, 0.381, black),
                    (z + 0.714, 0.417, bronze),
                    (z + 0.753, 0.411, black),
                    (z + 0.758, 0.001, iron),
                ],
                9,
            )
            for i in range(34):
                t = i * 2.39996
                r = 0.07 + 0.311 * rng.random()
                x1 = x + r * cos(t)
                y1 = -1.051 + r * sin(t)
                h = z + 0.818 + rng.random() * 0.224
                lathe(
                    x1,
                    y1,
                    [
                        (h - 0.264, 0.037, None),
                        (h, 0.136, rng.choice(["204426", "445330", "577948"])),
                        (h + 0.103, 0.026, rng.choice(["496727", "a0232a", "de6442"])),
                    ],
                    5,
                )

save(out, "Cafe")
