import { pool } from './streetLights.js'
import { StreetInstances } from './instances.js'
import { icons as placeIcons } from './icons.js'
import * as T from 'three'
import {
  spans,
  roadsNear,
  geo,
  seedRandom,
  key,
  ground,
  landUse,
  roadDist,
  nearest,
  footpaths,
  heightAt,
  sidewalkRise,
  trees,
  crowns,
  venues,
  roads,
  clamp,
  inChinatown,
  grantCorridor as grant,
} from './city.js'
import { spanMatrix, waterfrontDetails } from './waterfront.js'
import { green } from './terrain.js'
import { curbCuts, inDriveway } from './curbCuts.js'
import { night } from './surfaces.js'
import { inWashingtonSquare } from './northPark.js'
import { inPortsmouth } from './ctSquare.js'
import { avenue } from './northAvenue.js'
const curatedPark = (x, z) => inWashingtonSquare(x, z) || inPortsmouth(x, z)

function textMaker(template) {
  const cache = new Map()
  const geometry = template.clone()
  const pos = geometry.attributes.position,
    uv = []
  for (let i = 0; i < pos.count; i++) uv.push(0.5 + pos.getX(i), 0.5 + pos.getY(i))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  return function (text, marquee = false) {
    let mat = cache.get(text)
    if (!mat) {
      const sheet = document.createElement('canvas')
      sheet.width = 512
      sheet.height = marquee ? 176 : 96
      const ctx = sheet.getContext('2d')
      ctx.fillStyle = marquee ? '#102030' : '#145243'
      ctx.fillRect(0, 0, sheet.width, sheet.height)
      ctx.strokeStyle = marquee ? '#ffbe64' : '#effff3'
      ctx.lineWidth = 4
      ctx.strokeRect(4, 4, 504, sheet.height - 8)
      ctx.fillStyle = marquee ? '#ffe6aa' : 'white'
      ctx.font = 'bold 65px Arial,sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(marquee ? text.toUpperCase() : text, 256, marquee ? 63 : 53, 472)
      if (marquee) {
        ctx.fillStyle = '#86e7ef'
        ctx.font = 'bold 34px Arial'
        ctx.fillText('•   O P E N   •', 256, 131)
      }
      const map = new T.CanvasTexture(sheet)
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 4
      mat = new T.MeshBasicMaterial({ map })
      cache.set(text, mat)
    }
    return new T.Mesh(geometry, mat)
  }
}

function landmarks(scene, assets, collider, text) {
  const base = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  function place(name, x, z, yaw = 0, y = ground(x, z), sx = 1, sy = sx, sz = sx) {
    const obj = new T.Mesh(assets[name].geometry, base)
    obj.castShadow = obj.receiveShadow = true
    obj.name = name
    obj.position.set(x, y, z)
    obj.rotation.y = yaw
    obj.scale.set(sx, sy, sz)
    scene.add(obj)
    return obj
  }
  for (const e of spans) {
    place(
      e.span === 1 ? 'bridge' : 'bayBridge',
      (e.p.x + e.q.x) * 0.5,
      (e.p.z + e.q.z) * 0.5,
      Math.atan2(-e.dx, -e.dz),
      e.deck,
    )
  }
  placeIcons(scene, assets, collider)
  const icons = [
    ['transamerica', -122.40278, 37.79518, 0.16, 32, 32, 1.17, 1.62],
    ['salesforce', -122.39696, 37.78985, -0.79, 39, 39, 1.12, 1.85],
    ['coit', -122.40582, 37.8024, 0, 12, 12, 1.2, 1.34],
    ['hall', -122.41926, 37.77928, 1.73, 121, 84, 1, 1],
    ['ferry', -122.39329, 37.79555, -0.92, 202, 38, 1, 1],
    ['palace', -122.44841, 37.80295, 0, 28, 28, 1.29, 1.25],
    ['stadium', -122.38925, 37.77858, -0.29, 190, 164, 1, 1],
    ['alcatraz', -122.42303, 37.82678, 0.51, 189, 55, 2.29, 1.36],
    ['lighthouse', -122.4221, 37.82617, -0.6, 6, 6, 1.5, 1.5],
    ['sutro', -122.45284, 37.75522, -0.43, 34, 34, 1, 1],
    ['windmill', -122.5094, 37.77043, -1.38, 11, 11, 1, 1],
  ]
  let sails
  for (const [name, lon, lat, yaw, w, d, s, h] of icons) {
    const { x, z } = geo(lon, lat)
    const building = place(name, x, z, yaw, Math.max(1.36, ground(x, z)) - 0.11, s, h)
    collider(x, z, w, d, yaw)
    if (name === 'windmill') {
      sails = new T.Mesh(assets.windmillSails.geometry, base)
      sails.position.set(0, 18.8, 7.1)
      sails.castShadow = sails.receiveShadow = true
      building.add(sails)
    }
  }
  for (const v of venues) {
    const { doorX: x, doorZ: z, angle } = v
    const doorway = place('portal', x, z, angle, heightAt(x, z) + sidewalkRise(x, z))
    const sign = text(v.name, true)
    sign.position.set(0, 3.88, 0.105)
    sign.scale.set(2.88, 1, 1)
    doorway.add(sign)
  }
  const random = seedRandom(1210)
  const boats = []
  const hull = assets.sailboat.geometry
  const fleet = new T.BatchedMesh(174, hull.attributes.position.count, hull.index.count, base)
  fleet.name = 'sailboat'
  fleet.sortObjects = fleet.frustumCulled = false
  fleet.castShadow = fleet.receiveShadow = true
  const model = fleet.addGeometry(hull)
  scene.add(fleet)
  for (let i = 0; i < 174; i++) {
    const x = random() * 12300 - 5600,
      z = -1575 - random() * 6340
    if (ground(x, z) > -4) continue
    const b = new T.Object3D()
    b.rotation.y = random() * Math.PI * 2
    b.scale.setScalar(1 + random() * 0.93)
    boats.push({ b, x, z, phase: random() * 7, id: fleet.addInstance(model) })
  }
  return (t) => {
    sails.rotation.z = -t * 0.4
    for (const { b, x, z, phase, id } of boats) {
      b.position.set(
        x + Math.sin(t * 0.009 + phase) * 69,
        0.03 + 0.18 * Math.sin(t * 2.3 + phase),
        z + Math.sin(t * 0.015 + phase) * 44,
      )
      b.rotation.z = 0.104 * Math.sin(t * 1.7 + phase)
      b.updateMatrix()
      fleet.setMatrixAt(id, b.matrix)
    }
  }
}

function lamps(scene, template) {
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    uniforms: { brightness: night },
    vertexShader: `
      varying vec2 uvp;
      void main(){
        uvp=position.xz*2.;
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        center.xy+=uvp*max(1.54,-center.z*.018);
        center.z+=.37;
        gl_Position=projectionMatrix*center;
      }
    `,
    fragmentShader: `
      varying vec2 uvp;
      uniform float brightness;
      void main(){
        float d=dot(uvp,uvp);
        float a=(.028/(.035+d)-.029+exp(-54.*d)*1.39)*brightness;
        gl_FragColor=vec4(1.,.75,.46,max(a,0.));
      }
    `,
  })
  const lights = new T.InstancedMesh(template, mat, 760)
  lights.count = 0
  lights.frustumCulled = false
  scene.add(lights)
  return lights
}

export function streetscape(scene, assets, collider) {
  const text = textMaker(assets.label.geometry)
  const cullPiers = waterfrontDetails(scene, assets)
  const animate = landmarks(scene, assets, collider, text)
  const buckets = new Map()
  for (let i = 0; i < trees.length; i += 3) {
    const k = key(trees[i] / 4, trees[i + 1] / 4)
    if (!buckets.has(k)) buckets.set(k, [])
    buckets.get(k).push(i)
  }
  // The aerial extraction supplements the city list with vegetation inside
  // private blocks and parks. Keep travel lanes clear at ground level.
  const woods = new Map()
  for (let k = 0; k < crowns.length; k += 3) {
    const x = crowns[k] * 0.25,
      z = crowns[k + 1] * 0.25
    if (roadDist(x, z) < 1.3 || ground(x, z) < 1.1) continue
    const tile = key(x, z)
    if (!woods.has(tile)) woods.set(tile, [])
    woods.get(tile).push(k)
  }
  const distantLeaves = new T.MeshLambertMaterial({
    map: assets.treeA.material.map,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.21,
  })
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    scale = new T.Vector3(),
    o = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  const groups = new Map(),
    letters = [],
    signs = []
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const leaves = new T.MeshLambertMaterial({
    map: assets.treeA.material.map,
    alphaTest: 0.415,
    side: T.DoubleSide,
    vertexColors: true,
  })
  const leafType = (a) => ['treeA', 'treeB', 'treeC'][Math.min(2, Math.floor(a * 3))]
  const lights = lamps(scene, assets.contact.geometry)
  const tint = new T.Color()
  const omitProbe = new Set([
    'tree',
    'Grove',
    'cypress',
    'hydrangea',
    'bench',
    'pole',
    'cables',
    'bin',
    'streetSign',
    'hydrant',
    'lamp',
    'rootGrate',
    'dryLeaves',
    'meter',
    'sedge',
  ])
  const curbside = new Set(['bin', 'hydrant', 'bench', 'streetSign', 'pole', 'lamp'])
  function add(name, x, z, angle, size, color, y = heightAt(x, z) - 0.084) {
    if (curbside.has(name)) y += sidewalkRise(x, z)
    let group = groups.get(name)
    if (!group) {
      const limit = name === 'Grove' ? 13900 : name === 'tree' || name === 'cypress' ? 4400 : 920
      group = new StreetInstances(
        assets[name].geometry,
        name === 'Grove' ? distantLeaves : name.startsWith('tree') && name.length > 4 ? leaves : material,
        limit,
      )
      group.count = 0
      group.receiveShadow = true
      group.castShadow = !['tree', 'Grove', 'dryLeaves', 'rootGrate'].includes(name)
      if (omitProbe.has(name)) group.layers.set(3)
      group.name = name
      scene.add(group)
      groups.set(name, group)
    }
    if (group.count === group.instanceMatrix.count) return
    q.setFromAxisAngle(up, angle)
    o.set(x, y, z)
    scale.setScalar(size)
    group.setMatrixAt(group.count, m.compose(o, q, scale))
    group.setColorAt(group.count++, color || tint.setRGB(1, 1, 1))
  }
  // Keep thin street furniture tangent to the slopes of the block.
  function surfaceProp(name, x, z, y, angle, size, shade) {
    const slot = groups.get(name)?.count || 0
    add(name, x, z, angle, size, shade, y)
    const target = groups.get(name)
    if (target.count === slot) return
    const dx = (ground(x + 1, z) - ground(x - 1, z)) * 0.5,
      dz = (ground(x, z + 1) - ground(x, z - 1)) * 0.5
    m.elements[1] = dx * m.elements[0] + dz * m.elements[2]
    m.elements[9] = dx * m.elements[8] + dz * m.elements[10]
    target.setMatrixAt(slot, m)
  }
  function sign(x, z, angle, name) {
    add('streetSign', x, z, angle, 1)
    const mesh = text(name)
    mesh.rotation.y = angle
    mesh.position.set(
      x + Math.sin(angle) * 0.067,
      heightAt(x, z) + sidewalkRise(x, z) + 3.162,
      z + Math.cos(angle) * 0.067,
    )
    mesh.scale.set(2.58, 0.449, 1)
    scene.add(mesh)
    letters.push(mesh)
  }
  function rebuild(p, occupied) {
    cullPiers(p)
    for (const v of venues) pool(v.x, v.z, heightAt(v.x, v.z), 8.4, 0.89, v.id === 'club' ? 5 : 1)
    for (const mesh of groups.values()) mesh.count = 0
    for (const letter of letters) scene.remove(letter)
    letters.length = 0
    signs.length = 0
    lights.count = 0
    const close = (x, z, r) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r
    const pi = Math.floor(p.x / 128),
      pj = Math.floor(p.z / 128)
    for (let i = pi - 9; i <= pi + 9; i++)
      for (let j = pj - 9; j <= pj + 9; j++) {
        const area = i * 2048 + j
        const observed = woods.get(area)
        if (observed) {
          const rng = seedRandom(area)
          for (const k of observed) {
            const x = crowns[k] * 0.25,
              z = crowns[k + 1] * 0.25
            const t = rng(),
              a = rng()
            if (!close(x, z, 1130) || curatedPark(x, z)) continue
            const size = clamp(crowns[k + 2] / 81, 0.54, 3.3)
            const type = close(x, z, 70)
              ? leafType(a)
              : close(x, z, 287)
                ? size > 1.66
                  ? 'cypress'
                  : 'tree'
                : 'Grove'
            tint.setRGB(0.72 + t * 0.27, 0.641 + a * 0.28, 0.656 + t * 0.23)
            add(type, x, z, t * 6.28, size, tint, ground(x, z) - 0.08)
          }
        }
        const random = seedRandom(i * 1031 + j + 555)
        const current = buckets.get(i * 2048 + j)
        if (current)
          for (const k of current) {
            const x = trees[k] * 0.25,
              z = trees[k + 1] * 0.25,
              kind = trees[k + 2]
            const r = random(),
              a = random(),
              t = random()
            if (!close(x, z, 970) || curatedPark(x, z)) continue
            // The surveyed canopy intersects the new wall at Old Saint Mary's.
            if (x === 2997.5 && z === -3101.5) continue
            // Some survey points now lie in a doorway, a loading bay or a parklet.
            if (
              (x === 4426 && (z === 1187 || z === 1194.5)) ||
              (x === 4553.75 && z === 612.5) ||
              (x === 4426.5 && z === 1201.25) ||
              (x === 4579.25 && z === 890.75) ||
              (x === 4500.75 && z === 780.5) ||
              (x === 4506.75 && z === 780.25)
            )
              continue
            if (!close(x, z, 356)) {
              tint.setRGB(0.83 + t * 0.32, 0.78 + a * 0.31, 0.73 + t * 0.24)
              add('Grove', x, z, a * 6.283, 0.63 + r * 0.61, tint, ground(x, z) - 0.08)
              continue
            }
            if (roadDist(x, z) < -0.59 || ground(x, z) < 0.55) continue
            const model =
              kind === 1
                ? a < 0.6
                  ? 'palm'
                  : 'bentPalm'
                : kind === 2
                  ? 'cypress'
                  : close(x, z, 88)
                    ? leafType(t)
                    : 'tree'
            const size =
              (0.63 + r * 0.61) *
              ((x > 4423 && x < 4428 && z > 1175 && z < 1208) || (x === 4396 && z === 810.75) ? 0.67 : 1)
            tint.setRGB(0.83 + t * 0.32, 0.78 + a * 0.31, 0.73 + t * 0.24)
            if (kind === 3) tint.setRGB(2.1, 0.97, 1.68)
            add(model, x, z, a * 6.283, size, tint)
            if (close(x, z, 77)) {
              const h = sidewalkRise(x, z)
              if (h > 0.1 && roadDist(x, z) > 0.67 && roadDist(x, z) < 3.72) {
                const { road } = nearest(x, z)
                const angle = Math.atan2(road.dx, road.dz)
                const y = heightAt(x, z) + h + 0.008
                surfaceProp('rootGrate', x, z, y, angle, Math.max(0.924, size * 0.92))
                if (a < 0.8) surfaceProp('dryLeaves', x, z, y + 0.008, angle, 0.88 + 0.28 * t)
              }
            }
          }
        if (Math.abs(i - pi) > 2 || Math.abs(j - pj) > 2) continue
        for (let k = 0; k < 2; k++) {
          const x = (i + random()) * 128,
            z = (j + random()) * 128
          if (
            close(x, z, 111) &&
            !curatedPark(x, z) &&
            green(x, z) &&
            ground(x, z) > 4 &&
            roadDist(x, z) > 1.61 &&
            !landUse(x, z)
          )
            add(random() < 0.47 ? 'picnic' : 'bench', x, z, random() * 6, 1)
        }
      }
    // Tufts are stable on the map as nearby tiles stream in.
    for (let i = Math.floor((p.x - 66) / 4); i <= (p.x + 66) / 4; i++)
      for (let j = Math.floor((p.z - 66) / 4); j <= (p.z + 66) / 4; j++) {
        const rnd = seedRandom(Math.imul(i, 22695477) ^ Math.imul(j, 134775813))
        const x = (i + rnd()) * 4,
          z = (j + rnd()) * 4
        if (
          !green(x, z) ||
          // Keep the new meadow paths in Esprit Park clear of scattered sedge.
          (x > 4280 && x < 4356 && z > 381 && z < 510) ||
          !close(x, z, 64) ||
          curatedPark(x, z) ||
          ground(x, z) < 5 ||
          roadDist(x, z) < 5.1 ||
          landUse(x, z)
        )
          continue
        const c = 0.71 + rnd() * 0.43
        surfaceProp(
          'sedge',
          x,
          z,
          ground(x, z) - 0.267,
          rnd() * 6,
          0.73 + rnd() * 0.91,
          tint.setRGB(c, c, 0.77),
        )
      }
    const done = new Set()
    for (const e of roadsNear(p.x, p.z, 290)) {
      if (e.name === 'Lombard St' && e.width < 7) {
        const rnd = seedRandom(e.id + 9273)
        for (let k = 0; k < e.len; k += 1.1)
          for (const s of [-1, 1]) {
            const x = e.p.x + e.dx * k - e.dz * s * (3.72 + rnd() * 0.78),
              z = e.p.z + e.dz * k + e.dx * s * (3.72 + rnd() * 0.78)
            if (roadDist(x, z) > 0.53 && close(x, z, 189))
              add('hydrangea', x, z, rnd() * 6, 1.17 + rnd() * 0.67)
          }
      }
      if (e.bridge || e.kind.startsWith('motorway') || e.len < 19) continue
      const { dx, dz, len } = e
      for (const side of [-1, 1]) {
        if (e.third && side === -1) continue
        const rectory = e.name === 'Filbert St' && side === 1 && e.p.x > 2690 && e.p.x < 2701
        const cuts = curbCuts(e, side)
        const angle = Math.atan2(dz * side, -dx * side)
        const at = (t, offset = 1.03) => [
          e.p.x + dx * t - dz * side * (e.width * 0.5 + offset),
          e.p.z + dz * t + dx * side * (e.width * 0.5 + offset),
        ]
        if (
          side === 1 &&
          !rectory &&
          e.len > 72 &&
          e.kind === 'residential' &&
          e.width > 8 &&
          close(e.p.x, e.p.z, 172) &&
          !green(e.p.x, e.p.z)
        ) {
          const n = Math.round(e.len / 41)
          const yaw = Math.atan2(e.dx, e.dz)
          let prev
          for (let i = 0; i <= n; i++) {
            const station = 12 + ((e.len - 24) * i) / n
            const [x, z] = at(inDriveway(cuts, station) ? station + 3.8 : station, 1.61)
            if (roadDist(x, z) < 0.19) continue
            if ((x > 4610 && x < 4860 && z > 459 && z < 509) || (x > 4550 && x < 4590 && z > 762 && z < 792))
              continue
            add('pole', x, z, yaw, 1)
            if (prev) {
              add('cables', x, z, yaw, 1)
              const bundle = groups.get('cables')
              bundle.setMatrixAt(
                bundle.count - 1,
                spanMatrix(prev.x, prev.z, x, z, ground(prev.x, prev.z) - 0.084, ground(x, z) - 0.084, 1),
              )
            }
            prev = { x, z }
          }
        }
        for (let t = side > 0 ? 16 : 32; !rectory && !avenue(e) && !grant(e) && t < len - 8; t += 54) {
          if (inDriveway(cuts, t)) continue
          const [x, z] = at(t)
          if (!close(x, z, 264) || roadDist(x, z) < 0.26 || green(x, z)) continue
          add('lamp', x, z, angle, 1)
          pool(
            x + Math.sin(angle) * 2.14,
            z + Math.cos(angle) * 2.14,
            heightAt(x, z),
            16,
            0.831,
            e.id % 4 === 0 ? 4 : 0,
          )
          if (lights.count < lights.instanceMatrix.count)
            lights.setMatrixAt(
              lights.count++,
              m.makeTranslation(
                x + Math.sin(angle) * 2.14,
                heightAt(x, z) + sidewalkRise(x, z) + 6.64,
                z + Math.cos(angle) * 2.14,
              ),
            )
        }
        if (
          e.p.links.length > 2 &&
          !inChinatown(e.p.x, e.p.z) &&
          !done.has(e.p.id) &&
          close(e.p.x, e.p.z, 143)
        ) {
          const cross = e.p.links
            .map((i) => roads[i])
            .find((a) => a.name !== e.name && Math.abs(a.dx * dz - a.dz * dx) > 0.68)
          if (cross && !cross.name.startsWith('Unnamed')) {
            const [x, z] = at(cross.width / 2 + 1.37, 1.65)
            if (roadDist(x, z) > 0.12) {
              sign(x, z, Math.atan2(dx, dz), cross.name)
              done.add(e.p.id)
            }
          }
        }
        if (len > 28 && e.width >= 8 && !green(e.p.x, e.p.z)) {
          const rnd = seedRandom((e.id + 9527) * 2527 + side)
          const slots = e.width > 9.8 && (e.rail || e.kind !== 'residential' || rnd() > 0.686)
          for (let t = 11 + rnd() * 3.39; t < len - 9; t += 7.24) {
            if (inDriveway(cuts, t)) continue
            const [x, z] = at(t, 0.63)
            if (!close(x, z, 92) || roadDist(x, z) < 0.24 || green(x, z)) continue
            const roof = sidewalkRise(x, z)
            if (roof < 0.075) continue
            const y = heightAt(x, z) + roof
            if (slots && Math.abs(t - 12) > 1.24 && Math.abs(t - 16) > 1.18 && !occupied(x, z))
              add('meter', x, z, angle, 1, undefined, y)
            if (rnd() < 0.57 && close(x, z, 49)) {
              const [lx, lz] = at(t, -0.54)
              surfaceProp(
                'dryLeaves',
                lx,
                lz,
                ground(lx, lz) + 0.014,
                Math.atan2(dx, dz),
                0.67 + rnd() * 0.29,
              )
            }
          }
          if (len >= 47 && e.width > 11) {
            const t = side > 0 ? len - 16.4 : 18.85
            const [x, z] = at(t, 1.33)
            if (close(x, z, 128) && roadDist(x, z) > 1.04 && sidewalkRise(x, z) > 0.1) {
              if (side === 1 && e.id % 3 === 0 && !e.rail && e.kind !== 'residential')
                add('shelter', x, z, angle, 1, undefined, heightAt(x, z) + 0.078)
              else if ((e.id + (side > 0 ? 17 : 26)) % 5 === 0)
                add('newsRack', x, z, angle, 1, undefined, heightAt(x, z) + 0.097)
            }
          }
        }
        if (len < 40 || inDriveway(cuts, 12)) continue
        const [x, z] = at(12, 0.76)
        if (!close(x, z, 123) || roadDist(x, z) < 0.43) continue
        if (side === -1) add('hydrant', x, z, angle, 1)
        else add('bin', x, z, angle, 1)
        if (e.width >= 12 && !inDriveway(cuts, 24, 1.6)) add('bench', ...at(24, 2.5), angle, 1)
      }
    }
    lights.instanceMatrix.needsUpdate = true
    for (const mesh of groups.values()) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }
  return { rebuild, animate }
}
