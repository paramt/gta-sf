"""Blender templates for Bayline's surveyed street fronts.

The player can register a local street photograph on a flat, angled-bay
or double-bay front. Project each texture in elevation space (X,Z), with
physical depth along -Y. The driveway is a grid that follows actual terrain.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from architecture import Geometry, ROOT, bpy, Plane


def export_panel(name, profile):
    p = Geometry(name)
    # The bottom floor is flush. Upper floors can project, including soffits.
    for (x, a), (u, b) in zip(profile, profile[1:]):
        p.add([(x, 0, 0), (u, 0, 0), (u, 0, 0.34), (x, 0, 0.34)], "ffffff")
        if a or b:
            p.add([(x, 0, 0.34), (u, 0, 0.34), (u, -b, 0.39), (x, -a, 0.39)], "cccccc")
            p.add([(x, -a, 0.39), (u, -b, 0.39), (u, -b, 0.93), (x, -a, 0.93)], "ffffff")
            p.add([(x, -a, 0.93), (u, -b, 0.93), (u, 0, 0.97), (x, 0, 0.97)], "e4e2dc")
            p.add([(x, 0, 0.97), (u, 0, 0.97), (u, 0, 1), (x, 0, 1)], "ffffff")
        else:
            p.add([(x, 0, 0.34), (u, 0, 0.34), (u, 0, 1), (x, 0, 1)], "ffffff")
    p.uv = [(x + 0.5, 1 - z) for x, _, z in p.verts]
    p.finish()


export_panel("SFPlane", [(-0.5, 0), (0.5, 0)])
for name, centers, w in [
    ("Right", [0.17], 0.27),
    ("Left", [-0.17], 0.27),
    ("Pair", [-0.246, 0.246], 0.209),
]:
    shape = [(-0.5, 0)]
    for c in centers:
        shape.extend([(c - w, 0), (c - w * 0.57, 0.77), (c + w * 0.57, 0.77), (c + w, 0)])
    shape.append((0.5, 0))
    export_panel("SF" + name, shape)

g = Geometry("SFNumeral")
g.add([(-0.5, 0, -0.5), (0.5, 0, -0.5), (0.5, 0, 0.5), (-0.5, 0, 0.5)], "ffffff")
g.uv = [(0, 1), (1, 1), (1, 0), (0, 0)]
g.finish()

g = Geometry("SFReturns")
# Bridge the difference between a surveyed bay or irregular wall and the
# custom facade. Material code -3 is the selected wall coat.
g.add([(-0.5, 0, -0.3), (-0.5, 0, 1), (-0.5, 1, 1), (-0.5, 1, -0.3)], "c3c0be")
g.add([(0.5, 0, -0.3), (0.5, 1, -0.3), (0.5, 1, 1), (0.5, 0, 1)], "c3c0be")
g.add([(-0.5, 0, 1), (0.5, 0, 1), (0.5, 1, 1), (-0.5, 1, 1)], "8a8e8a")
g.add([(-0.5, 0, -0.3), (0.5, 0, -0.3), (0.5, 0, 0.08), (-0.5, 0, 0.08)], "94908b")
g.uv = [(-3.0, 0.0)] * len(g.verts)
g.finish()

g = Geometry("SFApron")


# Slight flares in the last third, slotted expansion joints between slabs,
# a wider dark reveal at the threshold. Blender X is normalized width,
# Blender -Y is progress from garage to curb, Z is in meters.
def vertex(t, x):
    return x * (1 + max(0, t - 0.7) * 0.51), -t, 0


marks = [
    0,
    0.015,
    0.13,
    0.26,
    0.323,
    0.33,
    0.337,
    0.48,
    0.59,
    0.652,
    0.66,
    0.667,
    0.78,
    0.88,
    0.945,
    0.985,
    1,
]
xs = [-0.5, -0.487, -0.36, -0.18, -0.004, 0.004, 0.18, 0.36, 0.487, 0.5]
for a, b in zip(marks, marks[1:]):
    for left, right in zip(xs, xs[1:]):
        color = (
            "766f68"
            if a == 0
            else (
                "938e88"
                if b - a < 0.009 or right - left < 0.014
                else "c6c0b7" if abs(left + right) > 0.46 else "ccc6bd"
            )
        )
        g.add([vertex(a, left), vertex(b, left), vertex(b, right), vertex(a, right)], color)
for x in [-0.5, 0.5]:
    for a, b in zip(marks, marks[1:]):
        m, n = vertex(a, x), vertex(b, x)
        g.add([m, n, (*n[:2], -0.18), (*m[:2], -0.18)], "89847e")
g.finish()
bpy.ops.export_scene.gltf(
    filepath=str(ROOT / "public/models/thresholds.glb"),
    export_format="GLB",
    export_vertex_color="ACTIVE",
    export_texcoords=True,
    export_animations=False,
    export_yup=True,
    export_cameras=False,
)
