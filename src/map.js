import {
  clamp,
  dist,
  footpaths,
  geo,
  heights,
  horizon,
  neighborhoods,
  parks,
  point,
  roads,
  roadsNear,
  spots,
  venues,
  waterfront,
} from './city.js'
import { dpPlaces } from './dpWalk.js'
import { missions, tapes, route, snap } from './routes.js'
import { ridePath } from './waymo.js'
import { buildingAt, inspect, outlines, recordLayout, streetDetail } from './atlasBuildings.js'

const ink = '#101e31',
  gold = '#ffd05a',
  cyan = '#51e5fc',
  lilac = '#bea1ff',
  pink = '#ff9ed2'
const fonts = '"Barlow Condensed",Barlow,sans-serif'
const types = {
  service: 0,
  residential: 1,
  tertiary: 2,
  secondary: 3,
  primary: 4,
  motorway_link: 4,
  motorway: 5,
}
const category = (e) => (e.bridge ? 6 : (types[e.kind] ?? 1))
const scaleBands = [25, 50, 100, 250, 500, 1000, 2000, 5000, 10000]
const rad = Math.PI * 2

function layer(width, height = width) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}
function stroke(c, color, w, p) {
  c.strokeStyle = color
  c.lineWidth = w
  if (p) c.stroke(p)
  else c.stroke()
}
function rect(c, x, y, w, h, r, color) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = color
  c.fill()
}
function circle(c, x, y, r, color, border = ink, width = 1.65) {
  c.beginPath()
  c.arc(x, y, r, 0, rad)
  c.fillStyle = color
  c.fill()
  if (width) stroke(c, border, width)
}
function text(c, label, x, y, size, color, weight = 700) {
  c.fillStyle = color
  c.font = weight + ' ' + size + 'px ' + fonts
  c.fillText(label, x, y)
}

// The two relief rasters are sampled once from the same measured elevation
// grids as the 3D terrain. Pixels are registered at the grid nodes.
function relief(grid, n, scale) {
  const canvas = layer(n),
    c = canvas.getContext('2d')
  const pixels = c.createImageData(n, n),
    rgba = pixels.data
  const detail = n === 2049
  for (let i = 0; i < grid.length; i++) {
    const height = grid[i] * scale
    const slope = (grid[i] + grid[i] - (grid[i - n] ?? grid[i]) - (grid[i - 1] ?? grid[i])) * scale
    const shade = clamp(slope * (detail ? 2.72 : 0.56), -16, 19) + Math.min(13, height * 0.055)
    const j = i * 4
    if (height > 0) {
      if (height < 0.95 && detail && i % n < 310) {
        rgba[j] = 161
        rgba[j + 1] = 148
        rgba[j + 2] = 116
      } else {
        const country = !detail || Math.floor(i / n) < 365 || Math.floor(i / n) > 1829
        rgba[j] = (country ? 48 : 58) + shade
        rgba[j + 1] = (country ? 88 : 71) + shade
        rgba[j + 2] = (country ? 79 : 86) + shade
      }
    } else {
      const shelf = 1 + Math.max(-15, height) / 15
      rgba[j] = 19 + shelf * 20
      rgba[j + 1] = 75 + shelf * 48
      rgba[j + 2] = 97 + shelf * 46
    }
    rgba[j + 3] = detail
      ? Math.min(255, 10 * Math.min(i % n, n - 1 - (i % n), Math.floor(i / n), n - 1 - Math.floor(i / n)))
      : 255
  }
  c.putImageData(pixels, 0, 0)
  return canvas
}
function world(c, view) {
  c.translate(view.w * 0.5, view.h * 0.5)
  c.scale(view.scale, view.scale)
  if (view.yaw) c.rotate(view.yaw)
  c.translate(-view.x, -view.z)
}
function drawRoads(c, edges, zoom, mini = false) {
  const paths = Array.from({ length: 7 }, () => new Path2D())
  for (const e of edges) {
    const p = paths[category(e)]
    p.moveTo(e.p.x, e.p.z)
    p.lineTo(e.q.x, e.q.z)
  }
  c.lineCap = c.lineJoin = 'round'
  const widths = [5.2, 9.5, 11, 14.5, 17, 20, 20]
  const colors = ['#647986', '#8a9aa4', '#a2adb0', '#c2c8c3', '#dbd9c9', '#ebe3cb', '#ffb679']
  for (let i = 0; i < paths.length; i++) {
    let road = widths[i]
    if (!mini) road = Math.max(road, [1.1, 2.71, 3.18, 3.96, 4.92, 6.9, 9.11][i] / Math.max(0.236, zoom))
    if (mini || i > 3) stroke(c, '#203245', road + Math.max(2.83, 1.26 / zoom), paths[i])
    stroke(c, mini ? (i < 1 ? '#98a4ad' : i === 6 ? '#ffb87b' : '#ebe8db') : colors[i], road, paths[i])
  }
}
const layerColors = {
  park: ['#42946c9e', '#65ad8038'],
  water: ['#227d9c', '#5ab1c3'],
  marina: ['#226882', '#75bac4'],
  pier: ['#968875', '#d4c6a6'],
  breakwater: ['#8a8880', '#a6a093'],
  baseball: ['#b87d58', '#e5c096'],
  soccer: ['#50a66d', '#96d59e'],
  basketball: ['#bd7558', '#ffd3ac'],
  tennis: ['#41799a', '#b4e2d8'],
  track: ['#934f4c', '#ca8866'],
}
// Store projected paths once. The fast local view and the full atlas use the
// same shoreline, and only paths in the active street view need to be redrawn.
function feature([kind, name, ring], open = false) {
  const path = new Path2D()
  let l = Infinity,
    r = -Infinity,
    t = Infinity,
    b = -Infinity
  for (const [x, z] of ring) {
    l = Math.min(l, x)
    r = Math.max(r, x)
    t = Math.min(t, z)
    b = Math.max(b, z)
    path.lineTo(x, z)
  }
  const line = open || kind === 'breakwater' || ring.length < 3
  if (!line) path.closePath()
  let midline
  if (['tennis', 'basketball', 'soccer'].includes(kind) && (ring.length === 4 || ring.length === 5)) {
    const length = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1])
    const i = length(ring[0], ring[1]) > length(ring[1], ring[2]) ? 0 : 1
    midline = new Path2D()
    for (const j of [i, i + 2]) {
      const a = ring[j],
        b = ring[(j + 1) % 4]
      midline.lineTo((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5)
    }
  }
  return {
    kind,
    name,
    path,
    midline,
    line,
    l,
    r,
    t,
    b,
    x: (l + r) * 0.5,
    z: (t + b) * 0.5,
    span: Math.max(r - l, b - t),
  }
}
let walks
function drawWalks(c, x, z, radius, zoom) {
  if (zoom < 0.36 || !footpaths.length) return
  if (!walks) {
    walks = footpaths
      .map(({ name, type, path }) => {
        const trail = feature([type, name, path], true)
        // Place text on the trail itself even when it follows a wide arc.
        const i = Math.floor(path.length * 0.5),
          j = Math.floor(path.length * 0.28)
        trail.x = (path[i][0] + path[i - 1][0]) * 0.5
        trail.z = (path[i][1] + path[i - 1][1]) * 0.5
        const start = path[j],
          end = path[path.length - j - 1]
        const dx = end[0] - start[0],
          dz = end[1] - start[1]
        trail.angle = Math.atan2(dz, dx) + (dx < 0 ? Math.PI : 0)
        return trail
      })
      .sort((a, b) => b.span - a.span)
  }
  const named = [],
    promenade = new Path2D(),
    stairs = new Path2D(),
    trails = new Path2D(),
    bike = new Path2D()
  for (const a of walks) {
    if (a.l > x + radius || a.r < x - radius || a.t > z + radius || a.b < z - radius) continue
    const p =
      a.kind === 'pedestrian'
        ? promenade
        : a.kind === 'steps'
          ? stairs
          : a.kind === 'cycleway'
            ? bike
            : trails
    p.addPath(a.path)
    if (a.name && a.span * zoom > 49) named.push(a)
  }
  c.save()
  stroke(c, '#d7c1a0', Math.max(4, 0.97 / zoom), promenade)
  c.setLineDash([2.75 / zoom, 3.14 / zoom])
  stroke(c, '#e7d9b2ce', Math.max(1.43, 1.08 / zoom), trails)
  stroke(c, '#5adbbace', Math.max(2, 1.3 / zoom), bike)
  c.lineCap = 'butt'
  c.setLineDash([1.16 / zoom, 1.22 / zoom])
  stroke(c, '#e8d5ab', Math.max(2, 2.65 / zoom), stairs)
  c.restore()
  return named
}
let features, namedFeatures
function prepareFeatures() {
  if (!features) {
    const parkPaths = parks.map(({ name, ring }) => feature(['park', name, ring]))
    const coast = waterfront
      .filter(([kind, , ring]) => layerColors[kind] && ring.length >= 2)
      .map((a) => feature(a))
    features = parkPaths.concat(coast)
    namedFeatures = features.filter((f) => f.name).sort((a, b) => b.span - a.span)
  }
}
function drawFeatures(c, x, z, radius, zoom) {
  prepareFeatures()
  c.lineJoin = c.lineCap = 'round'
  for (const f of features) {
    if (f.l > x + radius || f.r < x - radius || f.t > z + radius || f.b < z - radius) continue
    const [fill, edge] = layerColors[f.kind]
    if (!f.line) {
      c.fillStyle = fill
      c.fill(f.path)
    }
    stroke(c, edge, f.line ? Math.max(3, 1 / zoom) : Math.max(0.86, 0.75 / zoom), f.path)
    if (f.midline && zoom > 0.34) stroke(c, edge, 0.97 / zoom, f.midline)
  }
}

let base
function atlas() {
  if (base) return base
  const city = relief(heights, 2049, 0.02)
  const land = relief(horizon, 769, 0.05)
  let streets
  return (base = {
    draw(c, wide) {
      c.fillStyle = '#134b61'
      c.fillRect(-40000, -40000, 80000, 80000)
      c.drawImage(land, -24608, -24608, 49216, 49216)
      if (wide && !streets) {
        // Rasterize every surveyed segment once. At street zoom levels the
        // visible subset is drawn again at native resolution over the land.
        streets = layer(2049)
        const ctx = streets.getContext('2d')
        ctx.drawImage(city, 0, 0)
        ctx.translate(1024.5, 1024.5)
        ctx.scale(1 / 8, 1 / 8)
        drawFeatures(ctx, 0, 0, 8300, 0.125)
        drawRoads(ctx, roads, 0.125)
      }
      c.imageSmoothingQuality = wide ? 'high' : 'low'
      c.drawImage(wide ? streets : city, -8196, -8196, 16392, 16392)
    },
  })
}

function project(view, p) {
  const x = (p.x - view.x) * view.scale,
    z = (p.z - view.z) * view.scale
  if (!view.yaw) return { x: view.w * 0.5 + x, y: view.h * 0.5 + z }
  const s = Math.sin(view.yaw),
    c = Math.cos(view.yaw)
  return { x: view.w * 0.5 + x * c - z * s, y: view.h * 0.5 + x * s + z * c }
}
function unproject(view, { x, y }) {
  return point(view.x + (x - view.w * 0.5) / view.scale, view.z + (y - view.h * 0.5) / view.scale)
}
// Fit the entire itinerary, including any turn needed to leave a one-way
// street. Use the same surveyed street layer as the radar and pause map.
export function ridePreview(canvas, car, trip) {
  const points = ridePath(car, trip)
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  const ratio = Math.min(2, devicePixelRatio || 1)
  canvas.width = w * ratio
  canvas.height = h * ratio
  const c = canvas.getContext('2d')
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.z)
  const west = Math.min(...xs),
    east = Math.max(...xs)
  const north = Math.min(...zs),
    south = Math.max(...zs)
  const x = (west + east) / 2,
    z = (north + south) / 2
  const scale = Math.min((w - 64) / Math.max(105, east - west), (h - 48) / Math.max(72, south - north))
  const view = { x, z, w, h, scale }
  c.scale(ratio, ratio)
  c.save()
  world(c, view)
  atlas().draw(c, scale < 0.18)
  if (scale >= 0.18) {
    const r = Math.max(w, h) / scale / 2 + 14
    drawFeatures(c, x, z, r, scale)
    drawRoads(c, roadsNear(x, z, r), scale)
  }
  c.restore()
  c.fillStyle = '#06162753'
  c.fillRect(0, 0, w, h)
  c.lineJoin = c.lineCap = 'round'
  c.beginPath()
  for (const p of points) {
    const a = project(view, p)
    c.lineTo(a.x, a.y)
  }
  stroke(c, ink, 7)
  stroke(c, '#52e4d3', 3.7)
  const a = project(view, car),
    b = project(view, trip.destination)
  circle(c, a.x, a.y, 6, '#efffff', ink, 2.5)
  circle(c, b.x, b.y, 8, '#52e4d3', ink, 2.5)
  circle(c, b.x, b.y, 3, ink, ink, 0)
}
function drawRoute(c, g, v) {
  if (!g.target) return
  function line(points) {
    c.beginPath()
    for (const p of points) {
      const a = project(v, p)
      c.lineTo(a.x, a.y)
    }
  }
  const width = v.full ? 4.25 : 10
  c.save()
  c.lineCap = c.lineJoin = 'round'
  const next = g.action?.legs?.slice(g.stage)
  if (next?.length) {
    line(next.flat())
    c.setLineDash([width * 1.51, width * 1.37])
    stroke(c, '#633f28', width * 1.17)
    stroke(c, gold, width * 0.7)
    c.setLineDash([])
  }
  line(g.ride?.trip ? ridePath(g.ride) : route(g.p, g.target))
  stroke(c, ink, width * 1.72)
  stroke(c, g.action ? gold : cyan, width)
  c.restore()
}

function player(c, g, v) {
  const a = project(v, g.p)
  c.save()
  c.translate(a.x, a.y)
  c.rotate((v.yaw || 0) - g.p.yaw)
  const k = v.full ? 0.72 : 1.48
  c.scale(k, k)
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(0, -19)
  c.lineTo(13, 13)
  c.lineTo(0, 8)
  c.lineTo(-13, 13)
  c.closePath()
  stroke(c, ink, 9)
  stroke(c, '#fff', 4)
  c.fillStyle = '#28ccff'
  c.fill()
  c.restore()
}
function markers(g, full) {
  const all = []
  if (g.target)
    all.push({
      p: g.target,
      kind: 'goal',
      color: g.action ? gold : cyan,
      title: g.ride?.trip?.name || (g.action ? 'Next checkpoint' : 'GPS destination'),
    })
  missions.forEach((p, i) => {
    if ((!full && (g.action || dist(g.p, p) < 28)) || g.target === p) return
    all.push({
      p,
      kind: 'job',
      title: p.name,
      color: g.profile.best[p.name] ? '#77efaa' : gold,
      label: String(i + 1),
    })
  })
  for (const p of venues) all.push({ p, kind: 'venue', title: p.name, color: lilac })
  if (full) {
    for (const p of spots) all.push({ p, kind: 'travel', title: p.name, color: cyan })
  } else if (!g.action && g.p.model !== 'taxi') {
    // Keep one nearby taxi visible without highlighting every cab in traffic.
    let cab,
      nearest = 184
    for (const p of g.actors.cars) {
      if (p.model !== 'taxi' || p === g.p) continue
      const d = dist(p, g.p)
      if (d < nearest) {
        nearest = d
        cab = p
      }
    }
    if (cab) all.push({ p: cab, kind: 'taxi', color: '#ffe5ac', label: 'T' })
  }
  tapes.forEach((p, i) => {
    if (!g.profile.found.includes(i))
      all.push({ p, kind: 'tape', title: 'Mixtape ' + (i + 1), color: pink, label: '♫' })
  })
  if (g.walking) all.push({ p: g.car, kind: 'car', title: 'Your vehicle', color: '#ff845d', label: 'C' })
  for (const p of g.actors.patrol) {
    all.push({ p, kind: 'patrol', title: 'Patrol', color: Math.sin(g.t * 13) > 0 ? '#ff5c6b' : '#78aaff' })
  }
  return all
}
function pin(c, a) {
  const { x, y, r, color, kind } = a
  if (kind === 'travel') {
    c.save()
    c.translate(x, y)
    c.rotate(Math.PI / 4)
    rect(c, -r * 0.81, -r * 0.81, r * 1.62, r * 1.62, r * 0.265, color)
    stroke(c, ink, 1.75)
    circle(c, 0, 0, r * 0.32, ink, ink, 0)
    c.restore()
  } else if (kind === 'venue') {
    rect(c, x - r, y - r, r * 2, r * 2, r * 0.39, color)
    stroke(c, ink, 1.77)
    c.fillStyle = ink
    c.fillRect(x - r * 0.41, y - r * 0.6, r * 0.82, r * 1.19)
    circle(c, x + r * 0.17, y, r * 0.111, color, color, 0)
    c.fillRect(x - r * 0.32, y + r * 0.54, r * 0.64, r * 0.123)
  } else {
    circle(c, x, y, r, color, ink, Math.max(1.68, r * 0.146))
    if (kind === 'goal') {
      circle(c, x, y, r * 0.61, ink, ink, 0)
      circle(c, x, y, r * 0.3, color, ink, 0)
    } else if (a.label) {
      text(c, a.label, x, y + 0.45, r * (kind === 'tape' ? 1.39 : 1.286), ink, 800)
    }
  }
}

// Refresh a square patch as the player moves. Heading changes reuse the
// same streets, so turning the camera never rerasterizes the network.
let local
function radar(canvas, g) {
  const c = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height
  const { x, z } = g.p
  const span = g.walking ? 247 : 416 + Math.min(55, Math.abs(g.p.v)) * 2.43
  const v = { x, z, w, h, scale: w / span, yaw: g.viewYaw, full: false }
  const size = 1152,
    meters = 960
  if (!local || Math.abs(local.x - x) > 76 || Math.abs(local.z - z) > 76) {
    const patch = local?.patch || layer(size)
    local = { x, z, patch }
    const ctx = patch.getContext('2d')
    ctx.save()
    world(ctx, { x, z, w: size, h: size, scale: size / meters })
    atlas().draw(ctx, false)
    drawFeatures(ctx, x, z, meters * 0.5 + 16, size / meters)
    drawRoads(ctx, roadsNear(x, z, meters * 0.5 + 16), size / meters, true)
    ctx.restore()
  }
  c.save()
  world(c, v)
  c.drawImage(local.patch, local.x - meters / 2, local.z - meters / 2, meters, meters)
  c.restore()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  drawRoute(c, g, v)
  const marked = []
  for (const m of markers(g, false)) {
    const a = project(v, m.p)
    const r = m.kind === 'job' ? 21 : m.kind === 'goal' ? 20 : m.kind === 'taxi' ? 14.4 : 17
    const dx = a.x - w * 0.5,
      dy = a.y - h * 0.5,
      d = Math.hypot(dx, dy)
    if (m.kind === 'goal') {
      const f = (w * 0.5 - 30) / Math.max(d, 1)
      if (f < 1) {
        a.x = w * 0.5 + dx * f
        a.y = h * 0.5 + dy * f
      }
    } else {
      if (d > w * 0.5 + 6 || d < r + 19) continue
      if (marked.some((p) => Math.hypot(p.x - a.x, p.y - a.y) < p.r + r + 1)) continue
    }
    const icon = { ...m, ...a, r }
    marked.push(icon)
    pin(c, icon)
  }
  player(c, g, v)
}

const primaryNames = new Set([
  'Presidio',
  'Outer Richmond',
  'Mission',
  'Golden Gate Park',
  'North Beach',
  'Chinatown',
  'Financial District/South Beach',
  'Sunset/Parkside',
  'Twin Peaks',
  'South of Market',
  'Bayview Hunters Point',
  'Castro/Upper Market',
  'Pacific Heights',
  'Treasure Island',
  'Excelsior',
  'Lakeshore',
  'Marina',
])
const cityNames = [
  [1590, -6290, 'ALCATRAZ'],
  [-4290, -7730, 'MARIN HEADLANDS'],
  [-7940, 630, 'PACIFIC OCEAN'],
  [6680, 178, 'SAN FRANCISCO BAY'],
  [-3310, -6100, 'GOLDEN GATE'],
  [5720, -3880, 'BAY BRIDGE'],
]
const landmarks = [
  ['Transamerica Pyramid', -122.40278, 37.79518],
  ['Salesforce Tower', -122.39696, 37.78985],
  ['Coit Tower', -122.40582, 37.8024],
  ['City Hall', -122.41926, 37.77928],
  ['Ferry Building', -122.39329, 37.79555],
  ['Palace of Fine Arts', -122.44841, 37.80295],
  ['Oracle Park', -122.38925, 37.77858],
  ['Sutro Tower', -122.45284, 37.75522],
  ['Dutch Windmill', -122.5094, 37.77043],
  ['Dragon Gate', -122.405576, 37.790696],
  ['Sing Chong Building', -122.40615, 37.79259],
  ['Sing Fat Building', -122.40612, 37.79229],
].map(([name, lon, lat]) => ({ ...geo(lon, lat), name }))
function drawLabels(c, v, pins, visible, trails, sites) {
  const occupied = pins.map(({ x, y, r }) => [x - r - 3, y - r - 3, x + r + 3, y + r + 3])
  const playerPos = project(v, v.g.p)
  occupied.push([playerPos.x - 10, playerPos.y - 13, playerPos.x + 10, playerPos.y + 11], ...v.blocked)
  const ok = (x, y, w, h) => {
    const u = x - w / 2,
      t = y - h / 2,
      l = x + w / 2,
      b = y + h / 2
    if (u < 7 || t < 9 || l > v.w - 7 || b > v.h - 30) return false
    if (occupied.some(([i, j, k, m]) => u < k && l > i && t < m && b > j)) return false
    occupied.push([u, t, l, b])
    return true
  }
  const labels = cityNames.slice()
  const used = new Set()
  if (v.scale > 0.06) {
    labels.push([4500, 715, 'DOGPATCH'])
    used.add('Dogpatch')
  }
  for (const d of neighborhoods) {
    if (d.r - d.l < 453 || d.b - d.t < 370 || used.has(d.name)) continue
    if (v.scale < 0.067 && !primaryNames.has(d.name)) continue
    if (v.scale < 0.024 && (d.b - d.t) * (d.r - d.l) < 6200000) continue
    used.add(d.name)
    const short = d.name === 'South of Market' ? 'SoMa' : d.name.split('/')[0]
    labels.push([d.x, d.z, short.toUpperCase()])
  }
  const size = clamp(v.h * 0.0196, 10.5, 14.8)
  c.font = '700 ' + size + 'px ' + fonts
  c.lineJoin = 'round'
  for (const [x, z, name] of labels) {
    const pt = project(v, { x, z }),
      width = c.measureText(name).width
    for (const offset of [0, -22, 22, 34, -34]) {
      if (!ok(pt.x, pt.y + offset, width + 9, size + 2)) continue
      c.lineWidth = 3.13
      c.strokeStyle = '#142435d6'
      c.strokeText(name, pt.x, pt.y + offset)
      c.fillStyle = /OCEAN$|SAN FRANCISCO BAY/.test(name) ? '#a9e9f6' : '#fff8e6'
      c.fillText(name, pt.x, pt.y + offset)
      break
    }
  }
  if (v.scale > 0.105) {
    c.font = '700 13px ' + fonts
    for (const p of v.scale > 0.38 ? landmarks.concat(dpPlaces) : landmarks) {
      const { x, y } = project(v, p)
      const width = c.measureText(p.name).width
      const offset = [-14, 14, -29, 29].find((d) => ok(x, y + d, width + 10, 16))
      if (offset === undefined) continue
      used.add(p.name)
      c.lineWidth = 3.26
      c.strokeStyle = ink
      c.strokeText(p.name, x, y + offset)
      c.fillStyle = '#ffe395'
      c.fillText(p.name, x, y + offset)
      if (ok(x, y, 9, 9)) circle(c, x, y, 3.2, gold)
    }
    c.font = '700 12.4px ' + fonts
    for (const f of namedFeatures) {
      if (f.span * v.scale < 31 || used.has(f.name)) continue
      const { x, y } = project(v, f)
      if (x <= 0 || x >= v.w || y <= 0 || y >= v.h) continue
      const width = c.measureText(f.name).width
      if (width > Math.max(60, f.span * v.scale * 1.61)) continue
      const offset = [0, -17, 17, -32, 32].find((d) => ok(x, y + d, width + 9, 15))
      if (offset === undefined) continue
      used.add(f.name)
      c.lineWidth = 3
      c.strokeStyle = '#122439'
      c.strokeText(f.name, x, y + offset)
      c.fillStyle =
        f.kind === 'park' ? '#bdefc3' : f.kind === 'water' || f.kind === 'marina' ? '#bfeafc' : '#ffefc9'
      c.fillText(f.name, x, y + offset)
    }
  }
  if (!visible || v.scale < 0.37) return
  // Only label sufficiently long segments. Orient names along the actual road
  // and avoid covering destination icons or neighborhood names.
  c.font = '600 12px ' + fonts
  const named = used
  visible.sort((a, b) => category(b) - category(a) || b.len - a.len)
  for (const e of visible) {
    if (!e.name || named.has(e.name) || e.len * v.scale < 47) continue
    const width = c.measureText(e.name).width
    if (width > e.len * v.scale * 1.33) continue
    const a = project(v, { x: (e.p.x + e.q.x) / 2, z: (e.p.z + e.q.z) / 2 })
    const w = width * Math.abs(e.dx),
      h = width * Math.abs(e.dz)
    if (!ok(a.x, a.y, w + 24, h + 22)) continue
    named.add(e.name)
    c.save()
    c.translate(a.x, a.y)
    c.rotate(Math.atan2(e.dz, e.dx) + (e.dx < 0 ? Math.PI : 0))
    c.lineWidth = 2.66
    c.strokeStyle = ink
    c.strokeText(e.name, 0, 0)
    c.fillStyle = '#ebe8df'
    c.fillText(e.name, 0, 0)
    c.restore()
  }
  // Place names only on footprints that are large enough to read at
  // this scale. Street text and navigation pins always take precedence.
  if (sites?.length) {
    c.font = '600 12px ' + fonts
    for (const b of sites) {
      if (named.has(b.name)) continue
      const a = project(v, b),
        width = c.measureText(b.name).width
      if (width > Math.max(b.w, b.d) * v.scale * 2.3 || !ok(a.x, a.y, width + 9, 17)) continue
      named.add(b.name)
      c.lineWidth = 3
      c.strokeStyle = ink
      c.strokeText(b.name, a.x, a.y)
      c.fillStyle = b.special ? '#ffe395' : '#f3f6fb'
      c.fillText(b.name, a.x, a.y)
    }
  }
  if (!trails) return
  c.font = '600 11.5px ' + fonts
  for (const a of trails) {
    if (named.has(a.name)) continue
    const width = c.measureText(a.name).width
    if (width > a.span * v.scale * 1.28) continue
    const { x, y } = project(v, a)
    if (!ok(x, y, width * Math.abs(Math.cos(a.angle)) + 19, width * Math.abs(Math.sin(a.angle)) + 17))
      continue
    named.add(a.name)
    c.save()
    c.translate(x, y)
    c.rotate(a.angle)
    c.lineWidth = 2.8
    c.strokeStyle = ink
    c.strokeText(a.name, 0, 0)
    c.fillStyle = a.kind === 'cycleway' ? '#93f8de' : '#ffebc9'
    c.fillText(a.name, 0, 0)
    c.restore()
  }
}

function placePins(v) {
  const pins = []
  const here = project(v, v.g.p)
  const small = v.w < 484 || v.h < 400
  for (const m of markers(v.g, true)) {
    const pos = project(v, m.p)
    const r =
      (m.kind === 'job' ? 11 : m.kind === 'tape' ? 7.8 : m.kind === 'venue' ? 9 : 8.63) * (small ? 0.83 : 1)
    if (pos.x < -r || pos.x > v.w + r || pos.y < -r || pos.y > v.h + r) continue
    let { x, y } = pos
    // At city scale two destinations may be only a few pixels apart. Offset
    // the pin until it has its own hit target, retaining its true GPS point.
    for (let k = 0; k < 48; k++) {
      if (
        Math.hypot(x - here.x, y - here.y) > 12 + r &&
        x >= r + 2 &&
        x <= v.w - r - 2 &&
        y >= r + 2 &&
        y <= v.h - r - 2 &&
        v.blocked.every(([l, t, b, u]) => x + r < l || x - r > b || y + r < t || y - r > u) &&
        pins.every((p) => Math.hypot(x - p.x, y - p.y) > p.r + r + 3.2)
      )
        break
      const radius = (1 + Math.floor(k / 8)) * (r + 10.2)
      x = pos.x + radius * Math.cos(Math.PI * k * 0.25)
      y = pos.y + radius * Math.sin(Math.PI * k * 0.25)
    }
    pins.push({ ...m, x, y, r, anchor: pos })
  }
  return pins
}
function controls(c, v) {
  const x = 29
  v.buttons = [
    { y: 29, icon: '+', label: 'Zoom in', click: () => zoomAt(v, v.zoom * 1.57) },
    { y: 62, icon: '−', label: 'Zoom out', click: () => zoomAt(v, v.zoom / 1.57) },
    { y: 95, icon: 'fit', label: 'Fit San Francisco', click: () => fit(v) },
    { y: 128, icon: 'center', label: 'Find me', click: () => locate(v) },
  ]
  rect(c, 12, 12, 34, 133, 8, '#0e1a2aee')
  if (v.compass) {
    const cx = v.w - 29
    circle(c, cx, 30, 17, '#122235ea', ink, 0)
    text(c, 'N', cx, 22, 10.4, '#fff', 800)
    c.beginPath()
    c.moveTo(cx, 27.5)
    c.lineTo(cx + 5.3, 40.45)
    c.lineTo(cx, 37.76)
    c.lineTo(cx - 5.3, 40.45)
    c.fillStyle = cyan
    c.fill()
  }
  for (const b of v.buttons) {
    const y = b.y
    if (b.icon === 'fit') {
      c.beginPath()
      for (const i of [-1, 1])
        for (const j of [-1, 1]) {
          c.moveTo(x + i * 2.51, y + j * 6.88)
          c.lineTo(x + i * 6.88, y + j * 6.88)
          c.lineTo(x + i * 6.88, y + j * 2.51)
        }
      stroke(c, '#f4f5e9', 1.89)
    } else if (b.icon === 'center') {
      circle(c, x, y, 7.21, ink, cyan, 1.71)
      circle(c, x, y, 2.59, cyan, cyan, 0)
    } else text(c, b.icon, x, y, 23, '#fff', 600)
    if (b !== v.buttons.at(-1)) {
      c.fillStyle = '#ffffff1d'
      c.fillRect(x - 11, y + 16, 22, 1)
    }
  }
  if (v.w > 520 && v.h > 300) {
    const length = scaleBands.filter((d) => d * v.scale < 101).at(-1) || 25
    const width = length * v.scale,
      x = v.w - width - 20,
      y = v.h - 21
    c.beginPath()
    c.moveTo(x, y - 4)
    c.lineTo(x, y)
    c.lineTo(x + width, y)
    c.lineTo(x + width, y - 4)
    stroke(c, ink, 4)
    stroke(c, '#fffae9', 1.89)
    c.font = '700 12px ' + fonts
    c.strokeStyle = ink
    c.lineWidth = 2.88
    const label = length >= 1000 ? length / 1000 + ' km' : length + ' m'
    c.strokeText(label, x + width / 2, y - 11)
    c.fillStyle = '#fffae9'
    c.fillText(label, x + width / 2, y - 11)
  }
}

const mapStates = new WeakMap()
function paint(v) {
  const { w, h, x, z, scale, ratio, g } = v
  const c = v.frame.getContext('2d')
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.save()
  world(c, v)
  const detail = scale > 0.204
  prepareFeatures()
  atlas().draw(c, !detail)
  let visible, trails, sites
  if (detail) {
    const r = (Math.max(w, h) * 0.5) / scale + 36
    visible = roadsNear(x, z, r)
    drawFeatures(c, x, z, r, scale)
    sites = outlines(c, v)
    trails = drawWalks(c, x, z, r, scale)
    drawRoads(c, visible, scale)
  }
  c.restore()
  drawRoute(c, g, v)
  v.pins = placePins(v)
  drawLabels(c, v, v.pins, visible, trails, sites)
  for (const p of v.pins) {
    const { anchor, x, y } = p
    if (anchor.x !== x || anchor.y !== y) {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(anchor.x, anchor.y)
      stroke(c, '#142139bd', 2.7)
      stroke(c, p.color, 1.05)
    }
  }
  for (const p of v.pins) pin(c, p)
  player(c, g, v)
  controls(c, v)
  const hint = streetDetail(v)
    ? (v.touch ? 'Hold a building for details' : 'Hover a building for details') +
      (g.action ? '' : v.touch ? '  ·  Tap for GPS' : '  ·  Click for GPS')
    : v.hint
  if (v.tip && v.tip.textContent !== hint) v.tip.textContent = hint
  overlay(v, v.hover)
}
function repaint(v) {
  if (v.pending) return
  v.pending = requestAnimationFrame(() => {
    v.pending = 0
    if (v.g.pause === 'map') paint(v)
  })
}
function fit(v) {
  v.hover = null
  v.focused = null
  v.x = 230
  v.z = -648
  v.zoom = 1
  v.scale = Math.min((v.w - 44) / 14610, (v.h - 60) / 15300)
  v.base = v.scale
  repaint(v)
}
function locate(v) {
  v.hover = null
  v.focused = null
  v.x = v.g.p.x
  v.z = v.g.p.z
  v.zoom = Math.max(v.zoom, Math.min(v.w, v.h) / (1024 * v.base))
  v.scale = v.zoom * v.base
  repaint(v)
}
function pan(v, x, z) {
  v.hover = null
  v.focused = null
  v.x = clamp(x, -7300, 7850)
  v.z = clamp(z, -8340, 6710)
  repaint(v)
}
function zoomAt(v, zoom, p = { x: v.w * 0.5, y: v.h * 0.5 }) {
  const before = unproject(v, p)
  v.zoom = clamp(zoom, 1, Math.max(22, 3.2 / v.base))
  v.scale = v.zoom * v.base
  const after = unproject(v, p)
  pan(v, v.x + before.x - after.x, v.z + before.z - after.z)
}
function hit(v, p) {
  const b = Math.abs(p.x - 29) <= 17 && v.buttons.find((b) => Math.abs(b.y - p.y) < 16.9)
  if (b) return b
  let best = null,
    distance = Infinity
  for (const m of v.pins) {
    const d = Math.hypot(m.x - p.x, m.y - p.y)
    if (d < m.r + 5.33 && d < distance) {
      best = m
      distance = d
    }
  }
  return best
}
function overlay(v, p) {
  v.hover = p
  v.card = null
  v.canvas.removeAttribute('aria-description')
  const c = v.canvas.getContext('2d')
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.drawImage(v.frame, 0, 0)
  if (!p && v.focused) {
    const { target, building } = v.focused
    const at = project(v, target)
    if (building) return inspect(c, v, { ...at, top: v.focused.top }, building)
    c.setTransform(v.ratio, 0, 0, v.ratio, 0, 0)
    circle(c, at.x, at.y, 10, '#ffd05a44', gold, 2.5)
    circle(c, at.x, at.y, 4, gold)
  }
  if (!p) return
  const h = hit(v, p)
  v.canvas.style.cursor = h ? 'pointer' : 'crosshair'
  let label,
    color = '#fff',
    x = p.x,
    y = p.y
  if (h?.click) label = h.label
  else if (h) {
    const info = h.kind === 'venue' ? 'Visit' : h.kind === 'travel' ? 'Travel' : 'GPS'
    const prefix = v.g.action || h.kind === 'goal' ? '' : info + '   /   '
    label = prefix + h.title
    color = h.color
    x = h.x
    y = h.y
  } else if (v.scale > 0.16) {
    const pos = unproject(v, p)
    const b = buildingAt(v, pos)
    if (b) return inspect(c, v, p, b)
    if (v.g.action) return
    // Do not attempt a city-wide nearest-road lookup on ocean mouse moves.
    if (!roadsNear(pos.x, pos.z, 46).length) return
    const at = snap(pos)
    if (at.d < Math.max(13, 9 / v.scale)) label = at.road.name
  }
  if (!label) return
  c.setTransform(v.ratio, 0, 0, v.ratio, 0, 0)
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.font = '700 14px ' + fonts
  const width = Math.min(v.w - 12, c.measureText(label).width + 24)
  x = clamp(x, width * 0.5 + 5, v.w - width * 0.5 - 5)
  y = y < 45 ? y + 33 : y - 34
  rect(c, x - width * 0.5, y - 14, width, 28, 6, '#101d30f7')
  c.fillStyle = color
  c.fillText(label, x, y, width - 13)
}
function select(v, p) {
  const g = v.g
  const m = hit(v, p)
  if (m?.click) return m.click()
  const card = v.card
  if (card && p.x >= card.x && p.x <= card.x + card.w && p.y >= card.y && p.y <= card.y + card.h) {
    v.focused = null
    overlay(v)
    return
  }
  if (g.action) return
  if (m?.kind === 'venue') return g.toVenue(m.p)
  if (m?.kind === 'travel') return g.travel(m.p)
  const spot = m?.p || unproject(v, p)
  g.waypoint = m?.kind === 'job' ? spot : snap(spot)
  g.pause = ''
  if (g.inside) g.leave()
  const name = m?.title || g.waypoint.road?.name
  g.notify(name ? 'GPS  /  ' + name : 'Waypoint set')
}

// Search previews keep the original geometry. A GPS or travel action still
// targets the connected street network, not the middle of the building.
export function focusPlace(canvas, target, building) {
  const v = mapStates.get(canvas)
  if (!v || v.g.pause !== 'map') return
  canvas.focus({ preventScroll: true })
  canvas.removeAttribute('aria-description')
  const { scale, offset, top } = building
    ? recordLayout(v, building)
    : { scale: clamp(Math.min(v.w, v.h) / 460, 0.7, 2.2), offset: 0 }
  v.scale = scale
  v.zoom = v.scale / v.base
  const anchor = building || target
  pan(v, anchor.x, anchor.z - offset / v.scale)
  v.focused = { target: anchor, building, top }
}
function bindMap(canvas, g) {
  const v = { canvas, g, frame: layer(1), full: true, pointers: new Map() }
  mapStates.set(canvas, v)
  const credits = document.createElement('span')
  credits.style.cssText =
    'position:absolute;left:0;bottom:0;padding:0 8px;font:10px/13px Arial,sans-serif;color:#edfbff;background:#101e31df;pointer-events:auto'
  const credit = document.createElement('a')
  credit.textContent = '© OpenStreetMap contributors'
  credit.href = 'https://www.openstreetmap.org/copyright'
  credit.target = '_blank'
  credit.rel = 'noopener noreferrer'
  credit.style.color = 'inherit'
  credits.append(credit)
  canvas.parentElement.appendChild(credits)
  canvas.tabIndex = 0
  canvas.setAttribute(
    'aria-label',
    'Street map. Drag to pan. Use plus and minus to zoom, 0 to fit, and Home to center on you. Zoom in and hover or hold a building for details. Press P to see the building in 3D.',
  )
  canvas.setAttribute('aria-keyshortcuts', 'P')
  canvas.style.touchAction = 'none'
  document.addEventListener('keydown', (e) => {
    if (v.g.pause !== 'map' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return
    if (e.target.isContentEditable || e.target.closest?.('input,textarea,select')) return
    if (e.code === 'KeyP' && v.card?.building && !g.inside) {
      e.preventDefault()
      e.stopPropagation()
      g.inspect(v.card.building, v.card.title)
    }
  })
  function local(e) {
    const r = canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  function gesture() {
    const [a, b] = v.pointers.values()
    if (!b) return { x: a.x, y: a.y, span: 1 }
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1)
      zoomAt(v, v.zoom * Math.exp(clamp(-delta * 0.00273, -0.671, 0.671)), local(e))
    },
    { passive: false },
  )
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    const p = local(e)
    v.pointers.set(e.pointerId, p)
    v.drag = v.pointers.size > 1
    v.last = gesture()
    canvas.style.cursor = 'grabbing'
    clearTimeout(v.hold)
    if (!v.drag && streetDetail(v) && !hit(v, p)) {
      v.hold = setTimeout(() => {
        if (v.g.pause !== 'map' || v.drag || !buildingAt(v, unproject(v, p))) return
        v.drag = true
        overlay(v, p)
      }, 400)
    }
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointermove = (e) => {
    const p = local(e)
    if (!v.pointers.has(e.pointerId)) {
      if (!v.pointers.size && !v.pending) overlay(v, p)
      return
    }
    v.pointers.set(e.pointerId, p)
    const a = v.last,
      b = gesture()
    if (!v.drag && Math.hypot(b.x - a.x, b.y - a.y) < 4.25) return
    clearTimeout(v.hold)
    v.drag = true
    if (v.pointers.size > 1) zoomAt(v, (v.zoom * b.span) / a.span, a)
    pan(v, v.x + (a.x - b.x) / v.scale, v.z + (a.y - b.y) / v.scale)
    v.last = b
  }
  function release(e, cancelled) {
    if (!v.pointers.delete(e.pointerId)) return
    clearTimeout(v.hold)
    if (v.pointers.size) v.last = gesture()
    else {
      canvas.style.cursor = 'crosshair'
      if (!v.drag && !cancelled) select(v, local(e))
    }
  }
  canvas.onpointerup = (e) => release(e, false)
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => release(e, true)
  canvas.onpointerleave = (e) => {
    if (!v.pointers.size && e.pointerType === 'mouse') overlay(v)
  }
  canvas.onkeydown = (e) => {
    const keys = {
      '+': () => zoomAt(v, v.zoom * 1.57),
      '=': () => zoomAt(v, v.zoom * 1.57),
      '-': () => zoomAt(v, v.zoom / 1.57),
      0: () => fit(v),
      Home: () => locate(v),
      ArrowLeft: () => pan(v, v.x - 90 / v.scale, v.z),
      ArrowRight: () => pan(v, v.x + 90 / v.scale, v.z),
      ArrowUp: () => pan(v, v.x, v.z - 90 / v.scale),
      ArrowDown: () => pan(v, v.x, v.z + 90 / v.scale),
    }
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault()
      e.stopPropagation()
      keys[e.key]()
    }
  }
  return v
}

export function renderMap(canvas, g, full) {
  if (!full) return radar(canvas, g)
  const v = mapStates.get(canvas) || bindMap(canvas, g)
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  v.g = g
  v.w = w
  v.h = h
  v.tip = canvas.parentElement.querySelector('#mapTip')
  v.hint = v.tip?.textContent
  v.touch = window.matchMedia('(pointer: coarse)').matches
  clearTimeout(v.hold)
  const frame = canvas.getBoundingClientRect()
  v.blocked = [[0, 0, 54, 152]]
  v.compass = w > 410
  v.cardTop = 55
  for (const sel of ['#lookup', '#mapTip', 'a']) {
    const el = canvas.parentElement.querySelector(sel)
    if (!el) continue
    const box = el.getBoundingClientRect()
    if (!box.width || !box.height) continue
    const right = box.right - frame.left
    if (sel === '#lookup') {
      if (right > w - 54) v.compass = false
      v.cardTop = Math.max(v.cardTop, box.bottom - frame.top + 8)
    }
    v.blocked.push([
      box.left - frame.left - 3,
      box.top - frame.top - 3,
      right + 3,
      box.bottom - frame.top + 3,
    ])
  }
  if (v.compass) v.blocked.push([w - 51, 9, w - 8, 51])
  v.ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
  canvas.width = v.frame.width = Math.round(w * v.ratio)
  canvas.height = v.frame.height = Math.round(h * v.ratio)
  v.pointers.clear()
  fit(v)
  cancelAnimationFrame(v.pending)
  v.pending = 0
  paint(v)
}
