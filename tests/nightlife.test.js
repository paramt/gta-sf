import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Object3D } from 'three'
import { loadCity, spots, roadDist, nearest, inNorthBeach } from '../src/city.js'
import { cityLots, contactVector } from '../src/districts.js'
import { sidewalkParties } from '../src/northLines.js'
import { northStages } from '../src/northStage.js'
import { streetMix } from '../src/northMix.js'
import { liftCruiser } from '../src/northHydraulics.js'
import { spawnAreas } from '../src/streetRoutes.js'
import { chaseClearance } from '../src/fleet.js'
import { rush, footTraffic, procession, trafficConflict, eveningSedan } from '../src/northTraffic.js'
import { carTrack, dance, jazz, rap, records, license } from '../src/northRecords.js'

await loadCity()
const p = spots.find((s) => s.name === 'North Beach')
const lots = cityLots()
const { stages } = northStages(null, null, lots)
const { groups, clubs } = sidewalkParties(lots, stages)
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

test('club lines stay on the pavement and their collision goes away when the doors close', () => {
  assert.ok(clubs.length >= 17)
  assert.equal(stages.length, 10)
  const crowd = groups.flatMap((g) => g.guests)
  assert.ok(crowd.length > 475)
  const sunset = crowd.filter((a) => a.level < 0.42)
  assert.ok(sunset.length > 300 && sunset.length < crowd.length * 0.93)
  for (const g of clubs) {
    assert.ok(g.guests.length >= 10 && g.ropes.length >= 1, g.name)
    assert.equal(g.guests[0].style, 'host')
    assert.ok(inNorthBeach(g.x, g.z))
    for (const a of g.guests) {
      assert.ok(roadDist(a.x, a.z) > 0.64)
      const block = lots.blocks(a.x, a.z).find((b) => b.schedule === a)
      assert.ok(contactVector(block, a.x, a.z, 0.3))
      a.active = false
      assert.equal(contactVector(block, a.x, a.z, 0.3), undefined)
      a.active = true
    }
  }
  assert.ok(clubs.find((g) => g.site.slot === 161).guests.length > 60)
  for (const name of [
    'Condor Club',
    'Garden of Eden',
    'Hungry i Club',
    'Roaring 20’s',
    'Hustler Club',
    'Centerfolds',
  ]) {
    assert.ok(
      clubs.some((g) => g.name === name),
      name,
    )
  }
  assert.ok(stages.some((a) => distance(p, a) < 16))
})

test('sundown concentrates activity on the main streets with space around the player', () => {
  assert.equal(rush(p, 0), 0)
  assert.ok(rush(p, 2) > rush(p, 1))
  assert.equal(
    rush(
      spots.find((s) => s.name === 'Chinatown'),
      2,
    ),
    0,
  )
  const local = spawnAreas(p, 1),
    day = spawnAreas(p)
  const count = ({ sample }, group) => {
    let n = 0
    for (let i = 0; i < 800; i++) {
      const { r, along } = sample(group)
      const point = { x: r.p.x + along * r.dx, z: r.p.z + along * r.dz }
      if (distance(point, p) < (group === 'ped' ? 60 : 120)) n++
    }
    return n
  }
  for (const type of ['ped', 'moving']) assert.ok(count(local, type) > 1.6 * count(day, type))
  const at = procession({ ...p, yaw: p.angle })
  const { t } = nearest(p.x, p.z, (r) => r.name === 'Columbus Ave')
  for (const group of ['moving', 'park']) {
    const slot = at({ group, id: 3, model: 'sedan' })
    assert.ok(Math.abs(t - slot.along) > 10)
    const sedan = { mode: group === 'park' ? 'park' : 'traffic' }
    eveningSedan(sedan, [], slot, () => 0)
    assert.equal(sedan.lowrider, false)
    assert.equal(!!sedan.stereo, group === 'moving')
    assert.equal(at({ group, id: 4, model: 'sedan' }), undefined)
  }
  const a = { x: 0, z: 0, yaw: 0, halfLength: 2.4 }
  const b = { ...a, x: 2.5, active: true }
  assert.equal(trafficConflict(a, b, false, 1), false)
  assert.equal(trafficConflict(a, { ...b, x: 0.4 }, false, 1), true)
  assert.equal(trafficConflict(a, { ...b, yaw: 1.1 }, false, 1), true)
})

test('a cable car joining the queue behind the player stays behind the camera', () => {
  const cable = { active: true, transit: true, x: 0, z: 9.25, y: 0, yaw: 0, halfLength: 4.4 }
  const distance = (options) =>
    chaseClearance([{ ...cable, ...options }], { x: 0, y: 0, z: 0 }, 0, 7.55, 2.42)
  assert.ok(distance() > 4 && distance() < 4.85)
  assert.ok(distance({ yaw: Math.PI / 2, z: 6 }) < 4.5)
  for (const skip of [{ active: false }, { x: 3 }, { y: -6 }, { z: -7 }]) assert.equal(distance(skip), 7.55)
  assert.equal(chaseClearance([cable], cable, 0, 10, 5), 10)
})

test('a pause holds the line of walkers on one curb only', () => {
  const edge = { r: { id: 7, promenade: true }, dir: 1 }
  const first = { edge, active: true, travel: 6.7, side: 1, v: 0 }
  const next = { ...first, travel: 6, v: 1.5 }
  const other = { ...next, side: -1 }
  footTraffic([first, next, other])
  assert.equal(next.pace, 0)
  assert.equal(other.pace, Infinity)
  first.v = 1.7
  footTraffic([first, next, other])
  assert.ok(next.pace > 1)
})

test('hydraulics are rare, independent of stereo choice and limited across the moving pool', () => {
  let count = 0
  for (let i = 0; i < 1000; i++) {
    const sedan = { mode: 'traffic' }
    eveningSedan(sedan, [], null, () => i / 1000)
    if (sedan.lowrider) count++
    const parked = { mode: 'park' }
    eveningSedan(parked, [], null, () => i / 1000)
    assert.equal(parked.lowrider, false)
  }
  assert.equal(count, 40)
  const first = { active: true, mode: 'traffic' }
  const rolls = [0, 0.9]
  eveningSedan(first, [], null, () => rolls.shift())
  assert.ok(first.lowrider && !first.stereo)
  const second = { active: true, mode: 'traffic' }
  eveningSedan(second, [first], null, () => 0)
  assert.ok(!second.lowrider && second.stereo)
  first.active = false
  eveningSedan(second, [first], null, () => 0)
  assert.ok(second.lowrider)
})

test('a lowrider lifts gently, settles and stays level most of the time', () => {
  const body = new Object3D()
  const car = { body, v: 0, mode: 'traffic', lowrider: true, stereo: 1, paintIndex: 0 }
  const heights = []
  for (let i = 0; i < 60 * 60; i++) {
    body.position.y = body.rotation.x = body.rotation.z = 0
    liftCruiser(car, i / 60, true, 1, i % 2)
    heights.push(body.position.y)
    assert.equal(body.rotation.z, 0)
    assert.ok(Math.abs(body.rotation.x) < 0.052)
    if (i) assert.ok(Math.abs(heights[i] - heights[i - 1]) < 0.004)
  }
  assert.ok(Math.max(...heights) > 0.08 && Math.max(...heights) < 0.1)
  assert.ok(heights.filter((y) => y > 0.001).length / heights.length < 0.15)
  for (const overrides of [{ v: 5 }, { mode: 'park' }, { mode: 'controlled' }, { lowrider: false }]) {
    body.position.y = body.rotation.x = 0
    liftCruiser({ ...car, ...overrides }, 0.8, true, 1, 1)
    assert.equal(body.position.y, 0)
    assert.equal(body.rotation.x, 0)
  }
  liftCruiser(car, 0.8, false, 1, 1)
  liftCruiser(car, 0.8, true, 60 ** 2, 1)
  assert.equal(body.position.y, 0)
  assert.equal(car.bass, 0)
})

test('bands, clubs and car stereos have separate credited recordings', async () => {
  assert.deepEqual(new Set(stages.map((s) => records[s.track])), new Set(jazz))
  assert.deepEqual(new Set(clubs.map((c) => records[c.track])), new Set(dance))
  assert.deepEqual(
    rap.map((_, i) => records[carTrack(i + 1)]),
    rap,
  )
  assert.equal(new Set(records.map((r) => r.id)).size, records.length)
  await Promise.all(
    records.map(async ({ id, artist, url }) => {
      const file = await readFile('src/sounds/' + id + '.mp3')
      const header = file.subarray(0, 1024)
      assert.ok(header.includes(license) && header.includes(url) && header.includes(artist), id)
    }),
  )
})

test('the same street music follows the car, pans, filters and gives way to the band', () => {
  const a = { ...p, active: true, mode: 'traffic', stereo: 1, id: 3, group: 'moving', paintIndex: 8 }
  const g = {
    city: { nightlife: { groups, stages, clubs } },
    actors: { cars: [a], crowd: [] },
    p,
    profile: { night: 2 },
  }
  const car = () => streetMix(g, p, 0).find((c) => c.role === 'car')
  a.x = p.x + 3
  const near = car()
  assert.ok(near.pan > 0 && near.gain > 0.75)
  assert.equal(records[near.track], rap[0])
  a.stereo = 2
  assert.equal(records[car().track], rap[1])
  a.stereo = 1
  a.x = p.x - 13
  const far = car()
  assert.ok(far.pan < 0 && far.gain < near.gain && far.cutoff < near.cutoff)
  g.cockpit = true
  assert.ok(car().cutoff < far.cutoff)
  g.cockpit = false
  g.car = a
  assert.equal(car(), undefined)
  for (const s of stages) assert.equal(streetMix(g, s)[0].key, s.name)
  g.inside = true
  assert.deepEqual(streetMix(g), [])
  g.inside = false
  g.profile.night = 0
  assert.deepEqual(streetMix(g), [])
})

test('all eight summer looks use matching joints and small distant meshes', async () => {
  const [hi, lo] = await Promise.all(
    ['nightwear', 'nightwear-low'].map(async (name) => {
      const f = await readFile('public/models/' + name + '.glb')
      return (await new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), ''))
        .scene
    }),
  )
  for (let i = 0; i < 8; i++) {
    let tris = 0
    for (const part of ['body', 'legL', 'legR', 'shinL', 'shinR', 'armL', 'armR', 'forearmL', 'forearmR']) {
      const name = 'look' + i + '_' + part,
        mesh = hi.getObjectByName(name),
        proxy = lo.getObjectByName(name)
      assert.ok(mesh.position.distanceTo(proxy.position) < 0.001)
      assert.ok(mesh.geometry.attributes._dye && proxy.geometry.attributes._dye)
      tris += proxy.geometry.index.count / 3
    }
    assert.ok(tris > 700 && tris < 1700)
  }
})
