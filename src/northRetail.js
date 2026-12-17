import * as T from 'three'
import { ground, sidewalkRise, clamp, seedRandom, key } from './city.js'
import { stories } from './stock.js'
import { editsFor } from './homeStore.js'
import { Batch, release } from './terrain.js'
import { pool } from './streetLights.js'
import { shopMaterial } from './northLettering.js'
import { diners } from './northDiners.js'
import { retailSites } from './northDirectory.js'
import { frontage } from './northFrontage.js'

const shops = new WeakSet()
export function hasNorthRetail(b) {
  return shops.has(b) && !editsFor(b)
}

const colors = new Map()
const empty = [0, 0, 0, 0]
const ivory = '#ffebc0',
  gold = '#d19e51',
  black = '#191b20',
  brass = '#b47d38'
const tau = 2 * Math.PI
const up = new T.Vector3(0, 1, 0),
  side = new T.Vector3(1, 0, 0)
const axis = new T.Vector3(),
  N = new T.Vector3(),
  U = new T.Vector3(),
  V = new T.Vector3()

// Local +Z faces the street. Components with a shared atlas and different
// lighting treatments still render together, with no per-shop draw calls.
function build(site, batch, fine, { books }, { guests, contacts }) {
  const { b, x, z, nx, nz, width, setback, front, features, trunks } = site
  const clear = (u, v, r) => trunks.every((t) => (t.u - u) ** 2 + (t.v - v) ** 2 > r * r)
  const rng = seedRandom((x * 3502 + z * 52) | 0)
  const { base, trim: dark, ink: cream } = front
  const land = (u, v) => {
    const a = x + u * nz + v * nx,
      c = z - u * nx + v * nz
    return ground(a, c) + sidewalkRise(a, c)
  }
  const y = land(0, 0.25)
  const half = width * 0.5 - 0.034
  const ceiling = Math.min(b.h + b.y - y - 0.08, b.y + (b.h - 0.36) / stories(b) - y + 0.15)
  const top = clamp(ceiling, 3.21, 4.41)
  let mesh = batch
  function quad(a, d, e, f, tone, kind = 0, uv = empty) {
    let color = colors.get(tone)
    if (!color) colors.set(tone, (color = new T.Color(tone)))
    axis.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])
    N.set(f[0] - a[0], f[1] - a[1], f[2] - a[2])
      .cross(axis)
      .normalize()
      .negate()
    const i = mesh.count
    for (const [u, h, v] of [a, d, e, f]) {
      mesh.position.push(x + u * nz + v * nx, y + h, z - u * nx + v * nz)
      mesh.normal.push(N.x * nz + N.z * nx, N.y, -N.x * nx + N.z * nz)
      mesh.color.push(color.r, color.g, color.b)
      mesh.finishCode.push(kind)
    }
    mesh.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3])
    mesh.faces.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  function card(u, h, v, w, t, tone, kind = 0, uv) {
    const a = u - w * 0.5,
      b = u + w * 0.5,
      l = h - t * 0.5,
      k = h + t * 0.5
    quad([a, l, v], [b, l, v], [b, k, v], [a, k, v], tone, kind, uv)
  }
  function box(u, h, v, w, t, depth, tone, kind = 0, back = false) {
    const a = u - w * 0.5,
      b = u + w * 0.5,
      l = h - t * 0.5,
      k = h + t * 0.5,
      r = v + depth * 0.5,
      p = v - depth * 0.5
    card(u, h, r, w, t, tone, kind)
    if (back) card(u, h, p, w, t, tone, kind)
    quad([a, l, p], [a, l, r], [a, k, r], [a, k, p], tone, kind)
    quad([b, l, r], [b, l, p], [b, k, p], [b, k, r], tone, kind)
    quad([a, k, r], [b, k, r], [b, k, p], [a, k, p], tone, kind)
    quad([a, l, p], [b, l, p], [b, l, r], [a, l, r], tone, kind)
  }
  function rod(a, b, r, tone, kind = 0, n = 4, end = r) {
    axis.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    U.crossVectors(axis, Math.abs(axis.y) > 0.9 ? side : up).normalize()
    V.crossVectors(axis, U)
    const ring = (p, i, r) => {
      const s = Math.sin((i * tau) / n) * r,
        c = Math.cos((i * tau) / n) * r
      return [p[0] + c * U.x + s * V.x, p[1] + c * U.y + s * V.y, p[2] + c * U.z + s * V.z]
    }
    // quad uses the axis temporary, but not U or V
    for (let i = 0; i < n; i++)
      quad(ring(a, i, r), ring(a, i + 1, r), ring(b, i + 1, end), ring(b, i, end), tone, kind)
  }
  const { columns, door, bay, spread } = frontage({
    site,
    half,
    top,
    land: (u, v) => land(u, v) - y,
    box,
    rod,
    quad,
    card,
  })
  if (features.includes('F')) {
    const u = -half + 0.44
    rod([u, top - 0.27, 0.15], [u, top + 1.84, 2.163], 0.03, brass)
    const fold = (i, f) => [
      u + 0.11 * Math.sin(0.9 * i + f * 0.82) + f * 0.34,
      top + 0.254 + i * 0.16 - 1.15 * f,
      0.65 + i * 0.153 + f * 0.11,
    ]
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 3; j++) {
        const f = j / 3,
          t = (j + 1) / 3
        quad(
          fold(i, f),
          fold(i + 1, f),
          fold(i + 1, t),
          fold(i, t),
          ['#16804f', '#fffceb', '#e82632'][Math.floor(i / 3)],
        )
      }
  }
  if (setback < 2.05) return
  mesh = fine
  // Keep soft contact shadows tangent to the pavement, including on the
  // steep approach from Broadway. A shared instance pass draws them all.
  function contact(u, v, w, d) {
    const h = land(u, v)
    const dx = clamp(land(u + w * 0.5, v) - land(u - w * 0.5, v), -0.18 * w, 0.18 * w)
    const dz = clamp(land(u, v + d * 0.5) - land(u, v - d * 0.5), -0.18 * d, 0.18 * d)
    contacts.push(
      new T.Matrix4().set(
        w * nz,
        d * nx,
        0,
        x + u * nz + v * nx,
        dx,
        dz,
        1,
        h + 0.032,
        -w * nx,
        d * nz,
        0,
        z - u * nx + v * nz,
        0,
        0,
        0,
        1,
      ),
    )
  }
  // Glass pavement prisms over the cellars at City Lights and Molinari.
  if ([23, 33, 34].includes(site.slot)) {
    const tint = site.slot === 23 ? '#315689' : '#836387'
    for (let i = -half + 0.24; i < half - 0.22; i += 0.164) {
      for (let j = 0; j < 6; j++) {
        const a = i - 0.057,
          k = i + 0.057,
          p = 0.42 + j * 0.161,
          q = p + 0.111
        const pt = (u, v) => [u, land(u, v) - y + 0.014, v]
        quad(pt(a, p), pt(k, p), pt(k, q), pt(a, q), j % 2 ? tint : '#423759')
      }
    }
  }
  // Terracotta pots with fluted rims, rosemary spears, trailing geraniums.
  function planter(u, v, tall) {
    if (!clear(u, v, 0.81)) return
    contact(u, v, 0.94, 0.82)
    let h = land(u, v) - y
    if (site.corner) {
      h = Math.max(0, h) + 0.102
      box(u, h - 0.15, v, 0.565, 0.294, 0.565, dark, 0, true)
      box(u, h - 0.018, v, 0.612, 0.043, 0.612, brass, 0, true)
    }
    rod([u, h - 0.08, v], [u, h + 0.45, v], 0.173, '#8b4332', 0, 10, 0.275)
    rod([u, h + 0.392, v], [u, h + 0.47, v], 0.293, '#c3724a', 0, 10, 0.298)
    rod([u, h + 0.47, v], [u, h + 0.474, v], 0.294, '#422c21', 0, 10, 0.006)
    const herbs = ['#53632c', '#2a5429', '#758c45', '#204f36', '#8c9737', '#435a26']
    const head = tall ? h + 1.13 : h + 0.51
    if (tall) rod([u, h + 0.445, v], [u, head, v], 0.038, '#50321c')
    for (let i = 0; i < 49; i++) {
      const a = i * 2.4,
        r = Math.sqrt(rng()) * 0.351,
        c = Math.cos(a),
        s = Math.sin(a)
      const x = u + c * r,
        z = v + s * r
      const top = head + (tall ? 0.31 : 0.247) + 0.124 * rng() - r * r * 2.71
      const tone = herbs[Math.floor(rng() * herbs.length)]
      const base = [u + r * c * 0.28, head - 0.09, v + r * s * 0.28],
        tip = [x + c * 0.068, top + 0.063, z + s * 0.068]
      const left = [x - 0.073 * s, top - 0.122, z + 0.073 * c],
        right = [x + 0.073 * s, top - 0.14, z - 0.073 * c]
      const ridge = [x - 0.056 * c, top, z - 0.056 * s]
      quad(base, right, tip, ridge, tone)
      quad(base, ridge, tip, left, herbs[(i + 2) % herbs.length])
      if (!tall && i % 4 === 1) {
        const petal = i % 8 === 1 ? '#e73738' : '#ff837e'
        for (let j = 0; j < 4; j++) {
          const b = (j * tau) / 4 + 0.25 * a,
            d = Math.cos(b),
            e = Math.sin(b)
          quad(
            [x, top + 0.086, z],
            [x + 0.029 * d + 0.041 * e, top + 0.109, z + 0.029 * e - 0.041 * d],
            [x + 0.061 * d, top + 0.139, z + 0.061 * e],
            [x + 0.029 * d - 0.041 * e, top + 0.109, z + 0.029 * e + 0.041 * d],
            petal,
          )
        }
        card(x, top + 0.122, z, 0.026, 0.022, '#ffe29a')
      }
    }
  }
  function table(u, v, shade) {
    const h = land(u, v) - y
    contact(u, v, 1.27, 1.04)
    rod([u, h - 0.061, v], [u, h + 0.061, v], 0.246, black, 0, 8, 0.112)
    rod([u, h + 0.058, v], [u, h + 0.715, v], 0.057, black, 0, 6)
    rod([u, h + 0.715, v], [u, h + 0.784, v], 0.424, ivory, 0, 12)
    rod([u, h + 0.784, v], [u, h + 0.789, v], 0.424, cream, 0, 12, 0.006)
    const occupied = rng() < 0.68 || (site.name === 'Caffè Puccini' && u < 0)
    const type = Math.floor(rng() * 6)
    for (const k of [-1, 1]) {
      const x = u + k * 0.627,
        z = v - 0.05 + rng() * 0.125
      contact(x, z, 1.09, 0.865)
      if (occupied)
        guests.push({
          x: site.x + x * nz + z * nx,
          y: y + h,
          z: site.z - x * nx + z * nz,
          shelter: shade || v < spread - 0.18,
          yaw: Math.atan2(k * nz, -k * nx) + (rng() - 0.5) * 0.265,
          phase: rng() * tau,
          size: 0.923 + rng() * 0.117,
          type: k > 0 ? type : (type + 1 + Math.floor(rng() * 5)) % 6,
        })
      box(x, h + 0.456, z, 0.373, 0.055, 0.401, base, 0, true)
      for (const s of [-1, 1]) {
        rod([x + k * 0.201, h - 0.101, z + s * 0.2], [x + k * 0.226, h + 0.905, z + s * 0.189], 0.022, black)
        rod(
          [x - k * 0.202, h - 0.101, z + s * 0.185],
          [x - k * 0.131, h + 0.449, z + s * 0.154],
          0.022,
          black,
        )
      }
      box(x + k * 0.205, h + 0.837, z, 0.048, 0.155, 0.396, dark, 0, true)
      const cx = u + k * 0.233
      rod([cx, h + 0.789, v], [cx, h + 0.793, v], 0.091, ivory, 0, 8, 0.001)
      rod([cx, h + 0.793, v], [cx, h + 0.873, v], 0.032, ivory, 0, 8, 0.054)
      rod([cx, h + 0.872, v], [cx, h + 0.873, v], 0.045, '#432316', 0, 8, 0.001)
      rod([cx + k * 0.046, h + 0.817, v], [cx + k * 0.071, h + 0.857, v], 0.011, ivory)
      rod([cx + k * 0.071, h + 0.857, v], [cx + k * 0.05, h + 0.86, v], 0.011, ivory)
    }
    if (!shade) {
      rod([u, h + 0.78, v], [u, h + 0.945, v], 0.054, '#e59539', 3, 6, 0.039)
      return
    }
    rod([u, h + 0.79, v], [u, h + 2.74, v], 0.029, '#562d19')
    const p = (j, d, t) => [u + d * Math.cos((j * tau) / 12), h + t, v + d * Math.sin((j * tau) / 12)]
    for (let j = 0; j < 12; j++) {
      const cloth = j % 2 ? base : ivory
      quad(p(j, 0.03, 2.72), p(j, 1.31, 2.25), p(j + 1, 1.31, 2.25), p(j + 1, 0.03, 2.72), cloth)
      quad(p(j, 1.31, 2.25), p(j, 1.31, 2.07), p(j + 1, 1.31, 2.07), p(j + 1, 1.31, 2.25), cloth)
    }
  }
  const produce = ['produce', 'market'].includes(site.trade) && width > 5.2 && setback > 2.78
  if (site.corner || front.detail === 'plants' || site.trade === 'bank') {
    for (const k of [-1, 1])
      planter(k * (half - (site.corner ? 0.53 : 0.34)), site.corner ? 0.846 : 0.67, true)
  } else if (['pizza', 'pasta', 'seafood', 'wine', 'bakery', 'cafe'].includes(site.trade) && width > 4.8) {
    if (!produce || door >= columns * 0.5) planter(half - 0.45, 0.73, front.detail === 'plants')
    if (!features.includes('T') && (!produce || door < columns * 0.5)) planter(-half + 0.53, 0.74, false)
  }
  // The same small press has a travelling pavement stand outside several
  // bookshops. Keep the adjacent doorway and curbside walking strip clear.
  if (site.trade === 'books' && !site.corner && width > 6.9 && setback > 2.8) {
    const first = door < columns * 0.5 ? columns - 2 : 1
    const count = b.id === 35263 ? 2 : 1
    for (let j = 0; j < count; j++) {
      const panel = j ? first + (first === 1 ? 2 : -2) : first
      const u = -half + 0.1 + (panel + 0.5) * bay,
        v = 0.52,
        h = land(u, v) - y
      if (panel === door || !clear(u, v, 1.11)) continue
      contact(u, v, 2.36, 0.996)
      box(u, h + 0.491, v, 1.385, 1.095, 0.37, '#593524', 0, true)
      for (const k of [-1, 1]) box(u + k * 0.685, h + 0.57, v, 0.058, 0.955, 0.493, '#ad7d49', 0, true)
      for (let row = 0; row < 2; row++) {
        const title = Math.floor(rng() * 8)
        const shelf = h + 0.319 + row * 0.359
        box(u, shelf, v + 0.229, 1.409, 0.061, 0.167, '#b18a5a', 0, true)
        card(u, shelf, v + 0.315, 1.31, 0.016, brass)
        for (let i = 0; i < 6; i++) {
          const a = u + 0.216 * (i - 2.5),
            height = 0.259 + 0.045 * rng(),
            w = height * 0.66
          box(a, shelf + height * 0.5 + 0.028, v + 0.217, w, height, 0.048, '#dfc8a9')
          card(a, shelf + height * 0.5 + 0.028, v + 0.245, w, height, 0xffffff, 1, books[(title + 3 * i) % 8])
        }
      }
      box(u, h + 1.064, v, 1.452, 0.075, 0.447, '#8f6542', 0, true)
    }
  }
  // Stacked produce crates appear only on wide grocery sidewalks.
  if (produce) {
    const u0 = door < columns * 0.5 ? half - 1.23 : -half + 1.25
    for (let i = 0; i < 2; i++) {
      const u = u0 + (i - 0.5) * 0.816,
        v = 0.705,
        h = land(u, v) - y
      if (!clear(u, v, 0.92)) continue
      contact(u, v, 1.45, 1.187)
      const timber = '#b68252'
      box(u, h + 0.268, v, 0.76, 0.61, 0.576, '#694127', 0, true)
      for (let j = 0; j < 5; j++) box(u, h + 0.074 + j * 0.119, v, 0.793, 0.089, 0.607, timber, 0, true)
      const colors = i ? ['#e59223', '#e9a719', '#e3731c'] : ['#bc2316', '#ca3f1c', '#991d1c']
      for (let j = 0; j < 25; j++) {
        const x = u + (0.4 * rng() - 0.2) * 3.28,
          z = v + (0.4 * rng() - 0.2) * 2.32
        const top = h + 0.656 + 0.078 * rng() - Math.abs(x - u) * 0.31
        const tint = colors[j % 3]
        rod([x, h + 0.528, z], [x, top - 0.056, z], 0.04, tint, 0, 5, 0.069)
        rod([x, top - 0.056, z], [x, top, z], 0.069, tint, 0, 5, 0.009)
      }
    }
  }
  if (features.includes('T') && setback > 2.63) {
    const count = Math.floor((width - 1.27) / 2.46)
    const umbrella = features.includes('U') && setback > 4.97
    for (let k = 0; k < count; k++) {
      const u = ((k + 0.5 - count / 2) * (width - 1.16)) / count
      const v = umbrella ? 3.04 : 1.01,
        shade = umbrella && k % 2 === 0
      if (Math.abs(u - (-half + 0.1 + (door + 0.5) * bay)) < 1.22 || !clear(u, v, shade ? 1.85 : 1.43))
        continue
      table(u, v, shade)
    }
    const a = -half + 0.54,
      v = 1.46,
      h = land(a, v) - y
    if (!clear(a, v, 0.9)) return
    contact(a, v - 0.189, 1.05, 0.89)
    box(a, h + 0.553, v, 0.57, 0.803, 0.05, '#725037', 0, true)
    for (const k of [-1, 1]) {
      rod([a + k * 0.261, h - 0.061, v + 0.064], [a + k * 0.261, h + 0.955, v], 0.031, brass)
      rod([a + k * 0.261, h - 0.061, v - 0.43], [a + k * 0.261, h + 0.955, v], 0.031, '#725037')
    }
    card(a, h + 0.553, v + 0.029, 0.492, 0.73, 0xffffff, 1, site.menuUv)
  }
}

export function contactPass(scene, name = 'North Beach sidewalk contact', capacity = 1024) {
  const ink = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      varying vec2 local;
      void main(){
        local=position.xy*2.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 local;
      void main(){
        float shade=1.-smoothstep(.12,1.,length(local));
        gl_FragColor=vec4(.026,.027,.043,.42*shade);
      }
    `,
  })
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1), ink, capacity)
  mesh.name = name
  mesh.layers.set(3)
  mesh.frustumCulled = false
  scene.add(mesh)
  return mesh
}

export function northRetail(scene, assets, lots) {
  const sites = retailSites(lots)
  const cells = new Map()
  for (const site of sites) {
    shops.add(site.b)
    const id = key(site.x, site.z, 69)
    if (!cells.has(id))
      cells.set(id, {
        x: Math.floor(site.x / 69) * 69 + 34.5,
        z: Math.floor(site.z / 69) * 69 + 34.5,
        sites: [],
      })
    cells.get(id).sites.push(site)
  }
  let materials, socialize, shadows
  function makeBatch() {
    return new Batch({ color: 3, uv: 2, finishCode: 1 })
  }
  function finish(batch, name) {
    const mesh = batch.finish(materials.mat, name, true)
    if (mesh) {
      scene.add(mesh)
    }
    return mesh
  }
  return (p, time, rebuild) => {
    if (!rebuild) return socialize?.(cells, p, time, false)
    let count = 0
    for (const cell of cells.values()) {
      const d = Math.hypot(p.x - cell.x, p.z - cell.z)
      const active = d < 242
      if (!active && !cell.main) continue
      const edits = cell.sites.map((s) => (editsFor(s.b) ? '1' : '0')).join('')
      if (cell.main && (d > 465 || cell.edits !== edits)) {
        release(scene, cell.main)
        if (cell.fine) release(scene, cell.fine)
        cell.main = cell.fine = null
      }
      if (active && !cell.main) {
        materials ??= shopMaterial(sites)
        socialize ??= diners(scene, assets)
        shadows ??= contactPass(scene)
        cell.guests = []
        cell.contacts = []
        const main = makeBatch(),
          fine = makeBatch()
        for (const site of cell.sites) if (hasNorthRetail(site.b)) build(site, main, fine, materials, cell)
        cell.main = finish(main, 'North Beach shopfronts')
        cell.fine = finish(fine, 'North Beach terraces')
        if (cell.fine) cell.fine.layers.set(3)
        cell.edits = edits
      }
      if (cell.main) cell.main.visible = active
      if (cell.fine) cell.fine.visible = d < 128
      if (cell.fine?.visible) for (const matrix of cell.contacts) shadows.setMatrixAt(count++, matrix)
      if (active)
        for (const { b, x, z, nx, nz, width, blade, front } of cell.sites) {
          if (!hasNorthRetail(b)) continue
          const h = ground(x, z)
          pool(
            x + nx * 1.2,
            z + nz * 1.2,
            h,
            Math.min(8, width * 0.63),
            0.47,
            front.display === 'club' ? 2 : front.display === 'bank' ? 4 : 0,
          )
          if (blade)
            pool(
              x + nx * 4,
              z + nz * 4,
              h,
              9,
              0.83,
              front.symbol === 'hungry' || front.symbol === 'roaring' ? 1 : 3,
            )
        }
    }
    if (shadows) {
      shadows.visible = count > 0
      shadows.count = count
      shadows.instanceMatrix.needsUpdate = true
    }
    socialize?.(cells, p, time, true)
  }
}
