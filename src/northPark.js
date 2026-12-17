// Washington Square • Filbert, Stockton, Union, Columbus and Powell.
// The park boundaries and path centerlines come from the game survey. Plant
// groupings follow the aerial canopy, with a clear view up to the twin spires.
import * as T from 'three'
import { ground, footpaths, parks, contains, seedRandom } from './city.js'
import { Batch } from './terrain.js'
import { textures } from './textures.js'
import { pool } from './streetLights.js'
import { night } from './surfaces.js'
import { wetness } from './radiance.js'

let parcels
function boundaries() {
  return (parcels ??= parks.filter((p) => p.name === 'Washington Square'))
}
export function inWashingtonSquare(x, z) {
  if (x < 2565 || x > 2705 || z < -4026 || z > -3921 || !parks.length) return false
  return boundaries().some(({ ring }) => contains(x, z, ring))
}

const fountain = [2644, -3975]
const entrances = [
  [2624.38, -3942.62, -0.715],
  [2685.6, -4019.8, Math.PI + 0.154],
  [2697.4, -3952.4, 1.41],
]
const dogs = [
  [2627.66, -3962.78, 1.7, 1],
  [2664.35, -3979.08, -0.99, 0.82],
]
const lamps = [
  [2584, -3985],
  [2605, -3995.6],
  [2616, -3989.6],
  [2627.6, -4002.4],
  [2637.1, -4005.9],
  [2655.6, -4006.3],
  [2673.5, -4003],
  [2684.6, -3989],
  [2687.2, -3974.8],
  [2682.7, -3959.2],
  [2673.4, -3949.8],
  [2653, -3946.4],
  [2640, -3950.9],
  [2623, -3954.8],
  [2605, -3961.5],
  [2603.1, -3972.1],
  [2590, -3930.6],
  [2686.4, -4015.4],
  [2574.4, -3992.6],
]
// Tree height, crown radius and position are independent, unlike typical
// street trees. The perimeter trees shelter seating without overgrowing the loop.
const canopy = [
  [2573, -3998, 14, 7],
  [2580, -3986, 10, 5],
  [2589, -3988, 9, 4.7],
  [2597, -3979, 8, 4.5],
  [2606, -3988, 14, 7.2],
  [2614, -3987, 17, 8],
  [2619.6, -3995.2, 13.1, 5.6],
  [2618, -4006.7, 10, 5],
  [2601, -4005, 11.8, 4.7],
  [2589.2, -3972.7, 9, 4.1],
  [2603.7, -3960.2, 13, 6.8],
  [2613.6, -3950.6, 10, 4.8],
  [2632, -3941.3, 8.2, 5],
  [2628, -3938, 6.7, 4],
  [2648.5, -3940.5, 6.2, 3.5],
  [2669, -3943.5, 13.2, 6.5],
  [2688, -3949.3, 11.4, 6.7],
  [2696, -3960.3, 15.9, 7.6],
  [2698, -3968.8, 9.3, 4.6],
  [2691, -3989.4, 9.2, 4.2],
  [2685, -4002, 13, 5.7],
  [2673, -4017.6, 10.8, 5.8],
  [2668, -4013, 8, 3.8],
  [2655, -4015, 8.7, 4.6],
  [2646.7, -4013, 7.3, 4.2],
  [2674, -3976.7, 8, 3.9],
  [2582, -3937, 12.6, 5.9],
]
const poplars = [
  [2642.2, -3979, 17],
  [2646.8, -3978.8, 21],
  [2649.6, -3976, 19.8],
  [2649, -3971.6, 15.6],
  [2646, -3969.5, 21.5],
  [2641, -3970.8, 18],
]
const seating = [
  [2614.3, -3994.8, 0.09],
  [2617.1, -3994.6, 0.09],
  [2629.6, -4005.1, 0.68],
  [2638.7, -4010.5, 0.014],
  [2641.4, -4010.6, 0.014],
  [2651.5, -4010.8, 0.014],
  [2663, -4011.1, -0.21],
  [2671, -4008.9, -0.34],
  [2677, -4005.7, -0.85],
  [2685.6, -3997.3, -1.04],
  [2688.8, -3990.8, -1.2],
  [2691.4, -3981.2, -1.38],
  [2691.3, -3967.6, -1.95],
  [2690.2, -3965.2, -1.95],
  [2685.7, -3954.8, -2.34],
  [2672.3, -3944.9, -2.79],
  [2669.6, -3944.1, -2.85],
  [2662, -3942, -2.96],
  [2659.2, -3941.8, -2.96],
  [2642.5, -3949.4, 2.69],
  [2639.5, -3950.6, 2.77],
  [2630.5, -3952.8, 3.05],
  [2615.4, -3954.7, 3],
  [2606, -3961, 2.27],
  [2598.3, -3974.5, 1.23],
  [2600, -3980, 1.32],
  [2603, -3986.7, 0.93],
]
const beds = [
  [2575, -3989, 11, 0.73],
  [2595, -3968, 16, 0.7],
  [2608, -3956, 10, 0.72],
  [2622, -3944, 6, 0.79],
  [2633, -3935, 10, -0.16],
  [2646, -3936.7, 13, -0.17],
  [2661, -3939, 9, -0.19],
  [2697.7, -3954, 10, 1.4],
  [2695, -3969, 8, 1.46],
  [2690, -3995.8, 14, 1.3],
  [2671, -4017, 13, -0.13],
  [2653, -4014.2, 11, -0.15],
  [2616, -4009, 17, -0.15],
  [2604, -4006.5, 6, -0.14],
  [2586, -3927.7, 10, -0.16],
]
const picnics = [
  [2630, -3963, 0.8],
  [2668.8, -3959, 0.4],
  [2652, -3991, -0.6],
  [2640, -3998, 1.31],
  [2616, -3975, 2.9],
  [2678, -3986, -0.36],
  [2662.7, -3978, 0.21],
  [2637.5, -3967, 1.43],
]

// Draw one local material mask in map space. Red is the walk, green holds
// baked ambient shading under plantings and blue is the dry perimeter soil.
// This keeps the paths continuous across junctions.
function lawn() {
  const x0 = 2560,
    z0 = -4032,
    w = 152,
    d = 112
  const canvas = document.createElement('canvas')
  canvas.width = w * 10
  canvas.height = d * 10
  const ctx = canvas.getContext('2d')
  ctx.scale(10, 10)
  ctx.translate(-x0, -z0)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  for (const { ring } of boundaries()) {
    ctx.moveTo(...ring[0])
    for (const v of ring.slice(1)) ctx.lineTo(...v)
    ctx.closePath()
  }
  ctx.fillStyle = ctx.strokeStyle = '#00ff00'
  ctx.lineWidth = 2.2
  ctx.fill()
  ctx.stroke()
  ctx.globalCompositeOperation = 'source-atop'
  const tracks = footpaths.filter(({ path }) => path.some(([x, z]) => inWashingtonSquare(x, z)))
  for (const [width, col] of [
    [4.1, '#00b588'],
    [3.79, '#76ce23'],
    [3.49, '#85ff21'],
    [3.17, '#97d706'],
    [3.06, '#fffd00'],
  ]) {
    ctx.lineWidth = width
    ctx.strokeStyle = col
    for (const { path } of tracks) {
      ctx.beginPath()
      ctx.moveTo(...path[0])
      for (let i = 1; i < path.length - 1; i++) {
        const [x, z] = path[i],
          [u, v] = path[i + 1]
        ctx.quadraticCurveTo(x, z, (x + u) * 0.5, (z + v) * 0.5)
      }
      ctx.lineTo(...path.at(-1))
      ctx.stroke()
    }
  }
  function disk(x, z, r, c) {
    ctx.beginPath()
    ctx.arc(x, z, r, 0, 2 * Math.PI)
    ctx.fillStyle = c
    ctx.fill()
  }
  function shade(x, z, r, amount = 0.64) {
    const fade = ctx.createRadialGradient(x, z, 0, x, z, r)
    fade.addColorStop(0, `rgba(0,0,0,${amount})`)
    fade.addColorStop(1, '#00000000')
    disk(x, z, r, fade)
  }
  disk(...fountain, 2.66, '#10cbb3')
  disk(...fountain, 2.29, '#e9ed00')
  for (const [x, z] of poplars) disk(x, z, 0.78, '#00a8c9')
  for (const [x, z, , r] of canopy) {
    disk(x, z, 1, '#008adb')
    shade(x, z, r * 1.4, 0.54)
  }
  for (const [x, z] of poplars) shade(x, z, 3)
  for (const [x, z] of lamps) shade(x, z, 0.79)
  for (const [x, z, angle, size] of dogs) {
    ctx.save()
    ctx.translate(x, z)
    ctx.rotate(-angle)
    ctx.scale(size, size)
    shade(0, 0, 0.82, 0.82)
    for (const side of [-1, 1]) {
      shade(0.104 * side, 0.219 - side * 0.043, 0.151, 0.91)
      shade(0.104 * side, -0.225 + side * 0.035, 0.151, 0.91)
    }
    ctx.restore()
  }
  for (const [i, [x, z, angle]] of seating.entries()) {
    ctx.save()
    ctx.translate(x, z)
    ctx.rotate(-angle)
    for (const side of [-1, 1]) {
      shade(0.773 * side, 0.21, 0.23, 0.58)
      shade(0.773 * side, -0.21, 0.23, 0.58)
      if (i % 3 === 1) {
        shade(0.18 * side, 0.57, 0.169, 0.69)
        shade(0.19 * side, 0.66, 0.15, 0.56)
      }
    }
    ctx.scale(1.5, 0.82)
    shade(0, 0, 1.34, 0.78)
    ctx.restore()
  }
  for (const [x, z, angle] of picnics) {
    ctx.save()
    ctx.translate(x, z)
    ctx.rotate(-angle)
    ctx.scale(1.27, 0.92)
    shade(0, 0, 1.8, 0.78)
    shade(0, 0, 1.45, 0.69)
    shade(-0.64, -0.11, 0.78, 0.82)
    shade(0.63, 0.16, 0.81, 0.82)
    ctx.restore()
  }
  for (const [x, z, l, a] of beds) {
    ctx.save()
    ctx.translate(x, z)
    ctx.rotate(a)
    ctx.beginPath()
    ctx.ellipse(0, 0, l * 0.52, 1.04, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#007fbc'
    ctx.fill()
    ctx.restore()
  }
  const plan = new T.CanvasTexture(canvas)
  plan.anisotropy = 4
  plan.flipY = false
  const mat = new T.MeshLambertMaterial({ map: plan })
  mat.customProgramCacheKey = () => 'WashingtonSquareTurf'
  mat.onBeforeCompile = (s) => {
    s.uniforms.squareSod = { value: textures.lawn }
    s.uniforms.squareRock = { value: textures.walk }
    s.uniforms.squareDamp = wetness
    s.fragmentShader =
      'uniform sampler2D squareSod,squareRock; uniform float squareDamp;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec4 mask=texture2D(map,vMapUv);
      if(mask.a<.49) discard;
      vec2 uv=vMapUv*vec2(152.,112.);
      vec3 tile=texture2D(squareRock,uv*.209).rgb;
      vec3 fine=texture2D(squareSod,uv*.256).rgb;
      vec3 low=texture2D(squareSod,uv*.037).rgb;
      float swale=smoothstep(.02,.21,low.g);
      float strips=.91+.081*sin(uv.x*.62+uv.y*1.31+.4*swale);
      float wear=smoothstep(.145,.25,low.r);
      vec3 turf=mix(vec3(.42,1.34,.67),vec3(1.,2.03,.94),swale)*(fine*.7+low*.3)*strips;
      turf*=mix(vec3(1.),vec3(1.43,.75,.63),wear*.56);
      float path=smoothstep(.05,.43,mask.r);
      vec3 stone=tile*vec3(1.21,1.13,.86)*(.78+.38*mask.r);
      vec2 line=abs(fract(uv*.68)-.5);
      stone*=.88+.12*smoothstep(.0,.011,min(line.x,line.y));
      vec3 bare=fine*vec3(1.12,.82,.76);
      diffuseColor.rgb=mix(mix(turf,bare,mask.b),stone,path)*(.19+.81*mask.g)*(1.-squareDamp*.24);
    `,
      )
  }
  const surface = new T.PlaneGeometry(w, d, w / 2, d / 2)
  surface.rotateX(-Math.PI * 0.5)
  surface.translate(x0 + w * 0.5, 0, z0 + d * 0.5)
  const { position, uv } = surface.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i)
    position.setY(i, ground(x, z) - 0.01)
    uv.setXY(i, (x - x0) / w, (z - z0) / d)
  }
  surface.computeVertexNormals()
  const mesh = new T.Mesh(surface, mat)
  mesh.name = 'Washington Square • promenade and lawn'
  mesh.receiveShadow = true
  return { mesh, canvas }
}

// A small moving patch of real blades supplies parallax when walking or
// sitting low at the curb. Each tuft has a fixed world-space address. Its
// appearance is stable when a row is recycled as the camera moves.
function grass(canvas) {
  const coverage = document.createElement('canvas')
  coverage.width = 608
  coverage.height = 448
  const ctx = coverage.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(canvas, 0, 0, 608, 448)
  const mask = ctx.getImageData(0, 0, 608, 448).data
  const random = seedRandom(5493)
  const tuft = new Batch({ color: 3 })
  for (let i = 0; i < 32; i++) {
    const angle = i * 2.39996
    const r = 0.365 * Math.sqrt(random())
    const x = Math.cos(angle) * r,
      z = Math.sin(angle) * r
    const h = 0.048 + 0.078 * random(),
      lean = random() * 6.283,
      curve = h * (0.1 + 0.52 * random())
    const width = 0.006 + 0.008 * random(),
      dx = Math.cos(lean),
      dz = Math.sin(lean)
    const tone = 0.73 + random() * 0.41
    const at = tuft.count
    tuft.position.push(
      x - dz * width,
      -0.012,
      z + dx * width,
      x + dz * width,
      -0.012,
      z - dx * width,
      x + dx * curve,
      h,
      z + dz * curve,
    )
    const base = [0.049 * tone, 0.098 * tone, 0.023 * tone]
    tuft.color.push(...base, ...base, 0.204 * tone, 0.343 * tone, 0.071 * tone)
    for (let j = 0; j < 3; j++) tuft.normal.push(dx * 0.17, 0.986, dz * 0.17)
    tuft.faces.push(at, at + 1, at + 2)
  }
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const wind = { value: 0 }
  mat.customProgramCacheKey = () => 'WashingtonSquareGrass'
  mat.onBeforeCompile = (s) => {
    s.uniforms.lawnClock = wind
    s.vertexShader =
      'uniform float lawnClock;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      float range=distance(root,cameraPosition);
      float wave=sin(dot(root.xz,vec2(.86,-.45))+lawnClock*1.93);
      transformed.x+=max(0.,position.y)*(.18+.15*wave);
      transformed.y-=smoothstep(10.,18.,range)*.16;
    `,
      )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      normal*=faceDirection;
    `,
    )
  }
  // A 22 m circle sampled on a half-metre grid fits inside 6300 cells.
  const patch = new T.InstancedMesh(tuft.finish(mat, 'Fescue').geometry, mat, 6300)
  patch.name = 'Washington Square • fescue'
  patch.layers.set(3)
  patch.frustumCulled = false
  patch.receiveShadow = true
  patch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  patch.count = 0
  const m = new T.Matrix4()
  const up = new T.Vector3(0, 1, 0)
  const rot = new T.Quaternion(),
    pos = new T.Vector3(),
    scale = new T.Vector3()
  let lastX = Infinity,
    lastZ = Infinity
  return {
    patch,
    refresh(p, t) {
      wind.value = t
      patch.visible = p.x > 2540 && p.x < 2726 && p.z > -4047 && p.z < -3902 && p.y < 47
      if (!patch.visible || (p.x - lastX) ** 2 + (p.z - lastZ) ** 2 < 3.8 ** 2) return
      lastX = p.x
      lastZ = p.z
      let count = 0
      for (let i = Math.floor(p.x * 2) - 44; i <= Math.ceil(p.x * 2) + 44; i++)
        for (
          let j = Math.floor(p.z * 2) - 44;
          j <= Math.ceil(p.z * 2) + 44 && count < patch.instanceMatrix.count;
          j++
        ) {
          const x = i * 0.5,
            z = j * 0.5
          if (x < 2564 || x > 2705 || z < -4026 || z > -3921 || (x - p.x) ** 2 + (z - p.z) ** 2 > 22 ** 2)
            continue
          const idx = (x - 2560 + (z + 4032) * 608) * 16
          if (mask[idx] > 6 || mask[idx + 1] < 150 || mask[idx + 2] > 24 || mask[idx + 3] < 224) continue
          const rng = seedRandom(Math.imul(i, 194813) ^ Math.imul(j, 321437))
          const u = x + rng() * 0.42 - 0.21,
            v = z + rng() * 0.42 - 0.21
          pos.set(u, ground(u, v) - 0.008, v)
          rot.setFromAxisAngle(up, rng() * Math.PI * 2)
          scale.set(1, (0.48 + 0.71 * rng()) * (0.84 + 0.21 * Math.sin(u * 0.841 + v * 0.72)), 1)
          patch.setMatrixAt(count++, m.compose(pos, rot, scale))
        }
      patch.count = count
      patch.instanceMatrix.needsUpdate = true
      patch.visible = count !== 0
    },
  }
}

// Green enamel signs mark the paths where they meet the sidewalks. Both
// faces are typeset upright so the park name reads from inside and outside.
function lettering() {
  const surface = document.createElement('canvas')
  surface.width = 1024
  surface.height = 360
  const c = surface.getContext('2d')
  c.fillStyle = '#134535'
  c.fillRect(0, 0, 1024, 360)
  c.strokeStyle = '#dcc991'
  c.lineWidth = 7
  c.strokeRect(13, 13, 998, 334)
  c.lineWidth = 2
  c.strokeRect(25, 25, 974, 310)
  c.fillStyle = '#f5e9c5'
  c.textAlign = 'center'
  c.font = 'bold 93px Georgia'
  c.fillText('WASHINGTON', 512, 149, 925)
  c.font = 'bold 100px Georgia'
  c.fillText('S Q U A R E', 512, 250, 828)
  c.font = 'bold 23px Arial'
  c.fillStyle = '#dcc991'
  c.fillText('S A N    F R A N C I S C O     •     R E C R E A T I O N    &    P A R K S', 512, 305, 905)
  const label = new T.CanvasTexture(surface)
  label.colorSpace = T.SRGBColorSpace
  label.anisotropy = 8
  const board = new T.PlaneGeometry(2.376, 0.828)
  board.translate(0, 1.873, 0.076)
  const group = new T.InstancedMesh(board, new T.MeshLambertMaterial({ map: label }), entrances.length * 2)
  group.name = 'Washington Square • entrance lettering'
  group.layers.set(3)
  group.receiveShadow = true
  const m = new T.Matrix4()
  for (const [i, [x, z, a]] of entrances.entries()) {
    for (let side = 0; side < 2; side++)
      group.setMatrixAt(i * 2 + side, m.makeRotationY(a + side * Math.PI).setPosition(x, ground(x, z), z))
  }
  return group
}

function retrievers(time) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.customProgramCacheKey = () => 'WashingtonSquareDog'
  mat.onBeforeCompile = (s) => {
    s.uniforms.parkTime = time
    s.vertexShader =
      'uniform float parkTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float t=parkTime+float(gl_InstanceID)*4.;
      float wag=.67*sin(t*8.4)*(.7+.3*sin(t*1.83))*smoothstep(.29,.66,-position.z);
      vec2 tail=position.xz-vec2(.0,-.29);
      transformed.xz=mat2(cos(wag),sin(wag),-sin(wag),cos(wag))*tail+vec2(.0,-.29);
      float turn=.49*sin(t*1.26)*smoothstep(.53,.69,position.y)*smoothstep(.05,.21,position.z);
      vec2 head=transformed.xz-vec2(.0,.29);
      transformed.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*head+vec2(.0,.29);
      transformed.y+=.009*sin(t*3.71)*smoothstep(.29,.56,position.y);
    `,
      )
  }
  return mat
}

// A folded broadsheet with its own ink and paper texture. Bend both pages
// along the binding and lay out the reverse side with readable type too.
function newspaper() {
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 550
  const ink = c.getContext('2d')
  ink.scale(0.5, 0.5)
  const random = seedRandom(3224)
  ink.fillStyle = '#ede9db'
  ink.fillRect(0, 0, 1536, 1100)
  const dark = '#242d2e'
  function line(x, y, w, h = 3) {
    ink.fillRect(x, y, w, h)
  }
  for (const x of [28, 796]) {
    ink.fillStyle = dark
    line(x, 26, 708, 5)
    ink.textAlign = 'center'
    ink.font = 'bold 76px Georgia'
    ink.fillText('North Beach Daily', x + 354, 109, 701)
    ink.font = 'bold 16px Arial'
    ink.fillText('SAN FRANCISCO     •     CITY EDITION     •     SUNDAY', x + 354, 145)
    line(x, 158, 708)
  }
  ink.textAlign = 'left'
  ink.font = 'bold 65px Georgia'
  ink.fillText('Sunday on the square', 796, 240, 708)
  ink.fillText('A walk by the water', 28, 240, 702)
  // Small two-tone view of the bridge on the back page.
  ink.fillStyle = '#82a3ad'
  ink.fillRect(28, 269, 708, 317)
  ink.fillStyle = '#4e747a'
  ink.fillRect(28, 514, 708, 72)
  ink.fillStyle = '#f2d4a2'
  ink.beginPath()
  ink.arc(390, 382, 64, 0, 2 * Math.PI)
  ink.fill()
  ink.fillStyle = '#a4442f'
  line(28, 491, 708, 16)
  for (const x of [171, 581]) {
    for (const d of [-14, 14]) line(x + d, 302, 11, 246)
    for (let y = 312; y < 495; y += 37) line(x - 13, y, 31, 7)
  }
  for (let x = 32; x < 736; x += 6) {
    const u = (x - 171) / 410
    const y =
      x < 171 || x > 581
        ? 304 + Math.min(Math.abs(x - 171), Math.abs(x - 581)) * 0.87
        : 304 + 592 * u * (1 - u)
    line(x, y, 7, 6)
    if (x % 18 === 14) line(x, y, 2, 491 - y)
  }
  ink.fillStyle = dark
  ink.font = 'bold 41px Georgia'
  ink.fillText('A neighborhood tradition returns', 796, 303, 707)
  for (let col = 0; col < 6; col++) {
    const start = col < 3 ? 612 : 346
    const x = (col < 3 ? 28 : 796) + (col % 3) * 241
    for (let y = start; y <= 1060; y += 14) {
      if (y === start || random() < 0.065) {
        line(x, y, 199, 8)
        continue
      }
      for (let u = 0; u < 215;) {
        const w = Math.min(227 - u, 11 + 36 * random())
        ink.globalAlpha = 0.51 + 0.27 * random()
        line(x + u, y, w, 7)
        u += w + 5
      }
    }
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const paper = new Batch({ uv: 2, color: 3 })
  for (const back of [true, false])
    for (let col = -4; col < 4; col++) {
      const at = paper.count
      for (const [n, t] of [
        [col, 0],
        [col + 1, 0],
        [col + 1, 1],
        [col, 1],
      ]) {
        const u = n / 4
        paper.position.push(0.211 * u, 0.175 + 0.278 * t, -0.366 + 0.069 * Math.abs(u) - 0.152 * t)
        const sign = back ? 1 : -1
        paper.normal.push(sign * 0.284 * Math.sign(col + 0.5), -sign * 0.459, -sign * 0.842)
        paper.uv.push(0.5 + (back ? -0.5 : 0.5) * u, t)
        const tone = 0.72 + 0.27 * Math.abs(u)
        paper.color.push(tone, tone, tone)
      }
      for (const i of back ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) paper.faces.push(at + i)
    }
  const mat = new T.MeshLambertMaterial({ map, vertexColors: true })
  const pages = paper.finish(mat, 'Newspapers').geometry
  const copies = new T.InstancedMesh(pages, mat, seating.length)
  copies.name = 'Washington Square • Sunday edition'
  copies.receiveShadow = true
  copies.layers.set(3)
  copies.frustumCulled = false
  copies.count = 0
  return copies
}

// Pose and batch reusable neighborhood residents. The rig is at the hips,
// shoulders, elbows and knees, so a reclined pair can share a picnic rug.
function neighbors(assets, paint, group) {
  const random = seedRandom(73620),
    batch = new Batch({ color: 3 })
  const visitors = []
  const papers = newspaper()
  function sit(x, z, yaw, index, onBench = false, reading = false) {
    const person = assets['ped' + index + '-low'].clone()
    const scale = onBench ? 1.01 + random() * 0.047 : 0.91 + random() * 0.092
    const lean = onBench ? (reading ? -0.146 : -0.043) : 0.078 + random() * 0.279
    person.rotation.y = yaw
    person.scale.setScalar(scale)
    const offset = onBench ? 0.113 : 0
    person.position.set(
      x - offset * Math.sin(yaw),
      ground(x, z) + (onBench ? 0.44 : 0.032) - 0.79 * scale,
      z - offset * Math.cos(yaw),
    )
    const torso = person.getObjectByName('body')
    const pelvis = new T.Group()
    pelvis.position.y = 0.89
    person.add(pelvis)
    pelvis.attach(torso)
    const arms = []
    for (const part of ['L', 'R']) {
      const leg = person.getObjectByName('leg' + part),
        arm = person.getObjectByName('arm' + part)
      const foot = person.getObjectByName('shin' + part),
        hand = person.getObjectByName('forearm' + part)
      leg.attach(foot)
      arm.attach(hand)
      pelvis.attach(arm)
      const spread = part === 'L' ? 0.19 : -0.19
      leg.rotation.order = 'YXZ'
      leg.rotation.y = spread
      // Solve shin pitch against the height of the blanket under the heel.
      // The Blender rig has a 411 mm thigh and a 490 mm shin.
      const reachXZ = (onBench ? 0.51 : 0.84) * scale
      const heelY = ground(x - reachXZ * Math.sin(yaw + spread), z - reachXZ * Math.cos(yaw + spread))
      if (onBench) {
        const height = (person.position.y - heelY + 0.009) / scale + 0.902 - 0.489
        leg.rotation.x = Math.acos(T.MathUtils.clamp(height / 0.412, -0.15, 0.46)) - 0.075
        foot.rotation.x = -leg.rotation.x
      } else {
        leg.rotation.x = 1.72 + random() * 0.56
        const kneeY =
          person.position.y +
          scale * (0.902 - 0.411 * Math.cos(leg.rotation.x) + 0.031 * Math.sin(leg.rotation.x))
        const drop = (kneeY - heelY - 0.009) / scale
        foot.rotation.x = Math.acos(T.MathUtils.clamp(drop / 0.498, 0, 1)) + 0.169 - leg.rotation.x
      }
      const reach = onBench ? (reading ? 0.24 : 0.346) : lean > 0.27 ? -0.41 : 0.48
      const bend = onBench ? (reading ? 1.28 : 0.55) : lean > 0.27 ? 0.09 : 0.78
      if (onBench && !reading) hand.rotation.y = part === 'L' ? -0.3 : 0.3
      arms.push({ arm, hand, reach, bend })
    }
    visitors.push({
      person,
      pelvis,
      arms,
      index,
      lean,
      onBench,
      paper: reading ? papers.count++ : -1,
      phase: x * 1.7 + z * 0.48,
      last: -Infinity,
    })
  }
  const fabric = ['#AD4435', '#015d68', '#a25229', '#a88f61', '#9a483b', '#53488e', '#366097', '#768046']
  const cream = new T.Color('#ede5be')
  for (const [i, [x, z, yaw]] of picnics.entries()) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const point = (u, v) => [x + u * c + v * s, z - u * s + v * c]
    const dye = new T.Color(fabric[i])
    for (let j = -6; j < 6; j++)
      for (let k = -4; k < 4; k++) {
        const a = batch.count
        batch.faces.push(a, a + 1, a + 2, a, a + 2, a + 3)
        const check = ((Math.abs(j) % 2) + (Math.abs(k) % 2)) * 0.23
        const border = j === -6 || j === 5 || k === -4 || k === 3
        const tint = dye.clone().lerp(cream, [check, border ? 0.46 : 0.04, (Math.abs(k) % 2) * 0.42][i % 3])
        for (const [du, dv] of [
          [0, 0],
          [0, 1],
          [1, 1],
          [1, 0],
        ]) {
          const [u, v] = point((j + du) * 0.19, (k + dv) * 0.171)
          batch.position.push(u, ground(u, v) + 0.009 + 0.008 * Math.sin((j + du) * 2 + dv + k), v)
          batch.normal.push(0, 1, 0)
          // Contact shade on the blanket under seated figures and their basket.
          const a = (j + du) * 0.19,
            b = (k + dv) * 0.171
          const q = (x, y) => Math.exp(-((a - x) ** 2 * 6.5 + (b - y) ** 2 * 12))
          const paired = i % 3 !== 2
          const feet = Math.exp(-((a * 0.94) ** 2 * 10 + (b + 0.013) ** 2 * 9))
          const occlusion = Math.max(
            0.064,
            1 -
              0.92 * q(-0.76, -0.12) -
              (paired ? 0.92 * q(0.72, 0.23) : 0) -
              0.91 * q(0.72, -0.46) -
              (paired ? 0.69 : 0.37) * feet,
          )
          batch.color.push(tint.r * occlusion, tint.g * occlusion, tint.b * occlusion)
        }
      }
    sit(...point(-0.81, -0.13), yaw - 1.86, i < 7 ? i + 1 : 3)
    if (i % 3 !== 2) sit(...point(0.78, 0.28), yaw + 1.13, ((i + 4) % 7) + 1)
    group('MarketBasket', ...point(0.71, -0.46), yaw, 0.86, 0.86, 0.86, 0.03)
  }
  for (const [i, [x, z, angle]] of seating.entries())
    if (i % 3 === 1) sit(x, z, angle + Math.PI, 1 + (i % 7), true, i % 2 === 0)
  const rugs = batch.finish(paint, 'Washington Square • Sunday picnics', false)
  rugs.layers.set(3)
  const people = new T.Group()
  people.add(rugs, papers)
  let crowd

  // Delay the vertex allocation until someone visits. Both levels use the
  // same pivots; only the active drawing range changes when a face is close.
  function buildCrowd() {
    const library = new Map()
    let slots = 0,
      vertices = 0,
      indices = 0
    for (const visitor of visitors) {
      visitor.parts = []
      visitor.person.traverse((node) => {
        if (!node.isMesh) return
        const fine = assets['ped' + visitor.index].getObjectByName(node.name).geometry
        visitor.parts.push({ node, fine, coarse: node.geometry })
        slots++
        for (const geometry of [node.geometry, fine])
          if (!library.has(geometry)) {
            library.set(geometry, 0)
            vertices += geometry.attributes.position.count
            indices += geometry.index.count
          }
      })
    }
    const textile = new T.MeshLambertMaterial({
      vertexColors: true,
      map: assets.ped1.getObjectByName('body').material.map,
    })
    crowd = new T.BatchedMesh(slots, vertices, indices, textile)
    crowd.name = 'Washington Square • visitors'
    crowd.layers.set(3)
    crowd.sortObjects = false
    crowd.frustumCulled = false
    crowd.castShadow = crowd.receiveShadow = true
    people.add(crowd)
    for (const g of library.keys()) library.set(g, crowd.addGeometry(g))
    for (const visitor of visitors)
      for (const part of visitor.parts) {
        part.fine = library.get(part.fine)
        part.coarse = library.get(part.coarse)
        part.id = crowd.addInstance(part.coarse)
      }
  }

  return {
    people,
    animate(p, t) {
      if (!crowd) buildCrowd()
      for (const guest of visitors) {
        const { person, pelvis, arms, lean, phase, parts } = guest
        const dist = person.position.distanceToSquared(p)
        const near = dist < (guest.near ? 12 : 10) ** 2
        const changed = guest.near !== near
        if (!changed && dist > 24 ** 2 && t >= guest.last && t - guest.last < 0.15) continue
        guest.last = t
        guest.near = near
        const turn = Math.sin(t * 0.86 + phase)
        pelvis.rotation.set(lean + 0.016 * Math.sin(t * 1.84 + phase), turn * 0.109, 0.019 * turn, 'YXZ')
        for (const [i, { arm, hand, reach, bend }] of arms.entries()) {
          const gesture =
            !guest.onBench && reach > 0 ? Math.max(0, Math.sin(1.42 * t + phase + i * 3.3)) ** 3 : 0
          arm.rotation.x = reach + gesture * 0.16
          hand.rotation.x = bend + gesture * 0.54
        }
        person.updateMatrixWorld(true)
        if (guest.paper >= 0) {
          papers.setMatrixAt(guest.paper, pelvis.matrixWorld)
          papers.instanceMatrix.needsUpdate = true
        }
        for (const part of parts) {
          if (changed) crowd.setGeometryIdAt(part.id, near ? part.fine : part.coarse)
          crowd.setMatrixAt(part.id, part.node.matrixWorld)
        }
      }
    },
  }
}

function bayGulls(geometry) {
  const clock = { value: 0 }
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.customProgramCacheKey = () => 'BayGulls'
  mat.onBeforeCompile = (s) => {
    s.uniforms.tide = clock
    s.vertexShader =
      'uniform float tide;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float wing=abs(position.x);
      if(wing>.11){
        float t=tide+float(gl_InstanceID)*2.9;
        float flap=sin(12.*t-wing*1.7)*smoothstep(.28,.76,cos(t*1.5))*.66;
        transformed.y+=flap*(wing-.09);
        transformed.x*=1.-flap*flap*.4;
      }
    `,
      )
  }
  const flock = new T.InstancedMesh(geometry, mat, 7),
    transform = new T.Object3D()
  flock.name = 'Washington Square • gulls'
  flock.layers.set(3)
  flock.frustumCulled = false
  return {
    flock,
    update(t) {
      clock.value = t
      for (let i = 0; i < flock.count; i++) {
        const a = t * 0.157 + i * 0.091,
          r = 48 + Math.cos(i * 5.12) * 7
        transform.position.set(
          2641 + Math.cos(a) * r,
          41 + Math.sin(a * 2 + 0.14 * i) * 6 + i * 1.31,
          -3976 + Math.sin(a) * r * 0.79,
        )
        transform.rotation.set(
          0.032 * Math.cos(3 * a),
          Math.atan2(Math.sin(a), -0.79 * Math.cos(a)),
          0.18 + 0.13 * Math.sin(2 * a + i),
          'YXZ',
        )
        transform.updateMatrix()
        flock.setMatrixAt(i, transform.matrix)
      }
      flock.instanceMatrix.needsUpdate = true
    },
  }
}

export function northPark(scene, assets, lots) {
  const square = new T.Group()
  square.name = 'Washington Square'
  scene.add(square)
  const { mesh, canvas } = lawn(),
    { patch, refresh } = grass(canvas)
  square.add(mesh, patch)
  const models = {}
  assets.northpark.traverse((o) => {
    if (o.isMesh) models[o.name] = o.geometry
  })
  const paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const leaves = new T.MeshLambertMaterial({
    map: assets.treeA.material.map,
    alphaTest: 0.39,
    side: T.DoubleSide,
    vertexColors: true,
  })
  const glass = new T.MeshLambertMaterial({ vertexColors: true, emissive: 0xffae55 })
  const batches = new Map(),
    random = seedRandom(6713)
  function put(name, x, z, yaw = 0, w = 1, h = w, d = w, offset = 0, color = null) {
    if (!batches.has(name)) batches.set(name, [])
    const m = new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(w, h, d))
    m.setPosition(x, ground(x, z) + offset, z)
    batches.get(name).push({ m, color })
  }
  for (const [x, z, r] of poplars) {
    put(
      'SquarePoplar',
      x,
      z,
      random() * 6,
      0.84 + r * 0.013,
      r / 18,
      0.85 + r * 0.013,
      -0.07,
      new T.Color(0.84, 0.97, 0.77),
    )
    lots.collider(x, z, 0.53, 0.53)
  }
  for (const [i, [x, z, h, r]] of canopy.entries()) {
    const scale = h / [10.2, 8.5, 10.3][i % 3],
      w = r / [3.6, 4.5, 3.8][i % 3]
    put(
      ['treeA', 'treeB', 'treeC'][i % 3],
      x,
      z,
      random() * 6,
      w,
      scale,
      w,
      -0.09,
      new T.Color(0.73 + random() * 0.49, 0.8 + random() * 0.29, 0.72 + random() * 0.38),
    )
    lots.collider(x, z, 0.42 * w, 0.42 * w)
  }
  for (const [x, z, angle] of seating) {
    put('SquareBench', x, z, angle)
    lots.collider(x, z, 1.92, 0.49, angle)
  }
  for (const [x, z] of lamps) {
    put('SquarePost', x, z)
    put('SquareOpal', x, z)
    lots.collider(x, z, 0.25, 0.25)
  }
  for (const [x, z, a] of entrances) {
    put('SquareSign', x, z, a)
    lots.collider(x, z, 0.25, 0.25)
  }
  for (const [x, z, a, s] of dogs) put('SquareDog', x, z, a, s, s, s, 0.003)
  for (const [i, [x, z, len, a]] of beds.entries()) {
    for (let j = 0; j < len; j++) {
      const u = j - len / 2 + 0.5,
        v = random() * 0.67 - 0.335
      put(
        ['Lilies', 'Poppies', 'Daisies'][Math.floor((i + j / 3) % 3)],
        x + Math.cos(a) * u - Math.sin(a) * v,
        z + Math.sin(a) * u + Math.cos(a) * v,
        random() * 6.28,
        1.32,
        0.69 + random() * 0.47,
        1.28,
        -0.033,
      )
    }
  }
  put('SquareFountain', ...fountain, 0.15)
  lots.collider(...fountain, 2.59, 2.59)
  const { people, animate } = neighbors(assets, paint, put)
  const { flock, update } = bayGulls(models.BayGull)
  square.add(people, flock, lettering())
  const clock = { value: 0 }
  const dog = retrievers(clock)
  const far = [],
    near = []
  for (const [name, poses] of batches) {
    const tree = !models[name] || name === 'SquarePoplar'
    const mat = tree ? leaves : name === 'SquareOpal' ? glass : name === 'SquareDog' ? dog : paint
    const group = new T.InstancedMesh(models[name] || assets[name].geometry, mat, poses.length)
    group.name = 'Washington Square • ' + name
    for (const [i, { m, color }] of poses.entries()) {
      group.setMatrixAt(i, m)
      if (color) group.setColorAt(i, color)
    }
    group.receiveShadow = true
    group.castShadow =
      tree || ['SquareSign', 'SquareFountain', 'SquareDog', 'SquareBench', 'SquarePost'].includes(name)
    if (['Poppies', 'Daisies', 'Lilies', 'MarketBasket', 'SquareBench', 'SquareDog'].includes(name)) {
      group.layers.set(3)
      near.push(group)
    } else if (tree) {
      const tall = name === 'SquarePoplar'
      const proxy = new T.InstancedMesh(
        assets[tall ? 'cypressFar' : 'treeFar'].geometry,
        leaves,
        poses.length,
      )
      proxy.name = 'Washington Square • shade trees'
      for (const [i, { m, color }] of poses.entries()) {
        proxy.setMatrixAt(i, tall ? m.clone().scale(new T.Vector3(1, 1.8, 1)) : m)
        proxy.setColorAt(i, color)
      }
      square.add(proxy)
      far.push(proxy)
      near.push(group)
      group.layers.set(3)
    }
    square.add(group)
  }
  const baskets = square.getObjectByName('Washington Square • MarketBasket')
  const pets = square.getObjectByName('Washington Square • SquareDog')
  return (p, t, rebuild) => {
    const dist = (p.x - 2636) ** 2 + (p.z + 3977) ** 2
    square.visible = dist < 670 ** 2
    if (!square.visible) return
    clock.value = t
    refresh(p, t)
    const nearView = dist < 212 ** 2
    for (const group of near) group.visible = nearView
    for (const group of far) group.visible = !nearView
    people.visible = nearView && night.value < 0.86 && wetness.value < 0.56
    if (people.visible) animate(p, t)
    baskets.visible = people.visible
    pets.visible = people.visible
    glass.emissiveIntensity = night.value * 3.7
    if (rebuild && dist < 320 ** 2) {
      for (const [x, z] of lamps) pool(x, z, ground(x, z) + 1, 7.86, 0.87)
      pool(...fountain, ground(...fountain) + 1, 7.5, 0.9, 4)
    }
    flock.visible = night.value < 0.74
    if (flock.visible) update(t)
  }
}
