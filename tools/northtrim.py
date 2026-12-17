"""Shop-house joinery. X spans one 2.5 m bay, Z spans one 3.5 m storey.
The openings align with the procedural rooms in the surveyed street walls.
"""

from math import pi, cos, sin
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from northmesh import begin, detail, box, face, panel, rod, disc, save

begin(["Lintel", "Pediment", "SillRail", "Dentils"], "Enamel")
ivory, buff, shade, dark, steel = "fffaf0", "e9e3d9", "ae9f8b", "443e38", "312e2d"


def course(center, breadth, z, layers):
    for width, projection, height, paint in layers:
        box(center, -0.5 * projection, breadth + width, projection, z, z + height, paint)
        z += height


def hood():
    # Segmental arch with projecting keystone and a stepped extrados.
    for band, depth, inner, outer, col in [
        (0, 0.083, 0.0, 0.228, shade),
        (1, 0.174, 0.074, 0.205, buff),
        (2, 0.22, 0.21, 0.263, ivory),
    ]:
        radius = 1.95
        for i in range(13):
            a = (i / 12 - 0.5) * 0.971

            def arc(r, d):
                return ((radius + r) * sin(a), -d, 1.129 + (radius + r) * cos(a))

            u, v, w = arc(inner, depth), arc(outer, depth), arc(outer, 0.012)
            if i:
                face([prev[0], prev[1], v, u], col)
                face([prev[1], prev[2], w, v], col)
                if band == 1 and i not in [1, 6, 7, 12]:
                    box(u[0], -0.181, 0.011, 0.019, u[2], v[2], shade)
            prev = u, v, w
    face(
        [(-0.095, -0.243, 2.958), (0.095, -0.243, 2.958), (0.14, -0.243, 3.394), (-0.14, -0.243, 3.394)],
        ivory,
    )
    disc(0, -0.251, 3.21, 0.072, shade, 8)
    disc(0, -0.253, 3.21, 0.05, ivory, 8)


for style in ("Lintel", "Pediment"):
    with detail(style):
        for side in [-1, 1]:
            x = 0.861 * side
            box(x, -0.043, 0.151, 0.117, 0.6, 2.914, buff)
            box(x + side * 0.068, -0.113, 0.049, 0.08, 0.6, 2.912, ivory)
            box(x - side * 0.071, -0.09, 0.033, 0.059, 0.662, 2.919, dark)
            box(x, -0.091, 0.219, 0.21, 0.62, 0.79, ivory)
            box(x, -0.089, 0.24, 0.20, 2.744, 2.903, ivory)
            box(x, -0.126, 0.26, 0.28, 2.86, 2.93, buff)
            box(x, -0.104, 0.104, 0.205, 0.302, 0.475, shade)
            box(x, -0.083, 0.165, 0.146, 0.284, 0.451, buff)
        course(
            0,
            1.93,
            0.428,
            [(0.031, 0.144, 0.064, shade), (0.087, 0.18, 0.099, buff), (0.18, 0.274, 0.071, ivory)],
        )
        box(0, -0.068, 0.058, 0.073, 0.61, 2.943, dark)
        box(0, -0.064, 1.66, 0.064, 2.23, 2.298, dark)
        box(0, -0.08, 1.92, 0.155, 2.844, 3.043, buff)
        if style == "Pediment":
            hood()
        else:
            course(
                0,
                1.92,
                2.989,
                [(0.069, 0.209, 0.061, shade), (0.147, 0.243, 0.052, ivory), (0.19, 0.285, 0.048, buff)],
            )
            for i in range(-4, 5):
                box(i * 0.194, -0.16, 0.108, 0.098, 2.914, 2.991, ivory)

with detail("Dentils"):
    course(
        0,
        2.5,
        -0.532,
        [
            (0, 0.234, 0.055, shade),
            (0, 0.17, 0.234, buff),
            (0, 0.183, 0.035, dark),
            (0, 0.287, 0.082, buff),
            (0, 0.397, 0.068, ivory),
            (0, 0.421, 0.091, shade),
            (0, 0.488, 0.092, ivory),
        ],
    )
    for i in range(-4, 5):
        x = i * 0.269
        if abs(i) == 3:
            box(x, -0.13, 0.183, 0.25, -0.607, -0.19, buff)
            box(x, -0.287, 0.157, 0.16, -0.417, -0.172, ivory)
            disc(x, -0.369, -0.308, 0.063, shade, 10)
            disc(x, -0.375, -0.308, 0.031, ivory, 9)
        else:
            box(x, -0.19, 0.112, 0.144, -0.358, -0.241, ivory)

with detail("SillRail"):
    box(0, -0.215, 2.009, 0.475, 0.402, 0.51, steel)
    for sign in [-1, 1]:
        box(0.966 * sign, -0.211, 0.052, 0.46, 1.317, 1.361, steel)
        for j in range(4):
            rod(0.966 * sign, -0.134 * j, 0.46, 1.358, 0.016, steel, 5)
    for k in range(-7, 8):
        x = 0.137 * k
        rod(x, -0.423, 0.51, 1.351, 0.014, steel, 5)
        if k % 2 == 0:
            disc(x, -0.448, 1.168, 0.046, "b98b54", 6)
    for z in [0.55, 1.161, 1.32]:
        box(0, -0.418, 1.988, 0.049, z, z + 0.036, steel)
save(Path(__file__).resolve().parents[1] / "public/models/northtrim.glb")
