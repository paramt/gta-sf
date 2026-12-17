// BSF3 packed survey. Vertex coordinates are local decimeters relative to
// quarter-meter origins. DataSF and OSM identifiers occupy disjoint ranges.
import { footprints, assessor, buildingNames, units, ground, clamp } from './city.js'
import inventory from '../tools/geo/assessor-stats.json' with { type: 'json' }
import { monuments } from './icons.js'

export const signatureSites = [
  [7662, 'Sing Chong Building', 30.7],
  [4867, 'Sing Fat Building', 29.4],
  [2205, "Old Saint Mary's Cathedral", 35.2],
  [1265, 'Saints Peter and Paul Church', 58.22],
  [46496, 'Sentinel Building', 32.82],
  [687, 'Transamerica Pyramid', 260],
  [548, 'Salesforce Tower', 326],
  [6230, 'Coit Tower', 64],
  [41, 'San Francisco City Hall', 94],
  [58, 'Ferry Building', 75],
  [986, 'Palace of Fine Arts', 48],
  [3, 'Oracle Park', 43],
  [62170, 'Sutro Tower', 298],
  [9087, 'Sutro Tower', 298],
  [168289, 'Sutro Tower', 298],
  [15555, 'Dutch Windmill', 23],
  [-128245373, 'Alcatraz Cellhouse', 16],
  [-99202294, 'Alcatraz Island Lighthouse', 26],
]
const replacements = new Map(signatureSites.map(([id, name, height]) => [id, { name, height }]))
for (const m of monuments) for (const id of m.ids) replacements.set(id, m)

export const knownPlaces = []
function era(year, use, material, h) {
  if (h > 38 && year >= 1963) return material === 3 ? 17 : 16
  if (material === 4 && h > 18 && year >= 1960) return 16
  if (use === 6) return 7
  if (year && year < 1906) return 1
  if (year && year < 1920) return 2
  if (year && year < 1946) return use === 1 || use === 2 ? 3 : 4
  if (material === 2) return 21
  if (material === 1 && year && year < 1950) return 6
  return 5
}
export function readStock(visit) {
  const f = footprints,
    tax = assessor
  if (f.getUint32(0) !== 0x42534633) throw new Error('Recompile the SF building stream with Blender')
  const count = f.getUint32(4, true)
  let at = 8
  const names = new Set()
  knownPlaces.length = 0
  for (const m of monuments) {
    knownPlaces.push(m)
    names.add(m.name)
  }
  for (let i = 0; i < count; i++) {
    const id = f.getInt32(at, true)
    const x = f.getInt16(at + 4, true) * 0.25,
      z = f.getInt16(at + 6, true) * 0.25
    const measured = f.getUint16(at + 8, true) * 0.1,
      style = f.getUint8(at + 10)
    const yaw = f.getInt16(at + 11, true) * 0.0001
    const w = f.getUint16(at + 13, true) * 0.05,
      d = f.getUint16(at + 15, true) * 0.05
    const way = f.getInt32(at + 17, true)
    const parcel = id > 0 ? id * 8 : 0
    const year = tax.getUint16(parcel, true)
    const levels = f.getUint8(at + 21) || tax.getUint8(parcel + 2)
    const material = f.getUint8(at + 22) || tax.getUint8(parcel + 4)
    const historic = tax.getUint8(parcel + 6)
    const use = f.getUint8(at + 23) || (historic & 16 ? 13 : tax.getUint8(parcel + 3))
    const paint = f.getUint16(at + 24, true),
      roofColor = f.getUint16(at + 26, true)
    const design = tax.getUint8(parcel + 5)
    const special = replacements.get(id) || replacements.get(way)
    const tower = inventory.heightsById[id]
    const h = special?.height || tower || measured
    const arch = design || era(year, use, material, h)
    const record = f.getUint8(at + 28),
      holes = f.getUint8(at + 29)
    const n = f.getUint16(at + 30, true),
      nv = f.getUint16(at + 32, true),
      nt = f.getUint16(at + 34, true)
    at += 36
    let ends = null
    if (holes) {
      ends = [n]
      let last = n
      for (let j = holes - 1; j >= 0; j--) {
        last -= f.getUint16(at + j * 2, true)
        ends.unshift(last)
      }
      at += holes * 2
    }
    const offset = at
    const relief = record & 128 ? offset + nv * 4 : 0
    const tri = offset + nv * 4 + (relief ? nv : 0)
    at = tri + nt * 3 * (nv > 256 ? 2 : 1)
    const name = special?.name || buildingNames[id]
    const boxes = special ? undefined : units.get(id)?.find((unit) => unit.x === x && unit.z === z)?.boxes
    const b = {
      ordinal: i,
      boxes,
      id,
      way,
      name,
      x,
      z,
      h,
      w,
      d,
      n,
      nv,
      nt,
      ends,
      offset,
      relief,
      tri,
      style,
      year,
      design,
      arch,
      levels,
      surveySource: record & 127,
      source: tower && !special ? 4 : record & 127,
      material,
      use,
      paint,
      roofColor,
      historic,
      special,
      yaw,
      s: Math.sin(yaw),
      c: Math.cos(yaw),
      y: Math.max(1.07, ground(x, z)),
      r: Math.sqrt(w * w + d * d) * 2 + 0.13,
      tint: (Math.imul(id, 2654435761) >>> 0) / 4294967296,
    }
    if (id === 7164 || id === 8475) gateSetback(b)
    if (id === 664) separateFootbridge(b)
    if (id === 113 || id === 429 || id === 334) shipyardWall(b)
    if (name && !names.has(name)) {
      knownPlaces.push(b)
      names.add(name)
    }
    visit(b)
  }
  if (at !== f.byteLength) throw new Error('Building stream size mismatch')
}

// The old roof surveys include annexes across 21st, 22nd and Georgia.
// Trim the mesh, map and collision rings to the newer OSM wall lines
// (257341252, 257340314 and 274340718). Keep the packed data intact.
function shipyardWall(b) {
  const vertices = new Float64Array(b.nv * 2)
  for (let i = 0; i < b.nv; i++) {
    const x = gx(b, i),
      z = gz(b, i)
    if (b.id === 334) {
      vertices[i * 2] = Math.max(x, (z < 948 ? 4858.61 : 4845.2) + (z - 954.05) * 0.076)
      vertices[i * 2 + 1] = z
      continue
    }
    const south = b.id === 113 ? 730.39 + (4949.46 - x) * 0.084 : 614.14 + (4726.26 - x) * 0.084
    vertices[i * 2] = x
    vertices[i * 2 + 1] = Math.min(z, south)
  }
  b.court = vertices
}

// In the height survey the pedestrian bridge across Kearny shares the
// hotel's footprint. Raising it to the hotel's full height cuts both the
// roadway and Portsmouth Square in two. Keep the roof triangulation intact
// by returning the bridge vertices to the two jambs of the western wall.
function separateFootbridge(b) {
  const vertices = new Float64Array(b.nv * 2)
  for (let i = 0; i < b.nv; i++) {
    const j = i > 20 && i < 28 ? (i < 25 ? 20 : 28) : i
    vertices[2 * i] = gx(b, j)
    vertices[2 * i + 1] = gz(b, j)
  }
  b.court = vertices
}

// The simplified Grant centerline leaves just 0.81 m of sidewalk by the
// eastern pedestrian portal. Ease both fronts back to 8.9 m from its axis,
// keeping the rear lot lines and scaling the triangulated roofs with the walls.
// The source survey stays intact across loads.
function gateSetback(b) {
  const depth = b.id === 7164 ? 4.1 : 2.53
  const vertices = new Float64Array(b.nv * 2)
  for (let i = 0; i < b.nv; i++) {
    const x = gx(b, i)
    const z = gz(b, i)
    const t = 0.5 + ((x - b.x) * b.s + (z - b.z) * b.c) / (2 * b.d)
    vertices[i * 2] = x - t * b.s * depth
    vertices[i * 2 + 1] = z - t * b.c * depth
  }
  b.court = vertices
  b.x -= (b.s * depth) / 2
  b.z -= (b.c * depth) / 2
  b.d -= depth / 2
  b.y = ground(b.x, b.z)
}

export function gx(b, i) {
  if (b.court) return b.court[i * 2]
  return b.x + footprints.getInt16(b.offset + 4 * i, true) * 0.1
}
export function gz(b, i) {
  if (b.court) return b.court[i * 2 + 1]
  return b.z + footprints.getInt16(b.offset + 4 * i + 2, true) * 0.1
}
export function roofRise(b, i) {
  if (!b.relief) return 0
  const relative = footprints.getInt8(b.relief + i)
  // The same rise is now represented by a hard-edged surveyed volume.
  // Avoid showing both the smooth interpolation and the enclosure.
  if (b.boxes && relative > 8) {
    const u = footprints.getInt16(b.offset + 4 * i, true),
      v = footprints.getInt16(b.offset + 4 * i + 2, true)
    for (const [x, z, w, d] of b.boxes) {
      const a = u - x,
        c = v - z
      if (Math.abs(a * b.c - c * b.s) < w * 0.5 + 12 && Math.abs(a * b.s + c * b.c) < d * 0.5 + 12)
        return 0.09
    }
  }
  return relative * 0.1
}
export function stories(b) {
  const { h, levels } = b
  if (levels && h / levels >= 2.14 && h / levels < (b.use === 6 ? 7.1 : 4.84)) return levels
  return Math.max(1, Math.round((h - 0.28) / (b.use === 6 ? 5.6 : h > 30 ? 3.69 : 3.22)))
}
export function shopping(b) {
  return b.use === 3 || b.use === 4 || b.use === 11 || b.use === 7 || (b.use === 5 && b.h > 17)
}
export function bayCount(b, len) {
  const width =
    b.use === 6
      ? 4.05
      : b.arch === 16
        ? 1.68
        : b.arch === 1 || b.arch === 2
          ? 2.52
          : b.arch === 5 && b.use === 1
            ? 2.97
            : 2.29
  return clamp(Math.round(len / width), 1, 110)
}
