"""Locate probable tree crowns away from street trees and building footprints.
Use the local maxima of the normalized 3DEP surface, screened for vegetation
with the matching USDA NAIP mosaic. These are estimates, not trunk surveys.
"""

from survey import ROOT, OUT, compressed
from PIL import Image, ImageDraw
from pathlib import Path
from scipy.spatial import cKDTree
from scipy import ndimage
import numpy as np
import gzip, json, argparse


def harvest(cache):
    top = np.load(ROOT / "lidar-surface.npy", mmap_mode="r")
    ground = np.load(ROOT / "lidar-ground.npy", mmap_mode="r")
    rgb = np.memmap(cache / "grid.rgb", mode="r", dtype=np.uint8, shape=(3, 16384, 16384))
    # Exclude even small houses, and keep inner courts available for plantings.
    buildings = Image.new("L", (8193, 8193))
    draw = ImageDraw.Draw(buildings)
    with open(ROOT / "stock.jsonl") as stream:
        for line in stream:
            _, x, z, *_, rings = json.loads(line)
            for j, ring in enumerate(rings):
                draw.polygon(
                    [(round(4096 + x / 8 + dx / 20), round(4096 + z / 8 + dz / 20)) for dx, dz in ring],
                    int(j == 0),
                )
    blocked = ndimage.maximum_filter(np.asarray(buildings), size=3)
    street = (
        np.frombuffer(gzip.decompress((OUT / "canopy.bin").read_bytes()), dtype="<i2").reshape(-1, 3)[
            :, :2
        ]
        * 0.25
    )
    index = cKDTree(street)
    points = []
    for row in range(64, 8128, 384):
        y0 = row - 8
        y1 = min(8180, row + 392)
        # Generalized ground lies on an eight-metre grid. Work one strip at a
        # time, with a halo for filtering across strip boundaries.
        g = ground[(np.arange(y0, y1) + 2) // 4][:, (np.arange(8192) + 2) // 4].astype("i4")
        h = top[y0:y1, :8192].astype("i4") - g
        h[(g < 0) | (h > 405) | (h < 22) | (blocked[y0:y1, :8192] > 0)] = 0
        r, l, b = (c.astype("i2") for c in rgb[:, y0 * 2 : y1 * 2 : 2, ::2])
        green = (l - r >= 4) & (l - b >= 2) & (l * 2 - r - b >= 16) & (l < 174) & (l > 19) & (h > 0)
        weight = ndimage.uniform_filter(green.astype("f"), size=3)
        # Vegetation can be in partial shadow. Bridge gaps within a crown.
        surface = ndimage.gaussian_filter(np.where(green, h, 0).astype("f"), 0.85)
        peak = (surface > 22) & (weight > 0.394) & (surface == ndimage.maximum_filter(surface, size=5))
        peak[:8] = False
        peak[392:] = False
        zz, xx = np.where(peak)
        p = np.column_stack(((xx - 4096) * 2, (zz + y0 - 4096) * 2))
        d, _ = index.query(p, distance_upper_bound=6)
        for i in np.where(d > 5.1)[0]:
            z, x = zz[i], xx[i]
            local = h[z - 1 : z + 2, x - 1 : x + 2]
            score = green[z - 1 : z + 2, x - 1 : x + 2]
            hits = local[score]
            if len(hits) < 4:
                continue
            height = int(sorted(hits)[round((len(hits) - 1) * 0.71)])
            if height < 32 or abs(height - int(surface[z, x])) > height * 0.73:
                continue
            points.append([int(p[i, 0] * 4), int(p[i, 1] * 4), height])
    print("Detected crown peaks", len(points))
    compressed("groves", np.asarray(points, dtype="<i2").tobytes())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, default=ROOT / "naip")
    harvest(parser.parse_args().cache)
