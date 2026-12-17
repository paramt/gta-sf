import * as T from 'three'
import { night } from './surfaces.js'
import { pool } from './streetLights.js'
import { editsFor } from './homeStore.js'
import { sidewalkParties } from './northLines.js'
import { summerCast } from './northGuests.js'

const lights = [0xff295e, 0x10fff2, 0xff9240, 0xb77dff]

// The stanchions, velvet ropes and guest lists follow the slope of each
// doorstep. Bake the matrices once, then stream the visible runs in four draws.
function barriers(scene, clubs) {
  const surface = new T.MeshStandardMaterial({ roughness: 0.32, metalness: 0.33 })
  const brass = new T.Color(0xffc460),
    velvet = new T.Color(0xca1532),
    black = new T.Color(0x261a2a)
  const cylinder = new T.CylinderGeometry(1, 1, 1, 10)
  const cube = new T.BoxGeometry(1, 1, 1)
  const mat = new T.MeshBasicMaterial({ toneMapped: false })
  const board = document.createElement('canvas')
  board.width = 512
  board.height = 256
  const pen = board.getContext('2d')
  pen.fillStyle = '#150e19'
  pen.fillRect(0, 0, 512, 256)
  pen.strokeStyle = pen.fillStyle = '#ffd387'
  pen.lineWidth = 6
  pen.strokeRect(14, 14, 484, 228)
  pen.textAlign = 'center'
  pen.font = 'italic bold 52px Georgia,serif'
  pen.fillText('Tonight', 256, 86)
  pen.font = '900 63px system-ui'
  pen.fillText('GUEST LIST', 256, 158)
  pen.font = 'bold 33px system-ui'
  pen.fillText('—   2 1  +   —', 256, 211)
  const map = new T.CanvasTexture(board)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const types = [
    [cylinder, surface],
    [cube, surface],
    [cube, mat],
    [new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map })],
  ]
  const up = new T.Vector3(0, 1, 0),
    vec = new T.Vector3(),
    object = new T.Object3D()
  for (const g of clubs) {
    g.pieces = []
    const accent = new T.Color(lights[g.accent]).multiplyScalar(2.8)
    function piece(type, color, x, y, z, w, h, d, axis) {
      object.position.set(x, y, z)
      object.scale.set(w, h, d)
      if (axis) object.quaternion.setFromUnitVectors(up, axis)
      else object.rotation.set(0, g.yaw, 0)
      object.updateMatrix()
      g.pieces.push({ type, color, matrix: object.matrix.clone() })
    }
    for (const row of g.ropes) {
      let prev
      for (const point of row) {
        const { x, y, z } = point
        piece(0, black, x, y + 0.022, z, 0.145, 0.043, 0.145)
        piece(0, brass, x, y + 0.053, z, 0.109, 0.048, 0.109)
        piece(0, brass, x, y + 0.483, z, 0.021, 0.88, 0.021)
        piece(0, brass, x, y + 0.91, z, 0.051, 0.072, 0.051)
        piece(2, accent, x, y + 0.947, z, 0.058, 0.018, 0.058)
        if (prev) {
          let a = prev.x,
            b = prev.y + 0.879,
            c = prev.z
          for (let k = 1; k <= 7; k++) {
            const f = k / 7
            const u = prev.x + (x - prev.x) * f,
              v = prev.y + (y - prev.y) * f + 0.879 - 0.75 * f * (1 - f),
              w = prev.z + (z - prev.z) * f
            vec.set(u - a, v - b, w - c)
            piece(
              0,
              velvet,
              (u + a) * 0.5,
              (v + b) * 0.5,
              (w + c) * 0.5,
              0.026,
              vec.length() + 0.005,
              0.026,
              vec.normalize(),
            )
            a = u
            b = v
            c = w
          }
        }
        prev = point
      }
    }
    const {
      x,
      y,
      z,
      site: { nx, nz },
    } = g
    const mount = (type, color, u, v, h, w, l, d) =>
      piece(type, color, x + nz * u + nx * v, y + h, z - nx * u + nz * v, w, l, d)
    mount(1, black, 0, 0.27, 0.513, 0.61, 1, 0.35)
    mount(1, brass, 0, 0.27, 1.05, 0.659, 0.04, 0.4)
    mount(3, unchanged, 0, 0.45, 0.76, 0.56, 0.28, 1)
    for (const k of [-1, 1]) {
      mount(2, accent, k * 0.287, 0.451, 0.422, 0.016, 0.72, 0.019)
      mount(2, accent, k * 0.687, -0.74, 1.063, 0.028, 2.123, 0.037)
      mount(1, brass, k * 0.736, -0.74, 1.063, 0.026, 2.124, 0.043)
    }
    mount(2, accent, 0, -0.74, 2.125, 1.4, 0.023, 0.037)
  }
  const batches = types.map(([geom, material], i) => {
    const max = clubs.reduce((n, g) => n + g.pieces.filter((o) => o.type === i).length, 0)
    const mesh = new T.InstancedMesh(geom, material, max)
    mesh.name = ['Club ropes', 'Door stands', 'Door lights', 'Guest lists'][i]
    mesh.layers.set(3)
    mesh.layers.enable(5)
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  })
  return () => {
    for (const mesh of batches) mesh.count = 0
    for (const g of clubs)
      if (g.show)
        for (const part of g.pieces) {
          const mesh = batches[part.type]
          mesh.setMatrixAt(mesh.count, part.matrix)
          mesh.setColorAt(mesh.count++, part.color)
        }
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
    }
  }
}
const unchanged = new T.Color(1, 1, 1)
export function northCrowds(scene, assets, lots, stages) {
  const walkers = [],
    guests = []
  const { groups, clubs } = sidewalkParties(lots, stages)
  let cast, posts, previous
  function update(p, t, rebuild) {
    // Sunsets have shorter lines. The band and door staff stay on duty.
    const level = Math.round(night.value * 50) / 50
    if (rebuild || previous !== level) {
      previous = level
      guests.length = 0
      let nearby = false
      for (const g of groups) {
        g.active = level > 0.22 && !editsFor(g.site.b)
        const d2 = (p.x - g.x) ** 2 + (p.z - g.z) ** 2
        g.show = g.active && d2 < 116 ** 2
        if (g.club) {
          if (rebuild && d2 < 170 ** 2) pool(g.x, g.z, g.y, 5.1, 1.25, [3, 1, 2, 5][g.accent])
          if (g.show) nearby = true
        }
        for (const a of g.guests) {
          a.active = g.active && level >= a.level
          if (!a.active || !g.show) continue
          a.d2 = (p.x - a.x) ** 2 + (p.z - a.z) ** 2
          guests.push(a)
        }
      }
      if (guests.length > 224) guests.sort((a, b) => a.d2 - b.d2)
      if (nearby) posts ??= barriers(scene, clubs)
      posts?.()
    }
    if (guests.length || walkers.length) cast ??= summerCast(scene, assets)
    cast?.(guests, walkers, p, t)
  }
  function occupied(x, z) {
    return groups.some(({ site }) => {
      const dx = x - site.x,
        dz = z - site.z
      return (
        Math.abs(dx * site.nz - dz * site.nx) < site.width * 0.5 + 0.14 &&
        Math.abs(dx * site.nx + dz * site.nz) < site.setback + 0.18
      )
    })
  }
  return { guests, walkers, stages, clubs, groups, update, occupied }
}
