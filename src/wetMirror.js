// Reflect the eye about the local street grade. A single horizontal plane
// drifts through storefronts within a few metres on San Francisco's hills.
import * as T from 'three'
import { ground, clamp } from './city.js'
import { refreshDue } from './graphics.js'

export function wetMirror(renderer, type) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const mirror = new T.PerspectiveCamera(55, 1, 0.16, 320)
  mirror.layers.enable(5) // moving actors, including the player's car
  mirror.layers.enable(7)
  const eye = new T.Vector3()
  const forward = new T.Vector3()
  const aim = new T.Vector3()
  const grade = new T.Plane()
  const viewPlane = new T.Plane()
  const clip = new T.Vector4()
  const corner = new T.Vector4()
  const lastEye = new T.Vector3()
  const lastDirection = new T.Vector3()
  const projection = new T.Matrix4()
  let captured = -Infinity
  const uniforms = {
    pavement: { value: target.texture },
    mirrorProject: { value: new T.Matrix4() },
    mirrorPlane: { value: new T.Vector4() },
    mirrorWeight: { value: 0 },
  }
  function draw(scene, camera, size, rain, time = 0, hz) {
    uniforms.mirrorWeight.value = 0
    if (rain < 0.018) return
    camera.getWorldPosition(eye)
    // Feather across the district boundary and into aerial photo mode.
    const distance = Math.min(
      Math.hypot(eye.x - 2795, eye.z + 3770),
      // Carry the mirror down Grant to Bush, with a smooth edge at the
      // surrounding districts and the same pass budget in the overlap.
      326 + Math.hypot(eye.x - 2988, Math.max(0, Math.abs(eye.z + 3170) - 275)),
    )
    if (distance >= 665) return
    camera.getWorldDirection(forward)
    const x = eye.x + 8 * forward.x,
      z = eye.z + 8 * forward.z
    const n = grade.normal
    n.set(ground(x - 4, z) - ground(x + 4, z), 8, ground(x, z - 4) - ground(x, z + 4)).normalize()
    grade.constant = -x * n.x - z * n.z - ground(x, z) * n.y
    const height = grade.distanceToPoint(eye)
    if (height < 0.12 || height > 15) return
    viewPlane.copy(grade).applyMatrix4(camera.matrixWorldInverse)
    uniforms.mirrorPlane.value.set(...viewPlane.normal, viewPlane.constant)
    const weight = clamp((665 - distance) / 95, 0, 1) * clamp((15 - height) / 6, 0, 1)
    const scale = Math.min(0.54, 768 / size.x)
    const width = Math.ceil(scale * size.x),
      rows = Math.ceil(scale * size.y)
    // During small camera movements, reproject the previous street view
    // into the current frame so the pavement doesn't slide with the car.
    if (
      !refreshDue(time, captured, hz) &&
      width === target.width &&
      rows === target.height &&
      lastEye.distanceToSquared(eye) < 0.75 ** 2 &&
      lastDirection.dot(forward) > 0.998
    ) {
      uniforms.mirrorProject.value.multiplyMatrices(projection, camera.matrixWorld)
      uniforms.mirrorWeight.value = weight
      return
    }

    mirror.position.copy(eye).addScaledVector(n, -2 * height)
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(n)
    mirror.lookAt(aim.copy(forward).reflect(n).add(mirror.position))
    mirror.fov = camera.fov + 7
    mirror.aspect = camera.aspect
    mirror.updateMatrixWorld()
    mirror.updateProjectionMatrix()
    // Oblique near-plane clipping removes building foundations and the sea
    // from the reflected image. Layer 2 (the pavement itself) is omitted.
    viewPlane.copy(grade).applyMatrix4(mirror.matrixWorldInverse)
    clip.set(...viewPlane.normal, viewPlane.constant + 0.045)
    const m = mirror.projectionMatrix.elements
    corner.set(Math.sign(clip.x) / m[0], Math.sign(clip.y) / m[5], -1, (1 + m[10]) / m[14])
    const span = clip.dot(corner)
    // The photo camera can tilt far enough to see only sky, leaving no
    // valid far corner on the reflective side of the plane.
    if (span <= 0.001) return
    uniforms.mirrorWeight.value = weight
    clip.multiplyScalar(2 / span)
    m[2] = clip.x
    m[6] = clip.y
    m[10] = clip.z + 1
    m[14] = clip.w
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
    projection.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    uniforms.mirrorProject.value.multiplyMatrices(projection, camera.matrixWorld)
    lastEye.copy(eye)
    lastDirection.copy(forward)
    captured = time
    target.setSize(width, rows)
    const shadows = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, mirror)
    } finally {
      renderer.shadowMap.autoUpdate = shadows
    }
  }
  return { uniforms, draw }
}
