import assert from 'node:assert/strict'
import test from 'node:test'
import { loadAddresses } from '../src/addresses.js'
import { loadCity, spots, nearest, dist } from '../src/city.js'
import { searchCity } from '../src/search.js'
import { beginRoute, advance, planSpeed } from '../src/streetRoutes.js'
import { planWaymo, boardWaymo, ridePath, releaseWaymo } from '../src/waymo.js'

await Promise.all([loadCity(), loadAddresses()])

function pickup(parked = true) {
  const start = spots[0]
  const { road, t } = nearest(start.x, start.z)
  const car = {
    waymo: true,
    group: parked ? 'park' : 'moving',
    mode: parked ? 'park' : 'traffic',
    model: parked ? 'ojai' : 'ipace',
    side: 1,
    id: 1,
    halfLength: 2.34,
    speed: 1,
    v: 0,
  }
  beginRoute(car, road, 1, t)
  return car
}

function drive(car, until = (c) => c.ended) {
  const trip = car.trip
  const frames = 30 * (trip.seconds * 2 + 120)
  for (let i = 0; i < frames && !until(car); i++) {
    const { x, z } = car
    const remaining = trip.remaining
    car.v = planSpeed(car, i / 30)
    advance(car, 1 / 30)
    assert.ok(dist(car, { x, z }) < 1.2, 'position jumped between frames')
    assert.ok(trip.remaining <= remaining + 1e-7, 'remaining distance increased')
  }
  assert.ok(until(car), 'failed to make progress to ' + trip.name)
}

test('address, intersection and landmark rides follow directed streets from pickup to a curb', () => {
  for (const address of ['710 Steiner Street', '1655 48th Ave', 'Ferry Building', 'Powell & Market']) {
    const car = pickup()
    const place = searchCity(address, car)[0]
    const edge = car.edge
    const trip = planWaymo(car, place)
    assert.ok(trip)
    assert.equal(car.mode, 'park')
    assert.equal(car.edge, edge)
    assert.equal(car.trip, undefined)
    assert.equal(trip.road, place.road)
    assert.ok(trip.distance > 0 && trip.seconds > 0)
    const path = ridePath(car, trip)
    assert.equal(dist(path[0], car), 0)
    assert.ok(dist(path.at(-1), trip.destination) < 0.01)
    for (let e = trip.edge; e; e = e.next) {
      assert.ok(e.dir === 1 || !e.r.oneway, 'wrong direction on ' + e.r.name)
      if (e.next) assert.equal(e.node, e.next.dir === 1 ? e.next.r.p : e.next.r.q)
    }
    boardWaymo(car, trip)
    assert.equal(car.mode, 'traffic')
    drive(car)
    assert.equal(trip.remaining, 0)
    assert.equal(car.v, 0)
    assert.ok(dist(car, trip.destination) < 0.01)
    assert.ok(dist(car, place.spot) < 12)
    releaseWaymo(car)
    assert.equal(car.mode, 'park')
    assert.equal(car.trip, null)
    assert.equal(car.ended, false)
  }
})

test('previewing a change keeps the original ride intact and updating mid-turn preserves the curve', () => {
  const car = pickup(false)
  const original = planWaymo(car, searchCity('710 Steiner St', car)[0])
  boardWaymo(car, original)
  drive(car, (c) => Math.abs(c.edge.turn) > 0.6 && c.travel > c.edge.line + 1)
  const { edge, travel } = car
  original.rate = 4
  const replacement = planWaymo(car, searchCity('Coit Tower', car)[0])
  assert.equal(car.trip, original)
  assert.equal(car.edge, edge)
  assert.equal(car.travel, travel)
  assert.equal(replacement.edge.curve, edge.curve)
  assert.equal(replacement.rate, 4)
  boardWaymo(car, replacement)
  drive(car)
  assert.ok(dist(car, replacement.destination) < 0.01)
  releaseWaymo(car)
  assert.equal(car.mode, 'traffic')
  assert.equal(car.trip, null)
  assert.ok(car.stopped > 0)
})

test('a Waymo waits on red, then drives on green and can release a passenger early', () => {
  const car = pickup(false)
  boardWaymo(car, planWaymo(car, searchCity('Ferry Building', car)[0]))
  drive(car, (c) => c.edge.plan?.signal && c.travel < c.edge.line)
  const { plan, r } = car.edge
  car.travel = r.len - plan.stop - car.halfLength - 0.55
  car.v = 0
  assert.equal(planSpeed(car, 22 + 13 - plan.offset), 0)
  assert.equal(car.atLight, true)
  assert.ok(planSpeed(car, 22 + 1 - plan.offset) > 0)
  assert.equal(car.atLight, false)
  const { x, z } = car
  releaseWaymo(car)
  assert.equal(dist(car, { x, z }), 0)
  assert.equal(car.trip, null)
  assert.equal(car.mode, 'traffic')
})
