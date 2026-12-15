"""Collect pedestrian sections and named or landscaped trails as a standalone OSM overlay."""

from survey import *
import osmium as osm

source = ROOT / "norcal.osm.pbf"
veg = np.frombuffer(
    gzip.decompress((OUT / "surface.bin").read_bytes())[D * D * 2 :], dtype=np.uint8
).reshape(D, D)
data = []
keys = [("highway", kind) for kind in ["footway", "steps", "path", "pedestrian", "cycleway"]]
for way in (
    osm.FileProcessor(source)
    .with_locations("sparse_mem_array")
    .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
    .with_filter(osm.filter.TagFilter(*keys))
):
    if not way.nodes or not way.nodes[0].location.valid():
        continue
    if not -122.519 < way.nodes[0].lon < -122.362 or not 37.707 < way.nodes[0].lat < 37.826:
        continue
    t = way.tags
    if (
        t.get("access") in ["private", "no"]
        or t.get("indoor")
        or t.get("tunnel")
        or t.get("area") == "yes"
    ):
        continue
    if t.get("footway") in ["crossing", "sidewalk", "traffic_island"]:
        continue
    pts = [geo(p.lon, p.lat) for p in way.nodes if p.location.valid()]
    if len(pts) < 2:
        continue
    x, z = pts[len(pts) // 2]
    if max(abs(x), abs(z)) >= 7900:
        continue
    kind = t.get("highway")
    park = bool(veg[round(z / 8) + 1024, round(x / 8) + 1024])
    name = t.get("name", "")
    if not name and not park and kind not in ("pedestrian", "steps"):
        continue
    line = LineString(pts).simplify(0.82, preserve_topology=False)
    if line.length < 7:
        continue
    data.append({"name": name, "type": kind, "path": fixed(line.coords)})
print(
    len(data),
    "walks",
    sum(len(d["path"]) - 1 for d in data),
    "edges",
    sum(LineString(d["path"]).length for d in data),
    "meters",
)
compressed(
    "walks",
    json.dumps(
        {
            "source": "© OpenStreetMap contributors https://www.openstreetmap.org/copyright",
            "license": "ODbL 1.0 https://opendatacommons.org/licenses/odbl/1-0/",
            "paths": data,
        },
        separators=(",", ":"),
    ).encode(),
)
