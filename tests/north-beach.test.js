import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import {
  loadCity,
  ground,
  nearest,
  roadDist,
  sidewalkRise,
  spots,
  cornerSetback,
  inNorthBeach,
} from '../src/city.js'
import { cityLots } from '../src/districts.js'
import { sightline } from '../src/sightline.js'
import { searchCity } from '../src/search.js'
import { standards } from '../src/northAvenue.js'
import { retailSites, directory } from '../src/northDirectory.js'
import { inWashingtonSquare } from '../src/northPark.js'
import { crossingName } from '../src/northSigns.js'
import { wetMirror } from '../src/wetMirror.js'

await loadCity()
const lots = cityLots()
const start = spots.find((s) => s.name === 'North Beach')

test('North Beach is a single travel destination on Columbus with unique 3D views', () => {
  const { road } = nearest(start.x, start.z)
  assert.equal(road.name, 'Columbus Ave')
  assert.ok(roadDist(start.x, start.z) < -3)
  assert.ok(Math.sin(start.angle) > 0.7 && Math.cos(start.angle) > 0.6)
  for (const [name, id] of [
    ['North Beach'],
    ['Saints Peter and Paul Church', 1265],
    ['Sentinel Building', 46496],
    ['Washington Square'],
  ]) {
    const matches = searchCity(name, start, lots)
    assert.equal(matches[0].name, name)
    assert.equal(matches.filter((m) => m.name === name).length, 1)
    const { target, spot } = matches[0]
    if (id) {
      assert.equal(target.id, id)
      assert.equal(target.special.name, name)
      assert.ok(target.h >= 32)
    } else if (name === start.name) assert.deepEqual(spot, start)
    const lens = sightline(lots, target, name, 16 / 9)
    assert.ok(lens.y > ground(lens.x, lens.z))
    assert.ok(lens.fov > 30 && lens.fov <= 82)
    assert.ok(Number.isFinite(lens.yaw + lens.pitch))
  }
  assert.ok(inWashingtonSquare(2630, -3960))
  assert.ok(!inWashingtonSquare(start.x, start.z))
})

test('shop runs use valid surveyed walls and leave the two landmark models intact', () => {
  const sites = retailSites(lots)
  assert.ok(sites.length >= 180 && new Set(sites.map((s) => s.b.id)).size >= 80)
  assert.ok(sites.filter((s) => s.blade).length >= 45)
  for (const s of sites) {
    assert.ok(!s.b.special && !s.b.venue)
    assert.ok(s.width > 3.4 && s.setback > 0 && s.setback < 10)
    assert.ok(Math.abs(Math.hypot(s.nx, s.nz) - 1) < 0.002)
    assert.ok(Number.isFinite(s.x + s.z))
  }
  for (const name of ['Vesuvio', 'CITY LIGHTS', 'Caffè Greco', 'Molinari', 'Liguria Bakery'])
    assert.ok(
      sites.some((s) => s.name.toLowerCase() === name.toLowerCase()),
      name,
    )
})

test('Columbus standards clear the lanes and their signs follow the real crossings', () => {
  const pairs = standards()
  assert.ok(pairs.filter((pair) => pair.length === 2).length >= 20)
  for (const { x, y, z } of pairs.flat()) {
    assert.ok(roadDist(x, z) > 0.7)
    assert.equal(y, ground(x, z) + sidewalkRise(x, z))
  }
  const columbus = (x, z) => nearest(x, z, (r) => r.name === 'Columbus Ave').road
  const green = columbus(2758, -3806)
  assert.equal(crossingName(green.q, green), 'Green St')
  const kearny = nearest(3060, -3526, (r) => r.name === 'Kearny St').road
  assert.ok(inNorthBeach((kearny.p.x + kearny.q.x) / 2, (kearny.p.z + kearny.q.z) / 2))
  // The acute corner used to run through the southbound carriageway.
  const reach = cornerSetback(kearny, kearny.q, kearny.width * 0.5)
  assert.ok(reach > 18 && reach < 21)
  const t = kearny.len - reach
  const at = nearest(
    kearny.p.x + kearny.dx * t - kearny.dz * 5,
    kearny.p.z + kearny.dz * t + kearny.dx * 5,
    (r) => r.name === 'Columbus Ave',
  )
  assert.ok(Math.abs(at.d - at.road.width / 2) < 0.02)
})

test('the Vallejo curb clears the passing lane even across the short alley connector', () => {
  const { road, t } = nearest(2819.58, -3743.54, (r) => r.name === 'Vallejo St')
  const reach = cornerSetback(road, road.p, road.width / 2)
  assert.ok(reach > t + 3 && reach < 10)
  assert.ok(cornerSetback(road, road.p, -road.width / 2) < t)
})

test('local Blender models expose the mesh groups consumed by the renderer', async () => {
  const models = {
    northchurch: ['Belfry', 'Carving', 'Masonry'],
    northpark: ['SquareDog', 'SquareSign', 'SquareFountain', 'BayGull', 'SquareBench'],
    northsentinel: ['Cafe', 'ColumbusTower', 'Sashes'],
    northtrim: ['Dentils', 'Lintel', 'Pediment', 'SillRail'],
  }
  await Promise.all(
    Object.entries(models).map(async ([file, names]) => {
      const glb = await readFile('public/models/' + file + '.glb')
      assert.equal(glb.readUInt32LE(8), glb.length)
      const manifest = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)))
      for (const name of names) {
        const node = manifest.nodes.find((n) => n.name === name)
        const group = manifest.meshes[node.mesh].primitives[0]
        assert.ok(manifest.accessors[group.indices].count >= 3)
        assert.ok(manifest.accessors[group.attributes.COLOR_0])
      }
    }),
  )
})

test('wet mirror follows street grade, clips foundations, skips dry and aerial views and restores shadows', () => {
  const camera = new T.PerspectiveCamera(54, 16 / 9, 0.22, 35000)
  const size = new T.Vector2(1280, 720)
  camera.position.set(start.x, ground(start.x, start.z) + 2.3, start.z)
  camera.rotation.set(-0.117, start.angle, 0, 'YXZ')
  const forward = camera.getWorldDirection(new T.Vector3())
  const anchor = camera.position.clone().addScaledVector(forward, 8)
  anchor.y = ground(anchor.x, anchor.z)
  let draws = 0
  const renderer = {
    shadowMap: { autoUpdate: true },
    setRenderTarget(target) {
      assert.ok(target.width <= 896)
    },
    render(_, mirror) {
      draws++
      assert.equal(this.shadowMap.autoUpdate, false)
      assert.ok(mirror.position.y < ground(start.x, start.z))
      assert.ok(
        anchor
          .clone()
          .add(new T.Vector3(0, 1, 0))
          .project(mirror).z > -1,
      )
      assert.ok(
        anchor
          .clone()
          .add(new T.Vector3(0, -1, 0))
          .project(mirror).z < -1,
      )
    },
  }
  const wet = wetMirror(renderer, T.HalfFloatType)
  wet.draw({}, camera, size, 0)
  assert.equal(draws, 0)
  wet.draw({}, camera, size, 1)
  assert.equal(draws, 1)
  assert.equal(wet.uniforms.mirrorWeight.value, 1)
  assert.ok(renderer.shadowMap.autoUpdate)
  const local = new T.Vector4(...anchor, 1).applyMatrix4(camera.matrixWorldInverse)
  assert.ok(Math.abs(wet.uniforms.mirrorPlane.value.dot(local)) < 1e-6)
  // The same world point should sample the same captured texel between
  // updates, even though the camera has moved.
  const original = local.clone().applyMatrix4(wet.uniforms.mirrorProject.value)
  camera.position.x += 0.2
  wet.draw({}, camera, size, 1, 0.01, 30)
  assert.equal(draws, 1)
  const projected = new T.Vector4(...anchor, 1)
    .applyMatrix4(camera.matrixWorldInverse)
    .applyMatrix4(wet.uniforms.mirrorProject.value)
  assert.ok(projected.sub(original).length() < 1e-6)
  wet.draw({}, camera, size, 1, 0.034, 30)
  assert.equal(draws, 2)
  camera.position.x += 1
  wet.draw({}, camera, size, 1, 0.04, 30)
  assert.equal(draws, 3)
  camera.position.y += 60
  wet.draw({}, camera, size, 1)
  assert.equal(draws, 3)
  assert.equal(wet.uniforms.mirrorWeight.value, 0)
})

test('every directory entry has a corresponding wall, local palette and evidence type', () => {
  const sites = retailSites(lots)
  const keys = sites.map((s) => String(s.slot))
  assert.deepEqual(keys.sort(), Object.keys(directory).sort())
  assert.equal(retailSites(lots), sites)
  assert.ok(sites.length >= 330 && new Set(sites.map((s) => s.b.id)).size >= 165)
  assert.ok(sites.filter((s) => s.front.photo).length >= 315)
  for (const s of sites) {
    const f = s.front
    assert.ok(f.note?.length > 10 && f.title && f.display, s.name)
    if (f.photo) assert.match(f.photo, /^https?:\/\//, s.name)
    else assert.equal(f.fit, 'inferred', s.name)
    assert.ok(['photo', 'return', 'nearby', 'historic', 'inferred'].includes(f.fit || 'photo'))
    for (const color of [f.base, f.trim, f.ink, f.cloth, f.neon])
      assert.match(color, /^#[0-9a-f]{6}$/i, s.name)
    assert.ok(s.door < 0 ? s.doorU === null : Math.abs(s.doorU) < s.width * 0.5, s.name)
  }
})

test('a business lookup frames its own wall, including accents, shop aliases and dual-use corners', () => {
  for (const [query, slot] of [
    ['Condor', '3161/9/0'],
    ['Roaring 20s', '12648/9/2'],
    ['hungry i', '12648/9/0'],
    ['Garden of Eden', '44604/-171/0'],
    ['Hustler Club', '3640/99/1'],
    ['Centerfolds', '8142/-171/0'],
    ['City Lights', 34],
    ['Vesuvio', 181],
    ['Molinari Delicatessen', 23],
    ['Cafe Trieste', 158],
    ['caffe greco', 19],
    ['Big Als', '17675/9/0'],
    ['Gino and Carlo', '34483/9/0'],
    ['V & J Cafe', '18702/9/0'],
  ]) {
    const { target, name } = searchCity(query, start, lots)[0]
    const wall = target.frontage
    assert.equal(wall?.slot, slot, query)
    const lens = sightline(lots, target, name, 16 / 9)
    assert.ok((lens.x - wall.x) * wall.nx + (lens.z - wall.z) * wall.nz > 2)
    assert.ok(lens.y > ground(lens.x, lens.z) + 1.5)
    assert.ok(Number.isFinite(lens.yaw + lens.pitch + lens.fov))
  }
})
