import { loadAsset } from './loadAsset.js'

import { inDogpatch, thirdAlignment, onThird, dogpatchStart, trackX } from './dpPlan.js'
export { inDogpatch }
// Local East-South projection centered on San Francisco. Distances and elevations are meters.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const mix = (a, b, f) => a + (b - a) * f
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const point = (x, z, y = 0) => ({ x, z, y })
export const geo = (lon, lat) => point((lon + 122.44) * 88110, (37.765 - lat) * 110990)
export const coordinates = (x, z) => [x / 88110 - 122.44, 37.765 - z / 110990]
// Local detail area along Columbus from Lombard to the edge of Jackson Square.
export function inNorthBeach(x, z) {
  // Broadway continues past Kearny to the clubs at Montgomery.
  if (x > 3000 && x < 3230 && Math.abs(z + 3658 + (x - 3000) * 0.158) < 42) return true
  if (x < 2240 || x > 3160 || z < -4260 || z > -3440) return false
  const along = (x - 2730) * 0.754 + (z + 3828) * 0.657
  const across = (z + 3828) * 0.754 - (x - 2730) * 0.657
  return along < 549 && Math.abs(across + 42) < 175
}
// The Grant axis is nearly parallel to Stockton. Include Kearny and the
// full length of California between the cable tracks and the pagodas.
export function inChinatown(x, z) {
  if (z < -3654 || z > -2804) return false
  const east = x - 3001.2 - (z + 3046.8) * 0.16
  return east > -183 && east < 169
}
export const grantCorridor = (r) => r.name === 'Grant Ave' && r.p.z > -3643 && r.p.z < -2837
// Retain the full sidewalk and intersection class when the asphalt narrows.
export const avenueWidth = (r) => (r.width < 8 && grantCorridor(r) ? 8 : r.width)
export const detailedStreet = (x, z) => inNorthBeach(x, z) || inChinatown(x, z) || inDogpatch(x, z)
export const northStart = [2808.6, -3759.84, 0.85, 'Columbus Ave']
export function seedRandom(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
function unpack(data) {
  return new Response(data.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
export async function mapFile(key) {
  const embedded = typeof document !== 'undefined' && document.getElementById('tile-' + key)
  let data
  if (embedded) {
    const binary = atob(embedded.textContent)
    embedded.remove()
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
    data = new Blob([bytes]).stream()
  } else if (typeof window !== 'undefined') {
    return loadAsset('city/' + key + '.bin', async (url) => {
      const response = await fetch(url)
      if (!response.ok) throw Object.assign(new Error(url + ' returned ' + response.status), { response })
      return unpack(response.body)
    })
  } else {
    const moduleName = 'node:fs/promises'
    const file = await import(/* @vite-ignore */ moduleName)
    data = new Blob([await file.readFile('public/city/' + key + '.bin')]).stream()
  }
  return unpack(data)
}
export const roads = [],
  nodes = [],
  spans = [],
  spots = []
export const parks = [],
  neighborhoods = [],
  venues = [],
  waterfront = [],
  footpaths = []
export let heights, vegetation, horizon, footprints, trees, crowns, assessor, buildingNames, units
const roadCells = new Map()
export const key = (x, z, s = 128) => Math.floor(x / s) * 2048 + Math.floor(z / s)
export const bounds = (x, z, r) => [
  Math.floor((x - r) / 128),
  Math.floor((z - r) / 128),
  Math.floor((x + r) / 128),
  Math.floor((z + r) / 128),
]
export function roadsNear(x, z, radius = 120) {
  const [l, t, r, b] = bounds(x, z, radius),
    result = new Set()
  for (let i = l; i <= r; i++)
    for (let j = t; j <= b; j++) {
      const bucket = roadCells.get(i * 2048 + j)
      if (bucket)
        for (const e of bucket)
          if (e.left <= x + radius && e.right >= x - radius && e.top <= z + radius && e.bottom >= z - radius)
            result.add(e)
    }
  return [...result]
}
export function project(x, z, road) {
  const { p, dx, dz, len } = road
  const t = clamp((x - p.x) * dx + (z - p.z) * dz, 0, len)
  const u = p.x + t * dx,
    v = p.z + t * dz
  return { x: u, z: v, road, t, d: Math.hypot(x - u, z - v), side: (z - p.z) * dx - (x - p.x) * dz }
}
export function nearest(x, z, filter = null) {
  let best = Infinity,
    result
  for (let r = 45; r < 30000; r *= 3) {
    for (const e of roadsNear(x, z, r)) {
      if (filter && !filter(e)) continue
      const a = project(x, z, e)
      if (a.d < best) {
        best = a.d
        result = a
      }
    }
    if (best < r) return result
  }
  return result
}
export function roadDist(x, z) {
  const local = roadCells.get(key(x, z))
  let best = 50
  if (local)
    for (const e of local) {
      const a = x - e.p.x,
        b = z - e.p.z,
        t = clamp(a * e.dx + b * e.dz, 0, e.len)
      best = Math.min(best, Math.sqrt((a - t * e.dx) ** 2 + (b - t * e.dz) ** 2) - e.width * 0.5)
    }
  return best
}
// Columbus cuts the grid diagonally. Measure the distance from the node
// along each side independently until the cross street clears the curb.
export function cornerSetback(edge, node, lateral) {
  const dir = node === edge.p ? 1 : -1
  let setback = -300
  for (const id of node.links) {
    const other = roads[id]
    if (other === edge) continue
    const side = node === other.p ? 1 : -1
    const sin = (edge.dx * other.dz - edge.dz * other.dx) * side
    const cos = (edge.dx * other.dx + edge.dz * other.dz) * side * dir
    // An alley can split the last few metres before a diagonal junction.
    // Carry the setback over one straight connector so Vallejo's curb
    // doesn't cut through the southbound traffic lane on Columbus.
    if (
      edge.len > 27 &&
      other.len <= 27 &&
      cos < -0.998 &&
      other.name === edge.name &&
      inNorthBeach(node.x, node.z)
    ) {
      const far = side === 1 ? other.q : other.p
      const reach = cornerSetback(other, far, -side * dir * lateral)
      setback = Math.max(setback, reach - other.len)
    }
    if (Math.abs(sin) < 0.35 || lateral * sin < 0) continue
    const t = (other.width / 2 + Math.abs(lateral) * cos) / Math.abs(sin)
    setback = Math.max(setback, Math.min(t, other.len + other.width / 2))
  }
  return setback
}
// Matches the raised Blender curb sections in terrain.js. Walkers and
// parking maneuvers use different transition widths at the edge of the road.
export function sidewalkRise(x, z, soft = 0.19) {
  if (z > -60 && z < 1634 && Math.abs(x - trackX(z)) < 3.5) return 0
  const local = roadCells.get(key(x, z))
  if (!local) return 0
  let rise = 0,
    clear = 10
  for (const e of local) {
    if (e.fromY !== undefined) continue
    const a = x - e.p.x,
      b = z - e.p.z
    const t = clamp(a * e.dx + b * e.dz, 0, e.len)
    const d = Math.sqrt((a - t * e.dx) ** 2 + (b - t * e.dz) ** 2) - e.width * 0.5
    clear = Math.min(d, clear)
    if (clear < -0.08) return 0
    const extent = avenueWidth(e) < 8 ? 2.66 : 4.53
    if (
      d >= extent ||
      e.len <= 27 ||
      e.bridge ||
      e.kind.startsWith('motorway') ||
      (e.name === 'Lombard St' && e.width < 7)
    )
      continue
    rise = Math.max(rise, clamp((extent - d) / soft, 0, 1))
  }
  return 0.123 * rise * clamp((clear + 0.08) / soft, 0, 1)
}
function terrain(data, x, z, n, s, scale) {
  const a = clamp(x / s + (n >> 1), 0, n - 1.001),
    b = clamp(z / s + (n >> 1), 0, n - 1.001)
  const i = Math.floor(a),
    j = Math.floor(b),
    k = i + j * n
  return mix(mix(data[k], data[k + 1], a - i), mix(data[k + n], data[k + n + 1], a - i), b - j) * scale
}
export function ground(x, z) {
  if (Math.max(Math.abs(x), Math.abs(z)) > 8190) return terrain(horizon, x, z, 769, 64, 0.05)
  const h = terrain(heights, x, z, 2049, 8, 0.02)
  // Level the two chess courts on the sloping garage roof and taper into
  // the surveyed grade. Landscape meshes, wheels and feet share the profile.
  if (x < 3024 || x > 3085 || z < -3322 || z > -3280) return h
  const east = x > 3055
  const d = Math.hypot(x - (east ? 3070.62 : 3041.69), z + (east ? 3294.83 : 3305.6))
  const t = clamp((13 - d) / 7, 0, 1)
  return mix(h, east ? 15.47 : 18.13, t * t * (3 - 2 * t))
}
export function onSpan(x, z, margin = 15) {
  if (z > -2500 || (x > -3000 && x < 4300)) return
  for (const s of spans) {
    const u = x - s.p.x,
      v = z - s.p.z
    const t = u * s.dx + v * s.dz,
      side = v * s.dx - u * s.dz
    if (t >= 0 && t <= s.len && Math.abs(side) < margin) return { t, side, s }
  }
}
// Keep freeway decks and surface streets separate where they cross. A reference
// height lets a driver pass under a ramp or stay on it through the same point.
function viaducts() {
  for (const span of spans) {
    span.fromY = span.toY = span.deck
    for (const end of [span.p, span.q]) {
      const south = end === span.p
      const reach = span.span === 1 ? (south ? 522 : 790) : south ? 620 : 531
      const queue = [[end, 0]],
        seen = new Map()
      while (queue.length) {
        const [node, d] = queue.pop()
        if (d >= reach * 1.33 || (seen.get(node) ?? Infinity) <= d) continue
        seen.set(node, d)
        for (const id of node.links) {
          const road = roads[id]
          if (!road.bridge && road.kind.startsWith('motorway')) {
            const to = road.p === node ? road.q : road.p
            queue.push([to, d + road.len])
          }
        }
      }
      for (const [node, d] of seen) {
        const h = ground(node.x, node.z)
        const t = clamp(d / reach, 0, 1)
        const valley = span.span === 1 ? (south ? 54 : 22) : south ? 26 : 42
        const y = mix(span.deck, valley, t)
        node.deck = Math.max(h, mix(y, h, clamp((t - 0.78) / 0.22, 0, 1)))
        if (node.links.some((i) => !roads[i].kind.startsWith('motorway'))) node.deck = h
      }
      for (const node of seen.keys())
        for (const id of node.links) {
          const e = roads[id]
          if (e.bridge || !e.kind.startsWith('motorway')) continue
          const a = ground(e.p.x, e.p.z),
            b = ground(e.q.x, e.q.z)
          const from = e.p.deck ?? a,
            to = e.q.deck ?? b
          if (from > a + 0.01 || to > b + 0.01) {
            e.fromY = from
            e.toY = to
          }
        }
    }
  }
}
export function roadHeight(x, z, e) {
  if (e.fromY === undefined) return ground(x, z)
  const along = clamp(((x - e.p.x) * e.dx + (z - e.p.z) * e.dz) / e.len, 0, 1)
  return mix(e.fromY, e.toY, along)
}
export function deckBelow(x, z, y) {
  if (z > -1990 || (x > -2580 && x < 3850)) return
  const nearby = roadCells.get(key(x, z))
  if (!nearby) return
  let best = Infinity,
    result
  for (const e of nearby) {
    if (e.fromY === undefined) continue
    const a = project(x, z, e)
    if (a.d >= best || a.d > e.width * 0.5 + 3.9) continue
    const surface = roadHeight(x, z, e)
    if (y !== undefined && y < surface - 3.2) continue
    best = a.d
    result = { ...a, surface }
  }
  if (y === undefined && result) {
    for (const e of nearby) if (e.fromY === undefined && project(x, z, e).d < best - 0.1) return
  }
  return result
}
const shoreCells = new Map()
function registerShore(features) {
  for (const item of features) {
    const [kind, , ring, base] = item
    waterfront.push(item)
    if (kind === 'marina') continue
    const [x, z, , width, depth] = base
    const radius = Math.hypot(width, depth) * 0.51
    for (let i = Math.floor((x - radius) / 64); i <= Math.floor((x + radius) / 64); i++)
      for (let j = Math.floor((z - radius) / 64); j <= Math.floor((z + radius) / 64); j++) {
        const id = i * 2048 + j
        if (!shoreCells.has(id)) shoreCells.set(id, [])
        shoreCells.get(id).push({ kind, ring })
      }
  }
}
export function landUse(x, z) {
  const bucket = shoreCells.get(key(x, z, 64))
  if (bucket) for (const { kind, ring } of bucket) if (contains(x, z, ring)) return kind
}
export function heightAt(x, z, y) {
  const ramp = deckBelow(x, z, y)
  if (ramp) return ramp.surface
  const h = ground(x, z)
  return h < 2.46 && landUse(x, z) === 'pier' ? 2.46 : h
}
export function contains(x, z, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j]
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) inside = !inside
  }
  return inside
}
function region([name, ring]) {
  const xs = ring.map((p) => p[0]),
    zs = ring.map((p) => p[1])
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...zs),
    b = Math.max(...zs)
  return { name, ring, x: (l + r) / 2, z: (t + b) / 2, l, r, t, b }
}
export function district(x, z) {
  const span = onSpan(x, z, 22)
  if (span) return span.s.name
  if (inDogpatch(x, z)) return 'Dogpatch'
  if (z < -5270 && x < 0) return 'Marin Headlands'
  if (x < -6100 && z > -1350) return 'Ocean Beach'
  if (z < -4550 && x > 1800 && x < 2950) return 'Fisherman’s Wharf'
  if (x > 2980 && x < 3490 && z < -3710) return 'Telegraph Hill'
  // The official reporting area ends at California, south of which the
  // Grant shopping street continues another two blocks to the Dragon Gate.
  if (z <= -2837 && z > -3060 && Math.abs(x - 3001.2 - (z + 3046.8) * 0.16) < 28) return 'Chinatown'
  if (z > -2850 && z < -2300 && x > 2580 && x < 3180) return 'Union Square'
  if (x > 3890 && z < -2250 && z > -3390) return 'Embarcadero'
  for (const h of neighborhoods) {
    if (x < h.l || x > h.r || z < h.t || z > h.b) continue
    if (contains(x, z, h.ring)) {
      // The reporting polygon includes Green Street and the Broadway
      // marquees. Use the same local name as the walk along those blocks.
      if (h.name === 'Chinatown' && z < -3620 && inNorthBeach(x, z)) return 'North Beach'
      return h.name === 'South of Market' ? 'SoMa' : h.name.replace('/South Beach', '').split('/')[0]
    }
  }
  return 'San Francisco'
}
export function streetSpot(name, x, z, yaw, street) {
  const s = nearest(x, z, (e) => e.name === street) || nearest(x, z)
  const { dx, dz, oneway, width } = s.road
  const k = Math.sin(yaw) * dx + Math.cos(yaw) * dz > 0 ? -1 : 1
  const offset = (oneway ? 0 : s.road.bridge ? width / 4 : Math.min(2.1, width * 0.23)) * k
  return { name, x: s.x - dz * offset, z: s.z + dx * offset, angle: Math.atan2(-k * dx, -k * dz) }
}
function network(data) {
  const third = thirdAlignment(data)
  const byCoord = new Map(),
    connected = new Map()
  function node([x, z]) {
    const id = Math.round(x * 2) * 100000 + Math.round(z * 2)
    if (!byCoord.has(id)) {
      // Ross Alley is only three to four metres across. The road survey
      // clips a wall on its east side. Correct the two shared intersections
      // before computing lengths so Jackson and Washington still connect.
      if (x === 2869.6 && z === -3432.6) {
        x -= 1.25
        z += 0.19
      }
      if (x === 2884.1 && z === -3334.5) {
        x -= 1.65
        z += 0.25
      }
      // The three northern intersections of Grant were snapped against the
      // east storefronts. Move the connected nodes together, preserving turns.
      if (
        (x === 2938.3 && z === -3443.4) ||
        (x === 2922.8 && z === -3540.8) ||
        (x === 2912.5 && z === -3603.7)
      ) {
        x -= 0.63
        z += 0.1
      }
      if (third.has(id)) x = third.get(id)
      const p = { x, z, id: nodes.length, links: [] }
      nodes.push(p)
      byCoord.set(id, p)
    }
    return byCoord.get(id)
  }
  for (const [n, k, one, w, rail, span, path] of data.ways) {
    const name = data.names[n],
      kind = data.kinds[k]
    for (let j = 1; j < path.length; j++) {
      const p = node(path[j - 1]),
        q = node(path[j]),
        len = dist(p, q)
      if (len < 0.1) continue
      const pair = Math.min(p.id, q.id) * 100000 + Math.max(p.id, q.id)
      if (connected.has(pair)) {
        const other = connected.get(pair)
        if (other.p === q || !one) {
          other.oneway = false
          other.width = Math.min(22, w * 1.76)
        }
        continue
      }
      const e = {
        id: roads.length,
        p,
        q,
        dx: (q.x - p.x) / len,
        dz: (q.z - p.z) / len,
        len,
        width: name === 'Ross Aly' ? 3.1 : name === 'Grant Ave' && p.z <= -3200 && p.z > -3643 ? 6.8 : w,
        name,
        oneway: !!one,
        kind,
        rail: !!rail,
        span,
        bridge: span === 1 || span === 2,
        left: Math.min(p.x, q.x),
        right: Math.max(p.x, q.x),
        top: Math.min(p.z, q.z),
        bottom: Math.max(p.z, q.z),
      }
      if (e.bridge) {
        e.deck = span === 1 ? 81 : 73
        spans.push(e)
      }
      connected.set(pair, e)
      if (onThird(e) && e.oneway && len > 28) {
        e.width = 8
        e.third = true
      }
      roads.push(e)
      p.links.push(e.id)
      q.links.push(e.id)
      for (let i = Math.floor((e.left - 24) / 128); i <= Math.floor((e.right + 24) / 128); i++) {
        for (let j = Math.floor((e.top - 24) / 128); j <= Math.floor((e.bottom + 24) / 128); j++) {
          const index = i * 2048 + j
          if (!roadCells.has(index)) roadCells.set(index, [])
          roadCells.get(index).push(e)
        }
      }
    }
  }
  // Tag the largest contiguous component for route snapping.
  let largest = []
  for (const n of nodes) {
    if (n.visited) continue
    const queue = [n]
    n.visited = true
    for (const p of queue)
      for (const id of p.links) {
        const r = roads[id],
          q = r.p === p ? r.q : r.p
        if (!q.visited) {
          q.visited = true
          queue.push(q)
        }
      }
    if (queue.length > largest.length) largest = queue
  }
  for (const p of largest) p.main = true
  viaducts()
  spots.push(
    streetSpot('Russian Hill', 1790, -4140, 0.15, 'Hyde St'),
    streetSpot('Golden Gate', -3310, -5290, 0, 'Golden Gate Bridge'),
    streetSpot('Nob Hill', 2620, -2983, -1.42, 'California St'),
    streetSpot('Lombard', 1815, -4111, -1.45, 'Lombard St'),
    streetSpot('The Wharf', 2614, -4653, 1.75, 'Jefferson St'),
    streetSpot('Embarcadero', 4063, -3277, -2.58, 'The Embarcadero'),
    streetSpot('Painted Ladies', 643, -1220, 0, 'Steiner St'),
    streetSpot('Golden Gate Park', -4020, -456, 1.6, 'Lincoln Way'),
    streetSpot('Twin Peaks', -617, 1179, 0, 'Twin Peaks Blvd'),
    streetSpot('Mission', 1857, 1060, 0, 'Mission St'),
    streetSpot('Ocean Beach', -6260, -510, 3.14, 'Great Hwy'),
    streetSpot('Bay Bridge', 4870, -2965, -0.74, 'Bay Bridge'),
    streetSpot('Esprit Park', 4360, 442, Math.PI, 'Minnesota St'),
    streetSpot('North Beach', ...northStart),
    streetSpot('Chinatown', 2973, -3221, 0.16, 'Grant Ave'),
    streetSpot('Dogpatch', ...dogpatchStart),
  )
}
export async function loadCity() {
  if (roads.length) return
  const [atlas, surface, far, blocks, canopy, shores, walks, roll, labels, groves, massing] =
    await Promise.all(
      [
        'atlas',
        'surface',
        'horizon',
        'blocks',
        'canopy',
        'shores',
        'walks',
        'assessor',
        'building-names',
        'groves',
        'penthouses',
      ].map(mapFile),
    )
  heights = new Int16Array(surface, 0, 2049 ** 2)
  vegetation = new Uint8Array(surface, 2049 ** 2 * 2)
  horizon = new Int16Array(far)
  footprints = new DataView(blocks)
  assessor = new DataView(roll)
  buildingNames = JSON.parse(new TextDecoder().decode(labels))
  trees = new Int16Array(canopy)
  crowns = new Int16Array(groves)
  units = new Map()
  for (const [id, x, z, boxes] of JSON.parse(new TextDecoder().decode(massing))) {
    if (!units.has(id)) units.set(id, [])
    units.get(id).push({ x: x / 4, z: z / 4, boxes })
  }
  footpaths.push(...JSON.parse(new TextDecoder().decode(walks)).paths)
  registerShore(JSON.parse(new TextDecoder().decode(shores)).features)
  const data = JSON.parse(new TextDecoder().decode(atlas))
  footpaths.push(...data.walks)
  parks.push(...data.parks.map(region))
  neighborhoods.push(...data.regions.map(region))
  network(data)
}
