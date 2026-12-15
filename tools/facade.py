"""Blender street joinery for surveyed walls. One storey = 3.2 m, one bay = 2.5 m.
All parts meet the original survey wall at Y=0. Outward in Blender is -Y.
"""

import sys
from pathlib import Path
from math import cos, sin, tau

sys.path.insert(0, str(Path(__file__).resolve().parent))
from architecture import Geometry, Plane, NAVY, GLASS, ROOT, bpy

ivory = "fbf7ed"
light = "dedace"
cool = "485a61"
umber = "553226"
metal = "303a40"
base = "a3a196"
gold = "d7ae65"


def piece(name):
    mesh = Geometry(name)
    return mesh, Plane(mesh)


def belt(s, x, y, z, w, d, h, c):
    s.box(x, y, z, w, d, h, c, faces="flrtb")


def mullion(w, d, ht, frame):
    w.panel(0, -0.005, 0.62, d - 0.09, ht, GLASS, NAVY)
    for k in (-1, 1):
        w.panel(k * (d / 2 - 0.062), -0.018, 0.52, 0.056, ht + 0.2, frame)
    w.panel(0, -0.021, 1.78, d, 0.053, frame)
    w.panel(0, -0.022, 2.4, d, 0.043, frame)
    if d > 1:
        w.panel(0, -0.021, 0.6, 0.052, ht, frame)
        for k in (-1, 1):
            w.panel(k * d * 0.25, -0.021, 2.4, 0.033, 0.2, frame)


def projecting_window(name, classic, square=False):
    mesh, s = piece(name)
    a = -0.61
    if square:
        path = [(-1.11, 0), (-1.11, a), (1.11, a), (1.11, 0)]
    else:
        path = [(-1.1, 0), (-0.63, a), (0.63, a), (1.1, 0)]
    shell = ivory if classic else light
    frame = ivory if classic else metal
    s.poly([(x, y, 3.18) for x, y in path], base)
    s.poly([(x, y, 0) for x, y in reversed(path)], cool)
    for p, q in zip(path, path[1:]):
        w, d = s.edge(p, q)
        w.panel(0, 0, 0, d, 3.18, "aba598", shell)
        mullion(w, d, 1.95, frame)
        belt(w, 0, -0.075, 0.51, d + 0.025, 0.078, 0.11, shell)
        belt(w, 0, -0.045, 2.54, d + 0.03, 0.05, 0.107, shell)
        if classic:
            w.panel(0, -0.012, 0.138, d - 0.145, 0.266, "766d5a")
            w.panel(0, -0.013, 0.165, d - 0.194, 0.224, light)
            w.panel(0, -0.013, 2.722, d - 0.133, 0.27, cool)
            for j in range(4):
                w.panel((j - 1.5) * (d - 0.18) / 4, -0.015, 2.745, (d - 0.18) / 4 - 0.029, 0.225, ivory)
            belt(w, 0, -0.082, 3.01, d + 0.08, 0.096, 0.113, ivory)
            belt(w, 0, -0.048, 2.645, d + 0.02, 0.058, 0.047, light)
        else:
            belt(w, 0, -0.076, 3.02, d + 0.056, 0.087, 0.086, base)
    for x, y in path[1:-1]:
        s.box(x, y - 0.054, 0.041, 0.104, 0.095, 3.035, light, shell, faces="flr")
        if classic:
            s.box(x, y - 0.126, 0.377, 0.173, 0.187, 0.151, light)
    mesh.finish()


def doorway(name, traditional):
    mesh, s = piece(name)
    # Shadowed recess with a transom, mail slot, pull and address plaque.
    belt(s, 0, -0.064, -0.57, 2.404, 0.08, 3.62, base)
    s.panel(0, -0.066, 0.154, 1.71, 2.621, "303136")
    paint = umber if traditional else cool
    s.panel(0, -0.078, 0.246, 1.044, 2.205, paint)
    for k in (-1, 1):
        x = k * 0.237
        s.panel(x, -0.081, 0.386, 0.382, 0.688, "261f1a")
        s.panel(x, -0.086, 0.417, 0.323, 0.612, paint)
        s.panel(x, -0.084, 1.213, 0.378, 1.136, GLASS, NAVY)
        s.panel(k * 0.705, -0.08, 0.518, 0.192, 1.902, GLASS, NAVY)
        for step in range(1, 5):
            s.panel(k * 0.71, -0.087, 0.512 + 0.386 * step, 0.22, 0.021, light)
        s.box(k * 0.89, -0.205, 0.062, 0.178, 0.14, 2.608, ivory)
        s.box(k * 0.89, -0.231, 0.04, 0.245, 0.184, 0.46, light)
        s.box(k * 0.89, -0.235, 2.5, 0.252, 0.19, 0.11, ivory)
    s.panel(0, -0.084, 2.493, 1.52, 0.206, GLASS, NAVY)
    s.box(0.411, -0.139, 1.091, 0.055, 0.062, 0.232, gold)
    s.box(0, -0.096, 1.105, 0.269, 0.02, 0.052, gold)
    s.box(1.104, -0.149, 1.333, 0.132, 0.088, 0.223, metal)
    s.panel(1.104, -0.151, 1.361, 0.076, 0.088, ivory)
    for i in range(2):
        belt(s, 0, -0.559 + i * 0.253, -0.317, 2.02, 0.604, 0.43 + i * 0.133, base if i == 0 else light)
    belt(s, 0, -0.213, 2.693, 2.04, 0.171, 0.171, ivory if traditional else metal)
    belt(s, 0, -0.365, 2.865, 2.273, 0.408, 0.109, light if traditional else cool)
    if traditional:
        for i in range(-4, 5):
            s.box(i * 0.201, -0.29, 2.799, 0.104, 0.145, 0.093, ivory)
    mesh.finish()


def garage():
    mesh, s = piece("SectionDoor")
    belt(s, 0, -0.034, -0.48, 2.491, 0.04, 3.385, light)
    s.panel(0, -0.036, -0.472, 2.23, 2.943, "514e47")
    for k in (-1, 1):
        s.box(1.136 * k, -0.127, -0.411, 0.143, 0.132, 3.008, ivory)
    for j in range(6):
        h = -0.478 + j * 0.482
        s.panel(0, -0.043, h, 2.156, 0.469, light)
        for i in range(-1, 2):
            s.panel(i * 0.704, -0.047, h + 0.074, 0.657, 0.33, base)
            if j == 5:
                s.panel(i * 0.704, -0.052, h + 0.111, 0.586, 0.249, GLASS, NAVY)
            else:
                s.panel(i * 0.704, -0.049, h + 0.111, 0.584, 0.249, ivory)
    belt(s, 0, -0.171, 2.431, 2.445, 0.168, 0.151, ivory)
    mesh.finish()


def lintel(name, ornate):
    mesh, s = piece(name)
    belt(s, 0, -0.083, -0.53, 2.5, 0.086, 0.52, light)
    belt(s, 0, -0.174, -0.566, 2.5, 0.175, 0.086, base)
    belt(s, 0, -0.301, -0.153, 2.5, 0.323, 0.153, ivory)
    if ornate:
        belt(s, 0, -0.214, -0.241, 2.5, 0.216, 0.073, ivory)
        for i in range(10):
            s.box(-1.125 + i * 0.25, -0.156, -0.335, 0.101, 0.116, 0.11, ivory, faces="flrb")
        for k in (-1, 1):
            s.box(k * 1.102, -0.263, -0.442, 0.171, 0.245, 0.29, ivory)
    mesh.finish()


def escape():
    mesh, s = piece("IronLanding")
    belt(s, 0, -0.896, -0.055, 2.411, 0.904, 0.081, metal)
    for k in (-1, 1):
        u = s.sub(k * 1.18, -0.45, 0, k)
        u.box(0, -0.022, 0.955, 0.91, 0.044, 0.054, metal)
        u.box(0, -0.016, 0.24, 0.9, 0.036, 0.036, metal)
        for j in range(6):
            u.box((j - 2.5) * 0.169, -0.014, 0, 0.022, 0.028, 0.983, metal, faces="flrk")
        s.box(k * 1.17, -0.891, 0, 0.041, 0.044, 0.983, metal)
        s.box(0.635 + k * 0.312, -0.956, 0, 0.04, 0.042, 3.2, metal, faces="flrk")
    for h in (0.212, 0.937):
        s.box(0, -0.896, h, 2.407, 0.058, 0.055, metal)
    for j in range(15):
        s.box((j - 7) * 0.155, -0.888, 0.037, 0.022, 0.029, 0.911, metal, faces="flrk")
    for k in range(10):
        s.box(0.635, -0.943, 0.156 + 0.32 * k, 0.642, 0.034, 0.032, cool, faces="ftbk")
    mesh.finish()


def equipment(name, tall):
    # One normalized screen box per observed elevated cluster. The feet
    # extend into the membrane to hide the variable base under the housing.
    mesh, s = piece(name)
    s.box(0, -0.485, -0.37, 0.97, 0.97, 1.34, "5a5d60", "c1bbb3")
    s.box(0, -0.5, 0.937, 1, 1, 0.063, "575b60", "aeada8")
    for i in range(4):
        a = i * tau / 4
        f = s.sub(0, 0, cos(a), sin(a))
        f.panel(0, -0.488, 0.359, 0.78, 0.433, "474a51")
        for k in range(6):
            f.panel(0, -0.49, 0.389 + 0.067 * k, 0.77, 0.02, "898989")
        for k in [-1, 1]:
            f.panel(k * 0.323, -0.492, -0.031, 0.014, 0.973, "bebab2")
    if tall:
        s.box(-0.165, -0.37, 1, 0.508, 0.538, 0.06, "746c63", "99938b")
        s.box(0.237, 0.134, 1, 0.259, 0.269, 0.148, "797a76", "9ea6aa")
    else:
        for x in (-0.208, 0.208):
            s.round(x, 0, 1, 0.186, 0.058, 10, "595653")
            s.round(x, 0, 1.058, 0.141, 0.019, 10, "343942")
            for j in range(-3, 4):
                s.slab(x, j * 0.036, 1.079, 0.229, 0.012, "797775")
    mesh.finish()


def canopy():
    # Distant canopies sample the leaf and bark atlas created in foliage.py.
    # A canopy is eight metres tall before scaling to the ALS observations.
    mesh, s = piece("Grove")
    for i in range(2):
        a = i * tau / 4
        frame = s.sub(0, 0, cos(a), sin(a))
        frame.panel(0, 0, -0.5, 0.38, 5.1, "a08f74")
        mesh.uv[-4:] = [(0.01, 0.02), (0.09, 0.02), (0.09, 0.228), (0.01, 0.228)]
    for i in range(7):
        a = i * 2.39996
        dx, dy = cos(a), sin(a)
        lo, hi = (3.0, 8.0) if i == 6 else (1.82, 6.29 + i * 0.22)
        reach = 0 if i == 6 else 2.58
        mesh.add(
            [
                (dx * 2.02, dy * 2.02, lo),
                (-dx * 2.02, -dy * 2.02, lo),
                (-dx * 2.29 + dy * reach, -dy * 2.29 - dx * reach, hi),
                (dx * 2.29 + dy * reach, dy * 2.29 - dx * reach, hi),
            ],
            "8aa69a",
            "d2ead6",
        )
        u = (384 * (i % 4) + 4) / 1536
        mesh.uv[-4:] = [(u, 0.258), (u + 0.244, 0.258), (u + 0.244, 0.988), (u, 0.988)]
    mesh.finish()


if __name__ == "__main__":
    projecting_window("HouseSash", True)
    projecting_window("Oriel", False)
    projecting_window("BoxBay", False, True)
    doorway("TimberDoor", True)
    doorway("EntryDoor", False)
    garage()
    lintel("Entablature", True)
    lintel("Parapet", False)
    escape()
    canopy()
    equipment("LiftHead", True)
    equipment("RoofEnclosure", False)
    bpy.ops.export_scene.gltf(
        filepath=str(ROOT / "public/models/fronts.glb"),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_texcoords=True,
        export_animations=False,
        export_yup=True,
        export_cameras=False,
    )
