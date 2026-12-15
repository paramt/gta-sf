"""Join USGS LiDAR evidence to building polygons and prepare Blender control points."""

from survey import ROOT
from collections import Counter
import shapely as shp
import numpy as np
from scipy.spatial import cKDTree
from multiprocessing import get_context
import math, json, time

surface = np.load(ROOT / "lidar-surface.npy", mmap_mode="r")
ground = np.load(ROOT / "lidar-ground.npy", mmap_mode="r")


def profile(row):
    ident, x, z, old, osm, style, angle, w, d, attrs, rings = row
    pts = np.array(rings[0])
    # 0 estimated, 1 SF16 median, 2 tagged, 3 recent surface estimate.
    ref = round(old * 10)
    source = 1
    if not 22 <= ref <= 3300:
        if 20 <= osm <= 3500:
            ref = osm
            source = 2
        else:
            ref = max(31, attrs[1] * 31) if attrs[1] else (80 if w * d > 9600 else 31)
            source = 0
    result = [ident, x, z, ref, style, angle, w, d, attrs, rings, source, [], []]
    cx = x * 0.25
    cz = z * 0.25
    low = np.ceil((pts.min(0) * 0.1 + [cx, cz]) * 0.5).astype(int)
    high = np.floor((pts.max(0) * 0.1 + [cx, cz]) * 0.5).astype(int)
    if np.any(high < low) or np.any(high > 4096) or np.any(low < -4096):
        return result
    patch = surface[4096 + low[1] : 4097 + high[1], 4096 + low[0] : 4097 + high[0]]
    iz, ix = np.where(patch != -32768)
    px = np.rint((ix + low[0]) * 20 - cx * 10).astype(int)
    pz = np.rint((iz + low[1]) * 20 - cz * 10).astype(int)
    y = patch[iz, ix].astype(int)
    inside = shp.contains_xy(shp.Polygon(rings[0], rings[1:]), px, pz)
    if inside.sum() < 4:
        return result
    base = int(ground[1024 + round(cz / 8), 1024 + round(cx / 8)])
    if base < -60:
        return result
    ht = y[inside] - base
    px = px[inside]
    pz = pz[inside]
    order = np.sort(ht)
    mid = order[round((len(order) - 1) * 0.57)]
    if not 23 <= mid <= 3500:
        return result
    # Guard against isolated tree canopies protruding over short walls.
    stable = np.sum(abs(ht - mid) <= 14)
    if stable < max(3, len(ht) * 0.14):
        return result
    if abs(ref - mid) > max(35, ref * 0.33) and stable < max(5, len(ht) * 0.29) and source != 0:
        return result
    # Unambiguous tower records include crowns which ALS may have missed.
    if (ref > 450 and mid < ref * 0.66) or (source == 2 and osm > 500 and mid < osm * 0.78):
        return result
    mid = int(mid)
    result[3] = mid
    result[10] = 3
    if len(ht) < 10 or order[int(len(order) * 0.9)] - order[int(len(order) * 0.14)] < 8:
        return result
    reach = max(29, min(127, mid * 0.29))
    valid = (abs(ht - mid) < reach) & (ht > 19)
    if valid.sum() < 8:
        return result
    points = np.column_stack((px[valid], pz[valid]))
    y = ht[valid]
    tree = cKDTree(points)
    corners = np.array([p for line in rings for p in line])
    _, hit = tree.query(corners, k=4)
    heights = np.rint(np.median(y[hit], axis=1)).astype(int) - mid
    # Sample each roof independently. A wide lot gets more control points.
    # Local medians reject edge returns from immediately adjacent buildings.
    # Resolve elevator penthouses and setbacks on tall and broad roofs at
    # a finer spacing. Sparse controls made large roofs look conical.
    target = 620 if mid > 205 else 270 if mid > 128 else 120
    step = max(1, int(math.sqrt(len(y) / target)))
    stride = step if mid > 205 else 2 * step
    mask = ((points[:, 0] - points[0, 0]) % (20 * stride) == 0) & (
        (points[:, 1] - points[0, 1]) % (20 * stride) == 0
    )
    extra = points[mask]
    if len(extra):
        _, index = tree.query(extra, k=4)
        local = np.rint(np.median(y[index], axis=1)).astype(int) - mid
        if np.max(abs(heights)) <= 4 and np.max(abs(local)) <= 4:
            return result
        # Keep interior control points off the wall to avoid hairline triangles.
        poly = shp.Polygon(rings[0], rings[1:])
        margin = shp.distance(shp.points(extra), poly.boundary) > 8
        result[12] = np.column_stack((extra[margin], local[margin])).tolist()
    if np.ptp(heights) < 6 and not result[12]:
        return result
    result[11] = heights.tolist()
    return result


def run(part):
    path = ROOT / ("roof-%02d.jsonl" % part)
    stats = Counter()
    with path.open("w") as out, open(ROOT / "stock.jsonl") as stream:
        for i, line in enumerate(stream):
            if i % 4 != part:
                continue
            data = profile(json.loads(line))
            if data[11]:
                stats["shaped"] += 1
            stats[["estimated", "sf16", "osm", "lidar"][data[10]]] += 1
            stats["interiorPoints"] += len(data[12])
            out.write(json.dumps(data, separators=(",", ":")) + "\n")
    print(part, stats, flush=True)
    return stats


if __name__ == "__main__":
    start = time.monotonic()
    with get_context("spawn").Pool(4) as pool:
        totals = sum(pool.map(run, range(4)), Counter())
    (ROOT / "roof-stats.json").write_text(json.dumps(totals))
    print(totals, time.monotonic() - start)
