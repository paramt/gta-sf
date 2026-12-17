// The evening service concentrates on the entertainment streets. Keep traffic
// live all the way out to the next set of junctions, beyond the visible crowd.
import { inNorthBeach, nearest } from './city.js'
import { rap } from './northRecords.js'

export const extraWalkers = 56

export function rush(p, hour) {
  if (!inNorthBeach(p.x, p.z)) return 0
  return hour === 2 ? 1 : hour === 1 ? 0.71 : 0
}

// A passing stereo is common enough to hear on arrival. No reserved
// hydraulics, and the car at the curb stays still.
export function procession(p) {
  const s = nearest(p.x, p.z, (r) => r.name === 'Columbus Ave' || r.name === 'Broadway')
  if (!s || s.d > 20 || s.road.oneway) return
  const { road: r, t } = s
  const dir = Math.sin(p.yaw) * r.dx + Math.cos(p.yaw) * r.dz < 0 ? 1 : -1
  const placed = new Set()
  let walker = 0
  return (a) => {
    if (a.group === 'ped') {
      const i = walker++
      if (i >= 40) return
      const along = t + dir * (i < 28 ? 4 + Math.floor(i / 2) * 3.71 : -5 - Math.floor((i - 28) / 2) * 4.1)
      if (along < 11 || along > r.len - 11) return
      a.side = i % 3 === 0 ? -1 : 1
      return { r, along, dir: dir * (i % 2 ? 1 : -1) * a.side }
    }
    if (a.group === 'moving' && a.id === 0) {
      const along = t + dir * 36
      if (along > 16 && along < r.len - 16) return { r, along, dir }
    }
    if (a.model !== 'sedan' || placed.has(a.group)) return
    const park = a.group === 'park'
    const along = t + dir * (park ? 18 : r.rail ? 11.5 : 18)
    if (along < 14 || along > r.len - 14 || (park && r.width < 10.3)) return
    placed.add(a.group)
    a.side = 1
    return { r, along, dir: park ? dir : -dir, stereo: !park }
  }
}

// The moving pool covers several blocks. Let at most one driver in that
// entire pool have hydraulics, even when several junctions are backed up.
export function eveningSedan(a, cars, slot, random) {
  const parked = a.mode === 'park'
  a.lowrider = !parked && !slot && random() < 0.04 && !cars.some((c) => c.active && c.lowrider)
  const stereo = slot?.stereo ?? random() < (parked ? 0.035 : 0.22)
  a.stereo = stereo ? 1 + Math.floor(random() * rap.length) : 0
}

// At the transition into a turn the instantaneous heading can point at
// parked cars on the outgoing curb. Check the actual path beyond the bend.
export function clearsCurb(c, b) {
  const e = c.edge
  if (!e.curve || c.travel < e.line - 2 || !e.next) return false
  const next = e.next
  const dx = b.x - next.x,
    dz = b.z - next.z
  return dx * next.dx + dz * next.dz > e.radius + 1.8 && Math.abs(dx * next.dz - dz * next.dx) > 1.99
}

// Group walkers by sidewalk and direction. A short following distance
// gives friends room to pause and stops a column stacking at red lights.
export function footTraffic(crowd) {
  const lanes = new Map()
  for (const a of crowd) {
    a.pace = Infinity
    if (!a.active || a.bike || !a.edge.r.promenade) continue
    const key = 4 * a.edge.r.id + (a.edge.dir > 0 ? 2 : 0) + (a.side > 0 ? 1 : 0)
    if (!lanes.has(key)) lanes.set(key, [])
    lanes.get(key).push(a)
  }
  for (const line of lanes.values()) {
    line.sort((a, b) => a.travel - b.travel)
    for (let i = line.length - 2; i >= 0; i--) {
      const a = line[i],
        b = line[i + 1]
      const gap = b.travel - a.travel
      if (gap < 2.3) a.pace = Math.max(0, Math.min(b.v, b.pace) + 2.35 * (gap - 0.86))
    }
  }
}

// A circular spacing test alone keeps both lanes empty alongside a parked
// car. Let parallel queues fill independently while preserving the long gap
// for cross traffic, transit and vehicles midway through turns.
export function trafficConflict(a, b, park, busy) {
  if (!b.active) return false
  const dx = a.x - b.x,
    dz = a.z - b.z
  if (dx * dx + dz * dz >= (a.halfLength + b.halfLength + (park ? 0.85 : 3.4)) ** 2) return false
  if (!busy || a.transit || b.transit || Math.abs(Math.cos(a.yaw - b.yaw)) < 0.997) return true
  return Math.abs(dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw)) < 2.12
}
