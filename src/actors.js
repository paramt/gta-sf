import * as T from 'three'
import { assets, contact } from './visuals.js'
import { B, clamp, coast, dist, seedRandom, heightAt, point } from './city.js'
import { angleDelta, orientation, reset, carOverlap, heading, damping, confine } from './dynamics.js'

const random = seedRandom(178)
const pick = (items) => items[Math.floor(random() * items.length)]
const types = ['sedan', 'van', 'compact', 'taxi', 'sedan', 'compact']
export const carNames = {
  hero: 'Comet GT',
  sedan: 'Sierra',
  police: 'Patrol V8',
  van: 'Pacific Van',
  compact: 'Mini Sport',
  taxi: 'City Cab',
}
const fleetColors = {
  sedan: ['68aec1', '7f9bb6', 'b8453d', '28595a', '887087'],
  compact: ['ffcf85', 'bd5c43', 'a0bd73', 'e6dcc7', '82b9c4'],
  van: ['30a79b', 'c47059', '4f6997', 'dca849'],
}
const repaints = new Map()
function repaint(model, obj, id) {
  const palette = fleetColors[model]
  if (!palette || id % palette.length === 0) return
  const body = obj.getObjectByName('body'),
    key = model + (id % palette.length)
  if (!repaints.has(key)) {
    const geometry = body.geometry.clone(),
      colors = geometry.attributes.color
    const src = new T.Color(),
      dst = new T.Color('#' + palette[id % palette.length])
    for (let i = 0; i < colors.count; i++) {
      if (src.fromBufferAttribute(colors, i).getHexString() === palette[0])
        colors.setXYZ(i, dst.r, dst.g, dst.b)
    }
    repaints.set(key, geometry)
  }
  body.geometry = repaints.get(key)
}
const grab = (obj, name) => obj.getObjectByName(name)
export function makeCar(scene, model, x, z, yaw) {
  const obj = assets[model].clone()
  const wheels = ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'].map((n) => grab(obj, n))
  const brake = grab(obj, 'brake')
  const shadow = contact(2, model === 'compact' ? 4 : 4.9)
  obj.add(shadow)
  const red = grab(obj, 'lightRed'),
    blue = grab(obj, 'lightBlue')
  if (red) {
    red.material = red.material.clone()
    blue.material = blue.material.clone()
  }
  scene.add(obj)
  const car = { obj, model, wheels, shadow, brakeLamp: brake, red, blue, mode: 'park' }
  reset(car, x, z, yaw)
  return car
}
export function drawCar(p, dt, t) {
  const { obj, yaw, wheels, red, blue, brakeLamp: brake } = p
  obj.position.set(p.x, p.y + 0.026, p.z)
  obj.rotation.set(p.pitch, yaw, p.roll, 'YXZ')
  for (let i = 0; i < 4; i++) {
    const w = wheels[i]
    w.rotation.order = 'YXZ'
    w.rotation.x -= (p.v * dt) / 0.35
    w.rotation.y = i < 2 ? p.steer * 0.43 : 0
  }
  if (brake) brake.material.emissive.setHex(p.brake ? 0xff2519 : 0x390401)
  p.shadow.position.y = 0.033 - p.air
  if (red) {
    let flash = p.mode === 'police' || p.siren
    red.material.emissive.setHex(flash && Math.sin(t * 21) > 0 ? 0xff1319 : 0x200000)
    blue.material.emissive.setHex(flash && Math.sin(t * 21) < 0 ? 0x138aff : 0x000032)
  }
}
function person(scene, type) {
  const obj = assets[type].clone()
  const shadow = contact(0.94, 0.98)
  obj.add(shadow)
  scene.add(obj)
  const limbs = ['legL', 'legR', 'armL', 'armR'].map((id) => grab(obj, id))
  return { obj, limbs, phase: random() * 6, shadow, air: 0, yaw: 0, v: 0, vy: 0 }
}
export function drawPerson(p, dt) {
  const { obj, limbs } = p
  obj.position.set(p.x, p.y, p.z)
  obj.rotation.y = p.yaw
  p.phase += Math.min(16, Math.abs(p.v) * 3.55) * dt
  const swing = p.air > 0.1 ? 0.42 : Math.sin(p.phase) * Math.min(0.68, Math.abs(p.v) * 0.24)
  obj.position.y -= 0.82 * (1 - Math.cos(swing))
  limbs[0].rotation.x = limbs[3].rotation.x = swing
  limbs[1].rotation.x = limbs[2].rotation.x = -swing
  p.shadow.position.y = 0.05 - p.air + 0.82 * (1 - Math.cos(swing))
}
function newLoop(i, j, total, width, depth, offset) {
  const k = i + width,
    l = j + depth
  const pts = [
    point(i * B - offset, j * B - offset),
    point(k * B + offset, j * B - offset),
    point(k * B + offset, l * B + offset),
    point(i * B - offset, l * B + offset),
  ]
  if (offset > 0) pts.reverse()
  const curve = new T.CurvePath()
  const inset = offset === -10 || offset === -11 ? 1.3 : 8
  const toward = (a, b) =>
    new T.Vector2(a.x + ((b.x - a.x) * inset) / dist(a, b), a.z + ((b.z - a.z) * inset) / dist(a, b))
  pts.forEach((p, index) => {
    const next = pts[(index + 1) % 4],
      q = pts[(index + 2) % 4]
    curve.add(new T.LineCurve(toward(p, next), toward(next, p)))
    curve.add(new T.QuadraticBezierCurve(toward(next, p), new T.Vector2(next.x, next.z), toward(next, q)))
  })
  return { curve, len: curve.getLength(), travel: total * curve.getLength() }
}
// The coastal loop returns through Embarcadero and heads west along the waterfront.
function bayLoop(side, offset) {
  const curve = new T.CurvePath()
  const points = coast.map((p, i) => {
    const before = coast[Math.max(i - 1, 0)],
      after = coast[Math.min(i + 1, coast.length - 1)]
    const r = (side * 5.5) / dist(before, after)
    return new T.Vector2(p.x - r * (after.z - before.z), p.z + r * (after.x - before.x))
  })
  points.push(
    new T.Vector2(504 - 5.5 * side, -336 - 2 * side),
    new T.Vector2(-420 + 5.5 * side, -336 - 2 * side),
  )
  if (side === -1) points.reverse()
  for (let i = 0; i < points.length; i++)
    curve.add(new T.LineCurve(points[i], points[(i + 1) % points.length]))
  return { curve, len: curve.getLength(), travel: curve.getLength() * offset }
}
function trace(p, dt, sign = 1) {
  const l = p.loop
  l.travel = (l.travel + p.v * dt * sign + l.len) % l.len
  const t = l.travel / l.len
  const v = l.curve.getPoint(t),
    n = l.curve.getPoint((t + 0.45 / l.len) % 1)
  p.x = v.x
  p.z = v.y
  p.y = heightAt(p.x, p.z)
  p.yaw = Math.atan2((v.x - n.x) * sign, (v.y - n.y) * sign)
}
export function population(scene, blocks) {
  const cars = [],
    crowd = [],
    patrol = []
  const player = person(scene, 'player')
  player.obj.visible = false
  const addCar = (...args) => {
    const c = makeCar(scene, ...args)
    repaint(c.model, c.obj, cars.length)
    cars.push(c)
    return c
  }
  const hero = addCar('hero', 2, -97.5, 0)
  hero.mode = 'controlled'
  const parked = (i, z, s, type) => addCar(type, i * B + 6.35 * s, z, s === 1 ? 0 : Math.PI)
  parked(0, -131, -1, 'compact')
  parked(0, -146, 1, 'sedan')
  parked(0, -193, 1, 'van')
  parked(0, -222, -1, 'taxi')
  parked(0, -62, 1, 'compact')
  for (let k = 0; k < 110; k++) {
    const i = Math.floor(random() * 15) - 7,
      j = Math.floor(random() * 12) - 4
    if (i === 0 && j < 0) continue
    const z = j * B + 22 + random() * 41,
      s = random() < 0.5 ? 1 : -1
    if (!cars.some((c) => dist(c, { x: i * B + 6.3 * s, z }) < 6)) parked(i, z, s, pick(types))
  }
  for (let k = 0; k < 112; k++) {
    const w = 2 + Math.floor(random() * 3),
      h = 2 + Math.floor(random() * 3)
    const i = Math.floor(random() * (15 - w)) - 7,
      j = Math.floor(random() * (13 - h)) - 4
    const car = addCar(pick(types), 0, 0, 0)
    car.mode = 'traffic'
    car.speed = 8 + random() * 6
    car.loop = newLoop(i, j, random(), w, h, k % 2 === 0 ? 2 : -2)
    trace(car, 0)
  }
  for (let k = 0; k < 13; k++) {
    const car = addCar(types[k % types.length], 0, 0, 0)
    car.mode = 'traffic'
    car.speed = 16
    car.loop = bayLoop(k % 2 ? 1 : -1, k / 13)
    trace(car, 0)
  }
  const tram = assets.cableCar.clone()
  scene.add(tram)
  const cable = { obj: tram, x: -166, z: -50, yaw: 0, v: 5.1, dir: 1 }
  for (let k = 0; k < 82; k++) {
    const ped = person(scene, 'ped' + (1 + (k % 4)))
    ped.v = 1 + random() * 0.65
    ped.dir = k % 2 ? 1 : -1
    ped.loop = newLoop(
      Math.floor(random() * 6) - 3,
      Math.floor(random() * 5) - 4,
      random(),
      1,
      1,
      k % 2 ? -10 : -11,
    )
    trace(ped, 0)
    crowd.push(ped)
  }
  const gulls = Array.from({ length: 19 }, (_, i) => {
    const g = assets.gull.clone()
    g.material.side = T.DoubleSide
    scene.add(g)
    return g
  })
  let history = [],
    nextSpawn = 0,
    lost = 0,
    arrest = 0,
    collisionTimeout = 0
  function clearChase() {
    for (const car of patrol) {
      scene.remove(car.obj)
      car.shadow.material.dispose()
      car.red.material.dispose()
      car.blue.material.dispose()
    }
    patrol.length = 0
    history = []
    arrest = lost = nextSpawn = 0
  }
  function chase(g, dt) {
    const p = g.p
    if (g.stars === 0) {
      if (patrol.length) clearChase()
      return
    }
    if (!history.length || dist(history.at(-1), p) > 2.4) history.push(point(p.x, p.z))
    if (history.length > 180) history.shift()
    nextSpawn -= dt
    if (nextSpawn <= 0 && patrol.length < Math.min(4, g.stars)) {
      nextSpawn = 4
      const spot =
        history.length > 15 ? history.at(-15) : point(p.x + Math.sin(p.yaw) * 34, p.z + Math.cos(p.yaw) * 34)
      confine(spot, blocks, 1.15)
      const cop = makeCar(scene, 'police', spot.x, spot.z, heading(spot, p))
      cop.mode = 'police'
      cop.v = 12
      patrol.push(cop)
    }
    let nearest = Infinity
    for (const c of patrol) {
      let d = dist(p, c),
        aim = p,
        close = Infinity
      if (d > 15) {
        for (let k = 0; k < history.length; k++) {
          const delta = dist(c, history[k])
          if (delta < close) {
            close = delta
            aim = history[Math.min(k + 3, history.length - 1)]
          }
        }
      }
      nearest = Math.min(nearest, d)
      c.yaw += clamp(angleDelta(c.yaw, heading(c, aim)), -dt * 2.6, dt * 2.6)
      c.v = damping(c.v, Math.min(22 + g.stars * 4.4, Math.max(0, d - 3) * 1.05 + Math.abs(p.v)), 3.8, dt)
      c.x -= Math.sin(c.yaw) * c.v * dt
      c.z -= Math.cos(c.yaw) * c.v * dt
      confine(c, blocks, 1.05)
      c.y = heightAt(c.x, c.z)
      Object.assign(c, orientation(c))
      if (d < 4.8 && carOverlap(p, c)) {
        c.v *= 0.5
        c.x += Math.sin(c.yaw) * 0.23
        c.z += Math.cos(c.yaw) * 0.23
      }
    }
    arrest = nearest < 6.5 && Math.abs(p.v) < 3 ? arrest + dt : Math.max(0, arrest - dt * 3)
    lost = nearest > 55 ? lost + dt : Math.max(0, lost - dt)
    g.chase = { lost, arrest, nearest }
    if (lost > 5.5 || arrest > 4) {
      g.endChase(arrest > 4)
      clearChase()
    }
  }
  function tick(g, dt) {
    const p = g.p
    collisionTimeout -= dt
    for (const c of cars) {
      if (c === p) continue
      const d = dist(c, p)
      if (c.mode === 'traffic') {
        const fwd = (c.x - p.x) * Math.sin(c.yaw) + (c.z - p.z) * Math.cos(c.yaw)
        const wait =
          d < 11 && fwd > 0 && Math.abs((p.x - c.x) * Math.cos(c.yaw) - (p.z - c.z) * Math.sin(c.yaw)) < 2.3
        c.v = damping(c.v, wait || c.stopped > 0 ? 0 : c.speed, wait ? 8 : 2, dt)
        c.stopped = Math.max(0, (c.stopped || 0) - dt)
        trace(c, dt)
        if (d < 191) Object.assign(c, orientation(c))
      }
      if (d > 5.5) continue
      if (!g.walking) {
        const hit = carOverlap(p, c)
        if (hit) {
          if (collisionTimeout <= 0 && Math.abs(p.v) > 5) {
            g.crash(Math.abs(p.v))
            if (Math.abs(p.v) > 12) g.wanted(1)
            collisionTimeout = 1.3
            c.stopped = 2
          }
          p.x += hit.x * hit.depth
          p.z += hit.z * hit.depth
          if ((Math.sin(p.yaw) * hit.x + Math.cos(p.yaw) * hit.z) * p.v > 0) p.v *= -0.22
        }
      } else if (d < 1.8) {
        p.x = c.x + ((p.x - c.x) * 1.81) / (d || 1)
        p.z = c.z + ((p.z - c.z) * 1.81) / (d || 1)
      }
    }
    chase(g, dt)
    cable.z -= cable.dir * cable.v * dt
    if (cable.z < -246 || cable.z > 414) {
      cable.dir = -cable.dir
      cable.yaw += Math.PI
      cable.x = -168 + 2 * cable.dir
    }
    cable.y = heightAt(cable.x, cable.z)
    if (!g.walking && dist(cable, p) < 6) {
      const dx = p.x - cable.x
      if (Math.abs(dx) < 2.26) {
        p.x = cable.x + Math.sign(dx || 1) * 2.3
        if (Math.abs(p.v) > 6) {
          g.crash(10)
          p.v *= -0.25
        }
      }
    }
    for (const ped of crowd) {
      if (p.z < -430) continue
      if (dist(ped, p) > 185 && g.t > (ped.relocate || 0)) {
        ped.relocate = g.t + 1 + random() * 3
        const i = clamp(Math.floor(p.x / B) + Math.floor(random() * 4) - 2, -7, 6)
        const j = clamp(Math.floor(p.z / B) + Math.floor(random() * 4) - 2, -4, 7)
        if (p.z > -400 && dist(p, point(i * B + 42, j * B + 42)) > 96)
          ped.loop = newLoop(i, j, random(), 1, 1, ped.dir === 1 ? -10 : -11)
      }
      trace(ped, dt, ped.dir)
      const dx = ped.x - p.x,
        dz = ped.z - p.z
      const limit = g.walking ? 0.67 : 2.6
      const d = Math.hypot(dx, dz)
      if (d < limit) {
        ped.x = p.x + (dx * limit) / (d || 1)
        ped.z = p.z + (dz * limit) / (d || 1)
        confine(ped, blocks, 0.25)
        ped.y = heightAt(ped.x, ped.z)
      }
    }
  }
  function draw(g, dt, t) {
    const p = g.p
    for (const c of cars) {
      c.obj.visible = dist(c, p) < 150
      if (c.obj.visible) drawCar(c, dt, t)
    }
    for (const c of patrol) drawCar(c, dt, t)
    player.obj.visible = g.walking
    if (g.walking) drawPerson(player, dt)
    tram.position.set(cable.x, cable.y, cable.z)
    tram.rotation.set(orientation(cable, 2.5).pitch, cable.yaw, 0, 'YXZ')
    for (const ped of crowd) {
      ped.obj.visible = dist(ped, p) < 74
      if (ped.obj.visible) drawPerson(ped, dt)
    }
    gulls.forEach((o, i) => {
      const angle = t * 0.12 + i * 1.5
      o.position.set(
        -119 + i * 12 + Math.cos(angle) * 24,
        54 + (i % 4) * 4 + Math.cos(i + t) * 1.5,
        -298 + Math.sin(angle) * 32 + i * 3,
      )
      o.rotation.set(0, Math.PI - angle, Math.sin(t * 2 + i) * 0.3)
    })
  }
  function closest(p) {
    let near = null,
      d = 5.6
    for (const c of cars)
      if (dist(p, c) < d) {
        d = dist(p, c)
        near = c
      }
    return near
  }
  return { tick, draw, player, hero, closest, patrol, clearChase, cars }
}
