# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=1.26", "pillow>=10", "requests>=2.31", "rasterio>=1.4"]
# ///
"""Build Bayline's north-up aerial imagery from public-domain USDA NAIP.

Run after buildings.py and survey.py with `uv run tools/geo/aerial.py`.
The source archive and reprojected grid need about 6 GB
of scratch space under $BAYLINE_DATA/naip (default /tmp/baysf/naip).
The game needs only the compressed RGB images under public/roofs.

USDA Farm Service Agency, National Agriculture Imagery Program, California
2022. NOAA Office for Coastal Management distributes the original GeoTIFFs.
Dataset, use constraints and download index:
https://www.fisheries.noaa.gov/inport/item/70527
https://www.fpacbc.usda.gov/geospatial-services/customer-services
"""

import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import time

import numpy as np
from PIL import Image
import rasterio
from rasterio import Affine
from rasterio.warp import reproject, Resampling, transform_bounds
import requests

ROOT = Path(__file__).resolve().parents[2]
DATA = Path(os.getenv("BAYLINE_DATA", "/tmp/baysf"))
CITY = ROOT / "public" / "city"
OUTPUT = ROOT / "public" / "roofs"
STATS = Path(__file__).with_name("aerial-stats.json")
ARCHIVE = "https://coastalimagery.blob.core.windows.net/digitalcoast/CA_NAIP_2022_9868/"
# 3.75-minute USDA quarter quadrangles. This subset covers the entire square
# from the Pacific to the East Bay, including the northern strip in Marin.
SOURCES = [
    f"m_37122{quad}_{corner}_10_060_202205{day}.tif"
    for quad, corners, day in (
        (12, ("ne", "se"), 19),
        (13, ("nw", "ne", "sw", "se"), 18),
        (14, ("nw", "sw"), 18),
        (20, ("ne",), 19),
        (21, ("nw", "ne"), 18),
        (22, ("nw",), 18),
    )
    for corner in corners
]
HALF = 8192
TILE = 1024
COUNT = HALF * 2 // TILE
# Pixel boundaries, exactly the inverse of src/city.js geo(). Coordinates
# are defined at pixel corners so a pixel center is always half a metre in.
GRID = Affine(1 / 88110, 0, -122.44 - HALF / 88110, 0, -1 / 110990, 37.765 + HALF / 110990)
SCALE = 4
MAX_BYTES = 25_000_000
OVERVIEW_QUALITY = 79
# NAIP's RGB values include atmospheric veiling. Apply one global linear
# stretch per channel across all quadrangles to keep seams color-consistent.
BLACK = (23, 37, 45)
WHITE = (229, 232, 236)
LUT = np.stack(
    [np.clip(np.rint((np.arange(256) - lo) * 255 / (hi - lo)), 0, 255) for lo, hi in zip(BLACK, WHITE)]
).astype("u1")


def digest(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def download(cache, name, expected):
    path = cache / name
    part = path.with_suffix(".part")
    for attempt in range(4):
        try:
            if not path.exists():
                offset = part.stat().st_size if part.exists() else 0
                headers = {"Range": f"bytes={offset}-"} if offset else {}
                with requests.get(ARCHIVE + name, stream=True, headers=headers, timeout=(12, 90)) as r:
                    r.raise_for_status()
                    append = r.status_code == 206 and offset
                    size = int(r.headers["Content-Length"]) + (offset if append else 0)
                    with part.open("ab" if append else "wb") as f:
                        for piece in r.iter_content(1 << 20):
                            f.write(piece)
                if part.stat().st_size != size:
                    raise OSError(f"Truncated GeoTIFF {name}")
                part.replace(path)
            sha = digest(path)
            if expected and sha != expected:
                raise ValueError(f"Source checksum changed for {name}")
            with rasterio.open(path) as src:
                if src.count != 4 or src.crs.to_epsg() != 26910 or src.res != (0.6, 0.6):
                    raise ValueError(f"Unexpected bands or projection in {name}")
            return {"file": name, "bytes": path.stat().st_size, "sha256": sha}
        except (requests.RequestException, OSError):
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


def tiles_for_world():
    """Cover terrain, including piers / floating buildings above the water."""
    with gzip.open(CITY / "surface.bin") as f:
        h = np.frombuffer(f.read(2049 * 2049 * 2), dtype="<i2").reshape(2049, 2049)
    step = TILE // 8
    land = {
        (i, j)
        for j in range(COUNT)
        for i in range(COUNT)
        if h[j * step : (j + 1) * step + 1, i * step : (i + 1) * step + 1].max() > 0
    }
    counts = json.loads((DATA / "stock-info.json").read_bytes())
    buildings, vertices = 0, 0
    occupied = set()
    # Stock records use a quarter-metre origin and decimetre relative
    # points. Include all tiles touched by each outer ring's bounding box.
    with (DATA / "stock.jsonl").open() as f:
        for line in f:
            row = json.loads(line)
            x, z, rings = row[1], row[2], row[10]
            buildings += 1
            vertices += sum(map(len, rings))
            xs, zs = zip(*rings[0])
            x0 = int((x / 4 + min(xs) / 10 + HALF) // TILE)
            x1 = int((x / 4 + max(xs) / 10 + HALF) // TILE)
            z0 = int((z / 4 + min(zs) / 10 + HALF) // TILE)
            z1 = int((z / 4 + max(zs) / 10 + HALF) // TILE)
            for i in range(x0, x1 + 1):
                for j in range(z0, z1 + 1):
                    if not (0 <= i < COUNT and 0 <= j < COUNT):
                        raise ValueError(f"Building {row[0]} extends beyond the raster at tile {i}-{j}")
                    occupied.add((i, j))
    if buildings != counts["parts"]:
        raise ValueError("Incomplete building stock. Run buildings.py before the imagery compiler.")
    coverage = {"buildings": buildings, "vertices": vertices, "buildingTiles": len(occupied)}
    return sorted(land | occupied, key=lambda p: (p[1], p[0])), coverage


def project_source(mosaic, path, jobs):
    """Warp a buffered quarter-quad into the common RGB grid.

    NAD83 / UTM 10N -> WGS84 -> local East-South metres. Each GDAL job
    computes the exact local affine window, with no per-tile scale drift.
    """
    with rasterio.open(path) as src:
        lon0, lat0, lon1, lat1 = transform_bounds(src.crs, "EPSG:4326", *src.bounds)
        left, top = ~GRID * (lon0, lat1)
        right, bottom = ~GRID * (lon1, lat0)
        left, top = max(0, int(left)), max(0, int(top))
        right, bottom = min(2 * HALF, int(right + 1)), min(2 * HALF, int(bottom + 1))
        if left >= right or top >= bottom:
            raise ValueError(f"Unexpected area in {path.name}")
        dest = mosaic[:, top:bottom, left:right]
        # Adjacent shots overlap. Use a deterministic order, leaving any
        # existing pixels untouched where this particular source is nodata.
        reproject(
            source=rasterio.band(src, [1, 2, 3]),
            destination=dest,
            dst_transform=GRID * Affine.translation(left, top),
            dst_crs="EPSG:4326",
            resampling=Resampling.cubic,
            init_dest_nodata=False,
            src_nodata=0,
            dst_nodata=0,
            num_threads=jobs,
            warp_mem_limit=96,
        )
    print("Projected", path.name, (left, top, right, bottom), flush=True)


def build_grid(cache, jobs):
    file = cache / "grid.rgb"
    mosaic = np.memmap(file, mode="w+", dtype="u1", shape=(3, 2 * HALF, 2 * HALF))
    mosaic[:] = 0
    with rasterio.Env(GDAL_CACHEMAX=96 << 20):
        for source in SOURCES:
            project_source(mosaic, cache / source, jobs)
    mosaic.flush()
    return mosaic


def tile(mosaic, location):
    i, j = location
    window = mosaic[:, j * TILE : (j + 1) * TILE, i * TILE : (i + 1) * TILE]
    rgb = np.stack([LUT[channel][band] for channel, band in enumerate(window)], axis=-1)
    return Image.fromarray(rgb)


def overview(mosaic, path):
    thumb = TILE // SCALE
    image = Image.new("RGB", (2 * HALF // SCALE, 2 * HALF // SCALE))
    for j in range(COUNT):
        for i in range(COUNT):
            sample = tile(mosaic, (i, j)).resize((thumb, thumb), Image.Resampling.BOX)
            image.paste(sample, (i * thumb, j * thumb))
    image.save(path, quality=OVERVIEW_QUALITY, optimize=True, subsampling=2)


def pack(mosaic, dest, tiles, jobs):
    overview(mosaic, dest / "overview.jpg")
    reserve = (dest / "overview.jpg").stat().st_size
    print("Overview", reserve, "bytes", flush=True)

    def encode(location):
        i, j = location
        path = dest / f"{i}-{j}.webp"
        tile(mosaic, location).save(path, method=4, quality=quality)
        return path.stat().st_size

    with ThreadPoolExecutor(jobs) as pool:
        for quality in (36, 34, 31, 28):
            size = sum(pool.map(encode, tiles))
            print("WebP", quality, "total", reserve + size, "bytes", flush=True)
            if reserve + size <= MAX_BYTES:
                return {"quality": quality, "tileBytes": size, "overviewBytes": reserve, "bytes": reserve + size}
    raise ValueError("Exceeded the local image budget")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=DATA / "naip")
    parser.add_argument("--jobs", type=int, default=4)
    args = parser.parse_args()
    cache = args.cache
    cache.mkdir(exist_ok=True, parents=True)
    locations, coverage = tiles_for_world()
    old = json.loads(STATS.read_text()) if STATS.exists() else {}
    hashes = {s["file"]: s["sha256"] for s in old.get("sources", [])}
    with ThreadPoolExecutor(args.jobs) as pool:
        sources = list(pool.map(lambda key: download(cache, key, hashes.get(key)), SOURCES))
    mosaic = build_grid(cache, args.jobs)
    missing = sum(
        int(np.count_nonzero(~np.any(mosaic[:, row : row + 512], axis=0)))
        for row in range(0, HALF * 2, 512)
    )
    if missing:
        raise ValueError(f"NAIP source missing {missing} pixels. Inspect the cached grid.rgb.")
    OUTPUT.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=OUTPUT.parent) as tmp:
        dest = Path(tmp)
        sizes = pack(mosaic, dest, locations, args.jobs)
        for image in dest.iterdir():
            image.replace(OUTPUT / image.name)
    keys = [f"{i}-{j}" for i, j in locations]
    for old in OUTPUT.glob("*-*.webp"):
        if old.stem not in keys and all(n.isdigit() for n in old.stem.split("-")):
            old.unlink()
    stats = {
        "credit": "USDA Farm Service Agency Aerial Photography Field Office, National Agriculture Imagery Program (NAIP), California 2022. Distributed by NOAA Office for Coastal Management.",
        "license": "Public domain",
        "rights": "https://www.fpacbc.usda.gov/geospatial-services/customer-services",
        "metadata": "https://www.fisheries.noaa.gov/inport/item/70527",
        "archive": ARCHIVE,
        "sources": sources,
        "sourceCRS": "EPSG:26910",
        "sourceResolution": 0.6,
        "acquisitionDates": ["2022-05-18", "2022-05-19"],
        "bands": ["Red", "Green", "Blue"],
        "resampling": "Cubic, with fixed global RGB stretch",
        "blackPoint": list(BLACK),
        "whitePoint": list(WHITE),
        "extent": [-HALF, -HALF, HALF, HALF],
        "origin": "northwest",
        "cellSize": TILE,
        "tilePixels": TILE,
        "metersPerPixel": 1,
        "overviewPixels": HALF * 2 // SCALE,
        "overviewMetersPerPixel": SCALE,
        "overviewQuality": OVERVIEW_QUALITY,
        "grid": [COUNT, COUNT],
        "format": "{col}-{row}.webp",
        "tileCount": len(keys),
        "tiles": keys,
        "noDataPixels": missing,
        **coverage,
        **sizes,
    }
    STATS.write_text(json.dumps(stats, indent=2) + "\n")
    print(f"Published {len(keys)} tiles, {sizes['bytes']:,} bytes with overview.")


if __name__ == "__main__":
    main()
