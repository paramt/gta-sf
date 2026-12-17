import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { graphicsFor, pixelRatio, refreshDue } from '../src/graphics.js'
import { StreetInstances, streetView } from '../src/instances.js'

test('graphics presets cap the buffer and preserve full quality for photos and interiors', () => {
  const g = { profile: {} }
  const fast = graphicsFor(g)
  assert.equal(pixelRatio(fast, 800, 600, 2), 1)
  g.profile.graphics = 1
  const balanced = graphicsFor(g)
  g.profile.graphics = 2
  const quality = graphicsFor(g)
  assert.ok(fast.pixels < balanced.pixels && balanced.pixels < quality.pixels)
  for (const mode of [fast, balanced, quality]) {
    const scale = pixelRatio(mode, 3840, 2160, 2)
    assert.ok(Math.abs(3840 * 2160 * scale ** 2 - mode.pixels) < 1)
    assert.equal(pixelRatio(mode, 640, 480, 1), 1)
  }
  g.profile.graphics = 0
  g.photo = true
  assert.equal(graphicsFor(g), quality)
  g.photo = false
  g.inside = {}
  assert.equal(graphicsFor(g), quality)
  g.inside = null
  assert.equal(graphicsFor(g), fast)
})

test('secondary passes track elapsed time across different display rates', () => {
  assert.equal(refreshDue(0, -Infinity, 30), true)
  assert.equal(refreshDue(0.0083, 0, 60), false)
  assert.equal(refreshDue(0.0166, 0, 60), true)
  assert.equal(refreshDue(0.0166, 0, 30), false)
  assert.equal(refreshDue(0.0333, 0, 30), true)
  assert.equal(refreshDue(0, 0), true)
})

test('street batches retain offscreen casters while compacting main-view transforms and colors', () => {
  const camera = new T.PerspectiveCamera(54, 1, 0.22, 35000)
  const view = streetView()
  const props = new StreetInstances(new T.BoxGeometry(), new T.MeshBasicMaterial(), 3)
  props.castShadow = props.receiveShadow = true
  const place = (i, x, z) => props.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, z))
  place(0, 0, 20)
  place(1, 0, -20)
  place(2, 50, -20)
  props.setColorAt(0, new T.Color(0xff0000))
  props.setColorAt(1, new T.Color(0x00ff00))
  function draw() {
    camera.updateMatrixWorld()
    props.updateView(view(camera))
    assert.equal(props.count, 3)
    assert.ok(props.layers.isEnabled(4) && props.layers.isEnabled(7))
    assert.ok(props.view.layers.isEnabled(1) && !props.view.castShadow)
  }
  draw()
  assert.equal(props.view.count, 1)
  const tint = new T.Color()
  props.view.getColorAt(0, tint)
  assert.equal(tint.getHex(), 0x00ff00)
  const version = props.view.instanceMatrix.version
  camera.position.x += 0.01
  draw()
  assert.equal(props.view.instanceMatrix.version, version)
  camera.rotation.y = Math.PI
  draw()
  props.view.getColorAt(0, tint)
  assert.equal(tint.getHex(), 0xff0000)
  place(0, 0, -20)
  props.instanceMatrix.needsUpdate = true
  draw()
  assert.equal(props.view.visible, false)
  camera.position.z = -40
  draw()
  assert.equal(props.view.count, 2)
  camera.aspect = 6
  camera.updateProjectionMatrix()
  draw()
  assert.equal(props.view.count, 3)
})
