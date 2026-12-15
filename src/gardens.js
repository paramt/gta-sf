// Small planting estimates derived from spectral and lidar observations.
// The compiled stream shares ordinals with the indexed roof survey.
import { mapFile, footprints } from './city.js'

const empty = Object.freeze([])
const stride = 14
let records, starts, pending
const cache = new WeakMap()

async function readGardens() {
  const data = new DataView(await mapFile('gardens'))
  const count = data.getUint32(4, true)
  const size = data.getUint32(8, true)
  if (
    data.getUint32(0) !== 0x53464731 ||
    (footprints && footprints.getUint32(4, true) !== count) ||
    data.byteLength !== 12 + size * stride
  )
    throw new Error('Recompile the gardens for the current building survey')
  const index = new Uint32Array(count + 1)
  let next = 0
  for (let at = 12; at < data.byteLength; at += stride) {
    const id = data.getUint32(at, true)
    if (id < next - 1 || id >= count) throw new Error('Invalid garden section')
    while (next <= id) index[next++] = at
  }
  index.fill(data.byteLength, next)
  records = data
  starts = index
}

export function loadGardens() {
  return (pending ??= readGardens())
}

export function gardensFor(b) {
  if (!starts || b?.ordinal === undefined) return empty
  let at = starts[b.ordinal]
  const end = starts[b.ordinal + 1]
  if (at === end) return empty
  const hit = cache.get(b)
  if (hit) return hit
  const patches = []
  for (; at < end; at += stride) {
    patches.push({
      x: records.getInt16(at + 4, true) * 0.25,
      z: records.getInt16(at + 6, true) * 0.25,
      yaw: records.getInt16(at + 8, true) * 0.0001,
      w: records.getUint8(at + 10) * 0.1,
      d: records.getUint8(at + 11) * 0.1,
      h: records.getUint8(at + 12) * 0.01,
      green: records.getUint8(at + 13) / 255,
    })
  }
  cache.set(b, patches)
  return patches
}
