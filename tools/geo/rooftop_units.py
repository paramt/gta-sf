"""Find elevated rectangular roof features in the 3DEP controls.
The spectral signature is not sufficient to identify the equipment. We
estimate positions and dimensions, then fit Blender screens and enclosures.
"""

import json
import math
import numpy as np
from scipy import ndimage
from shapely import Polygon
from survey import ROOT, compressed


def structures(row):
    ident, x, z, h, _, angle, _, _, _, rings, _, offsets, controls = row
    if h < 147 or len(controls) < 16 or not offsets:
        return []
    values = np.asarray(controls)
    # Only split a raised mass from a dominant, relatively level roof.
    if (abs(values[:, 2]) < 11).mean() < 0.39:
        return []
    spacing = 20
    px, pz, heights = values.T
    ix = (px - px.min()) // spacing
    iz = (pz - pz.min()) // spacing
    if ix.max() * iz.max() > 52000:
        return []
    peak = heights >= 14
    if np.count_nonzero(peak) < 4:
        return []
    field = np.zeros((iz.max() + 1, ix.max() + 1), np.uint8)
    field[iz[peak], ix[peak]] = 1
    labels, _ = ndimage.label(field, structure=np.ones((3, 3)))
    ids = labels[iz, ix]
    boundary = Polygon(rings[0], rings[1:])
    result = []
    for k, count in enumerate(np.bincount(ids)):
        if not k or count < 4:
            continue
        samples = values[ids == k]
        mx, mz = samples[:, :2].mean(axis=0)
        if np.std(samples[:, 2]) > 33:
            continue
        yaw = angle / 10000
        s, c = math.sin(yaw), math.cos(yaw)
        rotation = np.array([[c, s], [-s, c]])
        bbox = (samples[:, :2] - [mx, mz]) @ rotation
        dims = bbox.max(axis=0) - bbox.min(axis=0) + 13
        if (count * spacing**2) / np.prod(dims) < 0.45:
            continue
        center = (bbox.max(axis=0) + bbox.min(axis=0)) * 0.5 @ rotation.T + [mx, mz]
        scale = 1
        while scale > 0.58:
            corners = (
                np.array([[1, 1], [-1, 1], [-1, -1], [1, -1]]) * dims * 0.5 * scale @ rotation.T + center
            )
            poly = Polygon(corners)
            if boundary.contains(poly):
                break
            scale -= 0.1
        if scale < 0.59:
            continue
        width, depth = dims * scale
        if min(width, depth) < 10:
            continue
        height = round(np.percentile(samples[:, 2], 72))
        result.append([round(center[0]), round(center[1]), round(width), round(depth), height])
    return sorted(result, key=lambda p: -p[2] * p[3])[:9]


if __name__ == "__main__":
    units = []
    for part in range(4):
        with open(ROOT / ("roof-%02d.jsonl" % part)) as stream:
            for line in stream:
                row = json.loads(line)
                boxes = structures(row)
                if boxes:
                    units.append([*row[:3], boxes])
    print(len(units), "roofs", sum(len(u[-1]) for u in units), "elevated features")
    compressed("penthouses", json.dumps(units, separators=(",", ":")).encode())
