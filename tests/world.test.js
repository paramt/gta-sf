import { createHash } from 'node:crypto'
import { monuments } from '../src/icons.js'
import { gx, gz } from '../src/stock.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  loadCity,
  geo,
  coordinates,
  dist,
  ground,
  heightAt,
  roadHeight,
  spans,
  spots,
  venues,
  nodes,
  roads,
  footpaths,
  footprints,
  crowns,
  trees,
  waterfront,
  nearest,
  roadDist,
  district,
} from '../src/city.js'
import { cityLots, contactVector } from '../src/districts.js'
import { initRoutes, missions, tapes, route, snap, pathLength } from '../src/routes.js'
import { confine, drive, reset, walk } from '../src/dynamics.js'
import { searchCity } from '../src/search.js'

await loadCity()
const lots = cityLots()
initRoutes()

test('published survey, street connectivity and city-scale terrain agree', async () => {
  const manifest = JSON.parse(await fs.readFile('tools/survey.json', 'utf8'))
  assert.equal(manifest.buildings, lots.tall.length + lots.tiles.reduce((n, t) => n + t.items.length, 0))
  assert.equal(manifest.segments, roads.length)
  assert.equal(manifest.nodes, nodes.length)
  assert.ok(nodes.filter((n) => n.main).length > nodes.length * 0.975)
  assert.equal(manifest.trails, footpaths.length)
  assert.equal(manifest.trees, trees.length / 3)
  assert.equal(manifest.shorelineFeatures, waterfront.length)
  assert.ok(manifest.lengthMeters > 1_900_000)
  assert.ok(manifest.buildings > 175_000)
  assert.ok(ground(spots[8].x, spots[8].z) > 240)
  assert.equal(nearest(spots[0].x, spots[0].z).road.name, 'Hyde St')
  for (const s of spots) {
    assert.ok(dist(s, geo(...coordinates(s.x, s.z))) < 0.0001)
    assert.ok(roadDist(s.x, s.z) < 0)
    assert.ok(district(s.x, s.z))
  }
})
test('both Blender bridge surfaces agree with physics across each deck', async () => {
  const bytes = await fs.readFile('public/models/landmarks.glb')
  const scene = (
    await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
      '',
    )
  ).scene
  const ray = new T.Raycaster()
  assert.equal(spans.length, 2)
  for (const e of spans) {
    const deck = scene.getObjectByName(e.span === 1 ? 'bridge' : 'bayBridge')
    deck.position.set((e.p.x + e.q.x) * 0.5, e.deck, (e.p.z + e.q.z) * 0.5)
    deck.rotation.y = Math.atan2(-e.dx, -e.dz)
    deck.updateMatrixWorld()
    deck.material.side = T.DoubleSide
    for (let d = 10; d < e.len; d += 141)
      for (const band of [-6, 0, 6]) {
        const x = e.p.x + e.dx * d - band * e.dz,
          z = e.p.z + e.dz * d + band * e.dx
        assert.equal(heightAt(x, z), e.deck)
        ray.set(new T.Vector3(x, e.deck + 7, z), new T.Vector3(0, -1, 0))
        const hits = ray.intersectObject(deck)
        assert.ok(
          hits.some((hit) => Math.abs(hit.point.y - e.deck) < 0.28),
          e.name + ' @ ' + d,
        )
      }
  }
})
test('surface traffic can pass under the approach to the Bay Bridge', () => {
  const bridge = spans.find((r) => r.span === 2)
  const { x, z } = bridge.p
  const street = nearest(x, z, (r) => r.name === 'The Embarcadero')
  assert.ok(roadHeight(street.x, street.z, street.road) < 10)
  assert.ok(heightAt(x, z, 3) < 10)
  assert.equal(heightAt(x, z, bridge.deck), bridge.deck)
  for (const r of roads)
    if (r.fromY !== undefined && r.len > 1) {
      assert.ok(Math.abs(r.fromY - r.toY) < r.len * 0.3)
    }
})
test('mission legs are connected, finite and follow streets', () => {
  assert.equal(missions.length, 8)
  for (const m of missions) {
    assert.ok(m.legs.reduce((d, a) => d + pathLength(a), 0) > 1000)
    for (const [i, leg] of m.legs.entries()) {
      assert.ok(dist(leg[0], m.path[i]) < 0.02)
      assert.ok(dist(leg.at(-1), m.path[i + 1]) < 0.02)
      for (let j = 1; j < leg.length; j++) {
        const a = leg[j - 1],
          b = leg[j]
        const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
        assert.ok(Number.isFinite(middle.x + middle.z))
        assert.ok(dist(middle, snap(middle)) < 4, m.name + ' #' + i)
      }
    }
  }
  for (const p of [...spots, ...tapes, ...venues]) {
    assert.ok(dist(p, snap(p)) < 15)
    const path = route(spots[0], p)
    assert.ok(dist(path.at(-1), p) < 0.01)
  }
})
test('six street entrances and their curbside spawns are accessible', () => {
  assert.equal(venues.length, 6)
  for (const v of venues) {
    for (const p of [v, v.parking]) {
      const q = { ...p }
      assert.ok(confine(q, lots.blocks, 0.39) < 0.001, v.id)
      assert.ok(dist(q, p) < 0.01)
    }
    assert.ok(dist(v, v.parking) < 9)
  }
})
test('steering, reversing, on-foot motion and oriented collisions', () => {
  const p = { model: 'hero' },
    keys = { up: true, left: false, right: false, down: false, space: false }
  const origin = spots[0]
  reset(p, origin.x, origin.z, origin.angle)
  for (let i = 0; i < 225; i++) drive(p, keys, 1 / 90, lots.blocks, () => {})
  assert.ok(p.v > 20 && dist(origin, p) > 25)
  keys.down = true
  keys.up = false
  for (let i = 0; i < 260; i++) drive(p, keys, 1 / 90, lots.blocks, () => {})
  assert.ok(p.v < 0)
  reset(p, origin.x, origin.z, origin.angle)
  for (let i = 0; i < 90; i++) walk(p, keys, 1 / 90, lots.blocks, origin.angle)
  assert.ok(dist(origin, p) > 3)
  const s = Math.SQRT1_2
  const wall = { x: 0, z: 0, w: 1, d: 6, s, c: s, r: 7 }
  assert.ok(contactVector(wall, 3, 3, 0.4))
  assert.equal(contactVector(wall, 3, -3, 0.4), undefined)
})
test('street, landmark, coordinate and pedestrian cross-street searches', () => {
  for (const [text, label] of [
    ['powell and market', 'Powell St & Market St'],
    ['16th & mission', '16th St & Mission St'],
    ['Coit Tower', 'Coit Tower'],
    ['Hyde Street', 'Hyde St'],
    ['Pier 39', 'Pier 39'],
    ['37.791, -122.404', 'Kearny St'],
  ]) {
    const [hit] = searchCity(text, spots[0])
    assert.equal(hit.name, label)
    assert.ok(roadDist(hit.spot.x, hit.spot.z) < 0)
  }
})

test('the game loads the audited city, including all municipal IDs and every imagery tile', async () => {
  const audit = JSON.parse(await fs.readFile('tools/geo/footprint-audit.json', 'utf8'))
  const aerial = JSON.parse(await fs.readFile('tools/geo/aerial-stats.json', 'utf8'))
  const manifest = JSON.parse(await fs.readFile('tools/survey.json', 'utf8'))
  const coverage = manifest.buildingCoverage
  const ids = new Set(lots.all.map((b) => b.id))
  assert.equal(audit.sourceIds, 177023)
  assert.equal(createHash('sha256').update(footprints).digest('hex'), audit.streamSHA256)
  assert.ok(audit.areaWeightedIoU > 0.99)
  for (let i = 1; i <= audit.sourceIds; i++) if (!ids.has(i)) assert.fail('Missing city ID ' + i)
  assert.equal(ids.size, audit.sourceIds + audit.supplementalWayIds)
  assert.equal(lots.all.length, audit.sourceParts + audit.supplementalParts)
  assert.equal(aerial.buildings, lots.all.length)
  assert.equal(aerial.vertices, coverage.perimeterVertices)
  assert.equal(crowns.length / 3, manifest.probableTreeCrowns)
  for (const tile of aerial.tiles) {
    const info = await fs.stat('public/roofs/' + tile + '.webp')
    assert.ok(info.size > 300)
  }
})

test('Blender triangles face up and cover the packed exterior minus every courtyard', async () => {
  let holes = 0,
    triangles = 0
  const view = footprints
  for (const b of lots.all) {
    const x = (i) => view.getInt16(b.offset + i * 4, true)
    const z = (i) => view.getInt16(b.offset + i * 4 + 2, true)
    const index = (j) => (b.nv > 256 ? view.getUint16(b.tri + 2 * j, true) : view.getUint8(b.tri + j))
    let sum = 0,
      first = 0
    if (b.ends) holes += b.ends.length - 1
    for (const end of b.ends || [b.n]) {
      for (let i = first, j = end - 1; i < end; j = i++) {
        sum += x(j) * z(i) - z(j) * x(i)
      }
      first = end
    }
    for (let i = 0; i < b.nt * 3; i += 3) {
      const a = index(i),
        c = index(i + 1),
        d = index(i + 2)
      if (Math.max(a, c, d) >= b.nv) assert.fail('Bad vertex on building ' + b.id)
      const area = (x(c) - x(a)) * (z(d) - z(a)) - (x(d) - x(a)) * (z(c) - z(a))
      if (area >= 0) assert.fail('Inverted roof ' + b.id)
      sum += area
    }
    if (sum !== 0) assert.fail('Roof area differs from footprint ' + b.id)
    triangles += b.nt
  }
  const { buildingCoverage: coverage } = JSON.parse(await fs.readFile('tools/survey.json', 'utf8'))
  assert.equal(holes, coverage.courtyardRings)
  assert.equal(triangles, coverage.roofTriangles)
  const courtyard = lots.all.find((b) => {
    if (!b.ends || b.ends.length !== 2 || b.n - b.ends[0] !== 4 || b.special) return false
    const h = b.ends[0]
    const x = (gx(b, h) + gx(b, h + 2)) * 0.5,
      z = (gz(b, h) + gz(b, h + 2)) * 0.5
    return Math.hypot(x - gx(b, h), z - gz(b, h)) > 4 && !contactVector(b, x, z, 0.35)
  })
  assert.ok(courtyard)
})

test('landmark placements have exported geometry and can be found in the map', async () => {
  const bytes = await fs.readFile('public/models/icons.glb')
  const icons = (
    await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
      '',
    )
  ).scene
  const seen = new Set(lots.all.map((b) => b.special))
  for (const item of monuments) {
    assert.ok(icons.getObjectByName(item.mesh)?.isMesh, item.mesh)
    assert.ok(seen.has(item), item.name)
  }
  assert.equal(searchCity('#548', spots[0], lots)[0].target.id, 548)
  assert.equal(searchCity('Grace Cathedral', spots[0], lots)[0].target.mesh, 'grace')
  assert.ok(searchCity('Painted Ladies', spots[0], lots).some((r) => r.target.mesh === 'steiner722'))
})
