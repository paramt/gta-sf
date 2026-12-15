"""Download the public GIS inputs to a local cache. No credentials or user data."""

import concurrent.futures as cf, os, math, requests, sys, time
from pathlib import Path

ROOT = Path(os.getenv("BAYLINE_DATA", "/tmp/baysf"))
ROOT.mkdir(exist_ok=True, parents=True)
tasks = []


def asset(path, url, params=None):
    tasks.append((ROOT / path, url, params))


def fetch(item):
    f, url, params = item
    if f.exists() and f.stat().st_size > 32:
        return
    for i in range(5):
        try:
            r = requests.get(url, params=params, timeout=120)
            r.raise_for_status()
            assert len(r.content) > 32
            f.write_bytes(r.content)
            print(f.name, len(r.content), flush=True)
            return
        except Exception as e:
            print(f.name, e, flush=True)
            time.sleep(i * 2 + 1)
    raise RuntimeError(f.name)


def data(name, file, **kwargs):
    asset(
        name, "https://data.sf.gov/resource/" + file + ".json", {"$" + k: v for k, v in kwargs.items()}
    )


data(
    "street.json",
    "3psu-pn9h",
    limit=50000,
    select="streetname,oneway,classcode,line,active,layer,cnn,f_node_cnn,t_node_cnn",
)
data("analysis.json", "j2bu-swwd", limit=100)
data("parks.json", "3nje-yn2u", limit=1000)
data("trees.json", "tkzw-k3nq", limit=250000, select="longitude,latitude,species")
for i in range(18):
    data(
        "b%02d.json" % i,
        "ynuv-fyni",
        limit=10000,
        offset=i * 10000,
        order="sf16_bldgid",
        select="shape,hgt_median_m,sf16_bldgid",
    )


def tile(lon, lat, z):
    return int((lon + 180) / 360 * 2**z), int(
        (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**z
    )


for z, left, bottom, right, top in [
    (11, -122.72, 37.54, -122.16, 37.99),
    (14, -122.53, 37.69, -122.346, 37.843),
]:
    x1, y1 = tile(left, top, z)
    x2, y2 = tile(right, bottom, z)
    for x in range(x1, x2 + 1):
        for y in range(y1, y2 + 1):
            asset(
                "h%d-%d-%d.png" % (z, x, y),
                "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png" % (z, x, y),
            )
with cf.ThreadPoolExecutor(6) as pool:
    list(pool.map(fetch, tasks))
# The regional OSM source is much larger than the city data. Stream it to disk.
if "--with-osm" in sys.argv and not (ROOT / "norcal.osm.pbf").exists():
    file = ROOT / "norcal.osm.pbf"
    temp = file.with_suffix(".part")
    with requests.get(
        "https://download.geofabrik.de/north-america/us/california/norcal-latest.osm.pbf",
        stream=True,
        timeout=240,
    ) as response:
        response.raise_for_status()
        with temp.open("wb") as f:
            for chunk in response.iter_content(1048576):
                f.write(chunk)
    temp.replace(file)
