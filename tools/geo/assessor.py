"""Join public SF building characteristics to the existing footprint IDs.

Run after fetch.py with the same BAYLINE_DATA directory. No Blender or mesh rebuild
is needed. See assessor.md for format, provenance and limitations.
"""

from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import csv
import gzip
import hashlib
import html
import json
import os
from pathlib import Path
import re
import struct
import time

import numpy as np
import requests
import shapely as shp

ROOT = Path(os.environ.get("BAYLINE_DATA", "/tmp/baysf"))
CACHE = ROOT / "assessor"
HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / "public/city/assessor.bin"
COUNT = 177023
RECORD = struct.Struct("<H6B")
PAGE = 20000
ROLL = "parcel_number,year_property_built,number_of_stories,construction_type,use_code"
DBI = "block,lot,number_of_existing_stories"
DBI_ROLLUP = ",count(*) as n,sum(case(existing_construction_type='5',1,true,0)) as wood"
SOURCES = {
    "keys": ("ynuv-fyni", "sf16_bldgid,mblr", ""),
    "land": (
        "c5ge-t6pj",
        "mapblklot,the_geom,resunits,residentia,cie,med,mips,retail,pdr,visitor,parking_lo,garage,open_space",
        "",
    ),
    "heritage": ("3tsw-4idn", "apn,ceqacodea10a11,yearbuilt", ""),
    "roll": ("wv5m-vpq2", ROLL, "closed_roll_year=2025"),
    "older": ("wv5m-vpq2", ROLL, "closed_roll_year=2010"),
    "towers": (
        "5kya-mfst",
        "objectid,polygon,date,stories_above_grade,height_ft,structural_material,facade_material",
        "",
    ),
    "landmarks": ("rzic-39gi", "objectid,the_geom,yearbuilt,style,proptype", ""),
    "districts": ("m22e-6hkz", "objectid,the_geom,pot_hcs,name_1", ""),
    "permits": (
        "i98e-djp9",
        DBI + DBI_ROLLUP,
        "number_of_existing_stories is not null and block is not null and lot is not null "
        "and status='complete' and filed_date<'2026-01-01'",
    ),
}
SURVEY = "https://sfplanninggis.org/arcgiswa/rest/services/Preservation/{}/MapServer/2/query"
SURVEYS = ("SMission", "IMN", "Showplace")


def request(url, params):
    for i in range(5):
        try:
            response = requests.get(url, params=params, timeout=120)
            response.raise_for_status()
            return response
        except requests.RequestException:
            if i == 4:
                raise
            time.sleep(2**i)


def store(path, data):
    part = path.with_suffix(".part")
    part.write_bytes(gzip.compress(data, compresslevel=5, mtime=0))
    part.replace(path)


def fetch_page(name, offset):
    path = CACHE / f"{name}{offset}.csv.gz"
    if path.exists():
        return path
    table, columns, condition = SOURCES[name]
    params = {
        "$select": columns,
        "$order": columns.split(",")[0],
        "$limit": PAGE,
        "$offset": offset,
    }
    if condition:
        params["$where"] = condition
    if name == "permits":
        params.update({"$group": DBI, "$order": DBI, "$limit": 500000})
    response = request(f"https://data.sf.gov/resource/{table}.csv", params)
    store(path, response.content)
    return path


def fetch_source(name):
    # Other City layers have live counts. Discover pages once and reuse this
    # snapshot on subsequent builds, including completely offline rebuilds.
    meta = CACHE / f"{name}-pages.json"
    if meta.exists():
        return json.loads(meta.read_bytes())
    length = 500000 if name == "permits" else PAGE
    count = 0
    while True:
        path = fetch_page(name, count)
        with gzip.open(path, "rt", newline="") as stream:
            reader = csv.reader(stream)
            header = next(reader)
            if ",".join(header) != SOURCES[name][1].replace(DBI_ROLLUP, ",n,wood"):
                raise ValueError(f"Unexpected {name} schema")
            size = sum(1 for _ in reader)
        count += size
        if size < length:
            break
    if not count or (name == "keys" and count != COUNT):
        raise ValueError(f"Unexpected row count for {name}: {count}")
    pages = {"count": count, "length": length}
    meta.write_text(json.dumps(pages))
    return pages


def rows(name):
    meta = fetch_source(name)
    seen = set()
    for offset in range(0, meta["count"], meta["length"]):
        with gzip.open(fetch_page(name, offset), "rt", newline="") as f:
            reader = csv.reader(f)
            next(reader)
            for row in reader:
                key = tuple(row[:3]) if name == "permits" else row[0]
                if key in seen:
                    raise ValueError(f"Duplicate {name} key in snapshot")
                seen.add(key)
                yield row
    if len(seen) != meta["count"]:
        raise ValueError(f"Missing records from {name} snapshot")


def survey(source):
    path = CACHE / f"{source}.json.gz"
    if path.exists():
        return json.loads(gzip.decompress(path.read_bytes()))
    url = SURVEY.format(source)
    south = source == "SMission"
    params = {
        "where": "1=1",
        "f": "json",
        "returnGeometry": "false",
        "outFields": "APN,ARCH_STYLE,cor_yrbuil" if south else "PopupInfo",
        "orderByFields": "OBJECTID_1" if south else "OID",
    }
    count = request(url, {**params, "returnCountOnly": "true"}).json()["count"]
    result = []
    for offset in range(0, count, 1000):
        page = request(url, {**params, "resultOffset": offset, "resultRecordCount": 1000}).json()
        features = page["features"]
        if len(features) != min(1000, count - offset):
            raise ValueError(f"Unexpected {source} page length")
        for feature in features:
            attrs = feature["attributes"]
            if south:
                key, style, year = (attrs[v] or "" for v in ("APN", "ARCH_STYLE", "cor_yrbuil"))
            else:
                # These services expose style only inside a parcel pop-up. Discard
                # the markup in memory and keep only a join key, style, and year.
                text = attrs["PopupInfo"] or ""
                fields = {}
                for left, right in re.findall(
                    r"<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>", text, re.I | re.S
                ):
                    label = re.sub("<[^>]*>", "", left).strip()
                    if label in (
                        "Assessor Block/Lot:",
                        "Lot No:",
                        "Architectural Style/Type:",
                        "Architectural Style:",
                        "Year Built:",
                    ):
                        fields[label] = html.unescape(re.sub("<[^>]*>", "", right)).strip()
                key = fields.get("Assessor Block/Lot:", fields.get("Lot No:", ""))
                style = fields.get(
                    "Architectural Style/Type:", fields.get("Architectural Style:", "")
                )
                year = fields.get("Year Built:", "")
            key = key.upper().strip().replace("/", "")
            if re.fullmatch(r"[0-9A-Z]{7,9}", key):
                result.append([key, str(style).strip(), str(year).strip()[:4]])
    if len(result) < count * 0.7:
        raise ValueError(f"Low {source} survey match rate; check source schema")
    store(path, json.dumps(result).encode())
    return result


def repair(polygons):
    bad = ~shp.is_valid(polygons)
    if bad.any():
        polygons[bad] = shp.make_valid(polygons[bad])
    return polygons


def load_footprints():
    polygons = np.empty(COUNT, dtype=object)
    heights = np.zeros(COUNT)
    for i in range(18):
        for row in json.loads((ROOT / f"b{i:02d}.json").read_bytes()):
            epoch, suffix = row["sf16_bldgid"].split(".")
            k = int(suffix) - 1
            if epoch != "201006" or not 0 <= k < COUNT or polygons[k] is not None:
                raise ValueError("Footprint ID differs from the 201006 snapshot")
            parts = row["shape"]["coordinates"]
            if len(parts) == 1:
                polygons[k] = shp.Polygon(parts[0][0], parts[0][1:])
            else:
                polygons[k] = shp.MultiPolygon([shp.Polygon(r[0], r[1:]) for r in parts])
            heights[k] = float(row.get("hgt_median_m", 0))
    if shp.is_missing(polygons).any():
        raise ValueError("Missing source footprints")
    return repair(polygons), heights


def parcel_use(row):
    units, residential, *rest = row
    commercial = [max(0, float(v or 0)) for v in rest[:6]]
    parking, garage, park = rest[6:]
    if residential or float(units or 0) > 0:
        if sum(commercial) > 0:
            return 3
        return 1 if residential == "dwelling" and float(units or 0) == 1 else 2
    if sum(commercial):
        top = max(commercial)
        # Planning's existing categories give six areas, in square feet.
        return [8, 9, 5, 4, 6, 7][commercial.index(top)] if top >= sum(commercial) * 0.8 else 11
    if garage == "true" or parking == "true":
        return 10
    return 12 if park == "true" else 0


def match_land(footprints, assigned):
    info = [(key, geom, parcel_use(attrs)) for key, geom, *attrs in rows("land") if geom]
    polygons = repair(shp.from_wkt(np.array([r[1] for r in info], dtype=object)))
    tree = shp.STRtree(polygons)
    by_key = {r[0]: i for i, r in enumerate(info)}
    preferred = np.array([by_key.get(k, -1) for k in assigned])
    covers = np.zeros(len(footprints))
    ids = np.full(len(footprints), -1, dtype=np.int32)
    # Both layers use lon/lat. A constant local metric scale cancels from the area ratio.
    for start in range(0, len(footprints), 5000):
        chunk = footprints[start : start + 5000]
        f, p = tree.query(chunk)
        a, b = chunk[f], polygons[p]
        ratio = shp.area(shp.intersection(a, b)) / np.maximum(shp.area(a), 1e-16)
        # Stable tie break by parcel order, including buildings split over multiple lots.
        rank = np.lexsort((p, p != preferred[start + f], -np.round(ratio, 8), f))
        first = rank[np.r_[True, np.diff(f[rank]) != 0]]
        ids[start + f[first]] = p[first]
        covers[start + f[first]] = np.clip(ratio[first], 0, 1)
    matches = [
        (info[k][0], info[k][2]) if k >= 0 and cover >= 0.5 else ("", 0)
        for k, cover in zip(ids, covers)
    ]
    return matches, np.rint(covers * 100).astype(np.uint8)


def tower_material(text):
    s = text.lower()
    if "terra" in s:
        return 20
    if "brick" in s:
        return 21
    if any(t in s for t in ("stone", "granite", "garnite", "marble")):
        return 19
    if "concrete" in s or "gfrc" in s:
        return 18 if "glass" in s or "glazing" in s else 17
    return 16 if "glass" in s or "alum" in s or "steel" in s else 0


def match_towers(footprints, heights):
    # Inventory outlines can include a podium while the measured footprint covers the
    # entire base. Choose a single best tower by intersection, not all neighboring roofs.
    index = shp.STRtree(footprints)
    result = {}
    for feature, wkt, year, floors, feet, frame, skin in rows("towers"):
        # The 2018 inventory includes the two unbuilt Oceanwide schemes.
        if feature in {"365", "430"} or not wkt or not feet:
            continue
        poly = shp.from_wkt(wkt)
        ids = index.query(poly)
        if not len(ids):
            continue
        candidates = footprints[ids]
        area = shp.area(shp.intersection(candidates, poly))
        score = area / (shp.area(candidates) + poly.area - area)
        # A podium can dominate the 2010 median, even for a tall spire.
        # Accept a poor height fit only on a strong geometric match.
        height = float(feet) * 0.3048
        score[(score < 0.60) & (heights[ids] < max(22, height * 0.24))] = 0
        winner = np.argmax(score)
        k = ids[winner]
        if score[winner] < 0.25 or score[winner] <= result.get(k, (0,))[0]:
            continue
        construction = {"RC": 3, "Steel": 4}.get(frame, 0)
        result[k] = (
            float(score[winner]),
            int(year),
            int(float(floors or 0)),
            construction,
            tower_material(skin),
            round(height, 2),
        )
    return result


# Prefer an individual survey. District contexts can include several periods, so
# a contextual suggestion also needs a compatible year and a separate flag.
STYLES = [
    (1, 1840, 1908, r"queene? anne|stick|eastlake|italiante|italianate|victorian|second empire"),
    (2, 1880, 1939, r"edwardian|classical|beaux arts|renaissance|greek revival"),
    (4, 1920, 1958, r"art deco|moderne|modernistic"),
    (
        3,
        1890,
        1955,
        r"mediter|spanish|mission revival|tudor|french provincial|storybook|period revival",
    ),
    (6, 1880, 1935, r"craftsman|arts [&a-z]+ crafts|shingle|bungalow|first bay tradition|prairie"),
    (5, 1930, 1980, r"modern|international|second bay tradition|midcentury|googie"),
    (7, 1840, 1980, r"warehouse|industrial"),
    (8, 1840, 1980, r"chinatown historic district"),
]


def district_styles(footprints):
    geometries = []
    styles = []
    for _, wkt, themes, name in rows("districts"):
        text = (name + " " + themes).lower()
        hints = [(code, start, end) for code, start, end, regex in STYLES if re.search(regex, text)]
        if hints and wkt:
            geometries.append(shp.from_wkt(wkt))
            styles.append(hints)
    polygons = repair(np.asarray(geometries))
    ids, d = shp.STRtree(polygons).query(shp.point_on_surface(footprints), predicate="within")
    # Prefer the smaller, more specific context where districts overlap.
    return {ids[j]: styles[d[j]] for j in np.argsort(-shp.area(polygons)[d], kind="stable")}


def valid_year(text):
    return int(text) if text.isdigit() and 1776 <= int(text) <= 2026 else 0


def style_code(style):
    label = " ".join(style.lower().split())
    return next((code for code, _, _, pattern in STYLES if re.search(pattern, label)), 0)


def landmark_surveys(footprints):
    # A marker can cover a park, a whole college, or a nonbuilding object. Keep
    # just the largest well-contained shell for each building inventory polygon.
    index = shp.STRtree(footprints)
    result = {}
    for _, wkt, year, style, kind in rows("landmarks"):
        if not wkt or re.search("object|mural|artwork|intersection", kind, re.I):
            continue
        code, built = style_code(style), valid_year(year)
        if not (code or built):
            continue
        poly = shp.make_valid(shp.from_wkt(wkt))
        ids = index.query(poly)
        area = shp.area(footprints[ids])
        overlap = shp.area(shp.intersection(footprints[ids], poly))
        ok = np.where((overlap >= 0.6 * area) & (area * 88110 * 110990 >= 40))[0]
        if not len(ok):
            continue
        best = ok[np.argmax(overlap[ok])]
        key = ids[best]
        score = overlap[best] / poly.area
        if score >= 0.06 and score > result.get(key, (0,))[0]:
            result[key] = (score, code, built)
    return result


def building_surveys():
    direct = {}
    for source in SURVEYS:
        for key, style, year in survey(source):
            code = style_code(style)
            old_style, old_year = direct.get(key, (0, 0))
            direct[key] = (code or old_style, valid_year(year) or old_year)
    return direct


def building_permits():
    counts = defaultdict(Counter)
    timber = Counter()
    for block, lot, text, total, wood in rows("permits"):
        if text.isdigit() and 0 < int(text) < 100:
            counts[block + lot][int(text)] += int(total)
            timber[block + lot] += int(wood)
    results = {}
    for key, counter in counts.items():
        floors, votes = counter.most_common(1)[0]
        if votes >= 2 and votes >= sum(counter.values()) * 0.7:
            results[key] = (floors, timber[key] >= 0.9 * sum(counter.values()))
    return results


CONSTRUCTION = {"D": 1, "WOO": 1, "C": 2, "B": 3, "REI": 3, "A": 4, "STE": 4, "S": 5}
USE = {
    "SRES": 1,
    "MRES": 2,
    "COMR": 4,
    "COMO": 5,
    "IND": 6,
    "COMH": 7,
    "GOVT": 8,
    "COMM": 11,
}


def assessments(name):
    result = {}
    for key, year, stories, structure, use in rows(name):
        n = int(float(stories or 0) + 0.5)
        result[key] = (
            valid_year(year),
            n if 0 < n < 100 else 0,
            CONSTRUCTION.get(structure, 0),
            USE.get(use, 0),
        )
    return result


def footprints_to_parcels():
    assigned = [""] * COUNT
    for source, parcel in rows("keys"):
        i = int(source.split(".")[1]) - 1
        if parcel.startswith("SF"):
            assigned[i] = parcel[2:]
    return assigned


def candidate_floor_count(current, prior, permit, height):
    # Assessments can omit garages. Only prefer the larger permit count when it
    # clears both the repeat-observation threshold and a physical fit check.
    assessor = current or prior
    if (
        permit
        and 2.3 <= height / permit <= 5.0
        and (not assessor or height / assessor > 5.0 or height / assessor < 1.85)
    ):
        return permit, "completed_permits"
    for n, source in [(current, "assessor_2025"), (prior, "assessor_2010")]:
        if n and (height < 2.5 or 1.85 <= height / n <= 10.0):
            return n, source
    return 0, "unknown"


def compile_data():
    footprints, heights = load_footprints()
    original = footprints_to_parcels()
    print("Matching Planning parcels by footprint area", flush=True)
    land, coverage = match_land(footprints, original)
    towers = match_towers(footprints, heights)
    landmarks = landmark_surveys(footprints)
    districts = district_styles(footprints)
    style_survey = building_surveys()
    heritage = {
        key: ({"A": 1, "A*": 3}.get(status, 0), valid_year(year))
        for key, status, year in rows("heritage")
    }
    current, earlier = assessments("roll"), assessments("older")
    permits = building_permits()
    area = shp.area(footprints) * 88110 * 110990
    keys = [k or old for (k, _), old in zip(land, original)]
    largest = defaultdict(float)
    for key, a in zip(keys, area):
        if key:
            largest[key] = max(largest[key], a)
    date_source, floor_source, style_source, frame_source = (Counter() for _ in range(4))
    uses, styles, frames = Counter(), Counter(), Counter()
    values, joins = Counter(), Counter()
    stream = bytearray(RECORD.size * (COUNT + 1))
    empty = (0, 0, 0, 0)
    print("Resolving physical attributes and survey records", flush=True)
    for i, (key, apn, (landkey, use)) in enumerate(zip(keys, original, land)):
        h, sqm = float(heights[i]), float(area[i])
        if landkey:
            joins["planning_majority_overlap"] += 1
            if apn == landkey:
                joins["planning_and_original_parcel_agree"] += 1
        if apn in current or apn in earlier:
            joins["original_assessor_key"] += 1
        now = current.get(key, empty)
        old = earlier.get(apn, earlier.get(key, empty))
        # Do not transfer an unrelated neighbor's records onto a re-mapped lot.
        if apn and key != apn and apn in current and key in current:
            old = earlier.get(key, empty)
        if key in current or old != empty:
            joins["assessor_found"] += 1
        if now[0] > 2010 and 0 < old[0] <= 2010:
            # Survey predates redevelopment on this parcel. Keep the older structure.
            now = empty
        permit, timber = permits.get(key, (0, False))
        context, history_year = heritage.get(key, (0, 0))
        individual, historic_year = style_survey.get(key, (0, 0))
        if not use:
            use = now[3] or old[3]
        year, ys = 0, "unknown"
        for candidate, source in (
            (historic_year if now[0] in (0, 1900) else 0, "historic_survey"),
            (now[0], "assessor_2025"),
            (old[0], "assessor_2010"),
            (history_year, "planning_historic_status"),
        ):
            if candidate:
                year, ys = candidate, source
                break
        stories, fs = candidate_floor_count(now[1], old[1], permit, h)
        material = now[2] or old[2]
        ms = "assessor_2025" if now[2] else "assessor_2010" if old[2] else "unknown"
        if not material and timber and 2.3 <= h / permit <= 5 and h <= 19:
            material, ms = 1, "completed_permits"
        design, ds = individual, "individual_survey" if individual else "unknown"
        if i in landmarks:
            _, appearance, built = landmarks[i]
            if appearance:
                design, ds = appearance, "landmark_inventory"
            if built:
                year, ys = built, "landmark_inventory"
        if i in towers:
            _, t_year, t_floors, t_frame, design, _ = towers[i]
            if not (t_year >= 2010 and year > t_year):
                year, ys = t_year, "tower_inventory"
            if t_floors:
                stories, fs = t_floors, "tower_inventory"
            if t_frame:
                material, ms = t_frame, "tower_inventory"
            ds = "tower_inventory"
            context |= 8
        elif i + 1 in {9087, 62170, 168289}:
            # Sutro Tower antenna outlines pick up the surrounding parcel.
            context = stories = design = use = 0
            year, material = 1973, 4
            ys = ms = "site_history"
            fs = ds = "antenna"
        elif key and h < 4.4 and (sqm < 25 or (sqm < 55 and sqm < 0.54 * largest[key])):
            # A garage, shed, or small utility structure should not acquire the
            # date, stories or exterior of a much larger home on the same lot.
            context = 16
            year = stories = material = design = use = 0
            ys = fs = ds = ms = "minor_structure"
        elif not design and year and i in districts:
            for code, first, last in districts[i]:
                if first <= year <= last and (code != 7 or use == 6):
                    context |= 4
                    design, ds = code, "district_context"
                    break
        # Individual landmark sources and dates are cited in assessor.md.
        # Keep the official original date for the reconstructed exposition site.
        if i + 1 == 3:
            year, ys = 2000, "site_history"
        elif i + 1 == 986:
            year, design, context = 1915, 2, context & ~4
            ys = ds = "site_history"
        elif i + 1 == 6230:
            year, material, design, context = 1933, 3, 4, context & ~4
            ys = ms = ds = "site_history"
        date_source[ys] += 1
        floor_source[fs] += 1
        frame_source[ms] += 1
        style_source[ds] += 1
        uses[use] += 1
        styles[design] += 1
        frames[material] += 1
        for label, value in [
            ("year", year),
            ("stories", stories),
            ("construction", material),
            ("land_use", use),
            ("all_four", year and stories and material and use),
            ("design", design),
            ("historic", context & 1),
            ("article_10_or_11", context & 2),
            ("minor_structures", context & 16),
            ("any_physical_or_use", year or stories or material or use or design),
            ("any_render_hint", year or stories or material or use or design or context),
        ]:
            if value:
                values[label] += 1
        RECORD.pack_into(
            stream,
            RECORD.size * (i + 1),
            year,
            stories,
            use,
            material,
            design,
            context,
            int(coverage[i]),
        )
    stats = {
        "footprints": COUNT,
        "byte_stride": RECORD.size,
        "input_rows": {key: fetch_source(key)["count"] for key in SOURCES},
        "survey_rows_with_join_key": {area: len(survey(area)) for area in SURVEYS},
        "parcel_matches": joins,
        "attributes": values,
        "year_source": date_source,
        "story_count_source": floor_source,
        "construction_source": frame_source,
        "design_source": style_source,
        "land_use_codes": uses,
        "construction_codes": frames,
        "design_codes": styles,
        "sha256_uncompressed": hashlib.sha256(stream).hexdigest(),
    }
    stats["heightsById"] = {int(k) + 1: value[-1] for k, value in towers.items()}
    return stream, stats


def main():
    start = time.monotonic()
    CACHE.mkdir(parents=True, exist_ok=True)
    csv.field_size_limit(10000000)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(fetch_source, SOURCES))
        list(pool.map(survey, SURVEYS))
    stream, stats = compile_data()
    encoded = gzip.compress(stream, mtime=0)
    stats["compressed_bytes"] = len(encoded)
    assert gzip.decompress(encoded) == stream and not any(stream[:8])
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    if not OUTPUT.exists() or OUTPUT.read_bytes() != encoded:
        temporary = OUTPUT.with_suffix(".part")
        temporary.write_bytes(encoded)
        temporary.replace(OUTPUT)
    report = json.dumps(stats, indent=2, sort_keys=True) + "\n"
    file = HERE / "assessor-stats.json"
    if not file.exists() or file.read_text() != report:
        temp = file.with_suffix(".part")
        temp.write_text(report)
        temp.replace(file)
    print(stats["attributes"], f"Built in {time.monotonic()-start:.1f} seconds")


if __name__ == "__main__":
    main()
