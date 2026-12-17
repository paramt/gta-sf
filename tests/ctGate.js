import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Box3, Triangle, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { ground, nearest, sidewalkRise } from '../src/city.js'
import { dragonGate } from '../src/ctGate.js'
import { gx, gz } from '../src/stock.js'

export function gateTests(lots) {
  const { x, z, yaw } = dragonGate
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const model = readFile('public/models/ctgate.glb').then(async (bytes) => {
    const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
    return (await new GLTFLoader().parseAsync(data, '')).scene
  })

  test('Dragon Gate is centered on Grant and the two flanking walls clear the eaves', async () => {
    const { road, d } = nearest(x, z)
    assert.equal(road.name, 'Grant Ave')
    assert.ok(d < 0.01 && Math.abs(road.dx + s) < 0.001)
    const eaves = new Box3().setFromObject(await model)
    for (const [id, side] of [
      [8475, -1],
      [7164, 1],
    ]) {
      const b = lots.all.find((b) => b.id === id)
      let front = Infinity
      for (let i = 0; i < b.nv; i++) {
        const lateral = c * (gx(b, i) - x) - s * (gz(b, i) - z)
        front = Math.min(front, side * lateral)
      }
      assert.ok(front > (side < 0 ? -eaves.min.x : eaves.max.x) + 0.25)
      assert.ok(front < 9.1)
    }
  })

  test('vehicles and pedestrians can pass under all three portals on the street grade', async () => {
    const street = ground(x, z)
    const passages = [
      [-4, 4, 4.4],
      [-6.91, -5.53, 2.25],
      [5.53, 6.91, 2.25],
    ].map(([left, right, top]) => new Box3(new Vector3(left, 0, -3), new Vector3(right, top, 3)))
    const triangle = new Triangle()
    const parts = await model
    for (const mesh of parts.children) {
      const { index, attributes } = mesh.geometry
      const p = attributes.position.clone()
      // Bring each vertex into a frame relative to the ground or the
      // raised sidewalk. The two sides differ by over a metre at Bush.
      for (let i = 0; i < p.count; i++) {
        const a = x + c * p.getX(i) + s * p.getZ(i)
        const b = z - s * p.getX(i) + c * p.getZ(i)
        p.setY(i, p.getY(i) + street - ground(a, b) - sidewalkRise(a, b))
      }
      for (let i = 0; i < index.count; i += 3) {
        triangle.setFromAttributeAndIndices(p, index.getX(i), index.getX(i + 1), index.getX(i + 2))
        for (const lane of passages) assert.ok(!lane.intersectsTriangle(triangle), mesh.name)
      }
    }
  })

  test('all three inscription panels have upright glTF UVs on both sides of the arch', async () => {
    const { position, uv, _finish } = (await model).getObjectByName('Paifang').geometry.attributes
    const signs = new Map()
    for (let i = 0; i < position.count; i++) {
      const f = _finish.getX(i)
      if (f < 5 || f > 7) continue
      const side = Math.sign(position.getZ(i))
      const panel = side * f
      const corners = signs.get(panel) ?? []
      corners.push({ x: side * position.getX(i), y: position.getY(i), u: uv.getX(i), v: uv.getY(i) })
      signs.set(panel, corners)
    }
    assert.equal(signs.size, 6)
    for (const corners of signs.values()) {
      assert.equal(corners.length, 4)
      const bounds = new Box3().setFromPoints(corners.map(({ x, y }) => new Vector3(x, y, 0)))
      for (const { x, y, u, v } of corners) {
        assert.equal(u, x === bounds.max.x ? 1 : 0)
        assert.equal(v, y === bounds.max.y ? 0 : 1)
      }
    }
  })
}
