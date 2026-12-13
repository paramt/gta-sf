// City coordinates use meters. North is -Z. The Blender build and simulation share this survey.
export const B = 84,
  LEFT = -7,
  RIGHT = 7,
  NORTH = -4,
  SOUTH = 8
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
export const mix = (a, b, t) => a + (b - a) * t
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const point = (x, z, y = 0) => ({ x, y, z })
export function seedRandom(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
const sq = (x) => x * x
function elevation(i, j) {
  const hill = (x, z, w, d, h) => h * Math.exp(-sq((i - x) / w) - sq((j - z) / d))
  const coast = Math.min(1, (j + 4) * 0.44, 8 - j, (7 - Math.abs(i)) * 0.62)
  return (
    5 +
    Math.round(
      coast *
        (hill(-0.45, 0.05, 2.8, 2.27, 57) +
          hill(2.45, -1.9, 1.33, 1.5, 30) +
          hill(-4, 1.85, 2, 3.8, 29) +
          hill(-1.7, 5.85, 2.15, 1.8, 50) +
          hill(4.5, 5, 2, 1.95, 12)),
    )
  )
}
export const heights = Array.from({ length: SOUTH - NORTH + 1 }, (_, j) =>
  Array.from({ length: RIGHT - LEFT + 1 }, (_, i) => elevation(i + LEFT, j + NORTH)),
)
function fade(v) {
  const t = clamp(v - 9, 0, 66)
  return (t < 6 ? (t * t) / 12 : t > 60 ? 60 - sq(66 - t) / 12 : t - 3) / 60
}
export function ground(x, z) {
  const i = clamp(Math.floor(x / B), LEFT, RIGHT - 1),
    j = clamp(Math.floor(z / B), NORTH, SOUTH - 1)
  const u = fade(x - i * B),
    v = fade(z - j * B)
  const a = heights[j - NORTH],
    b = heights[j - NORTH + 1],
    k = i - LEFT
  return mix(mix(a[k], a[k + 1], u), mix(b[k], b[k + 1], u), v)
}
export const parks = [
  [-6, 2],
  [-5, 2],
  [-4, 2],
  [-6, 3],
  [-5, 3],
  [-4, 3],
  [-2, 5],
  [-1, 5],
  [-2, 6],
  [0, 3],
  [2, -2],
  [3, -4],
  [-3, -4],
  [-6, -4],
  [5, 1],
  [1, 6],
  [-3, 0],
  [-7, 6],
  [6, 6],
  [-4, 6],
  [-2, -2],
]
export const isPark = (i, j) => parks.some(([x, z]) => x === i && z === j)
export const bridgeStart = point(-336, -504, 29)
export const bridgeEnd = point(270, -504 - Math.sqrt(640 * 640 - 606 * 606), 29)
export const bridgeAngle = -Math.atan2(606, bridgeStart.z - bridgeEnd.z)
// A closed coastal loop connects the Presidio, Golden Gate, Marin, and Embarcadero.
const a = bridgeStart,
  b = bridgeEnd
function spline(controls) {
  let pts = []
  for (let i = 1; i < controls.length - 2; i++) {
    const [p, q, r, s] = controls.slice(i - 1, i + 3)
    const count = Math.ceil(Math.hypot(r[0] - q[0], r[1] - q[1]) / 8)
    for (let m = 0; m < count; m++) {
      let t = m / count
      const xyz = q.map(
        (v, k) =>
          mix(v, r[k], t * t * (3 - 2 * t)) + 0.5 * t * (1 - t) * ((r[k] - p[k]) * (1 - t) - (s[k] - v) * t),
      )
      pts.push(point(...xyz))
    }
  }
  return [...pts, point(...controls.at(-2))]
}
const west = spline([
  [-420, -300, 5],
  [-420, -344, 5],
  [-420, -373, 7],
  [-425, -423, 17],
  [-418, -460, 24],
  [-392, -482, 28],
  [-360, -496, 29],
  [a.x, a.z, 29],
  [-312, -512, 29],
])
const east = spline([
  [b.x - 24, b.z + 8, 29],
  [b.x, b.z, 29],
  [b.x + 24, b.z - 8, 29],
  [355, -721, 31],
  [441, -783, 39],
  [536, -798, 52],
  [614, -753, 57],
  [631, -682, 54],
  [586, -635, 44],
  [522, -600, 31],
  [504, -540, 23],
  [504, -470, 19],
  [504, -398, 10],
  [504, -363, 6],
  [504, -344, 5],
  [504, -300, 5],
])
export const coast = [...west, ...east]
export const segments = coast.slice(1).map((q, i) => {
  const p = coast[i],
    len = dist(p, q),
    dx = (q.x - p.x) / len,
    dz = (q.z - p.z) / len
  return { p, q, len, dx, dz, bridge: p.x === a.x && p.z === a.z }
})
export function onCoast(x, z) {
  let best = Infinity,
    result
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i],
      { p, q, dx, dz, len } = s
    const t = clamp((x - p.x) * dx + (z - p.z) * dz, 0, len)
    const cx = p.x + t * dx,
      cz = p.z + t * dz,
      d = sq(x - cx) + sq(z - cz)
    if (d < best) {
      best = d
      result = {
        x: cx,
        z: cz,
        y: mix(p.y, q.y, t / len),
        dx,
        dz,
        i,
        t,
        d: Math.sqrt(d),
        offset: (z - cz) * dx - (x - cx) * dz,
        bridge: s.bridge,
      }
    }
  }
  return result
}
export const streetDist = (v) => Math.abs(v - Math.round(v / B) * B)
export function heightAt(x, z) {
  if (z < NORTH * B - 8) {
    let near = onCoast(x, z)
    if (near.d < 14) return near.y
  }
  let h = ground(x, z)
  return h + (streetDist(x) > 7.96 && streetDist(z) > 7.96 ? 0.16 : 0)
}
export function district(x, z) {
  if (z < -350)
    return x < -329
      ? 'Presidio'
      : x < 270
        ? 'Golden Gate Bridge'
        : z < -560
          ? 'Marin Headlands'
          : 'Bay Crossing'
  if (x < -480) return 'Ocean Beach'
  if (x > 476) return 'Embarcadero'
  if (z < -262) return x < -184 ? 'Presidio' : x > 288 ? 'North Beach' : 'Fisherman’s Wharf'
  if (z > 395) return x < -273 ? 'Sunset' : x < 25 ? 'Twin Peaks' : 'Mission District'
  if (x < -255 && z > 144) return 'Golden Gate Park'
  if (x < -200) return 'Richmond'
  if (z > 216) return x < 0 ? 'Haight-Ashbury' : 'SoMa'
  if (x > 235) return z < -104 ? 'Telegraph Hill' : 'Financial District'
  if (x > 105 && z < -76) return 'North Beach'
  if (z > 42) return x > 40 ? 'Union Square' : 'Pacific Heights'
  return x < -60 ? 'Pacific Heights' : 'Russian Hill'
}
export const spots = [
  { x: 2, z: -97.5, name: 'Russian Hill', angle: 0 },
  { x: -420, z: -330, name: 'Golden Gate', angle: 0 },
  { x: 334, z: 232, name: 'Downtown', angle: 0 },
  { x: -587, z: 80, name: 'Ocean Beach', angle: Math.PI },
  { x: 5, z: -336, name: 'The Wharf', angle: -Math.PI / 2 },
  { x: 538, z: -798, name: 'Marin', angle: -1.77 },
]
