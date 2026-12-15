import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { loadAddresses } from '../src/addresses.js'
import { ground, loadCity, mapFile, nearest, sidewalkRise } from '../src/city.js'
import { cityLots, contactVector } from '../src/districts.js'
import { drivewayFor, homeFor, loadDriveways, styles } from '../src/homes.js'
import { sightline } from '../src/sightline.js'
import { gx, gz } from '../src/stock.js'
import { editsFor, setEdits } from '../src/homeStore.js'
import { gardensFor, loadGardens } from '../src/gardens.js'
import { curbCuts, curbStations, inDriveway } from '../src/curbCuts.js'
import { roads, roadDist } from '../src/city.js'
import { apartmentFace } from '../src/homes.js'
import { projection } from '../src/registration.js'

await Promise.all([loadCity(), loadDriveways()])
await loadAddresses()
const lots = cityLots()
const section = (id) => lots.all.find((b) => b.id === id)

test('a registered elevation keeps all four corners and rejects a folded quad', () => {
  const pins = [
    [0.227, 0.11],
    [0.83, 0.21],
    [0.91, 0.87],
    [0.04, 0.96],
  ]
  const [a, b, c, d, e, f, g, h] = projection(pins)
  for (const [i, [x, y]] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].entries()) {
    const u = (a * x + b * y + c) / (g * x + h * y + 1),
      v = (d * x + e * y + f) / (g * x + h * y + 1)
    assert.ok(Math.hypot(u - pins[i][0], v - pins[i][1]) < 1e-8)
  }
  assert.equal(projection([pins[0], pins[2], pins[1], pins[3]]), null)
  assert.equal(projection([pins[0], pins[0], pins[1], pins[2]]), null)
})

test('local edits stay on one section when a municipal id and origin repeat', async () => {
  const a = lots.all[84577],
    b = lots.all[84614]
  assert.deepEqual([a.id, a.x, a.z], [b.id, b.x, b.z])
  await setEdits(a, { door: '#ff5533' })
  assert.equal(editsFor(a).door, '#ff5533')
  assert.equal(editsFor(b), undefined)
  await setEdits(a, null)
  assert.equal(editsFor(a), undefined)
})

test('a wide apartment face can be selected independently of a narrow house kit', () => {
  const building = section(11708)
  const face = apartmentFace(building, '684 48th Ave')
  assert.ok(face.w > 19 && face.photoOnly)
  assert.equal(homeFor(building), null)
  assert.deepEqual(apartmentFace(building, face.face), face)
})

test('the mapped curb intervals produce supported Blender strip sizes', () => {
  let n = 0
  for (const r of roads) {
    for (const side of [-1, 1]) {
      const cuts = curbCuts(r, side)
      n += cuts.length
      if (!cuts.length) continue
      for (const c of cuts) assert.ok(inDriveway(cuts, c.t))
      const end = Math.min(192, r.len),
        st = curbStations(cuts, 0, end, 8)
      if (!st) continue
      assert.ok(Number.isInteger(Math.log2(st.length - 1)) && st.length <= 129)
      assert.equal(st[0].t, 0)
      assert.equal(st.at(-1).t, end)
      for (let i = 1; i < st.length; i++) assert.ok(st[i].t > st[i - 1].t)
    }
  }
  assert.ok(n > 90000)
})

test('front garden samples have valid section links and clear the street', async () => {
  const [report] = await Promise.all([readFile('tools/geo/garden-stats.json', 'utf8'), loadGardens()])
  let patches = 0,
    sections = 0
  for (const b of lots.all) {
    const plants = gardensFor(b)
    if (!plants.length) continue
    sections++
    for (const p of plants) {
      patches++
      assert.ok(p.h > 0 && p.w > 0 && p.d > 0)
      assert.ok(roadDist(p.x, p.z) > 1)
    }
  }
  const audit = JSON.parse(report)
  assert.deepEqual([patches, sections], [audit.patches, audit.sections])
})

test('driveway matches use the section origin even for nonconsecutive records with the same ID', async () => {
  const [json, file] = await Promise.all([
    readFile('tools/geo/frontage-stats.json', 'utf8'),
    mapFile('frontages'),
  ])
  const audit = JSON.parse(json)
  assert.equal(createHash('sha256').update(new Uint8Array(file)).digest('hex'), audit.sha256)
  assert.equal(file.byteLength, audit.matchedSections * 20)
  const data = new DataView(file)
  const ids = new Set()
  let sharedID
  for (let i = file.byteLength - 20; i >= 0; i -= 20) {
    const id = data.getInt32(i, true)
    const value = (offset) => data.getInt16(i + offset, true)
    const cut = drivewayFor({ id, x: value(4) / 4, z: value(6) / 4 })
    assert.ok(cut, 'Missing section of ' + id)
    assert.equal(cut.cx, value(8) / 4)
    assert.equal(cut.cz, value(10) / 4)
    assert.equal(cut.x, value(16) / 4)
    assert.equal(cut.z, value(18) / 4)
    assert.equal(Math.round(cut.width * 10), value(12))
    const dx = cut.cx - cut.x,
      dz = cut.cz - cut.z
    // Two independently rounded quarter-meter positions can differ by 0.36 m.
    assert.ok(Math.abs(dx * Math.cos(cut.yaw) - dz * Math.sin(cut.yaw)) < 0.36)
    assert.ok(dx * Math.sin(cut.yaw) + dz * Math.cos(cut.yaw) > 0)
    if (id > 0) {
      if (ids.has(id)) sharedID = id
      ids.add(id)
    }
  }
  assert.equal(ids.size, audit.distinctDataSFIds)
  assert.ok(sharedID)
  assert.equal(lots.all.filter(drivewayFor).length, audit.matchedSections)
  assert.equal(drivewayFor({ id: sharedID, x: 0, z: 0 }), undefined)
})

test('the residential pass fits the city while leaving special landmarks intact', () => {
  const designs = new Set()
  let fitted = 0,
    numbered = 0,
    garages = 0
  for (const b of lots.all) {
    const h = homeFor(b)
    if (!h) continue
    assert.ok(!b.special && h.w > 0 && h.height > 0 && h.floors >= 1)
    designs.add(h.style)
    fitted++
    if (h.address) {
      assert.ok(h.address.nx * h.nx + h.address.nz * h.nz > 0.5, 'Side-street address on ' + b.id)
      numbered++
    }
    if (h.garage !== 'none') {
      const cut = h.driveway
      assert.ok(cut && Math.cos(cut.yaw - h.yaw) >= 0.8, 'Side-street driveway on ' + b.id)
      assert.ok((cut.cx - h.x) * h.nx + (cut.cz - h.z) * h.nz > 0, 'Driveway behind ' + b.id)
      garages++
    }
  }
  assert.deepEqual(designs, new Set(styles))
  assert.ok(fitted > 115000 && numbered > 110000 && garages > 80000)
})

test('a side-street curb cut leaves the entrance facing Alta Mar Way', () => {
  const b = section(131373)
  const h = homeFor(b)
  assert.equal(h.address.street, 'Alta Mar Way')
  assert.ok(h.address.nx * h.nx + h.address.nz * h.nz > 0.99)
  assert.ok(Math.abs(Math.cos(drivewayFor(b).yaw - h.yaw)) < 0.1)
  assert.equal(h.garage, 'none')
})

test('uphill and downhill homes fit the surveyed wall', () => {
  for (const [id, side] of [
    [65923, 'left'],
    [44653, 'right'],
  ]) {
    const b = section(id)
    const h = homeFor(b)
    const { x, z, nx, nz, w, height, y } = h
    assert.ok(Math.abs(b.y - y) > 1)
    assert.ok(Math.abs(y - ground(x, z) - sidewalkRise(x, z)) < 0.15)
    assert.ok(Math.abs(y + height - b.y - b.h) < 0.2)
    assert.ok(w > 7.5 && w < 7.8)
    let nearestWall = Infinity
    for (let i = 0; i < (b.ends?.[0] ?? b.n); i++) {
      nearestWall = Math.min(nearestWall, (x - gx(b, i)) * nx + (z - gz(b, i)) * nz)
    }
    assert.ok(nearestWall >= 0 && nearestWall < 0.1)
    assert.equal(h.garage, side)
  }
})

test('the inspection camera keeps the entire front in frame and avoids neighboring buildings', () => {
  // The far lane view at 135052 intersects the building across Detroit Street.
  for (const id of [65923, 44653, 135052]) {
    const b = section(id)
    const h = homeFor(b)
    const { x, z, nx, nz, w, height, y } = h
    for (const aspect of [1.6, 0.75]) {
      const p = sightline(lots, b, h.address.label, aspect)
      assert.equal(p.home, h)
      assert.ok(Math.abs(p.y - ground(p.x, p.z) - 1.8) < 0.2)
      assert.equal(nearest(p.x, p.z).road.name, h.address.street)
      assert.ok(!lots.blocks(p.x, p.z)?.some((o) => o.n && contactVector(o, p.x, p.z, 0.4)))
      const camera = new PerspectiveCamera(p.fov, aspect, 0.22, 35000)
      camera.position.set(p.x, p.y, p.z)
      camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ')
      camera.updateMatrixWorld()
      for (const u of [-w / 2, w / 2]) {
        for (const v of [0, height]) {
          const corner = new Vector3(x + u * nz, y + v, z - u * nx).project(camera)
          assert.ok(Math.max(Math.abs(corner.x), Math.abs(corner.y), Math.abs(corner.z)) <= 1)
        }
      }
    }
  }
})

test('Blender exports stackable floors with independent siding, trim, door, lighting and glass tags', async () => {
  const bytes = await readFile('public/models/housefronts.glb')
  const { scene } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    '',
  )
  const allTags = new Set()
  for (const style of styles) {
    for (const part of ['Ground', 'Rooms', 'Upper', 'Roof']) {
      const name = 'SF' + style + part
      const mesh = scene.getObjectByName(name)
      assert.ok(mesh?.isMesh, name)
      const { position, uv, color } = mesh.geometry.attributes
      assert.equal(position.count, uv.count)
      assert.equal(position.count, color.count)
      const tags = new Set()
      for (let i = 0; i < uv.count; i++) {
        const tag = uv.getX(i) >= 2 ? 'glass' : uv.getX(i)
        tags.add(tag)
        allTags.add(tag)
      }
      if (part === 'Roof') continue
      mesh.geometry.computeBoundingBox()
      const { min, max } = mesh.geometry.boundingBox
      assert.ok(Math.abs(max.x - min.x - 7.62) < 0.1 && Math.abs(max.y - 3.05) < 0.02, name)
      assert.ok(tags.has('glass') && tags.has(-4) && tags.has(-3), name)
      if (part !== 'Upper') assert.ok(tags.has(-5) && tags.has(-6), name)
    }
  }
  assert.deepEqual(allTags, new Set([-6, -5, -4, -3, -2, -1, 0, 'glass']))
})
