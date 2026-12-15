"""Reconcile the shipped 3D perimeter stream with the municipal source.
Measures fidelity to the source snapshot only. It cannot detect development
after the survey or verify facade likeness, elevations or the game landmarks.
"""

from collections import defaultdict
import gzip, hashlib, json, struct
from pathlib import Path
import numpy as np
import shapely as shp
from survey import ROOT, OUT


def unpack(stream):
    records = defaultdict(list)
    signature, count = struct.unpack_from("<4sI", stream)
    if signature != b"BSF3":
        raise ValueError("Unknown building format")
    at = 8
    for _ in range(count):
        ident, x, z = struct.unpack_from("<ihh", stream, at)
        flag, holes, n, nv, nt = struct.unpack_from("<BBHHH", stream, at + 28)
        at += 36
        holes = struct.unpack_from(f"<{holes}H", stream, at)
        at += len(holes) * 2
        vertices = np.frombuffer(stream, dtype="<i2", offset=at, count=n * 2).reshape(-1, 2)
        xy = vertices * 0.1 + [x * 0.25, z * 0.25]
        ends = np.cumsum([n - sum(holes), *holes])
        rings = np.split(xy, ends[:-1])
        poly = shp.Polygon(rings[0], rings[1:])
        if not poly.is_valid or poly.is_empty:
            raise ValueError((ident, shp.is_valid_reason(poly)))
        records[ident].append(poly)
        at += nv * (5 if flag & 128 else 4) + nt * 3 * (2 if nv > 256 else 1)
    if at != len(stream):
        raise ValueError("Record boundary mismatch")
    return records


def compare():
    raw = {}
    for f in sorted(ROOT.glob("b[01]?.json")):
        for row in json.loads(f.read_bytes()):
            k = int(row["sf16_bldgid"].split(".")[1])
            if k in raw:
                raise ValueError(f"Duplicate municipal ID {k}")
            raw[k] = shp.geometry.shape(row["shape"])
    source = shp.transform(list(raw.values()), lambda p: (p - [-122.44, 37.765]) * [88110, -110990])
    invalid = ~shp.is_valid(source)
    source[invalid] = shp.make_valid(source[invalid])
    stream = gzip.decompress((OUT / "blocks.bin").read_bytes())
    records = unpack(stream)
    assert set(raw) == {k for k in records if k > 0}
    target = np.array([r[0] if len(r) == 1 else shp.union_all(r) for r in (records[k] for k in raw)])
    intersection = shp.area(shp.intersection(target, source))
    area = shp.area(source)
    union = area + shp.area(target) - intersection
    centers = shp.distance(shp.centroid(target), shp.centroid(source))
    report = {
        "comparedTo": "DataSF ynuv-fyni, per-ID local planar intersection vs packed polygons before landmark substitutions",
        "streamSHA256": hashlib.sha256(stream).hexdigest(),
        "sourceIds": len(raw),
        "sourceParts": sum(len(v) for k, v in records.items() if k > 0),
        "supplementalWayIds": sum(k < 0 for k in records),
        "supplementalParts": sum(len(v) for k, v in records.items() if k < 0),
        "invalidPackedRings": 0,
        "sourceAreaM2": round(area.sum(), 2),
        "intersectionM2": round(intersection.sum(), 2),
        "unionM2": round(union.sum(), 2),
        "sourceAreaCovered": round(intersection.sum() / area.sum(), 8),
        "areaWeightedIoU": round(intersection.sum() / union.sum(), 8),
        "medianIoU": round(np.median(intersection / union), 8),
        "centroidDisplacementMeters": {
            str(n): round(float(np.percentile(centers, n)), 4) for n in (50, 95, 99, 100)
        },
    }
    summary = json.dumps(report, indent=2)
    Path(__file__).with_name("footprint-audit.json").write_text(summary + "\n")
    print(summary)


if __name__ == "__main__":
    compare()
