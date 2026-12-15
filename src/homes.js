import { clamp, ground, mapFile, nearest, roadDist, sidewalkRise } from './city.js'
import { gx, gz, roofRise, stories } from './stock.js'
import { addressFor, addressesFor } from './addresses.js'
import { indexCuts } from './curbCuts.js'

const driveStarts = new Map()
let drives
export async function loadDriveways() {
  drives = new DataView(await mapFile('frontages'))
  if (drives.byteLength % 20) throw new Error('Invalid driveway records')
  indexCuts(drives)
  // Some DataSF IDs span several individual roof sections.
  driveStarts.clear()
  duplicates.clear()
  for (let i = 0; i < drives.byteLength; i += 20) {
    const id = drives.getInt32(i, true)
    if (driveStarts.has(id)) {
      const byOrigin = duplicates.get(id) || new Map()
      for (const k of [driveStarts.get(id), i])
        byOrigin.set(drives.getInt16(k + 4, true) * 65536 + drives.getInt16(k + 6, true), k)
      duplicates.set(id, byOrigin)
    }
    driveStarts.set(id, i)
  }
}
export function drivewayFor(b) {
  const at = driveStarts.get(b.id)
  if (at === undefined) return
  // The stream is not sorted. Only duplicate IDs need a second lookup.
  const x = b.x * 4,
    z = b.z * 4
  const i = duplicates.get(b.id)?.get(x * 65536 + z) ?? at
  const col = (n) => drives.getInt16(i + 4 + n * 2, true)
  if (x !== col(0) || z !== col(1)) return
  return {
    cx: col(2) * 0.25,
    cz: col(3) * 0.25,
    width: col(4) * 0.1,
    yaw: col(5) * 0.0001,
    x: col(6) * 0.25,
    z: col(7) * 0.25,
  }
}
const duplicates = new Map()

export const styles = ['Victorian', 'Edwardian', 'Marina', 'Mission', 'Sunset', 'Contemporary']
const doors = [
  '#3c5259',
  '#405e61',
  '#633a2b',
  '#643730',
  '#395468',
  '#663730',
  '#4b5846',
  '#29323a',
  '#8c4933',
  '#bb8b4b',
]
const trim = [
  '#fff4df',
  '#f4eedf',
  '#f5f1de',
  '#f4f5f0',
  '#d7dfdb',
  '#e4d9c8',
  '#fff6ea',
  '#ded2bd',
  '#f8f6ee',
  '#fff1e3',
]
function design(b, bay) {
  if (!b.design && b.year >= 1946 && b.year < 1975) {
    if (bay && b.year < 1956) return 'Marina'
    if (b.year >= 1961 && !bay) return 'Contemporary'
    return 'Sunset'
  }
  if (b.arch === 1) return 'Victorian'
  if (b.arch === 2 || b.arch === 6) return 'Edwardian'
  if (b.arch === 4) return 'Marina'
  if (b.arch === 3) return bay || (b.x < 0 && b.z < 0 && b.tint < 0.64) ? 'Marina' : 'Mission'
  if (b.year >= 1975 || b.design === 5) return 'Contemporary'
  if (b.year >= 1940 || b.x < -1800 || b.z > 3500) return 'Sunset'
  return bay ? 'Edwardian' : 'Contemporary'
}

// Resolve a continuous street elevation even when a bay interrupts the wall.
// Fold long, near-orthogonal party walls into the same angular average as the
// front. Quantization of shared narrow lots is less noisy along those edges.
function outline(b, angle) {
  const n = b.ends?.[0] ?? b.n
  const pts = []
  let du = 0,
    dv = 0
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const x = gx(b, i) - b.x,
      z = gz(b, i) - b.z,
      dx = gx(b, i) - gx(b, j),
      dz = gz(b, i) - gz(b, j)
    pts.push({ x, z, i })
    const a = 4 * (Math.atan2(dx, dz) - angle),
      len = Math.hypot(dx, dz)
    if (Math.cos(a) < 0.6 || len < 1) continue
    du += Math.sin(a) * len ** 1.45
    dv += Math.cos(a) * len ** 1.45
  }
  const yaw = angle + Math.atan2(du, dv) * 0.25,
    nx = Math.sin(yaw),
    nz = Math.cos(yaw)
  let face = -Infinity
  for (const p of pts) {
    p.u = p.x * nz - p.z * nx
    p.v = p.x * nx + p.z * nz
    face = Math.max(face, p.v)
  }
  const front = pts.filter((p) => p.v >= face - 2.45)
  const left = Math.min(...front.map((p) => p.u)),
    right = Math.max(...front.map((p) => p.u))
  const w = right - left
  if (w < 3.6 || w > 16.3) return null
  // Reject the point of a diagonal corner, and L-shaped rear additions.
  let span = 0
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = pts[i],
      t = pts[j]
    if (Math.min(a.v, t.v) < face - 2.45) continue
    if (Math.abs(a.v - t.v) < Math.abs(a.u - t.u) * 0.42) span += Math.abs(a.u - t.u)
  }
  if (span < w * 0.45) return null
  const mid = (left + right) / 2,
    x = b.x + nx * (face + 0.04) + nz * mid,
    z = b.z + nz * (face + 0.04) - nx * mid
  const rise = front.map((p) => roofRise(b, p.i)).sort((a, b) => a - b)
  const eave = b.y + b.h + rise[Math.floor(rise.length * 0.55)]
  const side = front.filter((p) => Math.min(p.u - left, right - p.u) < 0.32)
  const depth = clamp(face - Math.min(...side.map((p) => p.v)) + 0.13, 0.22, 2.54)
  return { x, z, yaw, nx, nz, w, eave, depth, bay: depth > 0.63 && front.length > 4 }
}

const profiles = new WeakMap()
export function homeFor(b) {
  if (
    !b ||
    b.special ||
    b.venue ||
    !b.n ||
    b.h < 3.35 ||
    b.h > 19.5 ||
    (b.use !== 1 && b.use !== 2 && b.use !== 0)
  )
    return null
  if (profiles.has(b)) return profiles.get(b)
  const h = estimate(b)
  profiles.set(b, h)
  return h
}
function estimate(b) {
  let address = addressFor(b, b.s, b.c) || addressFor(b)
  if (!address && !b.use) return null
  const cut = drivewayFor(b)
  // A curb cut on a side alley does not move the entrance away from
  // the addressed street. Keep it separate from a front garage.
  const aim = address ? Math.atan2(address.nx, address.nz) : b.yaw
  let driveway = cut && Math.cos(cut.yaw - aim) > 0.83 ? cut : null
  const wall = outline(b, driveway?.yaw ?? aim) || (address && outline(b, b.yaw))
  if (!wall) return null
  const { x, z, nx, nz, w, eave, bay } = wall
  if (driveway && (Math.cos(wall.yaw - cut.yaw) < 0.8 || (cut.cx - x) * nx + (cut.cz - z) * nz < 0.5))
    driveway = null
  if (address && address.nx * nx + address.nz * nz < 0.65) address = addressFor(b, nx, nz)
  const gap = roadDist(x, z)
  if (gap < 0.33 || gap > 27) return null
  const y = ground(x, z) + sidewalkRise(x, z) + 0.052
  const height = eave - y
  if (height < 2.84 || height > 19.7) return null
  const style = design(b, bay)
  let floors = stories(b)
  if (height / floors > 4.25 || height / floors < 2.28)
    floors = Math.round(height / (b.year && b.year < 1920 ? 3.42 : 3.04))
  floors = clamp(floors, 1, 6)
  const offset = driveway ? (driveway.x - x) * nz - (driveway.z - z) * nx : 0
  const entry = (b.tint * 23) % 1 > 0.5 ? 'left' : 'right'
  const garage = driveway && Math.abs(offset) < w * 0.5 + 0.7 ? (offset < 0 ? 'left' : 'right') : 'none'
  const numbers = address
    ? [
        ...new Set(
          addressesFor(b)
            .filter((a) => a.street === address.street)
            .map((a) => a.number),
        ),
      ].sort((a, b) => parseInt(a) - parseInt(b))
    : []
  return {
    ...wall,
    b,
    height,
    y,
    gap,
    address,
    numbers,
    driveway,
    garage,
    entry,
    style,
    floors,
    trim: trim[Math.floor(((b.tint * 11) % 1) * trim.length)],
    door: doors[Math.floor(((b.tint * 37) % 1) * doors.length)],
  }
}

// Wide apartment blocks and mixed-use corners can have abrupt changes in
// roof height or direction. Keep the original architecture until the player
// registers a photo, then fit it to the selected run of wall only.
export function apartmentFace(b, label) {
  if (!b?.n || b.special || b.venue || b.h < 2.9 || b.h > 58 || ![0, 1, 2, 3].includes(b.use)) return
  const address =
    (typeof label === 'number' ? addressesFor(b)[label] : label && addressFor(b, label)) ||
    addressFor(b, b.s, b.c) ||
    addressFor(b)
  if (!address) return
  const n = b.ends?.[0] ?? b.n
  let best = Infinity,
    face
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const x0 = gx(b, j),
      z0 = gz(b, j),
      dx = gx(b, i) - x0,
      dz = gz(b, i) - z0
    const w = Math.hypot(dx, dz)
    if (w < 3.1 || w > 65) continue
    const nx = dz / w,
      nz = -dx / w
    const cos = nx * address.nx + nz * address.nz
    if (cos < 0.67) continue
    const x = x0 + 0.5 * dx + nx * 0.04,
      z = z0 + 0.5 * dz + nz * 0.04
    const gap = roadDist(x, z)
    if (gap < 0.5 || gap > 32) continue
    const y = ground(x, z) + sidewalkRise(x, z) + 0.04
    const height = b.y + b.h + Math.min(roofRise(b, i), roofRise(b, j)) - y
    if (height < 2.8 || height > w * 5 || w > height * 6) continue
    const score = Math.hypot(x - address.roadX, z - address.roadZ) - 0.46 * w + 13 * (1 - cos)
    if (score >= best) continue
    best = score
    face = {
      b,
      x,
      z,
      y,
      gap,
      nx,
      nz,
      w,
      height,
      yaw: Math.atan2(nx, nz),
      address,
      face: addressesFor(b).indexOf(address),
      photoOnly: true,
    }
  }
  return face
}

export function streetPose(h, aspect, offset = -0.12, scale = 1) {
  const { x, z, nx, nz, w, height, y } = h
  const road = nearest(x + nx * h.gap, z + nz * h.gap)
  const across = h.gap + road.road.width * 0.74
  const d = clamp(across + (h.photoOnly ? road.road.width * 0.2 : 0), 9.5, 32) * scale
  const turn = clamp(w, 6, 11) * offset
  const px = x + nx * d + nz * turn,
    pz = z + nz * d - nx * turn
  const py = ground(px, pz) + 1.82
  const top = Math.atan2(y + height + 1.54 - py, d)
  const base = Math.atan2(y - 1.24 - py, d)
  const fov = clamp(
    (Math.max((top - base) * 1.15, 2 * Math.atan((w * 0.7 + 1.56) / (d * aspect))) * 180) / Math.PI,
    35,
    87,
  )
  return { x: px, y: py, z: pz, yaw: Math.atan2(px - x, pz - z), pitch: (top + base) / 2, fov }
}
