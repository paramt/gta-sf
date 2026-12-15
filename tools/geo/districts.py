"""Blender compiler for the BSF3 city stream. Roofs retain all inner rings.
Street walls and collisions share one outline. The control vertices for roofs
come from sampled USGS surface elevations. Blender triangulates the constrained surface.
"""

import bpy
from mathutils import Vector, geometry
from pathlib import Path
from collections import Counter
import gzip, json, os, struct

bpy.ops.wm.read_factory_settings(use_empty=True)
ROOT = Path(os.getenv("BAYLINE_DATA", "/tmp/baysf"))
stats = Counter()
header = struct.Struct("<ihhHBhHHiBBBHHBBHHH")


def signed(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def inside(x, z, line):
    flip = False
    a, b = line[-1]
    for c, d in line:
        if (b > z) != (d > z) and x < (c - a) * (z - b) / (d - b) + a:
            flip = not flip
        a, b = c, d
    return flip


def constrained(pts, rings):
    # The CDT returns triangles between constraints, including holes. Remove
    # hole interiors before converting Blender's vertex map to stream indices.
    constraints = []
    start = 0
    for ring in rings:
        n = len(ring)
        constraints.extend((start + j, start + (j + 1) % n) for j in range(n))
        start += n
    _, _, faces, original, _, _ = geometry.delaunay_2d_cdt(pts, constraints, [], 1, 0.00001, True)
    # A courtyard can legally touch the outer ring at one vertex. Blender
    # merges the coincident vertices and points both to their input indices.
    if not all(original):
        return
    for face in faces:
        a, b, c = (original[j][0] for j in face)
        if len(rings) > 1:
            x = (pts[a][0] + pts[b][0] + pts[c][0]) / 3
            z = (pts[a][1] + pts[b][1] + pts[c][1]) / 3
            if not inside(x, z, rings[0]) or any(inside(x, z, hole) for hole in rings[1:]):
                continue
        yield a, b, c


def triangles(verts, faces, expected):
    area = 0
    indices = []
    for a, b, c in faces:
        size = signed(verts[a], verts[b], verts[c])
        if size:
            area += abs(size)
            indices.extend((a, c, b) if size > 0 else (a, b, c))
    # Integer arithmetic makes missing or doubly covered roof sections detectable
    # even for very small triangles. A partial result must never reach the file.
    return indices if area == expected else []


def compile_feature(row):
    ident, x, z, h, style, yaw, w, d, meta, rings, source, dz, extra = row
    verts = [p for ring in rings for p in ring]
    n = len(verts)
    holes = [len(r) for r in rings[1:]]
    expected = sum(
        ring[j - 1][0] * v - ring[j - 1][1] * u for ring in rings for j, (u, v) in enumerate(ring)
    )
    assert n >= 3 and expected > 0, (ident, "invalid ring orientation")
    indices = []
    if extra or holes:
        pts = verts + [q[:2] for q in extra]
        indices = triangles(pts, constrained(pts, rings), expected)
        if indices:
            verts = pts
            if extra:
                dz = dz + [p[2] for p in extra]
    if not indices:
        faces = geometry.tessellate_polygon([[Vector(p) for p in r] for r in rings])
        indices = triangles(verts, faces, expected)
        if not indices:
            indices = triangles(verts, constrained(verts, rings), expected)
    nv = len(verts)
    assert indices, (ident, "roof area mismatch", expected)
    assert not dz or len(dz) == nv, (ident, "invalid elevation samples")
    if dz and any(dz):
        source |= 128
        stats["relief"] += 1
    stats["triangles"] += len(indices) // 3
    stats["vertices"] += nv
    stats["holes"] += len(holes)
    assert nv < 65536 and len(holes) < 256
    buf = bytearray(
        header.pack(
            ident, x, z, h, style, yaw, w, d, *meta, source, len(holes), n, nv, len(indices) // 3
        )
    )
    if holes:
        buf.extend(struct.pack("<%dH" % len(holes), *holes))
    buf.extend(struct.pack("<%dh" % (2 * nv), *(v for p in verts for v in p)))
    if source & 128:
        buf.extend(struct.pack("<%db" % nv, *(max(-127, min(127, v)) for v in dz)))
    buf.extend(bytes(indices) if nv < 257 else struct.pack("<%dH" % len(indices), *indices))
    return buf


def main():
    tiles = {}
    for part in range(4):
        for line in open(ROOT / ("roof-%02d.jsonl" % part)):
            row = json.loads(line)
            key = (row[1] // 768, row[2] // 768)
            tiles.setdefault(key, bytearray()).extend(compile_feature(row))
            stats["features"] += 1
        print("Blender districts", part, stats, flush=True)
    # Atomic replace ensures a running game never reads a partial file.
    destination = Path("public/city/blocks.bin")
    tmp = destination.with_suffix(".part")
    with open(tmp, "wb") as stream, gzip.GzipFile(
        fileobj=stream, mode="wb", mtime=0, compresslevel=6
    ) as file:
        file.write(struct.pack("<4sI", b"BSF3", stats["features"]))
        for key in sorted(tiles):
            file.write(tiles[key])
    tmp.replace(destination)
    print("Survey blocks", stats, destination.stat().st_size)


if __name__ == "__main__":
    main()
