// Building ID, outward bearing in degrees, shop keys from right to left as
// seen from across the street. Explicit keys keep coverage, music and search
// stable if a new tenant is fitted on a different wall.
import { gx, gz } from './stock.js'
import { roadDist, trees, clamp } from './city.js'
import { columbus, columbusExtras } from './northColumbus.js'
import { squareShops, squareExtras } from './northSquareShops.js'
import { grantShops, grantExtras } from './northGrantShops.js'
import { eastExtras } from './northBroadwayEast.js'
import { broadway, broadwayExtras } from './northBroadway.js'

const directory = { ...columbus, ...squareShops, ...grantShops, ...broadway }
const runs = [
  [64234, 139, 0],
  [13835, 139, 1, 2],
  [18675, 139, 3, 4],
  [22442, 139, 5],
  [2575, 139, 6],
  [3946, 139, 7],
  [13801, 139, 8],
  [46128, 139, 9],
  [152455, 139, 10],
  [2980, 139, 11, 12, 13, 14, 15, 16],
  [1781, 139, 17, 18, 19, 20, 21, 22],
  [14387, 139, 23],
  [31070, 139, 24],
  [23124, 139, 25, 26, 27],
  [3260, 139, 28, 29],
  [149085, 139, 30],
  [126731, 139, 31],
  [50863, 139, 32],
  [35263, 139, 33, 34],
  [4098, 139, 35, 36, 37],
  [129505, 139, 38],
  [11381, -41, 39, 40],
  [70185, -41, 41],
  [76328, -41, 42],
  [7782, -41, 43, 44],
  [41871, -41, 45],
  [13687, -41, 46, 47, 48],
  [2992, -41, 49, 50, 51],
  [17254, -41, 52, 53],
  [34858, -41, 54],
  [6749, -41, 55, 56],
  [7619, -41, 57, 58, 59, 60],
  [3161, -41, 61, 62, 63, 64, 65],
  [122169, -41, 66],
  [11372, -41, 67],
  [3640, -41, 68, 69, 70],
  [6396, -41, 71, 72, 73],
  [5514, 9, 74],
  [18675, 9, 75, 76],
  [22682, 9, 77],
  [25797, 9, 78],
  [15061, -171, 79],
  [11332, -171, 80, 81],
  [3946, -171, 82, 83, 84, 85],
  [70185, -171, 86],
  [4581, -171, 87, 88, 89, 90],
  [6131, 9, 91, 92],
  [6131, -81, 93, 94],
  [6847, 9, 95],
  [19799, -171, 96, 97],
  [7333, 9, 98, 99, 100],
  [23034, -171, 101],
  [10935, -171, 102],
  [28639, -171, 103],
  [22682, 99, 104, 105],
  [5946, -81, 106],
  [138798, -81, 107],
  [18849, -81, 108],
  [7782, 99, 109],
  [41871, 99, 110],
  [13687, 99, 111, 112],
  [14868, -81, 113],
  [5619, 99, 114, 115],
  [5619, -171, 116, 117],
  [8445, 99, 118, 119],
  [99017, -81, 120],
  [122919, -171, 121],
  [6787, 9, 122],
  [2980, 9, 123, 124, 125, 126],
  [13890, 9, 127, 128],
  [9733, 9, 129, 130],
  [2992, -171, 131, 132],
  [15968, -171, 133],
  [4170, 9, 134, 135],
  [5585, 9, 136, 137],
  [9236, -171, 138, 139],
  [17470, 99, 140],
  [131335, 99, 141],
  [7333, 99, 142, 143],
  [11443, -81, 144, 145],
  [42002, 99, 146],
  [4170, -81, 147, 148, 149, 150],
  [30905, 99, 151],
  [26304, 99, 152],
  [7619, 99, 153, 154, 155],
  [7619, -171, 156, 157, 158],
  [19380, -81, 159],
  [139480, -81, 160],
  [3555, 9, 161],
  [7932, 9, 162],
  [3260, 9, 182, 163, 164],
  [16696, 9, 165],
  [1982, -171, 166, 183, 167, 168, 169],
  [12954, -171, 170],
  [122169, -171, 171],
  [11372, -171, 172],
  [10015, -171, 173, 174],
  [7387, 9, 175, 176],
]
const extraFaces = new Map()
for (const front of [...broadwayExtras, ...eastExtras, ...grantExtras, ...squareExtras, ...columbusExtras]) {
  const { id, bearing } = front
  const key = id + '/' + bearing
  if (!extraFaces.has(key)) extraFaces.set(key, [id, bearing])
  const run = extraFaces.get(key)
  const slot = key + '/' + (run.length - 2)
  directory[slot] = front
  run.push(slot)
}
runs.push(...extraFaces.values())

const corners = [
  [2980, 2700.56, -3837.72, 82, 4.0, 177],
  [13687, 2715.34, -3857.76, 32, 4.12, 178],
  [70185, 2649.81, -3914, -98, 3.91, 179],
  [7619, 2855.02, -3734.96, -106, 3.6, 180],
  // Clear the shallow bay in the middle of Vesuvio’s brick frontage.
  [133522, 2964.195, -3608.724, 139, 6.64, 181],
]
export { directory }
const cache = new WeakMap()
export function retailSites(lots) {
  if (cache.has(lots)) return cache.get(lots)
  const byId = new Map()
  for (const b of lots.all)
    if (b.x > 2160 && b.x < 3300 && b.z < -3400 && b.z > -4380 && !b.special && !b.venue) byId.set(b.id, b)
  const sites = []
  function add(b, x, z, nx, nz, width, slot, corner = false) {
    const front = directory[slot]
    if (!front) return
    // William Saroyan Place has no road centre line in the street data.
    const setback = b.id === 44604 && nz > 0 ? 2.06 : roadDist(x, z)
    if (setback < -0.25 || setback > 9.5) return
    const { title: name, blade, display: trade, flag, tables } = front
    const scene = { neon: front.ink, cloth: front.base, ...front }
    const shape =
      front.shape ||
      ([121, 153, 65, 181].includes(slot)
        ? 'square'
        : [96, 152, 70, 53, 90].includes(slot) || b.id === 112244
          ? 'panel'
          : 'tower')
    const features = (flag ? 'F' : '') + (tables ? 'T' : '') + (front.umbrellas ? 'U' : '')
    const columns = clamp(front.bays || Math.round(width / 1.86), 2, Math.max(2, Math.floor(width / 0.86)))
    const door =
      front.door === -1 ? -1 : clamp(front.door ?? (corner ? 1 : Math.floor(columns / 2)), 0, columns - 1)
    const bay = (width - 0.288) / columns
    const doorU = door < 0 ? null : (door + 0.5 - columns / 2) * bay
    sites.push({
      b,
      x,
      z,
      nx,
      nz,
      width,
      columns,
      door,
      bay,
      doorU,
      setback: Math.max(0.67, setback),
      slot,
      front: scene,
      shape,
      name,
      blade,
      trade,
      features,
      corner,
    })
  }
  for (const [id, bearing, ...shops] of runs) {
    const b = byId.get(id)
    if (!b) continue
    const nx = Math.sin((bearing * Math.PI) / 180),
      nz = Math.cos((bearing * Math.PI) / 180)
    const n = b.ends?.[0] ?? b.n
    const faces = []
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const x = gx(b, i),
        z = gz(b, i)
      const dx = gx(b, j) - x,
        dz = gz(b, j) - z
      const width = dz * nx - dx * nz
      if (width < 0.5 || width < Math.hypot(dx, dz) * 0.95) continue
      const u = x * nz - z * nx
      faces.push({ u, left: u - width, depth: nx * x + nz * z, last: nx * (x + dx) + nz * (z + dz) })
    }
    if (!faces.length) continue
    const front = Math.max(...faces.flatMap((a) => [a.depth, a.last]))
    const visible = faces.filter((a) => Math.max(a.depth, a.last) > front - 1.6)
    const left = Math.min(...visible.map((a) => a.left))
    let right = Math.max(...visible.map((a) => a.u))
    const total = right - left
    const units = shops.reduce((a, i) => a + (directory[i]?.share || 1), 0)
    for (const slot of shops) {
      const width = (total * (directory[slot]?.share || 1)) / units
      const u = right - width / 2
      right -= width
      if (width < 3.42) continue
      add(b, u * nz + front * nx, front * nz - u * nx, nx, nz, width, slot)
    }
  }
  for (const [id, x, z, bearing, width, slot] of corners) {
    const b = byId.get(id)
    if (b)
      add(
        b,
        x,
        z,
        Math.sin((bearing * Math.PI) / 180),
        Math.cos((bearing * Math.PI) / 180),
        width,
        slot,
        true,
      )
  }
  // A few of the surveyed street trees stand right against the buildings.
  // Preserve the trunks and leave breaks between canopies and tables.
  const treesNearby = []
  for (let i = 0; i < trees.length; i += 3) {
    const x = trees[i] / 4,
      z = trees[i + 1] / 4
    if (x > 2350 && x < 3130 && z < -3460 && z > -4150) treesNearby.push({ x, z })
  }
  for (const site of sites) {
    const { x, z, nx, nz, width } = site
    site.trunks = []
    for (const tree of treesNearby) {
      const dx = tree.x - x,
        dz = tree.z - z
      if (Math.abs(dx) > width * 0.5 + 5 || Math.abs(dz) > width * 0.5 + 5) continue
      const u = dx * nz - dz * nx,
        v = dx * nx + dz * nz
      if (Math.abs(u) < width * 0.5 + 1.2 && v > -0.22 && v < 4.55) site.trunks.push({ u, v })
    }
  }
  cache.set(lots, sites)
  return sites
}
