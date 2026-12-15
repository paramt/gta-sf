"""Build two generations of Bay Area robotaxis and their traffic proxies.
    blender -b --factory-startup -P tools/waymo.py

Original, metre-scale geometry. Profiles measured from the side, front and
three-quarter views at https://waymo.com/media-resources/ (Our Fleet).
Jaguar I-PACE technical guide: 4.682 m length, 2.990 m wheelbase.
Zeekr RT / Ojai: 4.640 m length, 3.000 m wheelbase. Cross-sections, trim
and the size of individual housings are visual estimates from those photos.
No photographs, downloaded meshes, textures or font outlines are embedded.
"""

from math import sin, cos, tau, sqrt, pi
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from vehicles import (
    V,
    X,
    Y,
    Z,
    SIDES,
    DARK,
    RUBBER,
    EDGE,
    GLASS,
    GLINT,
    STEEL,
    AMBER,
    BRAKE,
    Part,
    start,
    save,
    spline,
    skin,
    spin,
    interval,
    linear,
    line,
    round_rect,
    lettering,
)

BLACK, INK, COAL, RIM = '0f1012', '18191a', '343436', '636873'
WHITE, SILVER = 'f7f8fa', 'aec1dc'
ICE, BLUE, AQUA, GREEN = 'fff3cf', '288dfa', '23cdc3', '1db374'
SEAM = '555f69'

# Longitudinal profiles, from the rear bumper shoulder to the front shoulder.
# Columns: station, half beam, shoulder height, rise to the centreline.
JAG = [
    (-2.11, 0.892, 1.096, 0.066),
    (-1.88, 0.965, 1.117, 0.068),
    (-1.49, 0.99, 1.118, 0.078),
    (-1.16, 0.966, 1.094, 0.080),
    (-0.6, 0.942, 1.052, 0.080),
    (0.08, 0.942, 1.011, 0.082),
    (0.87, 0.949, 0.967, 0.089),
    (1.23, 0.962, 0.949, 0.088),
    (1.53, 0.982, 0.915, 0.080),
    (1.85, 0.961, 0.885, 0.060),
    (2.11, 0.914, 0.828, 0.052),
]
OJAI = [
    (-2.09, 0.901, 1.048, 0.083),
    (-1.89, 0.959, 1.088, 0.083),
    (-1.5, 0.976, 1.118, 0.086),
    (-0.86, 0.966, 1.142, 0.087),
    (-0.63, 0.962, 1.180, 0.090),
    (0.65, 0.963, 1.184, 0.09),
    (1.17, 0.966, 1.158, 0.09),
    (1.51, 0.976, 1.141, 0.078),
    (1.78, 0.954, 1.035, 0.068),
    (2.09, 0.902, 0.843, 0.061),
]


def patch(b, color, p, n, cols, rows):
    skin(b, color, [[p(u, v) for u in cols] for v in rows], n)


def trim(b, color, pts, radius=0.005):
    line(b, color, pts, radius, 4)


def bezel(b, col, center, normal, width, height, depth, corner, bevel=0.006, res=3):
    """Rounded enclosure with its visible face at 'center'."""
    c, n = V(center), V(normal).normalized()
    h = Z.cross(n).normalized()
    up = n.cross(h)
    r = min(corner, 0.49 * min(width, height))
    bevel = min(bevel, 0.87 * r, 0.8 * depth)

    def ring(inset, d):
        return [
            c + h * x + up * z - n * d
            for x, z in round_rect(width / 2 - inset, height / 2 - inset, r - inset, res)
        ]

    rings = [ring(0, depth), ring(0, bevel), ring(bevel, 0)]
    skin(b, col, rings, None, True)
    b.add(col, rings[-1], n)
    b.add(col, rings[0], -n)


def glass_eye(b, c, n, r, detail=True):
    # Separate socket, smoked lens and specular dot.
    c, n = V(c), V(n).normalized()
    spin(b, BLACK, c, n, [(r, 0), (0.93 * r, 0.007), (0.72 * r, 0.01)], 10)
    spin(b, GLINT, c, n, [(0.73 * r, 0.009), (0.48 * r, 0.013), (0.002, 0.014)], 10)
    if detail:
        c += n * 0.014 + Z * 0.26 * r + Z.cross(n) * 0.2 * r
        b.add(
            'a3c3e0',
            [
                c + a * r * 0.12 * Z + d * r * 0.12 * Z.cross(n)
                for a, d in [(-1, -1), (-1, 1), (1, 1), (1, -1)]
            ],
            n,
        )


def glyph(b, color, p, n, strokes, w=0.09):
    """Stroke a small mark onto a curved surface with flat, solid ink."""
    for path in strokes:
        for (x, y), (u, v) in zip(path, path[1:]):
            k = w / max(0.001, sqrt((u - x) ** 2 + (v - y) ** 2))
            dx, dy = (v - y) * k, (x - u) * k
            b.add(color, [p(x + dx, y + dy), p(u + dx, v + dy), p(u - dx, v - dy), p(x - dx, y - dy)], n)


def word(b, color, p, n, height):
    # Spaced lettering, wound for both sides of the car. p is in metres.
    chars = [
        [[(-0.59, 0.5), (-0.29, -0.48), (0, 0.16), (0.29, -0.48), (0.59, 0.5)]],
        [[(-0.46, -0.5), (-0.02, 0.48), (0.02, 0.48), (0.46, -0.5)], [(-0.27, -0.17), (0.27, -0.17)]],
        [[(-0.42, 0.5), (0, -0.05), (0.42, 0.5)], [(0, -0.05), (0, -0.5)]],
        [[(-0.43, -0.5), (-0.43, 0.5), (0, -0.18), (0.43, 0.5), (0.43, -0.5)]],
        [[(0.458 * cos(t), 0.444 * sin(t)) for t in interval(0, tau, 14)]],
    ]
    for i, strokes in enumerate(chars):
        glyph(b, color, lambda x, z: p((x + (i - 2) * 1.5) * height, z * height), n, strokes, 0.107)


def sensor(b, van, low):
    # Fifth generation has a suspended tray and two transverse bridge feet.
    # The sixth generation fairing grows out of the leading edge of the roof.
    y = 0.585 if van else -0.172
    base = 1.803 if van else 1.576
    if not van:
        for j in [-0.8, 0.157]:
            if low:
                b.box(INK, (0, j, 1.571), (1.38, 0.087, 0.094))
            else:
                for s in SIDES:
                    b.box(INK, (s * 0.648, j, 1.536), (0.103, 0.14, 0.13), 0.027)
                bezel(b, BLACK, (0, j + 0.064, 1.592), Y, 1.335, 0.077, 0.128, 0.035)
    # Black lower lip, perimeter camera rail, then a domed pearl cap.
    w, h = (0.702, 0.438) if van else (0.517, 0.63)
    y0 = y + (0.002 if van else -0.069)
    rail = base + (0.022 if van else 0.107)
    if low:
        b.box(DARK, (0, y0, rail), (2 * w, 2 * h, 0.154))
        b.box(SILVER if van else WHITE, (0, y0, rail + 0.076), (2 * w, 2 * h, 0.047))
    else:
        for color, section in [
            (INK, [(-0.087, 0.081), (-0.068, 0.01), (-0.043, 0), (0.037, 0), (0.056, 0.005)]),
            (SILVER if van else WHITE, [(0.056, 0.003), (0.075, 0.018), (0.096, 0.083), (0.111, 0.161)]),
        ]:
            rings = [
                [V((x, y0 + v, rail + z)) for x, v in round_rect(w - d, h - d, 0.211 - d, 6)]
                for z, d in section
            ]
            skin(b, color, rings, None, True)
            if color == INK:
                b.add(BLACK, rings[0], -Z)
            else:
                b.add(color, rings[-1], Z)
        for s in SIDES:
            for j in SIDES:
                n = V((s * 0.707, j * 0.707, 0))
                c = V((s * (w - 0.211), y0 + j * (h - 0.211), rail)) + n * 0.218
                bezel(b, COAL, c, n, 0.205, 0.117, 0.041, 0.032, res=2)
                bezel(b, EDGE, c + n * 0.007, n, 0.168, 0.085, 0.017, 0.026, res=2)
                glass_eye(b, c + n * 0.014, n, 0.032)
            c = V((s * (w + 0.006), y0 + 0.02, rail))
            bezel(b, COAL, c, s * X, 0.206, 0.09, 0.021, 0.025, res=2)
            glass_eye(b, c, s * X, 0.034)
        for j in SIDES:
            for x in [-0.213, 0.213] if not van else [-0.367, 0.367]:
                c = V((x, y0 + j * (h + 0.007), rail))
                bezel(b, EDGE, c, j * Y, 0.159, 0.081, 0.012, 0.024, res=2)
                glass_eye(b, c, j * Y, 0.032)
            if van:
                word(b, WHITE, lambda x, z: (-j * x, y0 + j * (h + 0.007), rail + z), j * Y, 0.033)
            else:
                glass_eye(b, (0, y0 + j * (h + 0.006), rail), j * Y, 0.042)
    center = V((0, y, rail + 0.107))
    if not van:
        spin(b, BLUE, center, Z, [(0.289, 0), (0.282, 0.028)], 12 if low else 32)
        spin(
            b,
            BLACK,
            center,
            Z,
            [(0.284, 0.027), (0.25, 0.126), (0.21, 0.143), (0.107, 0.143)],
            12 if low else 32,
        )
        if not low:
            for t in interval(0, tau, 8)[:-1]:
                n = V((cos(t), sin(t), 0))
                c = center + n * 0.282 + Z * 0.082
                bezel(b, INK, c, n, 0.149, 0.091, 0.05, 0.017, res=2)
                glass_eye(b, c, n, 0.035, False)
        center += Z * 0.138
    else:
        spin(b, BLUE, center, Z, [(0.167, -0.004), (0.164, 0.011)], 16)
    rad = 0.146 if van else 0.137
    spin(b, INK, center, Z, [(rad + 0.008, 0), (rad, 0.134), (rad - 0.009, 0.148)], 12 if low else 36)
    spin(
        b,
        BLUE if van else STEEL,
        center,
        Z,
        [(rad - 0.009, 0.147), (rad - 0.017, 0.155), (0.002, 0.155)],
        12 if low else 36,
    )
    if low:
        return
    # Wrap each illuminated W around the cylinder rather than floating a card.
    for d in [0, pi / 2, pi, 3 * pi / 2]:

        def p(x, z):
            angle = d + x * 0.345
            return center + V((cos(angle) * (rad + 0.008), sin(angle) * (rad + 0.008), 0.077 + z * 0.059))

        n = V((cos(d), sin(d), 0))
        for i, color in enumerate([GREEN, BLUE, AQUA, BLUE]):
            a = -1.39 + i * 0.695
            path = [(a + k * 0.695, (1 if i % 2 == 0 else -1) * (0.59 - k * 1.18)) for k in (0, 0.5, 1)]
            glyph(b, color, p, n, [path], 0.185)


def rolling(b, s, rear, cy, radius, van, low):
    track = 0.825 if van else 0.83 if rear else 0.821
    center = V((s * track, cy, radius))
    n = s * X
    if low:
        b.tube(RUBBER, center - 0.114 * n, center + 0.126 * n, radius, n=10)
        b.add(
            COAL,
            [
                center + 0.132 * n + 0.65 * radius * (cos(t) * Y + sin(t) * Z)
                for t in interval(0, tau, 10)[:-1]
            ],
            n,
        )
        return
    w = Part('wheel' + ('R' if rear else 'F') + ('R' if s > 0 else 'L'), center, 'vinyl')

    def ring(col, p, steps=26):
        spin(w, col, center, n, [(radius * r, d) for r, d in p], steps)

    def pt(x, z, d):
        return center + n * d + radius * (x * Y + z * Z)

    ring(BLACK, [(0.01, -0.11), (0.91, -0.109), (0.984, -0.085), (1, -0.061), (1, 0.076), (0.968, 0.103)])
    ring(
        RUBBER,
        [(0.968, 0.103), (0.937, 0.117), (0.876, 0.126), (0.844, 0.124), (0.764, 0.122), (0.68, 0.116)],
    )
    ring(
        INK,
        [
            (0.683, 0.116),
            (0.664, 0.125),
            (0.648, 0.125),
            (0.626, 0.119),
            (0.608, 0.094),
            (0.61, 0.041),
            (0.01, 0.045),
        ],
    )
    ring(RIM, [(0.672, 0.122), (0.664, 0.126), (0.65, 0.126)])
    if van:
        ring('454950', [(0.636, 0.113), (0.597, 0.12), (0.312, 0.127), (0.24, 0.128), (0.01, 0.125)])
        for i in range(4):
            t = i * pi / 2

            def p(x, z, d):
                return pt(cos(t) * x - sin(t) * z, sin(t) * x + cos(t) * z, d)

            for color, shape, d in [
                (
                    BLACK,
                    [(0.167, 0.117), (0.38, 0.436), (0.449, 0.421), (0.423, 0.352), (0.25, 0.128)],
                    0.132,
                ),
                (
                    INK,
                    [
                        (0.237, -0.097),
                        (0.48, -0.349),
                        (0.571, -0.202),
                        (0.61, 0),
                        (0.571, 0.202),
                        (0.48, 0.349),
                        (0.237, 0.097),
                    ],
                    0.131,
                ),
                (
                    '4b515a',
                    [
                        (0.236, -0.074),
                        (0.485, -0.313),
                        (0.552, -0.177),
                        (0.575, 0),
                        (0.552, 0.177),
                        (0.485, 0.313),
                        (0.236, 0.074),
                    ],
                    0.135,
                ),
                (RIM, [(0.238, -0.097), (0.472, -0.353), (0.435, -0.371), (0.23, -0.145)], 0.137),
            ]:
                w.add(color, [p(x, z, d) for x, z in shape], n)
        w.box(BLACK, center + 0.137 * n, (0.019, 0.146, 0.146), 0.008)
        w.box(RIM, center + 0.15 * n, (0.01, 0.058, 0.058))
        w.box(INK, center + 0.157 * n, (0.007, 0.046, 0.046))
    else:
        ring('505258', [(0.49, 0.047), (0.482, 0.06), (0.24, 0.059), (0.146, 0.077)])
        ring(INK, [(0.22, 0.079), (0.17, 0.126), (0.087, 0.136)])
        ring(STEEL, [(0.093, 0.139), (0.077, 0.144)], 14)
        ring('9d1825', [(0.077, 0.143), (0.003, 0.145)], 14)
        for i in range(10):
            t = i * tau / 10

            def p(r, theta, d):
                return pt(r * cos(t + theta), r * sin(t + theta), d)

            for f in SIDES:
                w.add(
                    BLACK,
                    [
                        p(r, a * f, d)
                        for r, a, d in [
                            (0.137, 0.0, 0.129),
                            (0.15, 0.24, 0.127),
                            (0.625, 0.214, 0.115),
                            (0.63, 0.077, 0.114),
                        ]
                    ],
                    n,
                )
                w.add(
                    '30333a',
                    [
                        p(r, a * f, d)
                        for r, a, d in [
                            (0.144, 0.01, 0.132),
                            (0.168, 0.154, 0.13),
                            (0.65, 0.19, 0.122),
                            (0.65, 0.104, 0.122),
                        ]
                    ],
                    n,
                )
            if i % 2 == 0:
                w.add(
                    STEEL,
                    [
                        p(r, a, d)
                        for r, a, d in [
                            (0.117, -0.16, 0.138),
                            (0.162, -0.15, 0.138),
                            (0.165, 0.16, 0.138),
                            (0.119, 0.15, 0.138),
                        ]
                    ],
                    n,
                )


class Coach:
    def __init__(self, model, low):
        self.van = van = model == 'ojai'
        self.low = low
        self.b = Part(model if low else 'body')
        self.paint = SILVER if van else WHITE
        self.data = OJAI if van else JAG
        self.axis = 1.50 if van else 1.495
        self.r = 0.398 if van else 0.379
        self.arc = self.r + (0.042 if van else 0.056)
        self.bottom = 0.213 if van else 0.202
        self.end = self.data[-1][0]
        self.reach = 2.32 if van else 2.341

    def flare(self, y, z, h):
        # Rocker sill, slightly hollow doors and pronounced wheel shoulders.
        t = (z - self.bottom) / (h - self.bottom)
        shape = (
            [
                (0.0, -0.049),
                (0.08, -0.023),
                (0.15, -0.01),
                (0.24, 0.001),
                (0.61, 0.002),
                (0.84, 0),
                (1, -0.013),
            ]
            if self.van
            else [
                (0.0, -0.062),
                (0.095, -0.021),
                (0.19, -0.008),
                (0.32, -0.023),
                (0.63, -0.003),
                (0.83, 0.006),
                (1, -0.022),
            ]
        )
        inset = spline(shape, t)[0]
        arch = max(0, min(1, (0.63 - abs(abs(y) - self.axis)) / 0.18))
        return inset * (1 - 0.81 * arch) + arch * 0.004

    def side(self, s, y, z, d=0):
        w, h, _ = spline(self.data, y)
        return V((s * (w + self.flare(y, z, h) + d), y, z))

    def crown(self, u, y):
        w, h, rise = spline(self.data, y)
        z = h + rise * (1 - u**4)
        # Hood crease over each front wheel and a softer central dish.
        q = max(0, (y - 1.24) / 0.87)
        if not self.van:
            z += q * 0.022 * (1 - u * u) * (4 * u * u - 0.56)
        j = max(-1, min(1, (abs(y) - (self.end - 0.31)) / 0.31))
        extend = (self.reach - self.end) * max(0, j) ** 2 * (1 - u**4)
        return V(((w + self.flare(y, h, h)) * u, y + (extend if y > 0 else -extend), z))

    def face(self, end, x, z, d=0):
        y = end * self.end
        edge = self.side(1, y, z).x
        u = max(-1, min(1, x / edge))
        # Roll under at the air dam and around the corners of the bumper.
        tuck = (0.038 if end > 0 else 0.089) * max(0, 1 - (z - self.bottom) / 0.266) ** 2
        return V((x, y + end * ((self.reach - self.end - tuck) * (1 - u**4) + d), z))

    def shell(self):
        b, low = self.b, self.low
        ys = [p[0] for p in self.data]
        if not low:
            ys += interval(-self.end, self.end, 36)
        for cy in (-self.axis, self.axis):
            ys += [cy + self.arc * cos(t) for t in interval(0, pi, 6 if low else 16)]
            for j in SIDES:
                ys.extend([cy + j * (self.arc + 0.002), cy + j * (self.arc + 0.04)])
                rolling(b, j, cy < 0, cy, self.r, self.van, low)
        ys = sorted(y for y in set(ys) if abs(y) <= self.end + 0.0001)

        def arch(y):
            d = abs(abs(y) - self.axis)
            if d > self.arc + 0.00001:
                return self.bottom
            return self.r + sqrt(max(0, self.arc**2 - d * d))

        side_rows = [0, 0.33, 1] if low else [0, 0.08, 0.17, 0.32, 0.5, 0.78, 0.91, 1]
        for s in SIDES:

            def point(t, y):
                _, h, _ = spline(self.data, y)
                return self.side(s, y, linear(arch(y), h, t))

            patch(b, self.paint, point, s * X, side_rows, ys)
            if not low:
                for cy in (-self.axis, self.axis):
                    # Rolled wheel arch lip, deep dark inner liner and backing.
                    edge = [(cy + self.arc, self.bottom), (cy + self.arc, self.r)]
                    edge.extend(
                        (cy + self.arc * cos(t), self.r + self.arc * sin(t)) for t in interval(0, pi, 16)[1:]
                    )
                    edge.append((cy - self.arc, self.bottom))
                    path = [self.side(s, y, z) for y, z in edge]
                    under = [V((s * 0.63, y, z)) for y, z in edge]
                    skin(b, INK, [path, under], -Z)
                    b.add(BLACK, under, s * X)
                    trim(b, BLACK if self.van else SEAM, path, 0.009)
                trim(b, INK, [self.side(s, y, self.bottom, -0.002) for y in interval(-1.04, 1.04, 8)], 0.021)
        us = interval(-1, 1, 6 if low else 22)
        # The centre of the deck is hidden inside the cabin. Only run the
        # dense hood grid on the exposed end of the car.
        split = 1.59 if self.van else 1.265
        deck = [r[0] for r in self.data if r[0] < split] + [split] + [y for y in ys if y > split]
        patch(b, self.paint, self.crown, Z, us, deck)
        for j in SIDES:
            y = j * self.end
            _, h, rise = spline(self.data, y)

            def row(u, t):
                z = linear(self.bottom, h, t)
                p = self.side(1, y, z)
                return self.face(j, p.x * u, z)

            rows = [[row(u, t) for u in us] for t in side_rows]
            skin(b, self.paint, rows, j * Y)
            # Fill the rolled top of the bumper without shrinking the corners.
            for a, c in zip(us, us[1:]):
                pts = [row(a, 1), row(c, 1), self.crown(c, y), self.crown(a, y)]
                if a == -1:
                    pts.pop()
                if c == 1:
                    pts.pop(2)
                b.add(self.paint, pts, j * Y)
            if not low:
                b.box(INK, (0, j * 1.979, self.bottom + 0.009), (1.504, 0.32, 0.055), 0.022)
        b.box(INK, (0, 0, self.bottom + 0.007), (1.49, 3.81, 0.069))

    def canopy(self):
        van, b, low = self.van, self.b, self.low
        # Screen bases, pillars and gutters share the same contours. Columns
        # give station, glass sill width and height, top width and height.
        profile = (
            [
                (-2.09, 0.863, 1.097, 0.828, 1.145),
                (-2.027, 0.87, 1.1, 0.815, 1.456),
                (-1.916, 0.891, 1.104, 0.779, 1.707),
                (-1.66, 0.898, 1.096, 0.792, 1.743),
                (-1.24, 0.903, 1.101, 0.797, 1.755),
                (-0.999, 0.91, 1.105, 0.802, 1.76),
                (-0.675, 0.915, 1.208, 0.807, 1.763),
                (-0.12, 0.917, 1.211, 0.809, 1.764),
                (0.505, 0.916, 1.207, 0.8, 1.757),
                (0.803, 0.911, 1.202, 0.782, 1.736),
                (0.978, 0.906, 1.204, 0.819, 1.639),
                (1.46, 0.905, 1.201, 0.866, 1.31),
                (1.59, 0.895, 1.19, 0.884, 1.239),
            ]
            if van
            else [
                (-2.11, 0.863, 1.125, 0.826, 1.171),
                (-1.89, 0.874, 1.14, 0.803, 1.254),
                (-1.56, 0.887, 1.152, 0.737, 1.369),
                (-1.29, 0.898, 1.136, 0.706, 1.435),
                (-0.817, 0.899, 1.091, 0.717, 1.492),
                (-0.35, 0.899, 1.058, 0.729, 1.5),
                (0.03, 0.899, 1.041, 0.736, 1.496),
                (0.343, 0.895, 1.033, 0.755, 1.461),
                (0.614, 0.902, 1.026, 0.781, 1.369),
                (0.931, 0.901, 1.021, 0.818, 1.214),
                (1.265, 0.887, 1.016, 0.87, 1.033),
            ]
        )
        lo, hi = profile[0][0], profile[-1][0]
        back, front = (-1.916, 0.803) if van else (-1.29, 0.343)

        def pane(s, y, t, off=0):
            w, z, v, h = spline(profile, y)
            return V((s * (linear(w, v, t) + 0.017 * t * (1 - t) + off), y, linear(z, h, t)))

        def roof(u, y):
            w, z, v, h = spline(profile, y)
            if van and y < back:
                y -= 0.23 * (1 - u**4) * max(0, (1.707 - h) / 0.562)
            return V((u * v, y, h + (0.053 if van else 0.066) * (1 - u * u) * (0.98 + 0.34 * u * u)))

        def samples(a, c, k=4):
            return sorted(
                set(
                    [a, c]
                    + [row[0] for row in profile if a < row[0] < c]
                    + ([] if low else interval(a, c, k))
                )
            )

        for s in SIDES:

            def shoulder(u, y):
                lower = self.side(s, y, spline(self.data, y)[1])
                top = pane(s, y, 0)
                return lower.lerp(top, u) + Z * 0.009 * sin(u * pi)

            patch(b, self.paint, shoulder, s * X, [0, 1] if low else [0, 0.5, 1], samples(lo, hi, 22))
            start, end = (-1.645, 1.567) if van else (-1.39, 1.206)

            def glazing(y, t, d=0):
                # Curve the fastback's trailing window corner into the C-pillar.
                if not van:
                    amt = max(0, min(1, (-y - 0.517) / 0.85))
                    t *= 1 - 0.46 * amt**2
                return pane(s, y, t, d)

            for a, c, color in [(lo, start, self.paint), (start, end, EDGE), (end, hi, self.paint)]:

                def point(t, y):
                    return glazing(y, t) if color == EDGE else pane(s, y, t)

                patch(b, color, point, s * X, [0, 1] if low else [0, 0.34, 0.83, 1], samples(a, c, 9))
            if not van:
                patch(
                    b,
                    self.paint,
                    lambda u, y: glazing(y, 1).lerp(pane(s, y, 1), u),
                    s * X,
                    [0, 1],
                    samples(start, -0.518, 7),
                )
            # The rear door glass has a dogleg on the van. The Jaguar's
            # rear quarterlight follows the sweep of the fastback.
            windows = (
                [(-1.629, -1.416), (-1.387, -0.142), (-0.085, 0.76), (0.787, 1.46)]
                if van
                else [(-1.355, -1.013), (-0.986, -0.407), (-0.312, 1.121)]
            )
            for a, c in windows if not low else [(start + 0.018, end - 0.025)]:

                def window(u, y):
                    t = linear(0.022, 0.91 if van else 0.921, u)
                    if y < a + 0.046 and a == windows[0][0]:
                        t = linear(t, 0.48, 0.34 * (1 - (y - a) / 0.046) ** 2)
                    return glazing(y, t, 0.007 if not low else 0.015)

                patch(b, GLASS, window, s * X, [0, 1] if low else [0, 0.38, 0.82, 1], samples(a, c, 6))
            if not low:
                trim(b, BLACK, [pane(s, y, 0.017, 0.007) for y in samples(start, end, 21)], 0.009)
                trim(b, INK, [glazing(y, 0.96, 0.007) for y in samples(start, end, 21)], 0.017)
                if not van:
                    trim(b, STEEL, [glazing(y, 1, 0.003) for y in samples(start, end, 21)], 0.009)
                else:
                    trim(b, self.paint, [pane(s, y, 0.974, 0.014) for y in samples(start, 0.875, 21)], 0.024)
        # Compound curved roof, front glass and tailgate. A darker margin
        # runs around the edges of each raked screen.
        for a, c, material in [(lo, back, BLACK), (back, front, self.paint), (front, hi, BLACK)]:
            us = interval(-1, 1, 4 if low else 12)
            patch(b, material, roof, Z, us, samples(a, c, 8))
            if material == BLACK:

                def screen(u, y):
                    k = 0.926 if van else 0.94
                    return (
                        roof(u * k, y)
                        + Z * (0.007 if not low else 0.014)
                        + Y * (0.007 if a == front else -0.011)
                    )

                patch(b, GLASS, screen, Z, us, samples(a + 0.016, c - 0.027, 8))
                if a == front and not low:
                    for s in SIDES:
                        trim(
                            b,
                            INK,
                            [
                                roof(u, hi - 0.065 + u * 0.041) + Z * 0.017
                                for u in interval(0.406 * s - 0.341, 0.406 * s + 0.341, 10)
                            ],
                            0.008,
                        )
        for y, j in [(lo, -1), (hi, 1)]:

            def apron(u, t):
                return self.crown(u, y).lerp(roof(u, y), t)

            patch(b, BLACK if van else self.paint, apron, j * Y, interval(-1, 1, 8), [0, 1])
        # The Ojai's rear glazing wraps from the mask up to the roof.
        if van:
            if not low:
                word(b, WHITE, lambda x, z: roof(x / 0.797, -1.985 + z * 0.422) - Y * 0.028, -Y, 0.042)
                for s in SIDES:
                    trim(b, INK, [pane(s, y, 1, 0.001) for y in samples(-1.615, -0.07)], 0.008)
            b.box(INK, (0, -0.804, 1.8), (1.02, 1.558, 0.023), 0.01)
        else:
            b.box(INK, (0, -1.43, 1.435), (1.42, 0.217, 0.031), 0.012)
            b.box(self.paint, (0, -1.407, 1.467), (1.44, 0.22, 0.042), 0.016)
            if not low:
                for s in SIDES:
                    b.add(
                        self.paint,
                        [
                            pane(s, -1.26, 0.53),
                            pane(s, -1.26, 1),
                            (s * 0.722, -1.514, 1.479),
                            pane(s, -1.51, 0.74),
                        ],
                        s * X,
                    )
                trim(b, BRAKE, [(-0.449, -1.547, 1.434), (0.449, -1.547, 1.434)], 0.009)
        sensor(b, van, low)

    def doors(self):
        van, b = self.van, self.b
        for s in SIDES:
            # Door breaks and the pair of adjacent sliding door releases on
            # the Ojai, versus two recessed, widely spaced I-PACE handles.
            splits = [-1.386, -0.115, 1.042] if van else [-1.092, -0.235, 0.975]
            for i, y in enumerate(splits):
                h = spline(self.data, y)[1]

                def cut(t):
                    yy = y + 0.022 * sin(t * pi) if van else y - 0.063 * t - 0.046 * sin(t * pi)
                    if not van and i == 0:
                        yy -= 0.243 * t * t
                    z = linear(0.239, h, t)
                    if abs(abs(yy) - self.axis) < self.arc and z < self.r + sqrt(
                        max(0, self.arc**2 - (abs(yy) - self.axis) ** 2)
                    ):
                        return None
                    return self.side(s, yy, z, 0.004)

                path = [p for t in interval(0, 1, 18) if (p := cut(t)) is not None]
                trim(b, SEAM, path, 0.0035)
            for y in [-0.274, 0.048] if van else [-0.92, 0.013]:
                z = 1.106 if van else 0.882 + (0.049 if y < -0.8 else 0)
                c = self.side(s, y, z, 0.015)
                bezel(b, INK if van else SEAM, c, s * X, 0.215, 0.052, 0.027, 0.017, res=2)
                bezel(
                    b, COAL if van else 'dcdee3', c + s * X * 0.005, s * X, 0.193, 0.036, 0.009, 0.011, res=2
                )
            y, z = (0.437, 0.889) if van else (-0.67, 0.665)
            word(
                b,
                WHITE if van else SEAM,
                lambda u, v: self.side(s, y + s * u, z + v, 0.009),
                s * X,
                0.092 if van else 0.061,
            )
            # Lower character line and door mirror on its black stalk.
            if not van:
                trim(
                    b,
                    'cdd3db',
                    [self.side(s, y, 0.39 + 0.084 * cos(y * 1.69), 0.006) for y in interval(-1.04, 1.04, 16)],
                    0.004,
                )
            y, z = (0.716, 1.231) if van else (0.728, 1.102)
            base = V((s * 0.891, y + 0.144, z - 0.14))
            c = V((s * 1.005, y, z))
            b.beam(INK, base, c, 0.077)
            bezel(b, INK, c - Y * 0.052, -Y, 0.217, 0.133, 0.156, 0.049, 0.014)
            bezel(b, self.paint, c + Y * 0.122, Y, 0.225, 0.139, 0.141, 0.061, 0.022)
            bezel(b, GLINT, c - Y * 0.064, -Y, 0.185, 0.103, 0.021, 0.045)
            b.box(AMBER, (s * 1.11, y + 0.05, z), (0.011, 0.093, 0.013))

    def pods(self):
        b, van, low = self.b, self.van, self.low
        for s in SIDES:
            n = s * X
            # Rounded front pods have a forward-facing lens, a dark side
            # window and a tall white auxiliary unit only on the I-PACE.
            y, z = (1.611, 0.995) if van else (1.713, 0.982)
            w, h = (0.532, 0.222) if van else (0.387, 0.223)
            c = V((s * 1.028, y, z))
            if low:
                b.box(INK, (s * 0.963, y, z), (0.117, w, h))
            else:
                bezel(b, COAL, c, n, w, h, 0.183, 0.077, 0.025, 4)
                bezel(b, INK, c + n * 0.006, n, w - 0.026, h - 0.027, 0.059, 0.063, 0.011)
                bezel(b, EDGE, c + n * 0.012, n, w * 0.486, h * 0.604, 0.024, 0.038, 0.006, 2)
                glass_eye(b, c + n * 0.014 + Y * (w * 0.335), n, 0.034)
                glass_eye(b, (s * 0.973, y + w / 2, z), Y, 0.043)
                if van:
                    glass_eye(b, c + n * 0.014 - Y * 0.181, n, 0.038)
                    for d in [-0.041, 0, 0.041]:
                        b.box(RIM, (s * 1.035, y + d, z - 0.08), (0.006, 0.016, 0.009))
                else:
                    bezel(b, WHITE, c - n * 0.009 + Z * 0.08, n, w, 0.073, 0.143, 0.029, 0.015, 3)
                    base = V((s * 0.969, 1.452, 0.922))
                    spin(
                        b,
                        WHITE,
                        base,
                        Z,
                        [(0.041, -0.029), (0.067, 0.064), (0.069, 0.199), (0.064, 0.224), (0.002, 0.23)],
                        14,
                    )
                    spin(b, STEEL, base, Z, [(0.07, 0.168), (0.07, 0.185)], 14)
                    bezel(b, BLACK, base + 0.047 * n, n, 0.12, 0.09, 0.084, 0.031)
                    glass_eye(b, base + 0.052 * n, n, 0.028)
            y, z = (-2.079, 1.487) if van else (-2.111, 0.841)
            c = V((s * (1.083 if van else 1.012), y, z))
            if low:
                b.box(INK, (s * 0.966, y, z), (0.207, 0.287, 0.301 if van else 0.174))
                continue
            if van:
                b.beam(INK, (s * 0.835, -1.947, 1.388), c - n * 0.066, 0.131)
                bezel(b, BLACK, c, n, 0.283, 0.331, 0.188, 0.087, 0.024, 4)
                bezel(b, COAL, c + n * 0.008, n, 0.246, 0.295, 0.04, 0.067, 0.017, 4)
                bezel(b, EDGE, c + n * 0.013, n, 0.195, 0.203, 0.036, 0.06)
                bezel(b, INK, (s * 0.997, -2.237, z), -Y, 0.19, 0.326, 0.142, 0.063, 0.024)
                glass_eye(b, (s * 1.003, -2.238, z + 0.069), -Y, 0.051)
                glass_eye(b, (s * 1.003, -2.238, z - 0.071), -Y, 0.041)
                glass_eye(b, c + n * 0.019 + Z * 0.029, n, 0.048)
                b.box(DARK, (s * 0.979, -2.073, 1.278), (0.075, 0.13, 0.086), 0.023)
            else:
                bezel(b, COAL, c, n, 0.332, 0.182, 0.196, 0.057, 0.016, 4)
                bezel(b, BLACK, c + n * 0.006, n, 0.299, 0.151, 0.043, 0.041, 0.008, 3)
                bezel(b, EDGE, c + n * 0.011 - Y * 0.058, n, 0.142, 0.104, 0.016, 0.029)
                glass_eye(b, c + n * 0.011 + Y * 0.082, n, 0.043)
                glass_eye(b, (s * 0.947, -2.281, z), -Y, 0.035)
            if van:
                for j, col in [(1, AMBER), (-1, 'a61722')]:
                    trim(
                        b,
                        col,
                        [
                            self.side(s, j * y, z, 0.009)
                            for y, z in [(1.957, 0.422), (1.925, 0.541), (1.879, 0.64)]
                        ],
                        0.016,
                    )

    def registration(self, j, z):
        c = V((0, j * (self.reach + 0.026), z))
        bezel(self.b, INK, c, j * Y, 0.354, 0.188, 0.066, 0.016)
        bezel(self.b, 'f7f8ec', c + j * Y * 0.007, j * Y, 0.326, 0.162, 0.016, 0.009, 0.003)
        lettering(self.b, 'BAY 8' if self.van else 'BAY 3', c + Y * j * 0.009 - Z * 0.013, 0.013, EDGE, j * Y)
        lettering(self.b, 'CALIFORNIA', c + Y * j * 0.009 + Z * 0.048, 0.0039, 'ce3828', j * Y)

    def stripe(self, col, j, a, c, lo, hi, d=0.014, k=9):
        def point(x, t):
            return self.face(j, x, linear(lo(x), hi(x), t), d)

        patch(self.b, col, point, j * Y, interval(a, c, k), [0, 1])

    def jaguar(self):
        b = self.b
        # Sinuous headlamps and rear blades wrap around the outer corners.
        for s in SIDES:

            def lamp(col, j, x1, x2, stops, d):
                self.stripe(
                    col,
                    j,
                    x1 * s,
                    x2 * s,
                    lambda x: spline(stops, abs(x))[0],
                    lambda x: spline(stops, abs(x))[1],
                    d,
                )

            lamp(
                INK,
                1,
                0.472,
                0.884,
                [(0.472, 0.77, 0.799), (0.572, 0.701, 0.806), (0.8, 0.732, 0.826), (0.884, 0.782, 0.812)],
                0.013,
            )
            lamp(
                ICE,
                1,
                0.538,
                0.826,
                [(0.538, 0.733, 0.751), (0.691, 0.726, 0.747), (0.778, 0.748, 0.776), (0.826, 0.786, 0.806)],
                0.024,
            )
            lamp(
                INK,
                -1,
                0.34,
                0.875,
                [(0.34, 0.989, 1.061), (0.49, 0.967, 1.067), (0.71, 1, 1.068), (0.875, 0.998, 1.023)],
                0.019,
            )
            lamp(
                BRAKE,
                -1,
                0.36,
                0.862,
                [
                    (0.36, 1.013, 1.049),
                    (0.482, 0.981, 1.022),
                    (0.603, 1.015, 1.049),
                    (0.771, 1.021, 1.048),
                    (0.862, 1.008, 1.027),
                ],
                0.029,
            )
            if self.low:
                continue
            for x in [0.607, 0.727]:
                n = V((s * x**3 * 1.32, 1, 0)).normalized()
                c = self.face(1, s * x, 0.775, 0.029)
                glass_eye(b, c, n, 0.039)
                spin(b, ICE, c, n, [(0.025, 0.017), (0.003, 0.018)], 10)
            trim(
                b,
                AMBER,
                [self.face(1, s * x, 0.755 + (x - 0.811) * 0.57, 0.04) for x in interval(0.81, 0.868, 4)],
                0.012,
            )
            trim(b, AMBER, [self.face(-1, s * x, 0.997, 0.037) for x in interval(0.62, 0.758, 4)], 0.009)
            trim(
                b,
                BRAKE,
                [
                    self.face(-1, s * 0.844, 1.023, 0.019),
                    self.side(s, -2.11, 1.023, 0.009),
                    self.side(s, -2.04, 1.02, 0.011),
                    self.side(s, -1.95, 1.01, 0.008),
                    self.side(s, -1.835, 0.993, 0.005),
                ],
                0.015,
            )
            trim(
                b,
                INK,
                [
                    self.face(1, s * 0.868, 0.786, 0.016),
                    self.side(s, 2.111, 0.796, 0.007),
                    self.side(s, 2.018, 0.819, 0.008),
                    self.side(s, 1.928, 0.841, 0.006),
                ],
                0.021,
            )
            trim(
                b,
                STEEL,
                [
                    self.face(1, s * 0.868, 0.802, 0.018),
                    self.side(s, 2.109, 0.806, 0.023),
                    self.side(s, 2, 0.837, 0.017),
                    self.side(s, 1.928, 0.856, 0.011),
                ],
                0.007,
            )
            trim(
                b,
                'd1d7db',
                [self.crown(s * (0.46 + 0.23 * t), 1.288 + 0.779 * t) + Z * 0.008 for t in interval(0, 1, 9)],
                0.005,
            )
            # Air curtains, splitter and rear bumper reflectors.
            self.stripe(
                INK,
                1,
                0.746 * s,
                0.839 * s,
                lambda x: 0.427 + 0.08 * ((abs(x) - 0.783) / 0.055) ** 2,
                lambda x: 0.656 - 0.022 * ((abs(x) - 0.789) / 0.056) ** 2,
                0.02,
                5,
            )
            self.stripe('a62736', -1, 0.56 * s, 0.735 * s, lambda x: 0.332, lambda x: 0.354, 0.026, 4)
        for col, w, h, z in [(STEEL, 0.965, 0.342, 0.652), (BLACK, 0.934, 0.313, 0.652)]:
            bezel(b, col, (0, 2.36 if col == BLACK else 2.343, z), Y, w, h, 0.091, 0.118, 0.013)
        self.stripe(
            BLACK,
            1,
            -0.829,
            0.829,
            lambda x: 0.274,
            lambda x: 0.302 + 0.126 * max(0, 1 - (x / 0.556) ** 6),
            0.019,
            16,
        )
        # Follow the bumper curve so the valance meets the plate recess.
        patch(
            b,
            INK,
            lambda x, z: self.face(-1, x, z, 0.015),
            -Y,
            interval(-0.83, 0.83, 16),
            [0.209, 0.273, 0.352, 0.415],
        )
        if self.low:
            return
        # Diamond grille lattice, drawn as strips instead of individual holes.
        for f in SIDES:
            for i in range(-13, 14):
                x = i * 0.037
                z = 0.13 * min(1, max(0, (0.475 - abs(x)) / 0.143))
                if z < 0.008:
                    continue
                a, c = max(-0.436, x - z * 0.84), min(0.436, x + z * 0.84)
                b.add(
                    '3a424b',
                    [
                        (u, 2.364, 0.654 + (u - x) * 1.166 * f + v)
                        for u, v in [(a, -0.003), (a, 0.003), (c, 0.003), (c, -0.003)]
                    ],
                    Y,
                )
        bezel(b, INK, (0, 2.397, 0.654), Y, 0.126, 0.264, 0.073, 0.045, 0.009)
        glass_eye(b, (0, 2.401, 0.694), Y, 0.034)
        b.box(BLUE, (0, 2.403, 0.627), (0.066, 0.008, 0.01))
        lettering(b, 'JAGUAR', (0, 2.351, 0.855), 0.007, RIM, Y)
        bezel(b, INK, (0, -2.359, 0.505), -Y, 0.576, 0.205, 0.067, 0.034)
        self.registration(-1, 0.51)
        bezel(b, WHITE, (0, -2.399, 0.87), -Y, 0.174, 0.238, 0.115, 0.041, 0.017)
        bezel(b, EDGE, (0, -2.405, 0.901), -Y, 0.127, 0.078, 0.028, 0.027)
        glass_eye(b, (0, -2.414, 0.904), -Y, 0.026)
        trim(
            b,
            STEEL,
            [
                self.face(-1, x, 0.2 + 0.073 * max(0, 1 - (x / 0.65) ** 4), 0.035)
                for x in interval(-0.705, 0.705, 16)
            ],
            0.02,
        )
        trim(
            b, INK, [self.face(1, x, 0.22 + 0.017 * x * x, 0.011) for x in interval(-0.804, 0.804, 18)], 0.016
        )
        trim(
            b,
            SEAM,
            [self.face(-1, x, 0.703 - 0.034 * x * x, 0.014) for x in interval(-0.667, 0.667, 18)],
            0.004,
        )
        word(b, SEAM, lambda u, v: self.face(-1, u + 0.466, 0.79 + v, 0.012), -Y, 0.038)

    def shuttle(self):
        b = self.b
        # Black light mask over the short nose and its upturned DRL corners.
        for s in SIDES:
            trim(b, INK, [self.face(1, x, 0.861, 0.012) for x in interval(0.008 * s, 0.808 * s, 8)], 0.015)

        def bonnet(x, t):
            y = linear(2.09, 1.655, t)
            w, h, r = spline(self.data, y)
            p = self.crown(x / (w - 0.013), y)
            return p + Z * 0.014

        patch(
            b, GLASS, bonnet, Z, interval(-0.832, 0.832, 16), [0, 0.48, 1] if self.low else interval(0, 1, 8)
        )

        def fascia(x, u):
            return self.face(1, x, 0.843, 0.013).lerp(bonnet(x, 0), u)

        patch(b, INK, fascia, Y, interval(-0.832, 0.832, 16), [0, 1])
        if not self.low:
            # A dark glass bridge from the front light mask to the windshield.
            patch(
                b,
                GLASS,
                lambda u, t: self.crown(u, t) + Z * 0.008,
                Z,
                interval(-0.926, 0.926, 10),
                interval(1.571, 1.702, 3),
            )
        for s in SIDES:

            def lamp(x, t):
                return bonnet(s * x, t) + Z * 0.014

            patch(b, INK, lamp, Z, interval(0.333, 0.816, 6), [0.056, 0.335, 0.621])
            trim(
                b,
                ICE,
                [
                    lamp(x, t) + Z * 0.01
                    for x, t in [
                        (0.39, 0.178),
                        (0.39, 0.462),
                        (0.421, 0.521),
                        (0.543, 0.537),
                        (0.643, 0.537),
                        (0.746, 0.527),
                        (0.765, 0.484),
                        (0.765, 0.195),
                    ]
                ],
                0.013,
            )
            if not self.low:
                for x in [0.478, 0.681]:
                    p = lamp(x, 0.325) + Z * 0.026
                    spin(b, GLINT, p, V((0, 0.62, 0.785)), [(0.046, 0), (0.036, 0.018)], 12)
                    spin(b, ICE, p, V((0, 0.62, 0.785)), [(0.031, 0.018), (0.003, 0.023)], 12)
                trim(b, AMBER, [lamp(x, 0.163) + Z * 0.023 for x in interval(0.53, 0.714, 4)], 0.009)
        self.stripe(
            INK,
            1,
            -0.664,
            0.664,
            lambda x: 0.266 + 0.025 * (x / 0.665) ** 10,
            lambda x: 0.406 - 0.034 * (x / 0.665) ** 10,
            0.018,
            16,
        )
        self.stripe(
            INK,
            -1,
            -0.79,
            0.79,
            lambda x: 0.896 + 0.074 * (x / 0.79) ** 10,
            lambda x: 1.207 - 0.076 * (x / 0.79) ** 6,
            0.012,
            24,
        )
        for s in SIDES:
            self.stripe(
                BRAKE,
                -1,
                s * 0.164,
                s * 0.756,
                lambda x: 1.089 - 0.041 * (x / 0.754) ** 15,
                lambda x: 1.112 - 0.032 * (x / 0.754) ** 15,
                0.04,
            )
            if not self.low:
                trim(b, AMBER, [self.face(-1, s * x, 1.057, 0.046) for x in interval(0.492, 0.692, 5)], 0.008)
        if self.low:
            return
        bezel(b, INK, (0, 2.37, 0.707), Y, 0.142, 0.267, 0.088, 0.065, 0.019)
        glass_eye(b, (0, 2.378, 0.752), Y, 0.042)
        glass_eye(b, (0, 2.378, 0.659), Y, 0.032)
        self.registration(1, 0.466)
        self.registration(-1, 0.413)
        for s in SIDES:
            for x in [0.29, 0.466]:
                trim(b, COAL, [self.face(1, s * x, z, 0.022) for z in [0.269, 0.398]], 0.012)
        # Liftgate surround, black upright backlight and silver diffuser.
        trim(
            b,
            SEAM,
            [self.face(-1, x, 0.64 + 0.212 * (x / 0.741) ** 6, 0.013) for x in interval(-0.74, 0.74, 16)],
            0.005,
        )
        trim(
            b,
            STEEL,
            [self.face(-1, x, 0.291 + 0.008 * x * x, 0.02) for x in interval(-0.763, 0.763, 14)],
            0.019,
        )
        bezel(b, BLACK, (0, -2.36, 0.838), -Y, 0.083, 0.151, 0.094, 0.034)
        glass_eye(b, (0, -2.368, 0.858), -Y, 0.023)
        lettering(b, 'ZEEKR', (0, -2.361, 1.101), 0.006, STEEL, -Y)

    def build(self):
        self.shell()
        self.canopy()
        if not self.low:
            self.doors()
        self.pods()
        if self.van:
            self.shuttle()
        else:
            self.jaguar()


if __name__ == '__main__':
    models = ['ipace', 'ojai']
    for name in models:
        start()
        Coach(name, False).build()
        save(name)
    start()
    for name in models:
        Coach(name, True).build()
    save('waymo-low')
