// The diagonal avenue gets its own tricolour standards, vertical silk banners
// and suspended lamps. Positions come from the imported street intersections.
import * as T from 'three'
import { StreetInstances } from './instances.js'
import { roads, roadDist, ground, sidewalkRise, inNorthBeach, seedRandom, cornerSetback } from './city.js'
import { curbCuts, inDriveway } from './curbCuts.js'
import { pool } from './streetLights.js'
import { night } from './surfaces.js'
import { Batch } from './terrain.js'

export const avenue = (e) => e.name === 'Columbus Ave' && inNorthBeach(e.p.x, e.p.z)
const iron = 0x244342,
  patina = 0x47635b,
  brass = 0xc49853,
  black = 0x191b20
const tricolour = [0x00794c, 0xffefcc, 0xbc2526]
const vector = (x, y, z) => new T.Vector3(x, y, z)

// All small parts of the lamppost share one buffer. 'lit' distinguishes
// the two glass shades from the painted iron, including in wet reflections.
function standard() {
  const batch = new Batch({ color: 3, lit: 1 })
  const colour = new T.Color()
  function part(g, tint, x = 0, y = 0, z = 0, bulb = 0) {
    const { position: p, normal: n } = g.attributes
    if (g.index) batch.addIndices(g)
    else for (let i = 0; i < p.count; i++) batch.faces.push(batch.count + i)
    colour.setHex(tint)
    for (let i = 0; i < p.count; i++) {
      batch.position.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z)
      batch.normal.push(n.getX(i), n.getY(i), n.getZ(i))
      batch.color.push(colour.r, colour.g, colour.b)
      batch.lit.push(bulb)
    }
  }
  function turn(profile, tint, z = 0, bulb = 0) {
    part(
      new T.LatheGeometry(
        profile.map(([y, x]) => new T.Vector2(x, y)),
        12,
      ),
      tint,
      0,
      0,
      z,
      bulb,
    )
  }
  function curve(points, r, tint = iron, x = 0) {
    const path = new T.CatmullRomCurve3(points.map(([z, y]) => vector(x, y, z)))
    part(new T.TubeGeometry(path, points.length * 2, r, 6), tint)
  }
  turn(
    [
      [-0.2, 0.21],
      [0.1, 0.21],
      [0.16, 0.18],
      [0.28, 0.175],
      [0.3, 0.15],
      [0.78, 0.135],
      [0.88, 0.18],
      [0.94, 0.156],
      [1.05, 0.102],
      [6.93, 0.068],
      [7.04, 0.12],
      [7.11, 0.025],
      [7.19, 0],
    ],
    iron,
  )
  for (const y of [0.27, 0.81, 0.91, 1.08, 2.32, 3.6, 4.25, 6.01, 6.99])
    turn(
      [
        [y, 0.078],
        [y + 0.024, 0.119],
        [y + 0.063, 0.119],
        [y + 0.091, 0.078],
      ],
      y > 0.9 ? brass : patina,
    )
  for (let i = 0; i < 3; i++) {
    const y = 1.18 + i * 0.37
    turn(
      [
        [y, 0.104],
        [y + 0.372, 0.104],
      ],
      tricolour[2 - i],
    )
  }
  curve(
    [
      [0, 6.36],
      [0.6, 6.98],
      [1.29, 7.18],
      [2, 7.02],
      [2.35, 6.67],
      [2.35, 6.49],
    ],
    0.048,
  )
  curve(
    [
      [0, 5.93],
      [0.58, 6.44],
      [1.22, 6.7],
      [1.93, 6.7],
      [2.34, 6.49],
    ],
    0.029,
    patina,
  )
  curve(
    [
      [0.46, 6.42],
      [0.83, 6.68],
      [1, 6.93],
      [1.18, 7.08],
      [1.35, 6.97],
      [1.24, 6.88],
    ],
    0.024,
    brass,
  )
  turn(
    [
      [6.36, 0.11],
      [6.48, 0.115],
      [6.58, 0.058],
    ],
    brass,
    2.35,
  )
  turn(
    [
      [6.12, 0.41],
      [6.17, 0.405],
      [6.23, 0.31],
      [6.3, 0.26],
      [6.41, 0.09],
    ],
    iron,
    2.35,
  )
  turn(
    [
      [6.09, 0.404],
      [6.14, 0.418],
    ],
    brass,
    2.35,
  )
  turn(
    [
      [5.85, 0],
      [5.88, 0.19],
      [6.01, 0.298],
      [6.11, 0.32],
    ],
    0xffedcd,
    2.35,
    1,
  )
  curve(
    [
      [0, 3.52],
      [-0.52, 3.89],
      [-0.94, 4.06],
      [-1.21, 4.36],
    ],
    0.038,
  )
  turn(
    [
      [4.26, 0],
      [4.39, 0.125],
      [4.45, 0.16],
    ],
    brass,
    -1.21,
  )
  part(new T.SphereGeometry(0.252, 12, 7), 0xffefda, 0, 4.63, -1.21, 1)
  turn(
    [
      [4.8, 0.245],
      [4.89, 0.12],
      [5.03, 0],
    ],
    iron,
    -1.21,
  )
  for (const y of [3.38, 5.65])
    curve(
      [
        [0, y],
        [1.27, y],
      ],
      0.027,
      brass,
    )
  // A hanging basket with trailing geraniums over the sidewalk.
  for (const x of [-0.14, 0.14])
    curve(
      [
        [-0.63, 3.91],
        [-0.72, 3.47],
        [-0.84, 3.09],
      ],
      0.012,
      black,
      x,
    )
  turn(
    [
      [2.8, 0],
      [2.89, 0.223],
      [3.08, 0.346],
      [3.13, 0.35],
    ],
    0x96583b,
    -0.84,
  )
  const random = seedRandom(382)
  for (let i = 0; i < 92; i++) {
    const a = i * 2.4,
      r = 0.422 * Math.sqrt(random()),
      flower = i > 60
    const shade = (flower ? [0xe01e22, 0xffcabf, 0x9f1c35] : [0x496b1e, 0x27401f, 0x5c7728, 0x1c4a2d])[
      Math.floor(random() * (flower ? 3 : 4))
    ]
    const h = 3.2 - 0.426 * Math.max(0, (r - 0.295) * 5) + random() * 0.116
    part(
      new T.IcosahedronGeometry(flower ? 0.068 : 0.115, 0),
      shade,
      Math.sin(a) * r,
      h + (flower ? 0.079 : 0),
      Math.cos(a) * r - 0.84,
    )
  }
  const paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  paint.onBeforeCompile = (s) => {
    s.uniforms.nbNight = night
    s.vertexShader =
      'attribute float lit; varying float globe;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n globe=lit;')
    s.fragmentShader =
      'uniform float nbNight; varying float globe;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      outgoingLight+=globe*vec3(1.,.58,.216)*(.085+nbNight*2.95);
      #include <opaque_fragment>
    `,
      )
  }
  return batch.finish(paint, 'Avenue standard')
}

// Two ink palettes, one silk-screen illustration of Coit Tower, a gull
// against the setting sun, and the stepped roofs of Telegraph Hill.
function banner() {
  const sheet = document.createElement('canvas')
  sheet.width = 768
  sheet.height = 768
  const c = sheet.getContext('2d')
  for (let i = 0; i < 2; i++) {
    const bg = i ? '#19423d' : '#a42531',
      paper = '#ffebbd',
      gold = '#f3ae4a'
    c.save()
    c.translate(i * 384, 0)
    c.fillStyle = bg
    c.fillRect(0, 0, 384, 768)
    c.strokeStyle = gold
    c.lineWidth = 5
    c.strokeRect(17, 16, 350, 736)
    c.fillStyle = paper
    c.textAlign = 'center'
    c.font = 'bold 27px Georgia'
    c.fillText('S A N    F R A N C I S C O', 192, 76, 300)
    c.font = 'bold 85px Georgia'
    c.fillText('NORTH', 192, 177, 315)
    c.fillText('BEACH', 192, 257, 315)
    c.fillStyle = gold
    c.beginPath()
    c.arc(192, 448, 142, 0, Math.PI * 2)
    c.fill()
    const poly = (color, pts) => {
      c.fillStyle = color
      c.beginPath()
      for (const [x, y] of pts) c.lineTo(x, y)
      c.closePath()
      c.fill()
    }
    poly(paper, [
      [168, 622],
      [177, 386],
      [159, 375],
      [159, 331],
      [239, 331],
      [239, 375],
      [221, 386],
      [230, 622],
    ])
    c.fillStyle = bg
    for (let x = 168; x <= 225; x += 17) c.fillRect(x, 340, 10, 29)
    c.fillRect(199, 389, 7, 190)
    c.fillRect(212, 389, 4, 185)
    for (let i = 0; i < 7; i++) {
      const x = 31 + i * 46,
        y = 566 - Math.sin(i * 0.43) * 55
      poly(i % 2 ? paper : bg, [
        [x, y],
        [x + 16, y - 13],
        [x + 45, y - 13],
        [x + 45, 618],
        [x, 618],
      ])
      c.fillStyle = i % 2 ? bg : paper
      for (let j = 0; j < 3; j++) c.fillRect(x + 6 + j * 12, y + 9, 7, 17)
    }
    poly(bg, [
      [245, 424],
      [276, 434],
      [305, 414],
      [278, 446],
    ])
    c.fillStyle = paper
    c.font = 'italic bold 51px Georgia'
    c.fillText('Little Italy', 192, 688, 301)
    for (let j = 0; j < 3; j++) {
      c.fillStyle = ['#009365', paper, '#e94836'][j]
      c.fillRect(59 + j * 89, 715, 89, 11)
    }
    c.restore()
  }
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const mat = new T.MeshLambertMaterial({ map, side: T.DoubleSide })
  const cloth = new T.PlaneGeometry(1.075, 2.23, 7, 16)
  cloth.rotateY(-Math.PI * 0.5)
  cloth.translate(0, 4.515, 0.683)
  mat.onBeforeCompile = (s) => {
    s.uniforms.clockSilk = wind
    s.uniforms.inkNight = night
    s.vertexShader =
      'uniform float clockSilk;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float a=sin(uv.y*3.14159);
      float id=instanceMatrix[3].x;
      transformed.x+=a*(.059*sin(id+uv.x*5.+uv.y*6.+clockSilk*2.44)+.04*cos(uv.y*13.+clockSilk*3.1));
      vMapUv.x=(vMapUv.x+step(0.,sin(id)))*.5;
    `,
      )
    s.fragmentShader =
      'uniform float inkNight;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 coord=vMapUv;
      if(!gl_FrontFacing)coord.x=floor(2.*coord.x)+.5-coord.x;
      diffuseColor*=texture2D(map,coord);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      outgoingLight+=diffuseColor.rgb*(.11+inkNight*(.22+.38*vMapUv.y));
      #include <opaque_fragment>
    `,
        )
  }
  return new T.Mesh(cloth, mat)
}

const wind = { value: 0 }
export function standards() {
  const posts = []
  for (const e of roads) {
    if (!avenue(e) || e.len < 33) continue
    const n = Math.max(1, Math.round(e.len / 36))
    for (let i = 0; i < n; i++) {
      const t = (e.len * (i + 0.5)) / n
      const pair = []
      for (const side of [-1, 1]) {
        const cuts = curbCuts(e, side)
        for (const shift of [0, 2, -2, 4, -4, 6, -6]) {
          const a = t + shift,
            offset = side * (e.width * 0.5 + 0.88)
          if (a < cornerSetback(e, e.p, offset) + 4.8 || e.len - a < cornerSetback(e, e.q, offset) + 4.8)
            continue
          const x = e.p.x + e.dx * a - e.dz * offset,
            z = e.p.z + e.dz * a + e.dx * offset
          if (roadDist(x, z) < 0.74 || inDriveway(cuts, a) || a < 11 || a > e.len - 11) continue
          pair.push({
            x,
            z,
            y: ground(x, z) + sidewalkRise(x, z),
            yaw: Math.atan2(e.dz * side, -e.dx * side),
          })
          break
        }
      }
      if (pair.length) posts.push(pair)
    }
  }
  return posts
}

function festoons(scene, pairs) {
  const cable = new Batch({}),
    lights = [],
    colour = []
  const tangent = new T.Vector3()
  // Cable geometry maintains a narrow silhouette from below and above.
  function wire(a, b, sag, count) {
    const steps = count || 10
    const anchor = cable.count
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      const p = new T.Vector3().lerpVectors(a, b, t)
      p.y -= 4 * sag * t * (1 - t)
      tangent.subVectors(b, a)
      tangent.y -= 4 * sag * (1 - 2 * t)
      tangent.normalize()
      const axis = vector(-tangent.z, 0, tangent.x).normalize()
      const upright = new T.Vector3().crossVectors(axis, tangent)
      for (let i = 0; i < 3; i++) {
        const angle = (i * Math.PI * 2) / 3
        const n = axis.clone().multiplyScalar(Math.cos(angle)).addScaledVector(upright, Math.sin(angle))
        cable.position.push(p.x + n.x * 0.019, p.y + n.y * 0.019, p.z + n.z * 0.019)
        cable.normal.push(n.x, n.y, n.z)
        if (j) {
          const k = anchor + (j - 1) * 3 + i,
            v = i === 2 ? k - 2 : k + 1
          cable.faces.push(k, k + 3, v, v, k + 3, v + 3)
        }
      }
      if (count && j && j < steps) {
        lights.push(p.x, p.y - 0.051, p.z)
        colour.push(1, 0.64 + 0.08 * Math.cos(j), 0.29)
      }
    }
  }
  for (const pair of pairs) {
    for (const p of pair) {
      for (const [d, y] of [
        [2.35, 5.99],
        [-1.21, 4.63],
      ]) {
        lights.push(p.x + Math.sin(p.yaw) * d, p.y + y, p.z + Math.cos(p.yaw) * d)
        colour.push(2.6, 1.82, 0.93)
      }
    }
    if (pair.length !== 2) continue
    const [a, b] = pair
    wire(vector(a.x, a.y + 6.88, a.z), vector(b.x, b.y + 6.88, b.z), 0.85, 24)
  }
  const mesh = cable.finish(new T.MeshLambertMaterial({ color: black, side: T.DoubleSide }), 'Cross spans')
  scene.add(mesh)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(lights, 3))
  g.setAttribute('tone', new T.Float32BufferAttribute(colour, 3))
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { evening: night },
    vertexShader: `
      uniform float evening;
      attribute vec3 tone;
      varying vec3 tint;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        float ratio=projectionMatrix[1][1]/max(eye.z*-1.,.1);
        gl_Position=projectionMatrix*eye;
        float size=mix(1.,3.9,step(2.,tone.x));
        gl_PointSize=clamp(ratio*190.*size,4.,132.);
        tint=tone*(.042+1.08*smoothstep(.01,.78,evening))*(1.-smoothstep(87.,204.,-eye.z));
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main(){
        vec2 d=gl_PointCoord*2.-1.;
        float r2=dot(d,d);
        float pin=exp(-r2*74.);
        float fog=.048*(1.-smoothstep(.0,1.,r2))/(.115+r2);
        gl_FragColor=vec4(tint*(pin+fog),1.);
      }`,
  })
  const dots = new T.Points(g, mat)
  dots.name = 'Columbus festoon lamps'
  scene.add(dots)
  return [mesh, dots]
}

export function northAvenue(scene) {
  const pairs = standards()
  const posts = pairs.flat()
  const instances = (source, title) => {
    const mesh = new StreetInstances(source.geometry, source.material, posts.length)
    mesh.name = title
    mesh.castShadow = mesh.receiveShadow = true
    mesh.layers.set(3)
    scene.add(mesh)
    return mesh
  }
  const metal = instances(standard(), 'Columbus standards'),
    silk = instances(banner(), 'Little Italy banners')
  const spans = festoons(scene, pairs)
  const matrix = new T.Matrix4()
  return (p, time, rebuild) => {
    wind.value = time
    if (!rebuild) return
    let n = 0
    for (const post of posts) {
      const { x, y, z, yaw } = post
      if ((p.x - x) ** 2 + (p.z - z) ** 2 > 235 ** 2) continue
      pool(x + 1.97 * Math.sin(yaw), z + 1.97 * Math.cos(yaw), y, 15, 0.81, 0)
      pool(x - 1.49 * Math.sin(yaw), z - 1.49 * Math.cos(yaw), y, 6, 0.57, 2)
      matrix.makeRotationY(yaw).setPosition(x, y, z)
      metal.setMatrixAt(n, matrix)
      silk.setMatrixAt(n++, matrix)
    }
    for (const m of [...spans, metal, silk]) m.visible = n > 0
    for (const mesh of [metal, silk]) {
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      if (n) mesh.computeBoundingSphere()
    }
  }
}
