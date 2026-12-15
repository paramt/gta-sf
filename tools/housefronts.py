"""Blender residential streetscape library for Bayline.

Run from the project root with blender -b --factory-startup -P tools/housefronts.py
Each section occupies 25 feet along a San Francisco street, in meters. Local
X points right from the sidewalk, -Y faces the street and Z points up. Ground
and Rooms are interchangeable lower storeys. Upper repeats up to the roof.
Every panel is cut, colored and assigned a surface in Blender. Plane supports
local edges for splayed and rounded bay windows and return walls.
"""

from math import cos, hypot, pi, sin, tau
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from architecture import Geometry, Plane, ROOT, bpy, rgb

WIDTH = 7.62
HEIGHT = 3.05
BELOW = -0.78
STYLES = ("Victorian", "Edwardian", "Marina", "Mission", "Sunset", "Contemporary")
OUTPUT = ROOT / "public/models/housefronts.glb"


class Finish(tuple):
    """Vertex color in sRGB. Signed UV tags keep the render to one draw per design."""

    def __new__(cls, hexcode, tag=0):
        color = super().__new__(cls, rgb(hexcode))
        color.tag = tag
        return color


wood = Finish("f5f5f2", -1)
shingle = Finish("77736c", -2)
wall = Finish("f5f3f0", -3)
shade = Finish("bdbdbf", -3)
stone = Finish("dad8d1", -3)
trim = Finish("fbf8ee", -4)
moulding = Finish("e2e0d7", -4)
shadowTrim = Finish("c2bfb6", -4)
paint = Finish("fbf6ed", -5)
paintShade = Finish("b79e86", -5)
light = Finish("ffdda2", -6)
glass = Finish("334656", 2)
smoke = Finish("23323e", 2)

oil = "47382d"
oak = "a77855"
cocoa = "7a4a36"
lead = "445158"
iron = "303738"
brass = "ba935c"
black = "21282c"
deep = "171d21"
concrete = "a49f96"
copper = "53847e"
terra = "ae4a31"
weave = "796553"
cream = "e9e2cc"
soft = "c4c2b2"
fawn = "bb9d7a"


class Front(Geometry):
    def __init__(self, name):
        super().__init__(name)
        self.index = 0

    def add(self, pts, color, top=None):
        # glTF exports Blender UV vertical coordinates inverted. Give each
        # pane independent local coordinates and a stable interior identifier.
        start = len(self.verts)
        super().add(pts, color, top)
        tag = getattr(color, "tag", 0)
        if tag == 2:
            key = 2 + 2 * (self.index % 256)
            self.index += 1
            if len(pts) == 4:
                self.uv[start:] = [(key, 1.0), (key + 1.0, 1.0), (key + 1.0, 0.0), (key, 0.0)]
            else:
                # A curved fanlight is a single convex pane. Project its
                # texture continuously across all of the export triangles.
                left, _, bottom = pts[-1]
                right = pts[0][0]
                top = max(p[2] for p in pts)
                self.uv[start:] = [
                    (key + (x - left) / (right - left), (top - z) / (top - bottom)) for x, _, z in pts
                ]
        else:
            self.uv[start:] = [(float(tag), 0.0)] * len(pts)


def part(style, kind):
    return Plane(Front(f"SF{style}{kind}"))


def prism(f, x, y, z, w, d, h, c, top=None):
    f.box(x, y, z, w, d, h, c, top, faces="flrtb")


def band(f, x, y, z, w, h, depth, c):
    prism(f, x, y - depth, z, w, depth + 0.012, h, c)


def oblique(f, x1, z1, x2, z2, front, width, depth, c, underside=lead):
    # Angled gable returns with a dark soffit. Define left to right.
    length = hypot(x2 - x1, z2 - z1)
    u = width * (z1 - z2) / length
    v = width * (x2 - x1) / length
    f.poly([(x1, front, z1), (x2, front, z2), (x2 + u, front, z2 + v), (x1 + u, front, z1 + v)], c)
    f.poly(
        [
            (x1 + u, front, z1 + v),
            (x2 + u, front, z2 + v),
            (x2 + u, front + depth, z2 + v),
            (x1 + u, front + depth, z1 + v),
        ],
        c,
    )
    f.poly(
        [(x2, front, z2), (x1, front, z1), (x1, front + depth, z1), (x2, front + depth, z2)], underside
    )


def ellipse(f, x, y, z, rx, rz, color, n=12):
    f.poly([(x + rx * cos(i * tau / n), y, z + rz * sin(i * tau / n)) for i in range(n)], color)


def arch(f, x, y, z, w, h, rim, depth, c, n=14):
    # Hollow extruded arch, curved reveal, projecting dressed voussoirs.
    def pt(i, off, d):
        t = i * pi / n
        return (x + (w / 2 + off) * cos(t), y + d, z + (h + off) * sin(t))

    for j in range(n):
        f.poly([pt(j, 0, 0), pt(j, rim, 0), pt(j + 1, rim, 0), pt(j + 1, 0, 0)], c)
        f.poly([pt(j, 0, 0), pt(j + 1, 0, 0), pt(j + 1, 0, depth), pt(j, 0, depth)], shadowTrim)
        f.poly([pt(j + 1, rim, 0), pt(j, rim, 0), pt(j, rim, depth), pt(j + 1, rim, depth)], c)


def fan(f, x, y, z, w, h, frame, divisions=7):
    # Glazing terminates exactly at the spring line of the arch.
    def half(rx, rz, front, n, color):
        f.poly(
            [(x + rx * cos(i * pi / n), front, z + rz * sin(i * pi / n)) for i in range(n + 1)], color
        )

    half(w / 2, h, y, 14, smoke)
    for j in range(1, divisions):
        t = j * pi / divisions
        f.stroke(x, z, x + cos(t) * w * 0.501, z + sin(t) * h, y - 0.018, 0.023, frame)
    half(min(0.124, w * 0.079), min(0.106, h * 0.253), y - 0.03, 8, frame)


def fence(f, cx, z, y, w, h, period, metal=iron):
    for zz in (z + 0.105, z + h - 0.057):
        prism(f, cx, y, zz, w, 0.057, 0.052, metal)
    n = max(4, round(w / period))
    for i in range(n + 1):
        x = cx + w * (i / n - 0.5)
        size = 0.044 if i in (0, n) else 0.022
        # Two visible sides maintain a thin silhouette at grazing angles.
        f.panel(x, y + 0.014, z + 0.01, size, h - 0.029, metal)
        f.sub(x + size / 2, y, 0, 1).panel(0.028, 0, z + 0.01, 0.041, h - 0.029, metal)


def vessel(f, x, y, z, r, h):
    rng = f.g.rand
    # Tapered planter, rolled rim, dark earth and opposing leaf fans.
    for i in range(8):
        a = i * tau / 8
        b = (i + 1) * tau / 8
        f.poly(
            [
                (x + r * 0.72 * cos(a), y + r * 0.72 * sin(a), z),
                (x + r * 0.72 * cos(b), y + r * 0.72 * sin(b), z),
                (x + r * cos(b), y + r * sin(b), z + h),
                (x + r * cos(a), y + r * sin(a), z + h),
            ],
            "874c34",
            "bf7351",
        )
    f.round(x, y, z + h - 0.06, r * 1.08, 0.07, 8, "bc7253")
    f.round(x, y, z + h + 0.012, r * 0.9, 0.008, 8, "403828")
    for i in range(18):
        a = i * 2.399963
        dx, dy = cos(a), sin(a)
        length = r * rng.uniform(0.71, 1.78)
        vertical = r * (2.66 - i * 0.101) * rng.uniform(0.8, 1.22)
        width = r * rng.uniform(0.1, 0.26)
        center = (x + dx * length * 0.54, y + dy * length * 0.54, z + h + vertical * 0.73)
        left = (center[0] - dy * width, center[1] + dx * width, center[2] - 0.033)
        right = (center[0] + dy * width, center[1] - dx * width, center[2] - 0.033)
        tip = (x + length * dx, y + length * dy, z + h + vertical)
        root = (x, y, z + h)
        c = rng.choice(["667e49", "5a8049", "779353", "43694c", "477251", "678961"])
        f.poly([root, right, tip, center], "2b4a33", c)
        f.poly([root, center, tip, left], "263b2c", c)


def planter(f, x, y, z, w):
    rng = f.g.rand
    prism(f, x, y - 0.303, z, w, 0.32, 0.177, "815339", "be8352")
    prism(f, x, y - 0.322, z + 0.167, w + 0.034, 0.343, 0.034, "905739")
    f.slab(x, y - 0.303, z + 0.202, w - 0.047, 0.258, "423528")
    # Low sprays of geranium foliage, with the forward leaves draping
    # over the rim. The flower cups tilt out towards the street.
    for i in range(6):
        xx = x + w * (i - 2.5) / 6
        cy = y - rng.uniform(0.125, 0.233)
        for j in range(6):
            a = i * 2.4 + j * tau / 6
            d = rng.uniform(0.086, 0.165)
            dx, dy = cos(a) * d, sin(a) * d
            height = rng.uniform(0.104, 0.214)
            mid = z + 0.206 + height * 0.66
            tip = z + 0.206 + height if dy > -0.05 else z + 0.149
            f.poly(
                [
                    (xx, cy, z + 0.19),
                    (xx + 0.64 * dx - 0.42 * dy, cy + 0.64 * dy + 0.42 * dx, mid),
                    (xx + dx, cy + dy, tip),
                    (xx + 0.64 * dx + 0.42 * dy, cy + 0.64 * dy - 0.42 * dx, mid),
                ],
                "293c21",
                rng.choice(["678742", "4b7a3c", "8eaa59", "517849"]),
            )
        if i in (0, 2, 3, 5):
            cz = z + rng.uniform(0.345, 0.441)
            cy -= 0.06
            f.stroke(xx - 0.019, z + 0.225, xx, cz, cy, 0.016, "557234")
            c = rng.choice(["ec7370", "fff1d7", "e05664", "ef9366"])

            def petal(angle, r):
                return xx + r * cos(angle), cy - 0.039 + r * sin(angle) * 0.43, cz + r * sin(angle) * 0.9

            for j in range(5):
                a = j * tau / 5
                f.poly(
                    [(xx, cy, cz), petal(a - 0.735, 0.053), petal(a, 0.071), petal(a + 0.735, 0.053)],
                    "ba4c45",
                    c,
                )
            ellipse(f, xx, cy - 0.017, cz, 0.024, 0.022, "ffc770", 5)


def casing(f, x, y, z, w, h, front, style, seg=2, rows=1, grids=0, frame=trim, sill=True):
    # Independently glazed lights with recessed liners and meeting rails.
    depth = front - y
    assert depth > 0 and h > 0 and w > 0
    f.panel(x, front + 0.012, z - 0.061, w + 0.122, h + 0.122, lead)
    for side in (-1, 1):
        prism(f, x + side * (w / 2 + 0.042), y, z - 0.065, 0.102, depth + 0.03, h + 0.143, frame)
        f.panel(x + side * (w / 2 - 0.01), y + 0.028, z, 0.031, h, shadowTrim)
    prism(f, x, y - 0.017, z + h, w + 0.181, 0.03 + depth, 0.092, frame)
    for k in range(seg):
        dx = w / seg
        cx = x - w / 2 + dx * (k + 0.5)
        f.panel(cx, front, z, dx - 0.036, h, glass)
        if k:
            prism(f, cx - dx / 2, y + 0.019, z, 0.058, depth, 0.995 * h, frame)
        if rows:
            for j in range(rows):
                height = z + h * (0.58 if rows == 1 else (j + 1) / (rows + 1))
                f.panel(cx, front - 0.037, height, dx, 0.048, frame)
        if grids:
            for i in range(1, grids + 1):
                f.panel(
                    cx + dx * (i / (grids + 1) - 0.5),
                    front - 0.035,
                    z + h * 0.598,
                    0.021,
                    h * 0.409,
                    frame,
                )
            f.panel(cx, front - 0.033, z + h * 0.78, dx, 0.023, frame)
    if sill:
        prism(f, x, y - 0.077, z - 0.131, w + 0.248, depth + 0.093, 0.094, frame)
        f.panel(x, y - 0.027, z - 0.043, w + 0.112, 0.059, moulding)
    else:
        prism(f, x, y, z - 0.076, w + 0.165, depth + 0.03, 0.068, frame)


def bay(f, x, w, splay, projection, style, sloped=False, planterBox=False):
    # Projection is the distance from wall to outer glazing. Every return
    # is a second vertical sash facing its own local direction.
    old = style in ("Victorian", "Edwardian")
    sideWidth = w / 2
    face = sideWidth - splay
    corners = [(-sideWidth, -0.091), (-face, -projection), (face, -projection), (sideWidth, -0.091)]
    g = f.sub(x, 0)
    front = wood if old else wall
    z0, z1 = (0.045, 3.045) if old else (0.197, 2.97)
    if sloped:
        z0 = 0.456
    g.poly([(u, v, z0) for u, v in reversed(corners)], shadowTrim)
    g.poly([(u, v, z1) for u, v in corners], shingle)
    for i, (left, right) in enumerate(zip(corners, corners[1:])):
        p, d = g.edge(left, right)
        fascia = style == "Victorian"
        p.panel(0, 0, z0, d, z1 - z0, front)
        if d > 0.446:
            count = 2 if d > 1.24 else 1
            h = 1.782 if old else 1.616
            casing(
                p,
                0,
                -0.122,
                0.699,
                d - 0.211,
                h,
                -0.044,
                style,
                count,
                1 if old else 0,
                2 if fascia else 0,
                trim if style != "Contemporary" else "4b5251",
            )
        if not sloped:
            band(p, 0, -0.003, z0, d + 0.044, 0.079, 0.073, moulding)
            if old:
                p.panel(0, -0.01, z0 + 0.12, d - 0.128, 0.265, shadowTrim)
                p.panel(0, -0.021, z0 + 0.154, d - 0.205, 0.196, trim)
                p.panel(0, -0.029, z0 + 0.181, d - 0.25, 0.137, wall)
                if fascia:
                    ellipse(p, 0, -0.044, z0 + 0.249, 0.114, 0.055, trim, 8)
        for k in (-1, 1):
            p.panel(k * (d / 2 - 0.036), -0.034, 0.59, 0.059, 2.077, moulding)
        if fascia:
            p.panel(0, -0.013, 2.651, d - 0.132, 0.167, moulding)
            for j in range(4):
                p.panel((d - 0.164) * (j - 1.5) / 4, -0.029, 2.676, (d - 0.27) / 4, 0.114, paintShade)
        band(p, 0, -0.005, z1 - 0.137, d + 0.081, 0.108, 0.102, trim)
        if old:
            band(p, 0, -0.005, z1 - 0.23, d + 0.045, 0.049, 0.075, moulding)
    if old:
        for u, v in corners[1:-1]:
            g.box(u, v - 0.134, 0.497, 0.118, 0.141, 2.224, moulding, trim, faces="flr")
            g.box(u, v - 0.152, 2.58, 0.174, 0.169, 0.137, trim)
    if sloped:
        for k in (-1, 1):
            g.box(k * face * 0.74, -projection + 0.048, 0.083, 0.121, projection, 0.348, moulding)
    if planterBox:
        planter(g, 0, -projection - 0.08, 0.312, face * 1.8)


def landing(f, style, x, steps, rise):
    # Four stone treads, sloping rails, return cheeks, turned newel caps.
    woodrail = style in ("Victorian", "Edwardian")
    plaster = style in ("Marina", "Mission")
    half = 0.806
    pitch = 0.281
    nosing = 0.038
    y0 = -0.704 - steps * pitch
    base = "807970" if not woodrail else "706257"
    tread = "b9b1a3" if not woodrail else "c8bcac"
    f.box(x, -0.717, BELOW, 1.64, 0.72, rise - BELOW - 0.001, base)
    f.slab(x, -0.741, rise + 0.005, 1.68, 0.721, tread)
    for j in range(steps):
        z = rise * (j + 1) / (steps + 1)
        y = y0 + pitch * j
        f.box(x, y, BELOW, 1.685, pitch + 0.029, z - BELOW - 0.026, base, tread, faces="flr")
        f.box(x, y - nosing, z - 0.026, 1.712, pitch + nosing + 0.005, 0.027, tread, faces="flrtb")
    for k in (-1, 1):
        cx = x + k * half
        edge = f.sub(cx, y0, 0, 1)
        if plaster:
            post = wall
            for s in (-1, 1):
                a = s * 0.086
                edge.poly(
                    [
                        (0, a, BELOW),
                        (steps * pitch + 0.43, a, BELOW),
                        (steps * pitch + 0.43, a, rise + 0.526),
                        (steps * pitch, a, rise + 0.526),
                        (0, a, 0.496),
                    ],
                    wall,
                )
            oblique(edge, 0, 0.489, steps * pitch, rise + 0.51, -0.12, 0.062, 0.24, moulding)
            edge.box(steps * pitch + 0.221, -0.113, rise + 0.518, 0.471, 0.231, 0.068, moulding)
            f.box(cx, y0 - 0.048, BELOW, 0.207, 0.216, 0.591 - BELOW, post)
            f.box(cx, y0 - 0.072, 0.577, 0.248, 0.265, 0.062, trim)
        else:
            post = trim if woodrail else iron
            w = 0.144 if woodrail else 0.052
            H = 0.853
            for d, offset in [(0, 0.0), (steps * pitch, rise)]:
                f.box(cx, y0 + d - w * 0.5, BELOW, w, w, offset + H + 0.051 - BELOW, post, faces="flrtk")
                if woodrail:
                    f.box(cx, y0 + d - 0.111, offset + H - 0.117, 0.222, 0.222, 0.058, moulding)
                    f.box(cx, y0 + d - 0.107, offset + H + 0.041, 0.214, 0.214, 0.046, trim)
                    f.round(cx, y0 + d, offset + H + 0.09, 0.086, 0.058, 8, trim)
            oblique(
                edge, 0, H - 0.065, pitch * steps, H + rise - 0.065, -w * 0.41, 0.069, w * 0.82, post
            )
            oblique(edge, 0, 0.22, pitch * steps, 0.22 + rise, -0.024, 0.044, 0.048, post)
            for j in range(steps * 2 - 1):
                d = pitch * (j + 1) / 2
                f.box(
                    cx,
                    y0 + d - 0.021,
                    0.229 + rise * (j + 1) / (2 * steps),
                    w * 0.311,
                    0.044,
                    H - 0.273,
                    post,
                    faces="flrk",
                )


def fixture(f, x, y, z, modern):
    c = lead if modern else iron
    prism(f, x, y, z - 0.18, 0.176, 0.048, 0.387, c)
    prism(f, x, y - 0.092, z - 0.083, 0.054, 0.111, 0.138, c)
    if modern:
        f.box(x, y - 0.146, z - 0.132, 0.148, 0.11, 0.292, light)
        for i in (-1, 1):
            f.box(x, y - 0.16, z + 0.151 * i, 0.169, 0.125, 0.043, c)
    else:
        f.round(x, y - 0.136, z - 0.078, 0.106, 0.237, 6, light)
        f.round(x, y - 0.136, z - 0.129, 0.134, 0.051, 6, c)
        f.round(x, y - 0.136, z + 0.163, 0.163, 0.046, 6, c)
        f.round(x, y - 0.136, z + 0.208, 0.091, 0.056, 6, c)
        for i in range(5):
            a = tau * i / 5
            f.box(
                x + 0.106 * cos(a),
                y - 0.15 + 0.106 * sin(a),
                z - 0.096,
                0.019,
                0.028,
                0.275,
                c,
                faces="flrk",
            )


def portal(f, style):
    x = -2.44
    old = style in ("Victorian", "Edwardian")
    rounded = style in ("Mission", "Marina")
    modern = style in ("Sunset", "Contemporary")
    count = 4 if old else 3 if rounded else 2
    threshold = count * 0.155
    landing(f, style, x, count, threshold)
    head = 2.586 if old else 2.262 if rounded else 2.372
    paneheight = head - threshold
    # Keep the shadow liner behind the door and sidelights. The area
    # around the curved head and above the flat awning is painted stucco.
    liner = head + (0.21 if old else 0 if rounded else 0.16)
    f.panel(x, -0.043, 0.008, 1.612, liner - 0.008, "363a3d", "424950")
    f.panel(x, -0.06, threshold, 0.991, paneheight, paintShade, paint)
    # Sidelights have different transoms on painted timber and stucco fronts.
    for k in (-1, 1):
        sx = x + k * 0.652
        f.panel(sx, -0.073, threshold + 0.084, 0.189, paneheight - 0.129, smoke)
        for j in range(1, 5):
            f.panel(sx, -0.094, threshold + j * paneheight / 5, 0.2, 0.022, trim)
        prism(f, x + 0.523 * k, -0.128, threshold - 0.02, 0.051, 0.093, paneheight + 0.078, moulding)
        prism(f, x + 0.778 * k, -0.139, threshold - 0.02, 0.071, 0.114, paneheight + 0.093, moulding)
        # Deep, shaded side returns taper to a projecting street wall.
        f.box(x + 0.881 * k, -0.39, threshold - 0.056, 0.168, 0.353, head - threshold + 0.131, shade)
        if old:
            f.box(x + 0.884 * k, -0.478, threshold, 0.159, 0.128, 2.259, moulding)
            for s in (-1, 1):
                f.panel(x + 0.884 * k + s * 0.044, -0.489, threshold + 0.22, 0.018, 1.705, trim)
            for t in (threshold, 2.632):
                f.box(x + 0.884 * k, -0.503, t, 0.208, 0.169, 0.117, trim)
    if old:
        for k in (-1, 1):
            px = x + k * 0.231
            f.panel(px, -0.082, threshold + 0.103, 0.367, 0.559, oil)
            f.panel(px, -0.097, threshold + 0.139, 0.299, 0.49, paintShade)
            f.panel(px, -0.114, threshold + 0.171, 0.253, 0.418, paint)
            f.panel(px, -0.082, threshold + 0.831, 0.366, 0.991, smoke)
            f.panel(px, -0.103, threshold + 1.614, 0.371, 0.027, paint)
            f.panel(px, -0.108, threshold + 0.832, 0.022, 0.997, paint)
        f.panel(x, -0.092, head + 0.041, 1.444, 0.159, smoke)
        prism(f, x, -0.157, head - 0.015, 1.604, 0.118, 0.068, trim)
        f.box(x, -0.539, 2.795, 2.12, 0.497, 0.118, moulding)
        f.box(x, -0.582, 2.913, 2.208, 0.552, 0.079, trim)
    elif rounded:
        fan(f, x, -0.069, head, 1.607, 0.432, iron, 9)
        arch(f, x, -0.454, head, 1.607, 0.432, 0.127, 0.402, trim)
        f.panel(x, -0.105, head - 0.038, 1.604, 0.056, moulding)
        for i in range(5):
            f.panel(x + 0.16 * (i - 2), -0.096, threshold + 0.07, 0.016, paneheight - 0.167, paintShade)
        f.panel(x, -0.114, threshold + 0.803, 0.547, 0.784, smoke)
        for i in range(3):
            f.panel(x + (i - 1) * 0.129, -0.142, threshold + 0.813, 0.026, 0.775, iron)
        for k in (-1, 1):
            f.box(x + 0.872 * k, -0.451, threshold, 0.126, 0.068, head - threshold, trim)
    else:
        for j in range(5):
            f.panel(
                x, -0.092, threshold + 0.32 * j + 0.19, 0.793, 0.222, smoke if j >= 2 else paintShade
            )
        f.box(x, -0.453, head, 1.632, 0.399, 0.112, trim)
        f.box(x, -0.693, 2.516, 2.164, 0.656, 0.115, lead if style == "Contemporary" else trim)
        f.panel(x, -0.712, 2.543, 2.157, 0.027, iron)
        f.panel(x, -0.099, head + 0.109, 1.628, 0.046, shadowTrim)
        prism(f, x, -0.312, head + 0.109, 1.643, 0.22, 0.047, moulding)
    f.box(x + 0.334, -0.164, threshold + 0.762, 0.048, 0.093, 0.222, brass if old else "b0b4b3")
    f.box(x, -0.142, threshold + 0.708, 0.256, 0.065, 0.051, brass if old else lead)
    # Standalone number plate, visible from the street even beside a railing.
    f.box(-1.1, -0.49, 1.745, 0.325, 0.136, 0.127, iron)
    f.box(-1.1, -0.53, 1.715, 0.58, 0.054, 0.19, "212729")
    for k in (-1, 1):
        f.panel(-1.1 + k * 0.278, -0.533, 1.81, 0.011, 0.029, brass)
    fixture(f, -1.119, -0.485, 2.248, modern)
    f.box(-1.18, -0.405, 1.047, 0.169, 0.082, 0.29, iron)
    f.panel(-1.18, -0.419, 1.202, 0.119, 0.104, soft)
    f.panel(-1.18, -0.418, 1.08, 0.074, 0.047, brass)
    if not old:
        vessel(f, -3.507, -0.728, 0.03, 0.194, 0.317)


def garage(f, style):
    """Heavy timber, steel, and horizontally sectioned garage doors."""
    old = style in ("Victorian", "Edwardian")
    modern = style in ("Sunset", "Contemporary")
    curved = style == "Mission"
    w = {
        "Victorian": 3.29,
        "Edwardian": 3.66,
        "Marina": 3.74,
        "Mission": 3.4,
        "Sunset": 3.354,
        "Contemporary": 3.923,
    }[style]
    x = 1.478 if not curved else 1.662
    finish = trim if old or style == "Sunset" else moulding
    head = 2.364 if not curved else 2.216
    f.panel(x, -0.044, BELOW, w + 0.082, head - BELOW, lead)
    f.panel(x, -0.086, BELOW, w - 0.037, head - BELOW, "797870")
    rows = 5 if old else 6
    pitch = (head + 0.287) / rows
    panels = 4 if old else 5
    # Carry the sectional door below street datum on the downhill side.
    for j in range(-1, rows):
        z = BELOW if j == -1 else -0.287 + j * pitch
        size = -0.287 - BELOW if j == -1 else pitch
        f.panel(x, -0.104, z, w - 0.064, size - 0.012, shadowTrim, finish)
        if style == "Contemporary" and j < rows - 1:
            f.panel(x, -0.119, z + 0.032, w - 0.092, size * 0.66, oak, cocoa)
            f.panel(x, -0.135, z + size * 0.796, w - 0.082, 0.041, oak)
            for i in range(2):
                f.panel(x + ((j + i * 2) % 3 - 1) * 0.878, -0.124, z + 0.034, 0.019, size * 0.656, cocoa)
            continue
        for i in range(panels):
            spacing = (w - 0.162) / panels
            cx = x + spacing * (i - (panels - 1) / 2)
            if j == rows - 1:
                f.panel(cx, -0.123, z + 0.05, spacing - 0.085, pitch - 0.132, lead)
                f.panel(cx, -0.137, z + 0.08, spacing - 0.135, pitch - 0.186, smoke)
                if old:
                    f.panel(cx, -0.169, z + 0.05, 0.029, pitch - 0.13, trim)
                    f.panel(cx, -0.173, z + pitch * 0.49, spacing - 0.058, 0.031, trim)
            elif style != "Marina":
                f.panel(cx, -0.119, z + 0.036, spacing - 0.075, size - 0.091, shadowTrim)
                f.panel(cx, -0.135, z + 0.072, spacing - 0.144, size - 0.168, finish)
            else:
                f.panel(cx, -0.124, z + 0.029, 0.021, size - 0.029, shadowTrim)
    if old:
        f.panel(x, -0.145, BELOW, 0.026, head - BELOW - 0.041, lead)
        for k in (-1, 1):
            prism(f, x + k * 0.101, -0.216, 0.91, 0.049, 0.063, 0.16, iron)
            for v in (0.477, 1.539):
                f.panel(x + k * (w / 2 - 0.211), -0.152, v, 0.321, 0.051, iron)
                ellipse(f, x + k * (w / 2 - 0.372), -0.167, v + 0.02, 0.04, 0.046, iron, 6)
    else:
        prism(f, x, -0.17, 0.876, 0.236, 0.06, 0.041, lead)
    for k in (-1, 1):
        f.box(x + k * (w / 2 + 0.078), -0.431, BELOW, 0.176, 0.389, head - BELOW + 0.083, finish)
        f.box(x + k * (w / 2 + 0.078), -0.485, BELOW, 0.219, 0.435, 0.297 - BELOW, shadowTrim)
    if curved:
        fan(f, x, -0.147, head, w, 0.303, finish)
        arch(f, x, -0.435, head, w, 0.303, 0.133, 0.363, moulding)
        prism(f, x, -0.447, head - 0.075, w + 0.086, 0.379, 0.106, trim)
    else:
        prism(f, x, -0.189, head - 0.026, w, 0.099, 0.028, shadowTrim)
        prism(f, x, -0.436, head, w + 0.34, 0.403, 0.149, trim)
        prism(f, x, -0.483, head + 0.131, w + 0.43, 0.466, 0.074, moulding)
    if w < 3.65:
        vessel(f, -0.631, -0.686, 0, 0.182, 0.297)
    if old or style == "Sunset":
        f.box(3.565, -0.401, 0.67, 0.226, 0.097, 0.414, lead)
        ellipse(f, 3.565, -0.41, 0.94, 0.087, 0.085, soft)
        for j in range(3):
            f.panel(3.565, -0.414, 0.728 + j * 0.047, 0.163, 0.015, "141f1f")
        prism(f, 3.565, -0.377, -0.288, 0.051, 0.068, 0.968, lead)


def ground(style, rooms):
    f = part(style, "Rooms" if rooms else "Ground")
    old = style in ("Victorian", "Edwardian")
    outer = wood if old else wall
    # Return sheets plug any small gaps against a sloped foundation.
    f.box(0, -0.022, BELOW, WIDTH, 0.022, HEIGHT - BELOW, shade, wall)
    for edge, width in [(-3.81, 0.459), (-1.535, 0.755), (3.596, 0.214)]:
        prism(f, edge + width / 2, -0.334, BELOW, width, 0.33, 3.039 - BELOW, outer)
        prism(f, edge + width / 2, -0.365, BELOW, width, 0.349, 0.314 - BELOW, shadowTrim)
    if rooms:
        prism(f, 1.409, -0.295, BELOW, 4.378, 0.282, 3.031 - BELOW, outer)
        if old:
            bay(f, 1.397, 3.677, 0.708, 0.834, style)
        else:
            casing(
                f,
                1.418,
                -0.422,
                0.928,
                3.238,
                1.421,
                -0.34,
                style,
                3 if style != "Contemporary" else 4,
                1 if style == "Sunset" else 0,
                1 if style == "Marina" else 0,
            )
            planter(f, 0.338, -0.467, 0.577, 1.066)
            planter(f, 2.496, -0.467, 0.577, 1.066)
            prism(f, 1.416, -0.365, -0.392, 4.426, 0.079, 0.762, stone)
    else:
        garage(f, style)
    portal(f, style)
    # A continuous belt course ties the ground storey into the projecting floor.
    if not old:
        prism(f, 0, -0.329, 2.84, WIDTH, 0.341, 0.21, outer)
        prism(f, 0, -0.431, 2.92, WIDTH, 0.13, 0.092, trim)
    else:
        prism(f, 0, -0.332, 2.989, WIDTH, 0.343, 0.061, moulding)
    f.g.finish()


def relief(f, x, y, z, r):
    ellipse(f, x, y, z, r, r, "756651", 12)
    ellipse(f, x, y - 0.013, z, r * 0.896, r * 0.896, trim, 12)
    for j in range(7):
        c, s = cos(j * tau / 7), sin(j * tau / 7)
        ellipse(f, x + r * 0.48 * c, y - 0.018, z + r * 0.48 * s, r * 0.217, r * 0.217, shadowTrim, 5)
    ellipse(f, x, y - 0.026, z, r * 0.2, r * 0.2, brass, 7)


def top_classic(f, style):
    if style == "Victorian":
        # Asymmetrical three-sided oriel aligned over the parlor.
        bay(f, 1.178, 4.226, 0.947, 0.915, style)
        for x in (-3.024, -1.818):
            casing(f, x, -0.192, 0.673, 0.853, 1.813, -0.119, style, 1, 1, 2)
            prism(f, x, -0.213, 2.565, 1.107, 0.164, 0.11, moulding)
            oblique(f, x - 0.591, 2.708, x, 2.878, -0.233, 0.055, 0.142, trim)
            oblique(f, x, 2.878, x + 0.591, 2.708, -0.233, 0.055, 0.142, trim)
            f.panel(x, -0.153, 0.266, 0.918, 0.198, trim)
            f.panel(x, -0.174, 0.294, 0.858, 0.131, paintShade)
        for x in (-3.623, -1.196, 3.604):
            prism(f, x, -0.145, 0.034, 0.139, 0.134, 2.976, moulding)
            prism(f, x, -0.168, 0.134, 0.197, 0.168, 0.241, trim)
            for k in (-1, 1):
                f.panel(x + 0.037 * k, -0.163, 0.457, 0.019, 2.003, trim)
            relief(f, x, -0.19, 2.669, 0.107)
    else:
        # Paired square bays and a central vertical pilaster.
        for x in (-1.756, 1.756):
            bay(f, x, 3.137, 0.39, 0.742, style)
        for x in (-3.559, 0, 3.559):
            prism(f, x, -0.212, 0.058, 0.172, 0.184, 2.918, trim)
            prism(f, x, -0.229, 2.441, 0.219, 0.217, 0.374, moulding)
            prism(f, x, -0.278, 2.794, 0.317, 0.274, 0.149, trim)
    prism(f, 0, -0.145, 0.012, WIDTH, 0.143, 0.118, trim)
    prism(f, 0, -0.18, 2.926, WIDTH, 0.192, 0.126, shadowTrim)


def raised_arch(f, x, y, w, z, h, arc, style):
    count = 3 if w > 1.68 else 2
    fan(f, x, y + 0.136, z + h, w, 0.98 * arc, iron if style == "Mission" else trim, 9)
    casing(f, x, y, z, w, h - 0.057, y + 0.115, style, count, 1 if style == "Marina" else 0, 0)
    arch(f, x, y - 0.011, z + h, w, 0.98 * arc, 0.097, 0.16, moulding)
    prism(f, x, y - 0.041, z + h + arc - 0.052, 0.183, 0.077, 0.16, trim)
    if style == "Mission":
        for k in (-1, 1):
            prism(f, x + k * (w * 0.5 + 0.054), y - 0.029, z + h - 0.141, 0.192, 0.171, 0.167, trim)
        fence(f, x, z - 0.028, y - 0.225, w + 0.17, 0.593, 0.123)
        prism(f, x, y - 0.321, z - 0.18, w + 0.434, 0.377, 0.107, moulding)


def top_mission(f, style):
    # Spanish revival. Projecting main opening, iron balcony and clay tile return.
    prism(f, 1.253, -0.529, 0.062, 4.208, 0.481, 2.937, wall)
    raised_arch(f, 1.253, -0.718, 3.183, 0.522, 1.464, 0.746, style)
    for x in (-2.922, -1.787):
        raised_arch(f, x, -0.262, 0.787, 0.693, 1.398, 0.396, style)
    for x in (-3.562, -1.16, 3.584):
        prism(f, x, -0.193, 0.02, 0.196, 0.168, 2.903, wall)
        for j in range(3):
            f.panel(x, -0.21, 0.463 + j * 0.123, 0.111, 0.093, terra)
    for x in (-0.512, 3.006):
        ellipse(f, x, -0.554, 2.532, 0.121, 0.121, trim, 12)
        for j in range(3):
            f.panel(x, -0.573, 2.46 + j * 0.047, 0.165, 0.023, iron)


def top_marina(f, style):
    # A broad, segmental central opening with two narrower side casements.
    prism(f, 0, -0.383, 0.173, 4.049, 0.353, 2.807, wall)
    raised_arch(f, 0, -0.621, 3.471, 0.608, 1.592, 0.47, style)
    for k in (-1, 1):
        casing(f, k * 2.847, -0.228, 0.664, 0.986, 1.661, -0.143, style, 1, 1, 2)
        prism(f, k * 2.847, -0.252, 2.429, 1.255, 0.191, 0.103, moulding)
        for i in range(3):
            ellipse(f, k * 2.847 + (i - 1) * 0.237, -0.103, 2.698, 0.055, 0.056, lead, 8)
        planter(f, k * 2.847, -0.27, 0.339, 1.164)
    prism(f, 0, -0.717, 0.277, 3.714, 0.347, 0.104, trim)
    for i in range(4):
        f.box((i - 1.5) * 0.932, -0.636, 0.072, 0.137, 0.267, 0.209, moulding)
    for k in (-1, 1):
        # Slim streamlined stucco mullions with paired incised stripes.
        prism(f, 2.098 * k, -0.462, 0.064, 0.248, 0.408, 2.946, wall)
        for s in (-1, 1):
            f.panel(2.098 * k + s * 0.049, -0.474, 0.296, 0.024, 2.405, shade)


def top_sunset(f, style):
    # Offset wide picture window and secondary stacked sashes, fluted trim.
    prism(f, 0.898, -0.394, 0.189, 5.271, 0.341, 2.704, wall)
    casing(f, 0.898, -0.536, 0.731, 4.593, 1.627, -0.439, style, 3, 0)
    for k in (-1, 1):
        cx = 0.898 + k * 1.541
        for i in (0, 1):
            f.panel(cx, -0.5, 1.19 + i * 0.602, 1.493, 0.047, trim)
    casing(f, -2.742, -0.216, 0.86, 1.149, 1.398, -0.129, style, 2, 1)
    for j in range(5):
        prism(f, 0.898, -0.424, 0.254 + j * 0.061, 4.664, 0.05, 0.037, trim if j % 2 == 0 else shade)
    for k in (-1, 1):
        f.box(0.898 + k * 2.302, -0.536, 0.208, 0.089, 0.169, 0.438, moulding)
        for j in range(4):
            f.panel(-2.742 + k * 0.784, -0.091, 0.864 + j * 0.397, 0.117, 0.278, paintShade)
    prism(f, 0.898, -0.653, 2.539, 5.366, 0.354, 0.128, moulding)
    prism(f, -2.742, -0.33, 2.437, 1.705, 0.277, 0.117, moulding)
    for j in range(2):
        f.panel(-2.742, -0.106, 0.304 + j * 0.076, 1.552, 0.036, moulding)


def top_contemporary(f, style):
    metal = "3b4548"
    # Dark fiber-cement panels, deep metal frames, timber privacy blades.
    prism(f, 0, -0.094, 0.156, 7.314, 0.084, 2.766, metal)
    prism(f, -2.559, -0.217, 0.169, 2.087, 0.158, 2.724, oil)
    for j in range(16):
        prism(f, -3.53 + j * 0.128, -0.263, 0.18, 0.104, 0.056, 2.694, oak if j % 3 else "b68859")
    casing(f, -2.557, -0.335, 0.69, 1.243, 1.864, -0.286, style, 1, 0, 0, metal)
    casing(f, 0.943, -0.251, 0.399, 4.395, 2.304, -0.144, style, 4, 0, 0, metal)
    for k in (-1, 1):
        prism(f, 0.943 + 2.368 * k, -0.564, 0.157, 0.173, 0.526, 2.707, wall)
    prism(f, 0.943, -0.627, 0.131, 4.897, 0.618, 0.17, trim)
    prism(f, 0.943, -0.675, 2.781, 4.897, 0.657, 0.139, moulding)
    fence(f, 0.943, 0.279, -0.583, 4.522, 0.922, 0.149, metal)
    for k in (-1, 1):
        f.box(0.943 + 2.28 * k, -0.582, 0.284, 0.058, 0.35, 0.918, metal)
    for j in range(3):
        f.panel(3.484, -0.109, 0.179 + j * 0.942, 0.019, 0.788, "9d9c90")


def upper(style):
    f = part(style, "Upper")
    old = style in ("Victorian", "Edwardian")
    f.box(0, -0.058, 0, WIDTH, 0.059, HEIGHT, wood if old else wall)
    if old:
        top_classic(f, style)
    elif style == "Marina":
        top_marina(f, style)
    elif style == "Mission":
        top_mission(f, style)
    elif style == "Sunset":
        top_sunset(f, style)
    else:
        top_contemporary(f, style)
    f.g.finish()


def tiled(f, x, w, y, z, rise, depth):
    n = round(w / 0.148)
    step = w / n
    f.poly(
        [
            (x - w / 2, y, z),
            (x + w / 2, y, z),
            (x + w / 2, y + depth, z + rise),
            (x - w / 2, y + depth, z + rise),
        ],
        "753c30",
    )
    for j in range(n):
        mid = x + step * (j + 0.5 - n * 0.5)
        surface = f.g.rand.choice(["c76b47", "a24e37", "ae573a", "b95432", "b45f3b", "bf694a"])
        for i in range(3):

            def v(k, b):
                a = pi * (1 - k / 3)
                return (
                    mid + step * 0.46 * cos(a),
                    y + depth * b - 0.01,
                    z + rise * b + 0.066 * sin(a) + 0.011,
                )

            f.poly([v(i, 0), v(i + 1, 0), v(i + 1, 1), v(i, 1)], surface)


def roof(style):
    f = part(style, "Roof")
    old = style in ("Victorian", "Edwardian")
    if old:
        depth = 1.107 if style == "Victorian" else 0.999
        f.box(0, -depth, -0.058, WIDTH, depth, 0.207, moulding)
        f.box(0, -depth - 0.053, 0.117, WIDTH, depth + 0.081, 0.081, trim)
        f.box(0, -depth + 0.078, -0.183, WIDTH, depth, 0.128, shadowTrim)
        f.box(0, -depth + 0.022, -0.111, WIDTH, depth, 0.057, trim)
        for i in range(25):
            f.box((i - 12) * 0.292, -depth - 0.012, -0.159, 0.134, 0.134, 0.094, trim, faces="flrb")
        for x in (-3.633, -1.072, 3.592) if style == "Victorian" else (-3.526, 0, 3.526):
            f.box(x, -depth - 0.021, -0.388, 0.216, 0.225, 0.326, moulding)
            f.box(x, -depth - 0.051, -0.216, 0.287, 0.266, 0.092, trim)
            f.box(x, -depth - 0.034, -0.332, 0.151, 0.094, 0.102, trim)
        if style == "Victorian":
            # Gable sits on the wide bay, with painted fan, bargeboards and cap.
            x = 1.178
            f.poly([(x - 2.11, -0.818, 0.186), (x + 2.11, -0.818, 0.186), (x, -0.818, 0.878)], wall)
            for j in range(4):
                f.panel(x, -0.831, 0.287 + j * 0.109, 3.22 - j * 0.658, 0.024, shade)
            ellipse(f, x, -0.846, 0.472, 0.246, 0.214, trim, 16)
            ellipse(f, x, -0.86, 0.472, 0.192, 0.162, lead, 16)
            for j in range(3):
                f.panel(x, -0.881, 0.386 + j * 0.064, 0.315, 0.023, trim)
            oblique(f, x - 2.151, 0.167, x, 0.848, -0.944, 0.079, 0.94, trim)
            oblique(f, x, 0.848, x + 2.151, 0.167, -0.944, 0.079, 0.94, trim)
        else:
            f.box(0, -0.678, 0.199, WIDTH, 0.674, 0.271, wall)
            f.box(0, -0.749, 0.47, WIDTH, 0.746, 0.076, trim)
            for x in (-3.547, 0, 3.547):
                f.box(x, -0.817, 0.198, 0.403, 0.802, 0.387, moulding)
                f.box(x, -0.875, 0.557, 0.501, 0.867, 0.091, trim)
                relief(f, x, -0.829, 0.383, 0.119)
    elif style in ("Mission", "Marina"):
        f.box(0, -0.679, -0.114, WIDTH, 0.677, 0.241, moulding)
        f.box(0, -0.246, 0.087, WIDTH, 0.242, 0.402, wall)
        if style == "Mission":
            tiled(f, 0, WIDTH, -0.981, 0.058, 0.48, 0.958)
            for i in range(15):
                f.box((i - 7) * 0.516, -0.932, -0.127, 0.103, 0.484, 0.163, oil)
        else:
            for k in (-1, 1):
                tiled(f, k * 2.899, 1.803, -0.841, 0.041, 0.331, 0.791)
            f.box(0, -0.461, 0.11, 4.106, 0.439, 0.359, wall)
            f.box(0, -0.569, 0.461, 4.301, 0.555, 0.096, moulding)
            for k in (-1, 1):
                f.box(k * 1.876, -0.592, 0.087, 0.339, 0.577, 0.587, wall)
                f.box(k * 1.876, -0.647, 0.633, 0.422, 0.632, 0.079, trim)
            for k in (-1, 1):
                oblique(
                    f,
                    (-1.58 if k == -1 else 0),
                    (0.507 if k == -1 else 0.711),
                    (0 if k == -1 else 1.58),
                    (0.711 if k == -1 else 0.507),
                    -0.548,
                    0.066,
                    0.509,
                    trim,
                )
            f.poly([(-1.612, -0.433, 0.508), (1.612, -0.433, 0.508), (0, -0.433, 0.728)], wall)
    elif style == "Sunset":
        prism(f, 0, -0.486, -0.16, WIDTH, 0.491, 0.406, wall)
        prism(f, 0, -0.562, 0.166, WIDTH, 0.565, 0.079, moulding)
        prism(f, 0, -0.694, -0.034, WIDTH, 0.698, 0.082, trim)
        prism(f, 0.887, -0.427, 0.231, 5.361, 0.411, 0.208, wall)
        prism(f, 0.887, -0.491, 0.413, 5.456, 0.49, 0.084, trim)
        for j in range(4):
            f.panel(-2.679, -0.515, 0.064 + j * 0.024, 1.406, 0.012, shade)
    else:
        f.box(0, -0.166, -0.136, WIDTH, 0.17, 0.507, wall)
        f.box(0, -0.781, -0.102, WIDTH, 0.788, 0.106, "555854")
        f.box(0, -0.841, -0.007, WIDTH, 0.842, 0.096, iron)
        f.box(0, -0.257, 0.352, WIDTH, 0.256, 0.084, iron)
    f.g.finish()


if __name__ == "__main__":
    for style in STYLES:
        ground(style, False)
        ground(style, True)
        upper(style)
        roof(style)
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_texcoords=True,
        export_animations=False,
        export_yup=True,
        export_cameras=False,
    )
