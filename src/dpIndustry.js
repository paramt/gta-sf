import { iron, cream, brass, dark, chalk, BRICK, RIB, LIGHT, BOARD, SHOP, INK } from './dpKit.js'
import {
  pair,
  band,
  coat,
  cornice,
  pane,
  door,
  gable,
  arch,
  shop,
  serif,
  sans,
  terrace,
  planter,
  gooseneck,
} from './dpJoinery.js'
const ivory = '#e5deca',
  tile = '#944b35',
  stone = '#ded5c4',
  rust = '#884632',
  sage = '#495151',
  grey = '#838689'
const E = Math.PI / 2 + 0.075,
  W = 0.075 - Math.PI / 2,
  N = 0.075 + Math.PI,
  S = 0.075
function rhythm(w, n, draw) {
  for (let i = 0; i < n; i++) {
    const span = w.width / n
    draw((i - (n - 1) * 0.5) * span, span, i)
  }
}
function column(w, u, y, h, width, color, d = 0.244) {
  w.box(u, y + h / 2, d * 0.5, width, h, d, color)
  for (const [v, t, k] of [
    [y + 0.24, 0.48, 1.23],
    [y + 0.55, 0.125, 1.32],
    [y + h - 0.54, 0.076, 1.2],
    [y + h - 0.29, 0.32, 1.22],
    [y + h - 0.073, 0.131, 1.45],
  ]) {
    w.box(u, v, d * 0.51, width * k, t, d * k, color)
  }
}
function spandrel(w, u, y) {
  const r = 0.22
  w.quad([u - r, y, 0.27], [u, y - r, 0.27], [u + r, y, 0.27], [u, y + r, 0.27], cream)
}
// On the north building the concrete grid wraps around red infill. The
// east and west fronts have groups of narrow lights at the end bays.
function factory(w, h, count, rows = 3) {
  coat(w, h, tile, BRICK, -3.23)
  const floor = h / rows
  for (let k = 1; k < rows; k++) band(w, k * floor, 0.265, 0.248, stone)
  rhythm(w, count, (u, span, i) => {
    const end = i === 0 || i === count - 1
    for (let k = 0; k < rows; k++) {
      const y = k * floor
      const div = end ? 3 : 1
      for (let j = 0; j < div; j++) {
        const x = u + ((j + 0.5) / div - 0.5) * span
        const width = span / div - (end ? 0.59 : 0.77)
        pane(
          w,
          x,
          y + (k === 0 ? 1.27 : 0.89),
          y + floor - 0.39,
          width,
          iron,
          end ? 3 : 8,
          k === 0 ? 3 : 5,
          0.115,
          stone,
        )
        if (end && k) spandrel(w, x, y + 0.438)
        if (end && j) w.box(x - (span / div) * 0.5, h * 0.5, 0.138, 0.465, h, 0.28, stone)
      }
    }
    w.box(u - span / 2 + 0.126, h * 0.5 - 1, 0.112, 0.482, h + 2.11, 0.345, stone)
    w.box(u, h - 0.068, 0.25, 0.32, 0.32, 0.36, stone)
  })
  w.box(w.width * 0.5 - 0.163, h * 0.5, 0.124, 0.431, h, 0.33, stone)
  cornice(w, h + 0.46, stone, 0.55)
  band(w, h + 0.63, 0.31, 0.111, rust)
  for (const i of pair) {
    const u = i * (w.width / 2 - 2.88)
    band(w, h + 0.84, 0.455, 0.14, rust, u, 5.94)
    spandrel(w, u, h + 0.829)
  }
}
function pergola(w, u, n) {
  for (const i of pair) w.box(u + i * n * 0.48, 1.78, 1.16, 0.091, 3.54, 0.087, iron)
  for (let j = 0; j < 3; j++) {
    const z = 1.19 + j * 0.33
    for (let i = 0; i < 14; i++) {
      const p = (k) => [u + (k / 14 - 0.5) * n, 4.71 - 0.44 * Math.sin((k / 14) * Math.PI), z]
      w.bar(p(i), p(i + 1), 0.019, iron)
      const [x, y] = p(i)
      w.box(x, y - 0.09, z, 0.086, 0.129, 0.081, '#ffd599', LIGHT)
    }
  }
}
function flag(w, u, y) {
  for (const side of pair) {
    const a = w.move(u, y, 0.971, (side * Math.PI) / 2)
    a.box(0, 0, 0, 1.58, 2.853, 0.055, iron)
    a.sign(0, 0, 0.035, 1.34, 2.48, 'MUSEUM|OF CRAFT|AND DESIGN', chalk)
  }
}
export function industrial(site, face) {
  site(408, tile, (batch, b) => {
    factory(batch.wall(b, 3), 19.3, 6, 4)
    factory(batch.wall(b, 4), 19.53, 10, 4)
    const south = batch.wall(b, 6)
    factory(south, 19.71, 5, 4)
    const east = batch.wall(b, 5)
    factory(east, 21.3, 15, 4)
    door(batch.wall(b, 3), 10.47, 1.94, iron, '', 0.26, 3.59)
  })
  site(348, tile, (batch, b) => {
    const w = batch.wall(b, 4)
    factory(w, 10.45, 10, 2)
    const dock = batch.wall(b, 8)
    // Warehouse court set back behind the line of the Long Bridge wall.
    for (const [i, n] of [
      [8, 6],
      [10, 2],
      [12, 6],
    ]) {
      const a = batch.wall(b, i)
      coat(a, 15.16, rust, BRICK)
      cornice(a, 15.36, stone)
      band(a, 4, 0.31, 0.238, stone)
      rhythm(a, n, (x, span) => {
        for (let j = 0; j < 3; j++) {
          const y = j * 3.56 + 4.63
          pane(a, x, y, y + 2.8, span * 0.62, '#cabda2', 2, 2, 0.12, stone)
          if (j === 1) spandrel(a, x + span * 0.48, y - 0.066)
        }
        pane(a, x, 0.58, 3.65, span * 0.72, iron, 2, 3)
      })
    }
    shop(dock, 4.68, 8.8, 'NEIGHBOR BAKEHOUSE', '2343', '#3e4645')
    shop(dock, -4.31, 8.4, 'BLENDSVILLE', '2341', '#353a3a')
    const court = batch.wall(b, 12)
    shop(court, -5.37, 6.83, 'JOLT ’N BOLT', '2325', '#57443e')
    shop(court, 2.3, 7.61, 'DOMAINE', '2331', iron)
    for (let j = 0; j < 6; j++) planter(dock, 6.2 - j * 3.46, 4.14, 1.76)
    const plaza = batch.wall(b, 10)
    door(plaza, 0, 2.67, cream, '2325', 0.183, 3.55)
    plaza.box(0, 3.72, 0.27, 5.9, 0.63, 0.31, '#2f3534')
    plaza.sign(0, 3.72, 0.44, 5.36, 0.33, 'LETTERFORM ARCHIVE', cream, sans)
    for (const i of pair) column(plaza, i * 2, 0, 3.98, 0.412, cream, 0.48)
    // First bay is a bricked-in vent. The black keyline and number are
    // lettered directly on the cream fascia, above the pizza window.
    w.box(-27.13, 2.48, 0.218, 5.41, 4.27, 0.17, tile, BRICK)
    w.box(-27.13, 2.63, 0.326, 5.21, 1.79, 0.11, iron, RIB)
    const pizza = w.move(-21.18, 0, 0.192)
    pizza.box(0, 1.856, 0.01, 5.81, 3.72, 0.139, tile, BRICK)
    pane(pizza, 0.76, 0.84, 3.1, 3.99, iron, 0, 0, 0.156, stone)
    door(pizza, -2.1, 1.28, iron, '2347', 0.178, 3.06)
    pizza.box(0, 3.383, 0.215, 6.33, 0.729, 0.24, stone)
    pizza.sign(0.3, 3.41, 0.351, 4.85, 0.69, 'LONG BRIDGE PIZZA CO.', dark, sans, 'frame', INK)
    for (const i of pair) gooseneck(pizza, i * 2.25, 3.82)
    pergola(pizza, 0.067, 6.51)
    for (const [u, sign, num, color] of [
      [2.84, 'VELOCIPÈDE', '2405', '#323734'],
      [20.76, 'REVEL', '2421', '#415145'],
    ])
      shop(w, u, 5.51, sign, num, color)
    const end = batch.wall(b, 3)
    if (end.width > 9) factory(end, 11, 9, 2)
    const illinois = batch.wall(b, 0, 3)
    factory(illinois, 13, 9, 2)
    shop(illinois, 2.29, 8.16, 'LOADING DOCK', '948', iron)
  })
  site(155, tile, (batch, b) => {
    const corner = batch.wall(b, 2)
    factory(corner, 14.94, 6)
    const run = batch.wall(b, 4)
    factory(run, 11.04, 12, 2)
    const south = batch.wall(b, 7, 2)
    factory(south, 15.27, 10)
    const east = batch.wall(b, 6)
    factory(east, 14.87, 17)
    for (const [u, label, id, col] of [
      [-28.6, 'LA FROMAGERIE', '2425', '#31383e'],
      [-15.6, 'ZUS', '2435', iron],
      [16.1, 'BODY MANIPULATIONS', '2455', '#383437'],
    ])
      shop(run, u, 6.72, label, id, col)
    shop(east, -18.55, 7.1, 'OLIVIER’S BUTCHERY', '1074', '#63352c')
    shop(south, -19.37, 7.24, 'TRIPLE AUGHT DESIGN', '660', iron)
    for (const [w, u] of [
      [corner, 13.68],
      [south, -28.51],
    ])
      door(w, u, 1.57, iron, '', 0.256, 3.41)
    for (const i of pair) spandrel(corner, i * 13.29, 10.21)
  })
  site(52, '#696d76', (batch, b) => {
    const slate = '#525761',
      pewter = '#a2a2a7'
    const west = batch.wall(b, 2, 3, 11.98),
      tail = batch.wall(b, 15, 2, 11.98)
    const north = batch.wall(b, 3, 4, 11.98)
    for (const [w, n] of [
      [west, 10],
      [tail, 8],
      [north, 6],
      [batch.wall(b, 4, 5), 11],
      [batch.wall(b, 6, 7), 6],
    ]) {
      const top = w === west || w === north ? 18.55 : 19.62
      coat(w, top, slate, 0, -4)
      rhythm(w, n, (u, span, i) => {
        for (let j = 0; j < 3; j++) {
          const y = 5.26 + j * 3.84
          w.front(u, y + 1.9, 0.127, span - 0.78, 3.23, j === 0 ? '#8c8c94' : pewter)
          pane(w, u, y + 2.09, y + 3.51, span - 0.79, '#b2b4b0', 8, 2, 0.18, false)
          if (w !== north && i % 3 !== 2)
            pane(w, u, y + 0.738, y + 1.83, span * 0.412, grey, 4, 1, 0.171, false)
        }
      })
      band(w, top - 0.61, 1.72, 0.231, '#b3b3b5')
      cornice(w, top + 0.41, pewter)
    }
    west.sign(
      -8.39,
      18.042,
      0.27,
      77.93,
      2.12,
      'A M E R I C A N   I N D U S T R I A L   C E N T E R',
      '#36373d',
      sans,
      'outline',
      INK,
    )
    const ice = west.move(-45.42, 0, 0.23)
    pane(ice, 0.39, 0.18, 4.38, 7.09, iron, 3, 2, 0.14)
    door(ice, 0.4, 1.93, iron, '699', 0.229, 3.29)
    ice.box(-3.84, 2.45, 0.128, 1.48, 4.82, 0.56, '#315897')
    ice.sign(-3.84, 2.62, 0.419, 1.29, 1.22, 'Humphry|Slocombe', chalk, serif)
    const cone = ice.move(-3.84, 1.34, 0.422)
    cone.quad([-0.33, 0, 0], [0.33, 0, 0], [0, -0.91, 0], [0, -0.91, 0], cream)
    for (let i = -1; i <= 1; i++) cone.box(i * 0.249, 0.168, 0.01, 0.316, i ? 0.47 : 0.682, 0.042, cream)
    shop(west, -32.98, 8.1, 'S O U V L A', '2505', '#363b41', false, sans)
    shop(west, 1.62, 9.55, 'THE CHEESE SCHOOL', '2535', '#4d5054')
    shop(west, 38.86, 6.8, '2565', '2565', '#242b32', false, serif, brass)
    const m = west.move(46.7, west.grade(46.7), 0.23)
    m.box(0, 2.34, 0.034, 6.42, 4.73, 0.351, '#f1f1ef')
    m.sign(-1.38, 2.39, 0.226, 3.27, 2.42, 'MUSEUM|OF CRAFT|AND DESIGN', dark, sans, undefined, INK)
    door(m, 1.63, 2.14, iron, '2569', 0.332, 3.77)
    flag(m, 2.89, 5.42)
    shop(tail, -0.6, 8.91, 'DOGPATCH BOULDERS', '2573', '#333940')
    shop(north, 5.01, 7.88, 'MAINSTAY MARKETS', '655', iron)
    shop(north, 13.11, 8.03, 'SHIPYARD K9', '657', '#373f46')
  })
  // Minnesota Street Project. Two gables and a mural cut by the original
  // factory windows, with red umbrellas either side of the central gallery.
  site(1356, '#767266', (batch, b, color) => {
    const w = batch.wall(b, 1, 3, undefined, 0.311)
    const H = 7.78
    coat(w, H, color, BOARD)
    for (const i of pair) {
      gable(w, i * 7.64, H - 0.11, 15.29, 2.13, 0.104, color, '#504d45', 59.92)
      door(w, i * 5.02, 2.55, cream, '', 0.189, 3.22)
      terrace(w, i * 6.58, 1.96, true)
    }
    w.sign(0, 5.64, 0.076, 30.05, 3.914, '1275 MINNESOTA', chalk, sans, undefined, INK)
    for (const x of [-13.52, -6.91, -2.48, 6.21, 12.89])
      pane(w, x, 3.87, 5.59, 2.81, iron, 4, 3, 0.158, false)
    w.box(0, 1.714, 0.176, 4.24, 3.43, 0.22, cream)
    w.front(0, 1.68, 0.31, 3.56, 3.37, iron, SHOP)
    for (const i of pair) {
      w.box(i * 2.18, 1.84, 0.297, 1.02, 3.43, 0.12, '#bb4c3e')
      w.sign(i * 2.18, 2.61, 0.379, 0.81, 1.52, 'MINNESOTA|STREET|PROJECT', chalk)
      gooseneck(w, i * 3.4, 3.576)
    }
    w.box(-10.63, 1.61, 0.154, 3.39, 3.22, 0.155, '#d7d7ce')
    for (let j = 0; j < 23; j++) w.front(-10.63, 0.21 + j * 0.132, 0.241, 3.38, 0.023, grey)
    w.sign(9.01, 2.04, 0.102, 2.46, 0.44, 'B E S H A R A M', chalk)
    const side = batch.wall(b, 0)
    coat(side, 7.53, color, RIB)
    rhythm(side, 9, (u) => pane(side, u, 4.16, 6.06, 4.27, iron, 6, 3))
  })
  site(1321, '#354e76', (batch, b, color) => {
    const w = face(batch, b, W)
    coat(w, 7.8, color, RIB)
    rhythm(w, 5, (u) => pane(w, u, 3.26, 5.77, 3.17, iron, 5, 4))
    door(w, 3.18, 2.33, iron, '1237')
  })
  for (const [id, angle, paint] of [
    [1262, W, '#b45b39'],
    [1605, E, '#c7c4bb'],
    [6685, S, '#514f4e'],
    [9607, E, '#deddde'],
    [-493372839, E, '#e8e6de'],
    [1478, W, '#c8bab0'],
  ]) {
    site(id, paint, (batch, b, color) => {
      const w = face(batch, b, angle),
        h = b.y + b.h - w.y + 0.29
      coat(w, h, color, 0, -3.45)
      const n = Math.round(w.width / 4.68)
      const floors = Math.round((h - 4) / 3.24)
      rhythm(w, n, (u, span, i) => {
        const accent =
          id === -493372839 ? ['#304e82', '#a3b563', '#51515b'][Math.floor(i / 3) % 3] : '#565c60'
        if (i % 4 === 1 || i % 4 === 2) w.front(u, h / 2 + 1.79, 0.076, span, h - 3.27, accent)
        for (let j = 0; j < floors; j++) {
          const a = 4 + (j * (h - 4)) / floors
          pane(
            w,
            u,
            a + 0.27,
            a + (h - 4) / floors - 0.294,
            span * (i % 3 ? 0.77 : 0.52),
            sage,
            2,
            2,
            0.139,
            false,
          )
          if (i % 3 === 1 && j % 2 === 1) {
            w.box(u, a, 0.51, span, 0.17, 1.13, iron)
            w.box(u, a + 0.88, 0.979, span, 0.068, 0.071, iron)
            for (let k = -4; k <= 4; k++)
              w.box(u + k * span * 0.12, a + 0.444, 0.979, 0.041, 0.89, 0.041, iron)
          }
        }
        const y = w.grade(u)
        pane(w, u, y + 0.21, 3.54, span - 0.36, iron, 3, 2, 0.16)
      })
      cornice(w, h, grey)
      if (id === 1262) {
        w.box(15.32, 3.03, 0.418, 22.38, 6.3, 1.09, rust, BRICK)
        for (let i = 0; i < 4; i++) pane(w, 7.66 + i * 4.67, 1.5, 4.37, 3.7, iron, 5, 4, 1.02)
      }
      if (id === 6685) w.sign(0, 3.66, 0.247, 3.22, 0.54, '616', cream)
    })
  }
  pier(site)
}

function pier(site) {
  // Building 101 and the adjoining power house share a survey polygon.
  // Terminate the three-storey rustication at the return of the colonnade.
  site(1084, stone, (batch, b) => {
    const base = 8.61,
      h = 18.84
    for (const [n, count] of [
      [5, 7],
      [6, 1],
      [7, 7],
    ]) {
      const w = batch.wall(b, n, n + 1, base, 0.077)
      coat(w, h, '#e5dccb', 0, -5.61)
      for (let y = -4; y < 5.84; y += 0.57) band(w, y, 0.031, 0.104, '#9e968c')
      rhythm(w, count, (u, span, i) => {
        const cols = count === 1 ? 3 : 2
        for (let j = 0; j < cols; j++) {
          const x = u + ((j + 0.5) / cols - 0.5) * (span - 1.24)
          for (let r = 0; r < 3; r++) {
            const y = 1.51 + r * 4.91
            if (r === 0 && n === 6) continue
            pane(w, x, y, y + 3.39, (span - 1.24) / cols - 0.23, '#827c71', 2, 2, 0.13, cream)
            if (r === 1)
              for (let k = -2; k <= 2; k++)
                w.box(x + k * 0.286, 10.484, 0.156, 0.137, 0.546, 0.136, '#c2b8a5')
          }
        }
        if (i) column(w, u - span / 2, 5.748, 10.21, 0.611, cream, 0.438)
      })
      for (const i of pair) column(w, i * (w.width * 0.5 - 0.49), 5.728, 10.27, 0.93, cream, 0.41)
      for (const [y, H, d] of [
        [0.63, 0.53, 0.25],
        [5.73, 0.27, 0.36],
        [6, 0.148, 0.56],
        [15.93, 0.15, 0.38],
        [16.98, 0.18, 0.42],
        [17.24, 0.22, 0.73],
        [18.41, 0.142, 0.482],
      ])
        band(w, y, H, d, cream)
      rhythm(w, Math.floor(w.width / 0.45), (u) => w.box(u, 17.05, 0.412, 0.21, 0.27, 0.44, cream))
      cornice(w, h, cream, 0.581)
      if (n === 6) {
        arch(w, 0, 0.11, 5.19, 3.79, iron, ivory, 4, 2, 0.231, 1.22)
        door(w, 0, 2.793, iron, '590', 0.39, 3.56)
        w.sign(0, 4.223, 0.341, 1.02, 0.578, 'RH', brass, '90px Georgia')
        for (const i of pair) {
          w.box(i * 2.47, 3.18, 0.291, 0.437, 0.98, 0.439, iron)
          w.box(i * 2.47, 3.17, 0.51, 0.301, 0.68, 0.074, '#ffd498', LIGHT)
          w.box(i * 2.44, 1.34, 0.32, 0.47, 0.37, 0.201, '#665c45')
        }
        w.sign(0, 16.51, 0.372, 4.13, 0.279, 'B E T H L E H E M   S T E E L', sage, serif, undefined, INK)
      } else {
        const d = n === 5 ? 2.44 : 2.12
        rhythm(w, 14, (u) => {
          w.box(u, w.grade(u, d) + 0.68, d, 0.061, 1.38, 0.061, iron)
          planter(w, u, d - 0.61, 2.58)
        })
        for (let j = 0; j < 56; j++) {
          const u = w.width * (j / 56 - 0.5),
            x = u + w.width / 56
          w.bar([u, w.grade(u, d) + 1.37, d], [x, w.grade(x, d) + 1.37, d], 0.065, iron)
        }
      }
    }
    const hall = batch.wall(b, 38)
    coat(hall, 12.27, '#e3daca')
    rhythm(hall, 6, (u, span) => {
      arch(hall, u, 1.54, 10.33, 4.31, iron, cream, 4, 6)
      column(hall, u + span / 2 - 0.2, 0.41, 10.88, 0.463, cream)
      planter(hall, u, 1.051, 3.1)
    })
    cornice(hall, 12.47, stone, 0.76)
    door(hall, -3.35, 2.81, iron, '580', 0.25, 4.04)
    hall.box(-1.27, 2.4, 0.2, 0.56, 0.56, 0.08, '#e96125')
    hall.sign(-1.27, 2.4, 0.245, 0.32, 0.438, 'Y', chalk, sans)
  })
  site(2646, rust, (batch, b) => {
    for (const [idx, count] of [
      [10, 11],
      [11, 4],
    ]) {
      const w = batch.wall(b, idx)
      coat(w, 14.73, rust, BRICK)
      rhythm(w, count, (u, span, i) => {
        pane(w, u, 1.17, 5.43, 1.98, '#394640', 2, 3, 0.128, '#94725a')
        arch(w, u, 6.77, 11.4, 2.09, '#314337', '#9d5136', 2, 3)
        pane(w, u, 12.56, 13.61, 1.89, iron, 2, 1, 0.093, false)
        if (i % 3 === 0) column(w, u - span / 2 + 0.142, 0.44, 13.94, 0.37, tile)
      })
      for (const y of [0.91, 5.73, 11.98, 13.86]) band(w, y, 0.193, 0.291, '#855039')
      cornice(w, 14.73, '#33403d', 0.692)
      if (idx === 10) {
        for (const i of pair) column(w, i * 1.76, 0.21, 6.51, 0.58, '#743723', 0.621)
        door(w, 0, 2.84, iron, '550', 0.27, 4.26)
        terrace(w, -5.63, 1.85, true)
      }
    }
  })
  site(154, '#a56047', (batch, b, color) => {
    for (const idx of [6, 10, 5]) {
      const w = batch.wall(b, idx)
      coat(w, 11.97, color, BRICK, -2.03)
      const n = Math.floor(w.width / 3.09)
      rhythm(w, n, (u, span, i) => {
        for (const y of [0.4, 5.857]) arch(w, u, y, y + 4.13, 1.641, iron, tile, 2, 3, 0.119, 0.657)
        if (i % 3 === 0) w.box(u - span * 0.5, 0.5 * 11.97, 0.135, 0.493, 12.04, 0.34, tile, BRICK)
      })
      for (const y of [4.99, 10.95, 11.35, 11.74]) band(w, y, 0.166, 0.29, '#7a4939')
      for (let j = 0; j <= n * 5; j++) {
        const p = (j / (n * 5) - 0.5) * w.width
        const y = w.grade(p, 1.22)
        w.box(p, y + 0.794, 1.22, 0.044, 1.59, 0.043, iron)
        if (j) {
          const t = p - w.width / (n * 5)
          w.bar([t, w.grade(t, 1.22) + 1.56, 1.22], [p, y + 1.56, 1.22], 0.073, iron)
        }
      }
    }
    const w = batch.wall(b, 8)
    coat(w, 14.05, '#ece6d6')
    arch(w, 0, 0.16, 11.28, 6.59, iron, stone, 6, 5, 0.154)
    door(w, 0, 2.79, iron, '555', 0.229, 3.26)
    for (const s of pair) {
      for (const u of [5.02, 7.68, 10.32])
        for (const y of [0.69, 6.41]) pane(w, s * u, y, y + 4.51, 2.06, iron, 3, 5, 0.13)
      column(w, s * 3.689, 0.17, 11.65, 0.64, cream)
      column(w, s * 12.11, 0.01, 11.75, 0.65, cream)
      w.box(s * 3.85, 12.7, 0.079, 1.12, 0.548, 0.066, stone)
    }
    band(w, 11.83, 0.264, 0.25, stone)
    w.sign(
      0,
      12.641,
      0.136,
      21.36,
      0.796,
      'U N I O N      I R O N   W O R K S      C O M P A N Y',
      iron,
      serif,
      undefined,
      INK,
    )
    rhythm(w, 46, (u) => w.box(u, 13.401, 0.313, 0.267, 0.392, 0.563, stone))
    cornice(w, 14.16, cream, 0.818)
  })
  site(1234, '#927058', (batch, b, color) => {
    const w = batch.wall(b, 5)
    coat(w, 11.45, color, BRICK)
    rhythm(w, 13, (u, span) => {
      pane(w, u, 2.5, 6.628, 2.112, iron, 3, 4, 0.129)
      w.box(u + span * 0.48, 5.759, 0.21, 0.49, 11.56, 0.43, rust, BRICK)
    })
    w.box(0, 12.42, -0.89, w.width, 2.17, 1.911, sage)
    rhythm(w, 20, (u) => pane(w, u, 11.41, 13.21, 3.05, iron, 4, 2, 0.106, false))
    cornice(w, 13.642, sage, 0.46)
  })
}
