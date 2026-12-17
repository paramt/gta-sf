// Local grid in the same east/south metres as city.js. The eastern edge
// includes the shipyard, the west edge follows the Caltrain cut.
export function inDogpatch(x, z) {
  if (z < 54 || z > 1698 || x < 4140 || x > 5200) return false
  const across = x - 0.075 * (z - 784)
  const along = z + 0.075 * (x - 4554)
  return across > 4204 && across < (along < 1090 ? 5130 : 4870) && along >= 75 && along < 1634
}
export const dogpatchStart = [4572, 782, 1.646, '22nd St']
// T Third has two one-way carriageways and staggered, outside platforms.
// The tracks jog east between 22nd and 23rd, then back west at Cesar Chavez.
export function trackX(z) {
  const north = Math.max(0, Math.min(5.93, (353 - z) * 0.0398))
  const south = Math.max(0, Math.min(6.05, (z - 793.4) * 0.044, (1640 - z) * 0.043))
  return 4493.6 + 0.0755 * z + north + south
}
export const crossings = [75.3, 216.6, 358.9, 500.5, 783.6, 1066.6, 1208.4, 1350.1, 1491.7, 1635.6]
export const stops = [
  ['UCSF MEDICAL CENTER', -5.4, 42.5, 1],
  ['UCSF MEDICAL CENTER', 105, 153, -1],
  ['20TH STREET', 425.7, 473.7, 1],
  ['20TH STREET', 528.3, 576.7, -1],
  ['23RD STREET', 982.3, 1029.5, 1],
  ['23RD STREET', 1097.3, 1144.9, -1],
]
// Locate the pair of junctions on either side of each intersection before
// computing edge lengths. Normal traffic runs outside the platform ramps.
export function thirdAlignment(data) {
  const positions = new Map()
  const id = (x, z) => Math.round(x * 2) * 100000 + Math.round(z * 2)
  for (const [n, , one, , , , path] of data.ways) {
    if (!one || data.names[n] !== '3rd St') continue
    for (let j = 1; j < path.length; j++) {
      const [, a] = path[j - 1],
        [, b] = path[j]
      if (Math.abs(a - b) < 28 || Math.min(a, b) < 60 || Math.max(a, b) > 1640) continue
      for (const [x, z] of [path[j - 1], path[j]])
        positions.set(id(x, z), trackX(z) - Math.sign(b - a) * 7.55)
    }
  }
  return positions
}
export const onThird = (r) => r.name === '3rd St' && r.p.z > 60 && r.p.z < 1640 && r.q.z > 60 && r.q.z < 1640
