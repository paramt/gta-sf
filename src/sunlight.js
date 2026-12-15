// A second, cached depth pass covers whole hillsides. Only solid architecture
// casts into this pass. The normal high-resolution shadow still handles motion.
import * as T from 'three'
import { ground } from './city.js'
const layer = 6

export function districtLight(scene, renderer) {
  const size = Math.min(3584, renderer.capabilities.maxTextureSize)
  const depth = new T.DepthTexture(size, size, T.UnsignedIntType)
  depth.compareFunction = T.LessEqualCompare
  depth.minFilter = depth.magFilter = T.LinearFilter
  const target = new T.WebGLRenderTarget(size, size, { format: T.RedFormat, depthTexture: depth })
  const radius = 1664
  const camera = new T.OrthographicCamera(-radius, radius, radius, -radius, 1, 5501)
  camera.layers.set(layer)
  const projection = new T.Matrix4()
  const opaque = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  const previous = new T.Vector3(),
    center = new T.Vector3()
  const uniforms = { districtDepth: { value: depth }, districtProjection: { value: projection } }
  let ready = false,
    last = 0
  function update(p, direction, mode) {
    // Do not re-render a multi-kilometer shadow map every frame during a
    // crossfade. Refresh it again as the sun settles at the chosen hour.
    const change = previous.distanceToSquared(direction)
    if (
      ready &&
      (p.x - center.x) ** 2 + (p.z - center.z) ** 2 < 168 ** 2 &&
      change < 0.05 &&
      (mode % 1 !== 0 || change < 1e-7)
    )
      return
    if (ready && mode % 1 !== 0 && performance.now() - last < 220) return
    last = performance.now()
    previous.copy(direction)
    center.set(Math.round(p.x / 64) * 64, ground(p.x, p.z) + 50, Math.round(p.z / 64) * 64)
    camera.position.copy(center).addScaledVector(direction, 2751)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const saved = renderer.getRenderTarget()
    const old = scene.overrideMaterial,
      shadow = renderer.shadowMap.autoUpdate
    try {
      scene.overrideMaterial = opaque
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    } finally {
      renderer.setRenderTarget(saved)
      renderer.shadowMap.autoUpdate = shadow
      scene.overrideMaterial = old
    }
    ready = true
  }
  return { update, uniforms }
}
export const sunAtlas = /* glsl */ `
  uniform highp sampler2DShadow districtDepth;
  uniform mat4 districtProjection;
  float districtShade(vec3 ray,vec3 normalWS){
    vec3 coord=(districtProjection*vec4(cameraPosition+ray+normalWS*.971,1.)).xyz*.5+.5;
    float extent=max(abs(coord.x-.5),abs(coord.y-.5));
    float weight=(1.-smoothstep(.375,.499,extent))*smoothstep(34.,70.,length(ray));
    if(weight<.001)return 0.;
    coord.z-=.000125;
    vec2 a=vec2(.000125,.000076);
    float sun=texture(districtDepth,coord+vec3( a.xy,0.))+texture(districtDepth,coord-vec3(a.xy,0.));
    sun+=texture(districtDepth,coord+vec3(a.y,-a.x,0.))+texture(districtDepth,coord-vec3(a.y,-a.x,0.));
    return weight*(1.-.25*sun);
  }
`
