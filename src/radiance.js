import * as T from 'three'
import { refreshDue } from './graphics.js'

// The reflected scene uses the same display-encoded RGB as the atmosphere.
// Double buffering lets glass reflect the previous complete panorama without
// ever reading from a texture bound as the current render target.
export const cityProbe = { value: null }
export const probeOrigin = { value: new T.Vector3() }
export const wetness = { value: 0 }

export function reflections(renderer, scene) {
  function cube() {
    return new T.WebGLCubeRenderTarget(192, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
    })
  }
  const buffers = [cube(), cube()]
  const capture = new T.CubeCamera(1.25, 395, buffers[0])
  capture.layers.enable(2)
  capture.layers.enable(7)
  capture.coordinateSystem = renderer.coordinateSystem
  capture.updateCoordinateSystem()
  const origin = new T.Vector3(),
    eye = new T.Vector3()
  let face = 0,
    index = 0,
    finished = -Infinity,
    weather = 0,
    mode = -1,
    last = -1
  function renderSide(target) {
    target.texture.mipmapsAutoUpdate = face === 5
    renderer.setRenderTarget(target, face)
    renderer.render(scene, capture.children[face])
    if (++face === 6) {
      index = 1 - index
      face = 0
      cityProbe.value = target.texture
      probeOrigin.value.copy(origin)
    }
  }
  let t = 0,
    lastFace = -Infinity
  return function update(g, dt, graphics, viewpoint) {
    const { p } = g
    t += dt
    const desired = g.profile.weather === 2 ? 1 : 0
    wetness.value = T.MathUtils.damp(wetness.value, desired, 2.3, last < 0 ? 10 : dt)
    last = t
    if (viewpoint) eye.copy(viewpoint)
    else eye.set(p.x, p.y + (g.walking ? 1.57 : 1.32), p.z)
    const shift = probeOrigin.value.distanceToSquared(eye)
    const jump = !cityProbe.value || shift > 95 * 95
    const changed = mode !== g.profile.night || weather !== g.profile.weather
    if (changed) {
      mode = g.profile.night
      weather = g.profile.weather
      finished = -Infinity
    }
    if (!jump && face === 0 && shift < 0.06 && t - finished < 0.23) return
    // Spread a moving panorama over time even on high-refresh displays.
    // Let fast vehicles take extra faces to keep reflections local.
    const hz = graphics.probeHz && Math.max(graphics.probeHz, Math.abs(p.v) * 2)
    if (!jump && !changed && !refreshDue(t, lastFace, hz)) return
    lastFace = t
    if (jump || face === 0) {
      face = 0
      origin.copy(eye)
      capture.position.copy(origin)
      capture.updateMatrixWorld(true)
    }
    const previous = renderer.getRenderTarget(),
      shadow = renderer.shadowMap.autoUpdate
    const root = g.p.obj,
      vis = root.visible
    root.visible = false
    renderer.shadowMap.autoUpdate = false
    try {
      const budget = jump ? 6 : !graphics.probeHz && Math.abs(p.v) > 19 && dt < 0.018 ? 2 : 1
      for (let i = 0; i < budget; i++) {
        renderSide(buffers[index])
        if (face === 0) {
          finished = t
          break
        }
      }
    } finally {
      renderer.setRenderTarget(previous)
      renderer.shadowMap.autoUpdate = shadow
      root.visible = vis
    }
  }
}
