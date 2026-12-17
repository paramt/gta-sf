"""Blender source for the T Third light-rail car and the two portal frames.
Local X is across the rails, Y points forward and Z is elevation in metres.
Run /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/dogpatch.py
"""

import sys
from math import cos, sin, tau, pi
from pathlib import Path
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from northmesh import begin, detail, face, box, placement, lathe, rod, save

begin(["LRV", "Portal", "Planet"], "Dogpatch transit and waterfront")
iron, charcoal, silver, trim = "364049", "171d24", "c9cfd1", "eaeeeb"
red = "c5242e"
glass = ("24323c", 1)
lamp = ("fff4cd", 2)
tail = ("f63013", 2)
gold = ("ffb331", 2)


def beam(p, q, w, col):
    a, b = Vector(p), Vector(q)
    direction = (b - a).normalized()
    u = direction.cross(
        Vector((1, 0, 0) if abs(direction.z) > 0.91 else (0, 0, 1))
    ).normalized() * (w / 2)
    v = direction.cross(u)
    offsets = [u + v, -u + v, -u - v, u - v]
    for j in range(4):
        k, l = offsets[j - 1], offsets[j]
        face([a + k, a + l, b + l, b + k], col)


# Two high-floor articulated halves, bogies recessed behind wheel skirts.
def end():
    box(0, 5.27, 2.58, 9.7, 0.56, 3.21, silver)
    box(0, 5.29, 2.62, 9.73, 0.42, 0.76, charcoal)
    box(0, 5.26, 2.62, 9.68, 1.27, 2.84, charcoal)
    box(0, 5.31, 2.65, 9.65, 1.17, 1.34, red)
    box(0, 5.33, 2.622, 9.68, 2.78, 2.89, red)
    box(0, 5.33, 2.53, 9.7, 3.21, 3.38, charcoal)
    for side in (-1, 1):
        for t, width in [
            (1.21, 1.36),
            (2.7, 1.44),
            (5.85, 1.68),
            (7.62, 1.69),
            (9.32, 1.44),
        ]:
            box(side * 1.316, t, 0.055, width, 1.51, 2.662, glass)
            box(side * 1.348, t, 0.022, width, 2.41, 2.44, iron)
        for t in [4.2, 9.27]:
            box(side * 1.316, t, 0.088, 1.58, 0.836, 2.996, charcoal)
            for k in (-1, 1):
                x = side * 1.371
                box(x, t + k * 0.372, 0.055, 0.714, 0.866, 2.951, red)
                box(side * 1.408, t + k * 0.372, 0.028, 0.59, 1.43, 2.741, glass)
                box(side * 1.411, t + k * 0.055, 0.028, 0.033, 0.919, 2.691, iron)
            box(side * 1.423, t, 0.023, 1.452, 0.881, 0.939, "fff19c")
            box(side * 1.42, t - 0.53, 0.063, 0.04, 1.251, 1.381, lamp)
        box(side * 1.35, 6.47, 0.026, 0.51, 0.903, 1.123, red)
        for k in range(4):
            box(
                side * 1.34, 1.4, 0.02, 1.75, 0.848 + 0.065 * k, 0.875 + 0.065 * k, iron
            )
        for t in [1.16, 6.86, 8.61]:
            with placement(side * 1.02, t, 0):
                for j in range(12):

                    def rim(i, u):
                        return (
                            u,
                            0.332 * cos(tau * i / 12),
                            0.39 + 0.332 * sin(tau * i / 12),
                        )

                    face(
                        [
                            rim(j, -0.128),
                            rim(j, 0.128),
                            rim(j + 1, 0.128),
                            rim(j + 1, -0.128),
                        ],
                        iron,
                    )
        box(side * 0.879, 7.52, 0.3, 2.86, 0.33, 0.57, iron)
    for y in [1.86, 4.46, 8.4]:
        box(0, y, 1.98, 2.12, 3.26, 3.61, "91999d")
        for i in range(13):
            box(0, y - 0.879 + 0.143 * i, 1.76, 0.059, 3.61, 3.69, iron)
    # Faceted nose in horizontal bands. The outside pillars wrap into the side.
    profile = [
        (0.32, 0.9, 11.23, iron),
        (0.68, 1.19, 11.64, silver),
        (0.84, 1.28, 11.72, red),
        (1.31, 1.31, 11.68, red),
        (1.43, 1.31, 11.65, charcoal),
        (2.763, 1.29, 11.379, glass),
        (3.106, 1.23, 11.26, charcoal),
        (3.307, 1.18, 11.186, silver),
        (3.358, 1.06, 10.98, trim),
    ]

    def hoop(w, d, z):
        return [
            (sx * w, 10.1 + (d - 10.1) * t, z)
            for sx, t in [
                (1, 0),
                (0.986, 0.713),
                (0.871, 0.919),
                (0.687, 0.99),
                (0, 1),
                (-0.687, 0.99),
                (-0.871, 0.919),
                (-0.986, 0.713),
                (-1, 0),
            ]
        ]

    last = None
    for z, w, d, col in profile:
        path = hoop(w, d, z)
        if last:
            for i in range(8):
                c = charcoal if col == glass and i in [1, 6] else col
                face([last[i], last[i + 1], path[i + 1], path[i]], c)
        last = path
    face(path, iron)
    for s in [-1, 1]:
        beam((s * 0.82, 11.697, 1.413), (s * 0.254, 11.512, 2.31), 0.027, charcoal)
        beam((s * 0.66, 11.513, 2.189), (s * 0.111, 11.477, 2.43), 0.032, iron)
        box(s * 0.841, 11.69, 0.419, 0.119, 0.813, 1.14, charcoal)
        for k in (0.721, 0.896):
            box(s * k, 11.766, 0.114, 0.044, 0.919, 1.081, lamp if k < 0.8 else tail)
        box(s * 1.322, 10.8, 0.112, 0.26, 1.69, 1.812, iron)
        box(s * 1.413, 10.92, 0.107, 0.196, 1.58, 1.988, charcoal)
    box(0, 11.411, 1.68, 0.108, 2.764, 3.087, charcoal)
    # Destination matrix, with individual illuminated strokes.
    glyph = {
        "T": [7, 2, 2, 2, 2],
        "H": [5, 5, 7, 5, 5],
        "I": [7, 2, 2, 2, 7],
        "R": [6, 5, 6, 5, 5],
        "D": [6, 5, 5, 5, 6],
        " ": [0] * 5,
    }
    for j, ch in enumerate("T THIRD"):
        for row, bits in enumerate(glyph[ch]):
            for k in range(3):
                if bits & (4 >> k):
                    x = (13 - 4 * j - k) * 0.051
                    box(
                        x,
                        11.476,
                        0.043,
                        0.014,
                        2.999 - row * 0.041,
                        3.033 - row * 0.041,
                        gold,
                    )
    box(0, 11.687, 0.374, 0.24, 0.207, 0.411, iron)
    box(0, 11.663, 0.89, 0.106, 0.545, 0.638, charcoal)


for angle in [0, pi]:
    with placement(0, 0, angle):
        end()
for j in range(13):
    width = 2.49 + 0.085 * (j % 2)
    box(0, (j - 6) * 0.075, width, 0.075, 0.58, 3.26, iron if j % 2 else charcoal)
# Single-arm pantograph reaching the contact wire.
for k in [-1, 1]:
    beam((k * 0.409, -2.72, 3.694), (k * 0.246, -4.19, 4.885), 0.084, red)
    beam((k * 0.246, -4.19, 4.885), (k * 0.394, -2.45, 5.928), 0.056, iron)
    beam((k * 0.235, -2.55, 3.676), (k * 0.211, -3.751, 4.93), 0.042, iron)
beam((-0.824, -2.45, 5.938), (0.824, -2.45, 5.938), 0.071, charcoal)
for k in [-1, 1]:
    beam((k * 0.824, -2.45, 5.938), (k * 1.02, -2.45, 5.734), 0.046, charcoal)

# Surviving open frameworks at Slip 4. Riveted shoes, battered corner
# uprights, gussets, horizontal ties and a guard rail around the head.
with detail("Portal"):
    pale, shade, rust = "c0c1ba", "706e63", "9a6649"
    stages = [
        (0, 5.16),
        (1.11, 5.16),
        (7.19, 4.34),
        (12.32, 4.01),
        (17.49, 3.738),
        (22.49, 3.497),
        (24.28, 3.497),
    ]
    for i in range(4):
        with placement(0, 0, pi * i / 2):
            for j in range(len(stages) - 1):
                lo, r = stages[j]
                hi, t = stages[j + 1]
                beam((r, r, lo), (t, t, hi), 0.619 if j <= 1 else 0.436, pale)
                beam(
                    (r - 0.267, r - 0.267, lo), (t - 0.267, t - 0.267, hi), 0.211, shade
                )
                for q in range(3):
                    z = lo + (hi - lo) * (q + 0.5) / 3
                    x = r + (t - r) * (q + 0.5) / 3
                    box(
                        x, x, 0.67, 0.67, z - 0.042, z + 0.042, rust if q == 1 else pale
                    )
                if j >= 1:
                    box(0, t, t * 2 + 0.27, 0.4, hi - 0.27, hi + 0.18, pale)
                    box(
                        0, t + 0.176, t * 2 + 0.53, 0.176, hi - 0.302, hi - 0.208, shade
                    )
                    for s in (-1, 1):
                        beam(
                            (s * t, t, hi - 0.31),
                            (-s * r, r, lo + 0.21) if j > 1 else (s * r, r, lo + 0.21),
                            0.183,
                            pale,
                        )
                        if j == 1:
                            beam(
                                (s * (t - 2.24), t, hi - 0.18),
                                (s * 4.54, 4.54, 4.41),
                                0.298,
                                pale,
                            )
                        face(
                            [
                                (s * t, t + 0.219, hi - 0.054),
                                (s * (t - 1.13), t + 0.219, hi - 0.054),
                                (s * t, t + 0.25, hi - 1.01),
                            ],
                            shade,
                        )
            box(5.16, 5.16, 1.36, 1.36, -1.28, 0.77, shade)
            box(5.16, 5.16, 1.199, 1.199, 0.773, 1.279, pale)
            for k in [-1, 1]:
                for m in range(7):
                    box(
                        5.16 + k * 0.417,
                        5.81,
                        0.078,
                        0.057,
                        0.21 + m * 0.125,
                        0.281 + m * 0.125,
                        rust,
                    )
            for h in [24.52, 25.02, 25.5]:
                box(0, 4.29, 8.56, 0.074, h, h + 0.076, iron)
            for k in range(10):
                rod(-4.21 + k * 0.938, 4.29, 24.3, 25.56, 0.04, pale)
            box(0, 4.129, 8.8, 0.647, 23.785, 24.351, pale)
    box(0, 0, 8.34, 8.34, 24.17, 24.49, shade)
    lathe(
        0,
        0,
        [
            (24.3, 3.5, pale),
            (24.71, 3.5, pale),
            (24.83, 3.27, rust),
            (25.176, 3.27, pale),
        ],
        32,
    )
    for x in [3.07, 3.49]:
        beam((x, -4.334, 7.12), (x, -3.338, 24.36), 0.062, iron)
    for i in range(60):
        box(
            3.28,
            -4.33 + i * 0.0166,
            0.474,
            0.061,
            7.14 + i * 0.285,
            7.194 + i * 0.285,
            iron,
        )

with detail("Planet"):
    # Ringed blue globe at the end of the 20th Street platform.
    lathe(
        0,
        0,
        [
            (
                0.429 * sin(-pi / 2 + pi * i / 14),
                max(0.003, 0.429 * cos(-pi / 2 + pi * i / 14)),
                "476483" if i % 2 else "7396b4",
            )
            for i in range(15)
        ],
        22,
    )
    for r in [0.62, 0.93, 1.19]:

        def pos(i):
            return (
                r * cos(i * tau / 44),
                r * sin(i * tau / 44),
                r * 0.19 * cos(i * tau / 44),
            )

        for j in range(44):
            beam(pos(j), pos(j + 1), 0.041, "718b80")

save(Path(__file__).resolve().parents[1] / "public/models/dogpatch.glb")
