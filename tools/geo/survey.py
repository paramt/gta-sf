"""Build a compact georeferenced world from DataSF and Mapzen. Local meters in East/South coordinates."""

from pathlib import Path
import json, gzip, math, random, struct, os
import numpy as np
from PIL import Image, ImageDraw
from shapely import Polygon, LineString
from scipy import ndimage
from collections import defaultdict, Counter

ROOT = Path(os.environ.get("BAYLINE_DATA", "/tmp/baysf"))
OUT = Path("public/city")
OUT.mkdir(exist_ok=True)


def read(f):
    return json.loads((ROOT / (f + ".json")).read_bytes())


def compressed(f, data):
    with gzip.GzipFile(filename=str(OUT / (f + ".bin")), mode="wb", compresslevel=6, mtime=0) as file:
        file.write(data)


def geo(lon, lat):
    return (float(lon) + 122.44) * 88110, (37.765 - float(lat)) * 110990


def xy(p):
    return tuple(round(v, 1) for v in geo(*p[:2]))


def fixed(a):
    return [[round(x, 1), round(z, 1)] for x, z in a]


def polygons(data, field, attr):
    parts = []
    for item in read(data):
        for poly in item[field]["coordinates"]:
            pts = [geo(*p) for p in poly[0]]
            if not any(abs(x) < 8700 and abs(z) < 7800 for x, z in pts):
                continue
            shape = Polygon(pts).simplify(2.0)
            if shape.is_empty:
                continue
            parts.append([item[attr], fixed(shape.exterior.coords)])
    return parts


def terrain(zoom, dim, step):
    files = {}
    for f in ROOT.glob("h%d-*.png" % zoom):
        _, x, y = f.stem.split("-")
        files[int(x), int(y)] = f
    xs, ys = zip(*files)
    src = np.empty(((max(ys) - min(ys) + 1) * 256, (max(xs) - min(xs) + 1) * 256), np.float32)
    for (x, y), f in files.items():
        x, y = (x - min(xs)) * 256, (y - min(ys)) * 256
        pixels = np.array(Image.open(f), dtype=np.float32)
        src[y : y + 256, x : x + 256] = (
            pixels[:, :, 0] * 256 + pixels[:, :, 1] + pixels[:, :, 2] / 256 - 32768
        )
    print("terrain", zoom, len(files), src.shape, src.min(), src.max())
    w = np.arange(dim, dtype=np.float32) * step - dim // 2 * step
    uv = (w / 88110 - 122.44 + 180) / 360 * (2**zoom) * 256 - min(xs) * 256 - 0.5
    vv = (
        (1 - np.arcsinh(np.tan(np.radians(37.765 - w / 110990))) / math.pi) / 2 * 2**zoom * 256
        - min(ys) * 256
        - 0.5
    )
    return ndimage.map_coordinates(src, np.meshgrid(vv, uv, indexing="ij"), order=1, mode="nearest")


D, S = 2049, 8


def roads():
    names = []
    ways = []
    nameset = {}
    walks = []
    types = ["service", "motorway", "primary", "secondary", "tertiary", "residential", "motorway_link"]
    rails = {
        "HYDE ST": (37.793, 37.807),
        "CALIFORNIA ST": (37.7901, 37.795),
        "POWELL ST": (37.784, 37.795),
        "MASON ST": (37.794, 37.803),
        "JACKSON ST": (37.793, 37.798),
        "WASHINGTON ST": (37.793, 37.798),
        "BAY ST": (37.802, 37.807),
        "TAYLOR ST": (37.801, 37.808),
        "COLUMBUS AVE": (37.799, 37.804),
    }

    def record(name, kind, one, width, rail, points, bridge=0):
        if not name in nameset:
            nameset[name] = len(names)
            names.append(name)
        ways.append([nameset[name], kind, int(bool(one)), width, int(bool(rail)), bridge, points])

    def nice(s):
        return (
            " ".join(
                [
                    (
                        (ss.title() if not ss[:1].isnumeric() else ss.lower().lstrip("0"))
                        if ss not in ["US", "I", "SF", "N", "S", "E", "W"]
                        else ss
                    )
                    for ss in s.split()
                ]
            )
            .replace("Mckinley", "McKinley")
            .replace("Mcallister", "McAllister")
            .replace("Masonic Ave", "Masonic Ave")
            .replace("Jfk", "JFK")
            .replace("Northbound", "N")
            .replace("Southbound", "S")
        )

    for d in read("street"):
        if (
            d.get("active")
            and d.get("line")
            and d["layer"] in ("UPROW", "STREETS_PEDESTRI")
            and d.get("streetname")
        ):
            walks.append(
                {
                    "type": "pedestrian",
                    "name": nice(d["streetname"]),
                    "path": [xy(p) for p in d["line"]["coordinates"]],
                }
            )
        if (
            not d.get("active")
            or not d.get("line")
            or d["layer"]
            in ["PAPER", "PAPER_FWYS", "PSEUDO", "PAPER_WATER", "UPROW", "STREETS_PEDESTRI"]
        ):
            continue
        c = d["line"]["coordinates"]
        s = d.get("streetname", "")
        if not s or not len(c) > 1:
            continue
        klass = int(d.get("classcode", 5))
        one = d.get("oneway") in ("F", "T")
        w = ([6.1, 10, 11, 10, 9, 8, 6] if one else [7, 19, 20.4, 16.5, 13.8, 11.8, 7.6])[klass]
        if s.endswith((" ALY", " TER", " CT", " LN", " PL", " MEWS", " WAY")) and klass in (0, 5):
            w = 6.4
        if s in ["THE EMBARCADERO", "MARKET ST", "VAN NESS AVE", "GEARY BLVD"] and not one:
            w = 21.6
        if s == "LOMBARD ST" and len(c) > 16:
            w = 5.8
        if s.startswith("I-80") and abs(c[-1][0] - c[0][0]) > 0.019:
            continue
        pts = list(LineString([xy(p) for p in c]).simplify(0.28, preserve_topology=False).coords)
        if len(pts) < 2:
            continue
        if d.get("oneway") == "T":
            pts.reverse()
        lon, lat = c[len(c) // 2]
        rail = s in rails and rails[s][0] <= lat <= rails[s][1] and -122.421 < lon < -122.395
        if s in ("WASHINGTON ST", "JACKSON ST") and not -122.4198 < lon < -122.408:
            rail = False
        record(nice(s), klass, one, w, rail, pts)
    # The municipal street data stops at the county line in the middle of the bay.
    start = xy((-122.477562, 37.811293))
    north = xy((-122.478928, 37.83253))
    approaches = [
        (-122.47911, 37.83402),
        (-122.47957, 37.83561),
        (-122.48063, 37.83708),
        (-122.4824, 37.83841),
        (-122.4836, 37.83901),
        (-122.4846, 37.83933),
    ]
    record("Golden Gate Bridge", 1, False, 19.2, False, [start, north], 1)
    record("US 101", 1, False, 14, False, [north] + [xy(p) for p in approaches], 3)
    for p in [(-122.477617234, 37.811289134), (-122.477506626, 37.81129785)]:
        record("Golden Gate Bridge", 1, False, 10, False, [xy(p), start], 3)
    a = xy((-122.388132, 37.788558))
    b = xy((-122.36745, 37.807835))
    record("Bay Bridge", 1, False, 19, False, [a, b], 2)
    for p in [
        (-122.388139084, 37.788562644),
        (-122.388125845, 37.788553802),
        (-122.367465626, 37.807851343),
        (-122.367433795, 37.807819191),
    ]:
        record("Bay Bridge", 1, False, 10, False, [xy(p), a if p[0] < -122.38 else b], 3)
    return names, types, ways, walks


def main():
    names, kinds, ways, walks = roads()
    print(
        "roads",
        len(ways),
        len(names),
        sum(len(w[-1]) - 1 for w in ways),
        sum(LineString(w[-1]).length for w in ways),
    )
    regions = polygons("analysis", "the_geom", "nhood")
    parks = polygons("parks", "the_geom", "map_park_n")
    data = {
        "names": names,
        "kinds": kinds,
        "ways": ways,
        "walks": walks,
        "parks": parks,
        "regions": regions,
    }
    compressed("atlas", json.dumps(data, separators=(",", ":")).encode())
    (ROOT / "atlas.json").write_text(json.dumps(data))
    trees = []
    for t in read("trees"):
        if not t.get("longitude") or not t.get("latitude"):
            continue
        x, z = geo(t["longitude"], t["latitude"])
        if abs(x) > 8100 or abs(z) > 8100:
            continue
        species = t.get("species", "").lower()
        kind = (
            1
            if "palm" in species
            else (
                2
                if any(v in species for v in ["pine", "cypress", "sequoia"])
                else 3 if "cherry" in species else 0
            )
        )
        trees.append((round(x * 4), round(z * 4), kind))
    compressed("canopy", np.array(trees, dtype="<i2").tobytes())
    print(len(trees), "street trees")
    far = terrain(11, 769, 64)
    compressed("horizon", np.round(far * 20).astype("<i2").tobytes())
    land = terrain(14, D, S)
    for p in [
        (-122.477562, 37.811293),
        (-122.478928, 37.83253),
        (-122.477, 37.812),
        (-122.4836, 37.83901),
        (-122.388132, 37.788558),
        (-122.36745, 37.807835),
        (-122.473, 37.822),
        (-122.47, 37.825),
        (-122.412, 37.808),
        (-122.419, 37.802),
        (-122.384, 37.78),
    ]:
        x, z = geo(*p)
        print(p, x, z, land[round(z / S) + D // 2, round(x / S) + D // 2])
    # Blend sampled ground, reducing high frequency noise and reserving water for the bay.
    land = ndimage.gaussian_filter(land, 0.79)
    land = np.maximum(land, -15)
    green = Image.new("L", (D, D))
    draw = ImageDraw.Draw(green)
    for n, ring in regions + parks:
        if n in ["Presidio", "Lincoln Park", "Golden Gate Park", "McLaren Park"] or [n, ring] in parks:
            draw.polygon([(x / S + D // 2, z / S + D // 2) for x, z in ring], fill=1)
    veg = np.array(green)
    for i in range(2):
        roadsMask = Image.new("L", (D, D))
        draw = ImageDraw.Draw(roadsMask)
        for idx, k, one, w, rail, bridge, pts in ways:
            if bridge in [1, 2]:
                continue
            draw.line([(x / S + D // 2, z / S + D // 2) for x, z in pts], fill=1, width=3)
        f = ndimage.gaussian_filter(np.array(roadsMask, dtype="f"), 0.9)
        land = np.maximum(land, np.minimum(2.45, (f - 0.22) * 100))
        smooth = ndimage.gaussian_filter(land, 1.45)
        land += (smooth - land) * f * 0.68
    np.save(ROOT / "heights.npy", land)
    compressed("surface", np.round(land * 50).astype("<i2").tobytes() + veg.tobytes())
    print("land", land.shape, land.min(), land.max())


if __name__ == "__main__":
    main()
