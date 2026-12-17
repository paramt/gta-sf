import * as T from 'three'
import { assets } from './visuals.js'
import { curbCuts, inDriveway } from './curbCuts.js'
import {
  clamp,
  dist,
  seedRandom,
  heightAt,
  sidewalkRise,
  roadHeight,
  point,
  spots,
  nearest,
  geo,
} from './city.js'
import { angleDelta, orientation, carOverlap, heading, damping, confine } from './dynamics.js'
import { makeCar, person, drawPerson, actorRenderer } from './actorVisuals.js'
import { beginRoute, advance, planSpeed, signals, spawnAreas } from './streetRoutes.js'
import { groupSizes, trafficModel } from './fleet.js'
import {
  extraWalkers,
  rush,
  procession,
  trafficConflict,
  clearsCurb,
  footTraffic,
  eveningSedan,
} from './northTraffic.js'

export { makeCar, drawCar, drawPerson } from './actorVisuals.js'
const random = seedRandom(178),
  pick = (list) => list[Math.floor(random() * list.length)]
const squareDistance = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2

// The driver's directed edge disambiguates crossing roads at viaducts. A
// pursuing patrol follows the player's physics and samples from its last height.
function actorHeight({ x, z, edge, y }) {
  if (!edge) return heightAt(x, z, y)
  return edge.r.fromY === undefined ? heightAt(x, z, -Infinity) : roadHeight(x, z, edge.r)
}

function align(car) {
  car.y = actorHeight(car)
  const slope = orientation(car, car.transit ? car.halfLength * 0.63 : 1.44)
  car.pitch = slope.pitch
  car.roll = slope.roll
}

// Keep a fixed pool per actor type. Retired vehicles are never replaced beside
// the player, even after the player abandons a traffic car on another street.
function streetLife(scene, render, hero, cars, crowd) {
  const groups = {}
  for (const [name, size] of Object.entries({ ...groupSizes, ped: groupSizes.ped + extraWalkers })) {
    const group = (groups[name] = [])
    for (let i = 0; i < size; i++) {
      let actor
      if (name === 'ped' || name === 'bike') {
        actor = person(scene, name === 'bike' ? 'cyclist' : 'ped' + (1 + (i % 8)))
        actor.speed = actor.bike
          ? 4.2 + random() * 2.15
          : actor.type === 'ped7'
            ? 2.9 + random() * 0.6
            : 1.08 + random() * 0.76
        actor.sidewalk = 1.24 + random() * 0.76
        render.walkers.attach(actor)
        crowd.push(actor)
      } else {
        const type = trafficModel(name, i, pick)
        actor = makeCar(scene, type, 0, 0, 0, Math.floor(random() * 1024))
        render.traffic.attach(actor)
        actor.speed = type === 'bus' ? 10.57 : type === 'streetcar' ? 4.24 : 0.88 + random() * 0.26
        cars.push(actor)
      }
      actor.group = name
      actor.id = i
      group.push(actor)
      retire(actor)
    }
  }
  function retire(a) {
    a.active = false
    a.mode = 'free'
    a.x = a.z = 1e6
    a.v = 0
    a.edge = null
    a.lowrider = false
    a.stereo = 0
  }
  // On arrival in Chinatown, give the first shoppers the two curbs on
  // Grant, and place a cable car at the uphill California stop. They join
  // normal traffic after spawning, with the regular actor and spacing caps.
  function grantStop(p) {
    if (Math.abs(p.x - 2980) > 104 || p.z > -2810 || p.z < -3615) return
    const focus = nearest(p.x, p.z, (e) => e.name === 'Grant Ave')
    if (!focus || focus.d > 82) return
    const cable = nearest(2967, -3041, (e) => e.name === 'California St' && e.rail)
    const offsets = [8, 14, 23, 31, 36, 46, 59, 74, -9, -22, -35, -41]
    const storefronts = offsets.map((offset) => {
      const { road: r, t: along } = nearest(
        focus.x - 0.16 * offset,
        focus.z - offset,
        (e) => e.name === 'Grant Ave',
      )
      if (along < 7.5 || r.len - along < 7.5 || r.p.z > -2846) return
      return { r, along, dir: offset % 3 ? 1 : -1 }
    })
    return (actor) => {
      if (actor.group === 'rail' && actor.id === 0 && dist(p, cable) < 280)
        return { r: cable.road, along: cable.t, dir: -1 }
      if (actor.group !== 'ped') return
      const place = storefronts[actor.id]
      if (!place) return
      actor.side = (actor.id % 2 === 0 ? 1 : -1) * place.dir
      return place
    }
  }
  // Seed the Hyde, California and Columbus cable stops as a small queue. Once moving,
  // the same traffic controller takes over as on every other street.
  function cableStop(p) {
    const north = spots.find((s) => s.name === 'North Beach')
    if (![spots[0], spots[2], north].some((s) => s && dist(s, p) < 4)) return
    const anchor = nearest(p.x, p.z, (r) => r.rail)
    if (!anchor || anchor.d > 6) return
    const { road: r, t } = anchor
    const dir = Math.sin(p.yaw) * r.dx + Math.cos(p.yaw) * r.dz < 0 ? 1 : -1
    const space = dir === 1 ? r.len - t : t
    const slots = {
      rail: [[22, -1]],
      moving: [
        [36, -1],
        [49, -1],
        [59, -1],
      ],
      park: [
        [16, 1],
        [32, -1],
        [46, 1],
      ],
      ped: [
        [10, 1],
        [23, -1],
        [18, 1],
        [30, 1],
      ],
    }
    return (actor) => {
      const slot = slots[actor.group]?.[actor.id]
      if (!slot || slot[0] > space - 7) return
      actor.side = 1
      return { r, along: t + dir * slot[0], dir: dir * slot[1] }
    }
  }
  const last = { x: 1e6, z: 1e6 }
  let next = 0,
    lastRush = 0,
    lastHour
  function seed(p, current, time, hour) {
    const delta = squareDistance(last, p)
    const busy = rush(p, hour)
    const change = lastRush !== busy
    if (!change && time < next && delta < 22 * 22) return
    // Selecting sunset in the menu should bring the same traffic as
    // travelling here at sunset. Never replace nearby drivers on the move.
    const sundown = busy && lastHour === 0 && lastRush === 0
    lastHour = hour
    lastRush = busy
    next = time + (busy ? 0.78 : 1.15)
    last.x = p.x
    last.z = p.z
    const resetArea = delta > 106 * 106
    const scheduled = resetArea && (cableStop(p) || grantStop(p))
    const cruise = (resetArea || sundown) && busy && procession(p)
    const { sample, lengths } = spawnAreas(p, busy)
    const targets = {
      moving: Math.ceil(lengths.moving / 80),
      park: Math.ceil(lengths.park / 39),
      rail: Math.ceil(lengths.rail / 331),
      bus: Math.ceil(lengths.bus / 611),
      ped: Math.min(Math.ceil(lengths.ped / 14), groupSizes.ped + Math.round(extraWalkers * busy)),
      bike: Math.ceil(lengths.bike / 137),
    }
    for (const a of [...cars, ...crowd]) {
      if (a === hero || a === current || !a.active) continue
      const d = squareDistance(a, p)
      const range = a.type ? (busy ? 121 : 151) : busy && !a.transit ? 219 : 338
      if (d > range ** 2 || (a.ended && d > 153 * 153) || (sundown && !a.transit && d > 78 ** 2)) retire(a)
    }
    for (const name of busy
      ? ['rail', 'moving', 'park', 'bus', 'ped', 'bike']
      : ['rail', 'bus', 'park', 'moving', 'ped', 'bike']) {
      const group = groups[name]
      const ped = name === 'ped' || name === 'bike',
        park = name === 'park'
      let active = 0
      for (const a of group) if (a.active) active++
      let available = clamp(targets[name], 0, group.length) - active
      if (available <= 0) continue
      // Give the scheduled sedan its lane before filling the regular pool.
      const order =
        cruise && (park || name === 'moving')
          ? group.slice().sort((a, b) => Number(b.model === 'sedan') - Number(a.model === 'sedan'))
          : group
      for (const a of order) {
        if (available <= 0) break
        if (a.active || a === current) continue
        a.side = random() < 0.5 ? 1 : -1
        a.mode = park ? 'park' : ped ? 'walk' : 'traffic'
        a.ended = false
        a.brake = false
        let placed = false,
          slot = (cruise && cruise(a)) || (scheduled && scheduled(a))
        for (let k = 0; k < (busy ? 29 : 19); k++) {
          if (k) slot = null
          const opt = slot || sample(name)
          if (!opt) break
          const { r, along, dir } = opt
          if (a.waymo && !r.p.main) continue
          if (park && !r.oneway) a.side = 1
          if (park && inDriveway(curbCuts(r, dir * a.side), along, a.halfLength + 0.12)) continue
          beginRoute(a, r, dir, along)
          const d = squareDistance(p, a)
          if (park && busy && r.name === 'Columbus Ave' && !slot) {
            // Keep loading zones open by the bandstand and the hotel door.
            if (
              (a.x - 2804) ** 2 + (a.z + 3775) ** 2 < 8.1 ** 2 ||
              (a.x - 2782) ** 2 + (a.z + 3794) ** 2 < 7.5 ** 2
            )
              continue
          }
          if (busy && !a.transit && d > (ped ? 116 : 215) ** 2) continue
          if (!resetArea && !sundown && d < (busy ? (ped ? 67 : 103) : ped ? 103 : 241) ** 2) continue
          if (sundown && !resetArea && !slot && d < (ped ? 11 : 24) ** 2) continue
          if (d < (ped ? 3 : 8.5) ** 2) continue
          // A freeway car needs room to brake if the player just arrived at rest.
          if (!ped && !park && r.kind.startsWith('motorway') && d < 87 * 87) {
            const forward = (a.x - p.x) * Math.sin(a.yaw) + (a.z - p.z) * Math.cos(a.yaw)
            const side = (a.x - p.x) * Math.cos(a.yaw) - (a.z - p.z) * Math.sin(a.yaw)
            if (forward > 0 && Math.abs(side) < 3.2) continue
          }
          if (!slot && !ped && !park && d < (busy ? 27 : 52) ** 2) {
            const lateral = (a.x - p.x) * Math.cos(p.yaw) - (a.z - p.z) * Math.sin(p.yaw)
            const ahead = (p.x - a.x) * Math.sin(p.yaw) + (p.z - a.z) * Math.cos(p.yaw)
            if (ahead > 0 && Math.abs(lateral) < 3.3) continue
          }
          const floor = actorHeight(a)
          if (floor < 0.1) continue
          if (ped) {
            if (crowd.some((b) => b.active && squareDistance(a, b) < (busy ? 0.86 : 1.44))) continue
          } else {
            if (cars.some((b) => trafficConflict(a, b, park, busy))) continue
          }
          placed = true
          break
        }
        if (!placed) {
          retire(a)
          continue
        }
        a.active = true
        available--
        a.air = a.vy = a.steer = a.drift = a.v = 0
        a.previousV = a.clearing = 0
        a.nextPause = time + 1 + random() * 18
        if (a.model === 'sedan' && rush(a, hour)) {
          eveningSedan(a, cars, slot, random)
          a.busy = true
        }
        if (park) align(a)
        else {
          a.v = a.cruise = planSpeed(a, time)
          if (slot && name === 'rail') {
            a.v = a.cruise = 0
            a.stopped = 3.75
          }
          if (slot && name === 'moving') a.v = a.cruise = 3.35
          if (!ped || a.bike) align(a)
          else a.y = actorHeight(a) + sidewalkRise(a.x, a.z)
        }
      }
    }
  }
  return seed
}

// At traffic speeds a 10 Hz following controller is sufficient. Fixed-step
// motion and near-player collision tests still run at full simulation rate.
function drivers(cars) {
  let deadline = 0
  const leases = new Map()
  // Give an unsignalled junction to one approach at a time. At busy
  // intersections the same permit protects a car already turning through
  // the lights when another approach gets its green.
  function reserve(active, t) {
    for (const [node, lease] of leases) {
      const c = lease.owner
      if (
        !c.active ||
        c.mode !== 'traffic' ||
        t > lease.expiry ||
        (c.edge !== lease.edge && squareDistance(c, node) > (c.halfLength + 5.3) ** 2)
      )
        leases.delete(node)
    }
    const requests = []
    for (const c of active) {
      if (c.mode !== 'traffic') continue
      const e = c.edge
      if (!e.next || e.node.links.length < 3 || (e.plan?.signal && !c.busy) || e.r.len < 17) continue
      const remaining = e.r.len - c.travel
      const mark = remaining - (e.plan?.stop || 6.6) - c.halfLength - 1
      if (e.plan?.signal && (mark < -0.65 || c.cruise < 0.2 || c.cruise ** 2 < 8 * (mark + 0.5))) continue
      if (mark < 5 + c.v * 1.55) {
        // A car stranded inside the junction has a negative ETA and can
        // otherwise reacquire every expired lease. Give drivers waiting
        // at the stop line a turn after a full lease has elapsed.
        const waiting = mark >= -0.5 && mark < 1 && c.blocked > 5.85
        // Multiple blocked approaches can keep renewing in the same
        // order. After two cycles let the booked car take the next slot.
        const wait = waiting ? (c.trip && c.blocked > 11.7 ? Infinity : c.blocked) : 0
        requests.push({ c, e, mark, wait, eta: mark / Math.max(1, c.v) })
      }
    }
    requests.sort((a, b) => b.wait - a.wait || a.eta - b.eta)
    for (const { c, e, mark } of requests) {
      const lease = leases.get(e.node)
      if (!lease) {
        leases.set(e.node, { owner: c, edge: e, expiry: t + 5.85 })
      } else if (lease.owner !== c && mark > -0.5) {
        const stream =
          c.busy &&
          lease.edge.r.name === e.r.name &&
          Math.abs(e.turn) < 0.14 &&
          Math.abs(lease.edge.turn) < 0.14
        if (!stream) c.cruise = Math.min(c.cruise, Math.sqrt(Math.max(0, 8.9 * (mark - 0.26))))
      }
    }
  }
  function plan(g) {
    const t = g.t,
      p = g.p
    if (t < deadline) return
    deadline = t + 0.092
    const active = cars.filter((c) => c.active)
    if (g.walking) active.push(p)
    for (const c of active)
      if (c.mode === 'traffic') {
        c.busy = !!rush(c, g.profile.night) && !c.trip
        c.cruise = planSpeed(c, t)
        if (c.busy && !c.transit) c.cruise = Math.min(c.cruise, 8.7 * c.speed)
      }
    reserve(active, t)
    for (const c of active) {
      if (c.mode !== 'traffic') continue
      const openSpeed = c.cruise
      // Hold priority through the bend instead of losing it on the first
      // frame the driver inches forward from a standstill.
      if (c.busy && c.blocked > 4.2) c.clearing = t + 2.9
      let speed = openSpeed,
        obstacle
      const dx = -Math.sin(c.yaw),
        dz = -Math.cos(c.yaw)
      const look = 14 + c.v * 1.57 + Math.max(c.v - 16, 0) * 2.8
      for (const b of active) {
        if (c === b) continue
        const x = b.x - c.x,
          z = b.z - c.z
        if (Math.abs(x) > look || Math.abs(z) > look) continue
        const along = x * dx + z * dz
        if (along <= 0 || along > look || Math.abs(b.y - c.y) > 2.5 + along * 0.31) continue
        const align = Math.cos(c.yaw - b.yaw)
        const side = Math.abs(x * dz - z * dx)
        if (
          b.mode === 'traffic' &&
          Math.abs(align) < 0.7 &&
          b.v < 0.4 &&
          c.v < 0.4 &&
          (leases.get(c.edge.node)?.owner === c || (c.blocked > 4.2 && c.id < b.id))
        )
          continue
        const reach = b.halfLength || 0.39
        // Include the side of a long vehicle when another car crosses its path.
        if (side > 1.88 + (1 - Math.abs(align)) * (reach - 0.55)) continue
        if (c.busy && b.mode === 'park' && clearsCurb(c, b)) continue
        if (
          c.busy &&
          b.mode === 'traffic' &&
          align < 0.92 &&
          b.v < 0.35 &&
          (b.atLight || (t < c.clearing && c.id < b.id)) &&
          c.travel > c.edge.line - 0.3
        ) {
          speed = Math.min(speed, 2.3)
          continue
        }
        const gap = along - c.halfLength - Math.max(0.65, reach * Math.abs(align)) - 0.82
        const drift = Math.max(0, b.v * align)
        const preferred = gap - 0.41 * c.v - (b.mode === 'controlled' ? 1.8 : 0)
        const limit = gap < 0.24 ? 0 : Math.sqrt(Math.max(0, drift * drift + 9 * preferred))
        if (c.trip && limit < speed) obstacle = { b, along, lateral: z * dx - x * dz, reach }
        speed = Math.min(speed, limit)
      }
      if (c.trip) {
        const trip = c.trip
        // Track real progress. Brief bursts of speed in a stop-and-go
        // queue can reset the ordinary traffic timer without freeing a car.
        if (trip.anchor == null || trip.anchor - trip.remaining > 3 || c.atLight || obstacle?.b.atLight) {
          trip.anchor = trip.remaining
          trip.since = t
        }
        // A parked car or a gridlocked junction can block a through lane
        // indefinitely. Wait for normal traffic first, then ease around the
        // obstruction. The signal and junction limits still apply.
        if (!trip.pass && obstacle && t - trip.since > 6 && openSpeed > 0.4) {
          const { b, along, lateral, reach } = obstacle
          if (b.mode !== 'traffic' || !b.atLight) {
            const lane = c.edge.offset + (c.edge.merge?.from || 0)
            const side = Math.abs(lateral) > 0.4 ? -Math.sign(lateral) : lane < 0 ? 1 : -1
            const offset = clamp(lateral + side * 2.55, -3.1, 3.1)
            trip.pass = { start: trip.remaining, length: along + reach + 4, offset, yaw: c.yaw }
          }
        }
        if (trip.pass) {
          const progress = trip.pass.start - trip.remaining
          if (progress >= trip.pass.length + 5) trip.pass = null
          else speed = Math.min(openSpeed, progress < 3 ? 1.65 : 3.6)
        }
      }
      c.cruise = speed
      c.blocked = speed < 0.3 && c.v < 0.4 ? c.blocked + 0.092 : 0
    }
  }
  return (g, dt) => {
    plan(g)
    for (const c of cars) {
      if (!c.active || c.mode !== 'traffic') continue
      c.stopped = Math.max(0, c.stopped - dt)
      const target = c.stopped ? 0 : c.cruise
      const braking = target < c.v - 0.5
      c.v += clamp(target - c.v, -dt * (c.stopped ? 16 : 7.15), dt * (c.transit ? 1.78 : 3.43))
      c.brake = braking || target < 0.49
      advance(c, dt)
      if (squareDistance(c, g.p) < 261 * 261) align(c)
    }
  }
}

function walkCrowd(crowd, g, dt, blocks) {
  const p = g.p
  for (const a of crowd) {
    if (!a.active) continue
    if (!a.bike && g.t > a.nextPause) {
      a.nextPause = g.t + 12 + random() * 18
      if (a.type !== 'ped7' && a.travel > 12 && a.travel < a.edge.line - 12) {
        a.stopped = 0.9 + random() * 4.5
        a.look = pick([-1, 1]) * (0.62 + random() * 0.94)
      }
    }
    const d = squareDistance(a, p)
    if (!g.walking && d < 42 && Math.abs(a.y - p.y) < 3 && Math.abs(p.v) > 4) {
      a.stopped = 0
      a.alert = g.t + 1.38
    }
    a.stopped = Math.max(0, a.stopped - dt)
    const goal = a.stopped ? 0 : Math.min(a.pace, planSpeed(a, g.t) * (a.alert > g.t ? 2.31 : 1))
    a.v = damping(a.v, goal, 9, dt)
    if (a.v < 0.04) a.v = 0
    if (a.v > 0) advance(a, dt)
    else if (a.stopped) a.yaw += angleDelta(a.yaw, a.edge.yaw + a.look) * Math.min(1, dt * 4.72)
    if (d > 116 * 116) continue
    const dx = a.x - p.x,
      dz = a.z - p.z
    if (g.walking && d < 0.78 ** 2 && Math.abs(a.y - p.y) < 2.4) {
      const factor = 0.78 / Math.max(0.001, Math.sqrt(d))
      a.x = p.x + dx * factor
      a.z = p.z + dz * factor
    } else if (!g.walking && d < 16 && Math.abs(a.y - p.y) < 2.4) {
      const x = Math.cos(p.yaw),
        z = -Math.sin(p.yaw)
      const lateral = dx * x + dz * z,
        longitudinal = -dx * z + dz * x
      if (Math.abs(lateral) < 1.63 && Math.abs(longitudinal) < p.halfLength + 0.48) {
        const move = (Math.sign(lateral) || 1) * 1.63 - lateral
        a.x += x * move
        a.z += z * move
      }
    }
    if (d < 43 * 43) confine(a, blocks, 0.245)
    if (a.bike) align(a)
    else a.y = actorHeight(a) + sidewalkRise(a.x, a.z)
  }
}

function vehicleContact(cars) {
  let timeout = 0
  const shadow = { x: 0, y: 0, z: 0, yaw: 0 }
  return (g, dt) => {
    const p = g.p
    timeout -= dt
    // The autonomous driver owns lane position and following distance.
    // Player collision impulses would move the passenger off that path.
    if (g.ride?.waymo) return
    for (const c of cars) {
      if (c === p || !c.active) continue
      const dx = p.x - c.x,
        dz = p.z - c.z
      if (Math.abs(dx) > c.halfLength + 3.1 || Math.abs(dz) > c.halfLength + 3.1 || Math.abs(c.y - p.y) > 2.4)
        continue
      if (g.walking) {
        const x = Math.sin(c.yaw),
          z = Math.cos(c.yaw)
        const w = clamp(dx * x + dz * z, 0.98 - c.halfLength, c.halfLength - 0.98)
        const u = dx - x * w,
          v = dz - z * w
        const limit = c.transit ? 1.67 : 1.46
        const d = Math.hypot(u, v)
        if (d < limit) {
          p.x += (u * (limit - d)) / (d || 1)
          p.z += (v * (limit - d)) / (d || 1)
          c.stopped = 0.86
        }
        continue
      }
      let other = c
      if (c.transit) {
        const x = Math.sin(c.yaw),
          z = Math.cos(c.yaw)
        const along = clamp(dx * x + dz * z, 2.2 - c.halfLength, c.halfLength - 2.2)
        Object.assign(shadow, { x: c.x + x * along, z: c.z + z * along, y: c.y, yaw: c.yaw })
        other = shadow
      }
      const hit = carOverlap(p, other)
      if (!hit) continue
      c.stopped = 1.85
      if (timeout <= 0 && Math.abs(p.v) > 5) {
        g.crash(Math.abs(p.v))
        if (Math.abs(p.v) > 12) g.wanted(1)
        timeout = 1.28
      }
      p.x += hit.x * hit.depth
      p.z += hit.z * hit.depth
      if ((Math.sin(p.yaw) * hit.x + Math.cos(p.yaw) * hit.z) * p.v > 0) p.v *= -0.22
    }
  }
}

function pursuit(scene, patrol, blocks) {
  const trail = []
  let next = 0,
    arrest = 0,
    lost = 0
  function clearChase() {
    for (const c of patrol) {
      scene.remove(c.obj)
      c.shadow.material.dispose()
      c.red.material.dispose()
      c.blue.material.dispose()
    }
    patrol.length = trail.length = 0
    next = arrest = lost = 0
  }
  function deploy(g) {
    const p = g.p
    let spot = trail.length > 15 ? trail.at(-15) : null
    if (!spot) {
      const d = 31 + patrol.length * 10
      const road = nearest(p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d)
      spot =
        road && dist(road, p) > 17 && dist(road, p) < 54
          ? point(road.x, road.z)
          : point(p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d)
    } else spot = point(spot.x, spot.z)
    spot.y = p.y
    confine(spot, blocks, 1.1)
    const c = makeCar(scene, 'police', spot.x, spot.z, heading(spot, p))
    c.y = heightAt(c.x, c.z, p.y)
    c.mode = 'police'
    c.v = 12
    patrol.push(c)
  }
  function chase(g, dt) {
    if (!g.stars) {
      if (patrol.length) clearChase()
      return
    }
    const p = g.p
    if (!trail.length || squareDistance(trail.at(-1), p) > 5.76) trail.push(point(p.x, p.z))
    if (trail.length > 140) trail.shift()
    next -= dt
    if (next <= 0 && patrol.length < Math.min(4, g.stars)) {
      next = 4.8
      deploy(g)
    }
    let closest = Infinity
    for (const c of patrol) {
      const d = dist(c, p)
      closest = Math.min(closest, Math.hypot(d, c.y - p.y))
      let target = p,
        min = d
      if (d > 13) {
        const lead = clamp(Math.floor(c.v * 0.17), 2, 6)
        for (let j = trail.length - 1; j >= 0; j--) {
          const r = dist(c, trail[j])
          if (r < min) {
            min = r
            target = trail[Math.min(j + lead, trail.length - 1)]
          }
        }
      }
      const steer = angleDelta(c.yaw, heading(c, target))
      c.steer = damping(c.steer, clamp(steer * 1.88, -1, 1), 9, dt)
      c.yaw += clamp(steer, -2.45 * dt, 2.45 * dt)
      const cap = 26 + g.stars * 4.1
      let desired = Math.min(cap, Math.abs(p.v) + Math.max(0, d - 3) * 1.18)
      desired *= Math.max(0.21, 1 - Math.abs(steer) * 0.47)
      for (const lead of patrol) {
        if (lead === c) continue
        if (squareDistance(c, lead) < 32 && dist(p, lead) < d) desired *= 0.36
      }
      c.brake = desired < c.v - 2
      c.v = damping(c.v, desired, 3.62, dt)
      c.x -= Math.sin(c.yaw) * c.v * dt
      c.z -= Math.cos(c.yaw) * c.v * dt
      confine(c, blocks, 1.05)
      align(c)
      if (d < 4.8) {
        const hit = carOverlap(p, c)
        if (hit) {
          c.v *= 0.7
          c.x -= hit.x * hit.depth
          c.z -= hit.z * hit.depth
        }
      }
    }
    arrest = closest < 6.8 && Math.abs(p.v) < 3 ? arrest + dt : Math.max(0, arrest - dt * 3)
    lost = closest > 68 ? lost + dt : Math.max(0, lost - dt)
    g.chase = { lost, arrest, nearest: closest }
    if (lost > 5.5 || arrest > 4) {
      g.endChase(arrest > 4)
      clearChase()
    }
  }
  return { chase, clearChase }
}

function coastalFlocks(scene) {
  if (!assets.gull) return () => {}
  const roosts = [
    geo(-122.415, 37.808),
    geo(-122.395, 37.796),
    geo(-122.472, 37.807),
    geo(-122.511, 37.767),
    geo(-122.512, 37.779),
    geo(-122.388, 37.778),
    geo(-122.392, 37.733),
    geo(-122.446, 37.806),
  ]
  const flock = Array.from({ length: 16 }, () => {
    const bird = assets.gull.clone()
    bird.material.side = T.DoubleSide
    scene.add(bird)
    return bird
  })
  return (p, t) => {
    const near = roosts.find((a) => squareDistance(p, a) < 510 ** 2)
    for (let i = 0; i < flock.length; i++) {
      const bird = flock[i]
      bird.visible = !!near
      if (!near) continue
      const angle = t * 0.129 + i * 1.53
      bird.position.set(
        near.x + i * 8 - 64 + Math.cos(angle) * 29,
        28 + (i % 6) * 3 + Math.cos(i + t) * 1.4,
        near.z + Math.sin(angle) * 31 + i * 4 - 32,
      )
      bird.rotation.set(0, Math.PI - angle, Math.sin(t * 2 + i) * 0.3)
    }
  }
}

export function population(scene, blocks) {
  const renderer = actorRenderer(scene)
  const start = spots[0]
  const hero = makeCar(scene, 'hero', start.x, start.z, start.angle)
  hero.mode = 'controlled'
  hero.active = true
  const cars = [hero],
    crowd = [],
    patrol = []
  const player = person(scene, 'player')
  player.obj.visible = false
  const stream = streetLife(scene, renderer, hero, cars, crowd)
  const { chase, clearChase } = pursuit(scene, patrol, blocks)
  const lights = signals(scene),
    flocks = coastalFlocks(scene)
  const drive = drivers(cars),
    collide = vehicleContact(cars)
  stream(hero, hero, 0)
  let nextPace = 0
  function tick(g, dt) {
    stream(g.p, g.car, g.t, g.profile.night)
    if (g.t >= nextPace) {
      footTraffic(crowd)
      nextPace = g.t + 0.12
    }
    drive(g, dt)
    collide(g, dt)
    walkCrowd(crowd, g, dt, blocks)
    chase(g, dt)
  }
  function draw(g, dt, t, eye = g.p) {
    renderer.draw(g, dt, t, cars, crowd, patrol, eye)
    player.obj.visible = g.walking && (!g.eyeLevel || (g.photo && g.lens.distance > 2.2))
    if (player.obj.visible) drawPerson(player, g.photo ? 0 : dt)
    lights(eye, t)
    flocks(g.p, t)
  }
  function closest(p) {
    let near = null,
      d = 5.6 ** 2
    for (const c of cars) {
      if (!c.active || c.transit || Math.abs(c.y - p.y) >= 2.65) continue
      const next = squareDistance(p, c)
      if (next < d) {
        d = next
        near = c
      }
    }
    return near
  }
  return { tick, draw, player, hero, closest, patrol, clearChase, cars, crowd }
}
