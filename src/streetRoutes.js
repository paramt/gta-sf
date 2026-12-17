// Directed travel over the municipal centerline survey. Ambient traffic plans
// one turn ahead. Booked cars follow a chain of the same segments, in metres.
import * as T from 'three'
import { pathOffset } from './ctPaths.js'
import { assets } from './visuals.js'
import {
  roads,
  roadsNear,
  heightAt,
  clamp,
  seedRandom,
  dist,
  cornerSetback,
  inNorthBeach,
  detailedStreet,
  grantCorridor,
  avenueWidth,
  roadDist,
} from './city.js'
import { damping, angleDelta } from './dynamics.js'
import { crossingName, northSigns } from './northSigns.js'

const random = seedRandom(259236)
const speedLimits = {
  motorway: 26,
  motorway_link: 16,
  primary: 14.85,
  secondary: 13.42,
  tertiary: 12.5,
  residential: 10.3,
  service: 7,
}
const axisCache = new WeakMap()
const isFreeway = (r) => r.bridge || r.kind === 'motorway' || r.kind === 'motorway_link'
const cross = (x, z, u, v) => x * v - z * u
const forward = (r, from) => (r.p === from ? 1 : -1)

// All crossing approaches agree on a clock and opposing lanes share green.
// Smaller residential junctions use a yield instead of a signal.
function junction(node) {
  if (node.links.length < 3) return null
  if (axisCache.has(node)) return axisCache.get(node)
  let j = null
  const approaches = node.links
    .map((i) => roads[i])
    .filter((r) => r && !isFreeway(r) && avenueWidth(r) >= 7.8 && r.len > 16)
  if (approaches.length >= 3) {
    const main = approaches.reduce((a, b) => (speedLimits[a.kind] >= speedLimits[b.kind] ? a : b))
    const wide = approaches.filter((r) => Math.abs(cross(main.dx, main.dz, r.dx, r.dz)) > 0.5)
    if (wide.length) {
      const side = Math.max(...wide.map(avenueWidth))
      const signal = speedLimits[main.kind] > 11 && side >= 8
      const drift = (Math.abs(Math.floor(node.x * 0.317 + node.z * 1.31)) % 212) * 0.1
      // At the six-way crossings on Columbus, the two transversal streets
      // also cross each other. Give each axis its own turn and enough room
      // beyond the stop line for traffic to clear the diagonal.
      const axes =
        inNorthBeach(node.x, node.z) && approaches.length >= 5
          ? [...new Set([main.name, ...approaches.map((r) => r.name)])]
          : []
      j = { signal, main, side, drift, axes }
    }
  }
  axisCache.set(node, j)
  return j
}
function signalPlan(node, road) {
  const j = junction(node)
  if (!j || road.len < 16 || avenueWidth(road) < 7.8 || isFreeway(road)) return null
  if (j.axes.length === 3 && j.axes.includes(road.name)) {
    return {
      signal: true,
      stop: Math.min(road.len * 0.41, 14.5),
      offset: j.drift + 12 * j.axes.indexOf(road.name),
      period: 36,
    }
  }
  const primary = Math.abs(cross(j.main.dx, j.main.dz, road.dx, road.dz)) < 0.5
  const stop = Math.min(road.len * 0.45, (primary ? j.side : j.main.width) * 0.5 + 1.34)
  return { signal: j.signal, primary, stop, offset: j.drift + (primary ? 0 : 11) }
}
function lightPhase(plan, t) {
  const sec = (t + plan.offset) % (plan.period || 22)
  return sec < 8.65 ? 2 : sec < 10.35 ? 1 : 0
}

export function signals(scene) {
  const signal = assets.signals.getObjectByName('mast')
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.customProgramCacheKey = () => 'Junction beacons'
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 litLens;\n' +
      s.vertexShader.replace(
        '#include <color_vertex>',
        `
      vColor=color;
      vec3 lamp=vec3(0.);
      if(color.r>.94 && color.g<.05)lamp.r=1.;
      else if(color.r>.94 && color.g>.35 && color.g<.59)lamp.g=1.;
      else if(color.g>.79 && color.r<.013)lamp.b=1.;
      float lit=dot(lamp,instanceColor);
      litLens=lit*color.rgb;
      if(dot(lamp,vec3(1.))>0.)vColor.rgb*=.059;
    `,
      )
    s.fragmentShader =
      'varying vec3 litLens;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight+=litLens*1.87;\n#include <opaque_fragment>',
      )
  }
  const mesh = new T.InstancedMesh(signal.geometry, material, 160)
  // A cold start on 22nd can have no signals in range. Allocate the color
  // attribute before the first shader compile, even for an empty batch.
  mesh.count = 0
  mesh.setColorAt(0, new T.Color(0))
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  mesh.name = 'Synchronized junctions'
  scene.add(mesh)
  const signs = northSigns(scene, mesh, junction)
  const obj = new T.Object3D(),
    last = { x: -1e5, z: -1e5 }
  const bulbs = [new T.Color(1, 0, 0), new T.Color(0, 1, 0), new T.Color(0, 0, 1)]
  let list = []
  return (p, t) => {
    if (dist(p, last) > 38) {
      last.x = p.x
      last.z = p.z
      list = []
      const nearby = roadsNear(p.x, p.z, 215)
      for (const road of nearby) {
        for (const dir of road.oneway ? [1] : [1, -1]) {
          const n = dir === 1 ? road.q : road.p
          const d = dist(p, n)
          if (d > 204) continue
          const plan = signalPlan(n, road)
          if (!plan?.signal) continue
          const dx = road.dx * dir,
            dz = road.dz * dir,
            side = road.width * 0.5 + 0.61
          const local = detailedStreet(n.x, n.z)
          const setback = local ? Math.max(plan.stop, cornerSetback(road, n, side * dir) + 1.2) : plan.stop
          const x = n.x - dx * setback - dz * side,
            z = n.z - dz * setback + dx * side
          if (local && (setback >= road.len - 2 || roadDist(x, z) < 0.2)) continue
          const street = local ? crossingName(n, road) : null
          list.push({ x, z, d, angle: Math.atan2(-dx, -dz), plan, street })
        }
      }
      list.sort((a, b) => a.d - b.d)
      list.length = Math.min(list.length, mesh.instanceMatrix.count)
      for (let i = 0; i < list.length; i++) {
        const { x, z, angle } = list[i]
        // Junctions are at grade, including those under freeway ramps.
        obj.position.set(x, heightAt(x, z, -Infinity), z)
        obj.rotation.set(0, angle, 0)
        obj.updateMatrix()
        mesh.setMatrixAt(i, obj.matrix)
      }
      mesh.count = list.length
      mesh.instanceMatrix.needsUpdate = true
      signs(list)
    }
    for (let i = 0; i < list.length; i++) mesh.setColorAt(i, bulbs[lightPhase(list[i].plan, t)])
    if (mesh.count) mesh.instanceColor.needsUpdate = true
  }
}

function lane(c, r) {
  if (r.third) {
    if (c.type && !c.bike) return 4.49 + Math.min(0.38, c.sidewalk || 0.34)
    if (c.mode === 'park') return 2.82
    return c.bike ? 1.42 : 0
  }
  if (c.bike) return r.width * 0.5 - (r.width >= 10.3 ? 2.96 : 1.13)
  if (c.type) {
    // Grant's narrow sidewalks carry the same crowd as wider boulevards.
    // Walk near the curb and leave the indoor edge to market displays.
    if (r.name === 'Ross Aly') return c.side * 0.74
    const trim = grantCorridor(r)
    const inset = trim ? 0.31 * c.sidewalk : r.promenade ? 0.45 * c.sidewalk : c.sidewalk
    return c.side * (r.width * 0.5 + inset)
  }
  if (c.model === 'streetcar') return 1.72
  if (c.mode === 'park') return c.side * (r.width * 0.5 - 1.29)
  if (r.oneway) return r.width >= 9 ? 1.33 * c.side : 0
  if (r.width >= 14.8 && (r.rail || (r.name === 'Columbus Ave' && inNorthBeach(r.p.x, r.p.z)))) return 4.84
  if (r.bridge) return ((1 + (c.id % 3) * 2) * r.width) / 12
  if (isFreeway(r)) return r.width >= 17 ? (c.side < 0 ? 2.03 : 5.67) : 2.42
  return clamp(r.width * 0.174, 1.48, 2.68)
}

export function directed(c, r, dir) {
  const dx = dir * r.dx,
    dz = dir * r.dz,
    offset = lane(c, r) * (r.third && c.type && !c.bike ? dir : 1)
  const start = dir === 1 ? r.p : r.q
  return {
    r,
    dir,
    dx,
    dz,
    x: start.x - dz * offset,
    z: start.z + dx * offset,
    node: dir === 1 ? r.q : r.p,
    offset,
    yaw: Math.atan2(-dx, -dz),
  }
}

function connect(c, edge) {
  const { node, r, dx, dz } = edge
  let best = 0,
    chosen
  for (const id of node.links) {
    if (id === r.id) continue
    const link = roads[id]
    if (!link || link.len < 0.03) continue
    const dir = forward(link, node)
    if (c.type) {
      if (isFreeway(link) || (c.bike && link.oneway && dir < 0)) continue
    } else if (c.model === 'streetcar') {
      if (!link.rail) continue
    } else {
      if (link.oneway && dir < 0) continue
      if (c.model === 'bus' && (link.width < 8.5 || isFreeway(link))) continue
    }
    const cosine = (dx * link.dx + dz * link.dz) * dir
    const turn = cross(dx, dz, link.dx, link.dz) * dir
    if (cosine < -0.72) continue
    if (c.type && turn * c.side < -0.48) continue
    // Weighted reservoir sample. Prefer through traffic, without forcing all
    // cars on the same avenue to take identical routes at a four-way stop.
    let weight = cosine > 0.9 ? 5 : cosine > 0.6 ? 2 : 0.72
    if (link.name === r.name) weight *= 1.5
    if (c.type) weight = cosine > 0.84 ? 1.15 : 1.8
    else if (c.transit && link.name === r.name) weight *= 15
    if (link.kind === 'service') weight *= 0.2
    const rank = Math.pow(random(), 1 / weight)
    if (rank > best) {
      best = rank
      chosen = directed(c, link, dir)
    }
  }
  if (!chosen && (!r.oneway || c.type || c.model === 'streetcar')) chosen = directed(c, r, -edge.dir)
  return chosen
}

const samples = 10
export function prepare(c, edge, next = connect(c, edge), maxRadius = Infinity) {
  edge.next = next
  edge.plan = edge.curve = null
  const r = edge.r
  edge.line = edge.length = r.len
  edge.turn = 0
  edge.radius = 0
  if (!next) return
  const angle = Math.atan2(cross(edge.dx, edge.dz, next.dx, next.dz), edge.dx * next.dx + edge.dz * next.dz)
  const turn = Math.abs(angle)
  const limit = c.type ? Math.abs(edge.offset) + 2.17 : c.transit ? 13 : 9.8
  const radius = (edge.radius = Math.min(limit, maxRadius, r.len * 0.45, next.r.len * 0.45))
  edge.turn = angle
  edge.plan = signalPlan(edge.node, r)
  if (radius < 0.01) return
  // Cubic lane transition. Arc-length samples keep wheel speed stable even
  // where a right turn traces a considerably tighter radius than a left turn.
  const cut = (edge.line = r.len - radius)
  const reach = clamp(0.702 * radius - 0.45 * edge.offset * Math.sin(angle), 0.2 * radius, 1.21 * radius)
  const a = edge.x + cut * edge.dx,
    b = edge.z + cut * edge.dz
  const u = next.x + radius * next.dx,
    v = next.z + radius * next.dz
  const k = turn > 2.55 ? radius * 0.77 : reach
  const curve = (edge.curve = new Float64Array((samples + 1) * 3))
  curve[0] = a
  curve[1] = b
  curve[2] = cut
  for (let i = 1; i <= samples; i++) {
    const t = i / samples,
      q = 1 - t,
      p = q * q * q,
      h = 3 * q * q * t,
      j = 3 * q * t * t,
      l = t * t * t
    const ix = i * 3
    curve[ix] = a * p + (a + k * edge.dx) * h + (u - k * next.dx) * j + u * l
    curve[ix + 1] = b * p + (b + k * edge.dz) * h + (v - k * next.dz) * j + v * l
    curve[ix + 2] = curve[ix - 1] + Math.hypot(curve[ix] - curve[ix - 3], curve[ix + 1] - curve[ix - 2])
  }
  edge.length = curve[samples * 3 + 2]
}

// Offset from the travel lane during pullout and drop-off. A cubic blend
// joins each straight at zero steering angle, including short blocks.
export function laneShift(edge, travel) {
  const { merge } = edge
  if (!merge) return 0
  const smooth = (t) => t * t * (3 - 2 * t)
  const a = clamp((travel - merge.start) / merge.span, 0, 1)
  const b = clamp((merge.end - travel) / merge.span, 0, 1)
  return merge.from * (1 - smooth(a)) + merge.to * (1 - smooth(b))
}
function place(c, dt) {
  const edge = c.edge
  let angle = edge.yaw
  const travel = c.travel
  if (travel < edge.line || !edge.curve) {
    c.x = edge.x + edge.dx * travel
    c.z = edge.z + edge.dz * travel
    if (edge.r.walkPaths && c.type && !c.bike) {
      const shift = pathOffset(edge, travel)
      c.x -= edge.dz * shift
      c.z += edge.dx * shift
      angle -= Math.atan(pathOffset(edge, travel + 0.5) - pathOffset(edge, travel - 0.5))
    } else if (edge.merge) {
      const shift = laneShift(edge, travel)
      c.x -= edge.dz * shift
      c.z += edge.dx * shift
      angle -= Math.atan(laneShift(edge, travel + 0.5) - laneShift(edge, travel - 0.5))
    }
  } else {
    const curve = edge.curve
    let i = 3
    while (i < samples * 3 && curve[i + 2] < travel) i += 3
    const x = curve[i - 3],
      z = curve[i - 2]
    const dx = curve[i] - x,
      dz = curve[i + 1] - z
    const frac = (travel - curve[i - 1]) / Math.max(0.0001, curve[i + 2] - curve[i - 1])
    c.x = x + dx * frac
    c.z = z + dz * frac
    angle = Math.atan2(-dx, -dz)
  }
  const pass = c.trip?.pass
  if (pass) {
    const travelled = pass.start - c.trip.remaining
    const blend = clamp(
      Math.min(travelled / 3, (pass.length + 5 - travelled) / 5, c.trip.remaining / 5),
      0,
      1,
    )
    const shift = pass.offset * blend * blend * (3 - 2 * blend)
    // The obstacle stays on its original street. Rotating this offset with
    // each sample of a tight curve would whip the car through the corner.
    const x = Math.cos(pass.yaw),
      z = -Math.sin(pass.yaw)
    c.x += x * shift
    c.z += z * shift
    const slope = travelled < 3 ? 1 / 3 : travelled > pass.length || c.trip.remaining < 5 ? -0.2 : 0
    const lateral = pass.offset * 6 * blend * (1 - blend) * slope
    angle = Math.atan2(Math.sin(angle) - x * lateral, Math.cos(angle) - z * lateral)
  }
  if (dt) {
    const delta = angleDelta(c.yaw, angle)
    c.yaw += delta * (1 - Math.exp(-(c.type ? 9 : 17) * dt))
    if (!c.type) c.steer = damping(c.steer, clamp(delta * 3.24, -1, 1), 11, dt)
  } else c.yaw = angle
}

export function beginRoute(c, r, dir, along) {
  c.edge = directed(c, r, dir)
  c.travel = dir === 1 ? along : r.len - along
  c.indicator = 0
  c.blocked = c.stopped = 0
  c.station = c.transit ? 95 + random() * 172 : Infinity
  if (c.mode !== 'park') prepare(c, c.edge)
  place(c, 0)
}
export function advance(c, dt) {
  if (!c.v) return
  c.travel += c.v * dt
  c.station -= c.v * dt
  let n = 0
  while (c.travel >= c.edge.length && n++ < 16) {
    const edge = c.edge
    if (!edge.next) {
      c.travel = edge.length
      c.ended = true
      c.v = 0
      break
    }
    c.travel = c.travel - edge.length + edge.radius
    c.edge = edge.next
    if (!c.trip) prepare(c, c.edge)
  }
  if (c.trip) c.trip.remaining = Math.max(0, c.edge.after + c.edge.length - c.travel)
  place(c, dt)
}
export function planSpeed(c, time) {
  c.atLight = false
  if (c.ended) return 0
  const e = c.edge,
    r = e.r,
    plan = e.plan
  const remaining = r.len - c.travel
  c.indicator = !c.type && remaining < 20 && Math.abs(e.turn) > 0.63 ? -Math.sign(e.turn) : 0
  if (!c.type && c.station < 0.25 && remaining > 14) {
    c.stopped = c.model === 'streetcar' ? 4.5 : 3.7
    c.station = c.model === 'streetcar' ? 155 + random() * 110 : 270 + random() * 154
  }
  let max = c.type || c.transit ? c.speed : (speedLimits[r.kind] || 10.3) * c.speed
  if (c.busy && c.lowrider && !c.trip) max = Math.min(max, 5.4 * c.speed)
  if (!c.type && Math.abs(e.turn) > 0.56) {
    const target = Math.abs(e.turn) > 2.5 ? 2.58 : 6.13
    max = Math.min(max, Math.sqrt(target * target + 6.5 * Math.max(0, e.line - c.travel)))
  }
  let stop = Infinity
  if (c.trip) max = Math.min(max, Math.sqrt(7.6 * c.trip.remaining))
  else if (!e.next) stop = remaining
  if (c.transit && c.station < remaining - 14) stop = Math.min(stop, c.station)
  if (plan) {
    const phase = lightPhase(plan, time)
    const mark = remaining - plan.stop - (c.type ? 0.19 : c.halfLength + 0.55)
    const halt = phase === 0 || (phase === 1 && mark > c.v * 0.79)
    const crossing = c.type && (c.bike || Math.abs(e.turn) < 0.61)
    if (plan.signal && halt && (!c.type || crossing) && mark > -0.16) {
      stop = Math.min(stop, mark)
      c.atLight = mark < 0.5
    }
    if (!plan.signal && !c.type && remaining > 0) max = Math.min(max, Math.sqrt(29 + 6.8 * Math.max(0, mark)))
  }
  if (stop !== Infinity) max = Math.min(max, Math.sqrt(8 * Math.max(0, stop - 0.08)))
  return max
}

// Clip the actual survey streets to the streaming disc. Uniform sampling on a
// segment ID would otherwise put most actors on the shortest curve fragments.
export function spawnAreas(p, evening = 0) {
  const areas = { moving: [], park: [], ped: [], bus: [], rail: [], bike: [] }
  const lengths = { moving: 0, park: 0, ped: 0, bus: 0, rail: 0, bike: 0 }
  const around = roadsNear(p.x, p.z, 335)
  for (const r of around) {
    const x = p.x - r.p.x,
      z = p.z - r.p.z
    const center = x * r.dx + z * r.dz
    const d = x * r.dz - z * r.dx
    const stretch = (name, radius, inset, weight = 1) => {
      const v = radius * radius - d * d
      if (v <= 0) return
      const span = Math.sqrt(v)
      const a = Math.max(inset, center - span),
        b = Math.min(r.len - inset, center + span)
      if (b - a < 1) return
      lengths[name] += (b - a) * weight
      areas[name].push({ r, a, b, total: lengths[name] })
    }
    // Superimpose a shorter sampling disc on the normal through routes. A
    // player coming down Broadway still sees cars arriving from side streets.
    if (evening && r.kind !== 'service' && !isFreeway(r) && r.len > 26 && r.width >= 7.5) {
      const strip = r.name === 'Columbus Ave' || r.name === 'Broadway'
      const weight = evening * (strip ? 22 : 6)
      stretch('moving', 146, 16, weight * 0.68)
      if (r.width >= 10.3 && (!r.rail || r.width >= 16.5)) stretch('park', 146, 15, weight * 0.66)
      stretch('ped', 78, 10, weight * 0.59)
    }
    if (r.kind !== 'service' && r.width >= 6.7)
      stretch('moving', 318, Math.min(13, r.len * 0.32), isFreeway(r) ? 2.82 : r.width > 14 ? 1.33 : 1)
    if (isFreeway(r)) continue
    if (r.width >= 10.3 && r.kind !== 'service' && !r.rail) stretch('park', 298, 15)
    if (r.rail && r.name === 'Columbus Ave' && r.width >= 16.5 && inNorthBeach(r.p.x, r.p.z))
      stretch('park', 298, 24, 1.12)
    if (r.third) stretch('park', 230, 19, 1.3)
    const grant = grantCorridor(r)
    if (avenueWidth(r) > 7.5 || r.name === 'Waverly Pl')
      stretch('ped', 143, Math.min(13, r.len * 0.31), grant ? 3.25 : r.width > 14 ? 1.6 : 1)
    if (r.width >= 12.5) stretch('bike', 143, 10)
    if (r.width >= 10 && !r.rail && ['primary', 'secondary', 'tertiary'].includes(r.kind))
      stretch('bus', 312, 18, /Geary/.test(r.name) ? 9 : 1)
    if (r.rail) stretch('rail', 312, Math.min(13, r.len * 0.26))
  }
  function sample(name) {
    const list = areas[name]
    if (!list.length) return null
    const w = random() * lengths[name]
    let l = 0,
      h = list.length - 1
    while (l < h) {
      const k = (l + h) >> 1
      if (w < list[k].total) h = k
      else l = k + 1
    }
    const { r, a, b } = list[l]
    return {
      r,
      along: a + (b - a) * random(),
      dir: (r.oneway && name !== 'ped' && name !== 'rail') || random() < 0.5 ? 1 : -1,
    }
  }
  return { sample, lengths }
}
