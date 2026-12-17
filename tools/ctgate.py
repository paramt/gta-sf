"""Grant Avenue pailou, San Francisco. Local Y points uphill into Chinatown.
Model study of Clayton Lee, Melvin Lee and Joseph Yee's 1970 gateway.
Proportions adapted to the street grid and the grade under each portal.
https://commons.wikimedia.org/wiki/Category:Dragon_Gate,_San_Francisco
https://www.bestofsfchinatown.com/destinations/dragon-gate/
https://en.wikipedia.org/wiki/Dragon_Gate_(San_Francisco)#Design
"""

import sys
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import normal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import northmesh
from northmesh import begin, save, detail, placement, face, box, panel, lathe, rod, trim, disc

out = Path(__file__).resolve().parents[1] / "public/models/ctgate.glb"
begin(["Paifang", "Carpentry", "Clay", "Guardians", "Crest"], "Glazed tiles")


def occlusion():
    """Bake local self-shadow into the mesh colours. The curved tiles and
    carved figures are double-sided. Test both hemispheres to avoid treating
    mirrored faces as if they were inside the solid. Leave silk and gilt
    lettering alone, since they have independent lighting."""
    points, polygons = [], []
    for vertices, faces, _, _ in northmesh.groups.values():
        offset = len(points)
        points.extend(Vector(p) for p in vertices)
        polygons.extend(tuple(offset + i for i in f) for f in faces)
    tree = BVHTree.FromPolygons(points, polygons)
    rays = []
    for j in range(24):
        z = (j + 0.5) / 24
        a = j * 2.39996323
        r = sqrt(1 - z * z)
        rays.append(Vector((r * cos(a), r * sin(a), z)))

    def shadow(p, hemisphere):
        total = 0
        for direction, weight in hemisphere:
            dist = tree.ray_cast(p, direction, 1.25)[3]
            if dist is not None:
                total += weight * (1 - dist * 0.8) / (1 + 2.2 * dist)
        return total / 12

    at = 0
    for verts, faces, colors, styles in northmesh.groups.values():
        for poly in faces:
            if styles[poly[0]] > 3:
                continue
            ps = [points[at + i] for i in poly]
            center = sum(ps, Vector()) / len(ps)
            n = normal(ps)
            samples = [(r if r.dot(n) > 0 else -r, abs(r.dot(n))) for r in rays]
            back = [(-r, w) for r, w in samples]
            for i, v in zip(poly, ps):
                p = v.lerp(center, 0.19)
                shade = min(shadow(p + n * 0.002, samples), shadow(p - n * 0.002, back))
                scale = 1 - 0.51 * shade
                for ch in range(3):
                    colors[4 * i + ch] *= scale
        at += len(verts)


def bead(x, y, z, u, v, h, color, n=8, bands=5, tilt=0):
    """Carved ellipsoid around a tilted axis."""
    for i in range(bands + 1):
        a = i * pi / bands - pi / 2
        ring = []
        for j in range(n):
            b = j * tau / n
            xx, yy, zz = u * cos(a) * cos(b), v * cos(a) * sin(b), h * sin(a)
            ring.append((x + xx, y + yy * cos(tilt) - zz * sin(tilt), z + zz * cos(tilt) + yy * sin(tilt)))
        if i:
            for j in range(n):
                strip = [prev[j - 1], prev[j], ring[j], ring[j - 1]]
                face(strip[1:] if i == 1 else strip[:3] if i == bands else strip, color)
        prev = ring


def curve(points, color, radius, n=6):
    """Rings along the bisectors, with varying diameters at the control points."""
    axis = Vector((0, 1, 0))
    line = list(map(Vector, points))
    for i, p in enumerate(line):
        tangent = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        v = tangent.cross(axis)
        if v.length < 0.001:
            v = tangent.orthogonal()
        v.normalize()
        axis = v.cross(tangent)
        r = radius[i] if isinstance(radius, list) else radius
        ring = [p + r * (axis * cos(j * tau / n) + v * sin(j * tau / n)) for j in range(n)]
        if i:
            for j in range(n):
                face([prev[j - 1], prev[j], ring[j], ring[j - 1]], color)
        prev = ring


# _FINISH controls the shared material. 1 carved stone, 2 ceramic glaze, 3
# gilding, 4 light, 5..11 painted panels, 13 silk. Stone palette grades
# from cool shadow to warm limestone on the projecting lip of each course.
stone = ("aba99d", 1)
pale = ("d2cbb7", 1)
dark = ("656262", 1)
slate = ("858483", 1)
gold = ("e5a638", 3)
amber = ("a45f17", 3)
leaf = ("ffd778", 3)
lamp = ("ffcf63", 4)
jade = ("17705c", 2)
malachite = ("31967c", 2)
green = ("195246", 2)
ink = "152d34"
teal = "156460"
red = "a02c23"
wine = "632421"
wood = "432320"


def roof(x, z, w, d, height, wing=False):
    """Ruled surfaces between a bowed ridge and sweeping four-corner eaves."""

    def point(u, v, lift=0):
        a = abs(u)
        t = abs(v)
        corner = (0.22 + 0.37 * t**2) * a**5
        h = height * (corner + (1 - t) * (1 - t * 0.55))
        return (x + w * u * (0.936 + 0.064 * t), d * v * (1 + 0.09 * a**4), z + h + lift)

    def row(v, lift):
        return [point(i / 12, v, lift) for i in range(-12, 13)]

    def strip(ra, rb, color):
        for j in range(len(ra) - 1):
            face([ra[j], ra[j + 1], rb[j + 1], rb[j]], color)

    for s in (-1, 1):
        for layer, tint in [(0, green), (-0.20, wood)]:
            for j in range(5):
                strip(row(j * s / 5, layer), row((j + 1) * s / 5, layer), tint)
        for a, b, col in [(0, -0.09, jade), (-0.09, -0.124, gold), (-0.124, -0.20, wine)]:
            strip(row(s, a), row(s, b), col)
        for j in range(10):
            a, b = (j - 5) / 5, (j - 4) / 5
            face([point(s, a), point(s, b), point(s, b, -0.20), point(s, a, -0.20)], wine)

        # Glazed barrel tiles, eave end medallions and shadowed red rafters.
        with detail("Clay"):
            count = 18 if wing else 58
            for j in range(count + 1):
                u = j * 2 / count - 1
                tint = [malachite, jade, ("28846b", 2), ("418f6f", 2)][(j * 7 + j // 3) % 4]
                for k in range(4):
                    a = k * pi / 4
                    b = (k + 1) * pi / 4

                    def roll(angle):
                        return [
                            point(u + cos(angle) * 0.067 / w, s * l / 5, sin(angle) * 0.079 + 0.007)
                            for l in range(6)
                        ]

                    strip(roll(a), roll(b), tint if k in (1, 2) else jade)
                xx, yy, zz = point(u, s, -0.009)
                disc(xx, yy + s * 0.006, zz, 0.077, tint, 8)
                disc(xx, yy + s * 0.014, zz, 0.033, gold, 6)
                if j % 2 == 1:
                    curve([point(u, s * f, -0.206) for f in (0.31, 0.62, 0.98)], red, 0.057, 5)
            for j in range(1, 5 if wing else 7):
                v = s * j / (5 if wing else 7)
                strip(row(v, 0.007), row(v + 0.013, 0.007), ("102d2a", 2))
        # Rounded gable ridges with raised heels at each eave end.
        for t in (-1, 1):
            pts = [point(t * 0.99, s * j / 5, 0.079) for j in range(6)]
            u, v, h = pts[-1]
            pts.extend([(u + t * 0.098, v + s * 0.084, h + 0.075), (u + t * 0.169, v + s * 0.157, h + 0.275)])
            curve(pts, malachite, [0.117] * 6 + [0.076, 0.012], 7)
            curve([(px, py, pz - 0.049) for px, py, pz in pts], gold, 0.022, 4)
            with detail("Carpentry"):
                for j in range(1, 5):
                    px, py, pz = pts[j]
                    bead(px, py, pz + 0.147, 0.066, 0.093, 0.104, gold, 6, 3)
    strip(row(0.064, -0.117), row(0.064, 0.194), jade)
    strip(row(-0.064, -0.117), row(-0.064, 0.194), jade)
    curve(row(0, 0.17), malachite, 0.117 if wing else 0.147, 8)
    for t in (-1, 1):
        curve(row(t * 0.068, 0.037), gold, 0.025, 4)


def pier(x, ground, crown, r):
    """Granite plinth, tapered stone shaft, abacus and a lotus foot."""
    h = ground + 0.47
    for z1, z2, size, col in [
        (-0.60, 0.15, 3.0, dark),
        (0.15, 0.21, 3.03, pale),
        (0.21, 0.39, 2.63, stone),
        (0.39, 0.45, 2.81, slate),
    ]:
        box(x, 0, r * size, r * size, ground + z1, ground + z2, col)
    lathe(
        x,
        0,
        [
            (h - 0.03, r * 1.27, None),
            (h + 0.08, r * 1.31, pale),
            (h + 0.17, r * 1.26, stone),
            (h + 0.31, r * 1.07, slate),
            (h + 0.36, r * 1.15, pale),
            (h + 0.44, r * 1.09, dark),
            (h + 0.45, r, stone),
            (crown - 0.38, r * 0.91, stone),
            (crown - 0.36, r, dark),
            (crown - 0.30, r * 1.07, pale),
            (crown - 0.12, r * 1.22, slate),
            (crown, r * 1.25, stone),
        ],
        16,
    )
    box(x, 0, 2.67 * r, 2.67 * r, crown - 0.08, crown + 0.052, pale)
    with detail("Carpentry"):
        for i in range(16):
            a = i * tau / 16
            px = r * cos(a)
            py = r * sin(a)
            face(
                [
                    (x + px * 1.32, py * 1.32, h + 0.057),
                    (x + r * 1.28 * cos(a + 0.174), r * 1.28 * sin(a + 0.174), h + 0.121),
                    (x + px * 1.138, py * 1.138, h + 0.269),
                    (x + r * 1.28 * cos(a - 0.174), r * 1.28 * sin(a - 0.174), h + 0.121),
                ],
                pale,
            )
        for level in (h + 0.429, crown - 0.29):
            rod(x, 0, level, level + 0.024, r * 1.09, amber, 16)


def rack(x, bottom, s):
    """Stacked corbels under the eave carry a perpendicular set of brackets."""
    with detail("Carpentry"):
        for i in range(3):
            z = bottom + (0.175 * i) * s
            gap = s * (0.589 + i * 0.294)
            width = 0.189 * s
            box(x, 0, width, gap * 2, z, z + 0.178 * s, (teal, red, teal)[i])
            for t in (-1, 1):
                y = gap * t
                box(x, y, width * 2, width, z + 0.022, z + width * 0.82, wine)
                box(x, y + t * width * 0.52, width * 1.44, 0.019, z + width * 0.21, z + width * 0.69, gold)
                box(x, y * 0.75, (0.43 + i * 0.13) * s, width, z + width * 0.73, z + width * 1.34, red)
        for t in (-1, 1):
            for v in (-1, 1):
                curve(
                    [
                        (x, 0.82 * t * s, bottom + 0.241 * s),
                        (x + 0.24 * v * s, 0.919 * t * s, bottom + 0.311 * s),
                        (x + 0.28 * v * s, 1.03 * t * s, bottom + 0.471 * s),
                    ],
                    jade,
                    0.067 * s,
                    4,
                )


def frieze(x, z, w, wing):
    """Rails enclose an ochre tile frieze. The daylight between the brackets
    and the eaves is closed only at the ridge, leaving deep shadow pockets."""
    s = 0.62 if wing else 1
    for a, b, d, col in [
        (0, 0.13, 1, stone),
        (0.13, 0.195, 1.07, pale),
        (0.195, 0.25, 0.827, dark),
        (0.25, 0.297, 0.84, amber),
        (0.297, 1.28, 0.70, wine),
        (1.28, 1.334, 0.84, gold),
        (1.334, 1.54, 0.95, teal),
        (1.54, 2.25, 0.70, wood),
        (2.012, 2.17, 2.61, red),
        (2.15, 2.257, 2.82, wine),
    ]:
        box(x, 0, w * (1.008 if d > 1 else 1), d * s, z + a * s, z + b * s, col)
    count = 5 if wing else 13
    for i in range(count):
        xx = x + (i / (count - 1) - 0.5) * (w - 0.58 * s)
        rack(xx, z + 1.50 * s, s)
    # One painted caisson between each pair of beams, also visible from
    # beneath the gate in the driver's seat.
    span = w / count
    for i in range(count):
        left = x - w / 2 + span * i
        right = left + span
        face(
            [
                (u, v * s, z - 0.006)
                for u, v in [(left, 0.409), (right, 0.409), (right, -0.409), (left, -0.409)]
            ],
            ("ffffff", 11),
        )
    with detail("Carpentry"):
        for t in (-1, 1):
            for shift in (0.256, 1.293, 1.461):
                box(x, 0.489 * t * s, w, 0.036, z + shift * s, z + (shift + 0.037) * s, gold)
            box(x, 0.434 * t * s, w, 0.059 * s, z - 0.059, z + 0.011, red)
            box(x, 0.465 * t * s, w, 0.022 * s, z - 0.029, z - 0.004, gold)
        for i in range(count + 1):
            xx = x + (i / count - 0.5) * w
            # The inner wing joint sits inside the round stone shaft.
            # Trim the end grain here to avoid showing through its face.
            length = 0.8 if wing and abs(xx) < 5 else 1.04
            box(xx, 0, 0.061 * s, length * s, z - 0.078, z + 0.01, wine)
            box(xx, 0, 0.041 * s, 0.849 * s, z - 0.087, z - 0.075, amber)
    width = 2.15 if wing else 4.18
    for side in (0, pi):
        with placement(x, 0, side):
            if not wing:
                for j in (-1, 1):
                    # Ochre flower tiles on each side of the calligraphy.
                    panel(j * 3.616, -0.36, 2.96, z + 0.304, z + 1.267, ("ffffff", 8))
                    with detail("Carpentry"):
                        for k in range(9):
                            box(j * (2.175 + 0.366 * k), -0.387, 0.033, 0.073, z + 0.299, z + 1.281, amber)
                        for k in (0.337, 1.239):
                            box(j * 3.652, -0.391, 3.019, 0.074, z + k - 0.032, z + k + 0.032, gold)
                        # Cloud-shaped pierced spandrel under each end.
                        X = 4.83 * j
                        box(X, -0.189, 1.26, 0.533, z - 0.181, z, slate)
                        box(X, -0.192, 1.36, 0.584, z - 0.134, z - 0.073, pale)
                        for k in (0, 1, 2):
                            a, h = X - j * (0.519 + k * 0.362), z - (0.579 - k * 0.163)
                            curve(
                                [
                                    (a + j * 0.195, -0.271, z - 0.044),
                                    (a + j * 0.21, -0.271, h + 0.08),
                                    (a, -0.279, h),
                                    (a - j * 0.18, -0.271, h + 0.049),
                                    (a - j * 0.2, -0.271, z),
                                ],
                                stone,
                                0.061,
                                6,
                            )
                            trim(a, -0.291, h + 0.196, 0.082, 0.152, gold, 12, tau)
                        curve(
                            [
                                (X - j * q, -0.248, z - e)
                                for q, e in [
                                    (0.1, 1.153),
                                    (0.38, 0.784),
                                    (0.657, 0.675),
                                    (1.04, 0.498),
                                    (1.49, 0.341),
                                    (1.797, 0.061),
                                ]
                            ],
                            slate,
                            0.098,
                        )
                        curve(
                            [
                                (X - j * q, -0.346, z - e)
                                for q, e in [
                                    (0.1, 1.153),
                                    (0.38, 0.784),
                                    (0.657, 0.675),
                                    (1.04, 0.498),
                                    (1.49, 0.341),
                                    (1.797, 0.061),
                                ]
                            ],
                            pale,
                            0.037,
                        )
            else:
                for j in (-1, 1):
                    panel(j * 1.354, -0.244, 0.518, z + 0.186, z + 0.78, ("ffffff", 9))
            panel(0, -0.482 * s, w, z + 1.337 * s, z + 1.525 * s, ("ffffff", 10))
            # Heavy bronze frame with a second gilt reveal and four corner bosses.
            box(0, -0.535 * s, width + 0.19 * s, 0.38 * s, z + 0.131 * s, z + 1.466 * s, ink)
            for j in (-1, 1):
                box(
                    0,
                    -0.72 * s,
                    width + 0.201 * s,
                    0.115 * s,
                    z + (0.756 + j * 0.625) * s,
                    z + (0.842 + j * 0.625) * s,
                    gold,
                )
                box(
                    j * (width * 0.5 + 0.048 * s),
                    -0.718 * s,
                    0.092 * s,
                    0.116 * s,
                    z + 0.162 * s,
                    z + 1.438 * s,
                    amber,
                )
                with detail("Carpentry"):
                    for k in (-1, 1):
                        disc(
                            j * (width * 0.5 + 0.036 * s),
                            -0.783 * s,
                            z + (0.80 + k * 0.618) * s,
                            0.065 * s,
                            leaf,
                            8,
                        )
            kind = 5 if not wing else 6 if x < 0 else 7
            panel(0, -0.735 * s, width, z + 0.216 * s, z + 1.379 * s, ("ffffff", kind))


def guardian(x, ground, side):
    """A pair in the south forecourt. The western lion's right forepaw
    rests on the carved ball, the eastern lion holds a smaller cub."""
    platform = ground + 0.913
    for lo, hi, size, col in [
        (-0.55, 0.158, 1.062, dark),
        (0.158, 0.208, 1.085, pale),
        (0.208, 0.259, 1.037, stone),
        (0.259, 0.723, 0.928, slate),
        (0.723, 0.794, 1.004, stone),
        (0.794, 0.845, 1.088, pale),
        (0.845, 0.913, 1.038, stone),
    ]:
        box(x, -1.116, size, size * 1.223, ground + lo, ground + hi, col)
    with detail("Carpentry"):
        for j in range(4):
            with placement(x, -1.116, pi * j / 2):
                y = -0.467 if j % 2 else -0.571
                panel(0, y, 0.801, ground + 0.308, ground + 0.676, dark)
                panel(0, y - 0.005, 0.756, ground + 0.337, ground + 0.649, slate)
                trim(0, y - 0.017, ground + 0.492, 0.098, 0.145, pale, 12, tau, dy=-0.021)
                disc(0, y - 0.021, ground + 0.492, 0.078, stone, 8)
                for k in (-1, 1):
                    face(
                        [
                            (k * u, y - 0.013, ground + z)
                            for u, z in [(0.143, 0.493), (0.241, 0.577), (0.339, 0.493), (0.241, 0.411)]
                        ],
                        pale,
                    )

    with detail("Guardians"), placement(x, -1.092, -0.18 * side):

        def ball(u, v, z, w, d, h, shade=stone, n=8, bands=5, tilt=0):
            bead(u, v, platform + z, w, d, h, shade, n, bands, tilt)

        def line(path, shade, r, n=5):
            curve([(xx, yy, zz + platform) for xx, yy, zz in path], shade, r, n)

        # Seated body and raised forequarters.
        ball(0, 0.092, 0.534, 0.312, 0.329, 0.532, stone, 12, 6, 0.307)
        ball(0, 0.01, 0.791, 0.347, 0.315, 0.311, slate, 10, 6)
        for j in (-1, 1):
            ball(j * 0.243, 0.172, 0.289, 0.171, 0.255, 0.285, stone, 9, 5, -0.549)
            ball(j * 0.287, 0.064, 0.067, 0.12, 0.219, 0.078)
            raise_paw = 0.26 if j == side else 0
            line(
                [
                    (j * 0.197, -0.047, 0.808),
                    (j * 0.257, -0.089, 0.622),
                    (j * 0.219, -0.149, 0.439 + raise_paw * 0.36),
                    (j * 0.213, -0.308, 0.12 + raise_paw),
                ],
                stone,
                [0.162, 0.14, 0.106, 0.08],
                8,
            )
            ball(j * 0.221, -0.362, 0.086 + raise_paw, 0.128, 0.151, 0.101, pale, 8, 4)
            for k in (-1, 0, 1):
                u = j * 0.218 + k * 0.072
                ball(u, -0.45, 0.063 + raise_paw, 0.045, 0.084, 0.075, stone, 6, 4)
                line(
                    [
                        (u, -0.516, 0.071 + raise_paw),
                        (u, -0.542, 0.032 + raise_paw),
                        (u, -0.535, 0.003 + raise_paw),
                    ],
                    pale,
                    [0.024, 0.022, 0.004],
                    4,
                )
            # A scalloped lock of fur at the wrist.
            for k in (-1, 1):
                line(
                    [
                        (j * 0.23, -0.3, 0.29 + raise_paw * 0.62),
                        (j * 0.23 + k * 0.073, -0.37, 0.19 + raise_paw * 0.87),
                        (j * 0.23 + k * 0.094, -0.34, 0.146 + raise_paw),
                    ],
                    stone,
                    [0.038, 0.036, 0.014],
                )
        # Pearl set in a filigree cage or cub under the opposite forepaw.
        if side < 0:
            ball(-0.231, -0.352, 0.153, 0.164, 0.164, 0.164, slate, 12, 7)
            for i in range(5):
                a = tau * i / 5
                line(
                    [
                        (
                            -0.231 + 0.165 * cos(a) * sin(j * pi / 8),
                            -0.352 + 0.165 * sin(a) * sin(j * pi / 8),
                            0.153 + 0.165 * cos(j * pi / 8),
                        )
                        for j in range(9)
                    ],
                    pale,
                    0.011,
                    4,
                )
            trim(-0.231, -0.493, platform + 0.153, 0.052, 0.099, pale, 10, tau, dy=-0.027)
            disc(-0.231, -0.518, platform + 0.153, 0.055, dark, 10)
        else:
            ball(0.183, -0.33, 0.138, 0.173, 0.154, 0.141, slate)
            ball(0.311, -0.479, 0.162, 0.126, 0.117, 0.128, stone)
            for j in (-1, 1):
                ball(0.311 + j * 0.08, -0.473, 0.258, 0.045, 0.039, 0.061, pale, 5, 3)
                ball(0.311 + j * 0.043, -0.584, 0.186, 0.021, 0.017, 0.025, dark, 5, 3)
                ball(0.309 + j * 0.098, -0.463, 0.047, 0.056, 0.081, 0.051, pale, 5, 3)
            ball(0.311, -0.584, 0.131, 0.064, 0.041, 0.045, pale, 6, 4)
        # Curved tail with a plume, collar and stone bell.
        line(
            [
                (0, 0.311, 0.18),
                (0.178, 0.427, 0.237),
                (0.201, 0.456, 0.52),
                (0.07, 0.461, 0.63),
                (-0.063, 0.457, 0.527),
                (-0.141, 0.387, 0.563),
            ],
            slate,
            [0.06, 0.052, 0.045, 0.067, 0.098, 0.04],
        )
        line(
            [
                (0.358 * cos(a * pi / 8), -0.024 + 0.33 * sin(a * pi / 8), 0.78 + 0.086 * sin(a * pi / 8))
                for a in range(17)
            ],
            pale,
            0.031,
        )
        ball(0, -0.358, 0.609, 0.078, 0.069, 0.09, slate, 8, 5)
        trim(0, -0.416, platform + 0.609, 0.044, 0.062, pale, 9, tau)
        # Wide-mouthed mask with coiled mane, tusks and double brows.
        ball(0, -0.039, 1.081, 0.387, 0.342, 0.347, slate, 12, 7)
        ball(0, -0.205, 1.109, 0.318, 0.288, 0.309, stone, 10, 6)
        for i in range(15):
            a = 2.4 * pi / 2 * i / 14 - 0.1 * pi
            u, v = 0.356 * cos(a), 1.065 + 0.34 * sin(a)
            ball(u, -0.113, v, 0.108, 0.131, 0.106, stone, 7, 4)
            trim(u, -0.229, platform + v, 0.036, 0.077, pale, 8, tau, dy=-0.023)
            ball(u * 0.93, 0.08, v - 0.028, 0.115, 0.129, 0.123, slate, 6, 4)
        ball(0, -0.421, 0.928, 0.194, 0.116, 0.114, dark, 9, 5)
        ball(0, -0.471, 0.862, 0.166, 0.102, 0.049, pale)
        # Forehead knot and folds, closed around the central brow.
        trim(0, -0.426, platform + 1.314, 0.025, 0.059, pale, 12, tau, dy=-0.026)
        ball(0, -0.425, 1.31, 0.027, 0.038, 0.035, stone, 6, 4)
        for j in (-1, 1):
            ball(0.296 * j, -0.194, 1.283, 0.082, 0.06, 0.131, pale)
            ball(0.206 * j, -0.316, 0.965, 0.129, 0.123, 0.176, pale)
            ball(0.141 * j, -0.419, 1.187, 0.108, 0.059, 0.092, dark)
            ball(0.141 * j, -0.457, 1.186, 0.071, 0.054, 0.069, stone, 9, 6)
            ball(0.133 * j, -0.501, 1.185, 0.032, 0.019, 0.036, slate, 8, 4)
            trim(0.141 * j, -0.465, platform + 1.187, 0.063, 0.088, pale, 14, tau, dy=-0.025)
            line(
                [
                    (j * 0.027, -0.491, 1.208),
                    (j * 0.104, -0.495, 1.257),
                    (j * 0.218, -0.45, 1.288),
                    (j * 0.266, -0.38, 1.331),
                    (j * 0.22, -0.351, 1.346),
                    (j * 0.171, -0.389, 1.322),
                ],
                pale,
                [0.024, 0.046, 0.052, 0.038, 0.031, 0.008],
            )
            ball(0.104 * j, -0.461, 1.036, 0.13, 0.106, 0.071, pale)
            line(
                [(0.129 * j, -0.542, 1.046), (0.135 * j, -0.549, 0.974), (0.118 * j, -0.543, 0.916)],
                pale,
                [0.034, 0.023, 0.004],
            )
            for i in (0, 1):
                ball(j * (0.028 + i * 0.045), -0.532, 0.991, 0.024, 0.021, 0.031, stone, 6, 4)
            # The side whiskers curl back into the mane.
            for i in range(3):
                line(
                    [
                        (j * 0.121, -0.529, 1.061 - i * 0.045),
                        (j * 0.184, -0.495, 1.026 - i * 0.059),
                        (j * 0.266, -0.432, 1.024 - i * 0.053),
                        (j * 0.306, -0.404, 1.065 - i * 0.048),
                        (j * 0.281, -0.416, 1.076 - i * 0.049),
                    ],
                    stone,
                    [0.037, 0.033, 0.027, 0.019, 0.007],
                )
            ball(j * 0.055, -0.575, 1.091, 0.033, 0.026, 0.021, dark, 6, 4)
        ball(0, -0.531, 1.097, 0.113, 0.064, 0.065, slate)
        for i in (-1, 0, 1):
            line(
                [(i * 0.058, -0.449, 0.877), (i * 0.068, -0.426, 0.776), (i * 0.073, -0.463, 0.731)],
                stone,
                [0.041, 0.036, 0.005],
            )


def fish(x, h, s, m):
    """Chiwen ridge ornaments with split, curling tails."""

    def p(a, b, c):
        return x + a * s * m, b * m, h + c * m

    with detail("Crest"):
        curve(
            [
                p(a, 0, c)
                for a, c in [(-0.22, 0.12), (-0.061, 0.185), (0.132, 0.342), (0.145, 0.549), (0.094, 0.626)]
            ],
            malachite,
            [q * m for q in [0.076, 0.203, 0.162, 0.106, 0.072]],
            9,
        )
        for i in (-1, 1):
            a = 0.085 + i * 0.189
            face(
                [
                    p(0.128, -0.04, 0.473),
                    p(a, -0.021, 0.679),
                    p(a - 0.126, 0, 0.902),
                    p(0.036, -0.035, 0.719),
                ],
                gold,
            )
            curve(
                [p(0.127, i * 0.126, 0.142), p(0.291, i * 0.166, 0.17), p(0.366, i * 0.218, 0.341)],
                gold,
                [0.106 * m, 0.075 * m, 0.018 * m],
            )
            bead(*p(-0.138, 0.172 * i, 0.273), 0.053 * m, 0.039 * m, 0.061 * m, leaf, 6, 3)
            bead(*p(-0.149, 0.201 * i, 0.269), 0.029 * m, 0.023 * m, 0.033 * m, jade, 6, 3)
        for i in range(6):
            u = 0.297 + 0.044 * sin(i / 2)
            face(
                [
                    p(u - 0.094, 0, 0.289 + i * 0.047),
                    p(u + 0.13, 0, 0.371 + i * 0.082),
                    p(u - 0.117, 0, 0.352 + i * 0.047),
                ],
                gold if i % 2 else amber,
            )
        bead(*p(-0.24, 0, 0.153), m * 0.049, m * 0.183, m * 0.084, gold, 8, 4)


def dragon(side, h):
    """Two opposing dragons clambering up the ridge towards a flaming pearl."""

    def p(x, y, z):
        return (x * side, y, h + z)

    with detail("Crest"):
        # Serpentine back, a gold belly and crests following the silhouette.
        def arch(t):
            return 0.447 - t * 0.113 + 0.208 * cos(4 * pi * t)

        spine = [p(1.197 + 3.271 * (i / 36), 0, arch(i / 36)) for i in range(37)]
        radii = [0.156 - 0.128 * (i / 36) ** 3 for i in range(37)]
        curve(spine, malachite, radii, 10)
        for j in (-1, 1):
            curve(
                [(x, y + j * 0.71 * r, z - 0.653 * r) for (x, y, z), r in zip(spine, radii)],
                gold,
                [r * 0.294 for r in radii],
                5,
            )
        for i in range(len(spine) - 1):
            x, y, z = spine[i]
            a, b, c = spine[i + 1]
            r = radii[i]
            face(
                [
                    (x, y, z + 0.664 * r),
                    (a, b, c + r * 0.821),
                    (a + side * 0.122, b, c + (2.04 if i % 2 else 1.61) * r),
                ],
                gold if i % 2 else leaf,
            )
            if i % 2 == 0:
                for j in (-1, 1):
                    curve(
                        [
                            (x, y + j * r * 0.875, z - r * 0.303),
                            (x + side * 0.043, y + j * r * 1.021, z + r * 0.064),
                            (x + side * 0.03, y + j * r * 0.651, z + r * 0.727),
                        ],
                        gold,
                        0.013,
                        4,
                    )
        # Fanned flame tip caps the tail.
        for i in (-1, 0, 1):
            curve(
                [
                    p(4.322, 0, 0.487),
                    p(4.481, 0, 0.529 + i * 0.048),
                    p(4.621, 0, 0.503 + i * 0.098),
                    p(4.757, 0, 0.584 + i * 0.116),
                ],
                gold if i else jade,
                [0.026, 0.043, 0.039, 0.004],
                6,
            )
        # Bent limbs wrap around the ridge with three toes on each paw.
        for i in (2, 19):
            x, _, z = spine[i]
            for j in (-1, 1):
                offset = side * (0.083 if i == 2 else -0.172) * j
                angle = side if i == 2 else -side
                ankle = x - 0.111 * angle + offset
                curve(
                    [
                        (x, j * 0.047, z),
                        (x + 0.139 * angle, j * 0.132, z - 0.075),
                        (x + 0.218 * angle + offset * 0.5, j * 0.163, z - 0.204),
                        (x + 0.085 * angle + offset, j * 0.193, z - 0.301),
                        (ankle, j * 0.146, h + 0.169),
                        (ankle - 0.022 * angle, j * 0.099, h + 0.054),
                    ],
                    jade,
                    [0.085, 0.089, 0.072, 0.062, 0.054, 0.041],
                    7,
                )
                bead(ankle - 0.02 * angle, j * 0.101, h + 0.097, 0.069, 0.067, 0.052, gold, 7, 4)
                for k in (-1, 0, 1):
                    curve(
                        [
                            (ankle - 0.02 * angle, j * 0.123, h + 0.089),
                            (ankle - 0.063 * angle + k * 0.041, j * 0.178, h + 0.038),
                            (ankle - 0.067 * angle + k * 0.046, j * 0.141, h - 0.05),
                        ],
                        leaf,
                        [0.024, 0.021, 0.005],
                        4,
                    )
        # Jaw, crest, horns, double whiskers and eyes.
        bead(*p(1.027, 0, 0.668), 0.286, 0.195, 0.226, jade, 10, 6)
        bead(*p(0.807, 0, 0.613), 0.231, 0.153, 0.102, malachite)
        bead(*p(0.835, 0, 0.411), 0.214, 0.127, 0.05, gold)
        bead(*p(0.925, 0, 0.507), 0.135, 0.111, 0.113, red)
        curve(
            [p(0.943, 0, 0.547), p(0.751, 0, 0.454), p(0.652, 0, 0.473), p(0.601, 0, 0.533)],
            red,
            [0.076, 0.04, 0.025, 0.009],
            5,
        )
        for j in (-1, 1):
            bead(*p(0.944, 0.156 * j, 0.712), 0.074, 0.066, 0.081, leaf)
            bead(*p(0.92, 0.207 * j, 0.707), 0.036, 0.025, 0.037, ink, 6, 4)
            bead(*p(0.654, 0.071 * j, 0.685), 0.057, 0.051, 0.048, gold, 7, 4)
            bead(*p(0.633, 0.112 * j, 0.686), 0.024, 0.016, 0.021, ink, 6, 3)
            for i in range(2):
                curve(
                    [
                        p(x, j * y, z + i * 0.056)
                        for x, y, z in [
                            (0.814, 0.156, 0.713),
                            (0.936, 0.211, 0.774),
                            (1.056, 0.196, 0.852),
                            (1.157, 0.179, 0.857),
                            (1.233, 0.168, 0.935),
                        ]
                    ],
                    gold if not i else malachite,
                    [0.012, 0.029, 0.048, 0.037, 0.008],
                    6,
                )
            curve(
                [
                    p(x, j * y, z)
                    for x, y, z in [
                        (1.034, 0.08, 0.777),
                        (1.091, 0.136, 0.921),
                        (1.296, 0.203, 1.053),
                        (1.359, 0.264, 1.237),
                    ]
                ],
                gold,
                [0.062, 0.047, 0.034, 0.009],
            )
            curve([p(1.204, 0.177 * j, 0.982), p(1.18, 0.192 * j, 1.183)], leaf, [0.035, 0.006])
            for i in range(4):
                curve(
                    [
                        p(1.013, j * 0.107, 0.596 + i * 0.057),
                        p(1.176, j * 0.169, 0.563 + i * 0.094),
                        p(1.451, j * 0.149, 0.643 + i * 0.102),
                    ],
                    gold if i % 2 else amber,
                    [0.088, 0.058, 0.004],
                    5,
                )
            curve(
                [
                    p(0.687, 0.131 * j, 0.607),
                    p(0.614, 0.198 * j, 0.523),
                    p(0.654, 0.209 * j, 0.391),
                    p(0.717, 0.223 * j, 0.31),
                    p(0.973, 0.214 * j, 0.223),
                    p(1.083, 0.184 * j, 0.15),
                    p(1.031, 0.159 * j, 0.085),
                    p(0.963, 0.142 * j, 0.108),
                ],
                leaf,
                [0.026, 0.022, 0.021, 0.018, 0.014, 0.011, 0.009, 0.004],
                5,
            )
            for i in range(3):
                curve(
                    [
                        p(0.711 + i * 0.076, 0.112 * j, 0.593),
                        p(0.733 + i * 0.076, 0.11 * j, 0.457 + i * 0.026),
                    ],
                    pale,
                    [0.026, 0.004],
                    5,
                )


def lantern(x, y, h, m):
    """Festival lamps hang only over the haunches, clear of the lane."""
    starts = {k: len(g[3]) for k, g in northmesh.groups.items()}
    rod(x, y, h + 0.304 * m, h + 0.832 * m, 0.018, amber, 5)
    lathe(
        x,
        y,
        [
            (h - 0.855 * m, 0.038 * m, None),
            (h - 0.516 * m, 0.023 * m, red),
            (h - 0.456 * m, 0.047 * m, gold),
            (h - 0.423 * m, 0.126 * m, red),
            (h - 0.389 * m, 0.142 * m, gold),
            (h - 0.351 * m, 0.132 * m, wood),
            (h - 0.298 * m, 0.154 * m, gold),
            (h - 0.236 * m, 0.249 * m, ("ee4119", 13)),
            (h - 0.127 * m, 0.301 * m, ("fa4722", 13)),
            (h + 0.086 * m, 0.312 * m, ("ff552a", 13)),
            (h + 0.219 * m, 0.27 * m, ("fa4218", 13)),
            (h + 0.318 * m, 0.148 * m, ("ed3014", 13)),
            (h + 0.343 * m, 0.131 * m, gold),
            (h + 0.381 * m, 0.133 * m, wood),
            (h + 0.408 * m, 0.148 * m, gold),
            (h + 0.429 * m, 0.018 * m, wood),
        ],
        16,
    )
    with detail("Carpentry"):
        for j in range(12):
            a = tau * j / 12
            curve(
                [
                    (x + r * cos(a) * m, y + r * sin(a) * m, h + level * m)
                    for level, r in [
                        (-0.304, 0.145),
                        (-0.233, 0.253),
                        (-0.131, 0.304),
                        (0.084, 0.316),
                        (0.219, 0.276),
                        (0.318, 0.152),
                    ]
                ],
                gold if j % 3 == 2 else wine,
                0.008 * m,
                3,
            )
        for j in (-1, 1):
            rod(x + j * 0.028, y, h - 0.826 * m, h - 0.529 * m, 0.008, gold, 4)
    # Include the string, ribs and tassel in the same gentle swing.
    for k, group in northmesh.groups.items():
        styles = group[3]
        for i in range(starts[k], len(styles)):
            styles[i] += 20


frieze(0, 6.126, 10.524, False)
roof(0, 8.428, 6.033, 1.761, 1.041)
bead(0, 0, 10.181, 0.216, 0.208, 0.217, lamp, 16, 10)
rod(0, 0, 9.578, 10.042, 0.046, amber)
for j in range(7):
    a = j * tau / 7
    curve(
        [
            (0.132 * cos(a), 0.132 * sin(a), 9.62),
            (0.253 * cos(a), 0.253 * sin(a), 9.773),
            (0.328 * cos(a), 0.328 * sin(a), 10.012),
            (0.299 * cos(a), 0.299 * sin(a), 10.173),
        ],
        gold,
        [0.095, 0.062, 0.041, 0.008],
    )
for s in (-1, 1):
    pier(4.826 * s, 0.449 if s < 0 else -0.201, 6.116, 0.373)
    base = 0.558 if s < 0 else -0.412
    level = 4.413 if s < 0 else 3.604
    pier(7.75 * s, base, level, 0.289)
    guardian(7.656 * s, base - 0.103, s)
    frieze(6.354 * s, level, 3.366, True)
    roof(6.483 * s, level + 1.463, 1.897, 1.07, 0.576, True)
    fish(8.129 * s, level + 2.193, s, 0.716)
    fish(5.377 * s, 9.776, s, 1.08)
    dragon(s, 9.724)
    for t in (-1, 1):
        lantern(s * 3.564, t * 0.354, 5.611, 0.874)
        lantern(s * 5.542, t * 0.23, level - 0.381, 0.583)

occlusion()
save(out, "Paifang")
