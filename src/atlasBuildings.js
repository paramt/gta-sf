// Keep the inspector on the same survey rings and point test as the game.
// Paths stay in projected metres, so pan and zoom never round the footprints.
import { gx, gz, contactVector } from './districts.js'
import { clamp } from './city.js'
import { addressFor } from './addresses.js'

const uses = [
  'Building',
  'House',
  'Apartments',
  'Mixed-use housing',
  'Retail',
  'Office',
  'Industrial building',
  'Hotel',
  'Civic building or school',
  'Medical building',
  'Garage',
  'Commercial building',
  'Open space',
  'Outbuilding',
]
const sources = [
  'Estimated height',
  'DataSF height',
  'OpenStreetMap height',
  'USGS lidar height',
  'Tower inventory height',
]
const minScale = 0.65
const groups = new WeakMap()
const paths = new Map()

function append(path, b) {
  let start = 0
  for (const end of b.ends || [b.n]) {
    path.moveTo(gx(b, start), gz(b, start))
    for (let i = start + 1; i < end; i++) path.lineTo(gx(b, i), gz(b, i))
    path.closePath()
    start = end
  }
}

function clusters(lots) {
  if (groups.has(lots)) return groups.get(lots)
  // Each cluster is sorted by building center in the world renderer.
  // Expand culling bounds by each building's radius to cover big campuses.
  const list = []
  function group(items) {
    if (!items.length) return
    let l = Infinity,
      r = -Infinity,
      t = Infinity,
      d = -Infinity
    for (const b of items) {
      l = Math.min(l, b.x - b.r)
      r = Math.max(r, b.x + b.r)
      t = Math.min(t, b.z - b.r)
      d = Math.max(d, b.z + b.r)
    }
    list.push({ l, r, t, d, items, sites: items.filter((b) => b.name) })
  }
  for (const tile of lots.tiles) group(tile.items)
  for (const b of lots.tall) group([b])
  groups.set(lots, list)
  return list
}

export function streetDetail(v) {
  return v.scale >= minScale && !!v.g.city?.lots
}
export function outlines(c, v) {
  if (!streetDetail(v)) return
  const dx = (v.w * 0.5) / v.scale + 2,
    dz = (v.h * 0.5) / v.scale + 2
  const combined = new Path2D()
  const sites = []
  for (const area of clusters(v.g.city.lots)) {
    if (area.l > v.x + dx || area.r < v.x - dx || area.t > v.z + dz || area.d < v.z - dz) continue
    let path = paths.get(area)
    if (!path) {
      path = new Path2D()
      for (const b of area.items) append(path, b)
      if (paths.size >= 720) paths.delete(paths.keys().next().value)
    } else paths.delete(area)
    paths.set(area, path)
    combined.addPath(path)
    if (v.scale > 0.88) sites.push(...area.sites)
  }
  c.save()
  c.lineJoin = 'round'
  const strength = clamp((v.scale - 0.5) * 1.5, 0.22, 1)
  c.fillStyle = '#d1d7dd60'
  c.fill(combined, 'evenodd')
  c.globalAlpha = strength
  c.lineWidth = 1 / v.scale
  c.strokeStyle = '#112034ac'
  c.stroke(combined)
  c.restore()
  return sites.sort((a, b) => b.h - a.h)
}

export function buildingAt(v, pos) {
  if (!streetDetail(v)) return
  const items = v.g.city.lots.blocks(pos.x, pos.z)
  return items?.find((b) => b.n && b.id && contactVector(b, pos.x, pos.z, 0.001))
}

// Leave room for the record and toolbar above the footprint. This matters
// on phone screens and for large sites such as City Hall and the ballpark.
export function recordLayout(v, b) {
  let dx = 0,
    dz = 0
  for (let i = 0; i < b.n; i++) {
    dx = Math.max(dx, Math.abs(gx(b, i) - b.x))
    dz = Math.max(dz, Math.abs(gz(b, i) - b.z))
  }
  const above = v.cardTop + 136
  const below = v.h - 66
  const scale = clamp(Math.min((v.w - 82) / (2 * dx + 9), (below - above) / (2 * dz + 14)), 0.69, 2.45)
  const offset = clamp((above + below - v.h) * 0.5, 0, v.h * 0.26)
  return { scale, offset, top: dz * scale + 14 }
}

// The ring coordinates are in local metres. Subtract courtyards even
// when an upstream polygon has an unexpected winding order.
function area(b) {
  let start = 0,
    total = 0
  for (const end of b.ends || [b.n]) {
    let twice = 0
    for (let i = start, j = end - 1; i < end; j = i++) twice += gx(b, i) * gz(b, j) - gx(b, j) * gz(b, i)
    total += (start ? -1 : 1) * Math.abs(twice) * 0.5
    start = end
  }
  return Math.round(total).toLocaleString('en-US') + ' m²'
}

// Keep hover, touch, and assistive technology descriptions in sync.
function describe(b) {
  const use = uses[b.use] || uses[0]
  const title = b.name || addressFor(b)?.label || use
  const facts = [],
    identity = []
  if (b.use && use !== title) identity.push(use)
  if (b.historic & 1) identity.push('Historic')
  if (b.year) facts.push('Year on file ' + b.year)
  // Parcel records may refer to a different structure on the same lot.
  // Omit incompatible counts rather than infer a replacement story count.
  if (b.levels && b.h / b.levels >= 2 && b.h / b.levels <= 9) {
    facts.push(b.levels + (b.levels === 1 ? ' floor' : ' floors'))
  }
  const height = b.h.toFixed(b.source === 4 ? 2 : 1) + ' m'
  const source = b.source !== 4 && b.special?.height ? 'Landmark height' : sources[b.source] || sources[0]
  const footprint = b.id > 0 ? 'DataSF footprint #' + b.id : 'OSM footprint #' + -b.id
  const lines = [identity, facts].filter((a) => a.length).map((a) => a.join('  ·  '))
  return { title, lines, height, source, footprint, extent: area(b) }
}

export function inspect(c, v, p, b) {
  const { title, lines, height, source, footprint, extent } = describe(b)
  const path = new Path2D()
  append(path, b)
  c.save()
  c.setTransform(v.ratio, 0, 0, v.ratio, 0, 0)
  c.save()
  c.translate(v.w * 0.5, v.h * 0.5)
  c.scale(v.scale, v.scale)
  c.translate(-v.x, -v.z)
  c.fillStyle = '#ffd05a76'
  c.fill(path, 'evenodd')
  c.lineJoin = 'round'
  c.lineWidth = 4 / v.scale
  c.strokeStyle = '#101e31cd'
  c.stroke(path)
  c.lineWidth = 2 / v.scale
  c.strokeStyle = '#ffe284'
  c.stroke(path)
  c.restore()

  c.font = '700 15px Barlow,sans-serif'
  const w = Math.min(v.w - 20, clamp(c.measureText(title).width + 28, 268, 328)),
    h = 94 + lines.length * 19
  const x = clamp(p.x - w * 0.5, 10, v.w - w - 10)
  const suggested = p.top ? p.y - p.top - h : p.y > h + 78 ? p.y - h - 24 : p.y + 28
  const y = clamp(suggested, Math.min(v.cardTop, v.h - h - 16), v.h - h - 16)
  v.card = { x, y, w, h, building: b, title }
  c.translate(x, y)
  c.beginPath()
  c.roundRect(0, 0, w, h, 10)
  c.shadowBlur = 12
  c.shadowColor = '#09111fb0'
  c.fillStyle = '#0c1b2bf7'
  c.fill()
  c.shadowBlur = 0
  c.lineWidth = 1
  c.strokeStyle = '#ffffff42'
  c.stroke()
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  c.fillStyle = '#ffdf85'
  const preview = !v.g.inside && !v.touch
  c.fillText(title, 13, 19, w - (preview ? 91 : 26))
  if (preview) {
    c.font = '700 12px Barlow,sans-serif'
    c.fillStyle = '#76e9ff'
    c.fillText('P  ·  3D', w - 55, 19)
  }
  c.font = '500 13px Barlow,sans-serif'
  c.fillStyle = '#f0f5ff'
  lines.forEach((line, i) => c.fillText(line, 13, 39 + i * 19, w - 26))
  c.fillStyle = '#ffffff2e'
  c.fillRect(13, h - 59, w - 26, 1)
  c.font = '700 13px Barlow,sans-serif'
  c.fillStyle = '#76e9ff'
  c.fillText(height, 13, h - 40)
  c.fillText(extent, 13, h - 18)
  const offset = 25 + Math.max(c.measureText(height).width, c.measureText(extent).width)
  c.font = '500 13px Barlow,sans-serif'
  c.fillStyle = '#c9dce9'
  c.fillText(source, offset, h - 40, w - offset - 13)
  c.fillText(footprint, offset, h - 18, w - offset - 13)
  c.restore()
  v.canvas.setAttribute('aria-description', [title, ...lines, height, source, extent, footprint].join('. '))
}
