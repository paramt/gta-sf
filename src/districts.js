import { backdrop } from './blocks.js'
import { elevations } from './elevations.js'
import { residential } from './residential.js'
import { editsFor } from './homeStore.js'
import * as T from 'three'
import { footprints, clamp, key, ground, heightAt, venues, nearest, roadDist, geo } from './city.js'
import { storefronts as retail } from './frontages.js'
import { hasNorthRetail } from './northRetail.js'
import { dogpatchBuilding } from './dpBlocks.js'
import { hasCtRetail } from './ctRetail.js'
import { Batch, release } from './terrain.js'
import { buildingMaterials } from './surfaces.js'

import { readStock, gx, gz, roofRise, stories, bayCount, shopping } from './stock.js'
export { gx, gz } from './stock.js'
const facades = [
  '#c9c1a9',
  '#c6afa2',
  '#c5c8be',
  '#c4b3a6',
  '#e3d7bf',
  '#b6c3c0',
  '#cfb28c',
  '#d7ddd3',
  '#a27c67',
  '#cca88a',
  '#b6bac3',
  '#dcdada',
].map((s) => new T.Color(s))
const towers = ['#b8c8c8', '#b9b2a9', '#b0b6b9', '#beb8ac', '#e1d9ca', '#7194a7', '#9ca4a8', '#cbccbb'].map(
  (s) => new T.Color(s),
)

// Minimum displacement in the ground plane. Wall collisions and visible walls share the surveyed rings.
// Crossing a second boundary inside a footprint puts the player in a courtyard.
export function contactVector(b, x, z, radius) {
  if (b.schedule && !b.schedule.active) return
  const xx = x - b.x,
    zz = z - b.z
  if (xx * xx + zz * zz > (b.r + radius) ** 2) return
  if (b.shop && editsFor(b.shop)) return
  if (b.offset !== undefined) {
    let inside = false,
      dx = 0,
      dz = 0,
      best = Infinity
    let start = 0
    for (let j = 0; j < (b.ends ? b.ends.length : 1); j++) {
      const end = b.ends ? b.ends[j] : b.n
      let a = gx(b, end - 1),
        d = gz(b, end - 1)
      for (let i = start; i < end; i++) {
        const c = gx(b, i),
          e = gz(b, i)
        const u = c - a,
          v = e - d
        if (d > z !== e > z && x < a + ((z - d) * u) / v) inside = !inside
        const t = clamp(((x - a) * u + (z - d) * v) / (u * u + v * v || 1), 0, 1)
        const sx = x - a - u * t,
          sz = z - d - v * t,
          dist = sx * sx + sz * sz
        if (dist < best) {
          best = dist
          dx = sx
          dz = sz
        }
        a = c
        d = e
      }
      start = end
    }
    if (!inside && best >= radius * radius) return
    const k = ((inside ? -1 : 1) * radius) / Math.max(0.000001, Math.sqrt(best)) - 1
    return { x: dx * k, z: dz * k }
  }
  const u = xx * b.c - zz * b.s,
    v = xx * b.s + zz * b.c
  const dx = b.w + radius - Math.abs(u),
    dz = b.d + radius - Math.abs(v)
  if (dx <= 0 || dz <= 0) return
  if (dx < dz) return { x: (u >= 0 ? dx : -dx) * b.c, z: (u >= 0 ? -dx : dx) * b.s }
  return { x: (v >= 0 ? dz : -dz) * b.s, z: (v >= 0 ? dz : -dz) * b.c }
}

function storefronts(rows) {
  const anchors = [
    ['diner', 'Sundial Diner', -122.4202, 37.8001],
    ['arcade', 'Pixel Pier', -122.4165, 37.8067],
    ['gallery', 'Chromatic', -122.425, 37.7765],
    ['club', 'Club Luna', -122.4215, 37.762],
    ['penthouse', 'Bayview Loft', -122.4095, 37.7925],
    ['garage', 'Westside Customs', -122.478, 37.763],
  ]
  for (const [id, name, lon, lat] of anchors) {
    const target = geo(lon, lat)
    let score = Infinity,
      front
    for (const b of rows) {
      if (b.special || !b.style || b.w < 3.3 || b.h < 6.4) continue
      const a = Math.hypot(b.x - target.x, b.z - target.z)
      if (a > score) continue
      let depth = -Infinity
      for (let i = 0; i < b.n; i++) depth = Math.max(depth, (gx(b, i) - b.x) * b.s + (gz(b, i) - b.z) * b.c)
      const x = b.x + b.s * (depth + 0.33),
        z = b.z + b.c * (depth + 0.33)
      const clear = roadDist(x, z)
      if (clear < 2.2 || clear > 10.3) continue
      const street = nearest(x, z)
      if (street.t < 5 || street.road.len - street.t < 5) continue
      const slope = Math.abs(heightAt(x + b.c * 2, z - b.s * 2) - heightAt(x - b.c * 2, z + b.s * 2))
      const cost = a + slope * 93 + (shopping(b) ? 0 : 27) + Math.abs(clear - 4) * 4
      if (cost < score) {
        score = cost
        const k = street.side > 0 ? 1 : -1
        const { dx, dz, width } = street.road
        front = {
          id,
          name,
          x: x + 1.68 * b.s,
          z: z + 1.68 * b.c,
          doorX: x,
          doorZ: z,
          angle: b.yaw,
          parking: {
            x: street.x - dz * k * width * 0.259,
            z: street.z + dx * k * width * 0.259,
            angle: Math.atan2(-dx * k, -dz * k),
          },
          building: b,
        }
      }
    }
    front.building.venue = true
    venues.push(front)
  }
}

// These surveyed supports are already part of the Blender spans. Their
// street-level collisions belong to the physics decks rather than the ground.
const spanSupports = new Set([
  -1330832666, -1560010162, -1560010163, -1560010164, -1560010165, -237735191, -432712476, -432712477,
  -432712479,
])

export function cityLots() {
  const cells = new Map(),
    tiles = new Map(),
    all = [],
    tall = []
  function index(b) {
    const range = b.r + 1.6
    for (let i = Math.floor((b.x - range) / 32); i <= Math.floor((b.x + range) / 32); i++)
      for (let j = Math.floor((b.z - range) / 32); j <= Math.floor((b.z + range) / 32); j++) {
        const k = i * 2048 + j
        if (!cells.has(k)) cells.set(k, [])
        cells.get(k).push(b)
      }
  }
  function collider(x, z, width, depth, angle = 0, shop, schedule) {
    index({
      shop,
      schedule,
      x,
      z,
      w: width / 2,
      d: depth / 2,
      r: Math.hypot(width, depth) / 2,
      s: Math.sin(angle),
      c: Math.cos(angle),
    })
  }
  const blocks = (x, z) => cells.get(key(x, z, 32))
  readStock((b) => {
    const { x, z } = b
    if (b.id === 123996 || b.id === 77966 || b.id === 162944) {
      // Obsolete yard sheds and solid crane envelopes predate the public slipway.
      b.special = { name: 'Crane Cove Park' }
    } else if (b.id === 1311 || b.id === 5675 || b.id === 142454 || b.id === 163941 || b.id === 162205) {
      // Old decks and sheds span the new public streets at Pier 70.
      b.special = { name: 'Pier 70' }
    } else if (b.id === 1173 || b.id === 1420 || b.id === 33195 || b.id === 170451 || b.id === 171933) {
      // Former oil tanks and ancillary plant on the new Power Station grid.
      b.special = { name: 'Potrero Power Station' }
    } else if (b.id === 775) {
      // The garage roof is the public plaza. Its deck, paths, and individual
      // colliders are supplied by Portsmouth Square.
      b.special = { name: 'Portsmouth Square Garage' }
    } else if (spanSupports.has(b.id)) {
      b.special = { name: b.name || 'Bridge support' }
    } else index(b)
    all.push(b)
    if (b.h >= 30) {
      tall.push(b)
      return
    }
    const k = key(x, z, 192)
    let tile = tiles.get(k)
    if (!tile) {
      tile = { x: Math.floor(x / 192) * 192 + 96, z: Math.floor(z / 192) * 192 + 96, items: [], lod: 0 }
      tiles.set(k, tile)
    }
    tile.items.push(b)
  })
  storefronts(all)
  return { blocks, collider, all, tiles: [...tiles.values()], tall }
}
const heritage = [
  '#dfd6be',
  '#b1c9c0',
  '#81999b',
  '#d7bd98',
  '#af9692',
  '#7c938e',
  '#bda491',
  '#b0b3bf',
  '#cfc3af',
  '#cdb497',
  '#d5c1b4',
  '#c9cdc3',
].map((c) => new T.Color(c))
const render = ['#ece2c8', '#ddd4c7', '#c5bcac', '#cca994', '#d7d6cd', '#d2bf9f', '#d2c8c0', '#eccda6'].map(
  (c) => new T.Color(c),
)
// Residential paint is a visual estimate where OSM has no building colour.
// Use the same colour at the front, on party walls, and in the distant LOD.
const western = [
  '#a6bfc0',
  '#e9cfaa',
  '#c5caca',
  '#deb294',
  '#c4d3b8',
  '#f3ead7',
  '#a6b8c5',
  '#ede8db',
  '#9dafa4',
  '#d4b1a7',
  '#cbcbc4',
  '#f3dbac',
  '#98b3bd',
  '#eddbcb',
  '#dbc593',
  '#f4f1e8',
].map((s) => new T.Color(s))
const painted = [
  '#638985',
  '#9d6a5b',
  '#809cab',
  '#bea276',
  '#506873',
  '#a5b59c',
  '#ad8d9a',
  '#5e7a90',
  '#c9a559',
  '#86aaa8',
  '#b18c75',
  '#829683',
  '#d6ba9f',
  '#92ada3',
  '#ced0b1',
  '#ece4d0',
].map((s) => new T.Color(s))
const decode = (k) =>
  new T.Color().setRGB((k >> 11) / 31, ((k >> 5) & 63) / 63, (k & 31) / 31, T.SRGBColorSpace)
// Schemes for the long elevations facing Columbus. Retain mapped building
// colours and any paint applied in the house editor.
const columbus = new Map(
  [
    [13687, 0xefe2be],
    [1781, 0xca8666],
    [7619, 0x93b4ad],
    [2980, 0xcacfb8],
    [17254, 0xe5ba75],
    [3161, 0xe3b29c],
    [70185, 0xd9b085],
    [4581, 0xa1b0b2],
    [34858, 0xf5e4ca],
    [13801, 0xd4a683],
    [14387, 0xe8cca4],
    [6131, 0xe3d0ae],
  ].map(([id, rgb]) => [id, new T.Color(rgb)]),
)
export function finish(b) {
  const paint = editsFor(b)?.wall
  if (paint) return new T.Color(paint)
  const local = dogpatchBuilding(b)
  if (local) return local.paint
  if (b.paint) return decode(b.paint)
  if (columbus.has(b.id)) return columbus.get(b.id)
  if (b.h < 19.5 && (b.use === 1 || b.use === 2)) {
    const color = (b.tint * 13.51) % 1
    if ((b.arch === 1 || b.arch === 2) && b.tint < 0.72) return painted[Math.floor(color * painted.length)]
    if (b.year >= 1940 || b.x < -1800 || b.z > 3200) return western[Math.floor(color * western.length)]
  }
  const colors =
    b.arch >= 16 || b.h > 38
      ? towers
      : b.arch === 1 || b.arch === 2 || b.arch === 6
        ? heritage
        : b.arch === 3 || b.arch === 4
          ? render
          : facades
  return colors[Math.floor(b.tint * colors.length)]
}

// Indexed roof vertices and offsets are compiled in Blender. Both the
// distant and close street views retain the very same perimeter and elevation.
function shells(list, material) {
  const batch = new Batch({ color: 3, facade: 4, section: 4, eaves: 1 })
  for (const b of list) {
    if (b.special) continue
    const { h, y, nv, nt, n, offset, tri } = b
    const top = batch.count
    const floors = stories(b)
    const { r, g, b: blue } = finish(b)
    const roof = b.roofColor ? decode(b.roofColor) : null
    const facadeClass =
      b.arch +
      32 * b.material +
      (shopping(b) ? 256 : 0) +
      (b.use === 13 || b.h < 3.4 ? 512 : 0) +
      (hasNorthRetail(b) || hasCtRetail(b) ? 1024 : 0)
    for (let i = 0; i < nv; i++) {
      batch.position.push(gx(b, i), y + h + roofRise(b, i), gz(b, i))
      batch.normal.push(0, 1, 0)
      batch.facade.push(0, h + 1, b.tint, h)
      batch.eaves.push(h)
      batch.section.push(-1, floors, 1, roof ? 1 : 0)
      batch.color.push(roof?.r ?? r, roof?.g ?? g, roof?.b ?? blue)
    }
    for (let k = 0; k < 3 * nt; k++) {
      batch.faces.push(
        top + (nv > 256 ? footprints.getUint16(tri + 2 * k, true) : footprints.getUint8(tri + k)),
      )
    }
    let start = 0
    const base = Math.max(8, Math.min(40, b.r * 0.19))
    for (const end of b.ends || [n]) {
      for (let k = start; k < end; k++) {
        const a = top + k,
          i = top + (k === end - 1 ? start : k + 1)
        const x = batch.position[a * 3],
          z = batch.position[a * 3 + 2]
        const u = batch.position[i * 3],
          v = batch.position[i * 3 + 2]
        const len = Math.hypot(u - x, v - z)
        if (len < 0.01) continue
        const nx = (v - z) / len,
          nz = (x - u) / len
        const ht1 = batch.position[3 * a + 1],
          ht2 = batch.position[3 * i + 1]
        const m = batch.count
        const count = bayCount(b, len)
        batch.position.push(x, y - base, z, u, y - base, v, u, ht2, v, x, ht1, z)
        for (let j = 0; j < 4; j++) {
          batch.normal.push(nx, 0, nz)
          batch.color.push(r, g, blue)
          batch.facade.push(
            j === 1 || j === 2 ? len : 0,
            j < 2 ? -base : j === 2 ? ht2 - y : ht1 - y,
            b.tint,
            h,
          )
          batch.eaves.push(Math.min(ht1, ht2) - y)
          batch.section.push(len, floors, count, facadeClass)
        }
        batch.faces.push(m, m + 2, m + 1, m, m + 3, m + 2)
      }
      start = end
    }
  }
  return batch.finish(material, 'Surveyed façades', true)
}
function rooftopUnits(scene, assets, lots, paint) {
  const groups = new Map(),
    matrix = new T.Matrix4(),
    scale = new T.Vector3()
  const white = new T.Color()
  for (const b of lots.all) {
    if (!b.boxes || b.special) continue
    for (const [x, z, w, d, height] of b.boxes) {
      const label = height > 25 ? 'LiftHead' : 'RoofEnclosure'
      const bucket = key(b.x, b.z, 768) * 2 + (height > 25 ? 1 : 0)
      if (!groups.has(bucket)) groups.set(bucket, { label, parts: [] })
      groups.get(bucket).parts.push({ b, x, z, w, d, height })
    }
  }
  const list = []
  for (const { label, parts } of groups.values()) {
    const group = new T.InstancedMesh(assets[label].geometry, paint, parts.length)
    group.name = label
    group.layers.set(3)
    group.castShadow = group.receiveShadow = true
    for (const [i, { b, x, z, w, d, height }] of parts.entries()) {
      group.setMatrixAt(
        i,
        matrix
          .makeRotationY(b.yaw)
          .scale(scale.set(w * 0.1, height * 0.1, d * 0.1))
          .setPosition(b.x + x * 0.1, b.y + b.h, b.z + z * 0.1),
      )
      group.setColorAt(i, white.setScalar(0.69 + 0.29 * b.tint))
    }
    group.computeBoundingSphere()
    scene.add(group)
    list.push(group)
  }
  return (p) => {
    for (const group of list) {
      const { center, radius } = group.boundingSphere
      group.visible = (p.x - center.x) ** 2 + (p.z - center.z) ** 2 < (755 + radius) ** 2
    }
  }
}

export function districts(scene, assets, lots) {
  const { paint, shell, house, apron } = buildingMaterials()
  const houses = residential(scene, assets, house, apron, finish)
  const storefront = retail(scene, assets, paint, gx, gz)
  const joinery = elevations(scene, assets, paint, finish)
  const distant = backdrop(scene, lots.tiles, finish)
  const plant = rooftopUnits(scene, assets, lots, paint)
  // One city-wide mesh put every tower into every shadow and reflection,
  // including probe faces looking away from downtown. Keep the full survey
  // at the horizon but allow each camera to reject whole groups of towers.
  const skyline = new Map()
  for (const b of lots.tall) {
    const id = key(b.x, b.z, 576)
    if (!skyline.has(id)) skyline.set(id, [])
    skyline.get(id).push(b)
  }
  for (const group of skyline.values()) {
    const towers = shells(group, shell)
    if (towers) scene.add(towers)
  }
  function visit(b, p) {
    if (b.special || (b.x - p.x) ** 2 + (b.z - p.z) ** 2 > (145 + b.r * 0.5) ** 2) return
    if (dogpatchBuilding(b)) return
    const custom = hasNorthRetail(b) || hasCtRetail(b)
    if (!custom && houses.visit(b, p)) return
    joinery.visit(b, p, custom)
    if (!custom && shopping(b) && b.use !== 13) storefront.visit(p, b)
  }
  function update(p) {
    plant(p)
    houses.start()
    joinery.start()
    storefront.start()
    for (const b of lots.tall) visit(b, p)
    for (const tile of lots.tiles) {
      const d = (p.x - tile.x) ** 2 + (p.z - tile.z) ** 2
      if (!tile.lod && d < 1030 ** 2) {
        tile.mesh = shells(tile.items, shell)
        if (tile.mesh) scene.add(tile.mesh)
        tile.lod = 1
      } else if (tile.lod && d > 1160 ** 2) {
        if (tile.mesh) release(scene, tile.mesh)
        tile.mesh = null
        tile.lod = 0
      }
      // Leave distant low-rise walls out of local street reflections.
      if (tile.mesh) {
        tile.mesh.layers.enable(3)
        if (d < 404 ** 2) tile.mesh.layers.enable(0)
        else tile.mesh.layers.disable(0)
      }
      if (d < 332 ** 2) for (const b of tile.items) visit(b, p)
    }
    distant(p, p.y - ground(p.x, p.z) > 41)
    joinery.finish()
    houses.finish()
    storefront.finish()
  }
  update.refresh = (b) => {
    const tile = lots.tiles.find((t) => t.lod && t.items.includes(b))
    if (!tile) return
    if (tile.mesh) release(scene, tile.mesh)
    tile.mesh = null
    tile.lod = 0
  }
  return update
}
