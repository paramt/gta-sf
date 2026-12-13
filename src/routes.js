import { B, NORTH, SOUTH, LEFT, RIGHT, point, dist, clamp, coast } from './city.js'

const nodes = [],
  edges = []
const id = (x, z) => (x - LEFT) * (SOUTH - NORTH + 1) + z - NORTH
function link(a, b) {
  const w = dist(nodes[a], nodes[b])
  nodes[a].roads.push([b, w])
  nodes[b].roads.push([a, w])
  edges.push([a, b])
}
for (let x = LEFT; x <= RIGHT; x++)
  for (let z = NORTH; z <= SOUTH; z++) {
    const key = id(x, z)
    nodes.push({ ...point(x * B, z * B), roads: [] })
    if (x > LEFT) link(key, id(x - 1, z))
    if (z > NORTH) link(key, key - 1)
  }
let end = id(-5, -4)
for (const p of coast) {
  nodes.push({ ...p, roads: [] })
  link(end, nodes.length - 1)
  end = nodes.length - 1
}
link(end, id(6, -4))

export function snap(p) {
  let best = Infinity,
    result
  for (const [a, b] of edges) {
    const u = nodes[a],
      v = nodes[b]
    const dx = v.x - u.x,
      dz = v.z - u.z
    const f = clamp(((p.x - u.x) * dx + (p.z - u.z) * dz) / (dx * dx + dz * dz), 0, 1)
    const x = u.x + f * dx,
      z = u.z + f * dz,
      d = (x - p.x) ** 2 + (z - p.z) ** 2
    if (d < best) {
      best = d
      result = { x, z, a, b }
    }
  }
  return result
}
// Cache a shortest-path tree rooted at the current destination.
let destination, cost, next
export function route(from, to) {
  if (!to) return []
  if (!destination || to.x !== destination.x || to.z !== destination.z) {
    destination = { ...to }
    const d = (destination.road = snap(to))
    next = nodes.map(() => -1)
    cost = nodes.map(() => Infinity)
    cost[d.a] = dist(nodes[d.a], d)
    cost[d.b] = dist(nodes[d.b], d)
    const open = new Set([d.a, d.b])
    while (open.size) {
      let u = -1
      for (let e of open) if (u === -1 || cost[e] < cost[u]) u = e
      open.delete(u)
      for (const [v, w] of nodes[u].roads)
        if (cost[v] > cost[u] + w) {
          cost[v] = cost[u] + w
          next[v] = u
          open.add(v)
        }
    }
  }
  const { road } = destination,
    start = snap(from),
    { a, b } = start
  const path = [from, start]
  if (a !== road.a || b !== road.b) {
    let n = cost[a] + dist(start, nodes[a]) < cost[b] + dist(start, nodes[b]) ? a : b
    while (n !== -1) {
      path.push(nodes[n])
      n = next[n]
    }
  }
  path.push(road, to)
  return path
}
export const missions = [
  {
    name: 'Golden Gate Run',
    type: 'Time trial',
    pay: 2800,
    time: 95,
    angle: 0,
    intro: 'Beat the clock to Marin. Follow the gold gates.',
    path: [
      [2, -97.5],
      [2, -252],
      [0, -336],
      [-168, -338],
      [-420, -336],
      [-423, -428],
      [-334, -504],
      [-33, -607],
      [270, -710],
      [442, -783],
      [555, -795],
    ],
  },
  {
    name: 'Cable Car Courier',
    type: 'Delivery',
    pay: 1750,
    time: 125,
    angle: Math.PI,
    intro: 'Pick up the parcel on foot, then drive to Embarcadero.',
    path: [
      [-170, -248],
      [-178, -212],
      [-168, 252],
      [84, 254],
      [336, 252],
      [504, 252],
      [588, 84],
      [598, -58],
    ],
  },
  {
    name: 'Pacific Getaway',
    type: 'Escape',
    pay: 3600,
    time: 120,
    angle: Math.PI / 2,
    intro: 'Reach Ocean Beach, then shake the patrol.',
    path: [
      [335, 84],
      [84, 84],
      [-168, 84],
      [-420, 84],
      [-588, 84],
      [-588, 336],
    ],
  },
  {
    name: 'Twin Peaks Circuit',
    type: 'Time trial',
    pay: 4200,
    time: 117,
    angle: -Math.PI / 2,
    intro: 'Climb Twin Peaks and loop back through the park.',
    path: [
      [-420, 338],
      [-168, 338],
      [-168, 504],
      [-168, 672],
      [84, 672],
      [84, 420],
      [84, 168],
      [-252, 168],
      [-420, 168],
      [-420, 336],
    ],
  },
]
for (const m of missions) {
  m.path = m.path.map(([x, z]) => point(x, z))
  Object.assign(m, m.path[0])
  m.legs = m.path.slice(1).map((q, i) => route(m.path[i], q))
}
export const tapes = [
  [-6, -160],
  [91, -332],
  [174, -157],
  [415, 89],
  [497, 234],
  [80, 416],
  [-124, 499],
  [-338, 276],
  [-584, 223],
  [-248, -79],
  [-418, -399],
  [610, -755],
].map(([x, z]) => point(x, z))
