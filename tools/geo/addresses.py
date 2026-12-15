"""Compile the public DataSF base address points into an offline street index.

Run after survey.py, assessor.py and Blender districts.py. A record references
the exact section in blocks.bin by stream ordinal, including multipart IDs.
No unit, owner, resident or parcel identifier is written to the game.
"""

from collections import Counter
import csv
import gzip
import hashlib
import json
from pathlib import Path
import re
import struct

import numpy as np
import requests
import shapely as shp
from survey import OUT, ROOT, compressed, geo

TABLE = "3mea-di5p"
SOURCE = "https://data.sf.gov/resource/" + TABLE + ".csv"
COLUMNS = "address_number,address_number_suffix,street_name,street_type,longitude,latitude"
REPORT = Path(__file__).with_name("address-stats.json")
ROW = struct.Struct("<HHhhIBB")
UNMATCHED = 0xFFFFFFFF


def download():
    path = ROOT / "addresses.csv"
    if not path.is_file():
        params = {
            "$select": COLUMNS,
            "$where": "address_number IS NOT NULL",
            "$order": "eas_baseid",
            "$limit": 500000,
        }
        r = requests.get(SOURCE, params=params, timeout=120)
        r.raise_for_status()
        tmp = path.with_suffix(".part")
        tmp.write_bytes(r.content)
        tmp.replace(path)
    return path


def points():
    atlas = json.loads((ROOT / "atlas.json").read_bytes())
    names = {s.lower(): s for s in atlas["names"]}
    with download().open(encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        if next(reader) != COLUMNS.split(","):
            raise ValueError("Unexpected address columns")
        labels = []
        xy = []
        for num, suffix, street, kind, lon, lat in reader:
            key = (street + " " + kind).strip().lower()
            key = re.sub(r"^0+(?=\d)", "", key)
            value = names.get(key, key.title())
            labels.append((int(num), value, suffix))
            xy.append(geo(lon, lat))
    if len(labels) < 100000 or len(labels) >= 500000:
        raise ValueError("Incomplete address snapshot")
    return labels, np.asarray(xy)


def footprints():
    stream = gzip.decompress((OUT / "blocks.bin").read_bytes())
    signature, count = struct.unpack_from("<4sI", stream)
    if signature != b"BSF3":
        raise ValueError("Recompile BSF3 buildings")
    parts = np.empty(count, dtype=object)
    outbuildings = np.empty(count, dtype=bool)
    roll = gzip.decompress((OUT / "assessor.bin").read_bytes())
    cursor = 8
    for i in range(count):
        ident, x, z = struct.unpack_from("<ihh", stream, cursor)
        flag, holes, n, nv, nt = struct.unpack_from("<BBHHH", stream, cursor + 28)
        outbuildings[i] = (ident > 0 and roll[ident * 8 + 6] & 16) or stream[cursor + 23] == 13
        cursor += 36
        sizes = struct.unpack_from(f"<{holes}H", stream, cursor)
        cursor += holes * 2
        offsets = np.frombuffer(stream, dtype="<i2", offset=cursor, count=n * 2).reshape(-1, 2)
        xy = offsets * 0.1 + [x * 0.25, z * 0.25]
        rings = np.split(xy, np.cumsum([n - sum(sizes), *sizes])[:-1]) if sizes else [xy]
        parts[i] = shp.Polygon(rings[0], rings[1:])
        cursor += nv * (5 if flag & 128 else 4) + nt * 3 * (2 if nv > 256 else 1)
    if cursor != len(stream):
        raise ValueError("Bad footprint stream")
    return parts, outbuildings, hashlib.sha256(stream).hexdigest()


def parcels():
    cache = ROOT / "assessor"
    pages = json.loads((cache / "land-pages.json").read_bytes())
    wkt = []
    for off in range(0, pages["count"], pages["length"]):
        with gzip.open(cache / f"land{off}.csv.gz", "rt") as f:
            rows = csv.reader(f)
            next(rows)
            wkt.extend(row[1] for row in rows if row[1])
    land = shp.from_wkt(wkt)
    shapes = shp.transform(land, lambda p: (p - [-122.44, 37.765]) * [88110, -110990])
    invalid = ~shp.is_valid(shapes)
    shapes[invalid] = shp.make_valid(shapes[invalid])
    return shapes


def match(xy, buildings, minor):
    coords, repeat = np.unique(xy, axis=0, return_inverse=True)
    pts = shp.points(coords)
    areas = shp.area(buildings)
    credible = np.flatnonzero((areas >= 12) & ~minor)
    polygons = buildings[credible]
    tree = shp.STRtree(polygons)
    matched = np.full(len(pts), UNMATCHED, dtype=np.int64)
    method = np.zeros(len(pts), dtype="u1")
    point, part = tree.query(pts, predicate="intersects")
    matched[point] = credible[part]
    method[point] = 1
    # Address points are often in a front garden or exactly on a lot edge.
    # Require the candidate to overlap the address lot by a meaningful area.
    missing = np.flatnonzero(method == 0)
    lots = parcels()
    per_point, lot = shp.STRtree(lots).query(missing_points := pts[missing], predicate="intersects")
    point, part = tree.query(missing_points[per_point], predicate="dwithin", distance=23)
    row = missing[per_point[point]]
    b = credible[part]
    landed = lots[lot[point]]
    overlap = shp.area(shp.intersection(landed, buildings[b]))
    fraction = overlap / np.maximum(1, np.minimum(areas[b], shp.area(landed)))
    dist = shp.distance(pts[row], buildings[b])
    # Distinct parcels can touch, but shared edges have no area.
    keep = (overlap > 9) & (fraction > 0.245)
    score = dist + 3 * (1 - np.minimum(1, fraction))
    choices = np.flatnonzero(keep)
    order = choices[np.argsort(score[choices], kind="stable")]
    _, ix = np.unique(row[order], return_index=True)
    chosen = order[ix]
    matched[row[chosen]] = b[chosen]
    method[row[chosen]] = 2
    # For an address outside the land inventory, retain a nearby unambiguous
    # wall only if it is within a few steps and clear of competing structures.
    absent = np.ones(len(pts), dtype=bool)
    absent[missing[per_point]] = False
    unknown = np.flatnonzero((method == 0) & absent)
    point, part = tree.query(pts[unknown], predicate="dwithin", distance=5)
    dist = shp.distance(pts[unknown[point]], polygons[part])
    idx = np.lexsort((dist, point))
    _, first = np.unique(point[idx], return_index=True)
    best = idx[first]
    following = np.r_[idx, 0][first + 1]
    keep = (dist[best] < 3.5) & (
        (point[best] != point[following])
        | (dist[following] - dist[best] > 1.3)
        | (first + 1 == len(idx))
    )
    use = best[keep]
    matched[unknown[point[use]]] = credible[part[use]]
    method[unknown[point[use]]] = 3
    return matched[repeat.reshape(-1)], method[repeat.reshape(-1)]


def main():
    labels, xy = points()
    shapes, minor, digest = footprints()
    parts, confidence = match(xy, shapes, minor)
    streets = sorted({s for _, s, _ in labels})
    suffixes = sorted({s for _, _, s in labels})
    header = json.dumps([streets, suffixes], separators=(",", ":"), ensure_ascii=False).encode()
    street_index = {n: i for i, n in enumerate(streets)}
    suffix_index = {n: i for i, n in enumerate(suffixes)}
    records = bytearray(struct.pack("<4sIII", b"SFA1", len(shapes), len(labels), len(header)))
    records.extend(header)
    for k in sorted(range(len(labels)), key=labels.__getitem__):
        number, street, suffix = labels[k]
        x, z = np.rint(xy[k] * 4).astype(int)
        records.extend(
            ROW.pack(number, street_index[street], x, z, parts[k], suffix_index[suffix], confidence[k])
        )
    compressed("addresses", records)
    methods = ["pointOnly", "inside", "parcel", "nearby"]
    matched = parts != UNMATCHED
    report = {
        "source": "https://data.sf.gov/d/" + TABLE,
        "sourceFileSHA256": hashlib.sha256(download().read_bytes()).hexdigest(),
        "buildingStreamSHA256": digest,
        "addressStreamSHA256": hashlib.sha256(records).hexdigest(),
        "rows": len(labels),
        "uniqueAddressLabels": len(set(labels)),
        "streets": len(streets),
        "buildingSections": len(shapes),
        "matchedAddresses": int(matched.sum()),
        "addressedSections": int(len(set(parts[matched]))),
        "matches": {methods[k]: int(v) for k, v in sorted(Counter(confidence).items())},
        "note": "Base addresses from the Enterprise Addressing System. Points in a footprint, same parcel matches and nearby walls can be approximate. For point-only results the map marks the original address point.",
    }
    REPORT.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
