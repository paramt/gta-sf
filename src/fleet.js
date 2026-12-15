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
