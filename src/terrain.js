import * as T from 'three'
import {
  ground,
  roadHeight,
  roads,
  footpaths,
  clamp,
  vegetation,
  detailedStreet,
  avenueWidth,
  cornerSetback,
} from './city.js'
import { streetMaterials } from './surfaces.js'
import { curbCuts, curbStations } from './curbCuts.js'

// One draw call per tile and material. Templates use Blender's vertex order and indices.
export class Batch {
  constructor(layout) {
    this.layout = { position: 3, normal: 3, ...layout }
    for (const a in this.layout) this[a] = []
    this.faces = []
  }
  get count() {
    return this.position.length / 3
  }
  addIndices(geometry, reverse = false) {
    const offset = this.count
    const indices = geometry.index.array
    for (let i = 0; i < indices.length; i += 3)
      this.faces.push(
        indices[i] + offset,
        indices[i + (reverse ? 2 : 1)] + offset,
        indices[i + (reverse ? 1 : 2)] + offset,
      )
  }
  finish(material, name, shadow = false) {
    if (!this.count) return
    const g = new T.BufferGeometry()
    for (const a in this.layout) g.setAttribute(a, new T.Float32BufferAttribute(this[a], this.layout[a]))
    g.setIndex(this.faces)
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, material)
    mesh.name = name
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    return mesh
  }
}

export function release(scene, obj) {
  scene.remove(obj)
  obj.geometry.dispose()
}

export function green(x, z) {
  const a = Math.round(x / 8) + 1024,
    b = Math.round(z / 8) + 1024
  return a < 0 || b < 0 || a > 2048 || b > 2048 ? 1 : vegetation[a + b * 2049]
}

function normal(out, x, z, sample, step = 1) {
  const dx = sample(x - step, z) - sample(x + step, z),
    dz = sample(x, z - step) - sample(x, z + step)
  const inv = 1 / Math.sqrt(dx * dx + dz * dz + 4 * step * step)
  out.push(dx * inv, 2 * step * inv, dz * inv)
}

function crossWidth(node, edge) {
  let max = 0
  if (node.links.length < 3) return -300
  for (const id of node.links) {
    const e = roads[id]
    if (e !== edge && Math.abs(e.dx * edge.dz - edge.dx * e.dz) > 0.35) max = Math.max(e.width / 2, max)
  }
  return max || -300
}

export function streetTiles(scene, assets) {
  const { road, pavement, terrain } = streetMaterials()
  const plots = [],
    landscape = [],
    size = 384
  const cell = (x, z) => Math.floor(x / size) * 1024 + Math.floor(z / size)
  const groups = new Map()
  for (const e of roads) {
    if (e.bridge) continue
    const count = Math.ceil(e.len / 192)
    for (let i = 0; i < count; i++) {
      const a = (e.len * i) / count,
        b = (e.len * (i + 1)) / count,
        mid = (a + b) * 0.5
      const k = cell(e.p.x + e.dx * mid, e.p.z + e.dz * mid)
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k).push({ e, a, b, start: crossWidth(e.p, e), end: crossWidth(e.q, e) })
    }
  }
  for (const { path, type } of footpaths)
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [a, b] = path[i]
      const len = Math.hypot(a - x, b - z)
      if (len < 0.1) continue
      const k = cell((x + a) / 2, (z + b) / 2)
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k).push({ e: { path: type, p: { x, z }, dx: (a - x) / len, dz: (b - z) / len, len } })
    }
  function block(x, z, scale, detail) {
    const patch = assets[detail ? 'landTile' : scale > 400 ? 'farTile' : 'midTile'].geometry
    const batch = new Batch({ color: 3 })
    batch.addIndices(patch)
    const pos = patch.attributes.position
    let above = false
    for (let i = 0; i < pos.count; i++) {
      const u = x + scale * pos.getX(i),
        v = z + scale * pos.getZ(i)
      const h = ground(u, v)
      if (h > -0.5) above = true
      const turf = green(u, v)
      const sand = clamp((6.4 - h) / 3.5, 0, 1) * (u < -5380 || v < -4300 ? 1 : 0)
      const wild = turf || v < -5560 || v > 6190 || u < -6610 || u > 5960
      // The plaza is a dense one-metre surface on a pair of level courts.
      // Lower the coarser underlying hillside away from its outer edges.
      const plaza = Math.abs(u - 3053) < 28 && Math.abs(v + 3311) < 36
      batch.position.push(u, h - (plaza ? 1.21 : detail ? 0.23 : 0.48), v)
      normal(batch.normal, u, v, ground, detail ? 4 : 16)
      batch.color.push(wild ? 1 : 0, sand, 0)
    }
    if (!above) return
    const mesh = batch.finish(terrain, 'Topography')
    if (!detail) return landscape.push(mesh.geometry) - 1
    mesh.layers.set(2)
    scene.add(mesh)
    return mesh
  }
  function streets(parts, near) {
    const asphalt = new Batch({ street: 4, roadKind: 4 }),
      sidewalk = new Batch({ street: 4 })
    for (const { e, a, b, start, end } of parts) {
      const { p, len, width, dx, dz } = e
      if (e.path) {
        const n = Math.min(128, 2 ** Math.max(0, Math.ceil(Math.log2(len / 3.5))))
        const template = assets['edge' + n].geometry
        const w = e.path === 'pedestrian' ? 5.4 : e.path === 'path' ? 1.83 : 2.61
        const material = e.path === 'steps' ? 3 : e.path === 'path' ? 1 : 2
        const pos = template.attributes.position
        sidewalk.addIndices(template, true)
        for (let i = 0; i < pos.count; i++) {
          const along = (len + 0.86) * pos.getZ(i) + len * 0.5
          const u = w * pos.getX(i),
            x = p.x + dx * along - dz * u,
            z = p.z + dz * along + dx * u
          sidewalk.position.push(x, ground(x, z) - 0.104, z)
          normal(sidewalk.normal, x, z, ground)
          sidewalk.street.push(u + w * 0.5, along, 12, material)
        }
        continue
      }
      const winding = e.name === 'Lombard St' && width < 7
      const local = near && detailedStreet(p.x + (dx * len) / 2, p.z + (dz * len) / 2)
      const n = Math.min(128, 2 ** Math.max(0, Math.ceil(Math.log2((b - a) / (local ? 2.1 : 3.6)))))
      const sample = e.fromY === undefined ? ground : (x, z) => roadHeight(x, z, e)
      const half = width * 0.5
      const path = e.bridge
        ? 1.45
        : e.kind.startsWith('motorway')
          ? 0.85
          : winding
            ? 1.5
            : avenueWidth(e) < 8
              ? 2.66
              : 4.53
      const raised = near && path > 2 && len > 27 && e.fromY === undefined
      for (const side of [0, 1, -1]) {
        if (e.third && side === -1) continue
        const batch = side ? sidewalk : asphalt
        const curb = raised && side !== 0
        const extra = winding ? 0.81 : len < 28 ? 1.58 : 1.08
        const t0 = a - (a === 0 ? extra : 0.015),
          t1 = b + (b === len ? extra : 0.015)
        const count = curb && !local ? Math.max(4, n / 2) : n
        const stations = curb && curbStations(curbCuts(e, side), t0, t1, count)
        const strips = stations ? stations.length - 1 : count
        const template = assets[(curb ? 'curb' : side ? 'edge' : 'lane') + strips].geometry
        const pos = template.attributes.position
        const norm = template.attributes.normal
        // Turning local +Z along a centerline reflects the other axis.
        batch.addIndices(template, !curb || side === 1)
        for (let i = 0; i < pos.count; i++) {
          const fraction = pos.getZ(i) + 0.5
          const at = stations && stations[Math.round(fraction * strips)]
          const t = at ? at.t : t0 + fraction * (t1 - t0)
          const out = pos.getX(i)
          const lateral = curb
            ? side * (half + (out < 0.26 ? out : 0.26 + ((path - 0.26) * (out - 0.26)) / 4.29))
            : side
              ? side * (half + path * 0.5 - 0.14) + pos.getX(i) * path
              : pos.getX(i) * width
          const x = p.x + dx * t - dz * lateral,
            z = p.z + dz * t + dx * lateral
          let front = Math.min(t - start, len - t - end)
          if (local && curb) {
            front = Math.min(t - cornerSetback(e, p, lateral), len - t - cornerSetback(e, e.q, lateral))
          }
          const taper = local ? clamp((front + 0.95) / 1.67, 0, 1) : clamp((front - 1.38) / 3.05, 0, 1)
          const y =
            sample(x, z) +
            (curb
              ? pos.getY(i) - 0.28 * (1 - taper) - (at ? at.drop * clamp(1 - out / 2.05, 0, 1) : 0)
              : side
                ? -0.056
                : 0.004 + 0.002 * (e.id % 5))
          batch.position.push(x, y, z)
          if (curb && Math.abs(norm.getX(i)) > 0.33) {
            const u = side * norm.getX(i)
            batch.normal.push(-dz * u, norm.getY(i), dx * u)
          } else normal(batch.normal, x, z, sample)
          if (!side) {
            batch.street.push(lateral, t, t - start, len - t - end)
            batch.roadKind.push(
              half,
              e.third ? -2 : e.oneway ? -1 : 1,
              e.rail ? 1 : 0,
              winding ? 1 : e.name === 'Ross Aly' ? -2 : local ? -1 : 0,
            )
          } else batch.street.push(Math.abs(lateral) - half, t, front, local ? -1 : 0)
        }
      }
    }
    const deck = asphalt.finish(road, 'Street grid'),
      walk = sidewalk.finish(pavement, 'Sidewalks')
    const meshes = [deck, walk].filter(Boolean)
    for (const mesh of meshes) mesh.layers.set(2)
    scene.add(...meshes)
    return meshes
  }
  // A 49 km horizon, an intermediate relief mesh and a rolling high-resolution patch.
  for (let i = -16; i < 16; i++)
    for (let j = -16; j < 16; j++) {
      const x = (i + 0.5) * 1536,
        z = (j + 0.5) * 1536
      if (Math.abs(x) > 7680 || Math.abs(z) > 7680) block(x, z, 1536, false)
      else
        for (let a = 0; a < 4; a++)
          for (let b = 0; b < 4; b++) {
            const l = x + (a - 1.5) * size,
              t = z + (b - 1.5) * size
            plots.push({ x: l, z: t, low: block(l, t, size, false), parts: groups.get(cell(l, t)) })
          }
    }
  // The coarse landscape never changes shape. Submit the visible tiles in
  // one multi-draw, hiding individual tiles under the rolling detailed mesh.
  const horizon = new T.BatchedMesh(
    landscape.length,
    landscape.reduce((n, g) => n + g.attributes.position.count, 0),
    landscape.reduce((n, g) => n + g.index.count, 0),
    terrain,
  )
  horizon.name = 'Topography'
  horizon.layers.set(2)
  horizon.sortObjects = false
  horizon.receiveShadow = true
  for (const geometry of landscape) horizon.addInstance(horizon.addGeometry(geometry))
  landscape.length = 0
  scene.add(horizon)
  for (const [k, parts] of groups) {
    const i = Math.round(k / 1024),
      j = k - 1024 * i
    if (Math.max(Math.abs(i + 0.5), Math.abs(j + 0.5)) > 20)
      plots.push({ x: (i + 0.5) * size, z: (j + 0.5) * size, parts })
  }
  return (p) => {
    for (const item of plots) {
      const d = (p.x - item.x) ** 2 + (p.z - item.z) ** 2
      if (d < 1170 ** 2 && !item.fine) {
        item.high = block(item.x, item.z, size, true)
        item.fine = true
        if (item.low !== undefined) horizon.setVisibleAt(item.low, false)
      } else if (d > 1300 ** 2 && item.fine) {
        if (item.low !== undefined) horizon.setVisibleAt(item.low, true)
        if (item.high) release(scene, item.high)
        item.fine = false
        item.high = null
      }
      if (item.parts) {
        const lod = !item.fine ? 0 : d < (item.lod === 2 ? 482 : 388) ** 2 ? 2 : 1
        if (lod !== (item.lod || 0)) {
          if (item.streets) for (const o of item.streets) release(scene, o)
          item.lod = lod
          item.streets = lod ? streets(item.parts, lod === 2) : null
        }
        if (item.streets) {
          // The cube probe sees a 192 px horizon. Only tiles near the car
          // need their curb cuts and lane paint projected into that strip.
          const gap = Math.max(Math.abs(p.x - item.x), Math.abs(p.z - item.z)) - size * 0.5
          for (const mesh of item.streets) {
            const reach = mesh.material === pavement ? 58 : 123
            mesh.layers.set(gap < reach ? 2 : 3)
          }
        }
      }
    }
  }
}
