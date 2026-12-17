import { roads, nodes, dist, nearest, point, spots } from './city.js'

// The road survey includes disconnected structures such as isolated ramps.
// Use the connected component containing all of the city travel points.
const mainStreet = (r) => r.p.main
export function snap(p) {
  const s = nearest(p.x, p.z, mainStreet)
  return { ...s, a: s.road.p.id, b: s.road.q.id, angle: Math.atan2(-s.road.dx, -s.road.dz) }
}

// A reverse Dijkstra search lets an approaching vehicle reuse the tree, and
// still reroute immediately after missing a turn. Expand lazily until the best
// entry endpoint is known. The heap has one updatable entry per junction.
let current
const wrongWay = 1e6
const weights = {
  service: 1.56,
  motorway: 0.83,
  motorway_link: 1,
  primary: 0.96,
  secondary: 1,
  tertiary: 1.04,
  residential: 1.12,
}
function cost(r, d, reverse = false) {
  return d * (weights[r.kind] || 1) + (reverse && r.oneway && d > 0.03 ? wrongWay : 0)
}
function tree(target, end = snap(target)) {
  const n = nodes.length
  const heap = new Int32Array(n),
    where = new Int32Array(n).fill(-1)
  const best = new Float64Array(n).fill(Infinity),
    next = new Int32Array(n).fill(-1)
  let count = 0
  function relax(id, score, parent) {
    if (best[id] <= score) return
    best[id] = score
    next[id] = parent
    let i = where[id]
    if (i < 0) i = count++
    while (i) {
      const u = (i - 1) >> 1
      if (best[heap[u]] <= score) break
      heap[i] = heap[u]
      where[heap[i]] = i
      i = u
    }
    heap[i] = id
    where[id] = i
  }
  function expand() {
    const id = heap[0],
      last = heap[--count]
    where[id] = -2
    if (count) {
      let i = 0
      while (i * 2 + 1 < count) {
        let child = i * 2 + 1
        if (child + 1 < count && best[heap[child + 1]] < best[heap[child]]) child++
        if (best[heap[child]] >= best[last]) break
        heap[i] = heap[child]
        where[heap[i]] = i
        i = child
      }
      heap[i] = last
      where[last] = i
    }
    for (const roadId of nodes[id].links) {
      const link = roads[roadId]
      const reversed = link.p.id === id
      const j = reversed ? link.q.id : link.p.id
      if (where[j] === -2) continue
      relax(j, best[id] + cost(link, link.len, reversed), id)
    }
  }
  relax(end.a, cost(end.road, end.t), -1)
  relax(end.b, cost(end.road, end.road.len - end.t, true), -1)
  function path(from, to) {
    const s = snap(from)
    const result = [from, s]
    const fromA = cost(s.road, s.t, true),
      fromB = cost(s.road, s.road.len - s.t)
    const direct = s.road === end.road ? cost(s.road, Math.abs(s.t - end.t), s.t > end.t) : Infinity
    while (count && best[heap[0]] < Math.min(direct, best[s.a] + fromA, best[s.b] + fromB)) expand()
    const viaA = best[s.a] + fromA,
      viaB = best[s.b] + fromB
    if (direct > Math.min(viaA, viaB)) {
      let i = viaA < viaB ? s.a : s.b
      while (i !== -1) {
        result.push(nodes[i])
        i = next[i]
      }
    }
    result.push(end, to)
    return result
  }
  // A passenger car is committed to its current lane until the next
  // junction. Return the exact road segments from that junction, never
  // taking the emergency wrong-way fallback available to player GPS.
  function fromNode(start) {
    let id = start.id
    while (count && where[id] !== -2) expand()
    if (best[id] >= wrongWay) return null
    const legs = []
    while (next[id] !== -1) {
      const node = nodes[id]
      const dest = nodes[next[id]]
      const road = node.links.map((i) => roads[i]).find((r) => r.p === dest || r.q === dest)
      legs.push({ r: road, dir: road.p === node ? 1 : -1 })
      id = next[id]
    }
    legs.push({ r: end.road, dir: id === end.a ? 1 : -1 })
    return legs
  }
  return { x: target.x, z: target.z, path, fromNode }
}

export function drivingLegs(edge, travel, end) {
  const { road, t } = end
  if (edge.r === road && (edge.dir === 1 ? t : road.len - t) >= travel) return []
  return tree(end, { road, t, a: road.p.id, b: road.q.id }).fromNode(edge.node)
}
export function route(from, to) {
  if (!to) return []
  if (!current || current.x !== to.x || current.z !== to.z) current = tree(to)
  return current.path(from, to)
}
export function pathLength(path) {
  let distance = 0
  for (let i = 1; i < path.length; i++) distance += dist(path[i - 1], path[i])
  return distance
}

export const missions = [],
  tapes = []

// Anchors name the intended street and an approximate survey position.
// Place each gate on its centerline so regenerated GIS data remains usable.
function at(x, z, name) {
  const closest = name && nearest(x, z, (r) => mainStreet(r) && r.name === name)
  const s = closest || snap({ x, z })
  return point(s.x, s.z)
}
function add(name, type, pay, time, intro, start, ...gates) {
  const path = [point(start.x, start.z), ...gates]
  const legs = path.slice(1).map((p, i) => route(path[i], p))
  const toward = legs[0].find((p) => dist(p, start) > 5) || gates[0]
  const angle = Math.atan2(start.x - toward.x, start.z - toward.z)
  missions.push({ name, type, pay, time, intro, path, legs, angle, x: start.x, z: start.z })
}
export function initRoutes() {
  if (missions.length) return
  add(
    'Golden Gate Run',
    'Time trial',
    5200,
    390,
    'Take Hyde downhill and cross the Golden Gate before time runs out.',
    spots[0],
    at(1750, -4315, 'Hyde St'),
    at(1574, -4400, 'Bay St'),
    at(771, -4170, 'Bay St'),
    at(356, -3940, 'Lombard St'),
    at(-331, -3764, 'Lombard St'),
    at(-1386, -4228, 'Hwy 101 N'),
    at(-2290, -4200, 'Hwy 101 N'),
    at(-3172, -4740, 'Hwy 101 N'),
    at(-3316, -5350, 'Golden Gate Bridge'),
    at(-3370, -6375, 'Golden Gate Bridge'),
    at(-3414, -7320, 'Golden Gate Bridge'),
    at(-3495, -7851, 'US 101'),
  )
  add(
    'Cable Car Courier',
    'Delivery',
    1750,
    115,
    'Collect the parcel on foot. Drive it down California and deliver it by the Ferry Building.',
    spots[2],
    at(2658, -2991, 'California St'),
    at(3013, -3061, 'California St'),
    at(3542, -3126, 'California St'),
    at(3860, -3161, 'California St'),
    at(4056, -3297, 'The Embarcadero'),
  )
  add(
    'Pacific Getaway',
    'Time trial',
    4900,
    380,
    'Race west through Golden Gate Park to Ocean Beach.',
    spots[6],
    at(606, -1330, 'Steiner St'),
    at(-106, -1415, 'Fulton St'),
    at(-1266, -1430, 'Fulton St'),
    at(-2085, -964, 'John F Kennedy Dr'),
    at(-3496, -849, 'John F Kennedy Dr'),
    at(-4863, -812, 'John F Kennedy Dr'),
    at(-6169, -616, 'Great Hwy'),
  )
  add(
    'Twin Peaks Circuit',
    'Time trial',
    4900,
    445,
    'Follow the switchbacks, then climb back to Twin Peaks.',
    spots[8],
    at(-678, 1346, 'Twin Peaks Blvd'),
    at(-819, 1762, 'Twin Peaks Blvd'),
    at(-501, 1767, 'Twin Peaks Blvd'),
    at(-808, 2024, 'Twin Peaks Blvd'),
    at(-1372, 2481, 'Portola Dr'),
    at(-1813, 1667, 'Laguna Honda Blvd'),
    at(-1981, 1544, 'Clarendon Ave'),
    at(-1279, 884, 'Clarendon Ave'),
    at(-720, 798, 'Twin Peaks Blvd'),
    at(-470, 1021, 'Twin Peaks Blvd'),
    at(-687, 1019, 'Twin Peaks Blvd'),
    spots[8],
  )
  add(
    'Pier Pressure',
    'Time trial',
    4300,
    366,
    'Run the waterfront from the Wharf to the Bay Bridge.',
    spots[4],
    at(3061, -4579, 'The Embarcadero'),
    at(3534, -3996, 'The Embarcadero'),
    at(4034, -3307, 'The Embarcadero'),
    at(4451, -2645, 'The Embarcadero'),
    at(4418, -2376, 'Beale St'),
    at(4996, -3055, 'Bay Bridge'),
    at(5569, -3805, 'Bay Bridge'),
    at(6311, -4655, 'Bay Bridge'),
  )
  add(
    'Mission Vinyl',
    'Delivery',
    2550,
    235,
    'Pick up a crate of records on foot. Deliver it to Haight Street.',
    spots[9],
    at(1871, 999, 'Mission St'),
    at(1521, 376, '18th St'),
    at(1087, 132, 'Church St'),
    at(664, -730, 'Haight St'),
    at(-453, -566, 'Haight St'),
  )
  add(
    'Sunset Sprint',
    'Time trial',
    3650,
    327,
    'Head south along Ocean Beach and return on Sunset Boulevard.',
    at(-6260, -510, 'Great Hwy'),
    at(-6185, 313, 'Great Hwy'),
    at(-6036, 1766, 'Great Hwy'),
    at(-5917, 3184, 'Great Hwy'),
    at(-5325, 3478, 'Sloat Blvd'),
    at(-4789, 2631, 'Sunset Blvd'),
    at(-4862, 1237, 'Sunset Blvd'),
    at(-4922, 155, 'Sunset Blvd'),
  )
  add(
    'Broadway Breakout',
    'Time trial',
    2950,
    165,
    'Drive down Lombard and through North Beach to Sansome Street.',
    spots[3],
    at(1942, -4132, 'Lombard St'),
    at(2439, -4220, 'Lombard St'),
    at(2734, -4072, 'Columbus Ave'),
    at(3184, -3550, 'Broadway'),
    at(3586, -3722, 'Sansome St'),
  )
  tapes.push(
    ...[
      [-3333, -5760, 'Golden Gate Bridge'],
      [-6194, -1604, 'Point Lobos Ave'],
      [-4334, -811, 'John F Kennedy Dr'],
      [-5829, 3084, 'Great Hwy'],
      [-373, 1701, 'Twin Peaks Blvd'],
      [443, -465, 'Haight St'],
      [1288, 1082, 'Dolores St'],
      [3375, 3370, '3rd St'],
      [4380, -1472, 'King St'],
      [4134, -3193, 'The Embarcadero'],
      [2634, -4622, 'Beach St'],
      [103, -3992, 'Lombard St'],
    ].map((args) => at(...args)),
  )
  current = null
}
