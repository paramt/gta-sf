// Open-air produce, bakery steam, everyday street furniture, and bilingual
// corner blades. Shop coordinates use metres along the wall and toward the curb.
import * as T from 'three'
import { ground, sidewalkRise, roadDist, roads, nodes, inChinatown, seedRandom } from './city.js'
import { contactVector } from './districts.js'
import { ctSites } from './ctDirectory.js'
import { night } from './surfaces.js'
import { editsFor } from './homeStore.js'
import { contactPass } from './northRetail.js'
import { Batch } from './terrain.js'

const walk = (x, z) => ground(x, z) + sidewalkRise(x, z)
const blocked = (lots, x, z, r) => lots.blocks(x, z)?.some((b) => contactVector(b, x, z, r))

export function stalls(lots) {
  const fixtures = []
  for (const site of ctSites(lots)) {
    const { x, z, street, nx, nz, door, seed, width, trade, trunks } = site
    if (street === 'Ross Aly' || site.gate) continue
    const yaw = Math.atan2(nx, nz)
    const open = trade === 'market' || trade === 'bakery' || (trade === 'restaurant' && seed % 3 === 0)
    function place(name, u, v, scale, r) {
      if (Math.abs(u - door) < r + 0.82 || Math.abs(u) + r > width * 0.5 - 0.12) return false
      if (trunks.some((t) => (t.u - u) ** 2 + (t.v - v) ** 2 < (r + 0.46) ** 2)) return false
      const a = x + nz * u + nx * v,
        b = z - nx * u + nz * v
      if (roadDist(a, b) < Math.max(0.43, r * 0.73) || blocked(lots, a, b, 0.29)) return false
      const y = walk(a, b)
      if (Math.abs(walk(a + nz * r, b - nx * r) - y) > 0.132) return false
      if (fixtures.some((f) => (f.x - a) ** 2 + (f.z - b) ** 2 < (r + f.r + 0.035) ** 2)) return false
      fixtures.push({ name, x: a, y, z: b, yaw, scale, r, site })
      return true
    }
    if (open) {
      const baskets = trade === 'market'
      for (let i = 0; i < Math.min(baskets ? 5 : 2, Math.floor(width / 1.58)); i++) {
        const u = (width * 0.5 - 1 - i * 1.59) * (door > 0 ? -1 : 1)
        place(baskets ? ((i + seed) % 2 ? 'Produce' : 'Greens') : 'Steamers', u, 0.736, 0.968, 0.739)
      }
    } else if (seed % 3 !== 1) {
      for (const side of [-1, 1]) {
        const news = side === 1 && seed % 6 === 0
        place(
          news ? 'News' : 'Camellia',
          side * (width * 0.5 - 0.569),
          0.627,
          news ? 1 : 0.74 + (seed % 6) * 0.069,
          0.356,
        )
        if (seed % 2) break
      }
    }
  }
  return fixtures
}

// A few transparent particles per active basket. Rising vapour dissolves
// with height and drifts down the block in the same breeze as the lanterns.
function steam(scene, sites) {
  const time = { value: 0 }
  const points = new T.BufferGeometry()
  const position = [],
    phase = []
  const random = seedRandom(2048)
  for (const s of sites)
    for (let i = 0; i < 17; i++) {
      const u = ((i % 3) - 1) * 0.414
      position.push(s.x + Math.cos(s.yaw) * u, s.y + 0.886, s.z - Math.sin(s.yaw) * u)
      phase.push(random() * 6.28, random(), random())
    }
  points.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  points.setAttribute('phase', new T.Float32BufferAttribute(phase, 3))
  const mesh = new T.Points(
    points,
    new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute vec3 phase;
      uniform float time;
      varying float fade;
      varying float turn;
      void main(){
        float h=fract(phase.y+time*(.419+.155*phase.z));
        turn=phase.x+1.7*h;
        float drift=.085+h*.111;
        vec3 p=position+vec3(cos(turn*2.+time)*drift+.129*h*h,h*1.18,sin(turn*3.)*.065);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((.18+h*.43)*918./max(.1,-eye.z),1.,180.);
        fade=smoothstep(.0,.21,h)*(1.-smoothstep(.21,1.,h))*(1.-smoothstep(21.,55.,-eye.z));
      }`,
      fragmentShader: `
      varying float fade;
      varying float turn;
      void main(){
        vec2 a=gl_PointCoord*2.-1.;
        a.x+=.21*sin(a.y*4.+turn);
        float w=max(0.,1.-dot(a,a));
        gl_FragColor=vec4(1.,.911,.806,.156*w*w*fade);
      }`,
    }),
  )
  mesh.name = 'Bamboo steamers'
  mesh.layers.set(3)
  scene.add(mesh)
  return (p, t, rebuild) => {
    time.value = t
    if (!rebuild) return
    // Compact the active indices when a block streams or the player edits a wall.
    const indices = []
    sites.forEach((s, i) => {
      if ((s.x - p.x) ** 2 + (s.z - p.z) ** 2 >= 74 ** 2 || editsFor(s.site.b)) return
      for (let j = 0; j < 17; j++) indices.push(17 * i + j)
    })
    mesh.visible = indices.length > 0
    if (!mesh.visible) return
    if (!points.index) points.setIndex(new T.BufferAttribute(new Uint16Array(phase.length / 3), 1))
    points.index.array.set(indices)
    points.index.needsUpdate = true
    points.setDrawRange(0, indices.length)
  }
}

const names = {
  'Grant Ave': '都板街',
  'Stockton St': '市德頓街',
  'Waverly Pl': '天后廟街',
  'Ross Aly': '舊呂宋巷',
  'California St': '加州街',
  'Sacramento St': '沙加緬度街',
  'Clay St': '企李街',
  'Washington St': '華盛頓街',
  'Jackson St': '昃臣街',
  'Pacific Ave': '太平洋街',
  'Commercial St': '商業街',
  Broadway: '百老匯街',
  'Pine St': '松樹街',
  'Kearny St': '堅尼街',
}
function corners(scene, lots) {
  const labels = Object.keys(names)
  const art = document.createElement('canvas')
  art.width = 768
  art.height = labels.length * 144
  const pen = art.getContext('2d')
  pen.textAlign = 'center'
  for (const name of labels) {
    const abbr = name
      .replace(' St', ' ST')
      .replace(' Ave', ' AV')
      .replace(' Pl', ' PL')
      .replace(' Aly', ' AL')
      .toUpperCase()
    pen.fillStyle = '#141c20'
    pen.fillRect(0, 0, 768, 144)
    pen.fillStyle = '#eff0da'
    pen.beginPath()
    pen.roundRect(13, 9, 742, 126, 12)
    pen.fill()
    pen.fillStyle = '#122126'
    pen.font = 'bold 87px "Arial Narrow",Helvetica,sans-serif'
    pen.fillText(abbr, 235, 103, 405)
    pen.fillRect(454, 28, 4, 87)
    pen.font = 'bold 82px "PingFang TC","Noto Sans TC",sans-serif'
    pen.fillText(names[name], 604, 101, 280)
    pen.translate(0, 144)
  }
  const ink = new T.CanvasTexture(art)
  ink.anisotropy = 8
  ink.colorSpace = T.SRGBColorSpace
  const metal = new T.MeshLambertMaterial({ vertexColors: true })
  const faces = new T.MeshLambertMaterial({ map: ink })
  faces.onBeforeCompile = (s) => {
    s.uniforms.ctDawn = night
    s.fragmentShader =
      'uniform float ctDawn;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight+=diffuseColor.rgb*(.056+.257*ctDawn);\n#include <opaque_fragment>',
      )
  }
  const brackets = new Batch({ color: 3 }),
    signs = new Batch({ uv: 2 })
  const pole = new T.CylinderGeometry(0.044, 0.068, 3.83, 9)
  const back = new T.BoxGeometry(1.92, 0.399, 0.06)
  const collar = new T.CylinderGeometry(0.1, 0.099, 0.054, 8)
  const blade = new T.PlaneGeometry(1.917, 0.397)
  const tint = new T.Color()
  const normal = new T.Vector3(),
    at = new T.Vector3()
  function put(g, x, y, z, yaw, color, label) {
    const dest = label ? signs : brackets
    dest.addIndices(g)
    const { position, normal: n, uv } = g.attributes
    tint.setHex(color)
    const rot = new T.Matrix4().makeRotationY(yaw)
    for (let k = 0; k < position.count; k++) {
      at.fromBufferAttribute(position, k).applyMatrix4(rot)
      normal.fromBufferAttribute(n, k).applyMatrix4(rot)
      dest.position.push(x + at.x, y + at.y, z + at.z)
      dest.normal.push(...normal)
      if (label)
        dest.uv.push(uv.getX(k), 1 - (labels.indexOf(label) + 0.976 - 0.952 * uv.getY(k)) / labels.length)
      else dest.color.push(...tint)
    }
  }
  for (const n of nodes) {
    if (n.links.length < 3 || !inChinatown(n.x, n.z)) continue
    const edges = n.links.map((i) => roads[i])
    const main = edges.find((e) =>
      ['Grant Ave', 'Stockton St', 'Waverly Pl', 'Ross Aly', 'Kearny St'].includes(e.name),
    )
    if (!main || n.z > -2910) continue
    const cross = edges.find((e) => e.name !== main.name && names[e.name])
    if (!cross) continue
    const dx = main.dx * Math.sign(main.dz),
      dz = Math.abs(main.dz)
    for (const [side, end] of [
      [-1, 1],
      [1, -1],
      [-1, -1],
      [1, 1],
    ]) {
      const u = side * (main.width * 0.5 + 1.14),
        v = end * (cross.width * 0.5 + 1.21)
      const x = n.x + dz * u + dx * v,
        z = n.z - dx * u + dz * v
      if (roadDist(x, z) < 0.56 || blocked(lots, x, z, 0.692)) continue
      const y = walk(x, z),
        yaw = Math.atan2(dx, dz)
      put(pole, x, y + 1.85, z, yaw, 0x495655)
      for (const h of [0.26, 2.88, 3.311, 3.741]) put(collar, x, y + h, z, yaw, 0x9b815a)
      for (const [street, a, h] of [
        [cross.name, yaw, 3.09],
        [main.name, yaw + Math.PI / 2, 3.526],
      ]) {
        put(back, x, y + h, z, a, 0x22292b)
        for (const angle of [a, a + Math.PI])
          put(blade, x + 0.034 * Math.sin(angle), y + h, z + 0.034 * Math.cos(angle), angle, 0xffffff, street)
      }
      break
    }
  }
  const meshes = [brackets.finish(metal, 'Corner nameplates'), signs.finish(faces, 'Bilingual enamel')]
  for (const m of meshes) {
    m.layers.set(3)
    scene.add(m)
  }
  return (p) => {
    for (const m of meshes) m.visible = Math.abs(p.x - 2965) < 386 && Math.abs(p.z + 3265) < 586
  }
}

export function registerMarkets(lots, sites) {
  for (const s of sites)
    lots.collider(s.x, s.z, s.r > 0.5 ? 1.37 : 0.419, s.r > 0.5 ? 0.65 : 0.41, s.yaw, s.site.b)
}

export function chinaMarkets(scene, lots, kit) {
  const sites = stalls(lots)
  registerMarkets(lots, sites)
  const mark = corners(scene, lots)
  const shadow = contactPass(scene, 'Chinatown sidewalk contact', sites.length)
  for (const s of sites) {
    kit.add(s.name, s, 81, { fine: true, casts: false })
    // Tangent to the sloping sidewalk. The wider axis follows the shop wall.
    const {
      x,
      y,
      z,
      site: { nx, nz },
    } = s
    const w = 3.04 * s.r,
      d = s.r > 0.5 ? 1.29 : 0.96
    const dx = ground(x + nz * w * 0.5, z - nx * w * 0.5) - ground(x - nz * w * 0.5, z + nx * w * 0.5)
    const dz = ground(x + nx * d * 0.5, z + nz * d * 0.5) - ground(x - nx * d * 0.5, z - nz * d * 0.5)
    s.contact = new T.Matrix4().set(
      w * nz,
      d * nx,
      0,
      x,
      dx,
      dz,
      1,
      y + 0.027,
      -w * nx,
      d * nz,
      0,
      z,
      0,
      0,
      0,
      1,
    )
  }
  const vapour = steam(
    scene,
    sites.filter((s) => s.name === 'Steamers'),
  )
  return (p, t, rebuild) => {
    if (rebuild) {
      mark(p)
      let n = 0
      for (const s of sites) {
        if ((s.x - p.x) ** 2 + (s.z - p.z) ** 2 < 81 ** 2 && !editsFor(s.site.b))
          shadow.setMatrixAt(n++, s.contact)
      }
      shadow.count = n
      shadow.visible = n > 0
      shadow.instanceMatrix.needsUpdate = true
    }
    vapour(p, t, rebuild)
  }
}
