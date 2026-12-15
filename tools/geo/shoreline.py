"""Blender triangulation for the supplemental city polygons. The output retains raw rings and ODbL attribution."""

import bpy, json, gzip, os
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
ROOT = Path(os.environ.get("BAYLINE_DATA", "/tmp/baysf"))
rows = json.loads((ROOT / "shore.json").read_text())
verts = []
faces = []
for kind, name, ring, base in rows:
    first = len(verts)
    verts.extend((x, -z, 0.0) for x, z in ring)
    faces.append(list(range(first, len(verts))))
mesh = bpy.data.meshes.new("Park and harbor survey")
mesh.from_pydata(verts, [], faces)
mesh.update()
mesh.calc_loop_triangles()
for row in rows:
    row.append([])
for tri in mesh.loop_triangles:
    i = tri.polygon_index
    rows[i][-1].extend(a - faces[i][0] for a in tri.vertices)
data = {
    "source": "© OpenStreetMap contributors, https://www.openstreetmap.org/copyright",
    "license": "ODbL 1.0 https://opendatacommons.org/licenses/odbl/1-0/",
    "features": rows,
}
with gzip.GzipFile(filename="public/city/shores.bin", mode="wb", compresslevel=7, mtime=0) as out:
    out.write(json.dumps(data, separators=(",", ":")).encode())
print(len(rows), "features", len(mesh.loop_triangles), "triangles")
