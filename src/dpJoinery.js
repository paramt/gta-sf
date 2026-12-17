import { iron, cream, chalk, brass, dark, BOARD, SHOP, LIGHT } from './dpKit.js'
export const serif = 'bold 90px Georgia, serif',
  sans = 'bold 90px Arial, sans-serif'
export const pair = [-1, 1]
export function band(w, y, h, d, color, u = 0, width = w.width) {
  w.box(u, y, d * 0.45, width, h, d * 1.1, color)
}
export function coat(w, h, color, f = 0, base = -0.9) {
  w.front(0, (h + base) / 2, 0.034, w.width + 0.028, h - base, color, f)
}
export function cornice(w, h, color = cream, deep = 0.35) {
  band(w, h - 0.36, 0.33, deep * 0.46, color)
  band(w, h - 0.16, 0.09, deep * 0.73, color)
  band(w, h - 0.05, 0.14, deep, color)
  band(w, h + 0.046, 0.045, deep + 0.026, iron)
}
export function pane(w, u, b, top, width, color = iron, cols = 2, rows = 2, d = 0.13, sill = true) {
  const h = top - b
  w.front(u, b + h / 2, d, width, h, color, cols === 0 ? SHOP : 10 + cols * 10 + rows)
  const rim = width > 2.7 ? 0.087 : 0.06
  for (const i of pair) {
    w.box(u + (i * width) / 2, b + h / 2, d, width > 0.9 ? rim : 0.04, h + 0.04, 0.098, color)
    w.box(u, b + ((i + 1) * h) / 2, d, width, rim, 0.1, color)
  }
  if (sill) w.box(u, b - 0.074, d, width + 0.21, 0.117, 0.27, sill === true ? cream : sill)
}
// Semicircular transoms made from strips sharing one continuous glass UV.
export function arch(
  w,
  u,
  b,
  t,
  width,
  color = iron,
  trim = cream,
  cols = 3,
  rows = 4,
  d = 0.13,
  rise = width / 2,
) {
  const r = width / 2,
    h = t - rise
  const glass = 10 + cols * 10 + rows
  pane(w, u, b, h, width, color, cols, rows, d, trim)
  let last
  for (let i = 0; i <= 14; i++) {
    const x = -Math.cos((i * Math.PI) / 14),
      y = Math.sin((i * Math.PI) / 14)
    const a = u + x * r,
      v = h + y * rise
    if (last) {
      const [l, k] = last
      w.quad([l, h, d], [a, h, d], [a, v, d], [l, k, d], color, glass, [
        (l - u) / width + 0.5,
        0,
        (a - u) / width + 0.5,
        1 / rows,
      ])
      w.bar([l, k, d + 0.04], [a, v, d + 0.04], 0.086, color)
      w.bar([l, k + 0.093, d + 0.005], [a, v + 0.093, d + 0.005], 0.115, trim)
    }
    last = [a, v]
  }
  for (const i of pair) w.box(u + i * (r + 0.068), b + (h - b) / 2, d - 0.01, 0.093, h - b, 0.13, trim)
}
export function door(w, u, width, color = iron, id = '', d = 0.17, top = 2.78) {
  const base = w.grade(u, d) + 0.116,
    H = top - base
  w.box(u, base + H / 2, d - 0.032, width, H, 0.14, color)
  for (const side of pair) {
    const a = u + side * width * 0.238
    w.front(a, base + H * 0.64, d + 0.055, width * 0.405, H * 0.56, iron, SHOP)
    w.box(a, base + H * 0.182, d + 0.069, width * 0.36, H * 0.245, 0.04, color)
    w.box(u + side * 0.107, base + 1.04, d + 0.11, 0.04, 0.33, 0.087, brass)
    w.box(u + side * width * 0.516, base + H / 2, d + 0.068, 0.087, H, 0.133, color)
  }
  w.box(u, base - 0.072, d + 0.107, width + 0.11, 0.156, 0.43, '#908982')
  w.box(u, top, d + 0.08, width + 0.2, 0.125, 0.14, color)
  if (id) w.sign(u, top - 0.18, d + 0.095, Math.min(0.58, width * 0.54), 0.174, id, cream, serif)
}
export function canopy(w, u, y, width, color, label = '', drop = 0.62, depth = 1.16) {
  const l = u - width / 2,
    r = l + width
  w.quad([l, y, 0.12], [l, y + drop, 0.12], [l, y, depth], [l, y, 0.12], color)
  w.quad([r, y, depth], [r, y + drop, 0.12], [r, y, 0.12], [r, y, depth], color)
  w.quad([l, y, depth], [r, y, depth], [r, y + drop, 0.12], [l, y + drop, 0.12], color)
  w.box(u, y - 0.118, depth, width, 0.257, 0.057, color)
  for (const i of pair)
    w.bar([u + i * (width / 2 - 0.11), y - 0.5, 0.13], [u + i * (width / 2 - 0.11), y, depth], 0.035, iron)
  if (label) w.sign(u, y - 0.12, depth + 0.035, width * 0.71, 0.188, label, cream, serif)
}
export function gooseneck(w, u, y, d = 0.24) {
  w.bar([u, y, d - 0.15], [u, y + 0.14, d + 0.39], 0.047, iron)
  w.bar([u, y + 0.14, d + 0.39], [u, y - 0.06, d + 0.52], 0.041, iron)
  w.box(u, y - 0.072, d + 0.52, 0.27, 0.08, 0.19, iron)
  w.box(u, y - 0.116, d + 0.52, 0.19, 0.027, 0.14, '#ffdc91', LIGHT)
}
export function blade(w, u, y, width, height, label, body, ink, font = serif, d = 0.2) {
  w.box(u, y, d + width / 2 + 0.12, 0.18, height, width, body)
  for (const side of pair) {
    w.box(u, y + height * 0.36 * side, d + 0.18, 0.08, 0.078, 0.62, iron)
    const s = w.move(u + 0.098 * side, y, d + width / 2 + 0.12, (side * Math.PI) / 2)
    s.sign(0, 0, 0, width * 0.92, height * 0.88, label, ink, font, 'frame')
  }
}
export function gable(w, u, h, width, rise, d, color, edge, depth = 1) {
  const a = [u - width / 2, h, d],
    b = [u + width / 2, h, d],
    c = [u, h + rise, d]
  w.quad(a, b, c, c, color, BOARD)
  for (const p of [a, b]) {
    w.quad(p, c, [u, c[1], d - depth], [p[0], h, d - depth], edge)
    w.bar(p, c, 0.17, edge)
  }
  w.box(u, h, d, width, 0.105, 0.175, edge)
}
export function bay(w, u, b, t, width, color, trim = cream, depth = 0.91, levels = 1) {
  const half = width / 2,
    neck = width * 0.236,
    D = Math.hypot(half - neck, depth)
  w.box(u, (b + t) / 2, 0.5 * depth, neck * 2, t - b, depth, color, BOARD)
  for (const i of [-1, 0, 1]) {
    const p =
      i === 0
        ? w.move(u, 0, depth, 0, 2 * neck)
        : w.move(u + (i * (neck + half)) / 2, 0, depth * 0.5, i * Math.atan2(depth, half - neck), D)
    coat(p, t, color, BOARD, b)
    for (let j = 0; j < levels; j++) {
      const step = (t - b) / levels,
        Y = b + j * step
      pane(p, 0, Y + step * 0.21, Y + step * 0.855, p.width * 0.75, trim, 1, 2, 0.088, trim)
      band(p, Y + 0.19, 0.18, 0.158, trim)
      band(p, Y + step - 0.28, 0.105, 0.128, trim)
      p.box(0, Y + step * 0.133, 0.075, p.width * 0.77, 0.24, 0.054, trim)
    }
    band(p, t - 0.049, 0.12, 0.22, trim)
  }
  w.box(u, b, 0.14, width, 0.101, 0.32, trim)
}
export function stoop(w, u, rise, width, color, depth = 3.3) {
  const n = Math.max(3, Math.round(rise / 0.18)),
    step = rise / n
  for (let i = 0; i < n; i++) {
    const z = depth * (1 - (i + 0.5) / n)
    w.box(u, (i + 1) * step * 0.5 - 0.045, z, width, (i + 1) * step + 0.22, depth / n + 0.02, color)
    w.box(u, (i + 1) * step + 0.07, z, width + 0.06, 0.045, depth / n + 0.04, cream)
  }
  for (const i of pair) {
    const x = u + i * width * 0.5
    for (let k = 0; k <= n; k++) {
      const z = (k / n) * depth
      w.box(x, rise * (1 - k / n) + 0.482, z, 0.057, 0.93, 0.057, color)
    }
    w.bar([x, rise + 1, 0], [x, 1, depth], 0.092, color)
  }
}
export function terrace(w, u, z, parasols = false) {
  const h = w.grade(u, z) + 0.132
  const wood = '#a17854'
  for (const s of pair) {
    w.box(u + s * 0.53, h + 0.36, z, 0.061, 0.72, 0.56, iron)
    w.box(u, h + 0.434, z + 0.67 * s, 1.75, 0.087, 0.28, wood)
    w.seat(u + 0.31 * s, h, z + 0.76 * s, s > 0 ? 0 : Math.PI, parasols)
    for (const k of pair) w.box(u + k * 0.57, h + 0.217, z + 0.67 * s, 0.08, 0.44, 0.19, iron)
  }
  for (let i = -2; i <= 2; i++) w.box(u, h + 0.76, z + i * 0.133, 1.79, 0.087, 0.12, wood)
  if (!parasols) return
  w.box(u, h + 1.24, z, 0.05, 2.46, 0.05, dark)
  for (let j = 0; j < 8; j++) {
    const pt = (i, r, Y) => [u + r * Math.cos((i * Math.PI) / 4), h + Y, z + r * Math.sin((i * Math.PI) / 4)]
    w.quad(
      pt(j, 1.39, 2.22),
      pt(j + 1, 1.39, 2.22),
      pt(j + 1, 0.058, 2.61),
      pt(j, 0.058, 2.61),
      j % 2 ? '#d63138' : '#ed4745',
    )
    w.bar(pt(j, 1.39, 2.21), pt(j, 0.058, 2.6), 0.025, iron)
  }
}
export function planter(w, u, z, width = 1.5) {
  const y = w.grade(u, z) + 0.13
  w.box(u, y + 0.28, z, width, 0.56, 0.62, '#9c8069')
  w.box(u, y + 0.575, z, width + 0.05, 0.068, 0.67, '#c1a48d')
  for (let i = 0; i < width * 8; i++) {
    const x = u - width / 2 + 0.074 + i * 0.125
    const h = 0.15 + Math.abs(Math.sin(i * 1.51)) * 0.396
    for (const j of pair)
      w.bar(
        [x, y + 0.57, z],
        [x + j * h * 0.46, y + 0.63 + h, z + Math.cos(i) * 0.24],
        0.108,
        j > 0 ? '#728247' : '#4b6737',
      )
  }
}
export function shop(w, u, width, label, id, color = iron, awning = false, font = sans, ink = chalk) {
  const base = w.grade(u, 0.08),
    s = w.move(u, base, 0.14)
  s.box(0, 1.99, 0, width, 3.98, 0.21, color)
  const [x, y, z] = s.at(0, 0, 1.48)
  s.light(x, z, y, Math.min(6.2, width * 0.74), 0.32, 0)
  const doorW = Math.min(1.64, width * 0.34)
  door(s, (doorW - width) * 0.5 + 0.21, doorW, color, id, 0.19, 3.03)
  pane(s, doorW / 2 + 0.09, 0.72, 2.98, width - doorW - 0.84, iron, 0, 0, 0.163, color)
  s.front(doorW / 2 + 0.08, 2.72, 0.188, width - doorW - 0.84, 0.48, iron, 53)
  s.box(0, 3.45, 0.136, width - 0.12, 0.675, 0.13, color)
  if (awning) canopy(s, 0, 3.23, width - 0.083, color, label)
  else if (label) s.sign(0, 3.443, 0.22, width * 0.83, 0.422, label, ink, font)
  for (const side of pair) {
    s.box(side * (width * 0.5 - 0.064), 1.98, 0.162, 0.103, 3.96, 0.21, color)
    gooseneck(s, side * 0.318 * width, 3.91)
  }
}
