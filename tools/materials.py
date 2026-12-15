"""Fetch the original CC0 Poly Haven scans shipped with Bayline. No API keys."""

from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
import hashlib
import json
import time

DEST = Path(__file__).resolve().parent.parent / "public" / "textures"
SCANS = {
    "asphalt": ("asphalt_04", "2k", ("Diffuse", "nor_gl", "Rough")),
    "aggregate": ("aerial_asphalt_01", "2k", ("Diffuse",)),
    "walk": ("concrete_floor_03", "1k", ("Diffuse", "nor_gl")),
    "slab": ("concrete_slab_wall_02", "1k", ("Diffuse",)),
    "masonry": ("brick_wall_001", "1k", ("Diffuse", "nor_gl")),
    "stucco": ("grey_plaster_02", "1k", ("Diffuse",)),
    "lawn": ("grass_ground", "1k", ("Diffuse",)),
    "ridge": ("aerial_grass_rock", "1k", ("Diffuse",)),
    "dune": ("coast_sand_02", "1k", ("Diffuse",)),
    "shingles": ("roof_slates_02", "1k", ("Diffuse",)),
}


def read(url):
    for i in range(4):
        try:
            with urlopen(
                Request(url, headers={"User-Agent": "Bayline-SF/2 local game asset preparation"}),
                timeout=55,
            ) as f:
                return f.read()
        except Exception:
            if i >= 3:
                raise
            time.sleep(1 + i)


def fetch(name):
    asset, resolution, channels = SCANS[name]
    info = json.loads(read("https://api.polyhaven.com/files/" + asset))
    for channel in channels:
        filename = name + {"Diffuse": "", "nor_gl": "-n", "Rough": "-r"}[channel] + ".jpg"
        sizes = info.get(channel, info.get("diffuse", {}))
        if not sizes or resolution not in sizes or "jpg" not in sizes[resolution]:
            raise ValueError(f"Missing {asset} {channel} {resolution} JPG")
        record = sizes[resolution]["jpg"]
        target = DEST / filename
        if target.exists() and hashlib.md5(target.read_bytes()).hexdigest() == record["md5"]:
            continue
        source = read(record["url"])
        if hashlib.md5(source).hexdigest() != record["md5"]:
            raise ValueError(record["url"])
        target.write_bytes(source)
        print(filename, len(source), record["url"], flush=True)


if __name__ == "__main__":
    DEST.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(fetch, SCANS))
