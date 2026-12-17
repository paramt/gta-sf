// A playable interpretation of the pre-renovation Portsmouth Square,
// including the pedestrian bridge from the plaza over Kearny. The surface
// follows the four survey corners. Local +U points downhill toward the bay.
import * as T from 'three'
import { StreetInstances } from './instances.js'
import { ground, seedRandom, sidewalkRise } from './city.js'
import { Batch } from './terrain.js'
import { pool } from './streetLights.js'
import { diners } from './northDiners.js'
import { textures } from './textures.js'

const cx = 3052.95,
  cz = -3311.35,
  yaw = 0.1524,
  c = Math.cos(yaw),
  s = Math.sin(yaw)
const world = (u, v) => ({ x: cx + c * u + s * v, z: cz - s * u + c * v })
function at(u, v, rot = 0, scale = 1) {
  const { x, z } = world(u, v)
  return { x, z, y: ground(x, z) + 0.021, yaw: yaw + rot, scale }
}
export function inPortsmouth(x, z) {
  const dx = x - cx,
    dz = z - cz
  return (
    Math.abs(dx) < 39 &&
    Math.abs(dz) < 48 &&
    Math.abs(dx * c - dz * s) < 31.25 &&
    Math.abs(dz * c + dx * s) < 42.2
  )
}

const courts = [
  [-12, 4],
  [15, 19],
]
const outdoor = [
  [-22, -5],
  [-21, -10],
  [-16, -8],
  [12, 9],
  [21, 8],
  [-17, 20],
  [-14, 23],
  [-21, 23],
  [7, 30],
]
const gardens = [
  [-25, -31, 3.8],
  [-10, -32, 5.2],
  [8, -35, 3.3],
  [21, -33, 5.4],
  [-22, -18, 3.6],
  [-5, -8, 3.1],
  [10, -8, 4.5],
  [22, -6, 3.85],
  [-23, 7, 2.8],
  [0, 6, 3.2],
  [-25, 15, 2.84],
  [-3, 19, 4.2],
  [-23, 32, 4.2],
  [-8, 33, 4.7],
  [21, 32, 4.6],
  [25, 18, 2.6],
]
const standards = [
  [-26, -3],
  [-25, -26],
  [-1, -29],
  [16, -12],
  [1, 14],
  [-8, 25],
  [-19, 14],
  [23, 1],
  [10, 34],
  [25, 26],
  [-18, -36],
]
const way = world(-15.4, 36.6)

function stone(shadows) {
  const deck = new Batch({ uv: 2, occlusion: 1, planting: 1 })
  for (let j = 0; j <= 84; j++)
    for (let i = 0; i <= 62; i++) {
      const u = i - 31,
        v = j - 42
      const { x, z } = world(u, v)
      const bed = Math.min(...gardens.map(([a, b, r]) => Math.hypot(u - a, v - b) - r))
      deck.position.push(
        x,
        ground(x, z) + 0.019 + sidewalkRise(x, z) + Math.min(0.178, Math.max(0, -bed * 0.23)),
        z,
      )
      const nx = (ground(x - 1, z) - ground(x + 1, z)) * 0.5
      const nz = (ground(x, z - 1) - ground(x, z + 1)) * 0.5
      deck.normal.push(nx, 1, nz)
      deck.uv.push(u, v)
      let occlusion = 1
      for (const [a, b, r, amount] of shadows) {
        const d2 = ((u - a) ** 2 + (v - b) ** 2) / (r * r)
        if (d2 < 4) occlusion *= 1 - amount * Math.exp(-d2)
      }
      deck.occlusion.push(occlusion)
      deck.planting.push(bed)
      const k = deck.count - 1
      if (i && j) deck.faces.push(k - 64, k - 1, k, k - 64, k, k - 63)
    }
  const paving = new T.MeshLambertMaterial({ color: 0xffffff })
  paving.onBeforeCompile = (shader) => {
    shader.uniforms.ctAggregate = { value: textures.aggregate }
    shader.vertexShader =
      'attribute float occlusion, planting; varying vec4 plaza;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n plaza=vec4(uv,occlusion,planting);',
      )
    shader.fragmentShader =
      'uniform sampler2D ctAggregate; varying vec4 plaza;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec2 q=plaza.xy;
        vec2 axis=abs(mod(q+vec2(1.,2.),vec2(8.,9.))-vec2(4.,4.5));
        float frame=length(q-vec2(-12.,4.));
        float outer=length(q-vec2(15.,19.));
        float court=min(frame,outer);
        vec2 paver=q;
        float roundel=step(court,5.84);
        if(roundel>.5)paver=vec2(.707*q.x+.707*q.y,.707*q.y-.707*q.x);
        float path=1.-smoothstep(1.22,1.29,min(abs(q.y+1.),abs(q.x-4.)));
        float band=mix(1.-step(.18,min(axis.x,axis.y)),step(5.,court),roundel);
        vec2 grid=paver*mix(vec2(2.67,5.34),vec2(1.7),max(roundel,path));
        grid.x+=mod(floor(grid.y),2.)*.5*(1.-roundel);
        vec2 uv=abs(fract(grid)-.5);
        float lines=1.-smoothstep(.435,.494,max(uv.x,uv.y));
        float vis=1.-smoothstep(.14,.85,fwidth(grid.x)+fwidth(grid.y));
        float seed=fract(52.982*fract(dot(floor(grid),vec2(.063,.0182))));
        float grain=texture2D(ctAggregate,q/8.).g;
        vec3 tile=mix(vec3(.37,.172,.103),vec3(.51,.427,.302),max(roundel,path));
        tile=mix(tile,vec3(.094,.137,.125),band);
        tile*=.68+.232*seed*vis+.524*grain;
        tile*=1.-.31*vis*(1.-lines);
        float ring=1.-smoothstep(.064,.082,abs(court-4.615));
        vec3 loam=vec3(.121,.079,.036)*(.21+1.41*grain);
        vec3 color=mix(tile,vec3(.59,.357,.103),ring);
        diffuseColor.rgb=mix(loam,color,smoothstep(-.06,.07,plaza.w))*plaza.z;
      `,
      )
  }
  const groundMesh = deck.finish(paving, 'Portsmouth • terracotta and granite')
  groundMesh.layers.set(2)
  return groundMesh
}

function structures(scene, lots) {
  const batch = new Batch({ color: 3 })
  const wood = new T.Color()
  const block = new T.BoxGeometry(1, 1, 1)
  const posts = new T.CylinderGeometry(1, 1, 1, 9)
  const loc = new T.Vector3()
  function part(g, x, z, y, w, d, h, angle, tint, rise = 0) {
    const a = Math.cos(angle),
      b = Math.sin(angle)
    const { position: p, normal: n } = g.attributes
    wood.setHex(tint)
    batch.addIndices(g)
    for (let i = 0; i < p.count; i++) {
      const dx = p.getX(i) * w,
        dz = p.getZ(i) * d
      batch.position.push(x + a * dx + b * dz, y + p.getY(i) * h + rise * dx, z - b * dx + a * dz)
      loc.fromBufferAttribute(n, i)
      batch.normal.push(a * loc.x + b * loc.z, loc.y, -b * loc.x + a * loc.z)
      batch.color.push(...wood)
    }
  }
  const { x, z } = way
  const y = ground(x, z)
  part(block, x, z, y + 0.52, 4.82, 0.56, 1.59, yaw, 0x615445)
  part(block, x, z, y + 1.32, 5.13, 0.773, 0.27, yaw, 0x215f51)
  part(block, x, z, y + 1.49, 5.26, 0.81, 0.102, yaw, 0x9c7842)
  lots.collider(x, z, 4.82, 0.55, yaw)
  const sheet = document.createElement('canvas')
  sheet.width = 1536
  sheet.height = 384
  const g = sheet.getContext('2d')
  g.fillStyle = '#183c38'
  g.fillRect(0, 0, 1536, 384)
  g.strokeStyle = '#ceac63'
  g.lineWidth = 7
  g.strokeRect(16, 16, 1504, 352)
  g.fillStyle = '#f7e7bc'
  g.textAlign = 'center'
  g.font = 'bold 149px "PingFang TC",serif'
  g.fillText('花  園  角  廣  場', 768, 178)
  g.font = 'bold 123px Georgia'
  g.fillText('PORTSMOUTH  SQUARE', 768, 313, 1406)
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  for (const k of [-1, 1]) {
    const plate = new T.Mesh(new T.PlaneGeometry(4.11, 1.03), new T.MeshLambertMaterial({ map }))
    plate.name = 'Portsmouth Square • entrance'
    plate.position.set(x + 0.291 * s * k, y + 0.684, z + 0.291 * c * k)
    plate.rotation.y = yaw + (k < 0 ? Math.PI : 0)
    scene.add(plate)
  }
  // Cross Kearny with the bridge deck held above the road. The piers
  // stand on either side of the sidewalk. Seven inset panels per bay.
  const angle = 0.1611,
    span = 65.3,
    slope = 0.018
  const along = (t, u) => [
    3044.8 + Math.cos(angle) * t + Math.sin(angle) * u,
    -3330.6 - Math.sin(angle) * t + Math.cos(angle) * u,
  ]
  const piece = (t, u, h, w, d, ht, color) =>
    part(block, ...along(t, u), 16.96 + t * slope + h, w, d, ht, angle, color, slope)
  piece(span / 2, 0, -0.36, span, 6.7, 0.712, 0x978474)
  piece(span / 2, 0, -0.011, span, 6.95, 0.19, 0xcfbca2)
  piece(span / 2, 0, 0.088, span, 5.9, 0.028, 0x975946)
  for (const side of [-1, 1]) {
    const offset = 3.246 * side
    piece(span * 0.5, offset, 0.277, span, 0.368, 0.452, 0xbdb49f)
    piece(span * 0.5, offset, 1.133, span, 0.19, 0.115, 0x236853)
    piece(span * 0.5, offset, 0.668, span, 0.134, 0.086, 0x236853)
    for (let i = 0; i < 34; i++) {
      const length = span / 34
      piece(i * length, offset, 0.692, 0.23, 0.422, 1.225, 0xbcae98)
      piece(i * length, offset, 1.325, 0.312, 0.5, 0.13, 0xdfd1ba)
      for (let j = 1; j < 8; j++) piece((i + j / 8) * length, offset, 0.743, 0.041, 0.068, 0.674, 0x23463e)
    }
    for (const t of [6.8, 19, 32, 61]) {
      const [x, z] = along(t, side * 2.32)
      const base = ground(x, z)
      const rise = 16.61 + t * slope - base
      if (rise < 0.02) continue
      part(posts, x, z, base + rise * 0.5, 0.573, 0.573, rise + 0.32, angle, 0x988171)
      lots.collider(x, z, 0.94, 0.94, angle)
    }
  }
  // The first bays are embedded in the sloping west plaza.
  for (let i = 0; i < 25; i++) {
    const [x, z] = along(i + 0.55, 0)
    const drop = 16.98 + (i + 0.55) * slope - ground(x, z)
    if (drop > 0.125) lots.collider(x, z, 1.06, 6.73, angle)
    if (drop > 0)
      part(block, x, z, 16.88 + i * slope - drop * 0.5, 1.04, 6.31, drop + 0.28, angle, 0xb9a58e, slope)
  }
  for (const [u, v, r] of gardens) {
    for (let i = 0; i < 26; i++) {
      const a = (i * Math.PI) / 13
      const { x, y, z } = at(u + r * Math.cos(a), v + r * Math.sin(a))
      part(block, x, z, y - 0.07, r * 0.251, 0.309, 0.766, yaw - a + Math.PI / 2, 0xb08864)
      part(block, x, z, y + 0.335, r * 0.256, 0.39, 0.099, yaw - a + Math.PI / 2, 0xe4c691)
    }
  }
  scene.add(
    batch.finish(
      new T.MeshLambertMaterial({ vertexColors: true }),
      'Portsmouth • bridge and garden walls',
      true,
    ),
  )
}

export function portsmouth(scene, assets, lots, kit) {
  const square = new T.Group()
  square.name = 'Portsmouth Square'
  square.visible = false
  scene.add(square)
  const shade = [],
    guests = []
  const random = seedRandom(6843),
    leaves = seedRandom(3327)
  structures(square, lots)
  const foliage = new T.MeshLambertMaterial({
    map: assets.treeA.material.map,
    side: T.DoubleSide,
    vertexColors: true,
    alphaTest: 0.42,
  })
  const planted = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const batches = new Map()
  function put(name, pose, tint = 0xffffff) {
    if (!batches.has(name)) batches.set(name, [])
    batches.get(name).push({ pose, tint })
  }
  for (const [i, [u, v, r]] of gardens.entries()) {
    const a = at(u, v, random() * 6, 0.81 + r * 0.093)
    lots.collider(a.x, a.z, r * 1.59, r * 1.59, yaw)
    shade.push([u, v, r, 0.73])
    const w = r * 0.314
    a.scale = [w, 0.929 + random() * 0.42, w]
    put(['treeA', 'treeB', 'treeC'][i % 3], a, i % 5 === 0 ? 0xf79eac : 0xd7e7c9)
    const m = Math.round((r - 1) * 4.11)
    for (let k = 0; k < m; k++) {
      const angle = (k / m) * Math.PI * 2 + i
      const d = r - 1.21 + leaves() * 0.26
      const b = at(u + Math.cos(angle) * d, v + Math.sin(angle) * d, -angle + 1.571, [
        1.11,
        0.89 + leaves() * 0.58,
        1.08,
      ])
      b.y += 0.149
      kit.add('Azalea', b, 133, { fine: true, casts: false })
    }
    for (let j = 0; j < 15; j++) {
      const d = (r - 1.22) * Math.sqrt(random()),
        angle = random() * 6.28
      const b = at(u + d * Math.cos(angle), v + d * Math.sin(angle), angle, 0.66 + random() * 0.49)
      b.y += 0.165
      put(i % 2 ? 'Poppies' : 'Lilies', b)
    }
  }
  function table(u, v, rot, shelter) {
    const a = at(u, v, rot)
    kit.add('TeaTable', a, 105, { fine: true, casts: false })
    shade.push([u, v, 1.2, 0.59])
    lots.collider(a.x, a.z, 1.01, 2.09, a.yaw)
    const phase = random() * 6.28
    for (const k of [-1, 1]) {
      if (!shelter && random() < 0.158) continue
      guests.push({
        x: a.x + Math.sin(a.yaw) * 0.79 * k,
        z: a.z + Math.cos(a.yaw) * 0.79 * k,
        y: a.y,
        yaw: a.yaw + (k < 0 ? Math.PI : 0),
        phase: phase + (k < 0 ? Math.PI : 0),
        size: 0.942 + random() * 0.092,
        chess: true,
        type: Math.floor(random() * 6),
        shelter,
      })
    }
  }
  for (const [u, v] of courts) {
    const a = at(u, v)
    shade.push([u, v, 4.5, 0.49])
    kit.add('Pavilion', a, 422)
    kit.add('Eaves', a, 123, { fine: true, casts: false })
    for (let i = 0; i < 6; i++) {
      const b = at(u + 3.33 * Math.cos((i * Math.PI) / 3), v + 3.33 * Math.sin((i * Math.PI) / 3))
      lots.collider(b.x, b.z, 0.382, 0.382)
    }
    table(u - 1.39, v, 0.083, true)
    table(u + 1.39, v, -0.24, true)
  }
  for (const [u, v] of outdoor) table(u, v, random() * 2.5, false)
  for (const [u, v] of standards) {
    const light = at(u, v)
    lots.collider(light.x, light.z, 0.36, 0.36, yaw)
    kit.add('DragonPost', light, 156)
    kit.add('DragonWork', at(u, v), 63, { fine: true })
    shade.push([u, v, 0.72, 0.72])
  }
  for (const [u, v, angle] of [
    [-12, -2.2, 0],
    [-6, 4, Math.PI / 2],
    [15, 26, 0],
  ]) {
    const a = at(u, v, angle)
    kit.add('MoonWindow', a, 180)
    for (const side of [-1, 1])
      lots.collider(
        a.x + side * 1.56 * Math.cos(a.yaw),
        a.z - side * 1.56 * Math.sin(a.yaw),
        1.13,
        0.31,
        a.yaw,
      )
  }
  for (const [u, v, angle] of [
    [-25, 1, Math.PI / 2],
    [0, 13, -Math.PI / 2],
    [-18, 27, 0],
    [17, -2, Math.PI],
    [14, -30, 0],
    [20, -30, 0],
    [4, 16, Math.PI / 2],
    [-25, 26, Math.PI / 2],
  ]) {
    const a = at(u, v, angle)
    shade.push([u, v, 1.18, 0.6])
    put('SquareBench', a)
    lots.collider(a.x, a.z, 1.92, 0.58, a.yaw)
  }
  const near = []
  for (const [name, list] of batches) {
    const tree = name.startsWith('tree')
    const geometry = tree ? assets[name].geometry : assets.northpark.getObjectByName(name).geometry
    const mesh = new StreetInstances(geometry, tree ? foliage : planted, list.length)
    mesh.name = 'Portsmouth • ' + name
    mesh.receiveShadow = true
    mesh.castShadow = tree
    if (!tree) {
      near.push(mesh)
      mesh.layers.set(3)
    }
    for (const [i, { pose: a, tint }] of list.entries()) {
      const scale =
        typeof a.scale === 'number' ? new T.Vector3().setScalar(a.scale) : new T.Vector3(...a.scale)
      const mat = new T.Matrix4().makeRotationY(a.yaw).scale(scale).setPosition(a.x, a.y, a.z)
      mesh.setMatrixAt(i, mat)
      mesh.setColorAt(i, new T.Color(tint))
    }
    square.add(mesh)
  }
  square.add(stone(shade))
  const court = { guests, fine: { visible: false } }
  let people
  return (p, t, rebuild) => {
    if (rebuild) {
      const dist = Math.hypot(cx - p.x, cz - p.z)
      square.visible = dist < 415
      for (const m of near) m.visible = dist < 134
      court.fine.visible = dist < 139
      if (court.fine.visible) people ??= diners(scene, assets)
      if (square.visible)
        for (const [u, v] of [...courts, ...standards]) {
          const a = at(u, v)
          pool(a.x, a.z, a.y, 10, 0.83)
        }
    }
    people?.([court], p, t, rebuild)
  }
}
