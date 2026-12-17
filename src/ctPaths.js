// Walk the clear strip between the merchandise and the curb. Survey this
// once after the street props have registered their footprints. Each pair
// of samples costs two floats per half metre for the life of the block.
import { roads, inChinatown, inNorthBeach, clamp } from './city.js'
import { contactVector } from './districts.js'

const corridors = new Set(['Grant Ave', 'Stockton St', 'Waverly Pl', 'California St'])
const alternatives = [0.86, 0.69, 1.03, 0.52, 1.2, 0.35, 1.39, 0.18, 1.58, 0.01, 1.77, -0.14]
export function fitSidewalks(lots) {
  for (const r of roads) {
    if (r.len < 22) continue
    const market = corridors.has(r.name) && inChinatown(r.p.x, r.p.z)
    r.promenade = !market && inNorthBeach(r.p.x, r.p.z) && r.width >= 7.5
    if (!market && !r.promenade) continue
    const n = Math.ceil(r.len * 2)
    const paths = []
    for (const side of [-1, 1]) {
      const samples = new Float32Array(n + 1)
      for (let i = 0; i <= n; i++) {
        const t = (i * r.len) / n
        const a = r.p.x + t * r.dx,
          b = r.p.z + t * r.dz
        let best = 0.14
        for (const inset of alternatives) {
          const offset = side * (r.width * 0.5 + inset)
          const x = a - r.dz * offset,
            z = b + r.dx * offset
          if (!lots.blocks(x, z)?.some((v) => contactVector(v, x, z, 0.39))) {
            best = inset
            break
          }
        }
        samples[i] = best
      }
      // Ease out early for a post or crate instead of stepping sideways at its base.
      const path = new Float32Array(n + 1)
      for (let i = 0; i <= n; i++) {
        let lo = 0.86,
          hi = 0.86
        for (let j = Math.max(0, i - 4); j <= Math.min(n, i + 4); j++) {
          const falloff = Math.max(0, Math.abs(j - i) - 1) * 0.22
          lo = Math.min(lo, samples[j] + falloff)
          hi = Math.max(hi, samples[j] - falloff)
        }
        path[i] = samples[i] > 0.86 ? hi : samples[i] < 0.86 ? lo : hi + lo - 0.86
      }
      paths.push(path)
    }
    r.walkPaths = paths
  }
}

export function pathOffset(edge, t) {
  const { r, offset, dir } = edge
  const path = r.walkPaths[offset * dir < 0 ? 0 : 1]
  const k = clamp((dir > 0 ? t : r.len - t) / r.len, 0, 1) * (path.length - 1)
  const j = Math.min(Math.floor(k), path.length - 2)
  let inset = path[j] + (path[j + 1] - path[j]) * (k - j)
  // Separate opposing foot traffic, leaving the storefront side for queues.
  if (r.promenade) inset += offset > 0 ? -0.36 : 0.18
  // Join the ordinary intersection arcs at their exact endpoints.
  const amount = clamp((Math.min(t, r.len - t) - r.width * 0.5 - 2.3) * 0.43, 0, 1)
  return (Math.sign(offset) * (r.width * 0.5 + inset) - offset) * amount
}
