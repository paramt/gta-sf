import { clamp, ground, heightAt, sidewalkRise, roadDist, deckBelow } from './city.js'
import { contactVector } from './districts.js'
export const damping = (a, b, k, dt) => b + (a - b) * Math.exp(-dt * k)
export const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
export const heading = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
export function orientation(p, span = 1.44) {
  const { x, z, yaw } = p,
    c = Math.cos(yaw),
    s = Math.sin(yaw)
  const front = heightAt(x - s * span, z - c * span, p.y),
    back = heightAt(x + s * span, z + c * span, p.y)
  const l = heightAt(x - c * 0.8, z + s * 0.8, p.y),
    r = heightAt(x + c * 0.8, z - s * 0.8, p.y)
  return { pitch: Math.atan((front - back) / (span * 2)), roll: Math.atan((r - l) / 1.6) }
}
export function confine(p, blocks, radius) {
  let x = p.x,
    z = p.z
  const span = deckBelow(x, z, p.y)
  if (span && span.surface > ground(x, z) + 1.3 && span.road.len > 7) {
    const edge = span.road.width * 0.5 + 0.41 - radius
    const shift = clamp(span.side, -edge, edge) - span.side
    x -= span.road.dz * shift
    z += span.road.dx * shift
  } else {
    x = clamp(x, -7050, 7520)
    z = clamp(z, -8270, 6330)
    const h = heightAt(x, z, p.y)
    if (h < 0.64) {
      const dx = ground(x + 2, z) - ground(x - 2, z),
        dz = ground(x, z + 2) - ground(x, z - 2)
      const n = Math.max(0.00001, Math.hypot(dx, dz))
      const back = clamp(((0.64 - h) * 4) / n, 0.08, 1.4)
      x += (back * dx) / n
      z += (back * dz) / n
    }
    const list = blocks(x, z)
    if (list && roadDist(x, z) > -radius - 0.35)
      for (const b of list) {
        const shift = contactVector(b, x, z, radius)
        if (shift) {
          x += shift.x
          z += shift.z
        }
      }
  }
  const impact = Math.hypot(x - p.x, z - p.z)
  p.x = x
  p.z = z
  return impact
}
export function reset(p, x, z, angle) {
  Object.assign(p, {
    x,
    z,
    y: heightAt(x, z),
    yaw: angle,
    v: 0,
    steer: 0,
    drift: 0,
    vy: 0,
    air: 0,
    brake: false,
    skid: false,
  })
  Object.assign(p, orientation(p))
}
export function drive(p, keys, dt, blocks, crash) {
  const gas = +keys.up,
    reverse = +keys.down,
    turn = +keys.left - keys.right
  const abs = Math.abs(p.v),
    hand = keys.space && abs > 3
  p.brake = hand || (reverse && p.v > 0)
  p.steer = damping(p.steer, turn, turn ? 8 : 12, dt)
  const engine = p.model === 'hero' ? (p.turbo ? 1.46 : 1.11) : p.model === 'van' ? 0.8 : 1
  let force = gas * (p.v < -0.4 ? 20 : 11.4 * engine) - reverse * (p.v > 0.4 ? (p.grip ? 29 : 22) : 7)
  if (!gas && !reverse) force = -Math.sign(p.v) * Math.min(2.25, abs / dt)
  force -= Math.sin(p.pitch) * 5.6 * Math.min(1, abs * 0.5)
  force -= p.v * abs * 0.0044
  if (hand) force -= Math.sign(p.v) * (turn ? 10 : 20)
  if (roadDist(p.x, p.z) > 1.15) force -= p.v * 0.57
  p.v = clamp(p.v + dt * force, -12, p.turbo ? 60 : 51)
  if (Math.abs(p.v) < 0.075 && !gas && !reverse) p.v = 0
  const speedFactor = Math.min(1, abs / 6.5)
  const omega =
    p.steer *
    speedFactor *
    (2.18 - 0.024 * Math.min(39, abs)) *
    (hand ? 1.54 : p.grip ? 1.14 : 1) *
    Math.sign(p.v)
  const airborne = p.air > 0.15
  p.yaw += omega * dt * (airborne ? 0.25 : 1)
  p.drift = damping(p.drift, omega * (hand ? 0.26 : 0.048), hand ? 4.3 : 9, dt)
  p.skid = !airborne && abs > 8 && (hand || Math.abs(p.drift) > 0.22 || (p.brake && abs > 26))
  const prevY = p.y
  p.x -= Math.sin(p.yaw - p.drift) * p.v * dt
  p.z -= Math.cos(p.yaw - p.drift) * p.v * dt
  for (const sign of [1, -1]) {
    const offsetX = sign * Math.sin(p.yaw) * 1.26,
      offsetZ = sign * Math.cos(p.yaw) * 1.26
    p.x += offsetX
    p.z += offsetZ
    const hit = confine(p, blocks, 1)
    p.x -= offsetX
    p.z -= offsetZ
    if (hit > 0.0001) {
      const strike = Math.min(abs, hit / dt)
      if (strike > 3) crash(strike)
      p.v *= strike > abs * 0.55 ? -0.24 : 0.92
    }
  }
  const floor = heightAt(p.x, p.z, p.y) + sidewalkRise(p.x, p.z, 1.2),
    tilt = orientation(p)
  p.vy -= 23 * dt
  p.y += p.vy * dt
  if (p.y <= floor + 0.018 || abs < 11) {
    if (airborne && p.vy < -5) crash(-p.vy * 0.52)
    p.y = floor
    p.vy = clamp((floor - prevY) / dt, -14, 14)
  }
  p.air = Math.max(0, p.y - floor)
  p.pitch = damping(p.pitch, airborne ? p.pitch - 0.06 : tilt.pitch, airborne ? 2 : 23, dt)
  p.roll = damping(p.roll, tilt.roll - omega * 0.022, 15, dt)
}
export function walk(p, keys, dt, blocks, dir) {
  const f = +keys.up - keys.down,
    r = +keys.right - keys.left
  const speed = keys.shift ? 8.4 : 4.3
  if (f || r) {
    const heading = dir + Math.atan2(-r, f)
    p.yaw += angleDelta(p.yaw, heading) * (1 - Math.exp(-16 * dt))
    p.v = damping(p.v, speed, 10, dt)
    p.x -= Math.sin(heading) * p.v * dt
    p.z -= Math.cos(heading) * p.v * dt
  } else p.v = damping(p.v, 0, 14, dt)
  confine(p, blocks, 0.38)
  if (keys.space && p.air === 0) p.vy = 6.4
  p.vy -= 16 * dt
  const floor = heightAt(p.x, p.z, p.y) + sidewalkRise(p.x, p.z)
  p.y = Math.max(floor, p.y + p.vy * dt)
  p.air = p.y - floor
  if (!p.air) p.vy = 0
}
export function carOverlap(a, b) {
  if (Math.abs(a.x - b.x) > 5 || Math.abs(a.z - b.z) > 5 || Math.abs(a.y - b.y) > 2.45) return
  let min = 2.01,
    coll
  for (const i of [-1.25, 0, 1.25])
    for (const j of [-1.25, 0, 1.25]) {
      const x = a.x - b.x + i * Math.sin(a.yaw) - j * Math.sin(b.yaw)
      const z = a.z - b.z + i * Math.cos(a.yaw) - j * Math.cos(b.yaw)
      const d = Math.hypot(x, z)
      if (d < min) {
        min = d
        coll = { x: x / (d || 1), z: z / (d || 1), depth: 2.01 - d }
      }
    }
  return coll
}
