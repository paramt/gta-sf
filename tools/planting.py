"""Low garden plants for street-facing patches in Bayline.

Run Blender in background mode with --factory-startup -P tools/planting.py.
Each bed fills one square metre and faces -Y. The skirt below z=0 seals the
downhill edge. All colors and undergrowth shading are baked in Blender.
"""

from bisect import bisect_left
from math import copysign, cos, sin, tau
from pathlib import Path
import sys

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from architecture import Geometry, ROOT, bpy, mat, mix, rgb, tint


UP = Vector((0, 0, 1))
GOLDEN_ANGLE = 2.3999632297


def radial(a):
    return Vector((cos(a), sin(a), 0))


def contour(angle, exponent):
    """A rounded rectangle or ellipse, depending on the growth habit."""
    return Vector(
        (
            copysign(abs(cos(angle)) ** exponent, cos(angle)),
            copysign(abs(sin(angle)) ** exponent, sin(angle)),
            0,
        )
    )


class Bed(Geometry):
    def facet(self, pts, *colors):
        assert len(pts) == len(colors)
        self.add(pts, colors[0])
        self.colors[-len(pts) :] = [rgb(c) for c in colors]

    def soil(self, gravel=False):
        edge = []
        for i in range(12):
            p = contour(tau * i / 12, 0.39) * self.rand.uniform(0.47, 0.49)
            p.z = self.rand.uniform(0.025, 0.049)
            edge.append(p)
        center = UP * 0.069
        for i, p in enumerate(edge):
            q = edge[i - 1]
            self.add([Vector((*q.xy, -0.25)), Vector((*p.xy, -0.25)), p, q], "2c2521", "504137")
            color = "836e59" if gravel else "594737"
            self.add([center, q, p], tint(color, self.rand.uniform(0.85, 1.05)))
        if gravel:
            for i in range(24):
                angle = i * GOLDEN_ANGLE
                p = contour(angle, 0.61) * self.rand.uniform(0.29, 0.43) + 0.047 * UP
                tone = self.rand.choice(["857561", "998b74", "af9f89", "84746a", "67574f"])
                size = self.rand.uniform(0.021, 0.059)
                apex = p + size * 0.72 * UP
                for j in range(4):
                    a = angle + tau * j / 4
                    self.add(
                        [apex, p + radial(a) * size, p + radial(a + tau / 4) * size], "534741", tone
                    )

    def shrub(self, center, radius, height, profile, exponent, sides, palette, shoots, buds=0):
        """Irregular dense core with individual fresh leaf tips and blossoms."""
        rings = []
        patches, cumulative = [], []
        total = 0

        def sample_patch(a, b, c):
            nonlocal total
            normal = (b - a).cross(c - a)
            # Weight the higher and street-facing growth more heavily.
            total += normal.length * (0.7 + a.z * 0.7) * (1 - normal.normalized().y * 0.33)
            patches.append((a, b, c, normal.normalized()))
            cumulative.append(total)

        for layer, (radius_scale, level) in enumerate(profile):
            points = []
            for j in range(sides):
                v = contour(tau * j / sides, exponent)
                p = center + v * radius * radius_scale * self.rand.uniform(0.954, 1.047)
                p.z += height * (level + self.rand.uniform(-0.033, 0.033))
                points.append(p)
            rings.append(points)
            if not layer:
                continue
            previous = rings[layer - 1]
            for j in range(sides):
                a = self.rand.uniform(0.92, 1.065)
                self.add(
                    [previous[j - 1], previous[j], points[j], points[j - 1]],
                    tint(palette[layer - 1], a),
                    tint(palette[layer], a),
                )
                sample_patch(previous[j - 1], previous[j], points[j])
                sample_patch(previous[j - 1], points[j], points[j - 1])
        apex = center + UP * height
        for j in range(sides):
            self.add([apex, points[j - 1], points[j]], tint(palette[-1], self.rand.uniform(0.91, 1.06)))
            sample_patch(apex, points[j - 1], points[j])

        # Sample along the actual mesh so even isolated flowers emerge from
        # branches or foliage. Stagger the node angles on successive levels.
        for i in range(shoots + buds):
            phase = i * GOLDEN_ANGLE
            fraction = (
                ((i + 0.5) * 0.61803398875) % 1
                if i < shoots
                else 0.22 + 0.78 * (i - shoots + 0.42) / buds
            )
            a, b, c, out = patches[bisect_left(cumulative, fraction * total)]
            u, v = self.rand.random(), self.rand.random()
            if u + v > 1:
                u, v = 1 - u, 1 - v
            point = a + (b - a) * u + (c - a) * v
            if i >= shoots:
                self.rose(point, out)
                continue
            axis = (out + UP * self.rand.uniform(0.14, 0.71)).normalized()
            root = point - out * 0.004
            tone = self.rand.choice(["6e8a40", "829f4a", "8caa55", "4a773e", "4b7536", "a2b567"])
            if buds:
                tone = self.rand.choice(["3d6134", "428149", "679044", "85a157", "447145"])
            tone = tint(tone, 0.68 + 0.4 * point.z)
            sweep = axis.orthogonal().normalized()
            side = sweep * cos(phase) + axis.cross(sweep) * sin(phase)
            for sign in [-1, 0, 1]:
                length = self.rand.uniform(0.079, 0.124)
                branch = side * sign if sign else axis.cross(side)
                direction = (axis + branch * self.rand.uniform(1.3, 2.3)).normalized()
                lateral = direction.cross(axis).normalized() * length * 0.303
                spine = root + direction * length
                p = root.lerp(spine, 0.53)
                self.facet(
                    [root, p + lateral, spine, p - lateral],
                    tint(tone, 0.5),
                    tone,
                    tint(tone, 1.11),
                    tone,
                )

    def rose(self, p, out):
        axis = (out + UP * 0.33).normalized()
        size = self.rand.uniform(0.047, 0.074)
        root = p + axis * 0.032
        right = axis.orthogonal().normalized()
        forward = axis.cross(right)
        palette = self.rand.choice(
            [
                ("801c35", "ed5573", "ffb9ae"),
                ("a02e3f", "f95851", "ffad80"),
                ("982838", "dc3b5e", "ffafb3"),
            ]
        )
        for j in range(10):
            a = j * tau / 5 + 0.39 * (j // 5)
            d = (right * cos(a) + forward * sin(a)) * size
            side = axis.cross(d)
            if j < 5:
                self.facet(
                    [
                        p,
                        root + d * 0.81 - side * 0.56,
                        root + d + axis * 0.012,
                        root + d * 0.81 + side * 0.56,
                    ],
                    palette[0],
                    palette[1],
                    palette[2],
                    palette[1],
                )
            else:
                tip = root + axis * 0.034 + d * 0.46
                self.facet(
                    [p + axis * 0.023, tip - side * 0.31, tip + side * 0.35],
                    palette[0],
                    palette[1],
                    palette[2],
                )
        self.add(
            [root + right * 0.021, root + forward * 0.023, root - right * 0.021, root - forward * 0.023],
            "e79c4a",
        )

    def finish(self):
        # Leaves overhang a little differently on each side. Fit the precise
        # survey dimensions after growing the outer leaves, preserving z=0.
        low = [min(v[i] for v in self.verts) for i in range(3)]
        high = [max(v[i] for v in self.verts) for i in range(3)]
        self.verts = [v.copy() for v in self.verts]
        for v in self.verts:
            for k in (0, 1):
                v[k] = (v[k] - low[k]) / (high[k] - low[k]) - 0.5
            if v.z > 0:
                v.z /= high[2]
        return super().finish()


def hedge():
    g = Bed("SFHedge")
    g.soil()
    g.shrub(
        UP * 0.04,
        0.412,
        0.87,
        [(0.8, 0.01), (0.99, 0.19), (1, 0.45), (0.98, 0.66), (0.95, 0.88), (0.76, 0.96)],
        0.48,
        16,
        ["223923", "2a4c2b", "304e2c", "425e2e", "517238", "638040"],
        192,
    )
    g.finish()


def roses():
    g = Bed("SFRoses")
    g.soil()
    for x, y, r, h in [
        (-0.19, -0.06, 0.245, 0.72),
        (0.16, 0.16, 0.273, 0.89),
        (0.18, -0.211, 0.194, 0.53),
        (-0.22, 0.236, 0.167, 0.56),
    ]:
        g.shrub(
            Vector((x, y, 0.036)),
            r,
            h,
            [(0.49, 0.03), (0.99, 0.42), (0.91, 0.71), (0.58, 0.89)],
            1,
            7,
            ["203024", "2c4324", "305b32", "4c6a38"],
            39,
            5,
        )
    g.finish()


def yucca():
    g = Bed("SFYucca")
    g.soil(gravel=True)
    for x, y, r, h, count in [
        (-0.11, 0.11, 0.341, 0.991, 40),
        (0.233, 0.16, 0.208, 0.595, 20),
        (0.14, -0.209, 0.214, 0.49, 19),
        (-0.277, -0.236, 0.153, 0.378, 16),
    ]:
        root = Vector((x, y, 0.04))
        for i in range(count):
            a = i * GOLDEN_ANGLE
            f = i / count
            axis = radial(a)
            side = UP.cross(axis) * r * g.rand.uniform(0.085, 0.143)
            height = h * (0.11 + 0.86 * f) * g.rand.uniform(0.91, 1.13)
            reach = axis * r * (1 - f**1.47) * g.rand.uniform(0.93, 1.15)
            end = root + reach + UP * height
            mid = root + reach * 0.43 + UP * (height * 0.67 + h * 0.074 * (1 - f))
            fold = mid + axis * r * 0.089
            blue = g.rand.choice(["689287", "69938b", "8fa987", "699c99", "79a997", "618c87"])
            blue = tint(blue, 0.79 + 0.27 * f)
            ridge = tint(blue, 0.74)
            edge = mix(blue, "f6dc95", 0.27)
            for s in [-1, 1]:
                a0, a1 = root + side * s * 0.38, mid + side * s
                g.facet([root, a0, a1, fold], "213c31", "354e39", edge, ridge)
                g.facet([fold, a1, end], ridge, edge, tint(blue, 1.16))
    g.finish()


def border():
    g = Bed("SFBorder")
    g.soil(gravel=True)
    for x, y, h in [
        (-0.251, 0.194, 0.85),
        (0.11, 0.23, 0.95),
        (0.305, -0.031, 0.65),
        (-0.30, -0.156, 0.61),
        (-0.052, -0.059, 0.72),
        (0.15, -0.286, 0.51),
        (-0.15, -0.331, 0.475),
    ]:
        root = Vector((x, y, 0.042))
        for i in range(26):
            d = radial(i * GOLDEN_ANGLE)
            left = UP.cross(d) * g.rand.uniform(0.012, 0.023)
            color = g.rand.choice(["65844e", "8c9d62", "648352", "9cab62", "9b9d58", "b5995b"])
            bend = g.rand.uniform(0.07, 0.97)
            height = h * (0.78 - 0.52 * bend) * g.rand.uniform(0.8, 1.11)
            middle = root + d * (0.046 + 0.07 * bend) + UP * (height * 0.46 + 0.161 * bend)
            tip = root + d * (0.067 + 0.197 * bend) + UP * height
            g.facet(
                [root - left, root + left, middle + left, middle - left],
                "2a3c28",
                "39482c",
                color,
                color,
            )
            g.facet([middle - left, middle + left, tip], color, color, mix(color, "f9e7b5", 0.48))
        # Golden poppy cups peeking above arching sprays of grass.
        for i in range(4):
            d = radial(g.rand.random() * tau)
            left = UP.cross(d) * 0.0045
            rim = root + d * g.rand.uniform(0.061, 0.194) + UP * h * g.rand.uniform(0.67, 1.02)
            g.add([root - left, root + left, rim + left, rim - left], "34402e", "9d9f4f")
            col = g.rand.choice(["ffac21", "ffc04c", "ff8f14", "ffcc62"])
            for k in range(4):
                v = radial(k * tau / 4 + i) * 0.039
                center = rim + v + UP * g.rand.uniform(0.042, 0.061)
                side = UP.cross(v) * 1.1
                g.facet([rim, center - side, center + side], "dd5c0c", col, col)
    g.finish()


if __name__ == "__main__":
    mat.use_backface_culling = False
    hedge()
    border()
    yucca()
    roses()
    bpy.ops.export_scene.gltf(
        filepath=str(ROOT / "public/models/planting.glb"),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_texcoords=False,
        export_animations=False,
        export_yup=True,
        export_cameras=False,
    )
