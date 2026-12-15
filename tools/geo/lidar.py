"""USGS 3DEP CA_SanFrancisco_1_B23. Extract the first seven EPT levels.
Public domain source and metadata: https://registry.opendata.aws/usgs-lidar/
Reproject EPSG:3857 into the game's local meters. Keep observations in the
external build cache, never ship raw points with the game.
"""

import time, math, numpy as np, laspy, requests, concurrent.futures as cf, threading, json, io
from survey import ROOT

base = "https://usgs-lidar-public.s3.us-west-2.amazonaws.com/CA_SanFrancisco_1_B23/"
out = ROOT / "lpc"
out.mkdir(exist_ok=True)
local = threading.local()


def get(node):
    target = out / (node + ".npy")
    if target.exists():
        return target.stat().st_size
    if not hasattr(local, "s"):
        local.s = requests.Session()
    for i in range(4):
        try:
            r = local.s.get(base + "ept-data/" + node + ".laz", timeout=32)
            r.raise_for_status()
            pts = laspy.read(io.BytesIO(r.content), laz_backend=laspy.LazBackend.Lazrs)
            mask = np.isin(pts.classification, [1, 2, 17])
            x = np.asarray(pts.x)[mask]
            y = np.asarray(pts.y)[mask]
            z = np.asarray(pts.z)[mask]
            east = ((x / 6378137.0 * (180 / math.pi)) + 122.44) * 88110.0
            south = (
                37.765 - (2 * np.arctan(np.exp(y / 6378137.0)) - math.pi / 2) * (180 / math.pi)
            ) * 110990.0
            # Discard points east of the game rectangle before packing into signed
            # quarter metres. The coarsest EPT nodes extend beyond the game bounds.
            inside = (abs(east) < 8191) & (abs(south) < 8191)
            a = np.column_stack(
                (
                    east[inside] * 4,
                    south[inside] * 4,
                    z[inside] * 10,
                    np.asarray(pts.classification)[mask][inside] == 2,
                )
            )
            np.save(target, np.round(a).astype(np.int16))
            return len(r.content)
        except Exception as e:
            if i == 3:
                raise RuntimeError(node) from e
            time.sleep(i + 1)


def valid(node):
    level, x, y, _ = map(int, node.split("-"))
    d = 21110 / 2**level
    east = ((-13638427 + (x + 0.5) * d) / 6378137 * 180 / math.pi + 122.44) * 88110
    south = (
        37.765
        - (2 * math.atan(math.exp((4536043 + (y + 0.5) * d) / 6378137)) - math.pi / 2) * 180 / math.pi
    ) * 110990
    return level <= 6 and -6840 - d / 2 < east < 6430 + d / 2 and -7570 - d / 2 < south < 6420 + d / 2


def fetch():
    index = ROOT / "lidar-ept.json"
    if not index.exists():
        r = requests.get(base + "ept-hierarchy/0-0-0-0.json", timeout=45)
        r.raise_for_status()
        index.write_bytes(r.content)
    nodes = [n for n in json.loads(index.read_bytes()) if valid(n)]
    nodes.sort(key=lambda a: [int(a[0]), int(a.split("-")[1])])
    print("tiles", len(nodes), flush=True)
    with cf.ThreadPoolExecutor(10) as pool:
        start = time.monotonic()
        total = 0
        for i, n in enumerate(pool.map(get, nodes)):
            total += n
            if i % 100 == 0:
                print(i, total // 1000000, round(time.monotonic() - start, 2), flush=True)
    print("done", total)

    return [out / (n + ".npy") for n in nodes]


def build_grids(paths):
    # Sample the upper envelope of non-ground returns and accumulate ground in a separate grid.
    # Cells register at multiples of 2 m. Store decimeters with a sentinel for no data.
    from scipy import ndimage

    land = np.full((2049, 2049), 32767, dtype=np.int16)
    surface = np.full((8193, 8193), -32768, dtype=np.int16)
    count = 0
    for p in paths:
        a = np.load(p)
        count += len(a)
        x, z, y, g = [v.astype(np.int32) for v in a.T]
        sel = (g > 0) & (y > -40) & (y < 3360)
        np.minimum.at(land, ((z[sel] + 16) // 32 + 1024, (x[sel] + 16) // 32 + 1024), y[sel])
        sel = (g == 0) & (y > 0) & (y < 3740)
        np.maximum.at(surface, ((z[sel] + 4) // 8 + 4096, (x[sel] + 4) // 8 + 4096), y[sel])
    distance, indices = ndimage.distance_transform_edt(land == 32767, return_indices=True)
    print("samples", count, "coverage", np.count_nonzero(surface > -32768), flush=True)
    land = land[tuple(indices)]
    land = ndimage.median_filter(land, 3)
    land[distance > 13] = -32768
    np.save(ROOT / "lidar-ground.npy", land)
    np.save(ROOT / "lidar-surface.npy", surface)


if __name__ == "__main__":
    build_grids(fetch())
