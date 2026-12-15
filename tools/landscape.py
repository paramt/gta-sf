"""Blender street and terrain patches, decorative props and effects for Bayline.
The runtime places and drapes the templates at their survey coordinates.
"""

import bpy, math, random, json, os
from math import sin, cos, pi, hypot
from collections import defaultdict

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(74)


def color(s):
    return [((int(s[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)] + [1.0]


class Mesh:
    def __init__(self):
        self.v = []
        self.f = []
        self.c = []
        self.panes = []

    def poly(self, v, c):
        n = len(self.v)
        self.v.extend([(x, -z, y) for x, y, z in v])
        self.f.append(tuple(range(n, n + len(v))))
        self.c.extend(color(c) * len(v))

    def create(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.update()
        ca = me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
        ca.data.foreach_set("color", self.c)
        obj = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(obj)
        if self.panes:
            # UV offsets use the same material convention as architecture.py
            uv = me.uv_layers.new(name="UVMap")
            for first in self.panes:
                shift = 2 + 2 * (first % 197)
                for i in range(24):
                    v = me.vertices[first + i].co
                    uv.data[first + i].uv = (
                        shift + ((v.x + 4.91) % 0.89) / 0.89,
                        1.0 - (v.z - 0.48) / 1.98,
                    )
        me.materials.append(mat)
        return obj


mat = bpy.data.materials.new("Scenery")
mat.use_nodes = True
nt = mat.node_tree
node = nt.nodes.new("ShaderNodeVertexColor")
node.layer_name = "Color"
nt.links.new(node.outputs[0], nt.nodes["Principled BSDF"].inputs[0])


def box(m, x, y, z, w, h, d, c):
    top = [(x + i * w / 2, y + h, z + j * d / 2) for i, j in ((-1, -1), (-1, 1), (1, 1), (1, -1))]
    bottom = [(a, y, b) for a, _, b in top]
    m.poly(top, c)
    m.poly(bottom[::-1], c)
    for i in range(4):
        m.poly([top[i], bottom[i], bottom[i - 1], top[i - 1]], c)


# A wing silhouette and a two-tone tape collectible; both instanced in the city.
bird = Mesh()
for s in [-1, 1]:
    bird.poly(
        [
            (0, 0, 0.2),
            (0, 0, -0.12),
            (s * 0.46, 0.22, -0.12),
            (s * 0.98, 0.04, 0.23),
            (s * 0.48, 0.21, 0.07),
        ],
        "fffcf3",
    )
bird.create("gull")
tape = Mesh()
box(tape, 0, 0.1, 0, 1.5, 1, 0.25, "222036")
for s in [-1, 1]:
    box(tape, 0, 0.35, s * 0.134, 1.36, 0.66, 0.02, "ffac36")
    box(tape, 0, 0.48, s * 0.15, 1.18, 0.31, 0.015, "f55236")
    box(tape, 0, 0.53, s * 0.16, 0.91, 0.2, 0.014, "392f45")
    for x in [-0.34, 0.34]:
        box(tape, x, 0.54, s * 0.17, 0.18, 0.18, 0.015, "fff6d0")
tape.create("tape")
# Translucent checkpoint volume and rubber tracks.
checkpoint = Mesh()
for i in range(48):
    p, q = i * pi / 24, (i + 1) * pi / 24
    checkpoint.poly(
        [(cos(a) * 6.4, h, sin(a) * 6.4) for a, h in ((p, -1.5), (p, 2.6), (q, 2.6), (q, -1.5))],
        "ffffff",
    )
checkpoint.create("checkpoint")
tracks = Mesh()
for side in (1, -1):
    tracks.poly(
        [
            (0.85 * side + x, 0, z)
            for x, z in ((-0.12, -0.55), (-0.12, 0.55), (0.12, 0.55), (0.12, -0.55))
        ],
        "ffffff",
    )
tracks.create("tracks")

for name, r in [("sea", 2400), ("contact", 0.5)]:
    plane = Mesh()
    plane.poly([(-r, 0, -r), (-r, 0, r), (r, 0, r), (r, 0, -r)], "ffffff")
    plane.create(name)
sky = Mesh()
box(sky, 0, -1, 0, 2, 2, 2, "ffffff")
sky.create("sky")


# Indexed patches. Mesh shape follows the underlying 8 meter terrain grid at runtime.
def lattice(name, xn, zn, curve=False):
    points = []
    faces = []
    for j in range(zn + 1):
        for i in range(xn + 1):
            x, z = i / xn - 0.5, j / zn - 0.5
            points.append((x, -z, 0))
            if i and j:
                a = j * (xn + 1) + i
                faces.append([a, a - xn - 1, a - xn - 2, a - 1])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)


# Chamfered sidewalk edge in meters. The runtime adjusts the clear width
# behind it, drops the lip at intersections, and drapes it along the survey.
def kerb(n):
    profile = [
        (-0.063, -0.13),
        (-0.063, 0.068),
        (-0.043, 0.107),
        (0, 0.121),
        (0.213, 0.118),
        (0.225, 0.102),
        (0.245, 0.113),
        (2.05, 0.127),
        (4.55, 0.118),
        (4.55, -0.49),
    ]
    stride = len(profile)
    points = []
    faces = []
    for j in range(n + 1):
        for i, (x, y) in enumerate(profile):
            points.append((x, 0.5 - j / n, y))
            if i and j:
                a = j * stride + i
                faces.append([a, a - stride, a - stride - 1, a - 1])
    name = "curb" + str(n)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)


for n in [1, 2, 4, 8, 16, 32, 64, 128]:
    kerb(n)
    lattice("lane" + str(n), 6, n)
    lattice("edge" + str(n), 2, n)
lattice("landTile", 48, 48)
lattice("midTile", 12, 12)
lattice("farTile", 24, 24)
# Articulated entrance marquee, painted edge and canopy with a projecting neon panel.
portal = Mesh()
box(portal, 0, -0.14, 0, 3.75, 0.17, 1.65, "524b49")
box(portal, 0, 0, -0.09, 2.65, 3.27, 0.2, "222934")
for s in [-1, 1]:
    box(portal, 1.23 * s, 0, 0.1, 0.21, 3.17, 0.34, "eddabb")
    box(portal, 0.56 * s, 0.04, 0.04, 1.09, 2.67, 0.06, "573429")
    box(portal, 0.56 * s, 0.43, 0.08, 0.91, 2.0, 0.03, "d59247")
    box(portal, 0.56 * s, 0.50, 0.10, 0.81, 1.87, 0.03, "304659")
    box(portal, 0.14 * s, 0.88, 0.18, 0.065, 0.38, 0.1, "d79033")
    box(portal, 0.56 * s, 1.73, 0.14, 1.02, 0.05, 0.06, "d79033")
box(portal, 0, 2.85, 0.42, 3.43, 0.47, 1.76, "213744")
box(portal, 0, 2.95, 0.42, 3.46, 0.08, 1.79, "ec9e37")
box(portal, 0, 3.33, -0.1, 2.95, 1.1, 0.35, "192233")
portal.create("portal")
# Small cylindrical lamp pools and junction discs use the same radial shape.
disc = Mesh()
for i in range(20):
    x, z = cos(i * pi / 10), sin(i * pi / 10)
    a, b = cos((i + 1) * pi / 10), sin((i + 1) * pi / 10)
    disc.poly([(0, 0, 0), (a, 0, b), (x, 0, z)], "ffffff")
disc.create("patch")
# A high-rise topper, HVAC louvres, safety rail, vents and equipment.
roof = Mesh()
box(roof, 0, -0.2, 0, 7, 2.5, 8, "b1b7b9")
for i in range(6):
    box(roof, 0, 1.03 + 0.16 * i, 0, 7.15, 0.084, 8.14, "364046")
box(roof, 0, 2.3, 0, 7.27, 0.24, 8.28, "ddd9c5")
for i in range(2):
    box(roof, 4.8, 0.1, i * 2.75, 1.5, 1.27, 2.2, "aeb5b8")
    box(roof, 4.8, 1.37, i * 2.75, 1.2, 0.05, 1.8, "313c40")
box(roof, -2.55, 2.49, -2, 0.16, 5.57, 0.16, "65636a")
roof.create("rooftop")
# Street name plate with a galvanized steel post.
sign = Mesh()
box(sign, 0, -0.5, 0, 0.096, 4.1, 0.096, "657276")
box(sign, 0, 3.0, 0, 2.6, 0.49, 0.095, "143c2e")
box(sign, 0, 3.47, 0, 2.6, 0.025, 0.116, "cccfc1")
box(sign, 0, 3.0, 0, 2.6, 0.025, 0.116, "cccfc1")
sign.create("streetSign")
# Narrow vertical planes carry generated signage and door lettering.
label = Mesh()
label.poly([(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0)], "ffffff")
label.create("label")
# Traffic structures use one-meter spans. The game shears them between survey endpoints.
beam = Mesh()
box(beam, 0, -1.82, 0, 1, 1.68, 1, "7e7b74")
box(beam, 0, -0.34, 0, 1.025, 0.21, 1, "b5ac98")
for s in [-1, 1]:
    box(beam, 0.485 * s, -0.25, 0, 0.028, 0.93, 1, "b7b5a9")
    box(beam, 0.485 * s, 0.68, 0, 0.034, 0.13, 1, "dfd9ce")
    box(beam, 0.485 * s, -2.3, 0, 0.061, 0.58, 1, "6e6965")
beam.create("spanBeam")
stanchion = Mesh()
for s in [-1, 1]:
    box(stanchion, s * 0.254, -1, 0, 0.145, 0.963, 2.55, "999189")
box(stanchion, 0, -0.095, 0, 0.94, 0.095, 3.4, "b4a894")
stanchion.create("stanchion")
surf = Mesh()
surf.poly([(-0.5, 0, 0), (0.5, 0, 0), (0.5, -1, 0), (-0.5, -1, 0)], "615e55")
surf.create("seaWall")
mooring = Mesh()
box(mooring, 0, -1, 0, 0.26, 1.62, 0.26, "523f34")
box(mooring, 0, 0.58, 0, 0.34, 0.11, 0.34, "d1b890")
mooring.create("bollard")
net = Mesh()
for s in [-1, 1]:
    box(net, s * 5.88, 0, 0, 0.09, 1.2, 0.09, "394d46")
box(net, 0, 0.99, 0, 11.8, 0.087, 0.036, "e7e2ce")
for i in range(6):
    box(net, 0, 0.145 * i + 0.088, 0, 11.8, 0.022, 0.026, "3f504a")
net.create("tennisNet")
# A repeated cable loom with a slight sag at midspan, between the pole insulators.
wires = Mesh()
for x in [-1.41, -0.46, 1.41]:
    for i in range(10):
        a, b = i * 0.1, (i + 1) * 0.1
        ya = 8.84 - 2.9 * a * (1 - a)
        yb = 8.84 - 2.9 * b * (1 - b)
        wires.poly(
            [
                (x, y + off, t - 0.5)
                for t, y, off in [(a, ya, 0), (b, yb, 0), (b, yb, 0.027), (a, ya, 0.027)]
            ],
            "39383a",
        )
        wires.poly(
            [
                (x + off, y, t - 0.5)
                for t, y, off in [(a, ya, 0), (b, yb, 0), (b, yb, 0.027), (a, ya, 0.027)]
            ],
            "39383a",
        )
wires.create("cables")
# Petal clusters for the hydrangea borders along the brick switchbacks.
flowers = Mesh()
for i in range(6):
    p = rng.random() * 2 * math.pi
    r = rng.random() * 0.47
    x, z = r * math.cos(p), r * math.sin(p)
    h = rng.uniform(0.36, 0.75)
    for j in range(7):
        a, b = j * math.pi * 2 / 7, (j + 1) * math.pi * 2 / 7
        petal = rng.choice(["39512a", "5c712c", "5f8138", "426835"])
        flowers.poly(
            [
                (x + r * math.cos(t), y, z + r * math.sin(t))
                for t, r, y in [
                    (a, 0.09, -0.17),
                    (b, 0.09, -0.17),
                    (b, 0.38, h * 0.64),
                    (a, 0.38, h * 0.64),
                ]
            ],
            petal,
        )
        flowers.poly(
            [
                (x + 0.38 * math.cos(a), h * 0.64, z + 0.38 * math.sin(a)),
                (x + 0.38 * math.cos(b), h * 0.64, z + 0.38 * math.sin(b)),
                (x, h, z),
            ],
            petal,
        )
    for j in range(9):
        a = j * 2.4
        p = x + rng.uniform(0.05, 0.21) * math.cos(a)
        q = z + rng.uniform(0.05, 0.21) * math.sin(a)
        y = h + rng.uniform(-0.08, 0.066)
        flowers.poly(
            [(p - 0.088, y, q), (p, y + 0.123, q + 0.092), (p + 0.088, y, q), (p, y + 0.087, q - 0.088)],
            rng.choice(["ed9dca", "cd6e9b", "ba93dc", "ecdad7"]),
        )
flowers.create("hydrangea")

# Street-facing infill. The sign's face is textured with locally typeset lettering.
for i, accent in enumerate(["215851", "a24635", "26293c", "d69738", "426894", "7f3947"]):
    shop = Mesh()
    frame = ["3c3531", "433b36", "292c32", "2c3435", "d2c5ae", "241c1c"][i]
    trim = ["d4b472", "eddbaf", "b7b6b0", "ffe0bc", "eee0d2", "d6b399"][i]
    box(shop, 0, -1.42, 0.055, 9.84, 5.35, 0.132, frame)
    for s in [-1, 1]:
        box(shop, s * 2.93, 0, 0.116, 3.56, 2.81, 0.088, "304353")
        for j in range(4):
            x = s * (1.47 + 0.89 * j)
            shop.panes.append(len(shop.v))
            box(
                shop, x, 0.48, 0.167, 0.825, 1.98, 0.036, ["624e3c", "465163", "273746", "4b4231"][i % 4]
            )
            box(shop, x, 2.31, 0.19, 0.812, 0.076, 0.024, trim)
            for k in range(5):
                h = rng.uniform(0.12, 0.46)
                box(
                    shop,
                    x - 0.32 + 0.16 * k,
                    0.54,
                    0.197,
                    0.11,
                    h,
                    0.02,
                    rng.choice([accent, trim, "b66c4d", "6f4936", "242b2f"]),
                )
            box(shop, x, 0.46, 0.18, 0.88, 0.071, 0.104, frame)
        for j in range(5):
            box(shop, s * (1.15 + 0.89 * j), -0.02, 0.225, 0.061, 2.84, 0.11, frame)
        box(shop, s * 4.82, -0.44, 0.116, 0.19, 3.84, 0.24, "ede2d2")
        box(shop, s * 0.47, 0, 0.14, 0.891, 2.64, 0.16, "253241")
        shop.panes.append(len(shop.v))
        box(shop, s * 0.47, 0.32, 0.23, 0.791, 1.98, 0.05, "344f5b")
        box(shop, s * 0.141, 0.84, 0.274, 0.031, 0.53, 0.052, trim)
    box(shop, 0, 2.68, 0.154, 9.82, 0.66, 0.28, accent)
    box(shop, 0, 2.67, 0.272, 9.82, 0.043, 0.21, trim)
    box(shop, 0, 3.39, 0.17, 9.92, 0.13, 0.41, frame)
    if i % 2:
        for j in range(18):
            x = -4.91 + j * 9.82 / 18
            c = accent if j % 2 or i == 5 else trim
            shop.poly(
                [(x, 2.66, 0.21), (x + 0.547, 2.66, 0.21), (x + 0.547, 2.37, 1.1), (x, 2.37, 1.1)], c
            )
            shop.poly(
                [(x, 2.37, 1.1), (x + 0.547, 2.37, 1.1), (x + 0.547, 2.21, 1.1), (x, 2.21, 1.1)], c
            )
    shop.create("retail" + str(i))
# Setback ridges and an air handling bank for the survey roofs.
for j in range(2):
    hvac = Mesh()
    box(hvac, 0, -0.16, 0, 8.7, 0.51, 6.62, "716d64")
    for x in [-2.66, 0, 2.66]:
        box(hvac, x, 0.31, 0, 2.4, 1.52, 5.91, "9f9e99")
        for z in [-1.33, 1.33]:
            for i in range(12):
                a = i * pi / 6
                b = (i + 1) * pi / 6
                hvac.poly(
                    [(x, 1.85, z), (x + cos(a), 1.85, z + sin(a)), (x + cos(b), 1.85, z + sin(b))],
                    "353a40",
                )
            for k in range(5):
                box(hvac, x - 0.66 + k * 0.33, 1.857, z, 0.038, 0.05, 1.72, "8c8e88")
    if j:
        box(hvac, 0, 0, 4.21, 8.84, 3.43, 2.21, "898b83")
    hvac.create("compressor" + str(j))


# Curved zinc meter housing, chrome collars, LCD and coin slot.
def turn(m, x, z, profile, colors, n=12):
    for j, ((y, r), (h, s)) in enumerate(zip(profile, profile[1:])):
        for i in range(n):
            a = 2 * pi * i / n
            b = a + 2 * pi / n
            m.poly(
                [
                    (x + e * cos(t), f, z + e * sin(t))
                    for t, e, f in [(a, r, y), (a, s, h), (b, s, h), (b, r, y)]
                ],
                colors[j % len(colors)],
            )


meter = Mesh()
turn(
    meter,
    0,
    0,
    [
        (-0.35, 0.062),
        (0.061, 0.062),
        (0.11, 0.041),
        (0.855, 0.041),
        (0.867, 0.072),
        (0.906, 0.072),
        (0.947, 0.103),
        (1.278, 0.115),
        (1.326, 0.097),
        (1.342, 0.059),
        (1.346, 0.009),
    ],
    ["626465", "bec0b9", "848991", "bdc1c2", "545860", "858b8e", "626970", "2a3338", "24282b", "50585f"],
)
for x in [-1, 1]:
    box(meter, 0, 1.056, 0.099 * x, 0.171, 0.198, 0.031, "24282e")
    box(meter, 0, 1.161, 0.116 * x, 0.129, 0.063, 0.018, "abbab0")
    box(meter, 0, 1.133, 0.134 * x, 0.068, 0.009, 0.006, "8fb0b2")
    box(meter, 0, 1.079, 0.118 * x, 0.092, 0.026, 0.013, "c7cacc")
    box(meter, 0, 1.084, 0.126 * x, 0.064, 0.011, 0.009, "141a1f")
    box(meter, 0, 0.676, 0.042 * x, 0.045, 0.127, 0.007, "efede6")
    box(meter, 0, 0.74, 0.046 * x, 0.048, 0.043, 0.004, "3a8173")
box(meter, 0.065, 1.279, 0.077, 0.029, 0.036, 0.024, "e75837")
meter.create("meter")

# Street trees have cast-iron gratings with a planting well and leaves.
grate = Mesh()
box(grate, 0, -0.087, 0, 1.32, 0.085, 1.32, "40352e")
for j in range(20):
    a = j * pi / 10
    b = (j + 1) * pi / 10
    grate.poly(
        [(x * cos(t), 0.004, x * sin(t)) for t, x in [(a, 0.303), (b, 0.303), (b, 0.632), (a, 0.632)]],
        "252729",
    )
    grate.poly(
        [
            (x * cos(t), 0.012, x * sin(t))
            for t, x in [(a, 0.36), (a + 0.079, 0.36), (a + 0.079, 0.629), (a, 0.629)]
        ],
        "545458",
    )
for i in [-1, 1]:
    box(grate, 0, -0.14, i * 0.661, 1.35, 0.156, 0.046, "5a5851")
    box(grate, i * 0.661, -0.14, 0, 0.046, 0.156, 1.35, "5a5851")
turn(grate, 0, 0, [(0.01, 0.31), (0.018, 0.354)], ["434442"], 18)
grate.create("rootGrate")

loose = Mesh()
for i in range(34):
    x = rng.uniform(-0.461, 0.45)
    z = rng.uniform(-2.12, 2.12)
    span = rng.uniform(0.031, 0.106)
    a = rng.random() * 2 * pi
    u, v = span * cos(a), span * sin(a)
    c = rng.choice(["706125", "987b3d", "804b27", "4c4e21", "c39448", "957042"])
    y = 0.015
    loose.poly(
        [
            (x, y, z),
            (x + u, y + 0.008, z + v),
            (x - 0.21 * u + 0.42 * v, y + 0.021, z - 0.21 * v - 0.42 * u),
            (x - u, y + 0.006, z - v),
        ],
        c,
    )
    loose.poly(
        [
            (x, 0.016, z),
            (x - u, 0.017, z - v),
            (x - 0.34 * v, 0.029, z + 0.34 * u),
            (x + u, 0.015, z + v),
        ],
        c,
    )
loose.create("dryLeaves")
tuft = Mesh()
for i in range(69):
    a = rng.random() * pi * 2
    x = rng.gauss(0, 0.59)
    z = rng.gauss(0, 0.57)
    h = rng.uniform(0.103, 0.438)
    w = rng.uniform(0.013, 0.039)
    u, v = cos(a), sin(a)
    c = rng.choice(["6e7728", "637426", "9c993e", "52682e", "b2a651", "73823b", "555b2b"])
    tuft.poly(
        [
            (x - u * w, -0.024, z - v * w),
            (x - 0.13 * v * h, 0.53 * h, z + 0.13 * u * h),
            (x + u * w, -0.024, z + v * w),
        ],
        c,
    )
    tuft.poly(
        [
            (x - 0.12 * v * h - w * u, 0.35 * h, z + 0.12 * u * h - w * v),
            (x - v * h * 0.47, h, z + u * h * 0.47),
            (x - 0.12 * v * h + w * u, 0.35 * h, z + 0.12 * u * h + w * v),
        ],
        c,
    )
tuft.create("sedge")

# Coin-operated newspaper boxes, open shelf, and folded daily papers.
rack = Mesh()
for j, c in enumerate(["224f7c", "bb4833", "b58c32"]):
    x = (j - 1) * 0.581
    box(rack, x, -0.15, 0, 0.541, 0.243, 0.467, "3a3d3f")
    box(rack, x, 0.091, 0, 0.3, 0.531, 0.269, c)
    box(rack, x, 0.47, 0, 0.554, 0.666, 0.484, c)
    box(rack, x, 0.585, 0.245, 0.448, 0.4, 0.023, "36393e")
    box(rack, x, 0.66, 0.259, 0.322, 0.297, 0.019, "ddd8bf")
    box(rack, x, 0.851, 0.274, 0.31, 0.076, 0.022, "3d414a")
    box(rack, x - 0.071, 0.717, 0.27, 0.15, 0.121, 0.027, "6b797d")
    for k in range(5):
        box(rack, x + 0.085, 0.728 + 0.023 * k, 0.271, 0.132, 0.01, 0.032, "6e675e")
    box(rack, x, 1.02, 0.229, 0.42, 0.065, 0.091, "c5c8bd")
    box(rack, x, 1.12, 0, 0.57, 0.052, 0.51, c)
rack.create("newsRack")

# Lime-gray commuter shelters with steel bracing, a backrest and a printed timetable.
stop = Mesh()
for s in [-1, 1]:
    box(stop, 1.73 * s, -0.37, 0, 0.099, 3.07, 0.099, "758082")
    box(stop, 1.73 * s, -0.34, -0.63, 0.099, 3.02, 0.096, "949999")
    box(stop, 1.73 * s, 2.43, 0.02, 0.084, 0.094, 1.51, "969c9c")
for x in [-1.13, 1.13]:
    box(stop, x, -0.22, -0.23, 0.103, 0.66, 0.105, "545d5e")
for n in range(4):
    box(stop, 0, 0.432, -0.38 + n * 0.135, 3.13, 0.055, 0.121, "95715a")
    box(stop, 0, 0.597 + n * 0.102, -0.46, 3.13, 0.09, 0.047, "906448")
box(stop, 0, 2.52, 0.076, 3.93, 0.119, 1.816, "797b77")
box(stop, 0, 2.64, 0.11, 3.94, 0.11, 1.81, "a03e32")
box(stop, 1.687, 1.02, 0.076, 0.429, 0.94, 0.043, "f7f1de")
box(stop, 1.687, 1.72, 0.11, 0.41, 0.223, 0.039, "ce172b")
for n in range(13):
    box(stop, 1.69, 1.084 + n * 0.045, 0.101, 0.33, 0.012, 0.026, "3a4754")
stop.create("shelter")

bpy.ops.export_scene.gltf(
    filepath=os.path.join(root, "public/models/landscape.glb"),
    export_format="GLB",
    export_yup=True,
    export_normals=True,
    export_texcoords=True,
    export_vertex_color="ACTIVE",
)
