import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  segments,
  heightAt,
  dist,
  ground,
  LEFT,
  RIGHT,
  NORTH,
  SOUTH,
  B,
  bridgeAngle,
  bridgeStart,
  bridgeEnd,
} from '../src/city.js'
import { missions, route, tapes, snap } from '../src/routes.js'
import { drive, walk, reset, confine } from '../src/dynamics.js'

async function model(name) {
  const file = await fs.readFile('public/models/' + name + '.glb')
  return (
    await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
  ).scene
}
test('survey matches the Blender source data', async () => {
  const survey = JSON.parse(await fs.readFile('tools/survey.json'))
  for (let x = LEFT; x <= RIGHT; x++)
    for (let z = NORTH; z <= SOUTH; z++) {
      assert.equal(ground(x * B, z * B), survey.heights[z - NORTH][x - LEFT])
    }
  assert.deepEqual(survey.coast, [segments[0].p, ...segments.map((s) => s.q)])
})
test('the coastal lanes have pavement and are clear of terrain', async () => {
  const landscape = await model('landscape'),
    bridge = (await model('landmarks')).getObjectByName('bridge')
  const terrain = landscape.getObjectByName('headlands'),
    street = landscape.getObjectByName('asphalt')
  const ray = new THREE.Raycaster()
  bridge.position.set((bridgeStart.x + bridgeEnd.x) / 2, 29, (bridgeStart.z + bridgeEnd.z) / 2)
  bridge.rotation.y = bridgeAngle
  bridge.updateMatrixWorld()
  const issues = []
  for (const { p, q, dx, dz, len, bridge: span } of segments)
    for (const offset of [-6.4, 0, 6.4]) {
      for (let i = 0.5; i < len; i += span ? 52 : 3.2) {
        const x = p.x + i * dx - offset * dz,
          z = p.z + i * dz + offset * dx
        const y = heightAt(x, z)
        ray.set(new THREE.Vector3(x, y + 150, z), new THREE.Vector3(0, -1, 0))
        const hill = ray.intersectObject(terrain)[0]
        if (hill && hill.point.y > y + 0.01) issues.push(['terrain', x, z, y, hill.point.y])
        const road = ray.intersectObject(span ? bridge : street)
        if (!road.some((hit) => Math.abs(hit.point.y - y) < 0.3))
          issues.push(['road', x, z, y, road[0]?.point.y])
      }
    }
  assert.deepEqual(issues.slice(0, 5), [])
})
test('all jobs and mixtapes are reachable from the road network', () => {
  const start = missions[0].path[0]
  for (const p of [...missions.flatMap((m) => m.path), ...tapes]) {
    assert.ok(dist(snap(p), p) <= 10)
    const path = route(start, p)
    assert.equal(path.at(-1), p)
    assert.ok(path.every((q) => Number.isFinite(q.x) && Number.isFinite(q.z)))
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      assert.ok(
        dist(snap({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }), { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }) <
          10,
      )
    }
  }
})
test('driving, reversing and walking respect boundaries and slopes', () => {
  const car = { model: 'hero' },
    empty = () => [],
    keys = { up: true, down: false, right: false, left: false, space: false }
  reset(car, 2, -97.5, 0)
  for (let n = 0; n < 500; n++) drive(car, keys, 1 / 90, empty, () => {})
  assert.ok(car.z < -220 && car.z > -300)
  keys.up = false
  keys.down = true
  for (let n = 0; n < 300; n++) drive(car, keys, 1 / 90, empty, () => {})
  assert.ok(car.v < 0)
  reset(car, 2, -97.5, 0)
  for (let n = 0; n < 90; n++) walk(car, keys, 1 / 90, empty, 0)
  assert.ok(car.z > -96)
  for (const [x, z] of [
    [602, 0],
    [602, 610],
    [-650, 6],
    [3, -351],
    [0, 700],
  ]) {
    const p = { x, z }
    confine(p, empty, 1)
    assert.ok(p.x >= -600 && p.x <= 600 && p.z >= -348 && p.z <= 684)
  }
})
