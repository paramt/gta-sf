"""Washington Square site furniture, sculpture and botanical studies.
Run with Blender -b --factory-startup -P tools/northpark.py.
Models face local -Y, metres. Palettes include ambient crevice shading.
References for scale and layout: San Francisco Planning case 2018-003700COA,
https://www.tclf.org/landscapes/washington-square-ca and the city survey.
"""

from math import cos, sin, pi, tau
from pathlib import Path
import sys

import bmesh
from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parent))
from architecture import Geometry, Plane, ROOT, bpy, mat, tint

UP = V((0, 0, 1))
IRON = "263b34"
RIM = "586357"
PATINA = "455245"
GOLD = "ad8759"


def ray(a):
    return V((cos(a), sin(a), 0))


def smooth(obj):
    """Share normals over rounded forms without merging per-corner UVs or colors."""
    data = bmesh.new()
    data.from_mesh(obj.data)
    bmesh.ops.remove_doubles(data, verts=list(data.verts), dist=1e-6)
    for f in data.faces:
        f.smooth = True
    data.to_mesh(obj.data)
    data.free()
    obj.data.update()


class Study(Geometry):
    def loft(self, rows, n=10):
        """Connect offset elliptical sections, ordered bottom to top."""
        prev = None
        for x, y, z, rx, ry, tone in rows:
            points = [(x + rx * cos(i * tau / n), y + ry * sin(i * tau / n), z) for i in range(n)]
            if prev:
                for i in range(n):
                    self.add([prev[i - 1], prev[i], points[i], points[i - 1]], base, tone)
            else:
                self.add(points[::-1], tone)
            prev, base = points, tone
        self.add(points, tone)

    def lathe(self, x, y, profile, n=12, stretch=1):
        """Profile entries describe height, radius and the color at each ring."""
        prev = None
        for z, r, c in profile:
            points = [(x + r * cos(i * tau / n), y + r * stretch * sin(i * tau / n), z) for i in range(n)]
            if prev:
                for i in range(n):
                    self.add([prev[i - 1], prev[i], points[i], points[i - 1]], tone, c)
            prev, tone = points, c
        self.add(points, c)

    def sphere(self, c, p, r, d=None, h=None, n=8, m=5):
        x, y, z = p
        self.lathe(
            x,
            y,
            [
                (z + (h or r) * sin(a), r * cos(a), tint(c, 0.82 + 0.18 * sin(a)))
                for a in [(i / m - 0.5) * 3.08 for i in range(m + 1)]
            ],
            n,
            (d or r) / r,
        )

    def rod(self, p, q, r, c, w=None, n=7):
        p, q = V(p), V(q)
        t = (q - p).normalized()
        u = t.orthogonal().normalized()
        v = t.cross(u)
        ring = [u * cos(i * tau / n) + v * sin(i * tau / n) for i in range(n)]
        for i, j in zip(ring, ring[1:] + ring[:1]):
            self.add([p + i * r, p + j * r, q + j * (w or r), q + i * (w or r)], tint(c, 0.76), c)
        self.add([q + i * (w or r) for i in ring], c)


def lantern():
    g = Study("SquarePost")
    g.lathe(
        0,
        0,
        [
            (-0.22, 0.19, IRON),
            (0.045, 0.19, RIM),
            (0.12, 0.177, IRON),
            (0.135, 0.178, RIM),
            (0.17, 0.128, IRON),
            (0.57, 0.107, RIM),
            (0.61, 0.123, IRON),
            (0.646, 0.122, GOLD),
            (0.698, 0.076, IRON),
            (3.21, 0.049, RIM),
            (3.24, 0.077, IRON),
            (3.27, 0.071, GOLD),
            (3.29, 0.066, IRON),
            (3.35, 0.136, RIM),
            (3.385, 0.139, IRON),
        ],
        10,
    )
    g.lathe(
        0,
        0,
        [
            (3.865, 0.109, RIM),
            (3.905, 0.105, IRON),
            (3.968, 0.045, RIM),
            (3.984, 0.038, GOLD),
            (4.046, 0.014, IRON),
        ],
        10,
    )
    for i in range(5):
        d = ray(i * tau / 5)
        g.rod(0.137 * d + UP * 0.17, 0.108 * d + UP * 0.57, 0.013, RIM, 0.009, 4)
    g.finish()
    g = Study("SquareOpal")
    g.lathe(
        0,
        0,
        [
            (3.371, 0.092, "9a8661"),
            (3.435, 0.138, "efd69a"),
            (3.585, 0.197, "fffbdc"),
            (3.694, 0.196, "fffad0"),
            (3.797, 0.165, "e5cf9b"),
            (3.882, 0.085, "c6ba8e"),
        ],
        14,
    )
    g.finish()


def bench():
    g = Study("SquareBench")
    p = Plane(g)
    for s in [-1, 1]:
        x = s * 0.773
        for k in [-1, 1]:
            g.rod((x, k * 0.21, -0.128), (x, k * 0.14, 0.414), 0.033, IRON, n=6)
        p.box(x, -0.265, 0.345, 0.058, 0.496, 0.068, IRON, RIM)
        g.rod((x, 0.18, 0.314), (x, 0.276, 0.878), 0.035, IRON, n=6)
        g.rod((x, -0.164, 0.39), (x, -0.16, 0.61), 0.022, IRON, n=6)
        p.box(x, -0.203, 0.595, 0.079, 0.444, 0.038, IRON, RIM)
    # Slats with a narrow top bevel. Width of one bench is six feet.
    for i in range(9):
        c = tint("3e634c", 0.86 + g.rand.random() * 0.22)
        if i < 5:
            p.box(0, -0.255 + i * 0.092, 0.403, 1.92, 0.082, 0.042, tint(c, 0.7), c)
        else:
            y = 0.171 + (i - 5) * 0.016
            z = 0.495 + (i - 5) * 0.101
            p.box(0, y, z, 1.92, 0.047, 0.092, tint(c, 0.76), c)
            for x in (-0.773, 0.773):
                p.panel(x, y - 0.002, z + 0.035, 0.015, 0.017, "999991")
    p.box(0, 0.194, 0.721, 0.247, 0.009, 0.063, "be9c69")
    g.finish()


def monument():
    g = Study("SquareFountain")
    # Broad circular granite steps, octagonal pedestal, projecting drinking bowls.
    g.lathe(0, 0, [(-0.19, 1.94, "77716a"), (0.101, 1.94, "bcb4a5"), (0.127, 1.91, "ddd7c5")], 32)
    g.lathe(0, 0, [(0.12, 1.57, "74695d"), (0.263, 1.57, "b7ae99"), (0.288, 1.52, "ded2bd")], 32)
    g.lathe(
        0,
        0,
        [
            (0.28, 1.1, "8a8173"),
            (0.437, 1.1, "d4c8b0"),
            (0.487, 0.94, "ab9d8b"),
            (0.516, 0.905, "928774"),
            (0.58, 0.926, "e6d9c0"),
            (0.683, 0.826, "a48f79"),
            (1.646, 0.782, "bcae93"),
            (1.676, 0.848, "e0cfb2"),
            (1.767, 0.77, "827567"),
            (1.842, 0.68, "e0d1b2"),
            (2.572, 0.642, "c4b297"),
            (2.635, 0.755, "ecdbbb"),
            (2.689, 0.772, "b9ae9b"),
            (2.796, 0.748, "e8dabe"),
            (2.814, 0.51, "555248"),
        ],
        8,
    )
    for d in [(1, 0), (0, 1), (-1, 0), (0, -1)]:
        x, y = d
        g.lathe(
            x * 0.866,
            y * 0.866,
            [
                (0.731, 0.102, "877764"),
                (0.963, 0.337, "c7b092"),
                (0.996, 0.347, "e4cfaa"),
                (1.039, 0.347, "ae9b84"),
                (1.041, 0.32, "655742"),
            ],
            12,
        )
        g.sphere(PATINA, (x * 0.801, y * 0.801, 1.353), 0.124, h=0.153)
        g.rod((x * 0.78, y * 0.78, 1.31), (x * 0.961, y * 0.961, 1.32), 0.034, GOLD)
    # A weathered bronze in a long frock coat. A tablet under one arm.
    dark = "343f3c"
    for s in [-1, 1]:
        x = 0.139 * s
        y = -0.129 * s
        g.sphere(dark, (x, y - 0.073, 2.901), 0.108, 0.212, 0.096)
        g.rod((x, y, 2.927), (x * 0.97, y + 0.012, 3.47), 0.065, PATINA, 0.101, 9)
        g.rod((x * 0.97, y + 0.012, 3.403), (x * 0.73, 0, 3.969), 0.112, dark, 0.131, 10)
    g.lathe(
        0,
        0.058,
        [
            (3.36, 0.344, dark),
            (3.574, 0.336, PATINA),
            (3.989, 0.254, "39483f"),
            (4.258, 0.306, PATINA),
            (4.353, 0.26, "627161"),
            (4.396, 0.127, PATINA),
        ],
        16,
        0.71,
    )
    for i in range(16):
        d = ray(i * tau / 16)
        if d.y < -0.75:
            continue
        g.rod(
            (d.x * 0.324, 0.052 + d.y * 0.236, 3.381 + 0.031 * (i % 2)),
            (d.x * 0.239, 0.055 + d.y * 0.166, 3.988),
            0.032,
            PATINA,
            0.017,
            5,
        )
    for i in range(8):
        g.sphere("797963", (0.049, -0.145, 4.311 - i * 0.066), 0.017, n=5, m=3)
    for s in [-1, 1]:
        g.rod((s * 0.224, 0, 4.264), (s * 0.346, 0.011, 3.949), 0.105, dark, 0.085)
        g.rod((s * 0.346, 0.011, 3.949), (s * 0.235, -0.256, 3.939 - s * 0.144), 0.082, PATINA, 0.069)
        g.sphere("647259", (s * 0.218, -0.293, 3.919 - s * 0.15), 0.071, 0.074, 0.094)
    Plane(g).box(0.258, -0.28, 3.724, 0.245, 0.074, 0.342, "566656", PATINA)
    g.rod((0, 0, 4.311), (0, -0.04, 4.6), 0.103, PATINA)
    g.sphere("657360", (0, -0.055, 4.566), 0.139, 0.132, 0.179, 14, 9)
    g.sphere(PATINA, (0, 0.016, 4.524), 0.161, 0.11, 0.186, 12, 7)
    for s in [-1, 1]:
        for j in range(5):
            g.sphere(
                "536353",
                (s * (0.121 + j * 0.006), -0.033 + j * 0.014, 4.575 - 0.048 * j),
                0.046,
                0.075,
                0.061,
                6,
                4,
            )
        g.sphere("37423d", (s * 0.054, -0.175, 4.589), 0.026, 0.013, 0.012, 6, 3)
    g.rod((0, -0.167, 4.59), (0, -0.218, 4.545), 0.018, "697665", 0.026)
    g.finish()


def garden():
    # Agapanthus, daisies and golden poppies above arching strappy leaves.
    for j, name in enumerate(["Lilies", "Poppies", "Daisies"]):
        g = Study(name)
        rand = g.rand
        for i in range(8):
            anchor = ray(i * 2.4) * (0.48 * (i / 7) ** 0.5)
            for k in range(12):
                v = ray(k * 2.4 + i)
                normal = UP.cross(v) * rand.uniform(0.013, 0.037)
                h = rand.uniform(0.18, 0.45)
                mid = anchor + v * rand.uniform(0.046, 0.142) + UP * h * 0.77
                tip = anchor + v * rand.uniform(0.135, 0.34) + UP * h * rand.uniform(0.51, 1.19)
                color = rand.choice(["586d3b", "819450", "427759", "62854a", "77894d"])
                g.add(
                    [anchor - normal - UP * 0.03, anchor + normal - UP * 0.03, mid + normal, mid - normal],
                    "29371e",
                    color,
                )
                g.add([mid - normal, mid + normal, tip], color, "9aa65e")
            for k in range([2, 5, 4][j]):
                v = ray(4.12 * k + i)
                tip = anchor + v * rand.uniform(0.031, 0.182) + UP * rand.uniform(0.31, 0.62)
                w = UP.cross(v) * 0.006
                g.add([anchor - w, anchor + w, tip + w, tip - w], "414e2a", "89a054")
                tone = rand.choice(
                    [["7e79df", "5865d0", "a3a6fc"], ["fcae13", "ff8914", "ffd140"], ["fff3e0", "fffcda"]][
                        j
                    ]
                )
                if j == 0:
                    for l in range(17):
                        u = ray(l * 2.4) * 0.078
                        top = tip + u * (l / 17) ** 0.5 + UP * 0.122 * (1 - l / 17) ** 0.5
                        w = UP.cross(u) * 0.33
                        g.add([tip, top - w, top + w], "37489c", tone)
                else:
                    for l in range(6):
                        u = ray(l * tau / 6) * rand.uniform(0.033, 0.052)
                        top = tip + u + UP * rand.uniform(0.021, 0.058) * (1 if j == 1 else 0.35)
                        w = UP.cross(u) * rand.uniform(0.38, 0.76)
                        g.add([tip, top - w, top + w], "da7f12", tone)
        g.finish()


def picnic():
    g = Study("MarketBasket")
    # Woven lunch basket with baguette and an apple.
    g.lathe(
        0,
        0,
        [
            (0, 0.176, "764722"),
            (0.15, 0.228, "d4945a"),
            (0.173, 0.235, "734527"),
            (0.19, 0.236, "d8a971"),
            (0.192, 0.214, "56392b"),
        ],
        14,
        0.695,
    )
    for i in range(13):
        u = ray(i * tau / 13)
        g.rod((u.x * 0.172, u.y * 0.116, 0.024), (u.x * 0.231, u.y * 0.162, 0.172), 0.008, "cea161", n=4)
    prev = None
    for i in range(10):
        a = i * pi / 9
        p = (0, 0.151 * cos(a), 0.189 + 0.197 * sin(a))
        if prev:
            g.rod(prev, p, 0.012, "ad7e4b", n=5)
        prev = p
    g.rod((-0.082, 0, 0.18), (-0.297, 0.01, 0.481), 0.048, "dfa554", 0.036)
    g.sphere("d64022", (0.116, -0.038, 0.206), 0.058)
    g.sphere("94ad43", (0.047, 0.074, 0.201), 0.052)
    g.finish()


def gull():
    g = Study("BayGull")
    g.sphere("f2f2ec", (0, 0, 0), 0.076, 0.231, 0.069)
    g.sphere("fffefd", (0, -0.206, 0.046), 0.055, 0.07, 0.057)
    g.rod((0, -0.253, 0.041), (0, -0.349, 0.031), 0.019, "e29b35", 0.008, 5)
    for s in [-1, 1]:

        def pt(a, b, c):
            return (a * s, b, c)

        elbow = pt(0.293, -0.04, 0.136)
        elbow2 = pt(0.341, 0.131, 0.104)
        g.add([pt(0.02, -0.119, 0), elbow, elbow2, pt(0.016, 0.14, 0)], "dde3e1", "b4babb")
        g.add([elbow, pt(0.507, 0.076, 0.11), pt(0.498, 0.18, 0.092), elbow2], "c5ced6")
        for i in range(4):
            g.add(
                [
                    pt(0.47, 0.052 + i * 0.03, 0.114),
                    pt(0.71 - i * 0.034, 0.146 + i * 0.04, 0.079),
                    pt(0.49, 0.107 + i * 0.03, 0.09),
                ],
                "293643",
            )
    g.add([(-0.05, 0.096, 0), (0.047, 0.096, 0), (0.118, 0.309, 0.009), (-0.11, 0.309, 0.009)], "ededeb")
    g.finish()


def sign():
    g = Study("SquareSign")
    g.lathe(
        0,
        0,
        [
            (-0.12, 0.115, IRON),
            (0.27, 0.111, RIM),
            (0.31, 0.073, IRON),
            (2.31, 0.051, RIM),
            (2.34, 0.071, GOLD),
            (2.39, 0.052, IRON),
        ],
        10,
    )
    g.sphere(RIM, (0, 0, 2.397), 0.063)
    p = Plane(g)
    p.box(0, -0.07, 1.414, 2.43, 0.14, 0.9, "163b34", "235b48")
    p.box(0, -0.091, 2.301, 2.48, 0.182, 0.045, IRON, RIM)
    p.box(0, -0.084, 1.406, 2.46, 0.168, 0.046, IRON, RIM)
    g.finish()


def poplar():
    """Tall, columnar tree in the fountain ring, using the shared leaf atlas."""
    g = Study("SquarePoplar")
    rng = g.rand

    def leader(points, radii, n, shade):
        prev = None
        for k, (origin, radius) in enumerate(zip(points, radii)):
            row = [
                origin + ray(tau * i / n + 0.12 * k) * radius * rng.uniform(0.89, 1.09) for i in range(n)
            ]
            if prev:
                bottom, top = (0.014, 0.235) if k % 2 else (0.235, 0.014)
                for i in range(n):
                    g.add(
                        [prev[i - 1], prev[i], row[i], row[i - 1]],
                        tint("ede8d9", shade),
                    )
                    u = 0.09 + 0.803 * i / n
                    g.uv[-4:] = [(u, bottom), (u + 0.803 / n, bottom), (u + 0.803 / n, top), (u, top)]
            prev = row

    spine = [
        UP * z + ray(z * 0.3) * (0.02 * z)
        for z in [-0.22, 0.05, 0.25, 0.7, 1.55, 2.2, 3.5, 5.1, 7.7, 9.1, 11.6, 13.2, 15.1, 16.8]
    ]
    leader(
        spine,
        [0.48, 0.41, 0.33, 0.26, 0.242, 0.221, 0.195, 0.172, 0.159, 0.139, 0.124, 0.098, 0.066, 0.022],
        11,
        1,
    )
    for i in range(7):
        root = ray(i * 2.4) * rng.uniform(0.52, 0.8)
        leader([root - UP * 0.134, root * 0.58 + UP * 0.081, spine[3]], [0.053, 0.145, 0.137], 5, 0.85)
    for i in range(84):
        s = i / 84
        a = i * 2.4
        d = ray(a)
        h = 1.81 + 13.72 * s
        start = UP * h + ray(h * 0.3) * (0.02 * h)
        reach = rng.uniform(0.72, 1.38) * (1 - s**3 * 0.66)
        end = start + d * reach + UP * rng.uniform(1.41, 2.22)
        elbow = start.lerp(end, 0.44) + d * 0.2
        leader([start, elbow, end], [0.085, 0.046, 0.012], 5, 0.98)
        for k in range(7):
            f = rng.uniform(0.42, 1.11)
            p = elbow.lerp(end, f)
            direction = ray(a + k * 2.4)
            q = p + direction * rng.uniform(0.33, 0.821) + UP * rng.uniform(-0.33, 1.34)
            w = UP.cross(direction) * rng.uniform(0.293, 0.511)
            tone = rng.choice(["E4F5B2", "C7EDB1", "BBDCA8", "A5E6CD", "F2FFD0"])
            g.add([p - w, p + w, q + w, q - w], tint(tone, 0.57 + 0.21 * s), tint(tone, 0.86 + 0.22 * s))
            u = 0.25 * rng.randrange(4)
            g.uv[-4:] = [(u + 0.004, 0.258), (u + 0.246, 0.258), (u + 0.246, 0.988), (u + 0.004, 0.988)]
    smooth(g.finish())


def retriever():
    """A dog on the lawn, rump to +Y. The tail pivots over the hip."""
    g = Study("SquareDog")
    coat = "dca15c"
    white = "ffdfab"
    dark = "bf7631"
    g.sphere(coat, (0, 0.031, 0.456), 0.143, 0.379, 0.177, 16, 9)
    g.loft(
        [
            (0, -0.152, 0.317, 0.082, 0.103, dark),
            (0, -0.188, 0.405, 0.146, 0.158, coat),
            (0, -0.194, 0.49, 0.15, 0.166, coat),
            (0, -0.242, 0.565, 0.137, 0.16, coat),
            (0, -0.304, 0.63, 0.123, 0.144, coat),
            (0, -0.342, 0.714, 0.098, 0.104, coat),
        ],
        14,
    )
    g.sphere(white, (0, -0.273, 0.479), 0.105, 0.108, 0.148)
    g.rod((0, -0.292, 0.624), (0, -0.334, 0.666), 0.142, "286b80", 0.134, 14)
    g.sphere("f6ce77", (0, -0.421, 0.559), 0.025, 0.008, 0.025)
    g.sphere(coat, (0, -0.399, 0.726), 0.125, 0.149, 0.134, 14, 10)
    g.sphere(white, (0, -0.528, 0.699), 0.083, 0.12, 0.055)
    g.sphere("251d18", (0, -0.628, 0.724), 0.045, 0.026, 0.028)
    g.sphere("3f2119", (0, -0.52, 0.662), 0.071, 0.092, 0.029)
    g.sphere("ec8280", (0, -0.581, 0.632), 0.035, 0.035, 0.049)
    for s in [-1, 1]:
        g.sphere("241e19", (s * 0.064, -0.515, 0.766), 0.017)
        g.sphere("f9f8ef", (s * 0.065, -0.53, 0.772), 0.0045, n=5, m=3)
        g.loft(
            [
                (s * 0.134, -0.319, 0.609, 0.014, 0.023, "88451d"),
                (s * 0.141, -0.329, 0.626, 0.029, 0.062, "9e5120"),
                (s * 0.139, -0.342, 0.721, 0.04, 0.089, dark),
                (s * 0.118, -0.369, 0.803, 0.039, 0.069, dark),
                (s * 0.101, -0.376, 0.822, 0.022, 0.039, coat),
            ]
        )
        for y in [-0.197 + s * 0.043, 0.247 - s * 0.035]:
            rear = y > 0
            g.loft(
                [
                    (s * 0.104, y, 0.042, 0.03, 0.03, white),
                    (s * 0.105, y + 0.005, 0.079, 0.028, 0.032, "edbb7b"),
                    (s * 0.105, y + (0.061 if rear else 0.012), 0.172, 0.032, 0.036, "c28945"),
                    (s * 0.104, y + (0.079 if rear else 0.014), 0.202, 0.035, 0.043, coat),
                    (s * 0.101, y + (0.016 if rear else 0.021), 0.269, 0.047, 0.055, coat),
                    (s * 0.095, y, 0.339, 0.062, 0.094 if rear else 0.066, coat),
                    (s * 0.077, y, 0.436, 0.078, 0.119 if rear else 0.077, coat),
                    (s * 0.067, y, 0.519, 0.071, 0.092 if rear else 0.07, coat),
                    (s * 0.041, y, 0.573, 0.043, 0.057, coat),
                ]
            )
            g.sphere(white, (s * 0.104, y - 0.018, 0.033), 0.042, 0.064, 0.034)
            for k in range(-1, 2):
                g.sphere(
                    white,
                    (s * 0.104 + k * 0.023, y - 0.071 + 0.009 * abs(k), 0.022),
                    0.017,
                    0.025,
                    0.022,
                    6,
                    4,
                )
    g.loft(
        [
            (0, 0.266, 0.449, 0.052, 0.084, coat),
            (0, 0.38, 0.508, 0.049, 0.096, coat),
            (0, 0.49, 0.531, 0.059, 0.09, coat),
            (0, 0.577, 0.587, 0.052, 0.079, coat),
            (0, 0.624, 0.664, 0.041, 0.048, white),
            (0, 0.678, 0.729, 0.026, 0.042, white),
            (0, 0.715, 0.762, 0.004, 0.009, white),
        ]
    )
    smooth(g.finish())


if __name__ == "__main__":
    mat.use_backface_culling = False
    for make in (bench, lantern, monument, garden, picnic, gull, sign, retriever):
        make()
    for obj in bpy.context.scene.objects:
        obj.data.uv_layers.remove(obj.data.uv_layers[0])
    poplar()
    bpy.ops.export_scene.gltf(
        filepath=str(ROOT / "public/models/northpark.glb"),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_texcoords=True,
        export_animations=False,
        export_yup=True,
        export_cameras=False,
    )
