import test from 'node:test'
import assert from 'node:assert/strict'
import {
  district,
  ground,
  inNorthBeach,
  loadCity,
  roadDist,
  sidewalkRise,
  spots,
  trees,
} from '../src/city.js'
import { cityLots, contactVector } from '../src/districts.js'
import { standards } from '../src/northAvenue.js'
import { sidewalkParties } from '../src/northLines.js'
import { northStages } from '../src/northStage.js'
import { northPlaces, northWalk } from '../src/northWalk.js'
import { ctWalk, landing, nearbyTours } from '../src/ctWalk.js'
import { searchCity } from '../src/search.js'
import { sightline } from '../src/sightline.js'

await loadCity()
const lots = cityLots()
const start = spots.find((s) => s.name === 'North Beach')
// Stage and audience colliders default to active before the time-of-day fade.
const { stages } = northStages(null, null, lots)
const { groups } = sidewalkParties(lots, stages)

test('both photo tours stay reachable on the overlapping Broadway sidewalks', () => {
  for (const name of ['Chinatown', 'North Beach']) {
    const { x, z } = spots.find((s) => s.name === name)
    assert.equal(nearbyTours(x, z)[0].name, name)
  }
  assert.deepEqual(nearbyTours(0, 0), [])
  for (const [name, walk] of [
    ['Chinatown', ctWalk],
    ['North Beach', northWalk],
  ]) {
    for (const stop of walk.values()) {
      assert.ok(
        nearbyTours(...stop.foot).some((t) => t.stops === walk && t.name === name),
        stop.name,
      )
    }
  }
  for (const name of ['Broadway Marquee', 'Tosca Cafe'])
    assert.equal(nearbyTours(...northWalk.get(name).foot).length, 2)
})

test('the North Beach search hits lead to street-level views, with one hit for either hotel spelling', () => {
  for (const [name, stop] of northWalk) {
    const hits = searchCity(name, start, lots)
    assert.equal(hits[0].name, name)
    assert.equal(hits.filter((h) => h.name === name).length, 1)
    const lens = sightline(lots, hits[0].target, name, 16 / 9)
    assert.deepEqual([lens.x, lens.y, lens.z], stop.pose.slice(0, 3))
    assert.ok(lens.y > ground(lens.x, lens.z) + 0.64, name)
    assert.ok(Number.isFinite(lens.yaw + lens.pitch + lens.fov))
  }
  for (const query of ['hotel boheme', 'Hôtel Bohème'])
    assert.deepEqual(
      searchCity(query, start, lots).map((h) => h.name),
      ['Hôtel Bohème'],
    )
  for (const place of northPlaces) {
    const { x, z, ids } = place
    assert.ok(
      lots.blocks(x, z)?.some((b) => ids.includes(b.id)),
      place.name,
    )
  }
})

test('night landings clear stages, full queues, trees and standards, with room for the first step', () => {
  assert.ok(stages.some((s) => s.site.slot === 54 && s.active))
  assert.ok(groups.some((g) => g.name === 'CLUB FUGAZI' && g.guests.length > 20))
  const obstacles = [...standards().flat(), ...groups.flatMap((g) => g.ropes.flat())]
  for (let i = 0; i < trees.length; i += 3) {
    const x = trees[i] / 4
    const z = trees[i + 1] / 4
    if (inNorthBeach(x, z)) obstacles.push({ x, z })
  }
  const clear = (x, z, r) => !lots.blocks(x, z)?.some((b) => contactVector(b, x, z, r))
  for (const stop of northWalk.values()) {
    const dest = landing(lots, stop)
    assert.ok(dest, stop.name)
    assert.equal(district(dest.p.x, dest.p.z), 'North Beach', stop.name)
    assert.ok(clear(dest.spot.x, dest.spot.z, 1.2), stop.name)
    for (const step of [0, 0.5, 1]) {
      const x = dest.p.x - Math.sin(dest.yaw) * step
      const z = dest.p.z - Math.cos(dest.yaw) * step
      assert.ok(inNorthBeach(x, z) && roadDist(x, z) > 0.4 && sidewalkRise(x, z), stop.name)
      assert.ok(clear(x, z, 0.45), stop.name)
      assert.ok(
        obstacles.every((o) => Math.hypot(x - o.x, z - o.z) > 0.52),
        stop.name,
      )
    }
  }
})
