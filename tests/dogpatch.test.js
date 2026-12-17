import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {
  loadCity,
  spots,
  inDogpatch,
  district,
  ground,
  nearest,
  roads,
  roadDist,
  trees,
} from '../src/city.js'
import { cityLots, contactVector } from '../src/districts.js'
import { dpWalk, dpShops } from '../src/dpWalk.js'
import { nearbyTours, landing } from '../src/ctWalk.js'
import { searchCity } from '../src/search.js'
import { sightline } from '../src/sightline.js'
import { dogpatchBlocks } from '../src/dpBlocks.js'
import { block } from '../src/dpKit.js'
import { stops, trackX } from '../src/dpPlan.js'
import { trainPosition, transitCells, rollingStock } from '../src/dpTransit.js'
import { parkCells } from '../src/dpWaterfront.js'
import { directed } from '../src/streetRoutes.js'

await loadCity()
const lots = cityLots()
const start = spots.find((s) => s.name === 'Dogpatch')
const transit = transitCells(lots)
const hit = (x, z, r) => lots.blocks(x, z)?.find((object) => contactVector(object, x, z, r))
test('22nd Street approach, tour, door views, sidewalk and car landings all agree', () => {
  assert.equal(nearest(start.x, start.z).road.name, '22nd St')
  assert.ok(Math.sin(start.angle) > 0.98)
  assert.equal(dpWalk.size, 22)
  assert.equal(dpShops.size, 35)
  for (const [name, s] of [...dpWalk, ...dpShops]) {
    const hits = searchCity(name, start, lots)
    assert.equal(hits[0]?.name, name)
    assert.equal(hits.filter((h) => h.name === name).length, 1, name)
    if (name === start.name) assert.deepEqual(hits[0].spot, start)
    const lens = sightline(lots, hits[0].target, name, 16 / 9)
    assert.ok(lens.y > ground(lens.x, lens.z) + 0.6 && lens.y < ground(lens.x, lens.z) + 5, name)
    assert.ok(!hit(lens.x, lens.z, 0.25), name)
    assert.ok(Number.isFinite(lens.pitch + lens.yaw + lens.fov), name)
    if (!s.foot) continue
    const walk = landing(lots, s)
    assert.ok(walk, name)
    const {
      p: { x, z },
      spot,
      yaw,
    } = walk
    assert.equal(nearbyTours(x, z)[0].stops, dpWalk)
    assert.equal(district(x, z), start.name, name)
    assert.ok(roadDist(x, z) > 0.56, name)
    assert.ok(!hit(spot.x, spot.z, 1), name)
    for (let i = 0; i < trees.length; i += 3) {
      const dx = x - trees[i] / 4,
        dz = z - trees[i + 1] / 4
      if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue
      assert.ok(Math.hypot(dx, dz) > 0.95 && Math.hypot(dx - Math.sin(yaw), dz - Math.cos(yaw)) > 0.95, name)
    }
  }
  assert.equal(searchCity('3rd and 22nd', start, lots)[0].name, '3rd St & 22nd St')
})
test('all local elevations resolve once, the atlas fits, and every mesh has finite attributes', () => {
  const arch = dogpatchBlocks(lots)
  const sites = arch.flatMap((c) => c.list)
  assert.ok(sites.length >= 52)
  assert.equal(new Set(sites.map((b) => b.id)).size, sites.length)
  for (const b of sites) assert.ok(inDogpatch(b.x, b.z), String(b.id))
  const labels = new Set()
  const signs = []
  const kit = {
    material: new T.MeshBasicMaterial(),
    type(...args) {
      labels.add(args.join('|'))
      // Give each lettered quad a distinct marker outside the normal UV range.
      return [1000, 0, 1001, 1]
    },
  }
  for (const c of [...arch, ...transit, ...parkCells()]) {
    const batch = block(kit)
    c.draw(batch)
    const g = batch.finish(c.name).geometry
    assert.ok(g.index.count > 0, c.name)
    for (const attr of Object.values(g.attributes)) {
      assert.equal(attr.count, g.attributes.position.count, c.name)
      assert.ok(attr.array.every(Number.isFinite), c.name)
    }
    const { position, uv, normal } = g.attributes
    for (let i = 0; i < uv.count; i += 4) {
      if (uv.getX(i) !== 1000) continue
      signs.push({
        x: (position.getX(i) + position.getX(i + 2)) / 2,
        z: (position.getZ(i) + position.getZ(i + 2)) / 2,
        nx: normal.getX(i),
        nz: normal.getZ(i),
      })
    }
    g.dispose()
  }
  // A shop in the back of a former machine hall can be tens of metres
  // from the parcel center. Search must face an actual nameplate.
  for (const { name, x, z, dx, dz } of dpShops.values()) {
    assert.ok(
      signs.some((s) => Math.hypot(s.x - x, s.z - z) < 0.75 && s.nx * dx + s.nz * dz > 0.97),
      name,
    )
  }
  assert.ok(labels.size >= 100 && labels.size <= 128, String(labels.size))
})
test('no Dogpatch street center crosses an obsolete industrial survey and Third keeps traffic outside the trackway', () => {
  const arterial = roads.filter(
    (r) =>
      inDogpatch(r.p.x, r.p.z) &&
      r.p.main &&
      !r.bridge &&
      !r.kind.startsWith('motorway') &&
      r.kind !== 'service',
  )
  for (const r of arterial) {
    for (let d = 0; d < r.len; d += 1) {
      const x = r.p.x + r.dx * d,
        z = r.p.z + r.dz * d
      assert.ok(!hit(x, z, 1), [r.name, x, z].join(' '))
    }
  }
  const third = roads.filter((r) => r.third)
  assert.equal(third.length, 20)
  for (const r of third) {
    assert.ok(r.oneway)
    for (const [person, dir, radius, low, high] of [
      [{}, 1, 1, 7.3, 7.8],
      [{ mode: 'park' }, 1, 0.94, 10, 10.7],
      [{ type: true, sidewalk: 1 }, 1, 0.25, 12, 12.8],
      [{ type: true, sidewalk: 1 }, -1, 0.25, 12, 12.8],
    ]) {
      const edge = directed(person, r, dir)
      for (let d = 12; d < r.len - 12; d += 1) {
        const x = edge.x + edge.dx * d,
          z = edge.z + edge.dz * d
        const side = (x - trackX(z)) * -Math.sign(r.dz)
        assert.ok(side > low && side < high, [x, z, side].join(' '))
        assert.ok(!hit(x, z, radius), [x, z].join(' '))
      }
    }
  }
})
test('light rail stops at every staggered platform, keeps clear of the adjacent train and releases its collision box', () => {
  for (const [, a, b, side] of stops) {
    const z = (a + b) * 0.5
    const x = trackX(z) + side * 4.445
    assert.ok(hit(x, z, 0.24))
    let dwell = 0
    for (let t = 0; t < 257; t += 0.25) {
      const p = trainPosition(t, side),
        q = trainPosition(t + 0.25, side)
      if (Math.abs(p - z) < 0.2 && q === p) dwell += 0.25
      if (t < 256.75) assert.ok((p - q) * side >= -1e-6 && Math.abs(p - q) < 3)
    }
    assert.ok(dwell >= 11.5, String(z))
  }
  const root = new T.Group()
  for (const name of ['LRV', 'Planet', 'Portal']) {
    const mesh = new T.Mesh()
    mesh.name = name
    root.add(mesh)
  }
  const stock = rollingStock(new T.Scene(), { dogpatch: root }, lots)
  const z = trainPosition(75.7, 1),
    x = trackX(z) + 1.73
  const collides = () => stock.blocks(x, z)?.some((o) => contactVector(o, x, z, 0.23))
  stock.update({ x, z }, 0, true)
  assert.ok(collides())
  assert.ok(!hit(x, z, 0.23))
  stock.update({ x, z }, 31, false)
  assert.ok(!collides())
})
