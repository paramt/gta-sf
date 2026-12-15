"""Site-specific San Francisco landmarks. Run blender -b -t 4 -P tools/icons.py.

Local axes are east (x), north (y), up (z) before the site rotation in
src/icons.js. Measurements are in meters. Footprint and podium dimensions
come from DataSF ynuv-fyni and OpenStreetMap building:part outlines. Heights
are architectural tops, including the masts where those form the skyline.
Photographic references: the San Francisco high-rise list on Wikipedia,
the architects' project pages and https://gracecathedral.org/architecture/.
Only geometry authored here ships in the GLB.

Each facade has an integral count of bays and floors in its UVs. _ARCH is
the surface treatment in src/icons.js. This keeps the lights, blinds and
glass framing registered to the structure, including all sloping setbacks.
"""

from functools import lru_cache
from math import sin, cos, tau, pi, hypot, dist, radians
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
OUTPUT = Path(__file__).resolve().parents[1] / "public/models/icons.glb"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
mat = bpy.data.materials.new("Architectural finish")
if not mat.node_tree:
    mat.use_nodes = True
node = mat.node_tree.nodes.new("ShaderNodeVertexColor")
node.layer_name = "Color"
mat.node_tree.links.new(node.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])

(
    STONE,
    GLAZE,
    RIBBON,
    SQUARE,
    FLUTES,
    APARTMENT,
    SASH,
    HOTEL,
    GRID,
    DECO,
    LOBBY,
    WOOD,
    ROOF,
    PANE,
    LAMP,
    RED,
    BRASS,
    STAINED,
    SCREEN,
    TILE,
) = range(20)
cloud, silver, rail, coal = "D2D1C8", "ADBAC4", "696D72", "363E49"
bronze, pearl, granite, cement = "957657", "E2DAC9", "8D8580", "AAA89E"
navy, marine, aqua, smoke = "344D5F", "42697E", "508393", "475763"
lamps, safety = ("FFE8AD", LAMP), ("E14022", RED)
verts, faces, colors, uv, attr = [], [], [], [], []
total = 0


@lru_cache(maxsize=None)
def rgb(hexcode):
    return tuple(int(hexcode[i : i + 2], 16) / 255.0 for i in (0, 2, 4)) + (1.0,)


def face(points, finish, u=1, v=1, coords=None):
    count = len(points)
    if count < 3:
        return
    if isinstance(finish, str):
        finish = (finish, STONE)
    color, style = finish
    start = len(verts)
    faces.append(tuple(range(start, start + count)))
    verts.extend(points)
    attr.extend([style] * count)
    colors.extend(rgb(color) * count)
    if coords:
        uv.extend(coords)
    elif count == 4:
        uv.extend([0, 0, u, 0, u, v, 0, v])
    else:
        uv.extend([0, 0] * count)


def save(name):
    global total
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    assert not data.validate(), "Invalid mesh: " + name
    data.materials.append(mat)
    data.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    data.color_attributes["Color"].data.foreach_set("color_srgb", colors)
    data.attributes.new(name="_ARCH", type="FLOAT", domain="POINT")
    data.attributes["_ARCH"].data.foreach_set("value", attr)
    data.uv_layers.new(name="Bays").data.foreach_set("uv", uv)
    data.update()
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, data))
    ntri = sum(len(f) - 2 for f in faces)
    total += ntri
    print(f"{name:18}  {ntri:6} tris   {max(v[2] for v in verts):6.2f} m")
    for a in (verts, faces, colors, attr, uv):
        a.clear()


def rect(w, d, x=0, y=0, cut=0):
    a, b = w / 2, d / 2
    if cut:
        p, q = a - cut, b - cut
        return [
            (x + i, y + j)
            for i, j in [(-p, -b), (p, -b), (a, -q), (a, q), (p, b), (-p, b), (-a, q), (-a, -q)]
        ]
    return [(x - a, y - b), (x + a, y - b), (x + a, y + b), (x - a, y + b)]


def oval(x, y, rx, ry, n=16, angle=0):
    return [(x + rx * cos(i * tau / n + angle), y + ry * sin(i * tau / n + angle)) for i in range(n)]


def expand(ring, factor, x=0, y=0):
    return [(x + (a - x) * factor, y + (b - y) * factor) for a, b in ring]


def loft(bot, top, col, floors=1, pitch=2.2, caps=True, many=False):
    if caps:
        face(bot[::-1], coal)
        face(top, granite if many else col[0] if isinstance(col, tuple) else col)
    for i in range(len(bot)):
        f = col[i] if many else col
        if f is None:
            continue
        a, b, c, d = bot[i - 1], bot[i], top[i], top[i - 1]
        face([a, b, c, d], f, max(1, round(dist(a, b) / pitch)), floors)


def mass(ring, z0, z1, col, floors=1, pitch=2.2, top=None, caps=True, many=False):
    loft(
        [(x, y, z0) for x, y in ring], [(x, y, z1) for x, y in (top or ring)], col, floors, pitch, caps, many
    )


def block(x, y, z0, z1, w, d, col, cut=0, floors=1, pitch=2.2):
    mass(rect(w, d, x, y, cut), z0, z1, col, floors, pitch)


def post(x, y, z0, z1, r, col, count=8, tip=None):
    if tip is not None and tip <= 0.001:
        ring = oval(x, y, r, r, count)
        for i, (a, b) in enumerate(ring):
            face([(*ring[i - 1], z0), (a, b, z0), (x, y, z1)], col)
    else:
        mass(oval(x, y, r, r, count), z0, z1, col, top=oval(x, y, tip, tip, count) if tip else None)


def bar(start, end, w, col, d=0):
    a, b = Vector(start), Vector(end)
    n = (b - a).normalized()
    u = Vector((1, 0, 0)) if abs(n.z) > 0.9999 else Vector((0, 0, 1)).cross(n).normalized()
    v = n.cross(u)
    offsets = [(u * i * (d or w) + v * j * w) / 2 for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
    loft([a + off for off in offsets], [b + off for off in offsets], col)


def cap(ring, z, col, thickness=0.28, h=0.53):
    # Raised exterior coping with dark metal flashing on the inside.
    for j, p in enumerate(ring):
        bar((*ring[j - 1], z), (*p, z), h, col, thickness)


def rooftop(x, y, z, w, d, h=3, col=cement, beacon=True):
    block(x, y, z - 0.2, z + h, w, d, (col, SCREEN), floors=1, pitch=2)
    block(x, y, z + h, z + h + 0.22, w + 0.31, d + 0.31, rail)
    for s in [-1, 1]:
        for k in range(2):
            a, b = x + w * s * 0.25, y + d * (0.22 - k * 0.44)
            r = min(w, d) * 0.131
            post(a, b, z + h + 0.18, z + h + 0.55, r, coal)
            post(a, b, z + h + 0.52, z + h + 0.6, r * 0.61, rail)
    if beacon:
        post(x - w * 0.443, y + d * 0.44, z + h, z + h + 0.7, 0.17, rail, 5)
        post(x - w * 0.443, y + d * 0.44, z + h + 0.7, z + h + 0.96, 0.2, safety, 5)


def letters(text, x, y, z, w, h, finish, west=False):
    """Bake simple lettering from Blender's built-in Bfont into this mesh."""
    curve = bpy.data.curves.new("Inscription", type="FONT")
    curve.body = text
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.space_character = 1.18
    curve.resolution_u = 3
    temp = bpy.data.objects.new("Inscription", curve)
    bpy.context.scene.collection.objects.link(temp)
    evaluated = temp.evaluated_get(bpy.context.evaluated_depsgraph_get())
    data = evaluated.to_mesh()
    data.calc_loop_triangles()
    a, b = max(v.co.x for v in data.vertices), max(v.co.y for v in data.vertices)

    def p(v):
        u, t = w * 0.5 * v.co.x / a, h * 0.5 * v.co.y / b
        return (x, y - u, z + t) if west else (x + u, y, z + t)

    for tri in data.loop_triangles:
        face([p(data.vertices[i]) for i in tri.vertices], finish)
    evaluated.to_mesh_clear()
    bpy.data.objects.remove(temp, do_unlink=True)
    bpy.data.curves.remove(curve)


def entry(x, y, w, z=0, s=-1, tint=rail):
    """Entrance on a local north / south wall."""
    block(x, y + s * 0.08, z - 0.65, z + 3.65, w, 0.34, (navy, LOBBY), pitch=1.23)
    block(x, y + s * 1.38, z + 3.64, z + 3.94, w + 1.88, 2.96, tint)
    block(x, y + s * 2.816, z + 3.59, z + 3.65, w + 1.49, 0.12, lamps)
    for side in [-1, 1]:
        a = x + side * (w / 2 - 0.05)
        block(a, y + s * 0.28, z - 0.41, z + 3.59, 0.21, 0.47, tint)
        bar((a, y, z + 5.48), (a, y + s * 2.63, z + 3.94), 0.061, silver)
        block(x + side * 0.17, y + s * 0.31, z + 0.93, z + 1.74, 0.048, 0.08, (bronze, BRASS))


def lobby(ring, z, trim=cement, spacing=5.4, front=True, base=-10):
    mass(ring, base, 0.25, granite)
    mass(ring, 0.25, z, (navy, LOBBY), 1, 1.44)
    for i, (a, b) in enumerate(ring):
        x, y = ring[i - 1]
        count = max(1, round(hypot(x - a, y - b) / spacing))
        for k in range(count):
            u = x + (a - x) * k / count
            v = y + (b - y) * k / count
            block(u, v, -0.83, z + 0.1, 0.63, 0.63, trim)
    if front:
        y = min(p[1] for p in ring)
        entry(0, y, 7.4, tint=trim)


def ribs(w, d, z0, z1, col, pitch=3.1, thick=0.36, x=0, y=0):
    for sign in [-1, 1]:
        for ax, span in enumerate([w, d]):
            count = max(1, round(span / pitch))
            for j in range(count + 1):
                p = span * (j / count - 0.5)
                u, v = (x + p, y + sign * d / 2) if not ax else (x + sign * w / 2, y + p)
                if ax and not j % count:
                    continue
                block(u, v, z0, z1, thick, thick, col)


def tower(name, w, d, h, n, col, kind, pitch=2.9, trim=cement, cut=0, base=7.3, rib=0, toph=4.2):
    ring = rect(w, d, cut=cut)
    lobby(expand(ring, 0.951), base, trim, front=name != "market333")
    if name == "market333":
        entry(0, d * 0.4755, 6.28, s=1)
    mass(ring, base, h - toph, (col, kind), n - 2, pitch)
    mass(ring, base - 0.37, base + 0.31, trim)
    if rib:
        ribs(w, d, base - 0.32, h - toph, trim, rib)
    mass(ring, h - toph, h - 0.34, trim)
    cap(ring, h - 0.31, trim)
    rooftop(0, 0, h - 0.32, w * 0.49, d * 0.48, 0.37, rail, False)
    save(name)


def california555():
    # Inclined granite bays on all four faces. Overscale diagonal blades
    # at the corners are continuous between lobby and upper cornice.
    red, edge = "815950", "AC7963"
    corners = [
        (30.5, -21.7),
        (36.9, -15.2),
        (30.7, -6.15),
        (32.8, -3.08),
        (30.7, 0),
        (32.8, 3.08),
        (30.7, 6.15),
        (36.9, 15.2),
        (30.5, 21.7),
    ]
    teeth = [(j * 3.05, -(19.83 if j % 2 else 21.88)) for j in range(-9, 10)]
    ring = teeth + corners + [(-x, -y) for x, y in teeth + corners]
    lobby(rect(59, 31), 10, red)
    mass(ring, 9.5, 10.4, red)
    mass(ring, 10.4, 217.3, (red, SQUARE), 48, 3.4)
    mass(ring, 217.3, 225.7, (red, SCREEN), 1, 2.07)
    cap(ring, 225.63, edge)
    for x, y in ring:
        if abs(y) > 21 or abs(x) > 32:
            block(x, y, 9.7, 225.92, 0.51, 0.51, edge)
    for s in [-1, 1]:
        for t in [-1, 1]:
            corner = [(s * x, t * y) for x, y in [(21.4, 15.1), (30.6, 21.92), (37.04, 15.2), (30.65, 6.05)]]
            mass(corner, -7, 225.96, (red, FLUTES), 51, 1.8)
            for j in [1, 2]:
                x, y = corner[j]
                block(x, y, -7, 226, 0.68, 0.68, edge)
        # Black mechanical levels break the copper curtain wall.
        for z in [66.5, 126.2, 185.4]:
            for a, b in zip(teeth, teeth[1:]):
                bar((a[0], a[1] * s, z), (b[0], b[1] * s, z), 1.32, "543F39", 0.27)
    roof = [(x * 3.05, (-8.7 if x % 2 else -10.73)) for x in range(-7, 8)]
    roof = roof + [(25.83, -6), (24.21, 0), (25.83, 6)]
    roof += [(-x, -y) for x, y in roof]
    mass(roof, 225.71, 237.1, (red, FLUTES), 3, 1.4)
    cap(roof, 237.12, edge)
    for s in [-1, 1]:
        post(22 * s, 4, 237, 237.4, 0.31, safety)
    block(0, -15.7, 4.1, 6.33, 5.92, 0.85, red)
    letters("555", 0, -16.18, 5.14, 3.93, 1.61, (pearl, BRASS))
    save("cal555")


def center345():
    pale, warm = "C9C3B8", "ABA294"
    lobby(rect(83, 39), 7.8, pale)
    mass(rect(84.4, 41.8), 7.8, 20, (pale, SQUARE), 3, 3.22)
    # The two rotated square wings and the skybridges between the hotel rooms.
    for sign in [-1, 1]:
        wing = oval(sign * 20.4, 0, 13.4, 13.2, 4)
        mass(wing, 20, 162.7, (pale, SQUARE), 34, 2.97)
        mass(wing, 162.7, 171.6, (warm, SCREEN), 2, 2.1)
        mass(wing, 171.6, 176.1, (pale, SQUARE), 1, 2.97)
        cap(wing, 176.1, cloud)
        mass(oval(sign * 20.4, 0, 11.42, 11.42, 4), 176.1, 179.8, (warm, SCREEN))
        for p in wing:
            block(*p, 20, 176.42, 0.74, 0.74, cloud)
        mass(oval(8.88 * sign, 0, 6.35, 6.35, 4), 20, 184, (warm, FLUTES), 38, 1.4)
        for h, w in [(194.8, 3.64), (203, 2.48)]:
            mass(oval(sign * 3.34, 0, w, w, 4), h - 19, h, (warm, FLUTES), 5, 1.21)
        post(sign * 3.34, 0, 203, 211.52, 0.26, rail, 6, 0.14)
        post(sign * 3.34, 0, 211.45, 211.8, 0.24, safety)
        for q in [-1, 1]:
            slab = [(q * x, sign * y) for x, y in [(2.12, 4.43), (19.83, 4.43), (11.18, 13.37), (2.12, 9.11)]]
            mass(slab, 20.1, 149.1, (pale, SQUARE), 31, 2.68)
    block(0, 0, 19.89, 136, 18.7, 13.71, (marine, GLAZE), 29, 1.84)
    for k in range(7):
        block(0, 0, 137 + 6.52 * k, 142.93 + 6.52 * k, 13.21, 8.04, (marine, GLAZE), floors=2)
        block(0, 0, 137 + 6.52 * k, 137.39 + 6.52 * k, 13.3, 8.33, silver)
    save("cal345")


def fremont181():
    # Eccentric diagrid. The crown is an asymmetrical glass veil around the
    # mechanical plant. Steel braces flatten in two different planes.
    silverwhite = "CECAC0"
    base = [(-16.43, -20), (17.6, -20), (17.6, 6), (7.28, 6), (7.28, 20), (-16.43, 20)]
    lobby(base, 9.2, silverwhite, 6.12)
    mass(base, 9.2, 22.62, (marine, GLAZE), 3, 1.59)
    bounds = [(0, 16.7, 18.5), (93, 16.7, 15.74), (136.9, 15.54, 15.5), (200.1, 13.79, 14.34)]
    corners = [rect(w * 2, d * 2) for _, w, d in bounds]
    for k, (h, a, b) in enumerate(bounds[:-1]):
        t = bounds[k + 1][0]
        z = 22.62 if not k else h
        lo, hi = corners[k], corners[k + 1]
        mass(lo, z, t, ("537987", GLAZE), [16, 10, 22][k], 1.434, hi)
        for i, p in enumerate(lo):
            bar((*p, z), (*hi[i], t), 0.77, silverwhite)
            a = lo[i - 1]
            q = hi[i - 1]
            if k == 1:
                mid = tuple((p[j] + a[j] + hi[i][j] + q[j]) * 0.25 for j in range(2))
                for v, h0 in [(p, z), (a, z), (hi[i], t), (q, t)]:
                    bar((*v, h0), (*mid, 116.2), 0.92, silverwhite)
            else:
                bottom = (lo[i], lo[i - 1])[i % 2]
                top = (hi[i - 1], hi[i])[i % 2]
                bar((*bottom, 6 if k == 0 else z), (*top, t), 1.04, silverwhite)
                if k == 0:
                    # Secondary diagonal meets the main brace at midspan.
                    q = (lo[i - 1], lo[i])[i % 2]
                    v = (hi[i], hi[i - 1])[i % 2]
                    bar((*q, 22.62), (*v, t), 0.73, silver)
        cap(hi, t, silverwhite, 0.79, 0.91)
    for z, w, d in [(96, 33.67, 31.54), (135.3, 31.3, 31.41)]:
        block(0, 0, z, z + 1.74, w, d, rail)
    last = corners[-1]
    heights = [229.4, 214.7, 201.44, 218.3]
    for i, p in enumerate(last):
        a = last[i - 1]
        face([(*a, 200.2), (*p, 200.2), (*p, heights[i]), (*a, heights[i - 1])], ("7796A0", SCREEN), 21, 5)
        bar((*a, heights[i - 1]), (*p, heights[i]), 0.52, silverwhite)
        bar((*p, 200), (*p, heights[i]), 0.73, silverwhite)
    rooftop(0, 0, 200.1, 17, 19, 11)
    post(*last[0], 229.2, 246.62, 0.47, silver, 8, 0.13)
    post(*last[0], 246.54, 246.9, 0.2, safety)
    block(0, -20.16, 3.7, 4.83, 8.51, 0.17, rail)
    letters("181 FREMONT", 0, -20.29, 4.19, 6.02, 0.61, (pearl, LAMP))
    save("fremont181")


def california101():
    # The western stone wing is an irregular wedge. Atrium glazing follows
    # its cut face, joining the cylinder along a diagonal.
    ring = [(-41.2, -41.5), (-12.1, -41.5), (-12.1, -22.77), (-16.9, -5), (-8, 8), (-41.2, 41.65)]
    mass(ring, -7.5, 9.58, (navy, LOBBY), 2, 1.77)
    mass(ring, 9.58, 86.31, [(granite, SQUARE)] * 5 + [(marine, GLAZE)], 19, 2.6, many=True)
    cap(ring, 86.36, silver)
    x, y = 12.08, -10.27
    ring = oval(x, y, 28.75, 27.45, 72)
    mass(expand(ring, 0.88, x, y), -6, 12.8, (navy, LOBBY), 2, 1.63)
    mass(ring, 12.8, 181.64, ("3A556D", GLAZE), 45, 1.27)
    for i, p in enumerate(ring):
        if i % 2 == 0:
            post(*p, -4 if i % 9 == 0 else 12.2, 182.13, 0.62 if i % 9 == 0 else 0.16, silver, 5)
    for h in [13, 46, 83, 119, 149, 181.9]:
        mass(expand(ring, 1.009, x, y), h - 0.19, h + 0.14, silver, caps=False)
    cap(ring, 182.15, rail, 0.51, 0.58)
    rooftop(9, -12, 181.67, 28, 18, 0.69, rail, False)
    bar((-41, 41.72, 9), (-8, 8.1, 85.1), 1.11, silver)
    save("cal101")


def fremont50():
    glass = "A0A6A3"
    lobby(rect(49.6, 35.8, cut=3.93), 8.76, granite)
    # Three nested bands of punched stone, with recessed service floors.
    z = 8.76
    for w, d, t, n in [(52.2, 38.5, 67.21, 15), (50.7, 36.4, 121.03, 13), (49.6, 35.17, 177.95, 13)]:
        r = rect(w, d, cut=4.28)
        mass(r, z, t - 4.62, (glass, SQUARE), n, 3.36)
        mass(r, t - 4.62, t, (glass, FLUTES), 1, 3.36)
        for p in r:
            block(*p, z, t, 0.39, 0.39, silver)
        cap(r, t - 0.11, silver, 0.31, 0.54)
        z = t
    mass(rect(45.36, 32.32, cut=4.2), z, 183, (cement, SCREEN), 1, 1.66)
    save("fremont50")


def millennium():
    ring = [
        (-23.6, -13.1),
        (-13.6, -13.1),
        (-13.6, -16.4),
        (23.6, -16.4),
        (23.6, 14.65),
        (10.2, 14.65),
        (8.8, 16.37),
        (-11.4, 16.37),
        (-12.79, 14.33),
        (-23.6, 14.33),
    ]
    lobby(ring, 6.5, silver, 6.6)
    mass(ring, 6.5, 180.9, ("476C86", APARTMENT), 55, 2.81)
    top = [(*p, 188.35 + p[0] * 0.332) for p in ring]
    loft([(*p, 180.9) for p in ring], top, ("517688", GLAZE), 3, 1.75, caps=False)
    for i, p in enumerate(ring):
        bar((*p, 6.5), top[i], 0.49, silver)
        bar(top[i - 1], top[i], 0.68, cloud)
    # The upper parapet slopes up to the northeast. It surrounds mechanical
    # grilles and a narrower enclosure on the high side.
    rooftop(6, 0, 180.9, 21, 19, 3.6)
    for i in [-1, 1]:
        x = i * 8.23
        block(x, -16.5, 6.5, 188.24 + 0.332 * x, 0.65, 0.58, silver)
    save("millennium")


def avery():
    ring = [
        (-21.7, -28.52),
        (17.8, -28.52),
        (21.6, -13.72),
        (19.2, 28.7),
        (3.8, 17.3),
        (2.32, 17.3),
        (2.32, 5.09),
        (-21.7, 5.09),
    ]
    lobby(ring, 6.1, coal)
    mass(ring, 6.1, 28, ("67686A", GRID), 6, 2.48)
    cap(ring, 28, rail)
    # The tall volume occupies the southwest half of the lot.
    ring = [(-21.6, -28.61), (17.54, -28.26), (17.07, 5.47), (-15.12, 4.84)]
    mass(ring, 27.93, 181.21, ("315977", GLAZE), 47, 1.54)
    for i, p in enumerate(ring):
        a = ring[i - 1]
        n = 11 if i % 2 else 9
        for j in range(n):
            u, v = a[0] + (p[0] - a[0]) * j / n, a[1] + (p[1] - a[1]) * j / n
            block(u, v, 123 + 3.8 * ((j + i) % 5), 187.98, 0.4, 0.43, "7D9AAF")
    mass(ring, 181.21, 187.3, ("244968", SCREEN))
    rooftop(-0.43, -10.46, 187.26, 21.57, 17.5, 0.45, rail, False)
    cap(ring, 188.11, "6B859D")
    save("avery")


def park_tower():
    base = [(-27.33, -28.1), (27.25, -28.1), (27.25, 28.22), (-3.2, 23), (-27.33, 13.21)]
    lobby(base, 8.7, silver)
    mass(base, 8.7, 38.1, ("61859B", GLAZE), 7, 1.6)
    mid = rect(54.65, 33.18, 0, -11.34)
    mass(mid, 38.1, 108.6, ("466D88", GLAZE), 16, 1.63)
    r = rect(42.12, 33.46, 6.1, -11.3)
    mass(r, 108.6, 176.6, ("426680", GLAZE), 16, 1.6)
    # Projecting, double-height loggias on the bay side.
    for k in range(7):
        z = 108.7 + k * 9.46
        block(6.03, -21.5, z, z + 0.62, 42.5, 13.45, cloud)
        block(6.03, -28.26, z + 0.61, z + 1.93, 42.38, 0.17, ("75899A", PANE))
        for x in [-14.54, 26.6]:
            block(x, -27.11, z + 0.64, z + 9.5, 0.39, 0.37, silver)
        block(6, -28.09, z + 1.93, z + 9.1, 41.05, 0.12, ("213D57", GLAZE), floors=2, pitch=1.35)
    for p in r:
        block(*p, 38.13, 176.87, 0.36, 0.36, silver)
    mass(rect(42.2, 20.28, 6.1, -4.76), 176.6, 184.48, ("46647F", SCREEN))
    save("parkTower")


def rincon_towers():
    for north in [False, True]:
        if north:
            ring = [
                (19.1, -11.6),
                (12.6, -12.2),
                (12.5, -14.5),
                (-16.7, -16.1),
                (-16.6, -8),
                (-19, -7.2),
                (-19, 12.6),
                (2.6, 16.1),
                (19, 13.3),
            ]
            x, y, h, n = -1.62, 2.91, 165, 41
        else:
            ring = [
                (-12.9, 25.01),
                (-1.3, 25.01),
                (-1.3, 13.54),
                (41, 13.54),
                (41, -22),
                (34, -22),
                (32, -24.8),
                (19.7, -27.5),
                (8.3, -27.3),
                (5.2, -26.4),
                (0.5, -21.4),
                (-4, -21.4),
                (-15.7, -23.4),
                (-30.7, -23.4),
                (-30.7, -27.1),
                (-41, -27.1),
                (-38.1, 22.41),
            ]
            x, y, h, n = 17.12, -16.8, 184.4, 50
        lobby(ring, 5.5, granite, 6.87, front=False, base=-14)
        mass(ring, 5.5, 15.33, ("887E75", GRID), 3, 3.2)
        cap(ring, 15.37, cement)
        sign = -1 if north else 1

        def pos(u, v):
            return (x + sign * u, y + sign * v)

        wall = [
            pos(a, b)
            for a, b in [
                (16, -7.5),
                (9, -10.3),
                (-8.6, -10.5),
                (-8.6, -8),
                (-12.8, -6),
                (-15.6, -2),
                (-16, 1),
                (-14, 5),
                (-9.6, 8.62),
                (-6.2, 10.1),
                (-1.2, 10.9),
                (5.3, 10.81),
                (9.41, 10.17),
                (16, 8.16),
            ]
        ]
        mass(wall, 15.36, h - 9.75, ("377987", APARTMENT), n, 2.59)
        for k in [0, 2, 6, 10, 13]:
            block(*wall[k], 15.36, h - 9.36, 0.45, 0.44, cloud)
        a, b = pos(3.29, -10.62)
        block(a, b, 15.34, h - 8.23, 1.36, 0.91, coal)
        for k in range(n):
            z = 15.36 + (h - 25.11) * k / n
            block(a, b, z, z + 0.21, 2.6, 1.28, cloud)
        # Rounded, ribbed mechanical enclosure with the narrow side mast.
        upper = [
            pos(a, b)
            for a, b in [
                (9, -9.93),
                (-8.5, -9.93),
                (-13.34, -4),
                (-13.34, 2),
                (-8.7, 7),
                (-4, 9),
                (3.1, 9),
                (9, 7.6),
            ]
        ]
        mass(upper, h - 9.76, h - 0.29, (rail, SCREEN), 2, 1.25)
        cap(upper, h - 0.28, cloud)
        for k in range(5):
            cap(upper, h - 1.76 - k * 1.73, silver, 0.2, 0.21)
        a, b = pos(9, -1)
        block(a, b, h - 10.61, h, 1.68, 18.3, cloud)
        save("harrison" if north else "rincon")


def embarcadero():
    # Portman's staggered north-south slabs. Widths, shifts and depths were
    # measured independently from each surveyed building part.
    designs = [
        (
            1,
            173.4,
            [
                (-4.57, 13.68, 41.5, 5.7, 154.4),
                (-5.25, 8, 64.4, 6.2, 165.7),
                (-1.2, 0, 72.8, 10.4, 173.4),
                (3.3, -8, 68.4, 7.5, 162.24),
                (-1, -13.99, 37, 5.9, 155.3),
            ],
        ),
        (2, 130, [(0, 11.8, 79, 10.6, 116.3), (-1.9, 0, 75.1, 13, 130), (3.54, -11.36, 70.8, 11, 118.4)]),
        (
            3,
            130,
            [(0, 12.45, 78.8, 10.14, 119.3), (1.52, 1.8, 76, 11.6, 130), (-3, -10.6, 72.8, 14.2, 116.2)],
        ),
        (
            4,
            173.7,
            [
                (1.12, 16, 51, 5.7, 150.22),
                (-0.57, 9.47, 58.6, 7.21, 161.33),
                (0, 0, 63.5, 11.46, 173.7),
                (-0.63, -8.45, 59.3, 6.49, 162.12),
                (-1.8, -15, 56.7, 7.59, 151.2),
            ],
        ),
    ]
    for index, height, slabs in designs:
        w, d = [None, (75, 33), (79, 34), (79, 35), (63, 37)][index]
        if index in [2, 3]:
            # The retail plinth and overhead pedestrian bridges are part of
            # these two DataSF footprints. Keep the crossing lanes open below.
            podium = rect(80.1, 80, 0, -20, 1.88)
            lobby(podium, 5.53, cement, 6.2)
            mass(podium, 5.53, 14.17, ("817970", RIBBON), 2, 1.83)
            for z in [5.53, 9.64, 14.17]:
                cap(podium, z, granite, 1.12, 0.83)
            # Exactly one overhead link per gap. The neighboring lobby
            # roofs at either end are surveyed independently in the city.
            links = [(-52.1, -6.3, 24.38), (51.7, -25.06, 23.53)] if index == 2 else [(55.37, -32.4, 31.4)]
            for x, y, length in links:
                block(x, y, 8.1, 9, length, 6, cement)
                for a in [-2.91, 2.91]:
                    block(x, y + a, 9, 10.24, length, 0.23, rail)
        else:
            lobby(rect(w * 0.95, d * 0.87), 10.23, granite)
        for x, y, width, depth, h in slabs:
            z = 14.2 if index in [2, 3] else 10.23
            ring = rect(width, depth, x, y)
            mass(ring, z, h - 4.1, ("37434E", RIBBON), round((h - 4.1 - z) / 3.69), 1.586)
            mass(ring, h - 4.1, h - 0.27, ("464949", SCREEN))
            cap(ring, h - 0.27, cement, 0.58, 0.54)
            for px, py in ring:
                block(px, py, z, h, 0.55, 0.55, cement)
            for s in [-1, 1]:
                block(x, y + s * (depth * 0.5 + 0.04), h - 4.65, h - 3.95, width, 0.27, cloud)
            if h == height:
                block(x, y, h - 3.4, h - 0.13, width * 0.51, depth + 0.24, (cement, FLUTES))
                post(x - width * 0.46, y, h - 0.26, h + 0.28, 0.26, safety)
        save("emb" + str(index))


def montgomery44():
    ring = [(-24.86, -24.56), (-4.6, -24.56), (-4.6, 3.41), (24.97, 3.41), (24.97, 24.59), (-24.86, 24.59)]
    lobby(ring, 8.26, silver, front=False)
    entry(0, 24.59, 8, s=1)
    mass(ring, 8.26, 169.18, ("303F50", FLUTES), 41, 2.83)
    for i, p in enumerate(ring):
        x, y = ring[i - 1]
        n = round(dist(p, (x, y)) / 2.85)
        for j in range(n):
            a, b = x + j * (p[0] - x) / n, y + j * (p[1] - y) / n
            block(a, b, 8.24, 172.3, 0.62, 0.62, "CACBC6")
    mass(ring, 169.18, 172.29, ("A5ABB0", SCREEN))
    save("mont44")


def front_street():
    # The southeast facade is sawtoothed both in plan and in elevation.
    ring = [
        (-11.54, 27.53),
        (-11.54, -10),
        (-0.7, -26.91),
        (5, -26.9),
        (5, -21.7),
        (11, -21.7),
        (11, -17),
        (17.4, -17),
        (17.4, -12.33),
        (23.2, -12.33),
        (23.2, -7.2),
        (29.5, -7.2),
        (29.5, 27.53),
    ]
    lobby(ring, 6.1, cloud, front=False)
    entry(2.9, -21.7, 4.56)
    mass(ring, 6.1, 100, ("353F47", RIBBON), 22, 2.19)
    for i in range(6):
        y = ring[2 + i * 2][1]
        z = 100 + i * 10.66
        # Cut the sloping edge back one bay every two floors.
        r = [(-11.54, 27.53), (-11.54, max(y, -10))] + ring[2 + i * 2 :]
        if r[1] == r[2]:
            del r[1]
        mass(r, z, z + 7.82, ("39434D", RIBBON), 2, 2.02)
        mass(r, z + 7.82, z + 10.65, cloud)
        cap(r, z, cloud, 0.34, 0.45)
    save("front1")


def bush333():
    ring = [
        (13.7, 20.7),
        (13.7, 15.91),
        (18.44, 15.91),
        (18.44, 11.34),
        (22.95, 11.34),
        (22.95, -11.34),
        (18.44, -11.34),
        (18.44, -15.91),
        (13.7, -15.91),
        (13.7, -20.7),
    ]
    ring += [(-x, -y) for x, y in ring]
    sand = "AA8F81"
    lobby(ring, 7.32, sand)
    mass(ring, 7.32, 118.6, (sand, GRID), 31, 2.36)
    for p in ring:
        block(*p, 7.33, 118.9, 0.44, 0.44, "BFAC9C")
    for i in range(4):
        r = expand(ring, 0.97 - 0.1 * i)
        z = 118.6 + 7.28 * i
        mass(r, z, z + 7.28, (sand, APARTMENT), 2, 2.31)
        cap(r, z + 7.28, sand)
    block(0, 0, 147.65, 150.9, 20, 17, (granite, SCREEN))
    save("bush333")


def transbay_residential():
    # Four Seasons tower above the historic block at the edge of Yerba Buena.
    ring = [
        (-18.5, 7.42),
        (-12.7, 7.42),
        (-12.7, 18.35),
        (-6.23, 18.35),
        (-6.23, 13.64),
        (18.62, 13.64),
        (18.62, -18.31),
        (-18.5, -18.31),
    ]
    lobby(ring, 7.23, granite)
    mass(ring, 7.23, 148.87, ("737982", APARTMENT), 40, 3.46)
    for x, w in [(-11, 5.2), (2.2, 3.5), (14.3, 6.5)]:
        block(x, -18.45, 7.7, 153.82, w, 0.72, ("928A80", FLUTES), floors=41, pitch=2.4)
    mass(ring, 148.87, 155.5, ("666467", SCREEN))
    save("mission706")
    ring = [
        (-24.46, -30.6),
        (-24, 30.6),
        (17.2, 30.6),
        (17.2, 25),
        (22.6, 25),
        (24.6, 0),
        (19.2, 0),
        (20, -6.22),
        (18.89, -30.6),
    ]
    lobby(ring, 7.12, cement)
    mass(ring, 7.12, 86.4, ("958979", GRID), 22, 2.45)
    cap(ring, 86.48, cement)
    top = rect(33.08, 24.56, -1.33, 8.12)
    mass(top, 86.36, 141.2, ("59737E", APARTMENT), 17, 2.43)
    for a, b in top:
        block(a, b, 86.5, 147.24, 1.32, 1.32, cement)
    mass(top, 141.21, 147.5, ("948477", FLUTES), 1, 1.72)
    save("stRegis")
    ring = [(-31, -19.1), (18, -19.1), (18, -7.38), (31.4, -7.38), (31.4, 19), (-31, 19)]
    lobby(ring, 6.88, coal, front=False)
    entry(-11.8, 19, 6.1, s=1)
    mass(ring, 6.88, 19, ("5D6363", GRID), 4, 2.41)
    cap(ring, 19, rail)
    top = [(23.6, -7.36), (23.6, 19), (-11.1, 19), (-11.1, 1.49), (0.61, -1.09), (10.4, -7.36)]
    mass(top, 19, 131.2, ("426980", APARTMENT), 34, 2.5)
    for p in top:
        block(*p, 19, 133.8, 0.56, 0.54, silver)
    mass(top, 131.2, 134.1, ("41525E", SCREEN))
    save("fremont340")
    ring = rect(44.5, 27.42, 0, 1.24)
    lobby(ring, 7.1, rail, front=False)
    entry(4.33, 14.95, 8.12, s=1)
    mass(ring, 7.1, 17.1, ("385D74", GLAZE), 3, 1.9)
    ring = rect(44.5, 29.9)
    mass(ring, 17.1, 128.12, ("385D74", GLAZE), 34, 1.9)
    for s in [-1, 1]:
        for a in range(6):
            x = (a - 2.5) * 6.84
            block(
                x,
                s * 14.93,
                17.12 + 9 * (a % 4),
                128.81,
                1.96,
                0.33,
                ("607078", FLUTES),
                floors=37,
                pitch=0.82,
            )
        block(s * 8.53, s * 15.11, 17.12, 131, 4.36, 0.58, (rail, SCREEN))
    mass(ring, 128.12, 130.82, ("50697A", SCREEN))
    save("jasper")


def mira():
    # Alternating white projecting bays follow a helical offset up the facade.
    # Model the sawtooth in three dimensions so silhouettes and shadows track it.
    lobby(rect(47.4, 82.8), 6.31, coal)
    mass(rect(47.4, 82.8), 6.31, 20.3, ("52626E", GRID), 4, 2.64)
    cap(rect(47.4, 82.8), 20.3, silver)
    for k in range(33):
        z = 20.3 + 3.25 * k

        def outline(floor):
            pts = []
            for i in range(4):
                axis = i % 2 == 0
                length = 40 if axis else 33
                n = 6 if axis else 5
                for j in range(n):
                    for step in range(2):
                        v = (floor / 10 + 0.18 * i) % 1
                        u = ((j + (0.08 + 0.8 * v) * step) / n - 0.5) * length
                        t = 1.88 * step
                        x, y = [(u, -16.5 - t), (20 + t, u), (-u, 16.5 + t), (-20 - t, -u)][i]
                        pts.append((x, y + 20.4))
            return pts

        p, q = outline(k), outline(k + 1)
        if k % 10 == 9:
            q = p
        mass(p, z, z + 2.62, ("587888", GLAZE), 1, 1.67, q, caps=False)
        mass(q, z + 2.62, z + 3.25, cloud, caps=False)
        # Contrasting sloping spandrels run up every sixth bay.
        for i in range(1, len(p), 2):
            a, b = p[i], q[i]
            bar((*a, z), (*b, z + 3.25), 0.33, pearl, 0.34)
        if p == q:
            block(0, 20.4, z + 3.19, z + 3.31, 42.4, 35, pearl)
    mass(outline(33), 127.54, 128.28, silver)
    rooftop(0, 20.4, 128.2, 25, 14, 0.31, rail, False)
    save("mira")


def lancet(x, y, z, w, h, frame, glass=(navy, STAINED), rim=0.15, side=False):
    """Pointed Gothic arch: x is the face coordinate, y the bay center."""

    def p(u, v):
        return (x, y + u, z + v) if not side else (y + u, x, z + v)

    def contour(width, height):
        points = [(-width / 2, 0)]
        for i in range(11):
            # Two intersecting circular segments for the pointed head.
            a = min(i, 10 - i) * pi / 15
            points.append(
                ((-1 if i < 5 else 1) * width * (cos(a) - 0.5), height - width * 0.866 + width * sin(a))
            )
        return points + [(width / 2, 0)]

    outer, inner = contour(w + 2 * rim, h + rim * 1.33), contour(w, h)
    if glass:
        face([p(*v) for v in inner], glass)
    for i in range(1, len(inner)):
        face([p(*outer[i - 1]), p(*inner[i - 1]), p(*inner[i]), p(*outer[i])], frame)


def rose(x, y, z, r):
    def p(radius, theta, depth=0):
        return (x + depth, y + radius * cos(theta), z + radius * sin(theta))

    n = 48
    for i in range(n):
        a, b = i * tau / n, (i + 1) * tau / n
        face([p(0, a), p(r, a), p(r, b)], (["294354", "754543", "364B70", "41465C"][i % 4], STAINED))
        for radius, trim, thick, t in [
            (r, cloud, 0.261, 0.12),
            (0.866 * r, granite, 0.14, 0.18),
            (0.342 * r, cloud, 0.14, 0.17),
        ]:
            face([p(radius, a, t), p(radius, b, t), p(radius - thick, b, t), p(radius - thick, a, t)], trim)
        if i % 4 == 0:
            bar(p(0.07, a, 0.08), p(0.952 * r, a, 0.08), 0.142, pearl)
            # Twelve trefoils around the rosette.
            aa = a + tau / 24

            def q(theta):
                u, v = p(0.667 * r, aa)[1:]
                return (x + 0.14, u + 0.168 * r * cos(theta), v + 0.168 * r * sin(theta))

            for k in range(12):
                bar(q(tau * k / 12), q(tau * (k + 1) / 12), 0.101, cloud)


def grace_cathedral():
    shell, edge, shadow, slate = "C8BFAF", "D5CEC1", "908C83", ("555E63", ROOF)
    # Nave, transepts, apsidal chapels, and the tall bell towers.
    block(11, -0.83, -9, 18.87, 49.86, 25.7, shell)
    block(10.77, -0.83, 18.43, 32.2, 50.34, 13.1, shell)
    block(-13, -0.54, -9, 30.32, 12.6, 43.57, shell)
    block(-29.2, -0.83, -9, 24.11, 20.22, 17.33, shell)
    post(-39.1, -0.82, -9, 24.18, 8.7, shell, 12)
    post(-39.1, -0.82, 24.18, 30.42, 8.88, slate, 12, 0.2)
    for s in [-1, 1]:
        for y, h in [(13.42, 18.87), (6.58, 32.06)]:
            a = -0.83 + s * y
            block(10.73, a, h - 0.48, h + 0.23, 50.6, 0.69, edge)
        face(
            [
                (-39.44, -0.82 + s * 7, 32.1),
                (47.14, -0.82 + s * 7, 32.1),
                (47.14, -0.82, 40.01),
                (-39.44, -0.82, 40.01),
            ],
            slate,
        )
        face(
            [
                (-14.22, -0.81 + s * 13.69, 19.05),
                (36.09, -0.81 + s * 13.69, 19.05),
                (36.09, -0.81 + s * 6.55, 23.02),
                (-14.22, -0.81 + s * 6.55, 23.02),
            ],
            slate,
        )
        face(
            [
                (-13 + s * 6.51, -21.77, 30.52),
                (-13 + s * 6.51, 21.84, 30.52),
                (-13, 21.8, 39.64),
                (-13, -21.8, 39.64),
            ],
            slate,
        )
        face([(-19.52, s * 21.89, 30.27), (-6.46, s * 21.89, 30.27), (-13, s * 21.89, 39.94)], edge)
        for i in range(7):
            x = -6.6 + 6.83 * i
            y = -0.83 + s * 12.83
            block(x, y, -4, 19.48, 1.21, 1.47, shell)
            block(x, y, 19.48, 23.02, 0.77, 0.91, edge)
            post(x, y, 23.01, 25.12, 0.56, edge, 4, 0.04)
            bar((x, y, 20.95), (x, -0.83 + s * 6.78, 30.49), 0.76, edge)
            block(x, -0.83 + s * 6.57, 20, 32.5, 0.95, 1.08, shell)
            if i < 6:
                for dx in [2.3, 4.57]:
                    lancet(-0.83 + s * 12.88, x + dx, 6.49, 1.91, 10.79, edge, side=True)
                    lancet(-0.83 + s * 6.61, x + dx, 23.52, 1.88, 7.35, edge, side=True)
        for j in [-1, 0, 1]:
            lancet(s * 21.86, -13 + j * 3.31, 7.44, 2.74, 19.34, edge, side=True)
        for j in [-1, 1]:
            block(-13 + j * 5.94, s * 21.63, -5, 32.9, 1.21, 1.29, edge)
            post(-13 + j * 5.94, s * 21.63, 32.87, 35.8, 0.74, edge, 4, 0.02)
    # Twin east belfries are open above the top of the nave.
    for y in [-9.97, 8.31]:
        block(40.68, y, -8.6, 37.46, 10.86, 8.61, shell)
        for z in [5.76, 15.42, 25.26, 36.82, 49.88, 51.91]:
            block(40.68, y, z, z + 0.45, 11.43, 9.06, edge)
            block(40.68, y, z - 0.19, z, 11.07, 8.91, shadow)
        for sign in [-1, 1]:
            for dx in [-1, 1]:
                x, a = 40.68 + dx * 4.96, y + sign * 3.93
                block(x, a, -7, 39.63, 1.65, 1.53, edge)
                block(x, a, 39.49, 52.56, 1.19, 1.23, shell)
                post(x, a, 52.56, 53, 0.79, edge, 4, 0.15)
                for z in [17.1, 30.5, 38.9, 49]:
                    block(x, a, z, z + 0.34, 1.79, 1.82, edge)
            x = 40.68 + sign * 5.14
            block(x, y, 37, 50.02, 0.79, 0.72, shell)
            block(40.68, y + sign * 3.96, 37, 50.02, 0.88, 0.69, shell)
            lancet(46.14, y + sign * 1.7, 26.04, 2.72, 9.31, edge, ("9D998F", STONE), 0.18)
            lancet(46.37, y + sign * 1.7, 37, 2.78, 12.11, edge, None, 0.36)
            lancet(46.21, y + sign * 1.23, 6.22, 1.67, 6.75, edge, (coal, STAINED))
            for dx in [-1, 1]:
                lancet(y + 4.39 * sign, 40.67 + dx * 2.08, 24.16, 2.96, 11.31, edge, side=True)
        block(40.68, y, 49.1, 50.28, 10.62, 8.51, shell)
        block(40.68, y, 51.68, 52.28, 11.03, 8.89, shell)
        for k in range(9):
            block(46.01, y - 3.64 + 0.91 * k, 50.27, 51.72, 0.49, 0.41, edge)
    y = -0.83
    block(41.24, y, -6, 37.1, 12.03, 10.89, shell)
    face([(47.33, y - 5.51, 37.07), (47.33, y + 5.51, 37.07), (47.33, y, 42.53)], shell)
    block(47.14, y, 35.95, 36.59, 0.91, 11.82, edge)
    for i in range(7):
        lancet(47.33, y + (i - 3) * 1.39, 32.81, 1.07, 2.77, edge, ("6E6A60", STONE))
    rose(47.37, y, 27.25, 4.51)
    for i in [-1, 1]:
        block(47.23, y + i * 5.27, -2, 38, 0.89, 0.68, edge)
        post(47.23, y + i * 5.27, 37.87, 40, 0.46, edge, 4, 0.04)
        bar((47.64, y + i * 4.81, 13.65), (47.64, y, 21.98), 0.38, edge)
        for j in [3.21, 4.25]:
            lancet(47.39, y + i * j, 6.14, 0.81, 8.47, edge, (shadow, STONE), 0.09)
    for k in range(4):
        lancet(
            47.55 + k * 0.12,
            y,
            5.71,
            7.01 - k * 0.75,
            13.85 - k * 0.83,
            edge if k % 2 else shell,
            (coal, STAINED) if k == 3 else (shadow, STONE),
            0.28,
        )
    for s in [-1, 1]:
        block(48.02, y + s * 0.92, 5.91, 11.12, 0.12, 1.75, ("72583D", BRASS))
        for k in range(5):
            block(48.13, y + s * 0.92, 6.18 + k * 0.95, 6.94 + k * 0.95, 0.19, 1.47, ("A78549", BRASS))
    for j in range(30):
        block(48.27 + 0.317 * j, y, -6, 6.17 - j * 0.202, 0.344, 28.51, edge)
    for a in [-13.62, -5.02, 5.02, 13.62]:
        bar((47.73, y + a, 7.24), (57.63, y + a, 1.12), 0.115, rail)
    # The flèche on the crossing reaches 247 feet from the street.
    post(-14.4, 0, 35.61, 43.78, 2.69, shell, 8, 2.19)
    post(-14.4, 0, 43.78, 46.7, 2.33, slate, 8, 1.46)
    post(-14.4, 0, 46.7, 71.75, 1.88, slate, 8, 0.17)
    for i in range(8):
        p = (-14.4 + 2.11 * cos(i * pi / 4), 2.11 * sin(i * pi / 4))
        post(*p, 40.9, 48.47, 0.31, shadow, 4, 0.21)
        post(*p, 48.46, 51.58, 0.37, slate, 4, 0.02)
        bar((*p, 47.23), (-14.4, 0, 71.59), 0.14, rail)
    block(-14.4, 0, 71.7, 75, 0.21, 0.21, (bronze, BRASS))
    block(-14.4, 0, 73.79, 73.98, 0.21, 2.14, (bronze, BRASS))
    # Recessed entry shafts, pointed crockets and twin aisle doorways.
    for side in [-1, 1]:
        for i in range(5):
            post(47.96 - i * 0.091, y + side * (2.16 + 0.216 * i), 6.1, 14.56 + 0.42 * i, 0.133, edge, 6)
        for bay in [5.38, 12.01, 13.42]:
            block(46.91, y + side * bay, 6.09, 14.17, 0.53, 0.62, shell)
            post(46.91, y + side * bay, 14.17, 18.09, 0.42, edge, 4, 0.025)
        a = y + side * 9.15
        block(46.35, a, 6.08, 10.63, 0.57, 3.42, shadow)
        block(46.69, a, 6.1, 9.69, 0.24, 2.88, (coal, BRASS))
        for j in range(6):
            block(46.84, a - 1.35 + j * 0.54, 6.1, 9.62, 0.17, 0.078, (bronze, BRASS))
        block(46.45, a, 10.29, 10.7, 1.5, 4.09, pearl)
        for j in range(8):
            block(46.62, a - 3.17 + j * 0.902, 23.73, 25.11, 0.11, 0.49, shadow)
        for j in range(7):
            block(46.68, a - 3.12 + j * 1.03, 11.27, 12.99, 0.174, 0.246, edge)
            post(46.68, a - 3.12 + j * 1.03, 12.99, 14.66, 0.194, shell, 4, 0.023)
    for z in [14.7, 15.13, 24.8, 25.49, 34.94, 35.55]:
        block(46.32, y, z, z + 0.193, 0.531, 27, edge)
    block(47.44, y, 22.54, 22.95, 0.63, 10.13, edge)
    block(47.37, y, 31.74, 32.23, 0.87, 10.13, edge)
    post(48.23, y, 20.97, 22.77, 0.083, shadow, 6)
    block(48.23, y, 22.12, 22.29, 0.17, 1.12, shadow)
    save("grace")


def fairmont():
    pale, trim = "DDD5C0", "CBC3AE"
    # A relatively steep grade along Mason Street reveals the basement
    # toward the back of the hotel.
    block(2.52, 0, -17, 7.65, 64.67, 83.34, (granite, DECO), floors=4, pitch=3.39)
    block(2.52, 0, 7.65, 34.02, 64.43, 82.85, (pale, HOTEL), floors=6, pitch=3.21)
    for i in [-1, 1]:
        for s in [-1, 1]:
            x, y = 2.17 + i * 24.12, s * 33.58
            block(x, y, -16, 7.68, 17.94, 19.41, ("A8A290", DECO), floors=4, pitch=3.31)
            block(x, y, 7.68, 35.62, 17.93, 19.41, (pale, HOTEL), floors=6, pitch=3.62)
            for z in [7.72, 12.54, 32.67, 34.9]:
                block(x, y, z - 0.64, z, 18.92, 20.48, trim)
            for j in [-1, 1]:
                block(x + 8.63 * i, y + j * 9.3, 7.85, 34.91, 0.98, 1.32, pearl)
        block(2.51, s * 41.18, 7.72, 34.37, 32.16, 1.32, (pale, HOTEL), floors=6, pitch=3.73)
        for j in range(9):
            post(2.51 + (j - 4) * 3.65, s * 41.91, 12.1, 31.54, 0.41, pearl, 6)
    for h in [7.49, 12.35, 31.56, 32.91, 34.58]:
        block(2.51, 0, h - 0.62, h, 65.8, 84.33, trim)
    block(-29.05, 0, 7.94, 34.36, 3.53, 22.8, (pale, HOTEL), floors=6, pitch=3.22)
    for j in range(7):
        y = (j - 3) * 3.42
        post(-31.02, y, 11.7, 31.66, 0.53, cloud)
        block(-31.02, y, 31.47, 32.1, 1.44, 1.44, pearl)
    block(-33.3, 0, 10.98, 12.1, 9.44, 16.54, pale)
    for s in [-1, 1]:
        for x in [-32, -36.66]:
            post(x, s * 6.83, -0.58, 11.03, 0.86, trim)
            block(x, s * 6.83, 10.09, 11.11, 2.21, 2.21, pearl)
        block(-33, s * 6.82, 8.92, 9.26, 12.84, 11.63, "384A46")
        block(-36.42, s * 6.82, 8.84, 8.94, 5.43, 0.33, lamps)
    block(-30.08, 0, 5.3, 10.59, 1.1, 15, (rail, LOBBY), pitch=1.63)
    block(-30.92, 0, 5.4, 9.32, 1.51, 5.4, (navy, LOBBY), pitch=1.35)
    for j in range(5):
        block(-31.8, -2.7 + 1.35 * j, 5.33, 9.32, 0.162, 0.139, (bronze, BRASS))
    for x in [-32.8, -36.9]:
        for y in [-7.7, 7.7]:
            post(x, y, 12.04, 18.9, 0.086, rail, 5)
            for j in range(8):

                def flag(k, z):
                    return (x - 0.211 * k, y + 0.216 * sin(k * 0.92) + k * 0.114, 18.7 - 0.059 * k + z)

                for a, b, color in [(-1.29, -1.21, bronze), (-1.21, -0.06, "943D36"), (-0.06, 0, bronze)]:
                    face([flag(j, a), flag(j + 1, a), flag(j + 1, b), flag(j, b)], color)
    cap(rect(63.9, 82.71, 2.51, 0), 34.59, pearl, 1.56, 0.89)
    rooftop(2.01, -15, 34.53, 36, 22, 2.38)
    # Projecting window surrounds, balconies and a gilded canopy edge
    # on the Mason Street frontage.
    for sign in [-1, 1]:
        for k in range(5):
            y = sign * (25.88 + 3.882 * k)
            for j in range(4):
                z = 12.91 + 4.646 * j
                block(-31.23, y, z, z + 0.243, 1.28, 2.38, pearl)
                block(-31.35, y, z + 3.36, z + 3.68, 1.49, 2.63, trim)
                for side in [-1, 1]:
                    block(-31.17, y + side * 0.96, z + 0.16, z + 3.4, 0.64, 0.263, pearl)
                if j in [0, 2] and k in [1, 3]:
                    block(-32.03, y, z, z + 0.131, 1.61, 2.68, trim)
                    block(-32.76, y, z + 0.93, z + 1.01, 0.173, 2.78, coal)
                    for a in range(9):
                        block(-32.73, y - 1.3 + a * 0.325, z + 0.1, z + 0.92, 0.088, 0.072, rail)
        for j in range(8):
            y = sign * (4.41 + j * 1.085)
            block(-39.47, y, 8.48, 8.91, 0.244, 1.06, ("263B38" if j % 2 else "33433E", STONE))
        # Seasonally planted portico urns and a lantern by the door.
        post(-37.11, sign * 5.81, 5.52, 6.41, 0.333, coal, 8, 0.62)
        post(-37.11, sign * 5.81, 6.41, 7.23, 0.66, "486043", 8, 0.38)
        block(-37.33, sign * 6.69, 8.58, 9.36, 0.48, 0.48, lamps)
    block(-38.18, 0, 11.12, 12, 0.15, 14.04, ("534331", BRASS))
    letters("FAIRMONT", -38.27, 0, 11.56, 8.63, 0.603, ("FAE8B3", LAMP), True)
    for j in range(18):
        y = -7.92 + 0.941 * j
        block(-37.46, y, 12.09, 13.08, 0.25, 0.21, pearl)
    block(-37.46, 0, 13.05, 13.31, 0.32, 16.49, pearl)
    save("fairmont")
    # New tower, northern end of the block.
    mass(
        [
            (-19.65, -5.33),
            (-17.32, -5.33),
            (-17.32, -8.02),
            (-9.21, -8.02),
            (-9.21, -10.14),
            (19.61, -10.14),
            (19.61, 10.14),
            (-19.65, 10.14),
        ],
        -13,
        20.2,
        (granite, GRID),
        6,
        2.21,
    )
    block(0, 0, 20.2, 105.76, 39.48, 20.21, ("5A5451", RIBBON), floors=23, pitch=2.28)
    for s in [-1, 1]:
        for j in [-1, 1]:
            block(s * 18.72, j * 9.67, 20.22, 107.98, 2.22, 1.26, pearl)
        for j in range(24):
            z = 20.19 + 3.72 * j
            block(0, 10.11 * s, z, z + 0.42, 39.59, 0.48, pearl)
    block(0, 0, 105.76, 108, 39.65, 20.47, cloud)
    save("fairmontTower")


def early_skyscrapers():
    gold, pale = "B8A588", "D7CABC"
    # The two seventeen-story wings of the Russ Building are separated by
    # light courts. A flag staff rises from the middle of the Gothic crown.
    base = [(27, 41.1), (27, -41), (-13.04, -41.14), (-13.04, -0.43), (-27.8, -0.43), (-27.8, 41.13)]
    mass(base, -10, 9.88, ("726556", LOBBY), 2, 1.47)
    mass(base, 9.88, 22.47, (gold, DECO), 3, 2.26)
    cap(base, 22.36, pale, 0.56, 0.91)
    for x, y, w, d in [
        (4, 30.96, 46.1, 20.4),
        (7.56, -30.55, 38.74, 20.81),
        (-4.94, 10.47, 43.78, 19.71),
        (0.71, -10.48, 25.43, 19.73),
        (17.3, 0, 19, 42.73),
    ]:
        block(x, y, 22.3, 63.09, w, d, (gold, DECO), floors=11, pitch=2.16)
        block(x, y, 63.09, 68.25, w - 0.08, d - 0.08, (pale, HOTEL), floors=1, pitch=3.74)
        cap(rect(w, d, x, y), 68.07, pale, 0.61, 0.87)
    x = 16.62
    ring = [
        (x - 6, -16.2),
        (x + 6, -16.2),
        (x + 6, -12),
        (x + 9.15, -12),
        (x + 9.15, 12),
        (x + 6, 12),
        (x + 6, 16.2),
        (x - 6, 16.2),
        (x - 6, 12),
        (x - 9.15, 12),
        (x - 9.15, -12),
        (x - 6, -12),
    ]
    mass(ring, 68.18, 119.57, (gold, DECO), 13, 1.92)
    mass(ring, 119.57, 126.19, (pale, DECO), 1, 1.92)
    cap(ring, 126.23, pale, 0.64, 1.02)
    for p in ring:
        block(*p, 69.13, 126.9, 0.84, 0.84, pale)
        post(*p, 126.87, 128.16, 0.62, pale, 4, 0.074)
    block(x, 0, 126.01, 127.5, 12, 22, granite)
    post(x, 0, 127, 132.6, 0.16, rail)
    save("russ")

    # Pacific Telephone, 140 New Montgomery. The service court is open to
    # the southwest and the two upper wings taper to a fluted parapet.
    pale = "DFD7C4"
    wing = [
        (-24.2, 22.22),
        (23.95, 22.22),
        (23.95, 4.59),
        (9.23, 4.59),
        (9.23, 8.21),
        (5.29, 8.21),
        (5.29, -3.47),
        (-5.11, -3.47),
        (-5.11, 8.1),
        (-9.28, 8.1),
        (-9.28, -22.2),
        (-24.2, -22.2),
    ]
    mass(wing, -7, 9.82, ("968974", LOBBY), 2, 2.05)
    mass(wing, 9.82, 98.47, (pale, DECO), 21, 2.32)
    cap(wing, 98.55, pearl, 0.49, 1.21)
    for k, (x, y, w, d) in enumerate([(-16.74, -7.1, 14.91, 28.11), (0, 13.41, 48.07, 17.62)]):
        block(x, y, 98.31, 108.22, w, d, (pale, DECO), floors=2, pitch=2.27)
        ribs(w, d, 87.74, 109.11, pearl, 3.41, 0.66, x, y)
        block(x, y, 108.19, 115.11, w - 3.5, d - 3.5, (pearl, DECO), floors=1, pitch=2.1)
        cap(rect(w - 3.5, d - 3.5, x, y), 115.12, pale, 0.77, 1.24)
        for s in [-1, 1]:
            for j in range(round(w / 3.4)):
                a = x - w / 2 + 2.29 + j * 3.27
                block(a, y + s * (d / 2 - 1.65), 108.7, 116.8, 0.99, 0.83, pearl)
                post(a, y + s * (d / 2 - 1.65), 116.8, 118.05, 0.69, pearl, 4, 0.08)
    for x in [-6.48, -0.22, 6.48]:
        post(x, 13.62, 115.14, 132.6, 0.245, silver, 6, 0.12)
    save("newMont140")


def first_plaza():
    sand, rose = "CBB49F", "A68973"
    ring = [
        (22, -21.4),
        (-21, -21.4),
        (-21, -17.41),
        (-24.37, -17.41),
        (-24.37, 17.42),
        (-20.07, 17.42),
        (-20.07, 22),
        (22, 22),
        (22, 2.1),
        (24.48, 0),
        (22, -2.1),
    ]
    lobby(ring, 7.8, rose, front=False)
    entry(-13, -21.4, 6.41)
    mass(ring, 7.8, 65.41, (rose, GRID), 15, 2.51)
    cap(ring, 65.54, sand)
    r = [
        (-20.8, 7.29),
        (-16.48, 7.29),
        (-16.48, 12.34),
        (9.65, 12.34),
        (9.65, 7.4),
        (14.31, 7.4),
        (14.31, -14.36),
        (5.58, -14.36),
        (5.58, -18.67),
        (-20.8, -18.67),
    ]
    mass(r, 65.51, 110.27, (sand, GRID), 11, 2.31)
    for x, y in r:
        block(x, y, 65.5, 112.5, 0.72, 0.73, sand)
    for s in [-1, 1]:
        block(-3.36 + s * 8.42, -3.44, 65.49, 109.12, 7.42, 31.03, (marine, GLAZE), floors=11, pitch=1.52)
    for k in range(4):
        a = expand(r, 1 - 0.139 * k, -3.25, -3.07)
        mass(a, 110.26 + k * 3.34, 113.59 + k * 3.34, (sand, FLUTES), 1, 1.61)
        cap(a, 113.62 + k * 3.34, sand)
    post(-3.27, -3.15, 123.41, 130.7, 3.31, rose, 4, 0.63)
    post(-3.27, -3.15, 130.61, 136.2, 0.195, rail)
    save("first100")


def classic_offices():
    # Horizontal frontage profiles and fin depths follow the different
    # steel, travertine and aluminum curtain walls on the Market Street grid.
    tower("market575", 47.1, 25.2, 174.7, 40, "DDD6C6", SQUARE, 2.81, "C7BDAA", toph=5.7)
    tower("spearTower", 52.46, 35.76, 172, 42, "A59F96", GRID, 4.87, pearl, rib=5.83, toph=4.33)
    tower("post1", 36.25, 33.33, 161.2, 38, "98958A", RIBBON, 1.87, cement, cut=4.11)
    tower("market525", 47.23, 56.35, 161.2, 38, "555653", FLUTES, 2.53, "B3A589", rib=2.62, base=9.5)
    tower("market425", 62.46, 41.32, 159.7, 38, "575857", RIBBON, 2.1, granite, base=8.7, toph=7.1)
    tower("montOne", 51.41, 36.64, 152.4, 38, "BAA28E", SQUARE, 3.3, "AF9382", cut=1.93)
    tower("hilton", 21.72, 41.43, 150.3, 46, "CEC5AB", HOTEL, 3.24, "AC9F86", base=6.8, toph=8.7)
    tower("fremont45", 46.82, 37.63, 145, 34, "4A4B4D", RIBBON, 1.77, "B8B4AC", base=6.48, toph=3.52)
    tower("market333", 39.66, 46.22, 144, 33, "5A594F", FLUTES, 3.24, "AEA28D", rib=3.41)
    tower("cal650", 38.89, 38.9, 142, 33, "D9D7D0", SQUARE, 2.36, "D9D7D0", rib=4.86, base=7.03)
    tower("cal1", 42.31, 42.31, 133.5, 32, "344352", FLUTES, 3.3, pearl, cut=2.91, base=9.81)
    tower("embWest", 41.28, 37.29, 123, 34, "907A6B", SQUARE, 2.54, "A38D77", cut=2.15, base=6.87)
    ring = rect(39, 35.8, cut=2.31)
    lobby(ring, 8.5, pearl)
    mass(ring, 8.5, 154.32, ("D0D0C7", GRID), 39, 3.19)
    mass(ring, 154.32, 163.01, (cloud, FLUTES), 2, 3.1, top=rect(34, 30.8, cut=2.42))
    block(0, 0, 163.01, 168, 34, 30.8, cloud, cut=2.42)
    save("sansome")
    ring = rect(40.16, 33.12, cut=1.79)
    lobby(ring, 7.01, rail)
    mass(ring, 7.01, 141.49, ("A5A398", GRID), 32, 3.82)
    ribs(40.16, 33.12, 6.9, 144.74, silver, 4.13, 0.257)
    mass(ring, 141.48, 145.1, (silver, SCREEN))
    save("pine100")
    ring = rect(32.15, 61.66, -4.69)
    lobby(ring, 7.63, pearl, front=False)
    block(15.86, -4.61, -10, 10.18, 9.53, 35.72, ("706A61", GRID), floors=3)
    mass(ring, 7.63, 140.23, ("474443", FLUTES), 35, 1.69)
    ribs(32.15, 61.66, 7.64, 140.23, "A39989", 1.88, 0.321, -4.69, 0)
    mass(ring, 140.2, 148.4, pearl)
    save("cal50")
    ring = [
        (-19, -29.25),
        (19, -29.25),
        (19, -23.52),
        (21.72, -23.52),
        (21.72, 23.52),
        (19, 23.52),
        (19, 29.25),
        (-19, 29.25),
        (-19, 23.52),
        (-21.02, 23.52),
        (-21.02, -23.52),
        (-19, -23.52),
    ]
    lobby(ring, 7.72, granite)
    mass(ring, 7.72, 143.61, ("817973", GRID), 32, 3.05)
    for p in ring:
        block(*p, 7.71, 149.92, 0.42, 0.47, "A49A8D")
    mass(ring, 143.61, 150, (rail, SCREEN))
    save("beale")
    ring = [
        (-11.7, 20.37),
        (22.58, 20.37),
        (24.02, -18),
        (10, -18),
        (10, -22.85),
        (-24, -22.85),
        (-24, 22.6),
        (-11.7, 22.6),
    ]
    lobby(ring, 7.21, silver)
    mass(ring, 7.21, 144.73, ("426B7C", GLAZE), 31, 1.51)
    mass(ring, 144.73, 148.4, ("516B74", SCREEN))
    for i in [-1, 1]:
        for j in range(14):
            block(i * 23.86, -17.2 + 2.6 * j, 7.2, 145.14, 0.73, 0.117, silver)
    block(-8.21, -22.22, 7.08, 34.13, 28.32, 2.53, ("537982", GLAZE), floors=6, pitch=1.78)
    save("mission555")


def pane(a, b, z, h, col=smoke, frame=pearl, cross=True):
    p, q = (*a, z), (*b, z)
    u, v = (*a, z + h), (*b, z + h)
    face([p, q, v, u], (col, PANE))
    for start, end in [(p, q), (p, u), (u, v), (q, v)]:
        bar(start, end, 0.093, frame, 0.112)
    if cross:
        bar((*a, z + h * 0.63), (*b, z + h * 0.63), 0.061, frame, 0.072)


def steiner(index):
    """Alamo Square. West-facing houses climb from the corner to 710 Steiner."""
    house, trim, accent, tile = [
        ("DDC991", "FFF0CC", "6D7767", "6E645F"),
        ("87ACB8", "F5EFE4", "40607D", "655C54"),
        ("E0B3A7", "F4E7CD", "895446", "A56445"),
        ("EDC171", "FCF2D7", "A94432", "9B7662"),
        ("BDCCAE", "F1E7CD", "56654B", "484543"),
        ("DBCFB4", "FCF0D6", "78684D", "585253"),
        ("819572", "E8DCB2", "544C35", "826E55"),
    ][index]
    door = ["713829", "523437", "704533", "9C3F31", "484638", "72533E", "544330"][index]
    z0 = 2.53
    base = -6.67
    corner = index == 6
    if corner:
        base = -7.94
    w = 8.64 if corner else 6.71
    block(0, 0, -3, z0, w, -2 * base, (house, WOOD))
    block(0, 0, z0, 8.86, w, -2 * base, (house, WOOD))
    # Garage panels, narrow lights and a painted overdoor transom.
    block(0.91, base - 0.39, -0.49, z0, 3.94, 1.11, (accent, WOOD))
    block(0.91, base - 1.014, 0.19, 2.31, 3.46, 0.19, (house, WOOD))
    for j in range(4):
        x = -0.43 + j * 0.89
        block(x, base - 1.126, 1.76, 2.21, 0.76, 0.04, (coal, PANE))
        for z in [0.53, 1.06, 1.54]:
            block(x, base - 1.141, z - 0.126, z + 0.162, 0.723, 0.043, house)
        block(x - 0.438, base - 1.139, 0.29, 2.23, 0.052, 0.057, trim)
    block(2.69, base - 1.139, 0.28, 2.35, 0.16, 0.17, trim)
    block(-0.91, base - 1.139, 0.22, 2.35, 0.19, 0.17, trim)
    # Stairs are offset to the left of the projecting bay.
    x0 = -2.06 if not corner else -2.87
    for k in range(12):
        y = base - 0.22 - k * 0.269
        z = 2.58 - 0.19 * k
        block(x0, y, -1.42, z, 1.93, 0.282, accent if index == 3 else cement)
        block(x0, y - 0.008, z - 0.043, z, 1.99, 0.322, trim)
    for side in [-1, 1]:
        x = x0 + side * 1.01
        for j in [0, 5, 11]:
            y, z = base - 0.26 - 0.266 * j, 3.45 - 0.19 * j
            block(x, y, -0.68, z, 0.24, 0.31, trim)
            block(x, y, z, z + 0.083, 0.33, 0.38, accent)
        bar((x, base - 0.11, 3.52), (x, base - 3.39, 1.206), 0.126, trim, 0.19)
        for j in range(11):
            y, z = base - 0.37 - 0.271 * j, 3.31 - 0.19 * j
            block(x, y, z - 0.84, z, 0.072, 0.077, trim)
    block(x0, base - 0.087, 2.54, 5.19, 1.44, 0.17, accent)
    block(x0, base - 0.21, 2.61, 4.89, 1.24, 0.11, door)
    for s in [-1, 1]:
        block(x0 + 0.285 * s, base - 0.288, 2.83, 3.46, 0.467, 0.05, accent)
        block(x0 + 0.285 * s, base - 0.283, 3.68, 4.67, 0.461, 0.048, (smoke, PANE))
        x = x0 + s * 0.934
        post(x, base - 1.04, z0, 5.68, 0.112, trim, 6)
        for z in [2.67, 3.41, 5.19, 5.57]:
            block(x, base - 1.04, z - 0.053, z + 0.06, 0.372, 0.37, trim)
    if index in [1, 3, 6]:

        def p(j):
            return (x0 + 0.92 * cos(j * pi / 14), base - 1.04, 4.74 + 0.87 * sin(j * pi / 14))

        for j in range(14):
            bar(p(j), p(j + 1), 0.117, trim, 0.15)
    # Three-sided bay, with turned stiles and painted mouldings.
    bay = [(-1.01, base - 0.011), (-0.35, base - 1.182), (2.11, base - 1.182), (2.91, base - 0.011)]
    wing = bay + [(2.91, base + 0.42), (-1.01, base + 0.42)]
    mass(wing, z0, 8.64, (house, WOOD))
    for j in range(3):
        a, b = Vector(bay[j]), Vector(bay[j + 1])
        n = Vector((b.y - a.y, a.x - b.x)).normalized()

        def between(t):
            return tuple(a.lerp(b, t) + 0.046 * n)

        for z in [3.17, 6.3]:
            if j == 1:
                pane(between(0.066), between(0.48), z, 1.99, navy, trim)
                pane(between(0.52), between(0.934), z, 1.99, smoke, trim)
            else:
                pane(between(0.104), between(0.897), z, 1.99, smoke, trim)
        for z, thick, col in [
            (2.58, 0.22, trim),
            (2.94, 0.071, accent),
            (5.34, 0.14, trim),
            (5.67, 0.26, accent),
            (5.89, 0.085, trim),
            (6.14, 0.099, trim),
            (8.45, 0.125, trim),
        ]:
            bar((*a, z), (*b, z), thick, col, 0.224)
    for x, y in bay:
        post(x, y, 2.87, 8.54, 0.083, trim, 6)
    for z in [5.74, 8.57]:
        block(0, base - 0.748, z - 0.095, z + 0.14, w, 1.58, trim)
        block(0, base - 0.865, z + 0.145, z + 0.238, w + 0.112, 1.396, accent)
    p = base - 1.06
    block(x0, base - 0.42, 5.81, 8.48, 2.01, 1.17, (house, WOOD))
    pane((x0 - 0.512, p), (x0 + 0.512, p), 6.31, 1.93, navy, trim)
    # Corbels, posts and a filigree frieze beneath the eaves.
    for j in range(18):
        x = (j / 17 - 0.5) * (w - 0.2)
        block(x, base - 1.499, 8.321, 8.577, 0.142, 0.25, trim)
        block(x, base - 1.568, 8.847, 8.963, 0.124, 0.11, accent)
    for x in [-w / 2 + 0.097, -0.98, 2.93]:
        block(x, base - 1.121, 5.88, 8.66, 0.172, 0.226, trim)
        for s in [-1, 1]:
            bar((x, base - 1.188, 8.07), (x + s * 0.41, base - 1.188, 8.49), 0.089, trim)
    # Rear and side windows are visible from the park crosswalk and alley.
    for x in [-w * 0.31, 0, w * 0.31]:
        for z in [3.14, 6.32]:
            pane((x - 0.54, -base + 0.027), (x + 0.54, -base + 0.027), z, 1.86, navy, trim)
    if not corner:
        front, rear = base - 1.516, -base + 0.31
        for sign in [-1, 1]:
            x = sign * (w / 2 + 0.061)
            face([(x, front, 8.84), (x, rear, 8.84), (0, rear, 11.86), (0, front, 11.86)], (tile, ROOF))
            bar((x, front, 8.86), (0, front, 11.9), 0.183, trim, 0.34)
            bar((x * 0.883, front - 0.048, 8.86), (0, front - 0.048, 11.56), 0.082, accent, 0.173)
            bar((sign * 0.816, front - 0.113, 8.87), (sign * 0.816, front - 0.113, 11.05), 0.115, trim)
            post(x * 0.952, front, 8.69, 9.43, 0.052, trim, 6, 0.013)
        for y in [front, rear]:
            face([(-w / 2, y, 8.76), (w / 2, y, 8.76), (0, y, 11.83)], (house, WOOD))
        pane((-0.51, front - 0.09), (0.51, front - 0.09), 9.22, 0.959, navy, trim)
        for s in [-1, 1]:
            face(
                [
                    (s * 0.94, front - 0.031, 9.13),
                    (s * 2.32, front - 0.031, 9.13),
                    (s * 0.94, front - 0.031, 10.51),
                ],
                accent,
            )
        post(0, front, 11.74, 12.27, 0.069, trim, 6, 0.017)
        block(2.31, 2.01, 9.29, 11.47, 0.53, 0.56, granite)
        block(2.31, 2.01, 11.42, 11.56, 0.64, 0.73, accent)
    else:
        # Corner residence with a hipped roof and octagonal turret.
        mass(rect(w + 0.22, 16.42), 8.86, 12.3, (tile, ROOF), top=rect(0.37, 8.1))
        post(1.07, -7.09, 8.78, 12.94, 2.39, (tile, ROOF), 8, 0.032)
        post(1.07, -7.09, 12.89, 13.29, 0.041, trim)
        for j in range(6):
            y = -6.44 + j * 2.39
            for z in [3.17, 6.31]:
                pane((-4.35, y), (-4.35, y + 1.2), z, 1.92, smoke, trim)
        for z in [2.58, 5.71, 8.61]:
            block(-4.34, 0, z, z + 0.17, 0.25, 16.21, trim)
    block(x0, base - 0.238, 4.94, 5.23, 0.68, 0.095, door)
    letters(str(710 + 2 * index), x0, base - 0.297, 5.074, 0.514, 0.157, (trim, BRASS))
    save("steiner" + str(710 + 2 * index))


for i in range(7):
    steiner(i)
california555()
center345()
fremont181()
california101()
fremont50()
millennium()
avery()
park_tower()
rincon_towers()
embarcadero()
montgomery44()
front_street()
bush333()
transbay_residential()
mira()
grace_cathedral()
fairmont()
early_skyscrapers()
first_plaza()
classic_offices()

print(f"Architecture total: {total:,} triangles")
bpy.ops.export_scene.gltf(
    filepath=str(OUTPUT),
    export_format="GLB",
    export_yup=True,
    export_attributes=True,
    export_texcoords=True,
    export_normals=True,
    export_vertex_color="ACTIVE",
    export_animations=False,
    export_cameras=False,
    export_lights=False,
)
