// DataSF base addresses, grouped by house number. The two typed arrays below
// link a surveyed building to its (possibly multiple) municipal addresses.
// Keep the city in packed form and decode labels and street projections on demand.
import { footprints, mapFile, nearest, project, roadsNear } from './city.js'

const STRIDE = 14
const methods = ['pointOnly', 'inside', 'parcel', 'nearby']
let table, pending
const cache = new WeakMap()

const types = {
  street: 'st',
  avenue: 'ave',
  av: 'ave',
  boulevard: 'blvd',
  road: 'rd',
  drive: 'dr',
  highway: 'hwy',
  alley: 'aly',
  court: 'ct',
  terrace: 'ter',
  place: 'pl',
  circle: 'cir',
  lane: 'ln',
  plaza: 'plz',
  saint: 'st',
}
const ordinals = new Map(
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'
    .split(' ')
    .map((word, i) => [word, i + 1]),
)
ordinals.set('thirtieth', 30)
ordinals.set('fortieth', 40)
const tens = { twenty: 20, thirty: 30, forty: 40 }
function streetKey(street) {
  return street
    .trim()
    .toLowerCase()
    .replace(/[.’']/g, '')
    .replace(/^the\s+/, '')
    .replace(/^(n|s|e|w)\s+/, (_, dir) => ({ n: 'north ', s: 'south ', e: 'east ', w: 'west ' })[dir])
    .replace(/^(?:(twenty|thirty|forty)[ -])?([a-z]+)\b/, (all, ten, word) =>
      ordinals.has(word) ? String((tens[ten] || 0) + ordinals.get(word)) : all,
    )
    .replace(/^0+(?=\d)/, '')
    .replace(/^(\d+)(?:st|nd|rd|th)\b/, '$1')
    .replace(/^(\d+)\b/, '$1/')
    .replace(/\b[a-z]+\b/g, (word) => (Object.hasOwn(types, word) ? types[word] : word))
    .replace(/[\s-]+/g, '')
}

async function readIndex() {
  const file = await mapFile('addresses')
  const header = new DataView(file)
  const buildings = header.getUint32(4, true)
  const rows = header.getUint32(8, true)
  const size = header.getUint32(12, true)
  if (
    header.getUint32(0) !== 0x53464131 ||
    file.byteLength !== 16 + size + rows * STRIDE ||
    (footprints && footprints.getUint32(4, true) !== buildings)
  )
    throw new Error('Recompile the address index for the current building survey')
  const [streets, suffixes] = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 16, size)))
  const data = new DataView(file, 16 + size)
  const first = new Int32Array(buildings).fill(-1)
  const next = new Int32Array(rows)
  for (let i = rows - 1; i >= 0; --i) {
    const building = data.getUint32(STRIDE * i + 8, true)
    if (building === 0xffffffff) continue
    if (building >= buildings) throw new Error('Invalid address section')
    next[i] = first[building]
    first[building] = i
  }
  table = { rows, streets, suffixes, keys: streets.map(streetKey), first, next, data }
}

export async function loadAddresses() {
  pending ??= readIndex()
  await pending
}

function read(i) {
  const { data, streets, suffixes } = table
  const row = STRIDE * i
  const n = data.getUint16(row, true)
  const suffix = suffixes[data.getUint8(row + 12)]
  const number = String(n) + (/^\d/.test(suffix) ? '-' : '') + suffix
  const street = streets[data.getUint16(row + 2, true)]
  return {
    number,
    street,
    label: number + ' ' + street,
    x: data.getInt16(row + 4, true) / 4,
    z: data.getInt16(row + 6, true) / 4,
    confidence: methods[data.getUint8(row + 13)],
  }
}

const accessible = (e) => e.p.main && !e.kind.startsWith('motorway')

// At a corner, prefer the named approach. Where the address is on a
// pedestrian lane, route drivers to the nearest connected surface street.
function approach(a) {
  let named, close
  for (const e of roadsNear(a.x, a.z, 85)) {
    if (!accessible(e)) continue
    const p = project(a.x, a.z, e)
    if (e.name === a.street && p.d < 85 && (!named || p.d < named.d)) named = p
    if (!close || p.d < close.d) close = p
  }
  return named || close || nearest(a.x, a.z, accessible)
}

function frontage(i, b) {
  const a = read(i)
  const { x, z, road } = approach(a)
  const facing = project(b.x, b.z, road)
  const nx = facing.d ? (facing.x - b.x) / facing.d : -road.dz
  const nz = facing.d ? (facing.z - b.z) / facing.d : road.dx
  return { ...a, roadX: x, roadZ: z, nx, nz }
}

// The municipal point is not a surveyed doorway. Use the outward direction
// to pick a street-facing wall, then project the point onto that wall.
export function addressesFor(b) {
  if (!table || !b || !(table.first[b.ordinal] >= 0)) return []
  let entries = cache.get(b)
  if (!entries) {
    entries = []
    for (let i = table.first[b.ordinal]; i >= 0; i = table.next[i]) entries.push(frontage(i, b))
    entries.sort((a, b) => methods.indexOf(a.confidence) - methods.indexOf(b.confidence))
    cache.set(b, entries)
  }
  return entries
}
export function addressFor(b, nx, nz) {
  const entries = addressesFor(b)
  if (!entries.length) return null
  if (typeof nx === 'string') return entries.find((a) => a.label === nx) || null
  if (nx === undefined) return entries[0]
  let best = null,
    score = 0.5
  for (const a of entries) {
    const alignment = nx * a.nx + nz * a.nz
    if (alignment > score) {
      best = a
      score = alignment
    }
  }
  return best
}

export function searchAddresses(input, center, lots) {
  if (!table) return []
  const parts = input.trim().match(/^(\d{1,5})(?:([a-z])|-(\d)|\s*(½|1\/2))?\s+(.+)$/i)
  if (!parts) return []
  const n = Number(parts[1])
  const suffix = (parts[2] || parts[3] || (parts[4] ? '½' : '')).toUpperCase()
  const query = streetKey(
    parts[5].split(/[,#]|\s+(?:san francisco|sf|ca|apt|apartment|unit|suite|941\d\d)\b/i, 1)[0],
  )
  if (!query) return []
  const { data, rows, keys, suffixes } = table
  let lo = 0,
    hi = rows
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (data.getUint16(mid * STRIDE, true) < n) lo = mid + 1
    else hi = mid
  }
  const hits = []
  for (let i = lo; i < rows && data.getUint16(i * STRIDE, true) === n; ++i) {
    const row = STRIDE * i
    const key = keys[data.getUint16(row + 2, true)]
    if (!key.startsWith(query)) continue
    const extra = suffixes[data.getUint8(row + 12)]
    if (suffix && suffix !== extra) continue
    const at = read(i)
    const target = lots?.all[data.getUint32(row + 8, true)] || at
    const score =
      (key === query ? 0 : 40000) +
      (suffix === extra ? 0 : 20000) +
      Math.hypot(at.x - center.x, at.z - center.z)
    hits.push({ label: at.label, at, target, score })
  }
  return hits
    .sort((a, b) => a.score - b.score)
    .slice(0, 5)
    .map(({ label, at, target, score }) => ({ label, location: approach(at), target, score }))
}
