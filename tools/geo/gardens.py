"""Estimate street-facing vegetation patches from USDA-FSA 2022 NAIP and USGS 3DEP.

Run with the geo requirements and Node after aerial.py, lidar.py, canopy.py,
addresses.py and frontages.py. Pass --cache pointing to the original four-band
NAIP GeoTIFF directory. The intermediate vegetation grid stays in the external
image cache. Only low planting estimates reach the game.
"""

from pathlib import Path
from tempfile import NamedTemporaryFile
import argparse, gzip, hashlib, json, struct, subprocess

import numpy as np
import rasterio
from rasterio import Affine
from rasterio.warp import reproject, Resampling, transform_bounds
import shapely as shp
from scipy.spatial import cKDTree

from aerial import SOURCES, GRID, HALF, CITY, DATA, ROOT
from frontages import buildings, RECORD as DRIVE

# Preserve native 60 cm sample spacing. Crop the image corners outside SF.
STEP = 0.6
N = 26000
LOCAL = GRID * Affine.translation(HALF, HALF) * Affine.scale(STEP) * Affine.translation(-N // 2, -N // 2)
REPORT = Path(__file__).with_name("garden-stats.json")
PATCH = struct.Struct("<IhhhBBBB")
HEADER = struct.Struct("<4sII")


def project(cache):
    name = cache / "gardens-60cm.ndvi"
    if not name.exists():
        with NamedTemporaryFile(dir=cache, prefix="gardens-", suffix=".part", delete=False) as f:
            temp = Path(f.name)
        grid = np.memmap(temp, mode="w+", dtype="u1", shape=(N, N))
        with rasterio.Env(GDAL_CACHEMAX=96 << 20):
            for tile in SOURCES:
                with rasterio.open(cache / tile) as src:
                    if src.count != 4 or src.res != (STEP, STEP):
                        raise ValueError(tile)
                    left, bot, right, top = transform_bounds(src.crs, "EPSG:4326", *src.bounds)
                    l, t = ~LOCAL * (left, top)
                    r, b = ~LOCAL * (right, bot)
                    l, t = max(0, int(l)), max(0, int(t))
                    r, b = min(N, int(r) + 1), min(N, int(b) + 1)
                    # Keep the bands colocated even at tile boundaries.
                    rgbn = np.zeros((4, b - t, r - l), dtype="u1")
                    reproject(
                        source=rasterio.band(src, [1, 2, 3, 4]),
                        destination=rgbn,
                        dst_transform=LOCAL * Affine.translation(l, t),
                        dst_crs="EPSG:4326",
                        resampling=Resampling.bilinear,
                        src_nodata=0,
                        dst_nodata=0,
                        num_threads=3,
                        warp_mem_limit=96,
                    )
                    for i in range(0, b - t, 240):
                        red, green, blue, ir = rgbn[:, i : i + 240].astype("i2")
                        # High IR minus red alone can also arise on some roofs.
                        # Require a visible green response and avoid dark shadows.
                        ndvi = (ir - red) / np.maximum(ir + red, 1)
                        strong = (green - red >= 3) & (green - blue >= -6) & (ir > 63) & (ir - green > 9)
                        val = np.where(strong, np.maximum(0, np.minimum(255, np.rint(ndvi * 400))), 0)
                        target = grid[t + i : t + i + len(red), l:r]
                        np.copyto(target, val.astype("u1"), where=red > 0)
                    del rgbn
                    print("Processed", tile, flush=True)
        grid.flush()
        del grid
        temp.replace(name)
    return np.memmap(name, mode="r", dtype="u1", shape=(N, N))


def layout():
    # Keep the exact same survey ordinals, primary facades, door handing,
    # raised steps and road widths as the game, including split structures.
    js = """
      import {loadCity,roads,roadDist,clamp} from './src/city.js'
      import {readStock} from './src/stock.js'
      import {loadDriveways,homeFor} from './src/homes.js'
      import {loadAddresses} from './src/addresses.js'
      await loadCity()
      await Promise.all([loadDriveways(),loadAddresses()])
      const yards=[], aprons=[]
      let total=0
      readStock(b=>{
        total++
        const h=homeFor(b)
        if (!h || h.gap<3.4) return
        const side=h.garage==='none' ? (h.entry==='left'?1:-1) : (h.garage==='right'?1:-1)
        const {x,z,nx,nz,w,gap,driveway:cut}=h
        const start=h.garage==='none'?0:side*(h.style==='Mission'?1.66:1.48)*w/7.62
        yards.push([b.ordinal,x,z,h.yaw,w,gap,-side*2.44*w/7.62,start])
        // Same flared curb edge and lateral adjustment as residential.js.
        if(start && gap<=18) {
          const end=clamp((cut.cx-x)*nz-(cut.cz-z)*nx,start-1.54,start+1.54)
          const width=clamp(cut.width*.84,2.21,Math.min(4.5,w*.55))
          const dist=clamp(roadDist(x+end*nz,z-end*nx),.86,gap+1)
          const at=(t,k)=>{
            const u=start+(end-start)*t+k*width*.5*(1+Math.max(0,t-.7)*.51)
            return [x+u*nz+nx*dist*t,z-u*nx+nz*dist*t]
          }
          aprons.push([at(0,-1),at(.7,-1),at(1,-1),at(1,1),at(.7,1),at(0,1)])
        }
      })
      const ways=roads.map(r=>[r.p.x,r.p.z,r.q.x,r.q.z,r.width])
      process.stdout.write(JSON.stringify([total,yards,ways,aprons]))
    """
    total, yards, roads, aprons = json.loads(
        subprocess.check_output(["node", "--input-type=module", "-e", js], cwd=ROOT)
    )
    return total, np.asarray(yards), np.array(roads), np.array(aprons)


def observations(yards, grid):
    # Local 60 cm grid in each lot with a strip along the curb for foot
    # traffic. Exclude entry stairs, the entry path, and a garage corridor.
    top = np.load(DATA / "lidar-surface.npy", mmap_mode="r")
    land = np.load(DATA / "lidar-ground.npy", mmap_mode="r")
    trunks = np.concatenate(
        [
            np.frombuffer(gzip.decompress((CITY / (name + ".bin")).read_bytes()), "<i2").reshape(-1, 3)[
                :, :2
            ]
            * 0.25
            for name in ("canopy", "groves")
        ]
    )
    index = cKDTree(trunks)
    u, v = np.meshgrid(np.arange(-12, 13) * STEP, 1.65 + np.arange(12) * STEP)
    results = []
    for i in range(0, len(yards), 4096):
        lots = yards[i : i + 4096]

        def field(j):
            return lots[:, j, None, None]

        allow = (np.abs(u) <= field(4) * 0.5 - 0.55) & (v < field(5) - 2.08)
        allow &= np.abs(u - field(6)) > np.where(v < 2.5, field(4) * 0.93 / 7.62 + 0.58, 0.94)
        allow &= (field(7) == 0) | (np.abs(u - field(7)) > np.clip(field(4) * 0.209, 1.4, 2.14) + 0.35)
        a, l, r = np.nonzero(allow)
        x0, z0, yaw = lots[a, 1:4].T
        nx, nz = np.sin(yaw), np.cos(yaw)
        x = x0 + u[l, r] * nz + v[l, r] * nx
        z = z0 - u[l, r] * nx + v[l, r] * nz
        mx = np.clip(np.floor(x / STEP + N // 2).astype(int), 1, N - 2)
        mz = np.clip(np.floor(z / STEP + N // 2).astype(int), 1, N - 2)
        # Require evidence across contiguous neighbors. This also rejects
        # a single displaced edge pixel at the boundary of a roof.
        raw = grid[mz, mx]
        samples = np.array([grid[mz + dz, mx + dx] for dx in (-1, 0, 1) for dz in (-1, 0, 1)])
        support = (samples >= 68).sum(axis=0)
        score = samples.mean(axis=0)
        strong = (raw >= 81) & (support >= 5) & (score >= 55) & (np.abs(x) < 7799) & (np.abs(z) < 7799)
        ids = np.flatnonzero(strong)
        elevation = land[
            np.rint(z[ids] / 8 + 1024).astype(int), np.rint(x[ids] / 8 + 1024).astype(int)
        ].astype(int)
        peak = top[
            np.rint(z[ids] / 2 + 4096).astype(int), np.rint(x[ids] / 2 + 4096).astype(int)
        ].astype(int)
        # Aerial leaves may be part of a tall crown. Ignore both existing
        # trunk locations and high lidar returns that suggest overhangs.
        dist, _ = index.query(np.column_stack([x[ids], z[ids]]), distance_upper_bound=2.15)
        # The negative empty-cell sentinel represents a missing lidar return.
        # In that case use the spectral evidence alone for low ground cover.
        rel = peak - elevation
        keep = (dist >= 2.15) & (elevation > 0) & (rel < 34)
        ids = ids[keep]
        quality = np.zeros(allow.shape, dtype=np.uint8)
        heights = np.zeros(allow.shape, dtype=np.int16)
        cells = (a[ids], l[ids], r[ids])
        quality[cells] = np.rint(score[ids])
        heights[cells] = np.clip(rel[keep], 0, 34)
        # Fit contiguous groups in the oriented grid. Leave separate groups
        # either side of paths. A narrow bed may contain only one usable
        # cell, in which case require stronger surrounding spectral evidence.
        for j in np.flatnonzero(quality.any(axis=(1, 2))):
            b, px, pz, theta, *_ = lots[j]
            tile = quality[j]
            for _ in range(4):
                y0, x0 = np.unravel_index(tile.argmax(), tile.shape)
                if tile[y0, x0] == 0:
                    break
                x1, y1 = x0 + 1, y0 + 1
                while x1 - x0 < 6:
                    left = tile[y0, x0 - 1] if x0 > 0 else 0
                    right = tile[y0, x1] if x1 < tile.shape[1] else 0
                    if not max(left, right):
                        break
                    if right > left:
                        x1 += 1
                    else:
                        x0 -= 1
                while y1 - y0 < 4:
                    lower = tile[y0 - 1, x0:x1].min() if y0 > 0 else 0
                    upper = tile[y1, x0:x1].min() if y1 < tile.shape[0] else 0
                    if not max(lower, upper):
                        break
                    if upper > lower:
                        y1 += 1
                    else:
                        y0 -= 1
                rect = tile[y0:y1, x0:x1]
                value = rect.mean()
                if rect.size < 2 and value < 94:
                    rect.fill(0)
                    continue
                green = round(min(255, value * 1.33))
                lifted = np.median(heights[j, y0:y1, x0:x1])
                height = round(np.clip(17 + lifted * 2.8 + max(0, value - 75) * 0.22, 24, 123))
                du = (u[y0, x0] + u[y1 - 1, x1 - 1]) * 0.5
                dv = (v[y0, x0] + v[y1 - 1, x1 - 1]) * 0.5
                xx = px + du * np.cos(theta) + dv * np.sin(theta)
                zz = pz - du * np.sin(theta) + dv * np.cos(theta)
                w = round((x1 - x0) * 6 + 1)
                d = round((y1 - y0) * 6 + 1)
                angle = np.arctan2(np.sin(theta), np.cos(theta))
                results.append(
                    [int(b), round(xx * 4), round(zz * 4), round(angle * 10000), w, d, height, green]
                )
                tile[max(0, y0 - 1) : y1 + 1, max(0, x0 - 1) : x1 + 1] = 0
    return np.asarray(results)


def clearance(patches, roads, aprons):
    # Validate the quantized final bounds rather than the original pixels.
    # A house can be on a corner or across the street from another setback.
    pos = patches[:, 1:3] * 0.25
    yaw = patches[:, 3] * 0.0001
    normal = np.column_stack([np.sin(yaw), np.cos(yaw)])
    side = normal[:, ::-1] * [1, -1]
    u = side * (patches[:, 4, None] * 0.05 + 0.1)
    v = normal * (patches[:, 5, None] * 0.05 + 0.1)
    bounds = shp.polygons(np.stack([pos - u - v, pos + u - v, pos + u + v, pos - u + v], axis=1))
    valid = np.ones(len(bounds), dtype=bool)

    def discard(segments, distance):
        a, b = shp.STRtree(segments).query(bounds, predicate="dwithin", distance=np.max(distance))
        overlap = shp.distance(bounds[a], segments[b]) < distance[b]
        valid[a[overlap]] = False

    _, polys = buildings()
    discard(polys, np.full(len(polys), 0.23))
    discard(shp.linestrings(roads[:, :4].reshape(-1, 2, 2)), roads[:, 4] * 0.5 + 1.48)
    drives = np.array(list(DRIVE.iter_unpack(gzip.decompress((CITY / "frontages.bin").read_bytes()))))
    segments = shp.linestrings(drives[:, [3, 4, 7, 8]].reshape(-1, 2, 2) * 0.25)
    discard(segments, np.clip(drives[:, 5] * 0.045, 1.31, 3.6))
    discard(shp.polygons(aprons), np.full(len(aprons), 0.04))
    a, b = shp.STRtree(bounds).query(bounds, predicate="intersects")
    poorer = (patches[a, 7] < patches[b, 7]) | ((patches[a, 7] == patches[b, 7]) & (a > b))
    valid[a[poorer & valid[b]]] = False
    return patches[valid]


def compile_gardens(cache):
    grid = project(cache)
    count, yards, roads, aprons = layout()
    print("Street fronts with yard space", len(yards), flush=True)
    candidates = observations(yards, grid)
    print("Candidate patches", len(candidates), flush=True)
    patches = clearance(candidates, roads, aprons)
    stream = bytearray(HEADER.pack(b"SFG1", count, len(patches)))
    for item in patches:
        stream.extend(PATCH.pack(*item))
    if not len(patches) or np.any(np.diff(patches[:, 0]) < 0):
        raise ValueError("Invalid garden rows")
    blob = gzip.compress(stream, mtime=0, compresslevel=8)
    mx, mz = np.floor(patches[:, 1:3].T * 0.25 / STEP + N // 2).astype(int)
    support = sum((grid[mz + dz, mx + dx] >= 68).astype(int) for dx in (-1, 0, 1) for dz in (-1, 0, 1))
    summary = {
        "sources": {
            "vegetation": "USDA NAIP California, 18–19 May 2022, red, green, blue and near-infrared bands. Input file checksums in aerial-stats.json.",
            "metadata": "https://www.fisheries.noaa.gov/inport/item/70527",
            "lidar": "https://usgs-lidar-public.s3.us-west-2.amazonaws.com/CA_SanFrancisco_1_B23/ept.json",
            "driveways": "https://data.sf.gov/d/wntw-x37e",
            "buildings": "https://data.sf.gov/d/ynuv-fyni",
        },
        "notes": "Estimated low vegetation near street-facing walls. Dates, shadows, tree canopies, limited point density and georegistration errors can cause omissions and misplaced patches. Dimensions and height are approximations. Species and property boundaries are not identified.",
        "format": "Gzip. Little-endian header <4sII SFG1, building count, patch count. Records <IhhhBBBB sorted by section ordinal, X and Z in quarter meters, yaw in 0.0001 radians, full width and depth in decimeters, estimated height in centimeters, relative vegetation score 0–255.",
        "inputSections": count,
        "wallsWithSetback": len(yards),
        "candidatePatches": len(candidates),
        "patches": len(patches),
        "sections": len(np.unique(patches[:, 0])),
        "medianSupportedSamplesOutOfNine": int(np.median(support)),
        "projectedAreaSquareMeters": float(np.sum(patches[:, 4] * patches[:, 5])) / 100,
        "medianWidthMeters": np.median(patches[:, 4]) / 10,
        "medianDepthMeters": np.median(patches[:, 5]) / 10,
        "medianHeightMeters": np.median(patches[:, 6]) / 100,
        "sha256": hashlib.sha256(stream).hexdigest(),
        "compressedBytes": len(blob),
    }
    print(summary, flush=True)
    name = CITY / "gardens.bin"
    tmp = name.with_suffix(".part")
    tmp.write_bytes(blob)
    tmp.replace(name)
    REPORT.write_text(json.dumps(summary, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, default=DATA / "naip")
    compile_gardens(parser.parse_args().cache)
