"""Reduce the Northern California extract to open architectural observations for SF."""

from survey import ROOT, geo
from collections import Counter
import json
import osmium as osm

# Retain only public building details. Way IDs are negative to separate them
# from DataSF IDs. No personal information is used to generate the buildings.
FIELDS = set(
    "height min_height building:levels building:material building:colour building:color roof:material roof:shape roof:height roof:colour roof:color roof:orientation roof:levels building:architecture architecture architect:style building:use start_date historic name".split()
)


def main():
    output = ROOT / "osm_buildings.jsonl"
    types = Counter()
    with output.open("w") as out:
        reader = (
            osm.FileProcessor(ROOT / "norcal.osm.pbf")
            .with_locations("sparse_mem_array")
            .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
            .with_filter(osm.filter.KeyFilter("building", "building:part"))
        )
        for way in reader:
            nodes = way.nodes
            if len(nodes) < 4 or not way.is_closed() or not nodes[0].location.valid():
                continue
            x, z = geo(nodes[0].lon, nodes[0].lat)
            if not (-6900 < x < 7790 and -8150 < z < 6260):
                continue
            if x > 5350 and z > -4500 or -2250 < x < 600 and z < -6190:
                continue
            tags = way.tags
            kind = tags.get("building")
            part = not kind
            if part:
                kind = tags.get("building:part")
            if (
                kind
                in (
                    "no",
                    "roof",
                    "ruins",
                    "construction",
                    "demolished",
                    "proposed",
                    "destroyed",
                    "collapsed",
                    "bridge",
                    "abandoned",
                    "container",
                )
                or tags.get("location") == "underground"
                or tags.get("tunnel")
            ):
                continue
            props = {t.k: t.v for t in tags if t.k in FIELDS}
            shape = [tuple(round(v, 2) for v in geo(p.lon, p.lat)) for p in nodes if p.location.valid()]
            shape = shape[:-1]
            if len(shape) < 3:
                continue
            out.write(json.dumps([-way.id, kind, int(part), props, shape], separators=(",", ":")) + "\n")
            types[kind] += 1
    print(sum(types.values()), types.most_common(30))


if __name__ == "__main__":
    main()
