// In-game aerial and street views from the building inspector. Prefer a view
// from across the street and lift the camera only when another roof blocks it.
import { ground, roadDist, clamp, trees, crowns, nearest, sidewalkRise } from './city.js'
import { curbCuts, inDriveway } from './curbCuts.js'
import { homeFor, streetPose, apartmentFace } from './homes.js'
import { addressFor } from './addresses.js'
import { contactVector, gx, gz } from './districts.js'

const overlooks = {
  'Painted Ladies': [575, 80, -1230, 633, 70, -1247, 32],
  'Transamerica Pyramid': [2750, 262, -3750, 3370, 133, -3040, 37],
  'Salesforce Tower': [4640, 305, -2377, 3730, 135, -2710, 35],
  'Grace Cathedral': [2460, 149, -2945, 2334, 119, -2980, 42],
  'Golden Gate': [-2740, 144, -5170, -3446, 98, -6070, 45],
  'Coit Tower': [3154, 138, -4260, 3012, 116, -4151, 39],
}
// Try adjacent positions on the far lane when a street tree obscures the
// middle of the facade. Test only when entering photo mode, never per frame.
const treeViews = new WeakMap()
function occlusion(h) {
  if (treeViews.has(h)) return treeViews.get(h)
  const trunks = []
  for (const points of [trees, crowns]) {
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i] * 0.25 - h.x,
        z = points[i + 1] * 0.25 - h.z
      if (Math.abs(x) > 31 || Math.abs(z) > 31) continue
      const u = x * h.nz - z * h.nx,
        v = x * h.nx + z * h.nz
      if (v > 0 && Math.abs(u) < 12) trunks.push([u, v])
    }
  }
  const entrance = (h.garage === 'left' || (h.garage === 'none' && h.entry === 'right') ? 1 : -1) * h.w * 0.27
  const score = (pose) => {
    const x = pose.x - h.x,
      z = pose.z - h.z
    const u = x * h.nz - z * h.nx,
      v = x * h.nx + z * h.nz
    if (v < 0.1) return Infinity
    let cost = 0
    for (const [a, b] of trunks) {
      if (b > v + 1) continue
      cost += Math.max(0, 2.88 - Math.abs(a - (u * b) / v)) ** 2
      cost += Math.max(0, 1.6 - Math.abs(a - entrance - ((u - entrance) * b) / v)) ** 2
    }
    return cost
  }
  treeViews.set(h, score)
  return score
}
function curbCamera(lots, h, aspect) {
  const blocked = occlusion(h)
  let result,
    best = Infinity
  for (const scale of [1, 0.82, 0.62]) {
    for (const offset of [-0.12, 0.12, -0.43, 0.43, -0.79, 0.79]) {
      const pose = streetPose(h, aspect, offset, scale)
      const x = pose.x - h.x,
        z = pose.z - h.z
      let cost = (1 - scale) * 5 + Math.abs(offset) + blocked(pose)
      if (cost >= best) continue
      for (let f = 1; f > 0.08; f -= 0.09) {
        const px = h.x + x * f,
          pz = h.z + z * f
        if (lots.blocks(px, pz)?.some((b) => b !== h.b && contactVector(b, px, pz, 0.52))) {
          cost += 1000
          break
        }
      }
      if (cost < best) {
        best = cost
        result = pose
      }
    }
  }
  return best < 1000 ? result : null
}
// Pick a walkable point on the opposite sidewalk. A lateral offset keeps the
// player's own car out of the view and clear of mapped curb openings.
export function walkingView(lots, h) {
  const { x, z, nx, nz, address } = h
  const allowed = (r) => r.p.main && !r.bridge && r.fromY === undefined && !r.kind.startsWith('motorway')
  const named = address && nearest(x, z, (r) => allowed(r) && r.name === address.street)
  const edge = named && named.d < 45 ? named : nearest(x, z, allowed)
  if (!edge || edge.d > 52) return
  const { road: r, t } = edge,
    { dx, dz, len, width } = r
  const side = Math.sign(dx * nz - dz * nx)
  const point = (s, d) => ({ x: r.p.x + dx * s - dz * d * side, z: r.p.z + dz * s + dx * d * side })
  const cuts = curbCuts(r, side)
  const blocked = occlusion(h)
  let placement,
    best = Infinity
  for (const offset of [0, 1.9, -1.9, 3.7, -3.7, 5, -5, 7, -7]) {
    if (t + offset < 0 || t + offset > len) continue
    const p = point(t + offset, width * 0.5 + 1.83)
    const cost = blocked(p) + Math.abs(offset) * 0.12
    if (cost >= best || roadDist(p.x, p.z) < 0.5 || !sidewalkRise(p.x, p.z)) continue
    if (lots.blocks(p.x, p.z)?.some((b) => contactVector(b, p.x, p.z, 0.69))) continue
    const yaw = Math.atan2(p.x - x, p.z - z)
    const tilt = Math.atan2(h.y + h.height * 0.46 - ground(p.x, p.z) - 1.8, Math.hypot(p.x - x, p.z - z))
    best = cost
    placement = { p, yaw, pitch: clamp(-tilt - 0.055, -0.27, 0.45), offset }
  }
  if (!placement) return
  let car
  for (const offset of [5.5, -5.5, 8.3, -8.3, 12, -12, 17, -17]) {
    if (Math.abs(offset - placement.offset) < 5) continue
    const along = t + offset
    if (along < 5 || along > len - 5 || inDriveway(cuts, along, 2.5)) continue
    car = point(along, width * 0.5 - 1.38)
    break
  }
  const dir = r.oneway ? 1 : side
  const spot = {
    ...(car || point(clamp(t + (placement.offset > 0 ? -7 : 7), 0, len), width * 0.22)),
    angle: Math.atan2(-dx * dir, -dz * dir),
  }
  return { ...placement, spot }
}
export function sightline(lots, target, name, aspect) {
  function view(x, y, z, tx, ty, tz, fov) {
    return {
      x,
      y,
      z,
      name,
      yaw: Math.atan2(x - tx, z - tz),
      pitch: Math.atan2(ty - y, Math.hypot(x - tx, z - tz)),
      fov: clamp(fov * Math.max(1, 1.37 / aspect), 24, 82),
    }
  }
  const pose = overlooks[name]
  if (pose) return view(...pose)
  const { x, z } = target
  const y = ground(x, z)
  if (!target.n) return view(x - 78, y + 104, z + 86, x, y + 2, z, 48)
  const b = target
  const home = homeFor(b) || apartmentFace(b, name)
  if (home) {
    const pose = curbCamera(lots, home, aspect)
    if (pose) return { ...pose, name: addressFor(b, name)?.label || home.address?.label || name, home }
  }
  const h = b.h
  const tallest = h > 43
  const ty = y + h * (tallest ? 0.56 : 0.54)
  let best = -Infinity,
    chosen
  for (let j = 0; j < 24; j++) {
    const yaw = b.yaw + (j * Math.PI) / 12
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw)
    let front = 0,
      span = 0
    for (let i = 0; i < (b.ends?.[0] || b.n); i++) {
      const u = gx(b, i) - x,
        v = gz(b, i) - z
      front = Math.max(front, u * dx + v * dz)
      span = Math.max(span, Math.abs(u * dz - v * dx))
    }
    const setback = Math.max(10, span * 1.81, h * 1.42)
    const d = front + setback
    const px = x + dx * d,
      pz = z + dz * d
    if (px < -7959 || px > 7959 || pz < -8149 || pz > 6839) continue
    const street = roadDist(x + dx * (front + 4), z + dz * (front + 4))
    const preferred = y + (tallest ? h * 0.89 : h * 0.69)
    let height = Math.max(preferred, ground(px, pz) + 3.41)
    for (let k = 0; k <= 18; k++) {
      const at = d - (k / 18) * (setback - 0.61)
      const u = x + dx * at,
        v = z + dz * at
      for (const candidate of lots.blocks(u, v) || []) {
        if (!candidate.n || candidate === b || (candidate.special && candidate.special === b.special))
          continue
        const top = candidate.y + candidate.h + 1.8
        if (top <= ty + ((height - ty) * at) / d) continue
        if (contactVector(candidate, u, v, 1.31)) height = ty + ((top - ty) * d) / at
      }
    }
    const score =
      (-Math.abs(height - preferred) / setback) * 7 -
      Math.max(-0.35, street / 11) +
      0.78 * Math.cos((j * Math.PI) / 12) -
      0.61 * dx +
      0.21 * dz
    if (score > best) {
      best = score
      chosen = view(px, Math.min(height, 771), pz, x, ty, z, 48)
    }
  }
  const fallback = chosen || view(x, y + h + 65, z + 20, x, ty, z, 52)
  if (home) {
    fallback.home = home
    fallback.name = home.address?.label || name
  }
  return fallback
}
