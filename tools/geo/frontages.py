"""Fit actual SFMTA driveway curb cuts to the first building encountered behind each one.
Street azimuth is THREE yaw atan2(normal_x, normal_z), toward the street. The geometry
of the observed curb and associated wall point remain separate because mapped street
widths in the renderer can differ from the physical curb.

Source https://data.sf.gov/d/wntw-x37e, SFMTA Digital Curb, Public Domain Dedication
and License. The city estimates around 5 feet positional precision for the curb.
Do not interpret this as measured garage outlines or entrances.
"""

from pathlib import Path
import csv, io, gzip, hashlib, json, struct, time
import os
from collections import Counter
import requests
import numpy as np
import shapely as shp


ROOT = Path(os.environ.get("BAYLINE_DATA", "/tmp/baysf"))
HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "public/city/frontages.bin"
DRIVES = ROOT / "driveways.csv.gz"
URL = "https://data.sf.gov/resource/wntw-x37e.csv"
SOURCE = "https://data.sf.gov/d/wntw-x37e"
FIELDS = "objectid,curb_zone_id,street_cnn,street_name,length_ft,shape,data_as_of"
QUERY = {
    "$select": FIELDS,
    "$where": "policy_category='Driveway' AND shape IS NOT NULL",
    "$order": "objectid",
    "$limit": 500000,
}
RECORD = struct.Struct("<i8h")


def fetch():
    if DRIVES.is_file():
        return
    for attempt in range(4):
        try:
            result = requests.get(URL, params=QUERY, timeout=140)
            result.raise_for_status()
            reader = csv.reader(io.StringIO(result.text))
            if ",".join(next(reader)) != FIELDS:
                raise ValueError("Unexpected Digital Curb schema")
            count = sum(1 for _ in reader)
            if not 100000 < count < 500000:
                raise ValueError(f"Incomplete Digital Curb result {count}")
            print("Driveway records", count, "bytes", len(result.content), flush=True)
            DRIVES.parent.mkdir(parents=True, exist_ok=True)
            temp = DRIVES.with_suffix(".part")
            temp.write_bytes(gzip.compress(result.content, mtime=0, compresslevel=4))
            temp.replace(DRIVES)
            return
        except requests.RequestException:
            if attempt >= 3:
                raise
            time.sleep(2**attempt)


def local(geometries):
    return shp.transform(geometries, lambda p: (p - [-122.44, 37.765]) * [88110, -110990])


def unit(vectors):
    return vectors / np.maximum(0.00001, np.linalg.norm(vectors, axis=1))[:, None]


def dots(a, b):
    return (a * b).sum(axis=1)


def curbGeometry(summary):
    # Driveways only, excluding pedestrian ramps. Discard curved cuts,
    # short fragments and wide plazas.
    with gzip.open(DRIVES, "rt", newline="") as f:
        table = list(csv.DictReader(f))
    if len(set(t["curb_zone_id"] for t in table)) != len(table):
        raise ValueError("Duplicate driveway zone, check data vintage")
    summary.update(rows=len(table), dataAsOf=sorted({r["data_as_of"] for r in table}))
    lines = local(shp.from_wkt([r["shape"] for r in table]))
    width = shp.length(lines)
    curb = shp.get_coordinates(shp.line_interpolate_point(lines, 0.5, normalized=True))
    d = shp.get_coordinates(shp.get_point(lines, -1)) - shp.get_coordinates(shp.get_point(lines, 0))
    ok = (width >= 1.84) & (width <= 10.4) & (np.linalg.norm(d, axis=1) >= width * 0.948)
    summary["suitableWidthAndShape"] = int(ok.sum())

    # Street centerlines disambiguate direction, avoiding assumptions about
    # whether the curb GIS lines were digitized clockwise or anticlockwise.
    st = [
        r
        for r in json.loads((ROOT / "street.json").read_bytes())
        if r.get("active")
        and r.get("line")
        and r.get("layer")
        not in ("PAPER", "PAPER_FWYS", "PSEUDO", "PAPER_WATER", "UPROW", "STREETS_PEDESTRI", "FREEWAYS")
    ]
    roads = local([shp.LineString(r["line"]["coordinates"]) for r in st])
    roadIdx = {r["cnn"]: i for i, r in enumerate(st)}
    link = np.array([roadIdx.get(r["street_cnn"], -1) for r in table])
    pos = shp.points(curb)
    noLink = (link < 0) | (shp.distance(roads[link], pos) > 24)
    link[noLink] = shp.STRtree(roads).nearest(pos[noLink])
    midlines = roads[link]
    u = shp.line_locate_point(midlines, pos)
    center = shp.get_coordinates(shp.line_interpolate_point(midlines, u))
    start = shp.get_coordinates(shp.line_interpolate_point(midlines, np.maximum(0, u - 4)))
    end = shp.get_coordinates(shp.line_interpolate_point(midlines, u + 4))
    axis = unit(end - start)
    outward = unit(center - curb)
    length = np.linalg.norm(center - curb, axis=1)
    # Use street direction except on bends and at intersections, where
    # centroid-to-curb may not be perpendicular to a valid curb segment.
    ok &= (length > 1.65) & (length < 20) & (np.abs(dots(outward, axis)) < 0.37)
    ok &= np.abs(dots(axis, unit(d))) > 0.925
    tangent = unit(axis + unit(d) * np.sign(dots(axis, d))[:, None] * 0.38)
    perp = np.column_stack([tangent[:, 1], -tangent[:, 0]])
    towardsStreet = perp * np.sign(dots(perp, outward))[:, None]
    summary["orientedDriveways"] = int(ok.sum())
    return curb[ok], width[ok], tangent[ok], towardsStreet[ok]


def buildings():
    # The exact same origin, exterior and street yaw as the Blender stream.
    stock = []
    polygons = []
    with (ROOT / "stock.jsonl").open() as stream:
        for line in stream:
            ident, x, z, _, _, _, yaw, w, d, _, rings = json.loads(line)
            stock.append([ident, x, z, yaw, w, d])
            polygons.append(shp.Polygon(np.asarray(rings[0]) * 0.1 + [x * 0.25, z * 0.25]))
    return np.array(stock), np.asarray(polygons)


def firstWall(points, normal, tangent, width, tree, polygons):
    # Sample the inner portion of the driveway. A street-parallel landing
    # or bay should not hide an otherwise valid wall, but a narrow overlap
    # with the corner of a neighbor should not create a garage.
    n = len(points)
    across = np.minimum(1.85, 0.38 * width)[:, None] * tangent
    offsets = np.array([0, -0.5, 0.5, -1.0, 1.0])
    starts = (points[:, None, :] + offsets[None, :, None] * across[:, None, :]).reshape(-1, 2)
    ends = starts - 22 * np.repeat(normal, 5, axis=0)
    rays = shp.linestrings(np.stack([starts, ends], axis=1))
    p, q = tree.query(rays, predicate="intersects")
    hits = shp.intersection(rays[p], polygons[q])
    distance = shp.distance(shp.points(starts[p]), hits)
    # Ties between slivers prefer the building with the longer overlap.
    priority = np.lexsort((q, -shp.length(hits), distance, p))
    first = priority[np.r_[True, np.diff(p[priority]) != 0]]
    ids = np.full(n * 5, -1)
    dist = np.full(n * 5, 24.0)
    ids[p[first]] = q[first]
    dist[p[first]] = distance[first]
    ids = ids.reshape(n, 5)
    dist = dist.reshape(n, 5)
    agree = (ids == ids[:, 0, None]) & (np.abs(dist - dist[:, 0, None]) < 2.34)
    votes = agree.sum(axis=1)
    eligible = (ids[:, 0] >= 0) & (dist[:, 0] > 1.05) & (dist[:, 0] < 17.5) & (votes >= 4)
    return ids[:, 0], dist[:, 0], votes, eligible


def join(summary):
    curb, width, tangent, normal = curbGeometry(summary)
    print("Cuts", summary, flush=True)
    stock, polys = buildings()
    tree = shp.STRtree(polys)
    walls = []
    seen = 0
    for i in range(0, len(curb), 16000):
        v = slice(i, i + 16000)
        ids, dist, votes, eligible = firstWall(curb[v], normal[v], tangent[v], width[v], tree, polys)
        seen += int(eligible.sum())
        # Curb cut location is observed. Position on the wall is a projection.
        yaw = np.arctan2(normal[v, 0], normal[v, 1])
        angle = np.cos(yaw - stock[ids, 3] * 0.0001)
        frontage = np.where(np.abs(angle) > 0.707, stock[ids, 4], stock[ids, 5]) * 0.1
        eligible &= (frontage > 2.91) & (frontage + 0.4 > width[v] * 0.81)
        quality = votes * 4 + angle * 1.62 - np.abs(3.95 - width[v]) * 0.22 - dist * 0.09
        for j in np.flatnonzero(eligible):
            p = curb[i + j]
            position = p - normal[i + j] * dist[j]
            record = (
                *stock[ids[j], :3],
                *np.rint(p * 4).astype(int),
                round(width[i + j] * 10),
                round(yaw[j] * 10000),
                *np.rint(position * 4).astype(int),
            )
            walls.append(
                (int(ids[j]), float(quality[j]), record, int(votes[j]), float(dist[j]), float(angle[j]))
            )
    summary["sightlinesWithConsensus"] = seen
    summary["admissibleWallHits"] = len(walls)
    # Carry only one entrance per section. If there are several candidates,
    # prefer the wider voting consensus, primary frontage and shortest cut.
    # The game lookup key combines municipal ID with quantized origin.
    # A few repaired multipart outlines share all three fields.
    _, reverse, frequency = np.unique(stock[:, :3], axis=0, return_inverse=True, return_counts=True)
    ambiguous = frequency[reverse.reshape(-1)] > 1
    summary["ambiguousWallHits"] = sum(bool(ambiguous[row[0]]) for row in walls)
    matches = {}
    for k, score, record, votes, dist, angle in walls:
        if ambiguous[k]:
            continue
        if k not in matches or matches[k][0] < score:
            matches[k] = (score, record, votes, dist, angle)
    stream = bytearray()
    counts = Counter()
    matched = []
    for key in sorted(matches):
        _, record, votes, dist, angle = matches[key]
        stream.extend(RECORD.pack(*record))
        counts[votes] += 1
        matched.append((record[0], dist, angle))
    levels = np.array(matched)
    summary.update(
        format="gzip, no header. <i8h per section. Signed ID, origin x/z in quarter meters, observed curb x/z in quarter meters, width in decimeters, street-facing yaw in 0.0001 radians, projected wall x/z in quarter meters",
        notes="Position of the curb cut is measured. Garage use, door placement and facade shape are inferences. At most one opening per section. An absent record means unknown.",
        byteStride=RECORD.size,
        matchedSections=len(matches),
        distinctDataSFIds=len({v[0] for v in matched if v[0] > 0}),
        fiveRayConsensus=counts[5],
        fourRayConsensus=counts[4],
        alignedWithPrimaryStreet=int((levels[:, 2] > 0.935).sum()),
        medianCurbToWallMeters=round(float(np.median(levels[:, 1])), 2),
        sha256=hashlib.sha256(stream).hexdigest(),
    )
    return gzip.compress(stream, mtime=0, compresslevel=6)


def main():
    fetch()
    summary = {
        "source": SOURCE,
        "license": "Open Data Commons Public Domain Dedication and License 1.0",
        "provider": "SFMTA Digital Curb, Curb Zones and All Policies",
        "filter": QUERY["$where"],
        "roadSource": "https://data.sf.gov/d/3psu-pn9h",
        "buildingSource": "https://data.sf.gov/d/ynuv-fyni",
    }
    blob = join(summary)
    print(summary, flush=True)
    temp = OUT.with_suffix(".part")
    temp.write_bytes(blob)
    temp.replace(OUT)
    (HERE / "frontage-stats.json").write_text(json.dumps(summary, indent=2) + "\n")


if __name__ == "__main__":
    main()
