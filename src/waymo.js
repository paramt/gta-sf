import { clamp, nearest, project, roadsNear } from './city.js'
import { drivingLegs } from './routes.js'
import { directed, laneShift, prepare } from './streetRoutes.js'

// Passenger routing uses the same directed lanes, junction geometry and
// signal plans as the surrounding traffic. Planning never mutates the
// live car, including when a rider previews then cancels a change.
const accessible = (r) => r.p.main && !r.bridge && !r.kind.startsWith('motorway')
const position = (edge, travel, shift = 0) => ({
  x: edge.x + edge.dx * travel - edge.dz * shift,
  z: edge.z + edge.dz * travel + edge.dx * shift,
})
const lateral = (c, e) => (c.z - e.z) * e.dx - (c.x - e.x) * e.dz

function dropOff(spot, road) {
  const end = project(spot.x, spot.z, road)
  // Don't stop in an intersection, even for a search such as Powell & Market.
  const inset = Math.min(9, road.len * 0.25)
  end.t = clamp(end.t, inset, road.len - inset)
  return end
}
function merge(edge, start, from, to) {
  const span = Math.min(15, (edge.line - start) / (from && to ? 2 : 1))
  if (span > 0.01) edge.merge = { start, end: edge.line, span, from, to }
}

export function planWaymo(car, place) {
  if (!car?.waymo || !car.edge || !place?.spot) return null
  const { spot, name } = place
  const actor = { mode: 'traffic', side: car.side, id: car.id }
  const current = car.edge
  // Once inside a curve, finish the turn before making a new decision.
  const turning = current.curve && car.travel >= current.line
  const start = turning ? current.next : current
  const travel = turning ? current.radius : car.travel
  const first = directed(actor, start.r, start.dir)
  const preferred =
    place.road && accessible(place.road) ? place.road : nearest(spot.x, spot.z, accessible)?.road
  if (!preferred) return null
  let end = dropOff(spot, preferred)
  let legs = drivingLegs(first, travel, end)
  if (!legs) {
    // There are a few surveyed dead-end one-way links. Try a neighbouring
    // street reachable in the allowed direction, never drive the wrong way.
    const nearby = roadsNear(spot.x, spot.z, 75)
      .filter((r) => r !== preferred && accessible(r))
      .map((r) => dropOff(spot, r))
      .filter((p) => p.d < 75)
      .sort((a, b) => a.d - b.d)
    for (const alt of nearby.slice(0, 4)) {
      legs = drivingLegs(first, travel, alt)
      if (legs) {
        end = alt
        break
      }
    }
  }
  if (!legs) return null
  const edges = [first, ...legs.map(({ r, dir }) => directed(actor, r, dir))]
  const last = edges.at(-1)
  const stop = last.dir === 1 ? end.t : last.r.len - end.t
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]
    const left = e.r.len - (i === 0 ? travel : 0)
    const limit = Math.min(left * 0.85, i === edges.length - 2 ? stop * 0.68 : Infinity)
    prepare(actor, e, edges[i + 1] ?? null, limit)
  }
  last.line = last.length = stop
  const pullOut = turning ? 0 : lateral(car, first)
  const entry = edges.length === 1 ? travel : edges.at(-2).radius
  const pullIn = clamp(
    last.r.width / 2 - 1.38 - last.offset,
    0,
    Math.min(3.6, Math.max(0, stop - entry) * 0.31),
  )
  if (first !== last && Math.abs(pullOut) > 0.001) merge(first, travel, pullOut, 0)
  merge(last, entry, first === last ? pullOut : 0, pullIn)
  if (turning) edges.unshift({ ...current, next: first })
  let seconds = 0
  for (let i = edges.length - 1; i >= 0; i--) {
    const e = edges[i]
    e.after = e.next ? e.next.length - e.radius + e.next.after : 0
    const length = e.length - (i === 0 ? car.travel : edges[i - 1].radius)
    seconds += length / (e.r.kind === 'motorway' ? 20 : 9) + (e.plan?.signal ? 4 : 0)
  }
  const edge = edges[0]
  const distance = edge.length - car.travel + edge.after
  const destination = { ...position(last, stop, pullIn), name }
  const trip = {
    name,
    edge,
    destination,
    road: last.r,
    distance,
    remaining: distance,
    seconds: seconds + 3,
    rate: car.trip?.rate ?? 1,
  }
  if (turning && car.trip?.pass) {
    const { pass, remaining } = car.trip
    trip.pass = { ...pass, start: pass.start - remaining + distance }
  }
  return trip
}

// Use the same turn points for preview, radar and full map. Discard passed
// corners on the live route without re-running a shortest-path search.
export function ridePath(car, trip = car.trip) {
  const points = [{ x: car.x, z: car.z }]
  let travel = car.travel
  for (let edge = trip === car.trip ? car.edge : trip.edge; edge; edge = edge.next) {
    if (travel < edge.line) points.push(position(edge, edge.line, laneShift(edge, edge.line)))
    if (edge.curve) {
      for (let i = 3; i < edge.curve.length; i += 3)
        if (edge.curve[i + 2] > travel) points.push({ x: edge.curve[i], z: edge.curve[i + 1] })
    }
    travel = edge.radius
  }
  return points
}

export function boardWaymo(car, trip) {
  car.trip = trip
  car.edge = trip.edge
  car.mode = 'traffic'
  car.station = Infinity
  car.ended = false
  car.stopped = car.blocked = 0
  car.cruise = car.v
}

// Relinquish the itinerary, keeping the car exactly where its simulation
// left it. Cars from the moving pool return to ambient traffic after a stop.
export function releaseWaymo(car) {
  const arrived = car.ended
  car.trip = null
  car.ended = false
  car.indicator = 0
  car.stopped = 2.4
  car.v = car.cruise = 0
  car.brake = true
  if (!arrived && car.edge.next) return
  if (car.group === 'park') {
    car.mode = 'park'
    return
  }
  const e = (car.edge = directed(car, car.edge.r, car.edge.dir))
  prepare(car, e, undefined, (e.r.len - car.travel) * 0.85)
  merge(e, car.travel, lateral(car, e), 0)
}
