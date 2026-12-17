// Local metres along a wall (u), above the entrance (h), toward the curb (v).
// One contiguous batch per block lets the mirror and camera cull whole streets.
import * as T from 'three'
import { clamp, ground, sidewalkRise } from './city.js'
import { stories } from './stock.js'
import { paints } from './ctLettering.js'
import { panelUV, cardUV, printUV } from './ctShopArt.js'

const rgb = new Map(),
  zero = [0, 0, 0, 0]
const black = '#201d24',
  brass = '#c99142',
  gold = '#ffd781',
  light = '#ffbd6c',
  ivory = '#f9ead0',
  white = '#ffffff'
const a = new T.Vector3(),
  n = new T.Vector3()
function planes(mesh, s, y) {
  const { x, z, nx, nz } = s
  function quad(A, B, C, D, color, finish = 0, uv = zero) {
    let c = rgb.get(color)
    if (!c) rgb.set(color, (c = new T.Color(color)))
    n.set(B[0] - A[0], B[1] - A[1], B[2] - A[2])
    a.set(D[0] - A[0], D[1] - A[1], D[2] - A[2])
    n.cross(a).normalize()
    const offset = mesh.count
    for (const [u, h, v] of [A, B, C, D]) {
      mesh.position.push(x + u * nz + v * nx, y + h, z - u * nx + v * nz)
      mesh.normal.push(n.x * nz + n.z * nx, n.y, -n.x * nx + n.z * nz)
      mesh.color.push(c.r, c.g, c.b)
      mesh.ctFinish.push(finish)
    }
    mesh.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3])
    mesh.faces.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
  }
  function front(u, h, v, w, height, tone, finish, uv) {
    const l = u - w * 0.5,
      r = u + w * 0.5,
      b = h - height * 0.5,
      t = h + height * 0.5
    quad([l, b, v], [r, b, v], [r, t, v], [l, t, v], tone, finish, uv)
  }
  function end(u, h, v, d, height, tone, finish, uv) {
    const l = v + d * 0.5,
      r = v - d * 0.5,
      b = h - height * 0.5,
      t = h + height * 0.5
    quad([u, b, l], [u, b, r], [u, t, r], [u, t, l], tone, finish, uv)
  }
  // Where geometry returns into a wall, omit the concealed face.
  function box(u, h, v, w, height, d, tone, finish = 0, back = false) {
    const l = u - w * 0.5,
      r = u + w * 0.5,
      b = h - height * 0.5,
      t = h + height * 0.5,
      p = v - d * 0.5,
      q = v + d * 0.5
    front(u, h, q, w, height, tone, finish)
    if (back) front(u, h, p, w, height, tone, finish)
    end(l, h, v, -d, height, tone, finish)
    end(r, h, v, d, height, tone, finish)
    quad([l, b, p], [r, b, p], [r, b, q], [l, b, q], tone, finish)
    quad([l, t, q], [r, t, q], [r, t, p], [l, t, p], tone, finish)
  }
  return { quad, front, end, box }
}

// Glazed barrel tiles on a shallow curved eave, with low returns and upswept
// ends. The cross section is real geometry; the ridges use a repeating shader.
function tiles(mesh, detail, h, width, depth, tint, edge, lift) {
  const w = width * 0.5,
    repeat = Math.round(width / 0.161)
  const strips = [-1, -0.937, -0.81, -0.49, 0.49, 0.81, 0.937, 1]
  const p = (t, v) => [
    t * w,
    h + lift * Math.pow(t, 8) * (0.54 + 0.46 * v) + 0.335 * (1 - v) ** 2,
    0.04 + v * depth,
  ]
  for (let i = 1; i < strips.length; i++) {
    const l = strips[i - 1],
      r = strips[i]
    for (const j of [0, 0.5]) {
      mesh.quad(p(l, j + 0.5), p(r, j + 0.5), p(r, j), p(l, j), tint, 6, [
        (1 + l) * repeat * 0.5,
        j + 0.5,
        (1 + r) * repeat * 0.5,
        j,
      ])
    }
    const low = (t) => [t * w, h + lift * Math.pow(t, 8) - 0.119, 0.04 + depth]
    mesh.quad(low(l), low(r), p(r, 1), p(l, 1), edge)
    const top = (t) => [t * w, h + lift * Math.pow(t, 8) - 0.031, 0.047 + depth]
    const bottom = (t) => [t * w, h + lift * Math.pow(t, 8) - 0.062, 0.047 + depth]
    detail.quad(bottom(l), bottom(r), top(r), top(l), brass)
  }
  mesh.box(0, h - 0.09, depth * 0.42, width - 0.26, 0.103, depth * 0.92, edge)
  for (const k of [-1, 1]) {
    const u = (w - 0.096) * k
    detail.box(u, h + lift + 0.046, depth, 0.092, 0.146, 0.094, brass)
    detail.box(u, h + lift + 0.137, depth, 0.059, 0.064, 0.062, gold)
  }
}

function lantern({ box, quad }, u, h, v, scale = 1) {
  const rings = [
    [-0.224, 0.107],
    [-0.16, 0.183],
    [0.02, 0.227],
    [0.159, 0.185],
    [0.223, 0.108],
  ]
  const p = (i, [dy, r]) => [
    u + r * scale * Math.sin(i * Math.PI * 0.25),
    h + dy * scale,
    v + r * scale * Math.cos(i * Math.PI * 0.25),
  ]
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < 8; i++)
      quad(p(i, rings[j - 1]), p(i + 1, rings[j - 1]), p(i + 1, rings[j]), p(i, rings[j]), '#e73718', 11, [
        i,
        (j - 1) * 0.25,
        i + 1,
        j * 0.25,
      ])
  for (const dy of [-0.238, 0.238])
    box(u, h + dy * scale, v, 0.16 * scale, 0.054 * scale, 0.168 * scale, brass, 0, true)
  box(u, h + 0.352 * scale, v, 0.017, 0.204 * scale, 0.017, black)
  box(u, h - 0.342 * scale, v, 0.038, 0.17 * scale, 0.039, '#db3613')
}

function gallery(s, mesh, detail, y, top) {
  const { b, width } = s
  const floorHt = (b.h - 0.36) / stories(b)
  const alley = s.street === 'Waverly Pl'
  const depth = clamp(s.setback - 0.15, 0.73, alley ? 1.55 : 1.16)
  const [wood, rim, clay] = [
    ['#ac241d', '#ebaf46', '#226252'],
    ['#006860', '#d2ae5e', '#14595c'],
    ['#b71e21', '#387b6a', '#d39b33'],
    ['#842433', '#e8b36b', '#176957'],
    ['#d03b21', '#379988', '#1b5b4a'],
    ['#327590', '#f4b642', '#18616b'],
  ][b.id % 6]
  const half = width * 0.5 - 0.065
  // Level the galleries on the original lintels, not on the sidewalk grade.
  const stop = b.y + b.h - y - 0.22,
    start = Math.max(top + 0.16, b.y + floorHt - y)
  if (floorHt < 2.33 || start + 2.27 > stop || stories(b) < 2) return
  const levels = clamp(Math.floor((stop - start + 0.47) / floorHt), 1, alley ? 5 : 3)
  const bays = Math.round(width / 1.94)
  const posts = Math.max(1, Math.round(width / 3.04))
  for (let i = 0; i < levels; i++) {
    const h = start + i * floorHt
    const head = Math.min(h + floorHt - 0.21, stop)
    mesh.box(0, h, depth * 0.46, half * 2, 0.182, depth * 1.16, wood)
    mesh.front(0, h + 0.038, depth * 1.04 + 0.018, half * 2, 0.048, rim)
    mesh.front(0, h + 0.588, depth - 0.035, half * 2, 0.839, wood, 7, [0, 0, bays, 1])
    mesh.box(0, h + 1.034, depth, half * 2, 0.09, 0.111, wood, 0, true)
    mesh.front(0, h + 1.071, depth + 0.061, half * 2, 0.034, rim)
    detail.box(0, h + 0.168, depth, half * 2, 0.069, 0.079, rim)
    for (const sign of [-1, 1]) {
      const u = sign * (half - 0.082)
      mesh.end(u, h + 0.588, depth * 0.5, sign * depth, 0.836, wood, 7, [0, 0, 1, 1])
      detail.box(u, h + 1.04, depth * 0.5, 0.09, 0.085, depth, wood)
      detail.end(u + 0.086 * sign, h - 0.273, depth * 0.5, depth, 0.35, rim, 7, [0, 0, 2, 1])
    }
    for (let j = 0; j <= posts; j++) {
      const u = (half - 0.088) * ((2 * j) / posts - 1)
      mesh.box(u, (head + h) * 0.5, depth - 0.034, 0.119, head - h, 0.122, wood)
      detail.box(u, head - 0.17, depth - 0.024, 0.206, 0.153, 0.201, rim)
      detail.box(u, head - 0.065, depth - 0.028, 0.372, 0.105, 0.24, wood)
      detail.box(u, h + 1.06, depth - 0.038, 0.164, 0.146, 0.159, rim)
      detail.front(u, (head + h) * 0.5, depth + 0.033, 0.033, head - h - 0.28, rim)
    }
    mesh.box(0, head - 0.035, depth, half * 2, 0.17, 0.135, wood, 0, true)
    if (alley || i === levels - 1) {
      mesh.front(0, head - 0.252, depth, half * 2 - 0.11, 0.296, rim, 7, [0, 0, bays * 2, 1])
      if (alley && i % 2 === 0) {
        for (const side of [-1, 1]) lantern(detail, side * (half - 0.53), head - 0.47, depth - 0.211, 0.86)
      }
    }
    if (i === levels - 1) {
      if (alley || b.id % 3 === 0)
        tiles(mesh, detail, head + 0.1, width - 0.04, depth + 0.26, clay, wood, 0.314)
      else mesh.box(0, head + 0.084, depth * 0.5, half * 2, 0.118, depth + 0.235, rim)
    }
  }
}

function awning(s, mesh, detail, left, right, head) {
  const { canopy, setback, paint, trade } = s
  if (canopy === 'none' || right - left < 1.27) return
  const [base, dark] = paints[paint]
  const span = right - left,
    center = (left + right) * 0.5
  const cloth = canopy !== 'tile'
  const reach = clamp(setback - 0.14, 0.69, cloth ? (trade === 'market' ? 2.18 : 1.72) : 1.13)
  if (!cloth) {
    // Tile canopies span the frontage; a tree break gets a cloth cover.
    if (left + right === 0) {
      const clay = ['#31715c', '#168275', '#2f6472', '#c38e30'][s.b.id % 4]
      tiles(mesh, detail, head - 0.31, span, reach, clay, dark, 0.204)
      for (const side of [-1, 1]) {
        const u = side * (span * 0.5 - 0.32)
        detail.box(u, head - 0.486, reach * 0.5, 0.174, 0.142, reach, dark)
        detail.box(u, head - 0.603, reach * 0.35, 0.204, 0.126, reach * 0.7, brass)
        detail.box(u, head - 0.704, reach * 0.236, 0.156, 0.101, reach * 0.47, dark)
      }
      return
    }
  }
  const low = Math.max(2.51, head - 0.46)
  const count = canopy === 'stripe' ? Math.floor(span / 0.82) * 2 + 1 : 1
  const folds = count === 1 ? Math.round(span / 0.37) : 1
  const color = base === '#fff2cc' ? dark : base
  for (let i = 0; i < count; i++) {
    const u = left + (span * i) / count,
      r = left + (span * (i + 1)) / count
    const dye = i % 2 === 0 ? color : ivory
    mesh.quad([u, low, reach], [r, low, reach], [r, head, 0.24], [u, head, 0.24], dye)
    mesh.front((u + r) * 0.5, low - 0.108, reach, r - u, 0.22, dye, 5, [0, 0, folds, 1])
  }
  mesh.box(center, low - 0.12, reach - 0.077, span, 0.039, 0.028, dark)
  if (s.style % 2 === 0 || trade === 'market')
    mesh.box(center, low - 0.16, reach * 0.62, span - 0.24, 0.038, 0.086, light, 3, true)
  for (const u of [left + 0.056, right - 0.056]) {
    detail.quad([u, low, 0.24], [u, low, reach], [u, head, 0.24], [u, head, 0.24], dark)
    detail.box(u, low - 0.058, reach * 0.5, 0.046, 0.045, reach, black)
  }
}

function blade(s, mesh, detail, y, top) {
  const alley = s.street === 'Ross Aly'
  const [base, dark, , tint] = paints[s.paint]
  const large = s.anchor && !alley
  const width = alley ? 0.68 : large ? 1.41 + s.style * 0.052 : 1.03 + s.style * 0.066
  const height = alley
    ? 2.5
    : clamp(1.55 + s.blade.length * 0.68 + (large ? 0.98 : 0) + (s.style % 3) * 0.27, 3.15, 7.11)
  const low = alley ? 3.03 : Math.max(s.setback < 1.52 ? 4.57 : 3.47, top + (s.style % 3) * 0.58 - 0.27)
  const high = low + height
  // Mount off the outer pier and stand clear of the timber handrail.
  const u = (s.width * 0.5 - 0.35) * (s.seed % 3 === 2 ? -1 : 1)
  const start = alley ? 0.24 : s.gallery ? clamp(s.setback, 0.96, 1.64) + 0.044 : 0.523
  const v = start + width * 0.5,
    h = (low + high) * 0.5
  const depth = alley ? 0.179 : 0.278
  const back = s.b.h + s.b.y - y
  for (const t of [low + 0.32, Math.min(high - 0.48, Math.max(back - 0.38, low + 0.79))]) {
    mesh.box(u, t, (start - 0.19) * 0.5, 0.113, 0.122, start + 0.49, black)
    detail.end(u, t - 0.221, start * 0.5, start, 0.301, brass, 7, [0, 0, 2, 1])
  }
  mesh.box(u, h, v, depth, height, width, dark, 0, true)
  for (const k of [-1, 1]) {
    mesh.end(u + k * (depth * 0.5 + 0.012), h, v, width * k, height - 0.045, white, 2, s.sign)
    const z = v + k * (width * 0.5 + 0.012)
    mesh.box(u, h, z, 0.051, height - 0.079, 0.042, tint, 3, true)
    detail.box(u, h, z, 0.017, height - 0.11, 0.052, gold, 3, true)
  }
  for (const t of [low, high]) mesh.box(u, t, v, depth + 0.098, 0.076, width + 0.094, brass, 0, true)
  if (large && (s.style % 2 === 1 || s.trade === 'wok' || s.trade === 'restaurant')) {
    // A miniature pagoda cap carries the ridge past both corners.
    for (const k of [-1, 1]) {
      const t = (f, a) => [u + a, high + 0.168 + Math.pow(f, 5) * 0.184, v + k * f * (width * 0.5 + 0.158)]
      for (let i = 0; i < 4; i++) {
        const left = i * 0.25,
          right = (i + 1) * 0.25
        mesh.quad(t(left, -0.24), t(left, 0.24), t(right, 0.24), t(right, -0.24), base)
        const r = k * (left + right) * 0.5 * (width * 0.5 + 0.158)
        mesh.box(
          u,
          high + 0.149 + 0.18 * Math.pow((left + right) * 0.5, 5),
          v + r,
          0.443,
          0.092,
          (width + 0.36) * 0.125,
          tint,
          3,
          true,
        )
      }
    }
    mesh.box(u, high + 0.302, v, 0.207, 0.3, width * 0.65, base, 0, true)
    mesh.box(u, high + 0.516, v, 0.112, 0.203, 0.109, brass, 0, true)
    mesh.box(u, high + 0.638, v, 0.166, 0.147, 0.149, light, 3, true)
  }
}

export function ctFront(s, primary, trim) {
  const { b, x, z, nx, nz, width, bays, doorIndex } = s
  function land(u, v) {
    const px = x + u * nz + v * nx,
      pz = z - u * nx + v * nz
    return ground(px, pz) + sidewalkRise(px, pz)
  }
  const y = land(0, 0.25)
  const mesh = planes(primary, s, y),
    detail = planes(trim, s, y)
  if (s.passage != null) return alleyWall(s, mesh, detail)
  const [base, dark, , tube] = paints[s.paint]
  const half = width * 0.5 - 0.045
  const floor = Math.min(-0.46, land(-half, 0.12) - y - 0.15, land(half, 0.12) - y - 0.15)
  const rise = Math.max(0, land(-half, 0.19) - y, land(half, 0.19) - y)
  const high = b.y + b.h - y
  const sill = (b.h - 0.36) / stories(b) + b.y - y
  const top = Math.min(high - 0.04, clamp(sill, 3.536 + Math.min(rise, 0.45), 4.37))
  const signH = clamp(top - 2.87, 0.625, 0.958)
  const rail = top - signH
  const bay = (width - 0.34) / bays
  const windowH = rail - 0.086
  const ross = s.street === 'Ross Aly'
  // Return the sides into the wall to absorb small survey misalignments.
  mesh.box(0, (floor + top) * 0.5, -0.587, width - 0.04, top - floor, 1.293, dark)
  mesh.box(0, (floor + 0.381) * 0.5, 0.078, width - 0.065, 0.381 - floor, 0.116, base)
  mesh.front(0, 0.371, 0.149, half * 2, 0.031, brass)
  mesh.box(0, rail - 0.026, 0.172, width - 0.095, 0.109, 0.223, base)
  const shift = (s.seed % 109) * 0.1
  for (let i = 0; i < bays; i++) {
    const u = (i + 0.5 - bays * 0.5) * bay,
      door = i === doorIndex
    const baseY = land(u, 0.176) - y
    const bottom = door ? baseY + 0.113 : Math.max(0.402, baseY + 0.18)
    const v = door ? 0.173 : 0.106
    const w = door ? Math.min(bay - 0.102, 1.3) : bay - 0.065
    const mid = (windowH + bottom) * 0.5
    if (door) mesh.box(u, (baseY + windowH) * 0.5, 0.085, bay - 0.055, windowH - baseY + 0.15, 0.164, dark)
    mesh.front(u, mid, v, w, windowH - bottom, white, -1 - s.room, [
      shift + (u - w * 0.5) * 0.157,
      0,
      shift + (u + w * 0.5) * 0.157,
      1,
    ])
    mesh.front(u, windowH - 0.29, v + 0.018, w, 0.054, base)
    if (door) {
      for (const k of [-1, 1]) {
        detail.box(u + k * w * 0.5, mid, v + 0.035, 0.058, windowH - bottom, 0.097, base)
        detail.box(u + k * w * 0.416, baseY + 1.08, v + 0.063, 0.037, 0.472, 0.065, brass)
      }
      mesh.front(u, baseY + 0.101, v + 0.045, w, 0.156, brass)
      mesh.front(
        u,
        Math.min(windowH - 0.634, baseY + 1.58),
        v + 0.043,
        w * 0.628,
        w * 0.465,
        white,
        4,
        s.seal,
      )
    } else if (i % 2 === 0 || s.trade === 'tea') {
      detail.front(u, 0.191, 0.154, bay - 0.223, 0.197, dark)
      detail.front(u, 0.191, 0.166, bay - 0.292, 0.147, base)
      detail.front(u, windowH - 0.137, v + 0.017, w, 0.27, brass, 7, [0, 0, 3, 1])
    }
    if (!door && s.style % 2 === 0) detail.front(u, mid, v + 0.013, 0.033, windowH - bottom, base)
  }
  for (let i = 0; i <= bays; i++) {
    const u = (i - bays * 0.5) * bay,
      pier = i === 0 || i === bays
    const w = pier ? 0.186 : 0.078
    mesh.box(u, (rail + floor) * 0.5, 0.153, w, rail - floor, 0.188, base)
    detail.front(u, rail * 0.5, 0.255, 0.019, rail - 0.147, brass)
    if (pier) {
      detail.box(u, rail - 0.126, 0.156, 0.269, 0.132, 0.334, dark)
      detail.box(u, rail - 0.245, 0.141, 0.214, 0.093, 0.305, brass)
      detail.box(u, 0.246, 0.155, 0.214, 0.583, 0.216, dark)
    }
  }
  mesh.box(0, top - signH * 0.5, 0.159, width - 0.1, signH, 0.291, dark)
  mesh.front(0, top - signH * 0.5, 0.319, width - 0.154, signH - 0.046, base)
  mesh.front(
    0,
    top - signH * 0.5,
    0.331,
    Math.min(width - 0.24, signH * 9.1),
    signH - 0.102,
    white,
    1,
    s.label,
  )
  for (const h of [top - 0.02, rail + 0.02]) {
    mesh.box(0, h, 0.226, width - 0.079, 0.065, 0.295, brass)
    if (s.trade === 'bar' || s.trade === 'hotel') detail.front(0, h, 0.385, width - 0.129, 0.026, tube, 3)
  }
  shopWindow(s, mesh, detail, windowH, bay)
  if (!s.gate && !ross) {
    let left = -half + 0.048
    const right = -left
    for (const t of s.trunks.filter((t) => t.v < 2.26).sort((a, b) => a.u - b.u)) {
      awning(s, mesh, detail, left, Math.min(right, t.u - 0.34), rail)
      left = Math.max(left, t.u + 0.34)
    }
    awning(s, mesh, detail, left, right, rail)
  }
  if (s.gallery) gallery(s, mesh, detail, y, top)
  if (s.blade) blade(s, mesh, detail, y, top)
  if (ross || (!s.gate && s.setback > 0.98 && s.canopy === 'none' && (s.anchor || s.seed % 3 === 0))) {
    for (const k of [-1, 1]) {
      const u = k * (half - 0.422)
      detail.box(u, rail + 0.056, 0.4, 0.047, 0.074, 0.637, brass)
      lantern(detail, u, rail - 0.338, 0.548, 0.862)
    }
  }
}

// Utility bays and painted wall panels set into the narrow Ross Alley.
function alleyWall(s, mesh, detail) {
  const type = s.passage
  const width = s.width - 0.061,
    half = width * 0.5
  const brick = s.nx > 0 ? '#69362b' : '#4a3531',
    iron = '#293939'
  const base = -0.46
  const h = 3.33
  const panel = typeof type === 'number'
  mesh.box(0, (h + base) * 0.5, -0.294, width, h - base, 0.68, brick)
  mesh.box(0, h, 0.054, width, 0.118, 0.186, iron)
  mesh.box(0, 0.06, 0.053, width, 0.64, 0.101, '#6a5b53')
  if (panel) {
    mesh.front(0, 1.815, 0.064, width - 0.144, 2.91, white, 9, panelUV(type))
    mesh.front(0, 0.384, 0.116, width - 0.164, 0.024, brass)
    mesh.front(0, 3.236, 0.083, width - 0.164, 0.025, brass)
    for (const k of [-1, 1]) {
      const u = k * width * 0.315
      detail.box(u, h + 0.021, 0.136, 1.556, 0.12, 0.26, iron)
      detail.box(u, h - 0.073, 0.179, 1.428, 0.069, 0.126, light, 3, true)
    }
  } else {
    const gate = type === 'gate'
    const reach = 0.272 * width
    mesh.box(0, 1.392, 0.084, reach * 2 + 0.224, 2.996, 0.065, iron)
    mesh.box(0, 2.937, 0.11, reach * 2 + 0.298, 0.236, 0.259, gate ? '#771916' : iron)
    if (gate) {
      for (const k of [-1, 1]) {
        mesh.box(k * reach * 0.5, 1.281, 0.13, reach - 0.038, 3.0, 0.054, '#8b2118')
        mesh.front(k * reach, 1.37, 0.163, 0.106, 2.88, brass)
        for (let i = 0; i < 6; i++)
          for (let j = 0; j < 4; j++) {
            const u = k * reach * (j + 0.5) * 0.25
            detail.box(u, 0.373 + 0.43 * i, 0.175, 0.057, 0.058, 0.039, brass)
          }
        detail.box(0.2 * k, 1.13, 0.221, 0.159, 0.261, 0.101, brass)
        lantern(detail, k * (reach - 0.23), 2.397, 0.34, 0.774)
      }
      mesh.front(0, 1.832, 0.202, 0.915, 1.14, white, 8, cardUV(8))
    } else {
      mesh.front(0, 1.39, 0.123, reach * 2, 2.84, '#656964')
      for (let j = 1; j < 21; j++) {
        const y = 0.135 * j
        detail.front(0, y, 0.135, reach * 2, 0.022, '#282f36')
        detail.front(0, y + 0.032, 0.134, reach * 2, 0.017, '#919385')
      }
      detail.box(0, 0.233, 0.152, reach * 2, 0.075, 0.058, iron)
    }
    for (const sign of [-1, 1]) {
      const u = sign * (half - 0.36)
      const metal = sign === 1 ? '#653b29' : '#46585b'
      mesh.box(u, 2.1, 0.11, 0.13, 4.52, 0.126, metal)
      for (const y of [0.344, 1.7, 3.1, 4.2]) detail.box(u, y, 0.112, 0.158, 0.109, 0.171, brass)
      detail.box(u - sign * 0.193, 1.068, 0.119, 0.451, 0.713, 0.191, iron)
      detail.box(u - sign * 0.193, 1.068, 0.219, 0.374, 0.632, 0.058, '#747872')
      for (let j = 0; j < 5; j++) detail.front(u - sign * 0.193, 0.977 + j * 0.052, 0.253, 0.283, 0.021, iron)
    }
  }
}

// A second plane of display goods, separate from the counter and back wall.
// Local objects interrupt the long glass strip in a changing pattern as one
// walks past. Printed cards hang by individual wires from the transom.
function shopWindow(s, mesh, detail, head, bay) {
  const { trade, seed, doorIndex, bays, door, width } = s
  const cookie = s.cookie
  const data = {
    restaurant: seed % 2 ? 0 : 6,
    tea: 1,
    market: 2,
    bakery: cookie ? 7 : 3,
    jewelry: 4,
    gifts: 5,
  }
  const ad = data[trade]
  const other = doorIndex === 0 ? bays - 1 : 0
  const a = (other + 0.5 - bays * 0.5) * bay
  const sign = seed % 11
  const plaque = { restaurant: 5, bakery: 6, tea: 7, jewelry: 8, arts: 9, market: 10 }
  const strip = plaque[trade]
  if (s.street === 'Waverly Pl' || cookie || sign === 5 || sign === 8) {
    const couplet = s.street === 'Waverly Pl' ? 2 : 0
    for (const k of [-1, 1]) {
      const u = door + k * (Math.min(bay - 0.102, 1.3) * 0.5 - 0.049)
      detail.front(u, 1.43, 0.278, 0.165, 1.51, white, 8, printUV(couplet + (k === 1 ? 1 : 0)))
    }
  }
  if (ad != null && (sign !== 0 || s.anchor)) {
    const h = 1.53 + 0.077 * (seed % 3)
    const w = Math.min(cookie ? 0.685 : 0.432, bay * 0.52)
    for (const side of [-1, 1]) {
      const u = a + side * w * 0.32
      detail.front(u, (h + head) * 0.5, 0.132, 0.012, head - h, black)
    }
    detail.front(a, h, 0.138, w + 0.024, w * 1.25 + 0.028, black)
    detail.front(a, h, 0.143, w, w * 1.25, white, 8, cardUV(ad))
  }
  if (trade === 'bar' || trade === 'restaurant' || sign === 6) {
    detail.front(door, head - 0.46, 0.233, 0.567, 0.71, white, 10, cardUV(9))
  } else if (sign === 1 || s.street === 'Waverly Pl') {
    detail.front(door, head - 0.464, 0.233, 0.365, 0.458, white, 8, cardUV(8))
  }
  if (strip !== undefined && !cookie && (s.anchor || sign % 3 === 0)) {
    const i = doorIndex === bays - 1 ? 1 : bays - 2
    const u = (i + 0.5 - bays * 0.5) * bay
    if (doorIndex !== i && other !== i) {
      detail.front(u, 0.726, 0.159, bay - 0.169, 0.416, white, 8, printUV(strip))
      detail.box(u, 0.947, 0.159, bay - 0.158, 0.036, 0.061, brass)
    }
  }
  if (trade === 'arts' && sign % 2 === 1) {
    for (let i = 0; i < bays; i++) {
      if (i === doorIndex || i % 2 === 1) continue
      const u = (i + 0.5 - bays * 0.5) * bay
      detail.front(u, 1.33, 0.159, 0.806, 0.936, white, 8, printUV(13 + ((i + sign) % 3)))
    }
  } else if (trade === 'gifts' || trade === 'arts' || trade === 'wok') {
    const first = doorIndex > 0 ? doorIndex - 1 : 1
    const u = (first + 0.5 - bays * 0.5) * bay
    const span = bay - 0.124
    detail.box(u, 0.732, 0.121, span, 0.035, 0.039, brass)
    for (let i = 0; i < 3; i++) {
      const h = [0.353, 0.514, 0.432][i]
      detail.front(
        u + (i - 1) * span * 0.29,
        0.755 + h * 0.5,
        0.155,
        h * 0.78,
        h,
        white,
        8,
        cardUV(11 + ((seed + i) % 5)),
      )
    }
  }
  if (cookie) {
    mesh.front(0, 1.797, 0.154, 0.78, 0.966, white, 8, cardUV(10))
    for (let i = 0; i < bays - 1; i++) {
      const u = (i + 0.5 - bays * 0.5) * bay
      for (const k of [0, 1])
        detail.front(u + (k - 0.5) * 0.711, 0.764, 0.151, 0.709, 0.526, white, 8, printUV(12))
      detail.box(u, 0.473, 0.136, bay - 0.086, 0.056, 0.166, brass)
      detail.box(u, 1.035, 0.136, bay - 0.086, 0.056, 0.166, brass)
    }
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) * width * 0.099
      detail.box(u, head + 0.09, 0.25, 0.073, 0.057, 0.074, light, 3, true)
    }
  }
  if (s.name === 'Buddha Lounge') {
    // Turn the small chamfer between Grant and Washington.
    const corner = (low, high, tint, finish = 0, uv = zero, bias = 0) => {
      function point(t, h) {
        const bow = 0.201 * Math.sin(t * Math.PI) + bias
        return [-5.94 + 1.128 * t - bow, h, -1.545 + 1.626 * t + bow]
      }
      for (let i = 0; i < 6; i++) {
        const u = (t) => uv[0] + t * (uv[2] - uv[0])
        const l = i / 6,
          r = (i + 1) / 6
        detail.quad(point(l, low), point(r, low), point(r, high), point(l, high), tint, finish, [
          u(l),
          uv[1],
          u(r),
          uv[3],
        ])
      }
    }
    corner(-0.39, head + 0.78, black)
    corner(0.142, 0.23, brass, 0, zero, 0.009)
    corner(head + 0.54, head + 0.61, brass, 0, zero, 0.009)
    corner(0.674, 2.728, white, 10, printUV(4), 0.011)
    // The Lounge's concave red entrance has the profile of a vase.
    const profile = [
      [-0.09, 0.65],
      [0.225, 0.56],
      [0.67, 0.898],
      [1.05, 0.93],
      [1.58, 0.67],
      [1.96, 0.6],
      [head, 0.926],
    ]
    for (const k of [-1, 1]) {
      for (let i = 1; i < profile.length; i++) {
        const p = (j, outside, v) => [door + k * (outside ? 1.023 : profile[j][1]), profile[j][0], v]
        detail.quad(
          p(i - 1, false, 0.306),
          p(i - 1, true, 0.306),
          p(i, true, 0.306),
          p(i, false, 0.306),
          '#9e1c24',
        )
        detail.quad(
          p(i - 1, false, 0.306),
          p(i - 1, false, 0.218),
          p(i, false, 0.218),
          p(i, false, 0.306),
          brass,
        )
      }
    }
  }
}
