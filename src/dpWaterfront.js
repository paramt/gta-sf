import { ground } from './city.js'
import { cream, iron, chalk, dark, INK, STONE, LAWN, RIB, LIGHT } from './dpKit.js'
import { pair, coat, pane, gable, door, terrace, canopy, sans } from './dpJoinery.js'

// Slip 4 is skewed roughly 26 degrees from the street grid. These are
// simplified, projected edges of the two OSM lawn polygons and the beach.
const north = [
  [4629, 171],
  [4639, 156],
  [4642, 162],
  [4646, 176],
  [4655, 185],
  [4680, 198],
  [4654, 201],
  [4643, 199],
  [4635, 193],
  [4630, 185],
]
const south = [
  [4668, 252],
  [4614, 256],
  [4619, 322],
  [4638, 329],
]
const sand = [
  [4666, 134],
  [4693, 175],
  [4684, 184],
  [4673, 186],
  [4653, 175],
  [4648, 164],
  [4649, 149],
]
function landscape(batch) {
  const w = batch.frame()
  // Subdivide lawns and slipway pavement to follow the survey grade.
  function fill(poly, col, finish, y = 0.092) {
    const height = ([x, z]) => [x, ground(x, z) + y, z]
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    function tri(a, b, c) {
      const span = Math.max(
        Math.hypot(a[0] - b[0], a[1] - b[1]),
        Math.hypot(a[0] - c[0], a[1] - c[1]),
        Math.hypot(b[0] - c[0], b[1] - c[1]),
      )
      if (span > 4.94) {
        const u = mid(a, b),
          v = mid(b, c),
          t = mid(a, c)
        tri(a, u, t)
        tri(b, v, u)
        tri(c, t, v)
        tri(u, v, t)
      } else w.quad(height(a), height(b), height(c), height(c), col, finish)
    }
    for (let i = 1; i < poly.length - 1; i++) tri(poly[0], poly[i], poly[i + 1])
  }
  function path(r, p, q, a, b, h, col, finish = 0) {
    const n = Math.ceil(Math.abs(q - p) / 2),
      k = Math.ceil(Math.abs(b - a) / 2)
    const v = (x, z) => r.at(x, r.grade(x, z) + h, z)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < k; j++) {
        const x = p + ((q - p) * i) / n,
          X = p + ((q - p) * (i + 1)) / n,
          z = a + ((b - a) * j) / k,
          Z = a + ((b - a) * (j + 1)) / k
        w.quad(v(x, z), v(x, Z), v(X, Z), v(X, z), col, finish, [x / 2, z / 2, X / 2, Z / 2])
      }
  }
  return { fill, path }
}
const timber = '#93674c',
  gravel = '#c3b7a4'
function streetLamp(w, u, d) {
  const y = w.grade(u, d)
  w.box(u, y + 2.57, d, 0.109, 5.144, 0.114, iron)
  w.box(u, y + 5.139, d + 0.483, 0.22, 0.132, 1.089, iron)
  w.box(u, y + 5.052, d + 0.626, 0.158, 0.055, 0.696, '#f7df92', LIGHT)
  const [x, h, z] = w.at(u, y, d)
  w.light(x, z, h, 8.11, 0.76, 0)
}
function rail(w, u, start, end) {
  for (let d = start; d < end; d += 2) {
    const a = w.grade(u, d),
      b = w.grade(u, d + 2)
    w.box(u, a + 0.612, d, 0.068, 1.194, 0.062, iron)
    for (const y of [0.26, 0.474, 0.693, 0.91, 1.17])
      w.bar([u, a + y, d], [u, b + y, d + 2], y > 1 ? 0.076 : 0.028, iron)
  }
}
function craneCove(batch) {
  const { fill, path } = landscape(batch)
  fill(south, '#bbcc83', LAWN)
  fill(north, '#aabc79', LAWN)
  fill(sand, '#d2b58b', 0)
  const r = batch.frame(4690.4, 0, 210.6, -0.377)
  // The two portals are on opposite sides of the sloping launch apron.
  path(r, -6.85, 5.79, -17, 137, 0.083, '#b6b4aa', STONE)
  path(r, 6.19, 36.37, -15, 118, 0.088, '#beb59f', STONE)
  for (const x of [-5.21, -1.86, 1.86, 5.21, 31.46, 34.44])
    path(r, x - 0.083, x + 0.083, -14, 119, 0.126, '#5a554f')
  for (const x of [9.02, 14.44, 20.88, 26.49]) path(r, x - 0.081, x + 0.081, -14, 113, 0.129, '#e5c163')
  rail(r, 35.68, -13, 116)
  rail(r, -5.8, -22, -6)
  for (let i = 0; i < 14; i++) {
    const d = 7.2 + i * 7.69
    for (const u of [11, 24]) {
      const y = r.grade(u, d) + 0.119
      r.box(u, y + 0.29, d, 2.07, 0.58, 0.71, '#784627')
      r.box(u, y + 0.63, d, 2.18, 0.135, 0.79, timber)
      for (const k of pair) r.box(u + k * 0.757, y + 0.292, d, 0.114, 0.611, 0.765, '#66503c')
    }
    if (i % 2 === 0) streetLamp(r, -6.19, d)
  }
  for (const s of [0, 1, 2]) {
    const d = 54 + s * 13
    const p = batch.frame(4621 + 0.076 * (d - 54), 0, 218 + d, 0.076)
    terrace(p, 0, 0)
  }
  for (const z of [176, 182, 188]) {
    const p = batch.frame(4646, 0, z, -0.439)
    p.box(0, p.grade() + 0.334, 0, 2.46, 0.61, 1.07, timber)
    p.box(0, p.grade() + 0.692, 0, 2.56, 0.126, 1.14, '#c48f5e')
  }
  // Slender steel rails and mooring hardware along the water edge.
  const edge = batch.frame(4692, 0, 206, Math.PI / 2 - 0.378)
  rail(edge, 17.41, 0, 36)
  for (let i = 0; i < 5; i++) {
    const a = edge.move(16.231, 0, i * 7.33),
      h = a.grade()
    a.box(0, h + 0.295, 0, 0.414, 0.59, 0.429, iron)
    a.box(0, h + 0.623, 0, 0.646, 0.117, 0.623, iron)
  }
  // West playground frame and shade sails.
  const g = batch.frame(4624, 0, 196, 0.075)
  for (let k = 0; k < 2; k++) {
    const u = k * 6.05 - 2.82
    for (const s of pair)
      for (const j of pair) {
        const t = g.grade(u + s * 2.81, j * 3.13),
          top = t + 3.73 + s * j * 0.55
        g.box(u + s * 2.81, (t + top) / 2, j * 3.13, 0.144, top - t, 0.144, '#496a78')
      }
    g.quad(
      [u - 2.81, 7.5, -3.13],
      [u + 2.81, 6.58, -3.13],
      [u + 2.81, 7.68, 3.13],
      [u - 2.81, 6.73, 3.13],
      k ? '#efc95c' : '#468db1',
    )
  }
  for (let i = 0; i < 12; i++)
    g.box(-4.16 + i * 0.729, 4.11, 1.49, 0.41, 1.93 + 0.86 * Math.cos(i), 0.431, timber)
}
function esprit(batch) {
  const w = batch.frame(4317.9, 0, 445.5, 0.076)
  const { path } = landscape(batch)
  for (const [a, b] of [
    [-59.81, -55.5],
    [-52.99, -1.27],
    [1.27, 52.99],
    [55.5, 59.89],
  ])
    path(w, -29.03, 29.07, a, b, 0.062, '#b5c387', LAWN)
  for (const u of pair) path(w, u * 23.166, u * 25.67, -55.47, 55.47, 0.126, gravel, STONE)
  for (const d of [-54.28, 0, 54.28]) path(w, -25.67, 25.67, d - 1.37, d + 1.37, 0.13, gravel, STONE)
  for (const i of pair) {
    for (const j of pair) {
      const x = i * 19.2,
        d = j * 2.756,
        y = w.grade(x, d)
      const p = w.move(x, y, d, j < 0 ? 0 : Math.PI)
      p.box(0, 0.864, 0, 2.317, 1.293, 0.168, '#405e52')
      p.sign(0, 1.145, 0.091, 1.978, 0.331, 'ESPRIT PARK', cream)
      p.sign(0, 0.713, 0.091, 1.907, 0.203, j < 0 ? 'NORTH MEADOW   /   DOG PLAY' : 'SOUTH MEADOW', cream)
      terrace(w, i * 19.013, j * 15)
      terrace(w, i * 18.864, j * 41)
      const p0 = w.move(0, 0, j * 3.24, Math.PI / 2)
      rail(p0, 0, i * 9 - 6, i * 9 + 6)
    }
    for (let k = 0; k < 6; k++) streetLamp(w, i * 26.32, k * 20.43 - 51)
  }
  for (const [x, z] of [
    [4337.81, 389.79],
    [4284.01, 395.29],
    [4302, 502.8],
  ]) {
    const p = batch.frame(x, ground(x, z), z, 0.076)
    for (const i of [-1, 0, 1]) {
      p.box(i * 1.31, 1.23, 0, 0.111, 2.46, 0.111, '#3a5756')
      if (i) p.box(i * 0.66, 2.144 + 0.223 * i, 0, 1.37, 0.068, 0.068, '#c4b492')
    }
  }
}
// Unit 3 boiler stack. The OSM base circle is 10.6 m across. Retain
// the flue, exterior ladder and crow's nest from the historic elevation.
const stackCenter = [5122.6, 997.1]
function stack(batch) {
  const [x, z] = stackCenter
  const w = batch.frame(x, ground(x, z), z)
  const point = (k, r, h) => [Math.cos((k * Math.PI) / 24) * r, h, Math.sin((k * Math.PI) / 24) * r]
  const radius = (h) => 5.31 - 0.0251 * h
  const concrete = '#b89a87'
  for (let k = 0; k < 48; k++) {
    const band = (r1, y1, r2, y2, col) =>
      w.quad(point(k, r1, y1), point(k, r2, y2), point(k + 1, r2, y2), point(k + 1, r1, y1), col)
    band(5.31, -1, radius(91.44), 91.44, concrete)
    band(radius(91.44), 91.44, 2.64, 91.44, '#655752')
    band(2.64, 91.44, 2.64, 79, iron)
    for (let j = 1; j <= 15; j++)
      band(radius(j * 6) + 0.014, j * 6, radius(j * 6) + 0.014, j * 6 + 0.064, '#9c8376')
    band(3.04, 87.82, 4.31, 87.82, iron)
    band(4.31, 87.82, 4.31, 88, iron)
    for (const y of [88.45, 89.06]) w.bar(point(k, 4.27, y), point(k + 1, 4.27, y), 0.072, iron)
    if (k % 2 === 0) {
      w.bar(point(k, 4.27, 88), point(k, 4.27, 89.06), 0.07, iron)
      w.bar(point(k, 4.27, 87.86), point(k, 3.14, 86.81), 0.09, iron)
    }
    if (k % 12 === 0) {
      const p = w.move(...point(k, 4.24, 89.18))
      p.box(0, 0, 0, 0.19, 0.24, 0.19, '#f24f33', LIGHT)
    }
  }
  for (const s of pair) w.bar([-5.64, 0.27, s * 0.29], [-3.44, 88, s * 0.29], 0.074, iron)
  for (let j = 1; j < 265; j++) w.box(-radius(j / 3) - 0.335, j / 3, 0, 0.071, 0.058, 0.65, iron)
}
export function parkCells(lots) {
  if (lots) lots.collider(...stackCenter, 9.52, 9.52)
  return [
    { x: stackCenter[0], z: stackCenter[1], name: 'Potrero Power Station', range: 1550, draw: stack },
    { x: 4660, z: 256, name: 'Slip 4 and Crane Cove', range: 379, draw: craneCove },
    { x: 4317, z: 445, name: 'Esprit Park meadows', range: 252, draw: esprit },
  ]
}

export function waterfrontSites(site) {
  site(4116, '#c9cac1', (batch, b, color) => {
    for (const i of [1, 3]) {
      const p = batch.wall(b, i),
        h = 10.294
      coat(p, h, color, RIB)
      for (const u of [-19.51, 12.84]) {
        p.box(u, 2.37, 0.179, 5.16, 4.86, 0.23, '#71777a')
        for (let j = 0; j < 13; j++) p.box(u, 0.19 + j * 0.372, 0.31, 5.13, 0.039, 0.041, '#a5a2a0')
      }
      p.box(0, 10.438, -0.5, p.width, 0.63, 1.348, iron)
      p.box(0, 11.14, -1.127, p.width, 0.972, 0.84, grey)
      if (i === 1) {
        p.front(-5.667, 7.43, 0.134, 19.89, 3.514, '#e9e5df')
        p.sign(-5.667, 8.01, 0.177, 18.03, 1.988, 'C R A N E   C O V E', '#637c93', sans, undefined, INK)
        p.sign(
          -6.891,
          6.388,
          0.177,
          15.064,
          0.74,
          'P O R T   O F   S A N   F R A N C I S C O',
          '#637c93',
          sans,
          undefined,
          INK,
        )
      } else {
        door(p, -4.77, 2.14, iron, '701', 0.254, 3.39)
        p.sign(2.15, 4.364, 0.219, 10.66, 0.78, 'DOGPATCH YMCA', dark, sans)
      }
    }
    for (const n of [0, 2]) {
      const p = batch.wall(b, n)
      coat(p, 10.47, color, RIB)
      gable(p, 0, 10.32, 16.38, 1.42, 0.161, color, iron, 46.63)
      pane(p, 0, 1.551, 7.44, 10.64, iron, 8, 4)
    }
  })
  site(113, '#706d65', (batch, b) => {
    // The post-restoration upper industrial sash and monitor roofs belong
    // to the mold loft. The old southern appendage is now part of 22nd.
    for (const [i, j, n] of [
      [8, 9, 8],
      [9, 11, 8],
      [11, 12, 8],
      [12, 7, 8],
    ]) {
      const p = batch.wall(b, i, j),
        h = 16.56
      coat(p, h, '#807a6d', RIB)
      for (let k = 0; k < n; k++) {
        const width = p.width / n,
          u = ((k + 0.5) / n - 0.5) * p.width
        p.box(u - width * 0.5, h * 0.5, 0.124, 0.21, h, 0.59, iron)
        pane(p, u, 5.68, 11.791, width - 0.41, iron, 8, 6, 0.184, false)
        pane(p, u, 0.51, 4.39, width - 0.572, iron, 5, 3, 0.231, false)
        p.box(u, 14.21, 0.117, width - 0.09, 3.81, 0.094, k % 2 ? '#766553' : '#80736b', RIB)
        if (k % 2 === 0) {
          const g = p.move(u + width / 2, 0, 0)
          if (i === 9) gable(g, 0, 16.309, width * 2, 3.02, 0.131, '#7e6a55', '#5f5546', 71.6)
          goLight(p, u, 4.74)
        }
      }
      for (const y of [4.65, 12.06, 16.35]) p.box(0, y, 0.207, p.width, 0.211, 0.617, iron)
      if (i === 11) {
        door(p, 0, 3.76, iron, '1070', 0.342, 4.26)
        canopy(p, 0, 4.41, 9.24, iron, 'PIER  70     /     BUILDING  12')
        p.sign(-21.754, 13.97, 0.243, 8.57, 3.173, '12', cream, sans)
        p.sign(-12.57, 2.488, 0.32, 5.836, 0.642, 'STANDARD DEVIANT', chalk)
        for (let k = 0; k < 3; k++) terrace(p, k * 3.55 + 5.55, 2.23, true)
      }
    }
  })
}
const grey = '#95958e'
function goLight(p, x, y) {
  p.box(x, y, 0.386, 0.82, 0.201, 0.62, iron)
  p.box(x, y - 0.104, 0.495, 0.52, 0.081, 0.281, '#fff1c5', LIGHT)
}
