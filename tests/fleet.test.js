import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { Box3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { groupSizes, nearestRide, trafficModel } from '../src/fleet.js'

test('Waymos make up a fifth of both civilian pools, split between the two generations', () => {
  const pick = (list) => {
    assert.ok(list.every((m) => ['sedan', 'compact', 'van'].includes(m)))
    return list[0]
  }
  let total = 0
  for (const group of ['moving', 'park']) {
    const models = Array.from({ length: groupSizes[group] }, (_, i) => trafficModel(group, i, pick))
    assert.equal(models[0], 'sedan')
    const count = (model) => models.filter((m) => m === model).length
    assert.ok(Math.abs(count('ipace') - count('ojai')) <= 1)
    const waymos = count('ipace') + count('ojai')
    assert.equal(waymos, Math.round(models.length / 5))
    total += waymos
    for (let i = 0; i + 10 <= models.length; i += 10) {
      const active = models.slice(i, i + 10)
      assert.ok(active.includes('ipace') && active.includes('ojai'))
    }
  }
  assert.equal(total, 37)
  assert.equal(trafficModel('rail', 1, pick), 'streetcar')
  assert.equal(trafficModel('bus', 2, pick), 'bus')
})

test('a passenger can board the nearest in-service Waymo or transit vehicle on the same street level', () => {
  const player = { x: 2, y: 4, z: 0 }
  const car = { x: 0, y: 4, z: 0, mode: 'traffic', active: true, waymo: true, yaw: 0, halfLength: 2.34 }
  const bus = { ...car, x: 3.7, z: 4.5, waymo: false, transit: true, halfLength: 5.5 }
  assert.equal(nearestRide([car], player), car)
  assert.equal(nearestRide([car, bus], player), bus)
  assert.equal(nearestRide([bus, car], { ...player, x: 1.5 }), car)
  const waiting = { ...car, mode: 'park' }
  assert.equal(nearestRide([waiting], player), waiting)
  for (const overrides of [
    { mode: 'controlled' },
    { waymo: false },
    { active: false },
    { ended: true },
    { y: 10 },
    { x: 9 },
  ]) {
    assert.equal(nearestRide([{ ...car, ...overrides }], player), null)
  }
})

async function load(name) {
  const bytes = await readFile('public/models/' + name + '.glb')
  return (
    await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
      '',
    )
  ).scene
}

test('Blender robotaxis have rolling axles, matching roof heights, and lightweight shadow proxies', async () => {
  const [low, ipace, ojai] = await Promise.all(['waymo-low', 'ipace', 'ojai'].map(load))
  for (const [name, model, wheelbase] of [
    ['ipace', ipace, 2.99],
    ['ojai', ojai, 3],
  ]) {
    const body = model.getObjectByName('body')
    const proxy = low.getObjectByName(name)
    assert.ok(body.isMesh && proxy.isMesh)
    assert.equal(model.children.length, 5)
    const full = new Box3().setFromObject(model),
      coarse = new Box3().setFromObject(proxy)
    assert.ok(Math.abs(full.min.y) < 0.01 && full.max.y > 2 && full.max.y < 2.2)
    assert.ok(Math.abs(full.max.y - coarse.max.y) < 0.025)
    assert.ok(Math.abs(full.max.z - coarse.max.z) < 0.13 && Math.abs(full.min.z - coarse.min.z) < 0.13)
    assert.ok(proxy.geometry.index.count < body.geometry.index.count * 0.15)
    for (const side of ['L', 'R']) {
      const front = model.getObjectByName('wheelF' + side)
      const back = model.getObjectByName('wheelR' + side)
      assert.ok(Math.abs(back.position.z - front.position.z - wheelbase) < 0.001)
      assert.ok(front.position.y > 0.36 && back.position.y > 0.36)
      assert.equal(Math.sign(front.position.x), side === 'L' ? -1 : 1)
    }
    for (const mesh of [proxy, ...model.children]) {
      const { position, color, normal } = mesh.geometry.attributes
      assert.equal(position.count, color.count)
      assert.equal(position.count, normal.count)
      assert.ok(position.array.every(Number.isFinite))
    }
  }
})
