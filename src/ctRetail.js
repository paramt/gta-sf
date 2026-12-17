import { key, ground } from './city.js'
import { editsFor } from './homeStore.js'
import { Batch, release } from './terrain.js'
import { pool } from './streetLights.js'
import { ctFronts } from './ctDirectory.js'
import { paints, ctMaterial } from './ctLettering.js'
import { ctFront } from './ctTrim.js'

const fronts = new WeakSet()
export function hasCtRetail(b) {
  return fronts.has(b) && !editsFor(b)
}

// Supersede the ordinary retail kit as long as the house editor hasn't
// replaced the frontage. Geometry is streamed and batched by city block.
export function ctRetail(scene, assets, lots) {
  const { shops, alley } = ctFronts(lots)
  const sites = shops.concat(alley)
  const size = 64
  const cells = new Map()
  for (const site of sites) {
    fronts.add(site.b)
    const id = key(site.x, site.z, size)
    if (!cells.has(id))
      cells.set(id, {
        x: (Math.floor(site.x / size) + 0.5) * size,
        z: (Math.floor(site.z / size) + 0.5) * size,
        sites: [],
      })
    cells.get(id).sites.push(site)
  }
  let mat
  function tile(batch, fine) {
    const mesh = batch.finish(mat, fine ? 'Chinatown woodwork' : 'Chinatown shopfronts', !fine)
    if (mesh) {
      if (fine) mesh.layers.set(3)
      scene.add(mesh)
    }
    return mesh
  }
  return (p, time, rebuild) => {
    if (!rebuild) return
    for (const cell of cells.values()) {
      const dist = Math.hypot(cell.x - p.x, cell.z - p.z)
      const active = dist < 191
      if (!active && !cell.built) continue
      const edits = cell.sites.map((s) => (editsFor(s.b) ? '1' : '0')).join('')
      if (cell.built && (cell.edits !== edits || dist > 309)) {
        if (cell.front) release(scene, cell.front)
        if (cell.detail) release(scene, cell.detail)
        cell.front = cell.detail = null
        cell.built = false
      }
      if (active && !cell.built) {
        mat ??= ctMaterial(shops)
        const batch = () => new Batch({ color: 3, uv: 2, ctFinish: 1 })
        const main = batch(),
          fine = batch()
        for (const s of cell.sites) if (hasCtRetail(s.b)) ctFront(s, main, fine)
        cell.front = tile(main, false)
        cell.detail = tile(fine, true)
        cell.edits = edits
        cell.built = true
      }
      if (cell.front) cell.front.visible = active
      if (cell.detail) cell.detail.visible = dist < 103
      if (!active) continue
      for (const { b, x, z, nx, nz, paint, width, blade, street, passage } of cell.sites) {
        if (!hasCtRetail(b)) continue
        const y = ground(x, z)
        const alley = street === 'Ross Aly'
        pool(x + nx * 1.09, z + nz * 1.09, y, Math.min(6, width * 0.66), passage == null ? 0.51 : 0.28, 0)
        if (blade) {
          const offset = alley ? 1.23 : 3.59
          pool(x + nx * offset, z + nz * offset, y, alley ? 5.28 : 7.81, 0.74, paints[paint][4])
        }
      }
    }
  }
}
