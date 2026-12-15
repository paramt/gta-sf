// Project the Digital Curb locations onto each in-game road edge. Only
// evaluate streets in loaded tiles. The same intervals guide street props.
const cells = new Map()
let source,
  byRoad = new WeakMap()
const grid = (v) => Math.floor(v / 32)
export function indexCuts(data) {
  byRoad = new WeakMap()
  source = data
  cells.clear()
  for (let i = 0; i < data.byteLength; i += 20) {
    const key = grid(data.getInt16(i + 8, true) / 4) * 2048 + grid(data.getInt16(i + 10, true) / 4)
    let a = cells.get(key)
    if (!a) cells.set(key, (a = []))
    a.push(i)
  }
}
export function curbCuts(road, side) {
  if (!byRoad.has(road)) {
    const { p, dx, dz, len, width } = road
    const qx = p.x + dx * len,
      qz = p.z + dz * len,
      margin = width * 0.5 + 4
    const list = [[], []]
    if (source && !road.bridge && road.fromY === undefined && width < 28) {
      for (let x = grid(Math.min(p.x, qx) - margin); x <= grid(Math.max(p.x, qx) + margin); x++)
        for (let z = grid(Math.min(p.z, qz) - margin); z <= grid(Math.max(p.z, qz) + margin); z++) {
          const cell = cells.get(x * 2048 + z)
          if (!cell) continue
          for (const i of cell) {
            const u = source.getInt16(i + 8, true) * 0.25 - p.x,
              v = source.getInt16(i + 10, true) * 0.25 - p.z
            const t = dx * u + dz * v,
              lateral = dx * v - dz * u
            if (t < 1 || t > len - 1 || Math.abs(Math.abs(lateral) - width * 0.5) > 3.8) continue
            const yaw = source.getInt16(i + 14, true) * 0.0001
            if ((dz * Math.sin(yaw) - dx * Math.cos(yaw)) * Math.sign(lateral) < 0.91) continue
            const r = Math.min(4.5, source.getInt16(i + 12, true) * 0.05)
            list[Number(lateral > 0)].push({ t, r })
          }
        }
    }
    byRoad.set(road, list)
  }
  return byRoad.get(road)[Number(side > 0)]
}

export function inDriveway(cuts, t, buffer = 0.45) {
  return cuts.some((c) => Math.abs(t - c.t) < c.r + buffer)
}

// Resample the existing Blender curb strip at the driveway jambs. Fill its
// spare sections by bisecting the longest gaps to follow San Francisco hills.
export function curbStations(cuts, a, b, minimum) {
  if (!cuts.length) return null
  const points = [a, b]
  for (const { t, r } of cuts) {
    if (t + r < a || t - r > b) continue
    for (const p of [t - r - 0.35, t - r + 0.29, t + r - 0.29, t + r + 0.35])
      if (p > a && p < b) points.push(p)
  }
  if (points.length === 2) return null
  points.sort((x, y) => x - y)
  const stations = points.filter((x, i) => i === 0 || x - points[i - 1] > 0.04 || x === b)
  const count = Math.min(128, Math.max(minimum, 2 ** Math.ceil(Math.log2(stations.length - 1))))
  if (stations.length > 129) return null
  while (stations.length <= count) {
    let at = 1
    for (let i = 2; i < stations.length; i++)
      if (stations[i] - stations[i - 1] > stations[at] - stations[at - 1]) at = i
    stations.splice(at, 0, (stations[at - 1] + stations[at]) * 0.5)
  }
  return stations.map((t) => ({ t, drop: inDriveway(cuts, t, 0) ? 0.106 : 0 }))
}
