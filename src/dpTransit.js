import * as T from 'three'
import { ground, clamp } from './city.js'
import { crossings, trackX, stops } from './dpPlan.js'
import { iron, dark, cream, chalk, LIGHT, INK, STONE } from './dpKit.js'
import { night } from './surfaces.js'
import { cityProbe } from './radiance.js'

const curb = '#b3aca0',
  yellow = '#ffbe36',
  metal = '#80918b',
  mint = '#b8cb48'
const gauge = 1.435,
  track = 1.73
const yawAt = (z) => Math.atan2(trackX(z + 1) - trackX(z - 1), 2)
const at = (z, u, h = 0) => [trackX(z) + u, ground(trackX(z) + u, z) + h, z]
const platformWidth = 2.47
function pavement(frame, z0, z1, u0, u1, y0, y1, color, f = 0) {
  const a = at(z0, u0, y0),
    b = at(z0, u1, y0),
    c = at(z1, u1, y1),
    d = at(z1, u0, y1)
  frame.quad(d, c, b, a, color, f, [0, z1 * 0.34, (u1 - u0) / 2.61, z0 * 0.34])
}
function tracks(batch, start, end) {
  const f = batch.frame()
  for (let z = start; z < end; z += 2) {
    const dist = Math.min(...crossings.map((c) => Math.abs(c - z - 1)))
    const color = dist < 9 ? '#807870' : dist < 37 ? '#ad7765' : '#a68875'
    pavement(f, z, z + 2, -3.63, 3.63, 0.058, 0.058, color, STONE)
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) {
        const x = i * track + (j * gauge) / 2
        pavement(f, z, z + 2, x - 0.092, x + 0.092, 0.078, 0.078, '#433c34')
        pavement(f, z, z + 2, x - 0.034, x + 0.034, 0.087, 0.087, '#b6b1a6')
      }
      if (dist > 11) {
        pavement(f, z, z + 2, i * 3.37, i * 3.62, 0.124, 0.124, curb)
        for (const x of [3.37, 3.62])
          f.quad(
            at(z, x * i, 0.013),
            at(z + 2, x * i, 0.013),
            at(z + 2, x * i, 0.124),
            at(z, x * i, 0.124),
            curb,
          )
        pavement(f, z, z + 2, i * 3.71, i * 3.81, 0.055, 0.055, '#e5b341')
      }
    }
  }
  for (const z of crossings) {
    if (z < start || z >= end) continue
    for (const side of [-1, 1]) {
      const k = z + 10.34 * side
      const axis = yawAt(k),
        w = batch.frame(...at(k, 0), axis)
      w.box(0, 0.173, 0, 0.43, 0.204, 2.23, curb)
      w.box(0, 1.81, 0, 0.095, 3.49, 0.095, iron)
      const blade = w.move(0, 0, 0, side === 1 ? Math.PI : 0)
      blade.box(0, 2.11, 0.051, 0.666, 0.822, 0.057, cream)
      blade.box(0, 2.23, 0.091, 0.551, 0.464, 0.046, '#ad1a21')
      blade.sign(0, 2.25, 0.121, 0.458, 0.151, 'DO NOT ENTER', chalk)
      blade.sign(0, 1.837, 0.121, 0.562, 0.118, 'EXCEPT MUNI', dark, undefined, undefined, INK)
      blade.box(0, 3.59, 0, 0.44, 0.89, 0.27, iron)
      for (let i = 0; i < 3; i++)
        blade.box(
          0,
          3.32 + i * 0.264,
          0.151,
          0.208,
          0.18,
          0.043,
          i === 2 ? '#f94a27' : '#1f2420',
          i === 2 ? LIGHT : 0,
        )
      const pad = batch.frame(...at(z + side * 18, -side * track, 0.111), axis + (side === 1 ? 0 : Math.PI))
      for (let j = 0; j < 4; j++) {
        for (const s of [-1, 1])
          pad.quad(
            [s * 0.42, 0, j * 0.79 - 0.23],
            [s * 1.15, 0, j * 0.79 - 0.39],
            [s * 1.15, 0, j * 0.79 - 0.19],
            [s * 0.42, 0, j * 0.79],
            cream,
          )
      }
      for (let j = -3; j <= 3; j++)
        pavement(f, k - 1.75, k + 1.75, j * 1.02 - 0.246, j * 1.02 + 0.246, 0.102, 0.102, '#dedbce')
    }
  }
  // One span per tile seam. Longitudinal wire follows road grade, with
  // hangers at the quarter points and a shallow sag in the messenger.
  for (let z = start; z < end; z += 32) {
    const support = z + 4
    for (const s of [-1, 1]) {
      const u = s * 11.96
      f.bar(at(support, u, 0.09), at(support, u, 7.66), 0.114, '#44524c')
      f.bar(at(support, u, 0.09), at(support, u, 0.949), 0.22, iron)
      f.bar(at(support, 0, 6.71), at(support, u, 7.32), 0.027, iron)
      f.bar(at(support, s * track, 6.04), at(support, s * track, 6.828), 0.041, iron)
      for (let j = 0; j < 4; j++) {
        const t = support + j * 8
        const height = (i) => 6.83 - 0.53 * Math.sin((i * Math.PI) / 4)
        f.bar(at(t, s * track, 6.036), at(t + 8, s * track, 6.036), 0.031, iron)
        f.bar(at(t, s * track, height(j)), at(t + 8, s * track, height(j + 1)), 0.019, iron)
        if (j) f.bar(at(t, s * track, 6.04), at(t, s * track, height(j)), 0.018, iron)
      }
    }
  }
}
function platform(batch, [title, l, r, side]) {
  const f = batch.frame(),
    start = side === 1 ? r + 13 : l - 13
  const x = side * 3.19,
    X = side * (3.19 + platformWidth)
  const length = r - l + 13
  for (let j = 0; j < length; j += 2) {
    const y = (step) => 0.069 + 0.901 * clamp(step / 13, 0, 1)
    const k = Math.min(j + 2, length),
      a = start - j * side,
      b = start - k * side
    pavement(f, a, b, x, X, y(j), y(k), '#89867e', STONE)
    for (const u of [x, X]) {
      f.quad(at(a, u, 0.02), at(b, u, 0.02), at(b, u, y(k)), at(a, u, y(j)), '#777568')
    }
    pavement(f, a, b, x, x + side * 0.316, y(j) + 0.017, y(k) + 0.017, yellow)
    const deep = X - side * 0.055
    f.bar(at(a, deep, y(j)), at(a, deep, y(j) + 1.06), 0.071, metal)
    for (const h of [0.18, 0.36, 0.54, 0.72, 1.05])
      f.bar(at(a, deep, y(j) + h), at(b, deep, y(k) + h), h > 1 ? 0.081 : 0.039, metal)
    if (j > 13 && j % 6 === 0) f.bar(at(a, x, y(j)), at(a, X, y(j)), 0.031, iron)
  }
  const tip = side === 1 ? l : r
  f.quad(at(tip, x, 0), at(tip, X, 0), at(tip, X, 0.97), at(tip, x, 0.97), curb)
  const mid = (l + r) / 2
  const sideView = (z, d = 0) => batch.frame(...at(z, X + d * side), yawAt(z) + (side * Math.PI) / 2)
  for (let i = 0; i < 3; i++) {
    const z = mid + (i - 1) * 10.08 * side
    const w = sideView(z)
    w.box(0, 2.11, -0.094, 7.21, 2.23, 0.158, metal)
    w.front(0, 2.21, 0.008, 7.03, 1.939, iron, 42)
    for (const s of [-1, 1]) {
      w.box(s * 3.581, 2.604, -0.164, 0.157, 3.38, 0.287, metal)
      w.bar([s * 3.581, 3.69, -0.246], [s * 3.581, 4.137, -2.01], 0.108, sage)
      w.box(s * 3.581, 4.167, -1.16, 0.138, 0.147, 2.53, metal)
      const p = w.move(s * 2.771, 2.212, 0.069)
      p.box(0, 0, 0, 1.49, 1.994, 0.169, iron)
      p.front(0, 0, 0.091, 1.32, 1.85, i % 2 ? '#32737e' : '#f3c344')
      p.sign(0, 0.231, 0.099, 1.119, 0.941, i % 2 ? 'PIER|70' : 'M C D|DESIGN', i % 2 ? chalk : dark)
      p.sign(0, -0.64, 0.105, 1.071, 0.173, 'DOGPATCH', i % 2 ? chalk : dark)
    }
    w.box(0, 4.151, -1.18, 7.31, 0.159, 2.48, '#b8c4bc')
    w.box(0, 4.034, -1.37, 5.614, 0.061, 0.169, '#f9e4b5', LIGHT)
    w.box(0, 1.391, -0.473, 4.13, 0.111, 0.562, metal)
    w.seat(i * 0.713 - 1, 0.97, -0.59, 0, true)
    for (const k of [-1, 1]) w.box(k * 1.66, 1.174, -0.462, 0.18, 0.471, 0.457, iron)
    w.box(0, 3.669, 0.073, 5.43, 0.704, 0.212, mint)
    for (const k of [-1, 1]) {
      const p = w.move(0, 0, k * 0.167 + 0.071, k === 1 ? 0 : Math.PI)
      p.front(0, 3.66, 0.01, 4.34, 0.662, cream)
      p.sign(0, 3.748, 0.021, 3.549, 0.303, title, iron, undefined, undefined, INK)
      p.sign(0, 3.479, 0.021, 1.86, 0.129, 'D O G P A T C H', iron, undefined, undefined, INK)
    }
  }
  const blade = sideView(mid + side * 17, -0.38)
  blade.box(0, 3.63, 0, 0.142, 5.58, 0.142, mint)
  blade.box(0, 2.699, 0, 1.07, 1.019, 0.21, '#b62229')
  blade.sign(0, 2.7, 0.116, 0.709, 0.73, 'T', chalk)
  blade.light(blade.x, blade.z, blade.y, 5.19, 0.6, 1)
}
const sage = '#516a5d'
export function transitCells(lots) {
  const cells = []
  for (let z = -128; z < 1664; z += 128)
    cells.push({
      name: 'T Third rails',
      x: trackX(z + 64),
      z: z + 64,
      range: 338,
      shadow: false,
      draw: (b) => tracks(b, z, z + 128),
    })
  for (const stop of stops) {
    const [, a, b, s] = stop,
      z = (a + b) / 2,
      x = trackX(z) + s * 4.445
    cells.push({ name: 'T Third station', x, z, range: 304, draw: (b) => platform(b, stop) })
    lots.collider(x, z, platformWidth, b - a, yawAt(z))
  }
  return cells
}

// Constant-speed running with a six-second acceleration and braking envelope.
// A stopped train fits inside each platform even on the 20th Street grade.
export function trainPosition(t, side) {
  const stops = side === 1 ? [1775, 1005.9, 449.7, 18.55, -270] : [-270, 129, 552.5, 1121, 1775]
  let phase = ((t % 257) + 257) % 257
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1],
      b = stops[i],
      span = Math.abs(a - b) / 11.8 + 6
    if (phase < span) {
      const dist =
        phase < 6 ? (phase * phase) / 12 : phase > span - 6 ? span - 6 - (span - phase) ** 2 / 12 : phase - 3
      return a + ((b - a) * dist) / (span - 6)
    }
    phase -= span
    if (phase < 12) return b
    phase -= 12
  }
  return stops.at(-1)
}
export function rollingStock(scene, assets, lots) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  material.customProgramCacheKey = () => 'dogpatch-stock'
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { dpProbe: cityProbe, dpHour: night })
    s.vertexShader =
      'attribute float _finish;varying float dpFinish;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n dpFinish=_finish;')
    s.fragmentShader =
      'varying float dpFinish;uniform samplerCube dpProbe;uniform float dpHour;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   if(dpFinish>1.5) outgoingLight+=diffuseColor.rgb*(1.1+dpHour*2.31);
   else if(dpFinish>.5){
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    vec3 ray=inverseTransformDirection(normalize(-vViewPosition),viewMatrix);
    vec3 sky=textureCube(dpProbe,reflect(ray,N)).rgb;
    outgoingLight+=sky*sky*.43+vec3(.21,.143,.062)*dpHour;
   }
   #include <opaque_fragment>
   `,
      )
  }
  function model(name) {
    const o = assets.dogpatch.getObjectByName(name).clone()
    o.material = material
    scene.add(o)
    return o
  }
  const fixed = []
  for (const [, a, b, s] of stops) {
    const z = (a + b) / 2 + s * 17
    const planet = model('Planet')
    planet.position.set(...at(z, 5.28 * s, 6.11))
    fixed.push(planet)
  }
  for (const [x, z, scale] of [
    [4690.4, 210.6, 1],
    [4684.9, 332, 0.84],
  ]) {
    const o = model('Portal')
    o.scale.setScalar(scale)
    o.rotation.y = -0.378
    o.position.set(x, ground(x, z), z)
    fixed.push(o)
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const p = o.localToWorld(new T.Vector3(a * 5.16, 0, b * 5.16))
        lots.collider(p.x, p.z, 1.29 * scale, 1.29 * scale, o.rotation.y)
      }
  }
  const cars = [
    [1, 75.7],
    [1, 141.8],
    [-1, 93.8],
    [-1, 158.4],
  ].map(([side, phase]) => ({
    side,
    phase,
    o: model('LRV'),
    hit: { w: 1.327, d: 11.55, r: 11.78 },
  }))
  function update(p, time, rebuild) {
    if (rebuild)
      for (const o of fixed)
        o.visible = Math.hypot(p.x - o.position.x, p.z - o.position.z) < (o.name === 'Planet' ? 278 : 701)
    for (const { o, hit, side, phase } of cars) {
      const z = trainPosition(time + phase, side)
      const x = trackX(z) + side * track
      o.visible = z > -92 && z < 1644 && Math.hypot(p.x - x, p.z - z) < 381
      if (!o.visible) continue
      const yaw = yawAt(z) + (side === 1 ? 0 : Math.PI)
      const slope =
        (ground(trackX(z + 9) + side * track, z + 9) - ground(trackX(z - 9) + side * track, z - 9)) / 18
      o.rotation.set(-side * Math.atan(slope), yaw, 0, 'YXZ')
      o.position.set(x, ground(x, z) + 0.089, z)
      hit.x = x
      hit.z = z
      hit.c = Math.cos(yaw)
      hit.s = Math.sin(yaw)
    }
  }
  // Moving boxes should never be inserted in the static parcel index.
  function blocks(x, z) {
    let list = lots.blocks(x, z)
    if (Math.abs(x - trackX(z)) < 6)
      for (const { o, hit } of cars) {
        if (o.visible && Math.abs(z - hit.z) < 14 && Math.abs(x - hit.x) < 4.5) list = [...(list || []), hit]
      }
    return list
  }
  return { update, blocks }
}
