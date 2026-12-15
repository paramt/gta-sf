"""Prepare real footprint rings, including courtyards, for the Blender compiler.
DataSF is the base. OSM provides supplemental structures, attributes and names.
A sampled 3DEP surface supplies relative elevations independently of game terrain.
"""

from survey import ROOT, read, compressed, geo
from shapely import Polygon
from collections import Counter
import numpy as np
import math, json
import shapely as shp
from scipy.spatial import cKDTree
from PIL import ImageColor
import re


def address_tree():
    data = read("atlas")
    samples = []
    links = []
    for idx, kind, one, w, rail, bridge, pts in data["ways"]:
        if kind in [1, 6]:
            continue
        for a, b in zip(pts, pts[1:]):
            d = math.dist(a, b)
            if d < 0.5:
                continue
            dx, dz = (b[0] - a[0]) / d, (b[1] - a[1]) / d
            for u in np.arange(0, d, 5):
                samples.append((a[0] + u * dx, a[1] + u * dz))
                links.append((dx, dz, w))
    return cKDTree(samples), samples, links


def number(value):
    if not value:
        return 0
    match = re.match(r"^([\d.]+)\s*(.*)", str(value))
    if not match:
        return 0
    try:
        return float(match[1]) * (0.3048 if match[2].startswith(("ft", "feet", "'")) else 1)
    except ValueError:
        return 0


def color(value):
    try:
        c = ImageColor.getrgb(value.lower().replace("_", "").split(";")[0])
        return (c[0] >> 3) * 2048 + (c[1] >> 2) * 32 + (c[2] >> 3)
    except (AttributeError, ValueError, TypeError):
        return 0


def observations():
    # Keep rings as individual components. A single municipal ID can refer to
    # several detached structures. Their holes must stay open through every LOD.
    sf = []
    ids = []
    heights = []
    for i in range(18):
        for item in read("b%02d" % i):
            for shape in item["shape"]["coordinates"]:
                rings = [[geo(*p[:2]) for p in line] for line in shape]
                sf.append(Polygon(rings[0], rings[1:]))
                ids.append(int(item["sf16_bldgid"].split(".")[1]))
                heights.append(float(item.get("hgt_median_m", 0)))
    sf = shp.set_precision(shp.make_valid(np.array(sf)), 0.05)
    osm = []
    metadata = []
    for line in open(ROOT / "osm_buildings.jsonl"):
        ident, kind, part, attrs, pts = json.loads(line)
        if part or kind in [
            "window",
            "wall",
            "entrance",
            "canopy",
            "steps",
            "stairs",
            "gate",
            "chimney",
        ]:
            continue
        polygon = Polygon(pts)
        if polygon.area < 3 or not polygon.is_valid:
            continue
        osm.append(polygon)
        metadata.append((ident, kind, attrs))
    osm = shp.set_precision(np.array(osm), 0.05)
    area = shp.area(osm)
    overlaps = np.zeros(len(osm))
    best = [(0, None)] * len(sf)
    tree = shp.STRtree(sf)
    print("matching", len(sf), "municipal parts to", len(osm), "OSM records", flush=True)
    for a in range(0, len(osm), 3000):
        ii, jj = tree.query(osm[a : a + 3000], predicate="intersects")
        ii += a
        # Compute ordinary intersection in double precision instead of the
        # more expensive robust-grid intersection for every touching pair.
        ar = shp.area(shp.intersection(osm[ii], sf[jj], grid_size=0))
        np.add.at(overlaps, ii, ar)
        scores = ar / np.maximum(1.0, np.maximum(area[ii], shp.area(sf[jj])))
        for i, j, t in zip(ii, jj, scores):
            if t > 0.56 and t > best[j][0]:
                best[j] = (t, i)
    rows = []
    for i, shape in enumerate(sf):
        match = best[i][1]
        rows.append((ids[i], shape, heights[i], metadata[match] if match is not None else (0, "", {})))
    # Most OSM buildings are already in the SF source. Only admit structures
    # in empty space. Subtract any small overlaps with existing walls.
    extra = []
    for i in np.where((area > 3) & (overlaps < area * 0.185))[0]:
        poly = osm[i]
        if overlaps[i] > 0.001:
            poly = shp.difference(poly, shp.union_all(sf[tree.query(poly)]))
        if poly.is_empty or poly.area < 3:
            continue
        extra.append((poly, i))
    newtree = shp.STRtree([p for p, i in extra])
    for j, (poly, i) in enumerate(extra):
        # Skip nested parts and duplicate OSM polygons with different IDs.
        skip = False
        for k in newtree.query(poly):
            if j == k:
                continue
            other = extra[k][0]
            if (other.area, -k) > (poly.area, -j) and poly.intersection(other).area > poly.area * 0.57:
                skip = True
                break
        if not skip:
            rows.append((metadata[i][0], poly, 0, metadata[i]))
    print("records", len(rows), "with OSM observations", sum(bool(a[3][0]) for a in rows), flush=True)
    return rows


def details(attrs):
    # Codes used by the facade and the map inspector. Zero is unknown.
    name, kind, tags = attrs
    mat = tags.get("building:material", "")
    construction = {
        "brick": 2,
        "stone": 2,
        "concrete": 3,
        "glass": 4,
        "metal": 5,
        "steel": 4,
        "wood": 1,
        "plaster": 6,
        "stucco": 6,
        "sandstone": 2,
    }.get(mat, 0)
    use = {
        "house": 1,
        "detached": 1,
        "residential": 2,
        "apartments": 2,
        "terrace": 2,
        "commercial": 11,
        "retail": 4,
        "office": 5,
        "industrial": 6,
        "warehouse": 6,
        "hotel": 7,
        "church": 8,
        "university": 8,
        "school": 8,
        "college": 8,
        "hospital": 9,
        "garage": 10,
        "garages": 10,
        "parking": 10,
        "shed": 13,
        "service": 13,
    }.get(kind, 0)
    levels = min(240, round(number(tags.get("building:levels"))))
    paint = color(tags.get("building:colour", tags.get("building:color")))
    roof = color(tags.get("roof:colour", tags.get("roof:color")))
    return [int(name), levels, construction, use, paint, roof]


def split_contacts(rings):
    # A courtyard touching the middle of an edge needs an explicit shared
    # vertex. Otherwise float conversion can leave a gap or a crossing.
    points = {p for ring in rings for p in ring}
    result = []
    for ring in rings:
        split = []
        for j, a in enumerate(ring):
            b = ring[(j + 1) % len(ring)]
            dx, dz = b[0] - a[0], b[1] - a[1]
            split.append(a)
            hits = []
            for p in points:
                u, v = p[0] - a[0], p[1] - a[1]
                along = dx * u + dz * v
                if u * dz == v * dx and 0 < along < dx * dx + dz * dz:
                    hits.append((along, p))
            split.extend(p for _, p in sorted(hits))
        result.append(split)
    return result


def quantized_rings(poly, x, z):
    # Quarter-metre origins offer two possible decimetre grids on each axis.
    # Try adjacent origins when rounding closes a narrow opening in a courtyard.
    # Keep every repaired component instead of throwing away smaller buildings.
    cx, cz = round(x * 4), round(z * 4)
    shift_x = 1 if x * 4 >= cx else -1
    shift_z = 1 if z * 4 >= cz else -1
    best = None
    for u, v in ((0, 0), (shift_x, 0), (0, shift_z), (shift_x, shift_z)):
        X, Z = cx + u, cz + v
        rings = []
        for line in [poly.exterior, *poly.interiors]:
            coords = [
                (round(10 * (a - X * 0.25)), round(10 * (b - Z * 0.25))) for a, b in line.coords[:-1]
            ]
            coords = [pt for j, pt in enumerate(coords) if pt != coords[j - 1]]
            if len(coords) < 3:
                if not rings:
                    break
                continue
            area = sum(p[0] * coords[j - 1][1] - p[1] * coords[j - 1][0] for j, p in enumerate(coords))
            if (area > 0) == (not rings):
                coords.reverse()
            rings.append(coords)
        if not rings:
            continue
        outline = Polygon(rings[0], rings[1:])
        if outline.is_valid:
            if len(rings) > 1 and outline.minimum_clearance == 0:
                rings = split_contacts(rings)
            yield X, Z, rings
            return
        # Repair on the integer output grid. Fractional intersection points
        # would reintroduce self-crossings when packed as signed shorts.
        fixed = shp.set_precision(outline.buffer(0), 1)
        if not fixed.is_empty:
            loss = abs(fixed.area - poly.area * 100)
            if best is None or loss < best[0]:
                best = (loss, X, Z, fixed)
    if best:
        _, X, Z, fixed = best
        for part in shp.get_parts(shp.orient_polygons(fixed)):
            if part.geom_type != "Polygon" or part.area < 10:
                continue
            rings = [
                [(round(x), round(z)) for x, z in r.coords[:-1]]
                for r in [part.exterior, *part.interiors]
            ]
            assert Polygon(rings[0], rings[1:]).is_valid
            yield X, Z, rings


def prepare():
    rows = observations()
    shapes = shp.simplify([row[1] for row in rows], 0.13, preserve_topology=True)
    streets, samples, links = address_tree()
    centers = shp.get_coordinates(shp.centroid(shapes), return_index=True)
    valid, ids = centers
    centers = np.zeros((len(rows), 2))
    centers[ids] = valid
    distances, indices = streets.query(centers)
    stats = Counter()
    labels = {}
    with open(ROOT / "stock.jsonl", "w") as out:
        for i, (ident, orig, h, osm) in enumerate(rows):
            shape = shapes[i]
            for poly in shp.get_parts(shape) if shape.geom_type != "Polygon" else [shape]:
                if poly.is_empty or poly.geom_type != "Polygon" or poly.area < 0.1:
                    continue
                x, z = poly.centroid.coords[0]
                if abs(x) > 8160 or abs(z) > 8160:
                    stats["outside"] += 1
                    continue
                j = indices[i]
                dx, dz, w = links[j]
                sx, sz = samples[j]
                if (sx - x) * dz - (sz - z) * dx < 0:
                    dx, dz = -dx, -dz
                yaw = math.atan2(dz, -dx)
                for X, Z, rings in quantized_rings(poly, x, z):
                    local = [(-px * dx - pz * dz, px * dz - pz * dx) for px, pz in rings[0]]
                    width = max(p[0] for p in local) - min(p[0] for p in local)
                    depth = max(p[1] for p in local) - min(p[1] for p in local)
                    style = int(distances[i] < 23 + depth * 0.05 and width >= 38 and depth >= 43)
                    stats["parts"] += 1
                    stats["courtyards"] += len(rings) - 1
                    meta = details(osm)
                    if ident < 0:
                        stats["extra"] += 1
                    if meta[0]:
                        stats["matched"] += 1
                    if meta[4]:
                        stats["colours"] += 1
                    if meta[1]:
                        stats["levels"] += 1
                    if osm[2].get("name"):
                        labels[ident] = osm[2]["name"]
                    out.write(
                        json.dumps(
                            [
                                ident,
                                X,
                                Z,
                                h,
                                round(number(osm[2].get("height")) * 10),
                                style,
                                round(yaw * 10000),
                                round(width),
                                round(depth),
                                meta,
                                rings,
                            ],
                            separators=(",", ":"),
                        )
                        + "\n"
                    )
    print(stats, flush=True)
    (ROOT / "stock-info.json").write_text(json.dumps(stats))
    compressed(
        "building-names", json.dumps(labels, ensure_ascii=False, separators=(",", ":")).encode("utf8")
    )


if __name__ == "__main__":
    prepare()
