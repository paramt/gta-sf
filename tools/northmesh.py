"""Batched, vertex-coloured geometry and LOD groups for North Beach Blender models."""

import bpy
from contextlib import contextmanager
from math import sin, cos, tau, pi
from functools import lru_cache

origin = (0, 0, 1, 0)


def begin(names, material):
    global groups, group, mat
    groups = {k: ([], [], [], []) for k in names}
    group = names[0]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat = bpy.data.materials.new(material)
    if not mat.node_tree:
        mat.use_nodes = True
    node = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    node.layer_name = "Color"
    mat.node_tree.links.new(
        node.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"]
    )


@contextmanager
def detail(level):
    global group
    previous, group = group, level
    yield
    group = previous


@contextmanager
def placement(x, y, a):
    global origin
    previous, origin = origin, (x, y, cos(a), sin(a))
    yield
    origin = previous


@lru_cache(None)
def paint(color):
    return tuple(int(color[i : i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)


def face(points, finish):
    verts, faces, colors, styles = groups[group]
    color, treatment = (finish, 0) if isinstance(finish, str) else finish
    u, v, c, s = origin
    faces.append(tuple(range(len(verts), len(verts) + len(points))))
    verts.extend((u + c * x - s * y, v + s * x + c * y, z) for x, y, z in points)
    colors.extend(paint(color) * len(points))
    styles.extend([treatment] * len(points))


def box(x, y, w, d, base, top, color):
    path = [(x - w / 2, y - d / 2), (x + w / 2, y - d / 2), (x + w / 2, y + d / 2), (x - w / 2, y + d / 2)]
    a, b = [[(u, v, z) for u, v in path] for z in (base, top)]
    for i in range(4):
        face([a[i - 1], a[i], b[i], b[i - 1]], color)
    face(b, color)
    face(a[::-1], color)


def panel(x, y, w, bottom, top, color):
    l, r = x - w / 2, x + w / 2
    face([(l, y, bottom), (r, y, bottom), (r, y, top), (l, y, top)], color)


def lathe(x, y, profile, n=8, phase=0):
    ring = [(cos(tau * i / n + phase), sin(tau * i / n + phase)) for i in range(n)]
    prev = None
    for z, r, col in profile:
        curr = [(x + c * r, y + s * r, z) for c, s in ring]
        if prev:
            for i in range(n):
                face([prev[i - 1], prev[i], curr[i], curr[i - 1]], col)
        prev = curr


def rod(x, y, base, top, r, col, n=8):
    lathe(x, y, [(base, r, None), (top, r, col)], n)


def trim(x, y, z, ri, ro, col, n=16, span=pi, start=0, dy=0):
    """Radial band in a vertical plane, optionally with a chamfer."""
    for i in range(n + 1):
        a = start + span * i / n
        c, s = cos(a), sin(a)
        outer = (x + ro * c, y, z + ro * s)
        inner = (x + ri * c, y + dy, z + ri * s)
        if i:
            face([p, outer, inner, q] if ri else [p, outer, inner], col)
        p, q = outer, inner


def disc(x, y, z, r, col, n=20):
    trim(x, y, z, 0, r, col, n, tau)


def arch(x, y, w, base, spring, col, n=9):
    panel(x, y, w, base, spring, col)
    trim(x, y, spring, 0, w / 2, col, n)


def gable(x, y, w, base, top, color):
    face([(x - w / 2, y, base), (x + w / 2, y, base), (x, y, top)], color)


def save(out, labels=None):
    for name, (verts, faces, colors, styles) in groups.items():
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        assert not mesh.validate(), "invalid geometry: " + name
        mesh.materials.append(mat)
        mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
        mesh.color_attributes["Color"].data.foreach_set("color_srgb", colors)
        mesh.attributes.new(name="_FINISH", type="FLOAT", domain="POINT")
        mesh.attributes["_FINISH"].data.foreach_set("value", styles)
        if name == labels:
            # Each labelled panel is one quad with lower left first.
            uv = []
            start = 0
            for f in faces:
                if 5 <= styles[start] <= 12:
                    uv.extend([0, 0, 1, 0, 1, 1, 0, 1])
                else:
                    uv.extend([0, 0] * len(f))
                start += len(f)
            mesh.uv_layers.new(name="Lettering").data.foreach_set("uv", uv)
        mesh.update()
        bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, mesh))
        print(name, sum(len(f) - 2 for f in faces), "triangles")

    bpy.ops.export_scene.gltf(
        filepath=str(out),
        export_format="GLB",
        export_yup=True,
        export_attributes=True,
        export_texcoords=True,
        export_normals=True,
        export_vertex_color="ACTIVE",
        export_animations=False,
    )
