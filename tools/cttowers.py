"""The four corners of Grant and California, San Francisco.

Run with Blender -b --factory-startup --python-exit-code 1 -P tools/cttowers.py.
Local X is east on California, Y north up Grant. Use the game's terrain and
DataSF footprints 7662, 4867 and 2205 for scale and alignment. Height zero
is 30 m above the city datum. Building details combine different eras.

Architectural references for shape and colour (no photo textures)
https://chsa.org/wp-content/uploads/2022/08/CHSA-ChinatownWalkingTourMap.pdf
https://commons.wikimedia.org/wiki/Category:Sing_Chong_Building
https://commons.wikimedia.org/wiki/Category:Old_St._Mary%27s_Cathedral
"""

from math import sin, cos, pi, tau, hypot
from pathlib import Path
from random import Random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from northmesh import begin, save, detail, placement, face, box, panel, lathe, rod, trim, disc, gable

out = Path(__file__).resolve().parents[1] / "public/models/cttowers.glb"
begin(["SingChong", "SingFat", "OldStMary", "Carpentry", "Lettering", "Metalwork", "GrantSkyline"], "Grant")
rng = Random(7662)

# _FINISH is shared with the district shader. A single lettering atlas serves
# the shops, church and clock tower. Separate material channels handle glass,
# painted plaster, glazed roof tiles, fired brick and gold trim.
cream = "f6e2b9"
stone = "bfafa4"
ink = "281d1e"
iron = "28272c"
jade = "286657"
gold = ("edb452", 1)
porcelain = ("338879", 2)
lamp = ("ffcf83", 3)
brick = ("aa5343", 4)
red = "a6231d"
oxide = "6c201b"
tar = "595255"


def shell(points, bottom, top, color):
    for i, (u, v) in enumerate(points):
        x, y = points[i - 1]
        face([(x, y, bottom), (u, v, bottom), (u, v, top), (x, y, top)], color)
    face([(x, y, top) for x, y in points], tar)


def stroke(a, b, y, thickness, color):
    """Thin ornamental band in a facade plane."""
    u, v = b[0] - a[0], b[1] - a[1]
    k = thickness * 0.5 / hypot(u, v)
    face([(x + i * v * k, y, z - i * u * k) for (x, z), i in [(a, 1), (b, 1), (b, -1), (a, -1)]], color)


def sign(x, y, width, bottom, top, row):
    with detail("Lettering"):
        panel(x, y, width, bottom, top, ("ffffff", row + 5))


def trim_box(x, y, w, d, bottom, top, color):
    """Sash with top, face and two side returns."""
    a = x - w * 0.5
    b = x + w * 0.5
    panel(x, y - d, w, bottom, top, color)
    face([(a, y - d, top), (b, y - d, top), (b, y, top), (a, y, top)], color)
    for l, r in [(a, 1), (b, -1)]:
        face([(l, y, bottom), (l, y - d, bottom), (l, y - d, top), (l, y, top)][::r], color)


def dot(x, y, z, r, c, n=8):
    """Double cone jewel, flattened at the poles."""
    lathe(x, y, [(z - r, 0.001, None), (z, r, c), (z + r, 0.001, c)], n)


# Old Saint Mary's, survey 2205. The California entrance is raised above
# a sloping forecourt. On Grant the foundation is exposed down to Sacramento.
# https://sfplanninggis.org/docs/landmarks_and_districts/LM2.pdf
# https://default.sfplanning.org/meetingarchive/planning_dept/sf-planning.org/ftp/files/Commission/HPCPackets/2009.1180TZ.pdf

sand = "e6dccf"
archstone = "a99683"
terracotta = ("793932", 4)
slate = "50535a"
church_glass = ("365580", 13)


def pointed(x, y, base, spring, width, thickness, col, pane):
    """A pair of circular arcs meet at the crown of each lancet."""
    w = width * 0.5
    panel(x, y, width, base, spring, pane)
    for side in (-1, 1):
        panel(x + side * (w + thickness * 0.5), y - 0.022, thickness, base, spring, col)
        for i in range(8):
            # Parametric arc, from the impost up to the central cusp.
            a = i * (pi / 3) / 7
            t = (x + side * w * (2 * cos(a) - 1), y, spring + 2 * w * sin(a))
            r = (t[0] + side * thickness * cos(a), y - 0.056, t[2] + thickness * sin(a))
            if i:
                face([(x, y, spring), p, t][::side], pane)
                face([p, q, r, t][::side], col)
            p, q = t, r


def lancet(x, y, base, spring, width):
    pointed(x, y, base - 0.11, spring, width + 0.18, 0.163, terracotta, ink)
    pointed(x, y - 0.032, base, spring, width, 0.107, archstone, church_glass)
    trim_box(x, y, width + 0.52, 0.27, base - 0.20, base, sand)
    r = width * 0.5
    with detail("Carpentry"):
        for s in (-1, 1):
            trim_box(x + s * (r + 0.062), y, 0.107, 0.16, base, spring, sand)
            a = x + s * r * 0.49
            pointed(a, y - 0.071, base, spring - 0.16, r * 0.90, 0.044, iron, church_glass)
        disc(x, y - 0.089, spring + 0.869 * r, r * 0.32, ("924238", 13), 12)
        trim(x, y - 0.109, spring + 0.869 * r, r * 0.28, r * 0.39, ink, 12, tau)
        for dx in [-0.75 * r, -0.28 * r, 0.28 * r, 0.75 * r]:
            panel(x + dx, y - 0.099, 0.035, base, spring - 0.114, iron)
        panel(x, y - 0.116, 0.108, base, spring + 0.563 * r, iron)
        count = max(2, round((spring - base) * 0.79))
        for i in range(1, count):
            z = base + (spring - base) * i / count
            panel(x, y - 0.123, width, z, z + 0.052, iron)


def pinnacle(x, y, z, h):
    r = h * 0.114
    lathe(
        x,
        y,
        [
            (z, r, None),
            (z + h * 0.59, r, brick),
            (z + h * 0.619, r * 1.17, sand),
            (z + h * 0.644, r, stone),
            (z + h, 0.016, slate),
        ],
        4,
        pi * 0.25,
    )
    with detail("Carpentry"):
        for k in [0.11, 0.47]:
            box(x, y, r * 1.64, r * 1.64, z + k * h, z + k * h + 0.079, archstone)
        dot(x, y, z + h, 0.079, gold, 6)


def doorway(x, y, width, z):
    # Recessed oak doors and nested cut-granite archivolts.
    w = width * 0.5
    spring = z + 1.19 * width
    for i, (a, finish) in enumerate(
        [(0.72, stone), (0.50, sand), (0.32, archstone), (0.18, sand), (0.02, ink)]
    ):
        pointed(
            x, y - 0.089 - 0.037 * i, z, spring, width + a, 0.106, finish, church_glass if i == 4 else ink
        )
    for s in [-1, 1]:
        trim_box(x + s * (w + 0.19), y, 0.52, 0.284, z - 0.03, spring, sand)
        trim_box(x + s * (w + 0.191), y, 0.63, 0.336, spring - 0.16, spring + 0.08, stone)
        panel(x + s * w * 0.465, y - 0.274, 0.89 * w, z, spring - 0.41, "653126")
        with detail("Metalwork"):
            for i in [0, 1]:
                for j in [0, 1, 2]:
                    xx = x + s * w * (0.278 + 0.369 * i)
                    zz = z + 0.14 + j * (spring - z - 0.53) / 3
                    panel(xx, y - 0.297, w * 0.338, zz, zz + (spring - z - 0.53) * 0.282, "2f1713")
                    panel(xx, y - 0.323, w * 0.246, zz + 0.063, zz + (spring - z - 0.53) * 0.268, "884535")
            panel(x + s * 0.107, y - 0.356, 0.062, z + 0.94, z + 1.5, gold)
    panel(x, y - 0.295, width, spring - 0.42, spring - 0.33, stone)
    panel(x, y - 0.305, 0.109, z, spring - 0.42, iron)
    for i in [-2, -1, 0, 1, 2]:
        panel(x + 0.333 * i * w, y - 0.29, 0.061, spring - 0.32, spring + (0.912 - abs(i) * 0.203) * w, sand)
    rose(x, y - 0.286, spring + w * 0.893, w * 0.405)


def stair(x, y, w, level, n):
    for i in range(n):
        top = level - i * 0.16
        box(x, y - 0.286 * i, w, 0.309, top - 0.59, top, stone)
        with detail("Carpentry"):
            panel(x, y - 0.286 * i - 0.163, w, top - 0.039, top, "cdc0b3")
    for side in (-1, 1):
        u = x + side * (w * 0.5 + 0.19)
        for j in [0, 1, 2]:
            top = level + 1.11 - j * 0.16 * n / 3
            box(u, y - 0.286 * n * (j + 0.5) / 3, 0.5, 0.286 * n / 3 + 0.013, -6.5, top, archstone)
            box(u, y - 0.286 * n * (j + 0.5) / 3, 0.66, 0.286 * n / 3 + 0.046, top, top + 0.135, sand)
        # A pair of amber lanterns immediately outside the entrance.
        lathe(
            u,
            y - 0.47,
            [
                (level + 1.2, 0.164, None),
                (level + 1.46, 0.067, iron),
                (level + 1.71, 0.19, iron),
                (level + 2.15, 0.233, lamp),
                (level + 2.168, 0.292, iron),
                (level + 2.36, 0.02, iron),
            ],
            6,
        )


def rose(x, y, z, r):
    disc(x, y, z, r, iron, 30)
    trim(x, y - 0.056, z, r - 0.083, r + 0.087, sand, 30, tau, dy=0.038)
    trim(x, y - 0.075, z, r + 0.092, r + 0.238, archstone, 32, tau, dy=0.049)
    with detail("Carpentry"):
        for j in range(12):
            a = j * pi / 6
            tint = [("bc5038", 13), church_glass, ("659189", 13)][j % 3]
            trim(x, y - 0.084, z, r * 0.22, r * 0.726, tint, 3, 0.417, a - 0.209)
            u, v = x + cos(a) * r * 0.753, z + sin(a) * r * 0.753
            disc(u, y - 0.097, v, r * 0.132, tint, 12)
            if r > 1.5:
                trim(u, y - 0.122, v, r * 0.107, r * 0.129, stone, 12, tau)
                trim(x, y - 0.131, z, r * 0.281, r * 0.828, iron, 1, 0.014, a - 0.007)
                trim(x, y - 0.166, z, r * 0.374, r * 0.428, ("bd8544", 13), 3, 0.329, a - 0.164)
                trim(x, y - 0.15, z, r * 0.552, r * 0.568, sand, 3, 0.457, a - 0.229)
                disc(u, y - 0.18, v, r * 0.049, ("dbba63", 13), 8)
        disc(x, y - 0.117, z, r * 0.195, ("de8f3e", 13), 12)


with detail("OldStMary"):
    # Nave, sacristy and adjoining parish hall.
    box(19.86, 42.37, 21.03, 42.70, -11.62, 14.15, brick)
    box(19.86, 42.37, 21.19, 42.88, -11.62, 1.18, stone)
    box(19.86, 42.37, 21.49, 43.02, 1.15, 1.46, sand)
    box(19.86, 42.37, 21.74, 43.11, 13.67, 14.27, terracotta)
    box(19.86, 42.37, 21.95, 43.14, 14.23, 14.52, stone)
    for x in (8.72, 31.0):
        face([(x, 20.81, 14.51), (x, 63.94, 14.51), (19.86, 63.94, 19.76), (19.86, 20.81, 19.76)], slate)
    for y in [20.93, 63.79]:
        gable(19.86, y, 21.9, 14.21, 19.74, brick)
        with detail("Carpentry"):
            for s in [-1, 1]:
                stroke((19.86, 19.76), (19.86 + s * 11.11, 14.47), y - 0.148, 0.21, sand)
                for j in range(6):
                    panel(
                        19.86 + s * (3.7 + j * 1.085), y - 0.096, 0.453, 14.42, 17.34 - j * 0.461, terracotta
                    )

    # The rectory follows the east side of the irregular survey footprint.
    for a, b, u, v, h in [
        (30.29, 50.26, 40.91, 63.8, 11.7),
        (40.1, 40.51, 48.54, 56.8, 11.51),
        (30.39, 21.58, 34.23, 25.42, 10.3),
    ]:
        x, y = (a + u) / 2, (b + v) / 2
        w, d = u - a, v - b
        box(x, y, w, d, -12, h, brick)
        box(x, y, w + 0.19, d + 0.15, h - 0.23, h + 0.04, sand)
        box(x, y, w + 0.18, d + 0.14, h + 0.04, h + 0.19, slate)
        with detail("Carpentry"):
            for k in range(3):
                for i in range(4):
                    xx = a + w * (k + 0.5) / 3
                    level = i * 3.63 - 2.41
                    panel(xx, b - 0.04, 1.52, level, level + 2.16, archstone)
                    panel(xx, b - 0.05, 1.32, level + 0.09, level + 2.03, ("3f4446", 20 + rng.random()))
                    panel(xx, b - 0.08, 0.063, level, level + 2.12, sand)

    # Buttressed side walls and the rose on Grant.
    for x, a in [(9.33, -pi / 2), (30.39, pi / 2)]:
        with placement(x, 38.19, a):
            for i in range(-2, 3):
                lancet(i * 4.47, -0.016, 2.15, 10.42, 2.24)
                with detail("Carpentry"):
                    panel(i * 4.47, -0.14, 1.33, -0.926, 0.378, ink)
                    for j in range(-2, 3):
                        panel(i * 4.47 + j * 0.26, -0.149, 0.042, -0.93, 0.39, archstone)
            for i in range(-3, 3):
                xx = (i + 0.5) * 4.47
                box(xx, -0.203, 0.734, 0.64, -7.96, 10.91, brick)
                box(xx, -0.348, 0.893, 0.85, -7.96, 1.54, stone)
                for z in [1.54, 7.93, 10.91]:
                    box(xx, -0.359, 0.91, 0.876, z, z + 0.17, sand)
    with placement(6.84, 55.48, -pi / 2):
        box(0, 1.63, 11.15, 3.23, -7.93, 13.89, brick)
        gable(0, -0.01, 11.25, 13.78, 18.34, brick)
        rose(0, -0.039, 9.54, 3.76)
        doorway(0, -0.018, 2.28, -3.188)
        stair(0, -0.124, 2.84, -3.188, 5)
        for s in (-1, 1):
            stroke((0, 18.33), (s * 5.71, 13.81), -0.108, 0.276, sand)
            face(
                [(s * 5.59, -0.08, 13.89), (s * 5.59, 5.76, 13.89), (0, 5.76, 18.35), (0, -0.08, 18.35)],
                slate,
            )
            box(s * 5.15, -0.02, 0.67, 1, -7, 14.17, terracotta)
            pinnacle(s * 5.15, -0.02, 14.17, 2.39)
    with placement(6.94, 23.36, -pi / 2):
        box(0, 1.26, 3.52, 2.46, -4.7, 6.37, brick)
        doorway(0, -0.013, 1.91, -1.25)
        box(0, -0.146, 2.76, 0.467, -2.58, -1.258, stone)
        gable(0, -0.018, 3.61, 6.25, 7.79, terracotta)
        box(0, 1.13, 3.79, 2.92, 6.22, 6.54, stone)

    # South elevation. Three separate stairways descend the cross slope.
    for s in (-1, 1):
        x = 19.86 + s * 7.094
        doorway(x, 20.913, 2.191, -0.31)
        stair(x, 20.66, 3.36, -0.31, 11 if s < 0 else 21)
        for d in [-0.89, 0.89]:
            lancet(x + d, 20.991, 5.21, 12.04, 1.19)
        rose(x, 20.84, 14.196, 0.826)
        u = 19.86 + s * 10.11
        box(u, 20.8, 1.18, 0.92, -5.3, 15.18, brick)
        pinnacle(u, 20.8, 15.18, 3.57)
        with detail("Carpentry"):
            for h in [1.1, 7.7, 12.9, 14.91]:
                box(u, 20.72, 1.37, 1.25, h, h + 0.18, sand)

    x, y = 19.86, 21.04
    box(x, y, 6.74, 6.74, -5.63, 25.71, brick)
    for z, w, h, col in [
        (1.15, 6.91, 0.21, stone),
        (14.32, 6.927, 0.14, terracotta),
        (18.36, 7.053, 0.202, stone),
        (18.73, 7.19, 0.175, sand),
        (23.68, 7.048, 0.211, stone),
        (25.33, 7.36, 0.28, terracotta),
        (25.61, 7.64, 0.18, sand),
        (25.79, 7.14, 0.41, brick),
    ]:
        box(x, y, w, w, z, z + h, col)
    for i in range(4):
        with placement(x, y, i * pi * 0.5):
            # Bell louvers on all four sides.
            for d in (-1.12, 1.12):
                pointed(d, -3.408, 19.48, 21.96, 1.83, 0.133, terracotta, iron)
                with detail("Carpentry"):
                    for k in range(14):
                        zz = 19.56 + k * 0.228
                        panel(d, -3.467, 1.78 - max(0, k - 10) * 0.17, zz, zz + 0.106, "68524c")
            # The side dials fit between the corner pier and nave gable.
            if i != 2:
                a, r = [(0, 1), (-1.35, 0.53), (0, 1), (1.35, 0.53)][i]
                disc(a, -3.413, 15.49, 2.371 * r, iron, 48)
                trim(a, -3.61, 15.49, 2.093 * r, 2.31 * r, sand, 44, tau, dy=0.063)
                trim(a, -3.58, 15.49, 1.951 * r, 2.11 * r, iron, 44, tau, dy=0.044)
                sign(a, -3.618, 4.18 * r, 15.49 - 2.09 * r, 15.49 + 2.09 * r, 7)
            if i == 0:
                box(0, -3.558, 5.23, 0.43, 11.71, 12.96, stone)
                sign(0, -3.781, 5.05, 11.82, 12.85, 6)
                pointed(0, -3.42, 6.49, 9.51, 1.61, 0.143, stone, terracotta)
                box(0, -3.57, 1.92, 0.67, 6.15, 6.53, stone)
                # Marble figure in a pointed niche.
                lathe(
                    0,
                    -3.695,
                    [
                        (6.444, 0.544, None),
                        (6.59, 0.614, sand),
                        (8.318, 0.279, sand),
                        (8.607, 0.411, sand),
                        (8.78, 0.218, sand),
                        (9.059, 0.302, sand),
                        (9.312, 0.141, sand),
                    ],
                    8,
                )
                with detail("Carpentry"):
                    for s in [-1, 1]:
                        stroke((s * 0.34, 9.05), (s * 0.56, 7.35), -3.98, 0.142, cream)
                for s in [-1, 1]:
                    lancet(s * 1.847, -3.397, 6.41, 10.106, 0.783)
            if i in (1, 3):
                lancet(-1.35 if i == 1 else 1.35, -3.397, 6.44, 10.36, 1.322)
            with detail("Carpentry"):
                for j in range(12):
                    panel(-2.26 + j * 0.411, -3.39, 0.21, 24.19, 25.26, terracotta)
    for s in [-1, 1]:
        for t in [-1, 1]:
            u, v = x + s * 3.07, y + t * 3.07
            box(u, v, 0.921, 0.941, -6, 25.94, brick)
            pinnacle(u, v, 25.89, 3.78)
            for z in (1.12, 6.53, 12.44, 18.54, 23.68):
                box(u, v, 1.078, 1.061, z, z + 0.176, sand)
    doorway(x, 17.629, 3.06, -0.21)
    stair(x, 17.46, 6.35, -0.21, 15)
    box(x, y, 0.206, 0.214, 26.17, 29.8, gold)
    box(x, y, 1.95, 0.234, 28.39, 28.63, gold)

# Sing Chong and Sing Fat. Form follows the historical yellow pressed brick,
# tiled pilasters, three ranges of deeply curved eaves and polygonal crown.
# https://repository.arizona.edu/bitstream/handle/10150/555369/AZU_TD_BOX351_YARP_1069.pdf
# https://www.puitak.org/_files/ugd/af33d0_eee00a5179434280924399983a6f04e5.pdf
yellow = ("e8b848", 4)
buff = ("c28f63", 4)
chartreuse = ("78a176", 2)
bottle = ("224e43", 2)
fir = ("275857", 2)
crimson = "c23727"
sun = "fbd36e"
bead = ("ffbc54", 14)


def bright_trim(x, y, z, w):
    # Pin lamps are filtered as a thin ribbon beyond the first block.
    panel(x, y, w, z, z + 0.061, bead)


def eave(r, depth, z, height, inner, col, flare=0.53, count=14):
    """One hip of a concave tile roof in a local frame, facing -Y.

    The two dimensions can differ on the long canopies. Barrel tiles run
    out to the drip edge and the corner ridge sweeps upward independently.
    """

    def spot(u, t, h=0, d=0):
        x = u * (r + t * (inner - r))
        y = -depth + t * (depth - min(inner, depth * 0.61)) - d
        v = (1 - t) ** 2 * (abs(u) ** 3 * 0.74 + abs(u) ** 9 * 0.26)
        return (x, y, z + height * (0.17 * t + 0.83 * t**1.81) + flare * v + h)

    n = 10
    for k in range(n):
        u = k * 2 / n - 1
        v = u + 2 / n
        for j in range(5):
            a, b = j / 5, (j + 1) / 5
            face([spot(u, a), spot(v, a), spot(v, b), spot(u, b)], col)
        for h, H, d, tint in [
            (-0.34, -0.172, -0.036, oxide),
            (-0.172, -0.099, -0.018, bead),
            (-0.099, 0.02, 0, col),
        ]:
            face([spot(u, 0, h, d), spot(v, 0, h, d), spot(v, 0, H, d), spot(u, 0, H, d)], tint)
        # Follow the same curvature underneath the tiles. One straight chord
        # would cut through the slender upper roof in high camera views.
        for a, b in [(0, 0.4), (0.4, 0.8), (0.8, 1)]:
            face(
                [
                    spot(v, a, -0.34, -0.036),
                    spot(u, a, -0.34, -0.036),
                    spot(u, b, -0.34, -0.036),
                    spot(v, b, -0.34, -0.036),
                ],
                "813025",
            )
    # Metal ridge caps and a tiny upturned terminal at the end of the hip.
    for j in range(6):
        a, b = j / 6, (j + 1) / 6
        face([spot(1, a), spot(1, a, 0.161), spot(1, b, 0.161), spot(1, b)], gold)
        face(
            [
                spot(1, a, 0.161),
                spot(1 - 0.122 / r, a, 0.03),
                spot(1 - 0.122 / r, b, 0.03),
                spot(1, b, 0.161),
            ],
            chartreuse,
        )
    x, y, h = spot(1, 0, 0.06)
    stroke((x - 0.08, h - 0.07), (x + 0.13, h + 0.274), y, 0.152, gold)
    with detail("Carpentry"):
        dot(x + 0.137, y, h + 0.274, 0.096, gold, 5)
        # Tiny suspended bells beneath the curled tips.
        rod(x - 0.031, y, h - 0.605, h - 0.106, 0.021, gold, 4)
        lathe(
            x - 0.031,
            y,
            [
                (h - 0.80, 0.142, None),
                (h - 0.71, 0.099, gold),
                (h - 0.623, 0.091, gold),
                (h - 0.59, 0.017, gold),
            ],
            6,
        )
        dot(x - 0.031, y, h - 0.829, 0.063, bead, 5)
        for j in range(count):
            u = (j + 0.5) * 2 / count - 1
            a, b = u - 0.41 / count, u + 0.41 / count
            x, y, h = spot(u, 0)
            disc(x, y - 0.026, h - 0.048, min(0.081, r * 0.61 / count), chartreuse, 6)
            if j % 2 == 1:
                panel(x, y - 0.019, 0.083, h - 0.235, h - 0.153, lamp)
            # Painted rafters visible against the sky from the street.
            for t, q in [(0, 0.4), (0.4, 0.8)]:
                face(
                    [
                        spot(a, t, -0.365, -0.044),
                        spot(b, t, -0.365, -0.044),
                        spot(b, q, -0.365, -0.044),
                        spot(a, q, -0.365, -0.044),
                    ],
                    crimson,
                )
            with detail("Metalwork"):
                for i in range(5):
                    t, q = i / 5, (i + 1) / 5
                    for left, right, dh1, dh2, tint in [
                        (a, u, 0.018, 0.076, ("428a73", 2)),
                        (u, b, 0.076, 0.018, fir),
                    ]:
                        face(
                            [
                                spot(left, t, dh1),
                                spot(right, t, dh2),
                                spot(right, q, dh2),
                                spot(left, q, dh1),
                            ],
                            tint,
                        )


def bracket(x, y, z, k):
    """Bracket sets between the pillars and overhanging roof."""
    for j in range(3):
        m = (0.31 + j * 0.161) * k
        h = z + (0.182 * j) * k
        trim_box(x, y, m, (0.36 + 0.182 * j) * k, h, h + k * 0.143, [red, porcelain, crimson][j])
        panel(x, y - (0.383 + 0.182 * j) * k, m * 0.62, h + k * 0.021, h + k * 0.091, gold)


def lattice(x, y, w, z, h, n, color):
    for i in range(n):
        a = x + w * ((i + 0.5) / n - 0.5)
        for dx in [-1, 1]:
            stroke((a, z + 0.043), (a + dx * 0.44 * w / n, z + h * 0.5), y, 0.048, color)
            stroke((a + dx * 0.44 * w / n, z + h * 0.5), (a, z + h - 0.043), y, 0.048, color)


def gallery(x, y, w, z, n, facing):
    """Balustrade with inset fretwork screens."""
    box(x, y + 0.47, w + 0.16, 1.17, z - 0.21, z + 0.015, facing)
    box(x, y - 0.03, w + 0.22, 0.153, z - 0.096, z + 0.023, gold)
    for h in [0.24, 1.05]:
        box(x, y, w, 0.136, z + h, z + h + 0.093, facing)
    with detail("Carpentry"):
        for j in range(n + 1):
            u = x + w * (j / n - 0.5)
            box(u, y, 0.131, 0.159, z, z + 1.215, facing)
            box(u, y, 0.178, 0.187, z + 1.191, z + 1.289, gold)
        for j in range(n):
            u = x + w * ((j + 0.5) / n - 0.5)
            lattice(u, y - 0.032, w / n - 0.09, z + 0.292, 0.798, 2, gold)
            for s in [-1, 1]:
                for d in (0.19, 0.309, 0.409):
                    panel(u + s * d * w / n, y - 0.068, 0.044, z + 0.342, z + 1.052, facing)


def shade(x, y, z, k):
    """Silk light with a lacquer cap and fine brass tassel."""
    with detail("Carpentry"):
        lathe(
            x,
            y,
            [
                (z + h * k, r * k, col)
                for h, r, col in [
                    (-0.423, 0.069, None),
                    (-0.341, 0.129, gold),
                    (-0.246, 0.268, ("ff4514", 15)),
                    (-0.02, 0.363, ("ff5c25", 15)),
                    (0.185, 0.312, ("ff6c22", 15)),
                    (0.319, 0.158, ("ee3817", 15)),
                    (0.391, 0.142, gold),
                ]
            ],
            9,
        )
        rod(x, y, z + 0.383 * k, z + 0.683 * k, 0.026, iron, 4)
        rod(x, y, z - 0.763 * k, z - 0.398 * k, 0.047, gold, 4)
    with detail("Metalwork"):
        for j in range(6):
            a = j * pi / 3
            rod(
                x + 0.336 * k * cos(a), y + 0.336 * k * sin(a), z - 0.123 * k, z + 0.1 * k, 0.011, crimson, 3
            )


def roof(x, y, r, z, h, inner, n=14):
    for k in range(4):
        with placement(x, y, k * pi / 2):
            eave(r, r, z, h, inner, porcelain, 0.197 * r, n)


def tower(x, y, base, levels, spire, main, fat):
    """Three ascending roofs and a bell-cast finial above the corner bays."""
    high = "eabe52" if not fat else "6c9d77"
    frame = oxide if not fat else "295552"
    beam = jade if fat else crimson
    prev = base
    for level, (width, z, h, inner) in enumerate(levels):
        core = width * 0.664
        ecolor = "dfb24d" if not fat else "8eb385"
        box(x, y, core * 2, core * 2, prev - 0.09, z - 0.38, ecolor)
        box(x, y, core * 2 + 0.28, core * 2 + 0.28, z - 0.728, z - 0.38, frame)
        for k in range(4):
            with placement(x, y, k * pi / 2):
                if level:
                    box(0, -core, core * 2 + 0.17, 0.29, prev + 0.105, prev + 0.33, beam)
                for m in [-1, 1]:
                    box(m * core * 0.928, -core, 0.191, 0.223, prev - 0.06, z - 0.562, crimson)
                # The gallery windows are divided by deep-set mullions.
                lo = prev + 0.319
                hi = z - 0.789
                if hi > lo + 0.24:
                    panel(0, -core - 0.02, core * 1.685, lo, hi, ink)
                    for j in [-1, 0, 1]:
                        u = j * core * 0.531
                        panel(u, -core - 0.041, core * 0.474, lo + 0.073, hi - 0.043, ("29363a", 21.631))
                        panel(u, -core - 0.079, 0.061, lo, hi, frame)
                    bright_trim(0, -core - 0.061, hi + 0.061, core * 1.733)
                box(0, -core - 0.193, core * 2 + 0.35, 0.31, z - 0.616, z - 0.492, gold)
                with detail("Carpentry"):
                    for j in range(-2, 3):
                        bracket(j * 0.441 * core, -core - 0.153, z - 1.016, 0.874)
                    if hi > lo + 0.49:
                        lattice(0, -core - 0.094, core * 1.541, hi - 0.338, 0.348, 6, high)
                    for j in [-1, 1]:
                        panel(j * core * 0.914, -core - 0.116, 0.066, prev + 0.097, z - 0.616, gold)
                if main and z - prev > 2.1:
                    gallery(0, -core - 0.58, core * 2 + 0.987, prev - 0.089, 4, beam)
                    shade(0, -core - 0.51, z - 1.31, 0.789)
        roof(x, y, width, z, h, inner, 18 if main else 12)
        prev = z + h - 0.097
    # Caps stamped from the same profile but given different proportions.
    b = prev
    t = spire - b
    radii = [
        (-0.058, 0.254, None),
        (0.049, 0.389, bottle),
        (0.077, 0.425, gold),
        (0.106, 0.421, porcelain),
        (0.134, 0.326, porcelain),
        (0.202, 0.243, porcelain),
        (0.271, 0.185, porcelain),
        (0.39, 0.147, porcelain),
        (0.412, 0.187, gold),
        (0.439, 0.186, gold),
        (0.478, 0.123, bottle),
        (0.499, 0.09, gold),
        (0.545, 0.174, gold),
        (0.593, 0.162, gold),
        (0.659, 0.086, gold),
        (0.705, 0.109, gold),
        (0.769, 0.046, gold),
        (0.794, 0.079, gold),
        (1, 0.006, gold),
    ]
    lathe(x, y, [(b + h * t, w * (t * 0.69 if fat else t * 0.515), col) for h, w, col in radii], 8, pi / 8)
    if main:
        rod(x, y, b + t * 0.884, spire - 0.12, 0.051, gold)
        dot(x, y, spire - 0.125, 0.124, gold)


def sash(x, y, w, z, h, n, color, lit=0.0):
    panel(x, y, w, z, z + h, ink)
    for j in range(n):
        dx = x + w * ((j + 0.5) / n - 0.5)
        sign(dx, y - 0.037, w / n - 0.131, z + 0.118, z + h - 0.1, 0.75 + 0.19 * (lit or rng.random()))
        with detail("Carpentry"):
            panel(dx, y - 0.083, w / n - 0.03, z + h * 0.697, z + h * 0.716, color)
            panel(dx, y - 0.09, 0.036, z + h * 0.707, z + h - 0.025, gold)
            for s in [-1, 1]:
                panel(dx + s * w / n * 0.481, y - 0.061, 0.088, z + 0.021, z + h - 0.029, color)
            panel(dx, y - 0.078, w / n - 0.014, z, z + 0.071, color)
    trim_box(x, y, w + 0.234, 0.157, z - 0.118, z + 0.003, color)


def fret_strip(x, y, w, z, n, col):
    panel(x, y, w, z, z + 0.46, col)
    with detail("Carpentry"):
        for i in range(n):
            pitch = w / n
            a = x - w * 0.5 + pitch * i
            for k in [0, 1]:
                t = a + k * pitch * 0.5
                panel(
                    t + 0.138 * pitch,
                    y - 0.018,
                    0.264 * pitch,
                    z + 0.388 - k * 0.287,
                    z + 0.429 - k * 0.287,
                    gold,
                )
                panel(t + 0.261 * pitch, y - 0.021, 0.042, z + 0.096, z + 0.423, gold)
                panel(t + 0.357 * pitch, y - 0.022, 0.220 * pitch, z + 0.24, z + 0.286, gold)
    bright_trim(x, y - 0.025, z, w)


def display(x, w, lo, hi, style, door, frame):
    """Recessed display bays with brass jambs, kick plates and transoms."""
    tint = [red, jade, oxide, bottle, "2e4641", red][style]
    box(x, -0.073, w - 0.032, 0.172, lo - 0.89, hi + 0.13, tint)
    low = lo if door else lo + 0.429
    panel(x, -0.192, w - 0.238, low - 0.053, hi - 0.193, iron)
    sign(x, -0.211, w - 0.358, low + 0.083, hi - 0.29, style + 0.5)
    for k in (-1, 1):
        trim_box(x + k * (w * 0.5 - 0.081), -0.107, 0.164, 0.196, lo - 0.76, hi + 0.13, frame)
        panel(x + k * (w * 0.5 - 0.084), -0.309, 0.051, lo, hi + 0.07, gold)
    trim_box(x, -0.211, w - 0.236, 0.078, hi - 0.881, hi - 0.803, gold)
    bright_trim(x, -0.298, hi - 0.849, w - 0.317)
    with detail("Metalwork"):
        # Door rails and small folio panels.
        panel(x, -0.229, 0.103, low, hi - 0.159, frame)
        if door:
            for j in [-1, 1]:
                box(x + j * 0.137, -0.281, 0.051, 0.056, lo + 0.819, lo + 1.535, gold)
                trim_box(x + j * w * 0.234, -0.233, w * 0.405, 0.028, lo + 0.016, lo + 0.219, frame)
        else:
            box(x, -0.236, w - 0.13, 0.217, lo + 0.328, lo + 0.43, frame)
            for j in [-1, 1]:
                panel(x + j * w * 0.26, -0.176, w * 0.453, lo - 0.11, lo + 0.25, frame)
                panel(x + j * w * 0.26, -0.189, w * 0.412, lo - 0.074, lo + 0.209, tint)
        lattice(x, -0.239, w - 0.349, hi - 0.772, 0.461, max(2, round(w / 0.39)), gold)


def shop(x, w, z, hi, style, frame, bays, awning=False, grade=0):
    base = hi - 0.974
    for i in range(bays):
        u = x + w * ((i + 0.5) / bays - 0.5)
        display(u, w / bays, z + (u - x) * grade, base, style, i == bays // 2, frame)
    box(x, -0.174, w - 0.038, 0.38, base - 0.081, hi, frame)
    box(x, -0.318, w - 0.027, 0.297, hi - 0.053, hi + 0.081, gold)
    sign(x, -0.381, w - 0.459 if grade < -0.1 else w - 0.29, base + 0.012, hi - 0.115, style)
    bright_trim(x, -0.394, base - 0.073, w - 0.07)
    # The red cloth marquees slope towards a scalloped leading edge.
    if awning:
        h = base - 0.662
        for j in range(12):
            x1 = x + w * (j / 12 - 0.5)
            x2 = x1 + w / 12
            face(
                [(x1, -1.043, h), (x2, -1.043, h), (x2, -0.275, h + 0.656), (x1, -0.275, h + 0.656)],
                [crimson, red][j % 2],
            )
            panel((x1 + x2) / 2, -1.043, x2 - x1, h - 0.259, h, red)
            with detail("Carpentry"):
                trim((x1 + x2) / 2, -1.048, h - 0.261, 0, w / 24, red, 7, pi, pi)
                trim((x1 + x2) / 2, -1.055, h - 0.26, w / 24 - 0.024, w / 24, gold, 7, pi, pi)
    else:
        box(x, -0.354, w, 0.52, base - 0.265, base - 0.141, frame)
        for s in [-1, 1]:
            shade(x + s * w * 0.404, -0.476, base - 0.808, 0.837)
    # Brass-edged threshold and stone cheek under each recessed doorway.
    with detail("Metalwork"):
        d = (0.5 if bays % 2 == 0 else 0.0) * w / bays
        threshold = z + d * grade
        box(x + d, -0.232, w / bays - 0.142, 0.416, threshold - 0.42, threshold + 0.046, stone)
        panel(x + d, -0.448, w / bays - 0.138, threshold - 0.01, threshold + 0.052, gold)
        if grade:
            box(x + d, -0.367, w / bays - 0.177, 0.438, threshold - 0.54, threshold - 0.127, archstone)


def bay(x, w, z, h, style, n=3):
    """Groups of projecting windows, with pilasters carrying the upper floors."""
    fat = style == 1
    paint = chartreuse if fat else red
    wall = buff if fat else yellow
    y = -0.209 if style != 2 else -0.446
    box(x, 0.5 * y, w, -y, z, z + h, wall)
    sash(x, y - 0.017, w - 0.534, z + 0.732, h - 1.12, n, bottle if fat else oxide)
    for s in [-1, 1]:
        u = x + s * (w * 0.5 - 0.093)
        trim_box(u, y, 0.213, 0.162, z, z + h, paint)
        with detail("Carpentry"):
            for a in [0.22, h - 0.23]:
                trim_box(u, y, 0.272, 0.239, z + a, z + a + 0.085, gold)
            panel(u, y - 0.174, 0.071, z + 0.324, z + h - 0.213, cream)
    if not fat:
        with detail("Carpentry"):
            panel(x, y - 0.033, w - 0.478, z + 0.126, z + 0.479, oxide)
            lattice(x, y - 0.052, w - 0.533, z + 0.139, 0.34, n * 2, gold)
    else:
        trim_box(x, y, w + 0.026, 0.141, z + 0.031, z + 0.181, chartreuse)
        with detail("Carpentry"):
            for k in range(n):
                u = x + (w - 0.456) * ((k + 0.5) / n - 0.5)
                panel(u, y - 0.036, (w - 0.816) / n, z + 0.269, z + 0.538, bottle)
                panel(u, y - 0.047, (w - 1.091) / n, z + 0.312, z + 0.493, chartreuse)


def chong_front(width, shops, n, california=False):
    for args in shops:
        x, w, z, top, style, bays = args
        shop(
            x,
            w,
            z,
            top,
            style,
            oxide,
            bays,
            not california and style in [1, 5],
            -0.14 if california else -0.055,
        )
        if top < 5.24:
            box(x, -0.017, w, 0.34, top, 5.27, crimson)
            fret_strip(x, -0.206, w, top + 0.067, bays * 2, jade)
        elif california:
            box(x, 0.013, w, 0.348, top, top + 0.282, crimson)
    for i in range(n):
        pitch = width / n
        x = (i + 0.5) * pitch
        lo = [6.85, 6.85, 5.97, 5.97, 5.69, 5.69][i] if california else 5.69
        sash(x, -0.135, pitch - 0.195, lo, 8.41 - lo, 3, red, 0.707 if i % 3 else 0.381)
        shade(x, -0.593, 7.872, 0.88)
        for floor in range(2):
            bay(x, pitch - 0.031, 8.82 + floor * 3.226, 3.211, 0)
    for h, d, w, col in [
        (8.51, 0.65, 0.311, oxide),
        (8.79, 0.746, 0.176, sun),
        (11.96, 0.684, 0.136, red),
        (15.08, 0.841, 0.339, oxide),
        (15.46, 0.73, 0.31, red),
    ]:
        box(width / 2, 0, width + 0.143, d, h, h + w, col)
    if california:
        for x, w, h in [(4.24, 8.48, 6.664), (12.69, 8.42, 5.772), (21.15, 8.5, 5.107)]:
            gallery(x, -1.04, w, h, 4, crimson)
    else:
        gallery(width / 2, -1.04, width, 5.03, n * 2, crimson)
    fret_strip(width / 2, -0.476, width, 8.47, n * 3, jade)
    eave_segment(width, 9.334, 1.11)
    eave_segment(width, 15.86, 1.43)
    with detail("Carpentry"):
        for i in range(n * 2 + 1):
            bracket(i * width / (n * 2), -0.224, 15.14, 0.949)
        for i in range(n + 1):
            u = i * width / n
            foot = [6.664, 6.664, 5.772, 5.772, 5.107, 5.107, 5.107][i] if california else 5.03
            rod(u, -0.898, foot, 8.851, 0.116, red, 6)
            for h in [foot + 0.33, foot + 1.02, 8.33]:
                rod(u, -0.898, h, h + 0.095, 0.148, gold, 6)


def eave_segment(w, z, d):
    # Continuous canopy, no hip at party walls.
    def point(i, t):
        x = w * i / 24
        h = z + t * t * 0.761 + (2 * i / 24 - 1) ** 10 * 0.333 * (1 - t) ** 2
        return x, -d * (1 - t) + 0.09 * t, h

    for i in range(24):
        for j in range(3):
            a, b = j / 3, (j + 1) / 3
            face([point(i, a), point(i + 1, a), point(i + 1, b), point(i, b)], porcelain)
        u, v, y = point(i, 0)
        U, V, Y = point(i + 1, 0)
        face([(u, v, y - 0.199), (U, V, Y - 0.199), (U, V, Y), (u, v, y)], jade)
        face([(u, v, y - 0.231), (U, V, Y - 0.231), (U, V, Y - 0.185), (u, v, y - 0.185)], gold)
        face([(u, v, y - 0.212), (u, 0, y - 0.212), (U, 0, Y - 0.212), (U, V, Y - 0.212)], oxide)
        with detail("Carpentry"):
            for j in range(4):
                disc(
                    u + (U - u) * (j + 0.5) / 4,
                    v - 0.016,
                    y - 0.061 + (Y - y) * (j + 0.5) / 4,
                    0.063,
                    chartreuse,
                    6,
                )


def fat_front(width, shops, n, corner, grade):
    for x, w, z, top, style, bays in shops:
        shop(x, w, z, top, style, bottle, bays, style == 4 and grade < 0, grade)
    count = 3 if corner else n
    for i in range(count):
        pitch = width / count
        x = i * pitch + pitch / 2
        for level, (h, m) in enumerate([(6.178, 4.261), (10.458, 3.94), (14.421, 3.68)]):
            if h < 8 and shops[-1][3] > 6.114:
                bottom = [6.81, 6.81, 7.52, 7.52, 8.51, 8.51][i]
                sash(x, -0.177, pitch - 0.482, bottom, 10.08 - bottom, 3, bottle)
            else:
                bay(x, pitch - 0.041, h, m, 1, 2 if corner or level == 2 else 3)
    for h, d, a, col in [
        (6.04, 0.794, 0.171, jade),
        (10.36, 0.85, 0.136, chartreuse),
        (14.26, 0.867, 0.166, chartreuse),
        (17.91, 0.866, 0.361, bottle),
        (18.21, 1.02, 0.235, chartreuse),
        (18.528, 0.564, 0.216, jade),
    ]:
        if h > 6.7 or shops[-1][3] < 6.17:
            box(width * 0.5, 0, width + 0.103, d, h, h + a, col)
    fret_strip(width * 0.5, -0.436, width, 17.901, count * 3, bottle)
    for i in range(2):
        x = 0.247 if i == 0 else width - 0.247
        trim_box(x, 0, 0.491, 0.477, 5.83, 18.519, porcelain)
        with detail("Carpentry"):
            for j in range(27):
                panel(x, -0.489, 0.361, 6.132 + j * 0.446, 6.52 + j * 0.446, chartreuse)
                disc(x, -0.512, 6.324 + j * 0.446, 0.084, gold, 6)


def rooftop(x, y, w, d, z):
    # Vent caps, flashed roof hatch and short stacks break up aerial views.
    box(x, y, w, d, z, z + 0.074, tar)
    with detail("Carpentry"):
        for s in [-1, 1]:
            box(x, y + s * d * 0.49, w, 0.218, z, z + 0.461, stone)
            box(x + s * w * 0.49, y, 0.206, d, z, z + 0.437, stone)
        box(x, y, 3.783, 3.183, z, z + 1.863, stone)
        box(x, y, 4.0, 3.503, z + 1.867, z + 2.028, slate)
        for u in [-2.48, 2.48]:
            for k in range(2):
                v = y + 2.891 * k
                box(x + u, v, 1.142, 1.297, z, z + 0.583, "a0988d")
                box(x + u, v, 1.198, 1.339, z + 0.573, z + 0.657, stone)
                lathe(
                    x + u,
                    v,
                    [(z + 0.662, 0.461, None), (z + 0.684, 0.394, iron), (z + 0.684, 0.001, iron)],
                    12,
                )
                rod(x + u, v, z + 0.656, z + 0.706, 0.079, stone, 6)
            rod(x + u, y - 3.38, z, z + 1.09, 0.193, iron, 8)
            rod(x + u, y - 3.38, z + 1.09, z + 1.21, 0.303, stone, 8)


def hanging_sign(x, y, base, w, h, style):
    # Two faces with independent lettering order. The cast iron brace and
    # porcelain-enamel sides stand proud of the balcony.
    tint = oxide if style == 0 else bottle
    box(x, y, w, 0.261, base, base + h, tint)
    for s in [-1, 1]:
        box(x + s * w * 0.487, y, 0.074, 0.276, base - 0.062, base + h + 0.062, gold)
        box(
            x,
            y,
            w + 0.108,
            0.288,
            base + h * 0.5 + s * h * 0.498 - 0.048,
            base + h * 0.5 + s * h * 0.498 + 0.048,
            gold,
        )
    for t in [0.22, 0.76]:
        z = base + t * h
        box(x - 1.21, y, 2.42, 0.159, z, z + 0.113, iron)
        box(x - 0.62, y, 0.107, 0.36, z - 0.047, z + 0.174, gold)
    for i in [0, 1]:
        with placement(x, y, i * pi):
            sign(0, -0.144, w - 0.087, base + 0.04, base + h - 0.04, style + 0.25)
    with detail("Carpentry"):
        stroke((x - 0.56, base + h * 0.22), (x - 1.86, base + h * 0.22 - 0.861), y, 0.071, iron)
        for s in [-1, 1]:
            dot(x + s * w * 0.494, y, base + h + 0.118, 0.102, gold)
            rod(x + s * w * 0.494, y, base - 0.39, base, 0.037, gold, 5)
            dot(x + s * w * 0.494, y, base - 0.408, 0.091, lamp)
    box(x, y, w + 0.26, 0.38, base + h + 0.04, base + h + 0.136, jade)


chong_levels = [(3.968, 17.912, 1.263, 1.804), (3.418, 21.443, 1.124, 1.456), (2.946, 24.687, 2.294, 0.517)]
fat_levels = [(5.062, 20.269, 1.532, 2.03), (3.816, 23.707, 1.512, 1.609), (3.004, 27.32, 2.074, 0.612)]

with detail("SingChong"):
    # The corner is on the high east edge of California, its wings step
    # uphill towards Stockton and downhill towards the next Grant parcel.
    shell([(-31.18, 13.46), (-5.71, 13.46), (-5.71, 31.91), (-30.11, 31.91)], -1.821, 15.419, yellow)
    rooftop(-17.91, 23.06, 24.43, 17.613, 15.421)
    with placement(-31.137, 13.459, 0):
        chong_front(
            25.43,
            [
                (4.24, 8.48, 2.99, 6.379, 5, 3),
                (12.678, 8.397, 1.734, 5.478, 1, 3),
                (21.153, 8.547, 0.588, 4.776, 0, 3),
            ],
            6,
            True,
        )
    with placement(-5.705, 13.461, pi / 2):
        chong_front(
            18.423,
            [
                (3.392, 6.783, -0.123, 4.786, 0, 3),
                (10.078, 6.57, -0.513, 4.56, 2, 3),
                (15.891, 5.042, -0.989, 4.427, 1, 2),
            ],
            5,
        )
    # Mitred corner return joining the two public galleries.
    with placement(-5.164, 12.917, pi / 4):
        gallery(0, 0.012, 1.467, 5.028, 1, crimson)
        shade(0, 0.27, 7.48, 1.163)
        for z, d in [(8.473, 1.12), (15.053, 1.48)]:
            box(0, 0.536, d + 0.486, 0.689, z, z + 0.511, oxide)
            fret_strip(0, 0.131, d + 0.257, z + 0.041, 3, jade)
            for j in [-1, 0, 1]:
                bracket(j * 0.39, -0.233, z + 0.465, 0.673)
            face(
                [
                    (-d * 0.707, 0.767 - d * 0.707, z + 0.793),
                    (d * 0.707, 0.767 - d * 0.707, z + 0.793),
                    (0.048, 0.804, z + 1.454),
                    (-0.048, 0.804, z + 1.454),
                ],
                porcelain,
            )
    # Minor turrets break the straight parapet at the end of each frontage.
    for x, y, r, z in [
        (-28.97, 14.869, 2.744, 16.967),
        (-8.077, 29.78, 2.85, 16.91),
        (-6.88, 23.11, 2.02, 16.439),
    ]:
        tower(x, y, 14.634, [(r, z, 1.499, 0.28)], z + 2.673, False, False)
    tower(-8.523, 16.359, 15.423, chong_levels, 31.498, True, False)
    # Additional roof hood below the corner pavilion.
    roof(-8.524, 16.359, 3.64, 12.29, 1.114, 2.126, 14)
    hanging_sign(-3.623, 17.94, 5.478, 1.246, 6.422, 0)

with detail("SingFat"):
    shell(
        [
            (-37.395, -31.932),
            (-6.569, -31.932),
            (-6.569, -18.518),
            (-5.089, -18.518),
            (-5.089, -9.426),
            (-14.066, -9.426),
            (-14.066, -11.447),
            (-37.395, -11.447),
        ],
        -0.307,
        18.441,
        buff,
    )
    rooftop(-22.02, -21.77, 30.087, 20.132, 18.444)
    with placement(-6.567, -31.907, pi / 2):
        fat_front(
            13.39,
            [(3.473, 6.947, 1.924, 5.952, 2, 3), (10.168, 6.442, 1.478, 5.871, 4, 3)],
            4,
            False,
            -0.054,
        )
    with placement(-5.085, -18.518, pi / 2):
        fat_front(9.089, [(4.543, 9.086, 1.027, 5.96, 3, 4)], 3, True, -0.048)
    with placement(-5.093, -9.427, pi):
        fat_front(8.968, [(4.479, 8.96, 1.393, 5.945, 3, 3)], 3, True, 0.128)
    with placement(-14.073, -11.443, pi):
        fat_front(
            23.312,
            [
                (3.879, 7.747, 2.517, 6.495, 4, 3),
                (11.643, 7.78, 3.557, 7.223, 5, 3),
                (19.415, 7.789, 4.942, 8.216, 3, 3),
            ],
            6,
            False,
            0.164,
        )
    tower(-9.55, -13.971, 18.452, fat_levels, 33.011, True, True)
    hanging_sign(-3.892, -17.83, 6.972, 1.162, 4.04, 1)


def skyline_tower(x, y, base, levels, peak, paint):
    for r, z, h, inner in levels:
        box(x, y, r * 1.421, r * 1.421, base, z, paint)
        box(x, y, r * 1.57, r * 1.57, z - 0.61, z - 0.37, gold)
        for k in range(4):
            with placement(x, y, pi * k / 2):
                for i in (-1, 1):
                    edge = (i * r, -r, z + 0.185 * r)
                    face([(0, -r, z), edge, (i * inner, -inner, z + h), (0, -inner, z + h)][::i], porcelain)
                    face([(0, -r, z - 0.28), (i * r, -r, z + 0.185 * r - 0.28), edge, (0, -r, z)][::i], gold)
        base = z
    lathe(x, y, [(z + h - 0.1, 0.953, None), (peak, 0.039, gold)], 6)


# Keep the twin roof silhouettes in citywide probes without drawing every
# bracket, piece of glass, tile and clock detail at distant intersections.
with detail("GrantSkyline"):
    for x, y, w, d, z, col in [
        (-18.39, 22.68, 25.35, 18.44, 15.42, yellow),
        (-21.27, -20.66, 32.23, 22.50, 18.44, buff),
    ]:
        box(x, y, w, d, -2, z, col)
        box(x, y, w + 0.43, d + 0.43, z - 0.16, z + 0.46, jade)
        for h in [6.7, 10.42, 13.64]:
            box(x, y, w + 0.11, d + 0.11, h - 1.1, h + 1.1, ("3b4147", 20.28))
    skyline_tower(-8.523, 16.359, 15.423, chong_levels, 31.498, crimson)
    skyline_tower(-9.55, -13.971, 18.452, fat_levels, 33.011, jade)
    box(19.86, 42.37, 21.03, 42.7, -11.6, 14.16, brick)
    box(19.86, 21.04, 6.74, 6.74, -5.6, 25.79, brick)
    for x in (8.72, 31.0):
        face([(x, 20.81, 14.08), (x, 63.94, 14.08), (19.86, 63.94, 19.76), (19.86, 20.81, 19.76)], slate)
    box(19.86, 21.04, 7.23, 7.23, 25.79, 26.16, stone)
    for i in [-1, 1]:
        for j in [-1, 1]:
            rod(19.86 + 3.07 * i, 21.04 + 3.07 * j, 25.8, 29.1, 0.421, brick, 4)
    box(19.86, 21.04, 0.26, 0.26, 26.09, 29.8, gold)
    box(19.86, 21.04, 2.05, 0.34, 28.39, 28.70, gold)
    box(35.89, 57, 10.94, 13.62, -11.6, 11.78, brick)
    box(44.36, 48.65, 8.44, 16.29, -12, 11.56, brick)

save(out, labels="Lettering")
