import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  loadCity,
  spots,
  inChinatown,
  trees,
  nearest,
  ground,
  district,
  sidewalkRise,
  roads,
  roadDist,
  grantCorridor,
} from '../src/city.js'
import { cityLots, contactVector } from '../src/districts.js'
import { sightline } from '../src/sightline.js'
import { searchCity } from '../src/search.js'
import { retailSites } from '../src/northDirectory.js'
import { ctWalk, landing } from '../src/ctWalk.js'
import { ctFronts } from '../src/ctDirectory.js'
import { stalls, registerMarkets } from '../src/ctMarkets.js'
import { grantFixtures, registerFixtures } from '../src/ctStreet.js'
import { fitSidewalks, pathOffset } from '../src/ctPaths.js'
import { inPortsmouth } from '../src/ctSquare.js'
import { gateTests } from './ctGate.js'

await loadCity()
const lots = cityLots()
const start = spots.find((s) => s.name === 'Chinatown')
const { posts, kiosks, strings } = grantFixtures(lots)
registerFixtures(lots, posts, kiosks)
const fixtures = stalls(lots)
registerMarkets(lots, fixtures)
fitSidewalks(lots)
const occupied = (x, z, r) => lots.blocks(x, z)?.some((b) => contactVector(b, x, z, r))
gateTests(lots)

test('Grant starts in the lane and every tour stop has a unique search hit and a clear landing', () => {
  assert.equal(nearest(start.x, start.z).road.name, 'Grant Ave')
  assert.ok(roadDist(start.x, start.z) < -3 && Math.cos(start.angle) > 0.97)
  assert.equal(ctWalk.size, 12)
  for (const [name, stop] of ctWalk) {
    for (const query of [name, stop.caption]) {
      const hits = searchCity(query, start, lots)
      assert.equal(hits[0]?.name, name, query)
      assert.equal(hits.filter((h) => h.name === name).length, 1)
      if (name === start.name) assert.deepEqual(hits[0].spot, start)
      const lens = sightline(lots, hits[0].target, name, 16 / 9)
      assert.ok(lens.y >= ground(lens.x, lens.z) + 0.6, name)
      assert.ok(Number.isFinite(lens.yaw + lens.pitch + lens.fov))
    }
    const dest = landing(lots, stop)
    assert.ok(dest, name)
    const {
      p: { x, z },
      spot,
    } = dest
    assert.ok(inChinatown(x, z))
    // A building collision check alone misses surveyed tree trunks. Cover
    // the landing and the first step of the walking camera.
    const u = x - Math.sin(dest.yaw)
    const v = z - Math.cos(dest.yaw)
    for (let i = 0; i < trees.length; i += 3) {
      const a = trees[i] / 4,
        b = trees[i + 1] / 4
      if (Math.abs(x - a) < 3 && Math.abs(z - b) < 3)
        assert.ok(Math.hypot(x - a, z - b) > 0.95 && Math.hypot(u - a, v - b) > 0.95, name)
    }
    assert.equal(district(x, z), start.name)
    assert.ok(!occupied(spot.x, spot.z, 1), name)
  }
  assert.equal(searchCity('華埠', start, lots)[0].name, start.name)
  assert.equal(searchCity('Old Saint Mary’s Cathedral', start, lots)[0].target.id, 2205)
})

test('shopfronts reserve the landmarks, North Beach, and eight distinct mural walls', () => {
  const { shops, alley } = ctFronts(lots)
  const north = retailSites(lots)
  assert.ok(shops.length >= 440 && new Set(shops.map((s) => s.b.id)).size >= 245)
  assert.ok(shops.filter((s) => s.blade).length >= 200)
  for (const s of [...shops, ...alley]) {
    assert.ok(!s.b.venue && !s.b.special)
    for (const wall of north.filter((a) => a.b === s.b)) {
      assert.equal(wall.front.cornerStreet, s.street)
      assert.ok(Math.abs(s.nx * wall.nx + s.nz * wall.nz) < 0.22)
    }
    assert.ok(s.width > 3.4 && s.setback > 0)
    assert.ok(Math.abs(Math.hypot(s.nx, s.nz) - 1) < 0.001)
    assert.ok(Number.isFinite(s.x + s.z + s.door))
  }
  assert.equal(shops.filter((s) => s.b.id === 10828 && s.street === 'Stockton St').length, 2)
  assert.equal(shops.filter((s) => s.cookie).length, 1)
  assert.deepEqual(
    alley
      .map((s) => s.passage)
      .filter(Number.isInteger)
      .sort(),
    [0, 1, 2, 3, 4, 5, 6, 7],
  )
  for (const name of [
    'Buddha Lounge',
    'Eastern Bakery',
    'The Wok Shop',
    'Golden Gate Fortune Cookie Factory',
  ]) {
    assert.ok(
      shops.some((s) => s.name === name),
      name,
    )
  }
})

test('lanterns hang from the same sag curve as the cords and leave headroom on the hills', () => {
  assert.ok(strings.length >= 60 && strings.flatMap((s) => s.paper).length >= 270)
  for (const { paper, wire, radius } of strings) {
    const root = wire(0)
    assert.ok(wire(radius).y > root.y && wire(-radius).y > root.y)
    const delta = wire(1)
    for (const p of paper) {
      const dx = delta.x - root.x,
        dz = delta.z - root.z
      const u = ((p.x - root.x) * dx + (p.z - root.z) * dz) / (dx * dx + dz * dz)
      assert.ok(Math.abs(p.y - wire(u).y) < 1e-6)
      assert.ok(p.y - 1.5 * p.scale - ground(p.x, p.z) > 4.8)
    }
  }
  assert.ok(posts.length >= 36 && kiosks.length >= 1 && fixtures.length >= 380)
  for (const p of [...posts, ...kiosks, ...fixtures]) {
    assert.ok(roadDist(p.x, p.z) > 0.36)
    assert.equal(p.y, ground(p.x, p.z) + sidewalkRise(p.x, p.z))
  }
})

test('the sidewalks clear the street furniture along both sides of Grant', () => {
  let checked = 0
  for (const r of roads.filter(grantCorridor)) {
    if (r.len < 22) continue
    for (const dir of [-1, 1]) {
      const offset = r.width * 0.5 + 0.51
      const edge = { r, dir, offset }
      const path = r.walkPaths[0]
      for (let i = 19; i < path.length - 19; i++) {
        const t = (i * r.len) / (path.length - 1)
        const inset = dir * (offset + pathOffset(edge, dir === 1 ? t : r.len - t))
        const x = r.p.x + t * r.dx - r.dz * inset,
          z = r.p.z + t * r.dz + r.dx * inset
        assert.ok(!occupied(x, z, 0.245), [x, z].toString())
        checked++
      }
    }
  }
  assert.ok(checked > 1900)
})

test('Grant, Ross Alley and the road under the Kearny footbridge remain passable', () => {
  const route = roads.filter(
    (r) =>
      grantCorridor(r) || r.name === 'Ross Aly' || (r.name === 'Kearny St' && r.p.z < -3210 && r.p.z > -3442),
  )
  assert.ok(route.length > 13 && route.some((r) => r.name === 'Ross Aly'))
  for (const r of route) {
    for (let d = 0; d < r.len; d += 0.42) {
      const x = r.p.x + r.dx * d,
        z = r.p.z + r.dz * d
      assert.ok(!occupied(x, z, 1), r.name + ' ' + x + ',' + z)
    }
  }
  assert.ok(inPortsmouth(3052, -3311) && !occupied(3052, -3311, 1))
  assert.ok(!inPortsmouth(3092, -3334))
})

test('local glTF groups carry the authored vertex colours and finish codes', async () => {
  const groups = {
    ctgate: ['Paifang', 'Crest', 'Carpentry', 'Clay', 'Guardians'],
    ctstreet: [
      'Silk',
      'Fringe',
      'SilkFar',
      'TeaTable',
      'Pavilion',
      'Eaves',
      'DragonPost',
      'DragonWork',
      'Booth',
      'MoonWindow',
      'Camellia',
      'Azalea',
      'Umbrella',
      'Steamers',
      'Greens',
      'Produce',
      'News',
    ],
    cttowers: ['SingChong', 'SingFat', 'OldStMary', 'GrantSkyline', 'Lettering', 'Carpentry', 'Metalwork'],
  }
  await Promise.all(
    Object.entries(groups).map(async ([file, names]) => {
      const bytes = await readFile('public/models/' + file + '.glb')
      assert.equal(bytes.readUInt32LE(8), bytes.length)
      const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
      for (const name of names) {
        const node = gltf.nodes.find((n) => n.name === name)
        assert.ok(node, name)
        const { indices, attributes } = gltf.meshes[node.mesh].primitives[0]
        assert.ok(gltf.accessors[indices].count > 2)
        for (const key of ['COLOR_0', '_FINISH']) assert.ok(gltf.accessors[attributes[key]], name)
      }
    }),
  )
})
