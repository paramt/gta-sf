export const carNames = {
  hero: 'Comet GT',
  sedan: 'Sierra',
  police: 'Patrol V8',
  van: 'Pacific Van',
  compact: 'Mini Sport',
  taxi: 'City Cab',
  bus: 'Muni',
  streetcar: 'Cable Car',
  ipace: 'Waymo Jaguar I-PACE',
  ojai: 'Waymo Ojai',
}
export const groupSizes = { moving: 72, park: 113, bus: 4, rail: 4, ped: 86, bike: 12 }
const civilian = ['sedan', 'compact', 'van', 'taxi', 'sedan', 'compact', 'sedan', 'van']

// Pools fill from the front and recycle in place. Stagger the two models so
// even lightly populated areas get a mix, keeping slot zero for taxi fares.
export function trafficModel(group, i, pick) {
  if (group === 'bus') return 'bus'
  if (group === 'rail') return 'streetcar'
  if (i === 0) return 'taxi'
  const ordinary = pick(civilian)
  const slot = i % 10
  if (group === 'moving') {
    if (slot === 2) return 'ipace'
    if (slot === 7) return 'ojai'
  } else if (group === 'park') {
    if (slot === 1) return 'ojai'
    if (slot === 6) return 'ipace'
  }
  return ordinary
}

// A passing Waymo shouldn't take the prompt from a bus or cable car the
// player is standing next to. Measure proximity along the whole cabin.
export function nearestRide(cars, p) {
  let ride = null
  let closest = 3.4 ** 2
  for (const c of cars) {
    if (!c.active || (!c.transit && !c.waymo) || c.ended) continue
    if (c.mode !== 'traffic' && !(c.waymo && c.mode === 'park')) continue
    if (Math.abs(c.y - p.y) >= 2.65) continue
    const dx = p.x - c.x,
      dz = p.z - c.z
    const x = Math.sin(c.yaw),
      z = Math.cos(c.yaw)
    const along = Math.min(c.halfLength, Math.max(-c.halfLength, dx * x + dz * z))
    const distance = (dx - along * x) ** 2 + (dz - along * z) ** 2
    if (distance < closest) {
      closest = distance
      ride = c
    }
  }
  return ride
}

// In stop-and-go traffic the chase camera can end up inside the cable car
// behind us. Clip the boom against the actual direction of each tall vehicle.
export function chaseClearance(cars, p, yaw, distance, height) {
  let clear = distance
  for (const c of cars) {
    if (!c.active || c === p || !(c.transit || c.lowrider || c.model === 'van' || c.waymo)) continue
    const dx = c.x - p.x,
      dz = c.z - p.z
    if (dx * dx + dz * dz > (distance + c.halfLength + 2) ** 2 || c.y - p.y > 4) continue
    const sin = Math.sin(c.yaw),
      cos = Math.cos(c.yaw)
    const side = dx * cos - dz * sin,
      along = dx * sin + dz * cos
    const width = c.transit ? 1.64 : 1.33,
      length = c.halfLength + 0.31
    const x = Math.sin(yaw - c.yaw) || 1e-9,
      z = Math.cos(yaw - c.yaw) || 1e-9
    const u = side / x,
      v = along / z,
      w = width / Math.abs(x),
      l = length / Math.abs(z)
    const near = Math.max(u - w, v - l)
    if (near >= clear || near <= 0 || near > Math.min(u + w, v + l)) continue
    const roof = c.transit ? 3.82 : c.lowrider ? 1.83 : 2.19
    if (c.y + roof + 0.23 < p.y + 1.3 + ((height - 1.3) * near) / distance) continue
    clear = near
  }
  return clear
}
