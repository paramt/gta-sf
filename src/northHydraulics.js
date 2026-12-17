import * as T from 'three'
import { groupSizes } from './fleet.js'

// The Sierra hardtop shares its running gear and collision footprint with
// the sedan. One copy of the coachwork serves all four paint schemes.
export const cruiserSurfaces = {
  df0e50: 13,
  890829: 14,
  f3789d: 15,
  '31f6eb': 16,
  373146: 17,
  f9b15a: 18,
}
const neons = [0x318aff, 0x23f9f2, 0xad5cff, 0xff2069]
// The unused fourth channel in the light state carries the paint index
// and an independent fractional level for the lights and speaker travel.
export const cruiserPaint = /* glsl */ `
  if(surface >= 13. && surface <= 16.){
    float scheme=floor(state.a);
    vec3 candy=scheme<1. ? vec3(.01,.19,.91) : scheme<2. ? vec3(.003,.48,.444)
              : scheme<3. ? vec3(.297,.047,.84) : vec3(.81,.005,.064);
    vColor.rgb=surface==13. ? candy : surface==14. ? candy*.24 :
      surface==15. ? sqrt(candy)*.91+vec3(.07) : (sqrt(candy)+vec3(.027))*fract(state.a)*2.;
  }
`
export const speakerTravel = /* glsl */ `
  if(surface==17. || surface==18.){
    vec3 axis=vec3(0.,.34,.94);
    float depth=dot(position-vec3(0.,1.179,1.936),axis);
    // Pin the outer ring where the cone meets the rubber surround.
    if(abs(depth-.036)>.002) transformed+=axis*.038*fract(state.a);
  }
`
export const cruiserFinish = /* glsl */ `
  if(coating>=13. && coating<=15.){
    vec3 metallic=diffuseColor.rgb;
    float sparkle=.105+.12*night+.14*pow(f,2.);
    outgoingLight=outgoingLight*(.69+.33*occlusion)+metallic*sparkle
       +env*(.143+metallic*.32+.55*fresnel)*(.71+.29*occlusion);
  }
  if(coating==16.) outgoingLight=diffuseColor.rgb*(.54+dusk*1.25+night*1.9);
`

const { smoothstep } = T.MathUtils

// A brief front lift, with one small rebound as the valves close. The
// wheels, axles and contact shadows keep following the road. Stereo level
// only drives the lights and speakers, never the springs.
export function liftCruiser(c, t, allowed, distance2, bass = 0) {
  const ambient = allowed && (c.mode === 'traffic' || c.mode === 'park')
  const nearby = ambient ? 1 - smoothstep(distance2, 34 ** 2, 54 ** 2) : 0
  c.bass = nearby * (c.stereo ? 0.26 + 0.74 * bass : 0.23)
  if (!nearby || !c.lowrider || c.mode !== 'traffic') return

  const period = 19 + (c.paintIndex % 8)
  const elapsed = (t + c.paintIndex * 7.31) % period
  if (elapsed >= 2.3) return
  const lift = nearby * (1 - smoothstep(Math.abs(c.v), 1.6, 4.6))
  if (!lift) return
  const stroke = (start, duration) =>
    Math.sin(Math.PI * T.MathUtils.clamp((elapsed - start) / duration, 0, 1)) ** 2
  const nose = lift * (0.16 * stroke(0, 1.52) + 0.035 * stroke(1.4, 0.9))
  const rear = lift * 0.029 * stroke(0.2, 1.85)
  c.body.rotation.x += Math.asin((nose - rear) / 3.022)
  c.body.position.y += (nose + rear) * 0.5
}

// Two pools beneath the rocker panels. This pass follows the tire plane,
// even when the suspension is extended on a steep block.
function groundLight(scene) {
  const strip = new T.MeshBasicMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(5, 6).rotateX(-Math.PI / 2),
    strip,
    groupSizes.moving + groupSizes.park,
  )
  strip.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec2 offset;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\noffset=position.xz;')
    s.fragmentShader =
      'varying vec2 offset;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec2 d=vec2(abs(offset.x)-.85,max(0.,abs(offset.y)-.98));
        diffuseColor.a=.81*exp(-3.7*dot(d,d))+.18*exp(-1.5*dot(d,d));
        #include <opaque_fragment>
      `,
      )
  }
  mesh.name = 'Sierra • underbody lighting'
  mesh.layers.set(3)
  mesh.renderOrder = 1
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  return mesh
}

export function northHydraulics(scene, assets, near, distant, annotate) {
  const source = (name) => {
    const geo = assets.northcruiser.getObjectByName(name).geometry
    annotate(geo)
    return near.mesh.addGeometry(geo)
  }
  const coach = source('coach'),
    left = source('left'),
    right = source('right')
  const ram = source('ram'),
    axle = source('axle'),
    link = source('link')
  const proxy = assets['vehicles-low'].getObjectByName('sedan').geometry.clone()
  annotate(proxy)
  const { color, surface } = proxy.attributes
  const tint = new T.Color()
  for (let i = 0; i < color.count; i++) {
    if (tint.fromBufferAttribute(color, i).getHexString() === '68aec1') surface.setX(i, 13)
  }
  const far = distant.mesh.addGeometry(proxy.scale(1, 0.93, 1))
  const floor = groundLight(scene)

  // Swap the geometry on the existing five instances. The actor can be
  // recycled into ordinary traffic without leaving another car behind.
  function equip(c, custom) {
    for (const part of c.parts) {
      if (custom) {
        part.stock = near.mesh.getGeometryIdAt(part.id)
        if (part.low !== undefined) part.stockLow = distant.mesh.getGeometryIdAt(part.low)
      }
      const id = part.o === c.body ? coach : part.o.position.x < 0 ? left : right
      near.mesh.setGeometryIdAt(part.id, custom ? id : part.stock)
      if (part.low !== undefined) distant.mesh.setGeometryIdAt(part.low, custom ? far : part.stockLow)
    }
    c.custom = custom
    c.lacquer = (c.paintIndex + (c.group === 'moving' ? 2 : 0)) % neons.length
    c.bass = 0
  }
  function pose(c, t, allowed, distance2, audio) {
    const custom = !!(c.lowrider || c.stereo)
    if (custom !== !!c.custom) equip(c, custom)
    if (custom) liftCruiser(c, t, allowed, distance2, c.stereo && audio?.bass(c))
  }

  // Pool the telescoping hardware separately. Only very near cruisers
  // need it, and the ram meshes share the existing traffic draw call.
  const hardware = []
  let count = 0
  const spindle = new T.Vector3(),
    top = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  const vector = new T.Vector3(1, 1, 1),
    rotation = new T.Quaternion(),
    transform = new T.Matrix4()
  function place(geometry) {
    const id = (hardware[count++] ??= near.mesh.addInstance(geometry))
    near.mesh.setVisibleAt(id, true)
    near.mesh.setMatrixAt(id, transform)
  }
  function connect(geometry, x, y, z, body) {
    top.set(x, y, z).applyMatrix4(body.matrixWorld).sub(spindle)
    vector.y = top.length()
    rotation.setFromUnitVectors(up, top.normalize())
    transform.compose(spindle, rotation, vector)
    place(geometry)
  }
  function detail(c, lighting) {
    if (c.bass && lighting) {
      tint.setHex(neons[c.lacquer]).multiplyScalar(c.bass * lighting * 0.54)
      transform.makeTranslation(0, c.shadow.position.y + 0.017, 0).premultiply(c.obj.matrixWorld)
      floor.setMatrixAt(floor.count, transform)
      floor.setColorAt(floor.count++, tint)
    }
    if (!c.lowrider || c.body.position.y <= 0.03) return
    for (const wheel of c.wheels) {
      const { x, y, z } = wheel.position
      if (x < 0) {
        transform.makeTranslation(0, y, z).premultiply(c.obj.matrixWorld)
        place(axle)
      }
      spindle.set(x * 0.82, y, z).applyMatrix4(c.obj.matrixWorld)
      connect(ram, x * 0.72, 0.49, z, c.body)
      spindle.set(x * 0.72, y, z).applyMatrix4(c.obj.matrixWorld)
      connect(link, x * 0.62, 0.21, z * 0.44, c.body)
    }
  }
  function finish() {
    for (let i = count; i < hardware.length; i++) near.mesh.setVisibleAt(hardware[i], false)
    count = 0
    floor.visible = !!floor.count
    if (floor.count) floor.instanceMatrix.needsUpdate = floor.instanceColor.needsUpdate = true
  }
  return { pose, detail, finish, floor }
}
