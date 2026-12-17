"""Saints Peter and Paul Church and rectory, North Beach. Run with Blender -b -P.
Local X runs up Filbert, Y runs away from the square. Dimensions in metres
from survey #1265, the parish's 191-foot height and facade photographs.
https://www.salesiansspp.org/our-history
https://commons.wikimedia.org/wiki/File:Front_facade_-_Saints_Peter_and_Paul_Catholic_Church_-_San_Francisco,_CA_-_DSC02576.jpg
https://commons.wikimedia.org/wiki/File:Saints_Peter_and_Paul_Church.JPG
No photographic pixels are included in the model.
"""

import sys
from random import Random
from pathlib import Path
from math import sin, cos, tau, pi

sys.path.insert(0, str(Path(__file__).resolve().parent))
from northmesh import begin, save, detail, placement, face, box, panel, lathe, rod, trim, disc, arch, gable

out = Path(__file__).resolve().parents[1] / "public/models/northchurch.glb"
begin(["Belfry", "Masonry", "Carving"], "Travertine")
stone = "d9d2c3", 1
pearl, white, rim = "ede4d0", "fff5de", "bba996"
shade, shadow, recess = "95856e", "635347", "2b2222"
marble, steps = "b0a9a2", "9f9da0"
roof, copper, iron = "77706c", "527272", "3c3532"
gold, lantern = ("e9b35e", 3), ("ffdc91", 4)
glass = "35475e", 2


def rake(x, y, w, base, top, height, depth, color):
    for side in (-1, 1):
        a, b = (x + side * w / 2, y, base), (x, y, top)
        c, d = (x, y, top + height), (x + side * w / 2, y, base + height)
        face([a, b, c, d], color)
        if depth:
            face([d, c, (x, y + depth, top + height), (d[0], y + depth, d[2])], color)
            face([a, b, (x, y + depth, top), (a[0], y + depth, base)], shade)


def cross(x, y, base, height, color):
    w = height * 0.112
    z = base + height * 0.665
    box(x, y, w, w, base, base + height, color)
    box(x, y, height * 0.65, w * 1.06, z - w / 2, z + w / 2, color)
    with detail("Masonry"):
        for i in (-1, 1):
            box(x + i * height * 0.306, y, w * 1.17, w * 1.36, z - w * 0.73, z + w * 0.73, color)
        box(x, y, w * 1.42, w * 1.42, base + height - w, base + height + 0.02, color)


def lantern_spire(x, y, base, r, h, high):
    # Four corner lanterns on each campanile and shorter pinnacles on the facade.
    lathe(
        x,
        y,
        [
            (base, r, None),
            (base + 0.28, r * 1.08, rim),
            (base + 0.53, r, pearl),
            (base + 0.81, r * 0.9, white),
        ],
    )
    top = base + h * 0.55
    for i in range(6):
        a = tau * i / 6
        rod(x + cos(a) * r * 0.77, y + sin(a) * r * 0.77, base + 0.8, top, 0.115 * r, pearl, 5)
    lathe(
        x,
        y,
        [
            (top - 0.15, r * 0.73, None),
            (top, r * 0.97, rim),
            (top + 0.25, r, pearl),
            (top + 0.38, r * 0.84, shade),
            (base + h, r * 0.076, white),
        ],
    )
    if high:
        cross(x, y, base + h, 0.86, iron)
    else:
        rod(x, y, base + h, base + h + 0.48, 0.043, gold, 5)


def surround(x, y, w, base, spring):
    arch(x, y, w + 0.32, base - 0.08, spring, shade)
    arch(x, y - 0.024, w, base, spring, recess)
    arch(x, y - 0.045, w * 0.78, base + 0.06, spring, "3a4550")
    trim(x, y - 0.096, spring, w * 0.5, w * 0.5 + 0.095, pearl, 10, dy=0.072)
    for s in [-1, 1]:
        box(x + s * (w / 2 + 0.043), y - 0.054, 0.096, 0.10, base, spring, pearl)


def tower(x, clock):
    y = 3.96
    width = 6.34
    box(x, y, width, width, 20, 25.73, stone)
    box(x, y, 6.69, 6.69, 25.44, 25.68, shade)
    box(x, y, 6.88, 6.88, 25.68, 26.01, pearl)
    # Real apertures for the sky behind the bells, including side views.
    for s in (-1, 1):
        for t in (-1, 1):
            xx, yy = x + s * 2.36, y + t * 2.36
            box(xx, yy, 1.68, 1.68, 25.99, 36.69, stone)
            rod(x + s * 2.96, y + t * 2.96, 26, 35.27, 0.81, pearl)
            lantern_spire(x + s * 2.96, y + t * 2.96, 35.17, 0.98, 6.45, True)
    box(x, y, 6.36, 6.36, 31.92, 36.65, stone)
    for j in range(4):
        with placement(x, y, j * pi / 2):
            gable(0, -3.195, 6.38, 36.64, 39.25, stone)
            rake(0, -3.37, 6.42, 36.5, 39.14, 0.22, 0.38, pearl)
            for s in [-1, 1]:
                rod(s * 0.57, -2.95, 26, 31.21, 0.138, pearl)
                box(s * 0.57, -2.95, 0.40, 0.40, 31.03, 31.23, white)
            if j < 2:
                rod(0, -1.7, 27.4, 32.2, 0.074, iron, 5)
            with detail("Masonry"):
                for a in [-1.12, 0, 1.12]:
                    trim(a, -3.13, 31.06, 0.41, 0.586, pearl, 8)
                    trim(a, -3.067, 31.06, 0.58, 0.77, shade, 8)
                trim(0, -3.24, 30.99, 1.54, 1.78, pearl, 15, dy=0.18)
                trim(0, -3.32, 30.99, 1.78, 1.95, rim, 15, dy=0.08)
                trim(0, -3.38, 30.99, 1.95, 2.06, white, 15, dy=0.06)
                for i in range(-2, 3):
                    a = i * 0.56
                    disc(a, -3.208, 32.08 - 0.52 * a * a, 0.205, recess, 8)
                for i in range(-3, 4):
                    a = i * 0.577
                    arch(a, -3.216, 0.46, 33.47, 38.14 - abs(a) * 0.81, rim, 5)
                    arch(a, -3.227, 0.34, 33.45, 38.03 - abs(a) * 0.81, pearl, 5)
                if clock and j == 0:
                    disc(0, -3.25, 35.6, 1.32, pearl, 32)
                    trim(0, -3.27, 35.6, 1.19, 1.28, iron, 36, tau)
                    for i in range(12):
                        trim(0, -3.29, 35.6, 0.86, 1.165, iron, 1, 0.14, i * tau / 12 - 0.07)
                    trim(0, -3.32, 35.6, 0.04, 0.83, iron, 1, 0.21, 2.43)
                    trim(0, -3.33, 35.6, 0.04, 1.12, iron, 1, 0.115, 0.54)
                    disc(0, -3.37, 35.6, 0.146, gold, 10)

    # Octagonal open loggia above the bells.
    lathe(
        x,
        y,
        [
            (35.85, 2.5, None),
            (39.77, 2.46, stone),
            (40.08, 2.65, rim),
            (40.27, 2.78, pearl),
            (40.5, 2.65, shade),
            (40.92, 2.86, white),
            (41.14, 2.72, rim),
            (41.34, 2.68, pearl),
        ],
        8,
        pi / 8,
    )
    for i in range(8):
        a = tau * i / 8 + pi / 8
        rod(x + 2.22 * cos(a), y + 2.22 * sin(a), 41.14, 45.77, 0.206, pearl, 7)
        with detail("Masonry"):
            with placement(x, y, i * pi / 4):
                for a in [-0.64, 0, 0.64]:
                    arch(a, -2.34, 0.49, 39.34, 39.85, shadow, 5)
                    rod(a + 0.295, -2.41, 39.34, 40.06, 0.073, white, 5)
                trim(0, -2.1, 45.21, 0.663, 0.935, pearl, 8, dy=0.19)
    lathe(
        x,
        y,
        [
            (45.54, 2.18, None),
            (45.82, 2.48, shade),
            (46.16, 2.36, white),
            (46.43, 2.16, rim),
            (52.57, 1.07, pearl),
            (52.66, 1.20, rim),
            (52.83, 1.14, white),
            (55.34, 0.21, white),
            (55.51, 0.29, rim),
        ],
        8,
        pi / 8,
    )
    rod(x, y, 55.39, 55.69, 0.15, iron)
    cross(x, y, 55.56, 2.64, gold)
    with detail("Masonry"):
        for i in range(8):
            a = tau * i / 8 + pi / 8
            lathe(
                x + cos(a) * 1.99,
                y + sin(a) * 1.99,
                [(46.25, 0.26, None), (47.48, 0.24, pearl), (47.91, 0.035, white)],
                6,
            )


# Sanctuary, side aisles, nave and gilded ridge cross.
box(0, 24.7, 30.16, 45.6, -5, 17.32, stone)
box(0, 24.2, 15.56, 44.5, 17.26, 22.04, stone)
rake(0, 1.93, 16.11, 21.87, 25.47, 0.24, 44.85, roof)
for y in [1.95, 46.45]:
    gable(0, y, 15.56, 22.0, 25.55, stone)
box(0, 47.34, 11.84, 1.36, -4.2, 23.5, stone)
for i in [-1, 1]:
    box(i * 11.68, 24.47, 7.2, 45.43, 17.26, 17.7, roof)
    box(i * 15, 24.3, 0.41, 45.57, 17.52, 18.31, pearl)
    tower(i * 10.3, i < 0)
    with detail("Masonry"):
        with placement(i * 15.08, 24.5, i * pi / 2):
            for k in range(-3, 4):
                a = k * 5.47
                surround(a, -0.044, 2.36, 6.46, 13.86)
                for dx in [-0.53, 0, 0.53]:
                    panel(a + dx, -0.102, 0.41, 6.87, 13.84, glass)
                box(a + 2.61, -0.17, 0.56, 0.46, -4, 17.3, pearl)
                box(a + 2.61, -0.39, 0.83, 0.52, 4.61, 5.12, rim)
                arch(a, 7.198, 2.28, 18.41, 20.02, shadow)
                arch(a, 7.15, 2.04, 18.5, 20.01, glass)

# White masonry screen in front of the towers.
box(0, 0.99, 30.4, 1.98, -4.4, 19.61, stone)
box(0, 0, 30.46, 0.16, -3.2, 1.58, marble)
for x, w, top in [(-10.28, 9.87, 22.86), (0, 14.04, 25.89), (10.28, 9.87, 22.86)]:
    gable(x, -0.009, w, 19.6, top, stone)
    rake(x, -0.115, w, 19.48, top - 0.18, 0.26, 1.36, pearl)
    rake(x, -0.183, w, 19.44, top - 0.18, 0.093, 0.113, shade)
    with detail("Masonry"):
        rake(x, -0.035, w, 18.24, top - 1.38, 0.104, 0.10, shade)
        n = int(w / 0.64) // 2
        for i in range(-n, n + 1):
            a = i * 0.64
            b = (1 - abs(a) * 2 / w) * (top - 19.61)
            arch(x + a, -0.058, 0.52, 18.77 + b, 19.12 + b, shade, 4)
            arch(x + a, -0.065, 0.39, 18.75 + b, 19.07 + b, pearl, 4)
cross(0, 0.21, 25.84, 3.52, gold)
for s in [-1, 1]:
    for x in [s * 6.52, s * 14.38]:
        box(x, 0, 1.62, 1.11, -2.76, 19.84, pearl)
        box(x, 0, 1.89, 1.42, 19.8, 20.14, shade)
        box(x, 0, 1.98, 1.47, 20.1, 20.32, white)
        lantern_spire(x, 0.02, 20.26, 1.04, 5.81, False)
        with detail("Masonry"):
            for u in [-0.48, 0, 0.48]:
                panel(x + u, -0.565, 0.39, 1, 18.33, stone)
                arch(x + u, -0.572, 0.39, 18.46, 19.25, shade, 7)
                arch(x + u, -0.58, 0.30, 18.44, 19.19, pearl, 7)
            box(x, -0.46, 1.8, 0.48, 18.31, 18.46, rim)
            box(x, -0.45, 1.93, 0.57, 7.57, 7.8, pearl)
            box(x, -0.42, 1.84, 0.51, -2, 1.43, marble)
    for u in [8.1, 12.67]:
        for z in [8.22, 14.23, 16.52]:
            panel(s * u, -0.05, 0.28, z, z + 0.65, shadow)
            panel(s * u, -0.059, 0.18, z, z + 0.64, glass)

# Rose of twelve petals. Each lancet has a pointed inner trace, leaded
# divisions and independent jewel colours that glow from within after dark.
z = 15.57
disc(0, -0.05, z, 2.46, shadow, 48)
disc(0, -0.074, z, 2.2, glass, 48)
trim(0, -0.121, z, 2.21, 2.35, rim, 44, tau, dy=0.04)
trim(0, -0.168, z, 2.35, 2.53, pearl, 44, tau, dy=0.03)
with detail("Masonry"):
    for i in range(12):
        a = tau * i / 12
        color = [("546884", 2), ("8e4848", 2), ("486978", 2)][i % 3]
        trim(0, -0.105, z, 0.34, 1.67, color, 4, 0.426, a - 0.213)
        trim(0, -0.143, z, 0.26, 1.74, white, 1, 0.059, a + pi / 12 - 0.03)
        x1, z1 = 1.59 * cos(a), z + 1.59 * sin(a)
        trim(x1, -0.155, z1, 0.401, 0.475, white, 11, pi, a - pi / 2)
        disc(x1, -0.129, z1, 0.231, ("b48660", 2), 7)
        disc(1.22 * cos(a), -0.139, z + 1.22 * sin(a), 0.21, ("305177", 2), 7)
    trim(0, -0.17, z, 0.25, 0.356, white, 18, tau)
    disc(0, -0.121, z, 0.25, lantern)
for zz, ww, color, depth in [
    (7.56, 0.12, rim, 0.28),
    (7.72, 0.066, pearl, 0.32),
    (10.72, 0.12, rim, 0.33),
    (11.22, 0.14, pearl, 0.46),
    (13.04, 0.108, rim, 0.26),
]:
    gap = 4.089 if zz < 11.28 else 0.0
    for side in (-1, 1):
        box(side * (15.235 + gap) * 0.5, -depth * 0.5, 15.235 - gap, depth, zz, zz + ww, color)
with detail("Masonry"):
    # Blind gallery, miniature round-headed windows, carved consoles.
    for center, count in [(0, 13), (-10.43, 5), (10.43, 5)]:
        for i in range(count):
            x = center + (0.851 if center == 0 else 1.22) * (i - (count - 1) / 2)
            arch(x, -0.06, 0.834, 11.42, 12.48, shadow, 8)
            arch(x, -0.088, 0.62, 11.43, 12.46, rim, 8)
            arch(x, -0.103, 0.38, 11.44, 12.41, glass if i % 4 else shade, 7)
            trim(x, -0.242, 12.48, 0.326, 0.485, pearl, 8, dy=0.128)
            for t in [-1, 1]:
                rod(x + 0.365 * t, -0.132, 11.36, 12.49, 0.07, white, 5)
        for i in range(count * 3):
            x = center + (0.29 if center == 0 else 0.39) * (i - (count * 3 - 1) / 2)
            if abs(x) > 2.32:
                box(x, -0.14, 0.156, 0.27, 10.851, 11.22, pearl)


def door(x, y, floor, top, w):
    arch(x, y, w, floor, top, recess)
    panel(x, y - 0.021, w * 0.903, floor, top - 0.14, "583426")
    with detail("Carving"):
        for i in range(4):
            u = x + (i - 1.5) * w * 0.216
            for h in range(4):
                b = floor + 0.094 + (top - floor - 0.31) * h / 4
                t = b + (top - floor - 0.31) * 0.218
                panel(u, y - 0.029, 0.19 * w, b, t, "2c2020")
                panel(u, y - 0.035, 0.148 * w, b + 0.06, t - 0.078, "704733")
        for s in [-1, 1]:
            box(x + s * 0.115, y - 0.072, 0.044, 0.063, floor + 0.78, floor + 1.32, gold)


# Grand recessed portal with nested rope mouldings and engaged columns.
door(0, -0.13, 1.64, 7.42, 3.18)
trim(0, -0.21, 7.42, 0, 1.79, rim, 22)
trim(0, -0.16, 7.42, 1.74, 3.91, recess, 32)
for n in [-1, 1]:
    panel(n * 2.75, -0.13, 2.26, 1.56, 7.43, shadow)
for i in range(4):
    r = 1.85 + i * 0.574
    y = -0.24 - i * 0.144
    trim(0, y, 7.42, r, r + 0.278, pearl, 30, dy=0.162)
    trim(0, y + 0.065, 7.42, r + 0.278, r + 0.469, shade, 30, dy=-0.064)
    for s in (-1, 1):
        x = s * (r + 0.2)
        lathe(
            x,
            y,
            [
                (1.47, 0.32, None),
                (1.82, 0.32, marble),
                (2.02, 0.219, pearl),
                (7.04, 0.208, pearl),
                (7.29, 0.316, rim),
                (7.41, 0.313, pearl),
            ],
            10,
        )
        with detail("Carving"):
            for j in range(72):
                a = j * tau / 24
                zz = 2 + j * 0.069
                face(
                    [
                        (x + 0.235 * cos(a + d), y + 0.235 * sin(a + d), zz + h)
                        for h, d in [(0, 0), (0.069, 0.262), (0.069, 0.718), (0, 0.456)]
                    ],
                    rim,
                )
            for j in [-0.17, 0, 0.17]:
                disc(x + j, y - 0.334, 7.244, 0.084, white, 6)
with detail("Masonry"):
    for i in range(11):
        a = 0.148 + i * 0.284
        disc(1.45 * cos(a), -0.222, 7.42 + 1.45 * sin(a), 0.116, recess, 6)
    box(0, -0.27, 3.72, 0.36, 6.64, 7.24, rim)
    box(0, -0.30, 3.80, 0.41, 7.21, 7.34, pearl)
    # Relief with carved wings in the tympanum.
    disc(0, -0.242, 7.991, 0.504, shade, 24)
    trim(0, -0.259, 7.991, 0.40, 0.48, pearl, 24, tau)
    disc(0, -0.27, 8.238, 0.20, pearl, 10)
    cross(0, -0.298, 7.611, 0.748, "b48d53")
    for s in [-1, 1]:
        for i in range(6):
            dx = s * (0.45 + i * 0.084)
            face(
                [
                    (dx, -0.272, 7.82 - i * 0.03),
                    (dx + s * 0.42, -0.272, 8.356 - i * 0.113),
                    (dx + s * 0.5, -0.272, 8.269 - i * 0.113),
                ],
                pearl,
            )
    for i in range(10):
        box(0, -0.8 - i * 0.39, 8.69, 0.436, -1.2, 1.71 - i * 0.157, ["bdb6a9", "c8c1b7", "c7c3bb"][i % 3])
    for x in [-2.2, 2.2, -4.15, 4.15]:
        for i in range(4):
            y = -1.1 - 1.0 * i
            rod(x, y, 1.53 - i * 0.401, 2.52 - i * 0.401, 0.041, iron, 6)
        for d in [0, 0.05]:
            face(
                [(x + d, y, z) for y, z in [(-0.69, 2.64), (-4.33, 1.18), (-4.33, 1.268), (-0.69, 2.726)]],
                iron,
            )
for s in (-1, 1):
    x = s * 10.45
    door(x, -0.12, 1.13, 4.6, 2.31)
    trim(x, -0.23, 4.59, 1.17, 1.52, pearl, 18, dy=0.11)
    rake(x, -0.276, 3.94, 4.69, 6.25, 0.21, 0.31, pearl)
    for a in [-1.32, 1.32]:
        rod(x + a, -0.223, 0.62, 4.72, 0.147, pearl)
    disc(x, -0.039, 9.32, 1.58, shade, 26)
    disc(x, -0.075, 9.32, 1.43, stone, 26)
    trim(x, -0.154, 9.32, 1.54, 1.73, pearl, 32, tau, dy=0.08)
    with detail("Carving"):
        for j in range(18):
            trim(x, -0.094, 9.32, 0.33, 1.24, rim, 1, 0.148, j * tau / 18)
        disc(x, -0.117, 9.32, 0.39, pearl)
        surround(5.03 * s, -0.065, 0.38, 2.99, 5.2)
        box(x, -0.56, 3.44, 1.13, -1.9, 1.13, rim)
        for i in range(11 if s < 0 else 2):
            box(x, -1.28 - i * 0.28, 3.49, 0.302, -1.9, 0.975 - i * 0.157, steps)
        # Sculpted winged figures on the jamb corbels.
        k = s * 6.49
        lathe(
            k,
            -0.75,
            [
                (6.38, 0.09, None),
                (6.81, 0.24, rim),
                (7.3, 0.654, pearl),
                (7.42, 0.68, rim),
                (7.48, 0.44, white),
                (8.43, 0.29, pearl),
                (8.49, 0.169, rim),
                (8.68, 0.217, white),
                (8.85, 0.089, pearl),
            ],
            7,
        )
        for d in [-1, 1]:
            for j in range(4):
                a = k + d * (0.36 + j * 0.074)
                lathe(
                    a,
                    -0.65,
                    [
                        (7.78 - j * 0.036, 0.042, None),
                        (8.37 - j * 0.128, 0.124, rim),
                        (8.68 - j * 0.139, 0.032, pearl),
                    ],
                    5,
                )

# West rectory and low annex sharing the surveyed parcel.
stucco = "d3bb99", 1
box(-23.42, 8.63, 16.48, 19.29, -4.53, 12.62, stucco)
box(-23.42, 8.63, 16.91, 19.68, 12.16, 12.52, pearl)
box(-23.42, 8.63, 16.91, 19.68, 12.52, 12.84, "82472d")
box(-16.02, 41.34, 19.31, 9.72, -5.5, 15.51, stucco)
box(-16.03, 41.34, 19.66, 9.99, 15.51, 15.86, roof)
box(-16.22, 29.64, 2.21, 14.5, -4.4, 15.63, stucco)
for s in [-1, 1]:
    face(
        [
            (-23.42 + s * 8.5, -1.22, 12.84),
            (-23.42 + s * 8.5, 18.45, 12.84),
            (-23.42, 13.28, 15.6),
            (-23.42, 3.64, 15.6),
        ],
        "a56242",
    )
    face(
        [
            (-31.92, 8.615 + s * 9.835, 12.84),
            (-14.92, 8.615 + s * 9.835, 12.84),
            (-23.42, 8.46 + s * 4.82, 15.6),
        ],
        "9b5136",
    )
with detail("Masonry"):
    for X, Y, N, a in [(-23.42, -1.03, 6, 0), (-31.69, 8.63, 7, -pi / 2), (-16, 46.24, 7, pi)]:
        with placement(X, Y, a):
            for row in range(3):
                z = 1.6 + 3.52 * row
                box(0, -0.056, N * 2.74, 0.121, z - 0.24, z - 0.12, pearl)
                for i in range(N):
                    x = (i - (N - 1) * 0.5) * 2.74
                    panel(x, -0.044, 1.57, z, z + 2.14, shade)
                    panel(x, -0.079, 1.33, z + 0.066, z + 2.01, glass)
                    panel(x, -0.11, 0.084, z, z + 2.2, pearl)
                    panel(x, -0.116, 1.39, z + 1.3, z + 1.41, rim)
                    box(x, -0.11, 1.72, 0.26, z - 0.16, z + 0.08, white)
                    if row == 2:
                        trim(x, -0.144, z + 2.14, 0.49, 0.69, white, 8)
            for j in range(N * 5):
                x = (j - (N * 5 - 1) * 0.5) * 0.547
                box(x, -0.148, 0.182, 0.282, 11.78, 12.31, rim)
    door(-23.42, -1.38, -1.51, 3.02, 2.17)
    for i in range(4):
        box(-23.42, -1.63 - i * 0.322, 3.09, 0.43, -2.82, -1.18 - 0.16 * i, steps)

# Hand-set inscriptions and glazed parish notice boards. The material index
# selects the corresponding type specimen from the canvas in northChurch.js.
for x, y, w, z, h, row in [
    (-10.46, -0.174, 6.10, 7.23, 0.47, 5),
    (-4.91, -0.219, 1.51, 7.23, 0.47, 6),
    (0, -0.469, 3.41, 6.94, 0.47, 7),
    (4.91, -0.219, 1.51, 7.23, 0.47, 8),
    (10.46, -0.174, 6.10, 7.23, 0.47, 9),
    (-6.55, -0.706, 1.49, 1.691, 1.09, 10),
    (6.55, -0.706, 1.49, 2.61, 1.09, 11),
    (-23.42, -1.472, 4.35, 4.26, 0.48, 12),
]:
    with detail("Carving"):
        box(
            x,
            y + 0.10,
            w + 0.083,
            0.156,
            z - h / 2 - 0.077,
            z + h / 2 + 0.075,
            iron if row in [10, 11] else rim,
        )
        panel(x, y, w, z - h / 2, z + h / 2, (white, row))

# Filbert Street drops by three metres across the frontage. Fit the cast-iron
# acorn lights, brass finials, and planting beds to the surveyed curb.
green = "21463e"
brass = "b18d4b"


def acorn(x, y, z, s):
    lathe(
        x,
        y,
        [
            (z, 0.19 * s, None),
            (z + 0.07 * s, 0.235 * s, brass),
            (z + 0.184 * s, 0.19 * s, green),
            (z + 0.254 * s, 0.145 * s, green),
            (z + 0.425 * s, 0.298 * s, lantern),
            (z + 0.69 * s, 0.316 * s, lantern),
            (z + 0.77 * s, 0.268 * s, lantern),
            (z + 0.877 * s, 0.153 * s, lantern),
            (z + 0.932 * s, 0.107 * s, green),
            (z + 1.09 * s, 0.012 * s, brass),
        ],
        10,
    )
    for j in range(4):
        a = j * pi * 0.5
        rod(x + 0.301 * s * cos(a), y + 0.301 * s * sin(a), z + 0.45 * s, z + 0.694 * s, 0.021 * s, green, 4)


with detail("Masonry"):
    for x, z in [(-30.61, -1.87), (-13.53, -0.82), (13.63, 1.08)]:
        y = -5.76
        lathe(
            x,
            y,
            [
                (z - 0.32, 0.32, None),
                (z + 0.146, 0.32, green),
                (z + 0.19, 0.273, brass),
                (z + 0.84, 0.196, green),
                (z + 0.924, 0.221, green),
                (z + 0.96, 0.202, brass),
                (z + 1.11, 0.106, green),
                (z + 4.55, 0.088, green),
                (z + 4.608, 0.145, brass),
                (z + 4.693, 0.197, green),
            ],
            10,
        )
        for j in range(6):
            a = j * pi / 3
            rod(x + cos(a) * 0.216, y + sin(a) * 0.216, z + 0.172, z + 0.779, 0.025, "24473d", 4)
        acorn(x, y, z + 4.65, 1.36)
        box(x, y, 0.278, 0.321, z + 2.7, z + 2.86, green)
    for s in [-1, 1]:
        box(s * 4.51, -1.43, 0.393, 2.81, -0.49, 1.71, marble)
        box(s * 4.51, -1.43, 0.47, 2.88, 1.71, 1.83, "c6bfb2")
        box(s * 4.51, -2.67, 0.54, 0.562, 1.82, 2.0, rim)
        acorn(s * 4.51, -2.67, 2, 0.81)
        lathe(s * 5.037, -0.406, [(2.733, 0.079, None), (2.83, 0.127, rim), (2.931, 0.218, pearl)], 7)
        # Carved fan relief in the tympanum.
        for j in range(11):
            trim(s * 10.45, -0.18, 4.58, 0.084, 1.08, rim, 1, 0.155, j * pi / 11 + 0.06)

# Ornamental evergreen standards in ochre clay and geranium clusters in bowls.
# Matched low-poly leaf clumps provide profile detail without texture cutouts.
rng = Random(1265)


def greenery(x, y, z, r, h, c):
    lathe(
        x,
        y,
        [
            (z - h * 0.5, 0.021, None),
            (z - h * 0.16, r * 0.943, c),
            (z + 0.188 * h, r, c),
            (z + h * 0.5, 0.024, c),
        ],
        5,
    )


with detail("Carving"):
    for x, y, z, topiary in [
        (-20.75, -1.92, -1.44, True),
        (-26.04, -1.92, -1.79, True),
        (-7.94, -1.24, -0.59, False),
        (7.97, -1.24, 0.6, False),
        (-12.92, -1.42, -0.95, False),
        (12.92, -1.42, 0.964, False),
        (-5.165, -1.0, -0.37, True),
        (5.165, -1.0, 0.365, True),
    ]:
        lathe(
            x,
            y,
            [
                (z - 0.113, 0.346, None),
                (z + 0.086, 0.364, "804526"),
                (z + 0.103, 0.311, "683314"),
                (z + 0.481, 0.461, "a5552d"),
                (z + 0.49, 0.495, "813d27"),
                (z + 0.608, 0.496, "bd7047"),
                (z + 0.623, 0.36, "9a4a33"),
                (z + 0.579, 0.006, "33241b"),
            ],
            10,
        )
        if topiary:
            rod(x, y, z + 0.52, z + 1.852, 0.058, "493726", 6)
            greenery(x, y, z + 1.904, 0.435, 1.189, "25401f")
            for i in range(17):
                a = i * 2.4
                dz = i / 17 - 0.5
                r = 0.311 - 0.48 * dz * dz
                greenery(
                    x + cos(a) * r,
                    y + sin(a) * r,
                    z + 1.933 + dz,
                    0.19,
                    0.428,
                    rng.choice(["304928", "567432", "34521a", "43602f"]),
                )
        for i in range(15):
            a = i * 2.4
            r = 0.137 + i * 0.023
            xx, yy = x + cos(a) * r, y + sin(a) * r
            zz = z + 0.89 - r * 0.376 + rng.random() * 0.096
            greenery(xx, yy, zz - 0.085, 0.176, 0.346, rng.choice(["2d512a", "335325", "4b7329", "598431"]))
            if not topiary or i % 4 == 1:
                greenery(
                    xx, yy, zz + 0.077, 0.081, 0.155, rng.choice(["dc3132", "fff1d4", "c22344", "d23353"])
                )

# Three tricolours on inclined iron brackets along the rectory. Their
# material tags select the wind response in the vertex shader.
with detail("Masonry"):
    for x in [-28.89, -23.42, -17.95]:

        def sash(u, v):
            return (
                x + u * 0.93,
                -1.43 - u * 0.42 - v * 0.74 + 0.101 * sin(u * 7.63 + v * 0.71),
                8.69 + v * 0.89 - u * 0.13,
            )

        for i in range(18):
            col = ["18754b", "fff1d7", "bc2b34"][i // 6]
            for j in range(3):
                a, b = i * 0.118, j * 0.466
                face(
                    [sash(a, b), sash(a + 0.118, b), sash(a + 0.118, b + 0.466), sash(a, b + 0.466)],
                    (col, 13),
                )
        for offset in [-0.046, 0.046]:
            face(
                [
                    (x + offset, y, z)
                    for y, z in [(-1.08, 8.29), (-1.08, 8.42), (-2.65, 10.24), (-2.65, 10.11)]
                ],
                iron,
            )
        face(
            [
                (x + dx, y, z)
                for dx, y, z in [
                    (-0.046, -1.08, 8.29),
                    (0.046, -1.08, 8.29),
                    (0.046, -2.65, 10.11),
                    (-0.046, -2.65, 10.11),
                ]
            ],
            iron,
        )
        box(x, -1.21, 0.196, 0.309, 8.19, 8.47, brass)
        greenery(x, -2.64, 10.244, 0.077, 0.19, gold)


save(out, "Carving")
