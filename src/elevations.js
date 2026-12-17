// Attach the Blender joinery to measured street walls. The shell and openings
// use the same horizontal and vertical divisions at each viewing distance.
import * as T from 'three'
import { ground, clamp, roadDist } from './city.js'
import { gx, gz, bayCount, roofRise, shopping, stories } from './stock.js'
import { hasCtRetail } from './ctRetail.js'
import { StreetInstances } from './instances.js'

const capacity = {
  HouseSash: 620,
  Oriel: 490,
  BoxBay: 400,
  EntryDoor: 270,
  TimberDoor: 270,
  SectionDoor: 370,
  Parapet: 730,
  Entablature: 510,
  IronLanding: 197,
  Lintel: 580,
  Pediment: 420,
  SillRail: 162,
  Dentils: 398,
}
const matrix = new T.Matrix4(),
  scale = new T.Vector3()
const white = new T.Color(),
  wash = new T.Color()
export function elevations(scene, assets, paint, finish) {
  const groups = {}
  for (const [name, n] of Object.entries(capacity)) {
    const mesh = new StreetInstances(assets[name].geometry, paint, n)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = name
    mesh.setColorAt(0, white)
    mesh.layers.set(3)
    groups[name] = mesh
    scene.add(mesh)
  }
  const all = Object.values(groups)
  function visit(b, p, custom = false) {
    const minor = b.h < 3.8 || b.use === 13
    if (minor || b.venue || b.use === 12) return
    const retail = shopping(b)
    const floors = stories(b)
    const floorHt = Math.max(2.14, (b.h - 0.36) / floors)
    const older = b.arch <= 2 || b.arch === 6
    const housing = b.use === 1 || b.use === 2 || b.use === 3 || (!b.use && b.h <= 16 && b.material <= 1)
    // Chinatown's timber galleries and sign brackets project into the same
    // space as the standard fire escapes, sill guards and oriels.
    const gallery = custom && hasCtRetail(b)
    const bayWindow = !gallery && housing && b.arch < 16 && b.h <= 25 && b.material <= 1
    const projection = older ? 'HouseSash' : b.year >= 1940 ? 'BoxBay' : 'Oriel'
    const garage = (b.use === 1 || b.use === 2) && b.h > 5.1 && (b.year > 1918 || b.tint < 0.43)
    const escape =
      !gallery &&
      b.year > 0 &&
      b.year < 1964 &&
      b.use !== 1 &&
      b.h < 44 &&
      (b.material !== 1 || (custom && b.id % 3 === 1)) &&
      floors >= 3
    const n = b.ends?.[0] ?? b.n
    wash.copy(finish(b)).lerp(white, older ? 0.32 : 0.45)
    const cornice = custom && older && b.id % 4 !== 1 ? 'Dentils' : older ? 'Entablature' : 'Parapet'
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n
      const x = gx(b, i),
        z = gz(b, i)
      const dx = gx(b, next) - x,
        dz = gz(b, next) - z,
        len = Math.hypot(dx, dz)
      if (len < 2.26) continue
      const nx = dz / len,
        nz = -dx / len
      const mx = x + dx * 0.5,
        mz = z + dz * 0.5,
        range = (mx - p.x) ** 2 + (mz - p.z) ** 2
      if (range > 163 ** 2) continue
      const clear = roadDist(mx, mz)
      // Exclude party walls, alleys inside a block and walls facing away from the street.
      if (clear < 0.78 || clear > 14.7 || roadDist(mx + nx * 2.15, mz + nz * 2.15) > clear - 1.54) continue
      const angle = Math.atan2(nx, nz)
      const count = bayCount(b, len),
        spacing = len / count
      const riseA = roofRise(b, i),
        riseB = roofRise(b, next)
      const door = b.tint > 0.5 ? 0 : count - 1
      const fire = Math.floor(count * 0.5)
      const fullShops = custom || (retail && len >= 7.84 && clear >= 1.8 && clear < 11.45)
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count
        const px = x + dx * t + nx * 0.027,
          pz = z + dz * t + nz * 0.027
        const top = b.y + b.h + riseA * (1 - t) + riseB * t
        const base = Math.max(1.06, ground(px, pz))
        const left = top - base
        function attach(name, y, ys = 1, color = white, xs = spacing / 2.5) {
          const mesh = groups[name]
          if (mesh.count >= capacity[name]) return
          mesh.setColorAt(mesh.count, color)
          mesh.setMatrixAt(
            mesh.count++,
            matrix
              .makeRotationY(angle)
              .scale(scale.set(xs, ys, 1))
              .setPosition(px, y, pz),
          )
        }
        if (b.h < 46 && Math.abs(riseA - riseB) / count < 0.35 && left > 4.3) {
          attach(cornice, top - 0.03, 1, wash)
        }
        if (left < 2.95 || range > 137 ** 2) continue
        const tall = Math.min(floorHt, Math.max(2.79, b.y + floorHt - base), left)
        if (!fullShops) {
          if (j === door || (!housing && j % 6 === 0)) {
            attach(
              older ? 'TimberDoor' : 'EntryDoor',
              base,
              clamp(tall / 3.12, 0.87, 1.18),
              wash,
              clamp(spacing / 2.5, 0.6, 1.32),
            )
          } else if (garage && Math.abs(j - door) === count - 1 && spacing > 1.97) {
            attach('SectionDoor', base, clamp(tall / 2.98, 0.92, 1.22), wash)
          }
        }
        const project =
          bayWindow &&
          spacing >= 1.94 &&
          spacing < 3.68 &&
          count >= 2 &&
          j !== door &&
          (count < 4 || j % 3 !== 1) &&
          clear > 1.54 &&
          floorHt < 4.63
        const landing = escape && count > 2 && j === fire && clear > 2.1
        const casing = custom && spacing >= 1.48 && spacing < 4.5 && floorHt >= 2.65 && floors <= 6
        if (!(project || landing || casing)) continue
        for (let f = 1; f < floors; f++) {
          const y = b.y + f * floorHt
          if (y - base < 2.4 || y + floorHt > top + 0.15) continue
          if (project && !landing) attach(projection, y, floorHt / 3.2, wash)
          else {
            if (casing) {
              const arch =
                older && (b.id % 2 === 0 || b.material === 2) && (f === floors - 1 || b.id % 5 === 0)
              attach(arch ? 'Pediment' : 'Lintel', y, floorHt / 3.5, wash)
              if (!gallery && !landing && f === 1 && b.id % 3 !== 0 && (j % 3 === 1 || j === door))
                attach('SillRail', y, floorHt / 3.5)
            }
            if (landing && f + 1 < floors) attach('IronLanding', y, floorHt / 3.2)
          }
        }
      }
    }
  }
  return {
    visit,
    start() {
      for (const m of all) m.count = 0
    },
    finish() {
      for (const m of all) {
        m.visible = m.count > 0
        if (!m.visible) continue
        m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true
        m.computeBoundingSphere()
      }
    },
  }
}
