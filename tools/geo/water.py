"""Extract SF waterfront structures and pools from the Geofabrik Northern California extract."""

import osmium as osm
from survey import *

source = ROOT / "norcal.osm.pbf"
if not (ROOT / "water.json").exists():
    paths = defaultdict(list)
    keys = [
        ("natural", "water"),
        ("natural", "coastline"),
        ("man_made", "pier"),
        ("man_made", "breakwater"),
        ("man_made", "groyne"),
        ("leisure", "marina"),
        ("leisure", "pitch"),
        ("leisure", "swimming_pool"),
        ("leisure", "track"),
    ]
    for way in (
        osm.FileProcessor(source)
        .with_locations("sparse_mem_array")
        .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
        .with_filter(osm.filter.TagFilter(*keys))
    ):
        if not way.nodes or not way.nodes[0].location.valid():
            continue
        if not -122.548 < way.nodes[0].lon < -122.346 or not 37.697 < way.nodes[0].lat < 37.838:
            continue
        pts = [geo(p.lon, p.lat) for p in way.nodes if p.location.valid()]
        if len(pts) < 2:
            continue
        t = way.tags
        kind = t.get("natural") or t.get("man_made") or t.get("leisure")
        if kind == "pitch":
            kind = t.get("sport", "pitch").split(";")[0]
        paths[kind].append([t.get("name", ""), fixed(LineString(pts).simplify(0.55).coords)])
    print({k: len(v) for k, v in paths.items()})
    (ROOT / "water.json").write_text(json.dumps(paths))
# Compile metered pier outlines including narrow marina gangways recorded as lines.
shore = []
land = np.load(ROOT / "heights.npy")
allowed = [
    "pier",
    "breakwater",
    "water",
    "tennis",
    "baseball",
    "basketball",
    "soccer",
    "track",
    "marina",
]
paths = read("water")
for k in allowed:
    for name, coords in paths[k]:
        if not coords or max(abs(a) for p in coords for a in p) > 8190:
            continue
        if coords[0] != coords[-1]:
            shape = LineString(coords).buffer(1.28 if k == "pier" else 2.85, cap_style=2, join_style=2)
        else:
            if len(coords) < 4:
                continue
            shape = Polygon(coords).buffer(0)
        if shape.is_empty or shape.area < 2:
            continue
        if shape.geom_type == "MultiPolygon":
            shape = max(shape.geoms, key=lambda s: s.area)
        # Very long concave axes need extra vertices where the surface follows a slope.
        ring = list(shape.simplify(0.3).exterior.coords)[:-1]
        if len(ring) < 3:
            continue
        if shape.exterior.is_ccw:
            ring.reverse()
        box = list(shape.minimum_rotated_rectangle.exterior.coords)
        a, b, c = box[:3]
        if math.dist(a, b) < math.dist(b, c):
            a, b, c = box[1:4]
        h = np.median([land[round(z / 8) + 1024, round(x / 8) + 1024] for x, z in ring])
        if k == "water" and h < 2.7:
            continue
        base = [
            *shape.minimum_rotated_rectangle.centroid.coords[0],
            math.atan2(b[1] - a[1], b[0] - a[0]),
            math.dist(a, b),
            math.dist(b, c),
            float(h),
        ]
        shore.append((k, name, fixed(ring), [round(a, 4) for a in base]))
(ROOT / "shore.json").write_text(json.dumps(shore, separators=(",", ":")))
print(len(shore), "shore and park features")
