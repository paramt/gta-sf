import { parks, B, dist, coast, LEFT, RIGHT, NORTH, SOUTH, point } from './city.js'
import { missions, tapes, route, snap } from './routes.js'

const water = '#4aafc4',
  land = '#475362',
  street = '#d2d2c8',
  dark = '#122239',
  gold = '#ffd05a',
  cyan = '#51e5fc'
const districts = [
  [-465, -237, 'PRESIDIO'],
  [-226, -296, 'FISHERMAN’S WHARF'],
  [-50, -131, 'RUSSIAN HILL'],
  [260, -170, 'NORTH BEACH'],
  [338, 37, 'DOWNTOWN'],
  [-160, 56, 'PACIFIC HEIGHTS'],
  [-399, 235, 'GOLDEN GATE PARK'],
  [276, 346, 'SOMA'],
  [-140, 470, 'TWIN PEAKS'],
  [200, 580, 'MISSION'],
  [-411, 533, 'SUNSET'],
  [407, -741, 'MARIN'],
  [-74, -560, 'GOLDEN GATE'],
]
function path(ctx, points) {
  ctx.beginPath()
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)))
}
function stroke(ctx, color, w) {
  ctx.lineWidth = w
  ctx.strokeStyle = color
  ctx.stroke()
}
function icon(ctx, x, y, r, fill, text, font = 1.24) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  stroke(ctx, dark, r * 0.14)
  ctx.fillStyle = dark
  ctx.font = 'bold ' + r * font + 'px Barlow, sans-serif'
  ctx.fillText(text, x, y)
}
function streets(ctx, full) {
  ctx.fillStyle = land
  ctx.fillRect(-602, -349, 1204, 1035)
  ctx.fillStyle = '#779b73'
  for (const [i, j] of parks) ctx.fillRect(i * B + 6, j * B + 6, 72, 72)
  ctx.fillStyle = '#dfc699'
  ctx.fillRect(-627, -345, 25, 1029)
  ctx.beginPath()
  ctx.ellipse(139, -456, 55, 23, 0, 0, 7)
  ctx.fillStyle = '#80a180'
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(-468, -438, 77, 97, 0.15, 0, 7)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(490, -785, 170, 127, -0.1, 0, 7)
  ctx.fill()
  path(ctx, coast)
  stroke(ctx, land, 26)
  ctx.beginPath()
  for (let i = LEFT; i <= RIGHT; i++) {
    ctx.moveTo(i * B, NORTH * B)
    ctx.lineTo(i * B, SOUTH * B)
  }
  for (let j = NORTH; j <= SOUTH; j++) {
    ctx.moveTo(LEFT * B, j * B)
    ctx.lineTo(RIGHT * B, j * B)
  }
  ctx.moveTo(-420, -336)
  coast.forEach((p) => ctx.lineTo(p.x, p.z))
  ctx.lineTo(504, -336)
  stroke(ctx, '#202e3e', full ? 12 : 18)
  stroke(ctx, street, full ? 8 : 14)
  if (!full) {
    ctx.lineWidth = 1
    ctx.strokeStyle = '#ffffff38'
    ctx.stroke()
    ctx.beginPath()
    for (let i = LEFT; i < RIGHT; i++)
      for (let j = NORTH; j < SOUTH; j++) {
        if (parks.some(([x, z]) => i === x && z === j)) continue
        ctx.moveTo(i * B + 42, j * B + 9)
        ctx.lineTo(i * B + 42, j * B + 75)
        ctx.moveTo(i * B + 9, j * B + 42)
        ctx.lineTo(i * B + 75, j * B + 42)
      }
    stroke(ctx, '#667181', 3)
  }
}
export function renderMap(canvas, g, full) {
  const ctx = canvas.getContext('2d'),
    p = g.p,
    yaw = full ? 0 : g.viewYaw
  if (full) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    canvas.width = Math.round(w * 2)
    canvas.height = Math.round(h * 2)
  }
  const w = canvas.width,
    h = canvas.height
  const s = full ? Math.min(w / 1390, h / 1660) : w / (396 + Math.abs(p.v) * 1.9)
  const cx = full ? 0 : p.x,
    cz = full ? -65 : p.z
  ctx.fillStyle = full ? '#30778a' : water
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.translate(w * 0.5, h * 0.5)
  ctx.scale(s, s)
  ctx.rotate(yaw)
  ctx.translate(-cx, -cz)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  streets(ctx, full)
  if (full) {
    ctx.fillStyle = '#fffcf1'
    ctx.shadowColor = '#14213b'
    ctx.shadowBlur = 7
    ctx.shadowOffsetY = 2
    ctx.font = '700 22px "Barlow Condensed"'
    for (const [x, z, name] of districts) ctx.fillText(name, x, z)
    ctx.shadowBlur = ctx.shadowOffsetY = 0
  }
  if (g.target) {
    const future = g.action?.legs?.slice(g.stage)
    if (future?.length) {
      ctx.setLineDash([10, 9])
      path(ctx, future.flat())
      stroke(ctx, '#b97222', full ? 10 : 9)
      stroke(ctx, gold, full ? 7 : 6)
      ctx.setLineDash([])
    }
    path(ctx, route(p, g.target))
    stroke(ctx, dark, full ? 14 : 12)
    stroke(ctx, g.action ? gold : cyan, full ? 10 : 9)
    icon(ctx, g.target.x, g.target.z, full ? 19 : 11, g.action ? gold : cyan, '•')
  }
  missions.forEach((m, i) => {
    if (!full && (dist(p, m) < 28 || g.action)) return
    ctx.save()
    ctx.translate(m.x, m.z)
    ctx.rotate(-yaw)
    icon(ctx, 0, 0, full ? 22 : 18, g.profile.best[m.name] ? '#7cffaa' : gold, String(i + 1))
    ctx.restore()
  })
  for (const [i, t] of tapes.entries()) {
    if (!g.profile.found.includes(i)) {
      ctx.save()
      ctx.translate(t.x, t.z)
      ctx.rotate(-yaw)
      icon(ctx, 0, 0, full ? 14 : 12, '#ff9ed2', '♫', 1.22)
      ctx.restore()
    }
  }
  if (g.walking) icon(ctx, g.car.x, g.car.z, full ? 17 : 13, '#ff7452', 'C')
  if (!full)
    for (const c of g.actors.cars) {
      if (c.model !== 'taxi' || c === g.p || dist(p, c) > 240) continue
      ctx.save()
      ctx.translate(c.x, c.z)
      ctx.rotate(-yaw)
      icon(ctx, 0, 0, 11, gold, 'T')
      ctx.restore()
    }
  for (const c of g.actors.patrol)
    icon(ctx, c.x, c.z, full ? 16 : 10, Math.sin(g.t * 13) > 0 ? '#ff5c6b' : '#78aaff', '')
  ctx.translate(p.x, p.z)
  ctx.rotate(-(full ? p.yaw : yaw))
  ctx.scale(full ? 1.53 : 1.32, full ? 1.53 : 1.32)
  ctx.beginPath()
  ctx.moveTo(0, -19)
  ctx.lineTo(13, 13)
  ctx.lineTo(0, 8)
  ctx.lineTo(-13, 13)
  ctx.closePath()
  stroke(ctx, dark, 8)
  stroke(ctx, '#fff', 4)
  ctx.fillStyle = '#4bdeff'
  ctx.fill()
  ctx.restore()
  if (full) {
    canvas.onclick = (e) => {
      const r = canvas.getBoundingClientRect()
      const loc = point(
        cx + (((e.clientX - r.left) / r.width - 0.5) * w) / s,
        cz + (((e.clientY - r.top) / r.height - 0.5) * h) / s,
      )
      if (g.action) return
      const m = missions.find((m) => dist(m, loc) < 34)
      g.waypoint = m || snap(loc)
      g.pause = ''
      g.notify(m ? 'GPS  /  ' + m.name : 'Waypoint set')
    }
  }
}
