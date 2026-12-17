// Local elevations on DataSF polygons. Keep the roof, address, collision
// ring and house editor tied to the original building, including corner lots.
import * as T from 'three'
import { ground, key } from './city.js'
import { editsFor } from './homeStore.js'
import { gx, gz } from './stock.js'
import { iron, cream, brass, dark, chalk, BRICK, LIGHT, BOARD, SHOP } from './dpKit.js'
import {
  pair,
  band,
  coat,
  cornice,
  pane,
  door,
  bay,
  stoop,
  gable,
  arch,
  canopy,
  blade,
  shop,
  serif,
  sans,
  terrace,
  planter,
  gooseneck,
} from './dpJoinery.js'
import { waterfrontSites } from './dpWaterfront.js'
import { industrial } from './dpIndustry.js'

const ash = '#4a5055',
  ivory = '#e7e1d2',
  oak = '#734830',
  tile = '#a04c33'
const places = new Map()
function site(id, paint, draw) {
  places.set(id, { paint: new T.Color(paint), draw })
}
export function dogpatchBuilding(b) {
  return places.has(b.id) && !editsFor(b) ? places.get(b.id) : null
}
export function dogpatchBlocks(lots) {
  const cells = new Map()
  for (const b of lots.all) {
    if (!places.has(b.id)) continue
    const k = key(b.x, b.z, 80)
    if (!cells.has(k)) {
      const list = []
      cells.set(k, {
        x: b.x,
        z: b.z,
        name: 'Dogpatch elevations',
        range: 237,
        list,
        state: () => list.map((b) => +!!editsFor(b)).join(''),
        draw: (batch) => {
          for (const row of list) {
            const spec = dogpatchBuilding(row)
            if (spec) spec.draw(batch, row, spec.paint)
          }
        },
      })
    }
    const cell = cells.get(k)
    cell.list.push(b)
    cell.range = Math.max(cell.range, 193 + Math.hypot(cell.x - b.x, cell.z - b.z) + b.r * 0.5)
  }
  return [...cells.values()]
}
// A few projections are surveyed as a string of very short faces. Place the
// straight shop fronts and sashes against their common outer building line.
const E = Math.PI / 2 + 0.075,
  W = 0.075 - Math.PI / 2,
  N = 0.075 + Math.PI,
  S = 0.075
function face(batch, b, angle, base) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  let start = Infinity,
    end = -Infinity,
    line = -Infinity
  for (let i = 0; i < (b.ends?.[0] ?? b.n); i++) {
    const x = gx(b, i) - b.x,
      z = gz(b, i) - b.z
    const u = x * c - z * s
    start = Math.min(start, u)
    end = Math.max(end, u)
    line = Math.max(line, x * s + z * c)
  }
  const u = (start + end) * 0.5,
    x = b.x + u * c + line * s,
    z = b.z - u * s + line * c
  return batch.frame(x, base ?? ground(x, z), z, angle, end - start)
}
function tiled(w, h) {
  const k = Math.ceil(w.width / 0.21)
  for (let j = 0; j < k; j++) {
    const u = ((j + 0.5) / k - 0.5) * w.width
    w.bar([u, h - 0.05, 0.36], [u, h + 0.27, -0.41], 0.191, j % 3 === 0 ? '#b15f43' : tile)
  }
  band(w, h - 0.051, 0.19, 0.352, tile)
  band(w, h - 0.19, 0.15, 0.36, '#695147')
}

site(14331, ivory, (batch, b) => {
  // Dogpatch Saloon. The projecting bay follows the clipped corner. The
  // downstairs doors and projecting board face the intersection diagonally.
  const base = 12.33
  const east = face(batch, b, E, base),
    south = face(batch, b, S, base)
  const cut = batch.wall(b, 5, 6, base, 0.095)
  const y = 8.76
  for (let i = 0; i < 12; i++) {
    const p = batch.wall(b, i, i + 1, base)
    coat(p, y, ivory, 0, 4.11)
    coat(p, 4.11, ash)
    if (p.width > 0.84 && ![1, 3, 7, 9, 11].includes(i)) {
      const n = p.width > 4 ? 2 : 1
      for (let j = 0; j < n; j++)
        pane(
          p,
          (j - (n - 1) / 2) * 1.09,
          4.93,
          6.91,
          Math.min(p.width * 0.75, 0.96),
          iron,
          1,
          2,
          0.115,
          '#c9bfac',
        )
    }
    for (const [h, t, d, col] of [
      [4.17, 0.12, 0.23, iron],
      [7.37, 0.104, 0.1, '#c2baa9'],
      [7.96, 0.115, 0.17, '#d2cabb'],
      [8.24, 0.18, 0.25, ivory],
    ])
      band(p, h, t, d, col)
    tiled(p, 8.54)
  }
  const long = east.move(3.79, 0, -0.42, 0, 15.3)
  coat(long, 7.31, ivory, 0, 4.14)
  coat(long, 4.14, ash)
  cornice(long, 7.5)
  for (let j = -2; j <= 2; j++) pane(long, j * 2.97, 4.77, 6.51, 1.14, iron, 1, 2)
  shop(long, 2.31, 7.6, 'TOGETHER', '2490', '#252825')
  for (const [side, u, l, v] of [
    [south, -0.38, 6.95, -0.59],
    [east, -9.59, 8.46, -0.62],
  ]) {
    const p = side.move(u, 0, 0, 0, l)
    p.box(0, 1.54, v, l, 3.92, 1.47, ash)
    p.box(0, 0.38, 0.151, l, 0.51, 0.114, '#393e43')
    p.box(0, 3.72, -0.495, l, 0.77, 1.51, '#211e21')
    p.box(0, 4.127, -0.474, l + 0.07, 0.08, 1.62, iron)
    p.box(0, 3.316, -0.464, l + 0.09, 0.073, 1.59, iron)
    p.sign(0, 3.744, 0.272, l * 0.89, 0.433, 'D O G P A T C H   S A L O O N', cream, serif)
    const a = side === south ? -0.58 : 1.04
    pane(p, a, 1.02, 3.05, 2.15, oak, 0, 0, 0.223, oak)
    p.box(a, 2.01, 0.312, 0.091, 2.08, 0.124, oak)
    p.box(a, 2.21, 0.289, 2.17, 0.084, 0.105, oak)
  }
  cut.box(0, 1.65, 0.076, 2.14, 3.42, 0.44, ash)
  door(cut, 0, 1.82, '#85512f', '2496', 0.33, 3.02)
  cut.box(0, 3.72, 0.15, 2.3, 0.77, 0.62, iron)
  cut.sign(0, 3.72, 0.475, 1.73, 0.33, 'EST. 1912', cream, serif)
  blade(east, -12.49, 5.04, 1.64, 1.17, 'DOGPATCH|S A L O O N', '#31282a', cream, serif, 0.36)
  for (const j of pair) cut.box(j * 0.94, 2.64, 0.42, 0.109, 0.32, 0.17, '#ffe2a6', LIGHT)
})

site(6047, '#a2afaf', (batch, b, color) => {
  for (const [angle, bays] of [
    [W, [-6.27, -1.25, 3.19, 7.23]],
    [S, [-13.28, -8.76, 5.43, 10.22]],
  ]) {
    const w = face(batch, b, angle),
      h = b.y + b.h - w.y + 0.66
    coat(w, h, color)
    band(w, 0.43, 0.69, 0.089, '#626f74')
    band(w, 3.69, 0.23, 0.16, ivory)
    for (const u of bays) bay(w, u, 3.88, h, 3.11, color, iron, 0.74)
    cornice(w, h, ivory, 0.22)
    if (angle === W) {
      shop(w, -6.2, 5.81, 'THE SEA STAR', '2289', iron)
      shop(w, -0.19, 5.47, 'Happy Cow', '2291', '#657385')
      pane(w, 4.06, 0.89, 3.1, 2.65, iron, 0, 0)
      canopy(w, 4.06, 2.8, 3.02, iron, 'WOOLY PIG')
      arch(w, 7.28, 0.17, 3.71, 1.69, iron, ivory, 2, 3)
      door(w, 7.28, 1.39, iron, '2295', 0.21, 2.64)
    } else {
      arch(w, -13.69, 0.18, 3.65, 1.77, iron, ivory)
      pane(w, -10.37, 0.87, 3.03, 3.12, iron, 0, 0)
      canopy(w, -10.37, 2.88, 3.4, iron, 'WOOLY PIG')
      shop(w, -4.78, 6.91, 'THIRD RAIL', '628', iron)
      blade(w, -2.36, 3.35, 1.57, 0.57, 'THIRD RAIL', iron, ivory)
      shop(w, 3.73, 9.13, 'BANDIT', '632', '#dad5cb', false, sans, dark)
      shop(w, 11.39, 5.65, '', '626', '#667372')
    }
  }
})
site(16916, '#b49474', (batch, b, color) => {
  for (const angle of [S, E]) {
    const w = face(batch, b, angle),
      h = 8.04
    coat(w, h, color, 0, 3.8)
    coat(w, 3.8, '#826f5e')
    for (let i = -1; i <= 1; i++) bay(w, i * w.width * 0.285, 3.95, h, 3.22, color, '#804333', 0.7)
    for (let i = -2; i <= 2; i++) pane(w, i * w.width * 0.18, 1.3, 2.57, 1.23, iron, 1, 1, 0.127, false)
    tiled(w, h + 0.26)
    if (angle === E) {
      door(w, -w.width * 0.5 + 1.67, 1.52, iron, '2092')
      w.sign(-3.17, 3.19, 0.124, 4.16, 0.61, 'Moshi Moshi', chalk, 'italic bold 90px Georgia')
      for (let j = 0; j < 4; j++) w.box(-6 + j * 0.62, 2.68, 0.51, 0.32, 0.51, 0.31, '#bc3422', LIGHT)
    }
  }
})

site(7478, '#e6c971', (batch, b, color) => {
  // Yellow building. Long pitched ridge, twin projecting bays and a smaller
  // coffee window to the east, with tables on the Minnesota side.
  const trim = '#e6ddb2',
    green = '#838459'
  const a = batch.wall(b, 8, 9, 11.13)
  const w = face(batch, b, W, 11.13)
  a.box(7.99, 4.624, -0.8, 1.51, 10.43, 1.64, color, BOARD)
  a.box(7.87, 9.68, -0.52, 2.05, 0.409, 1.98, trim)
  for (const p of [a, w]) {
    const h = 9.86
    coat(p, h, color, BOARD, -3.61)
    for (const y of [0.42, 4.29, 4.55, 9.41]) band(p, y, 0.13, 0.148, green)
    cornice(p, h, trim, 0.46)
    const n = p === a ? 4 : 7
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n - 0.5) * p.width
      if (p === a && i === 2) door(p, u, 1.81, oak, '1001', 0.23, 3.53)
      else {
        pane(p, u, 0.91, 3.72, 1.45, green, 2, 3, 0.182, trim)
        p.box(u, 3.87, 0.143, 1.85, 0.17, 0.25, green)
      }
      if (p === w && i > 0 && i < 6) pane(p, u, 5.55, 8.64, 1.21, green, 2, 2, 0.138, trim)
      if (i % 2 === 0) gooseneck(p, u + 1.43, 3.34)
    }
    bay(p, p === a ? -5.06 : -12.5, 4.47, 9.8, 4.58, color, green, 1.08)
    bay(p, p === a ? 4.93 : 6.31, 4.47, 9.8, 4.58, color, green, 1.08)
  }
  gable(a, 0, 9.7, 15.98, 4.56, 0.19, color, '#524e43', 30.22)
  pane(a, 0, 10.06, 12.25, 1.82, green, 3, 3, 0.28)
  a.sign(1.88, 4.036, 0.205, 1.64, 0.345, 'piccino', dark, 'italic bold 90px Georgia', undefined, 7)
  canopy(a, -5.39, 3.65, 3.11, '#63613e', 'COFFEE BAR')
  for (const u of [1.1, 4.24, 7.38, 10.52]) terrace(w, u, 1.79)
  for (const u of [-1.1, 13.31]) planter(w, u, 1.76, 2)
})

site(24212, '#eee9dc', (batch, b, color) => {
  const w = face(batch, b, S),
    east = face(batch, b, E, w.y)
  for (const p of [w, east]) {
    coat(p, 11.92, color, BOARD, 3.37)
    coat(p, 3.37, '#874337', BRICK, -1.68)
    for (const j of [3.39, 8.33, 11.53]) band(p, j, 0.182, 0.237, ivory)
    const count = p === w ? 3 : 7
    for (let i = 0; i < count; i++) {
      const u = p.width * ((i + 0.5) / count - 0.5)
      pane(p, u, 5.04, 8.09, 1.26, cream, 2, 3, 0.16)
    }
  }
  gable(w, 0, 11.46, 8.41, 4.83, 0.22, color, '#654a39', 25.94)
  arch(w, 0, 11.85, 14.19, 1.66, cream, ivory, 3, 3, 0.29)
  gable(east, 1.64, 11.57, 8.66, 3.18, 0.21, color, '#654a39', 5)
  door(w, -0.63, 2.15, oak, '800', 0.34, 2.84)
  canopy(w, -0.63, 3.04, 3.59, '#523e35')
  w.sign(-0.78, 3.98, 0.091, 4.93, 0.324, 'ST. STEPHEN BAPTIST CHURCH', iron, serif)
  const turret = w.move(3.05, 0, -0.74)
  for (let j = 0; j < 8; j++) {
    const p = turret.move(0, 0, 0, (j * Math.PI) / 4).move(0, 0, 1.61, 0, 1.35)
    p.box(0, 8.14, -0.69, 1.362, 9.52, 1.43, color, BOARD)
    for (const y of [3.53, 8.3, 10.66, 12.43]) band(p, y, 0.187, 0.14, cream)
    pane(p, 0, 6, 8, 0.86, cream, 1, 2, 0.093)
    pane(p, 0, 11.15, 12.2, 0.89, cream, 2, 2, 0.09)
    const tip = [0, 16, -1.61]
    p.quad([-0.79, 12.73, 0.28], [0.79, 12.73, 0.28], tip, tip, '#745041')
    p.bar([0.79, 12.73, 0.28], tip, 0.062, oak)
  }
  turret.box(0, 16.23, 0, 0.113, 1.25, 0.118, brass)
  turret.box(0, 16.47, 0, 0.684, 0.097, 0.105, brass)
})

site(4824, '#e0cfad', (batch, b, color) => {
  for (const a of [E, S, N, W]) {
    const p = face(batch, b, a, 14.91),
      h = 12.42
    coat(p, h, color, BOARD, 2.63)
    coat(p, 2.63, '#b0aba8', 0, -1.72)
    for (const y of [2.67, 7.19, 11.68]) band(p, y, 0.16, 0.21, cream)
    for (const j of [-2, -1, 0, 1, 2]) {
      const u = j * p.width * 0.183
      for (const y of [3.18, 7.74]) {
        for (const i of pair) pane(p, u + i * 0.784, y, y + 3.22, 1.33, cream, 2, 4, 0.12)
        p.box(u, y + 3.34, 0.15, 3.32, 0.155, 0.224, cream)
      }
    }
    cornice(p, h, cream, 0.7)
    if (a === E) {
      door(p, 0, 2.34, oak, '1060', 0.32, 3.35)
      p.sign(0, 2.11, 0.435, 2.02, 0.32, 'IRVING M. SCOTT', cream, serif)
    }
  }
})
// Pairs of narrow gabled workers' cottages facing one another across the
// interior of the block. The stairs face east on Tennessee, west on Minnesota.
for (const [ids, paints, angle] of [
  [
    [137766, 144666, 120036, 144542, 124085, 130969],
    ['#87908e', '#989567', '#bea16a', '#9ebbc9', '#ae3834', '#453e3a'],
    E,
  ],
  [
    [156845, 140174, 137812, 150928, 131483, 140975, 113321],
    ['#dbcfbf', '#8fada8', '#b4a582', '#78838c', '#c6b2aa', '#89a7be', '#d7cbab'],
    W,
  ],
]) {
  ids.forEach((id, i) =>
    site(id, paints[i], (batch, b, color) => {
      const w = face(batch, b, angle),
        h = Math.max(7.15, b.y + b.h - w.y + 0.28),
        r = 2.43
      const trim = id === 124085 ? '#812c29' : id === 130969 ? '#494343' : ivory
      const a = angle === E ? -1 : 1
      coat(w, h, color, BOARD)
      band(w, r, 0.18, 0.21, trim)
      pane(w, a * 0.84, 0.49, 1.82, 1.46, iron, 2, 1)
      pane(w, a * 0.84, 3.14, h - 1.28, 2.09, trim, 2, 2, 0.148, trim)
      w.box(a * 0.84, 4.37, 0.211, 0.082, 2.4, 0.09, trim)
      cornice(w, h, trim, 0.29)
      gable(w, a * 0.84, h - 1.05, 3.63, 2.01, 0.247, color, trim)
      for (let j = -2; j <= 2; j++) w.box(a * 0.84 + j * 0.29, h - 0.728, 0.277, 0.139, 0.27, 0.062, trim)
      for (const side of pair) w.box(a * 0.84 + side * 1.36, (r + h) * 0.5, 0.121, 0.158, h - r, 0.211, trim)
      const entry = w.move(-a * 1.64, 0, 0.051)
      entry.box(0, 4, 0.02, 1.23, 3.06, 0.16, '#453633')
      pane(entry, 0, 3.33, 5.12, 0.89, trim, 1, 2, 0.136)
      stoop(w, -a * 1.64, r, 1.34, trim, 3.96)
      planter(w, a * 1.04, 2.5, 2)
    }),
  )
}
for (const [id, col] of [
  [42522, '#e0d0ae'],
  [99235, '#a2a693'],
  [88976, '#d8d4c9'],
  [86849, '#333941'],
  [90856, '#eeeade'],
  [82693, '#837e7e'],
  [138392, '#d6c2a1'],
  [125457, '#e1d8bf'],
]) {
  site(id, col, (batch, b, color) => {
    const w = face(batch, b, S),
      h = Math.max(9.71, b.y + b.h - w.y + 0.31)
    const trim = id === 86849 ? '#302e2f' : cream
    coat(w, h, color, BOARD)
    cornice(w, h, trim, 0.32)
    bay(w, 1.31, 2.61, h - 0.32, 3.94, color, trim, 0.78, 2)
    for (const y of [3.11, 6.61]) pane(w, -1.87, y, y + 2.34, 1.33, trim, 1, 2)
    w.box(1.21, 1.28, 0.09, 3.34, 2.38, 0.172, '#5a5148')
    for (let k = 0; k < 4; k++) w.box(1.21, 0.511 + k * 0.492, 0.19, 3.16, 0.391, 0.099, color)
    w.box(-1.71, 3.18, 0.244, 1.84, 2.39, 0.132, '#6d3932')
    pane(w, -1.71, 2.81, 4.25, 1.26, trim, 2, 3, 0.33)
    stoop(w, -1.71, 2.06, 1.73, trim, 2.62)
    if ([86849, 99235, 42522].includes(id)) gable(w, 0, h - 0.25, w.width, 2.41, 0.21, color, trim, 11)
  })
}

site(11004, '#d7c399', (batch, b, color) => {
  const w = batch.wall(b, 1, 2)
  coat(w, 12.84, color, BOARD)
  for (const y of [4.38, 8.31]) {
    for (const j of [-2, -1, 0, 1, 2]) {
      const u = j * 2.453
      pane(w, u, y, y + 2.67, 1.43, cream, 1, 2)
      if (y > 8) gable(w, u, 11, 2.23, 0.69, 0.219, cream, ivory)
      else band(w, 7.22, 0.16, 0.312, cream, u, 2.07)
    }
    w.box(1.17, y - 0.11, 0.612, 3.98, 0.101, 1.35, iron)
    for (let i = 0; i < 21; i++) w.box(-0.712 + i * 0.19, y + 0.341, 1.25, 0.036, 0.96, 0.033, iron)
    w.box(1.17, y + 0.83, 1.25, 3.96, 0.056, 0.059, iron)
    if (y > 8) {
      for (const i of pair)
        w.bar([1.12 + i * 0.251, y - 0.11, 1.18], [-0.684 + i * 0.251, y - 3.99, 1.18], 0.054, iron)
      for (let k = 0; k < 13; k++)
        w.box(1.12 - (1.804 * k) / 13, y - 0.11 - (3.88 * k) / 13, 1.18, 0.58, 0.043, 0.082, iron)
    }
  }
  cornice(w, 12.77)
  shop(w, -3.43, 6.34, 'GIULIANA’S', '732', '#302b29', true)
  shop(w, 3.47, 6.19, 'RENO’S', '728', '#484932', true)
  const h = w.grade(3.47, 0.08) + 3.23
  for (let i = 0; i < 11; i++) {
    const u = 0.46 + i * 0.55
    w.quad(
      [u, h + 0.009, 1.305],
      [u + 0.235, h + 0.009, 1.305],
      [u + 0.235, h + 0.623, 0.27],
      [u, h + 0.623, 0.27],
      cream,
    )
  }
  for (let j = 0; j < 3; j++) terrace(w, -5.18 + j * 2.67, 2.07)
})
for (const [id, angle, col, sign, idText] of [
  [8331, W, '#aebac1', 'DOGPATCH GAMES', '1095'],
  [17717, N, '#59817e', 'Honeybear Boba', '801'],
  [18977, S, '#63888e', 'COFFEESHOP', '900'],
  [4702, S, '#924834', 'RICKSHAW BAGWORKS', '904'],
  [16528, N, '#616961', 'H U G O M E N T O', '795'],
  [7367, S, '#8b6c48', 'JIM’S SMOKE SHOP & DELI', '600'],
]) {
  site(id, col, (batch, b, color) => {
    const w = face(batch, b, angle),
      h = b.y + b.h - w.y + 0.15
    coat(w, h, color, id === 4702 ? BRICK : BOARD)
    cornice(w, h, ivory)
    const count = Math.round(w.width / 3.64)
    for (let i = 0; i < count; i++) {
      const u = w.width * ((i + 0.5) / count - 0.5)
      for (let y = 4.32; y < h - 2.01; y += 3.33) pane(w, u, y, y + 2.1, 1.59, ivory, 2, 2, 0.09)
      pane(w, u, 0.82, 3.17, (w.width / count) * 0.78, iron, 0, 0, 0.112)
    }
    const a = id === 8331 ? 7.12 : id === 16528 ? 10.77 : id === 17717 ? -10.11 : 0
    shop(w, a, Math.min(w.width, 9.22), sign, idText, iron, id === 18977)
    if (id === 8331) {
      shop(w, 12.87, 4.57, 'Marcella’s', '1099', '#713c2f', true)
      const side = face(batch, b, S)
      coat(side, 8.89, '#c4c6cb')
      for (let k = 1; k < 5; k++) band(side, k * 0.85, 0.071, 0.086, ash)
      pane(side, -2.8, 5.51, 6.98, 4.17, iron, 3, 1)
    }
  })
}
industrial(site, face)
waterfrontSites(site)
