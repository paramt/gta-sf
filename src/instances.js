// Static scenery is grouped by model. One tree in view can otherwise submit
// the entire neighborhood. Keep the full batch for shadows and reflections
// and a compact instance list for the main camera.
import * as T from 'three'

const matrix = new T.Matrix4()
const sphere = new T.Sphere()
const color = new T.Color()

export class StreetInstances extends T.InstancedMesh {
  updateView({ frustum, revision, eye }) {
    if (!this.view) {
      const view = (this.view = new T.InstancedMesh(this.geometry, this.material, this.instanceMatrix.count))
      view.name = this.name
      view.layers.set(1)
      view.receiveShadow = this.receiveShadow
      view.frustumCulled = false
      view.matrixAutoUpdate = false
      view.matrixWorld.copy(this.matrixWorld)
      // 7 is visible in all reflections, 8 only in the cockpit mirrors.
      this.layers.set(this.layers.isEnabled(0) ? 7 : 8)
      this.layers.enable(4)
      this.add(view)
    }
    if (
      this.revision === revision &&
      this.matrixVersion === this.instanceMatrix.version &&
      this.colorVersion === this.instanceColor?.version &&
      this.sourceCount === this.count
    ) return
    this.revision = revision
    this.matrixVersion = this.instanceMatrix.version
    this.colorVersion = this.instanceColor?.version
    this.sourceCount = this.count
    const { geometry, view } = this
    if (!geometry.boundingSphere) geometry.computeBoundingSphere()
    let count = 0
    for (let i = 0; i < this.count; i++) {
      this.getMatrixAt(i, matrix)
      sphere.copy(geometry.boundingSphere).applyMatrix4(matrix).applyMatrix4(this.matrixWorld)
      // Pad for wind, one metre of travel and the angular thresholds below.
      sphere.radius += 1.5 + eye.distanceTo(sphere.center) * 0.035
      if (!frustum.intersectsSphere(sphere)) continue
      view.setMatrixAt(count, matrix)
      if (this.instanceColor) {
        this.getColorAt(i, color)
        view.setColorAt(count, color)
      }
      count++
    }
    view.count = count
    view.visible = count > 0
    if (!count) return
    for (const attr of [view.instanceMatrix, view.instanceColor]) {
      if (!attr) continue
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, count * attr.itemSize)
      attr.needsUpdate = true
    }
  }
}

export function streetView() {
  const frustum = new T.Frustum()
  const projection = new T.Matrix4()
  const eye = new T.Vector3(Infinity, 0, 0)
  const orientation = new T.Quaternion()
  const view = { frustum, eye, revision: 0 }
  let fov, aspect
  return (camera) => {
    if (
      eye.distanceToSquared(camera.position) > 1 ||
      1 - Math.abs(orientation.dot(camera.quaternion)) > 0.00004 ||
      Math.abs(fov - camera.fov) > 0.5 ||
      aspect !== camera.aspect
    ) {
      eye.copy(camera.position)
      orientation.copy(camera.quaternion)
      fov = camera.fov
      aspect = camera.aspect
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(projection)
      view.revision++
    }
    return view
  }
}
