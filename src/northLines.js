// Club entrances. The wider Broadway sidewalks can take a return
// run of velvet rope. On Columbus keep the line tight against the windows.
import * as T from 'three'
import { seedRandom, roadDist, ground, sidewalkRise } from './city.js'
import { retailSites } from './northDirectory.js'
import { contactVector } from './districts.js'
import { clubTrack, records } from './northRecords.js'

// Identify the actual door, as several businesses wrap a corner. The line at
// 644 Broadway serves the theatre in the China Live building.
const doors = new Set([
  6,
  61,
  66,
  122,
  161,
  173,
  174,
  176,
  '12648/9/0',
  '12648/9/2',
  '44604/-171/0',
  '3640/99/0',
  '3640/99/1',
  '8142/-171/0',
  '84270/-171/0',
  '10708/-171/1',
  '5867/-171/1',
  '4599/9/0',
])
export const hasLine = (site) => doors.has(site.slot)
const party = ['talk', 'listen', 'talk', 'phone', 'dance', 'listen', 'talk']
const fan = ['dance', 'dance', 'listen', 'cheer', 'phone', 'listen']

export function sidewalkParties(lots, stages) {
  const clubs = [],
    groups = []
  const acts = new Map(stages.map((s) => [s.site, s]))
  for (const site of retailSites(lots)) {
    const { x, z, nx, nz, name, setback, width, features } = site
    const stage = acts.get(site),
      club = hasLine(site)
    const waiting = [18, 21, 25, 53, 59, 60, 156, 164, 182].includes(site.slot)
    const social =
      waiting ||
      site.trade === 'bar' ||
      site.trade === 'wine' ||
      (['cafe', 'pizza', 'bakery'].includes(site.trade) && site.front.door !== -1)
    if (!club && !stage && (!social || features.includes('T') || setback < 2.05)) continue
    const yaw = Math.atan2(nx, nz),
      half = width / 2
    const random = seedRandom((x * 15323 + z * 23021) | 0)
    const group = { site, name, x, z, stage, club, yaw, guests: [], ropes: [], active: true }
    const locate = (u, v) => {
      const a = x + u * nz + v * nx,
        b = z - u * nx + v * nz
      return { x: a, z: b, y: ground(a, b) + sidewalkRise(a, b) }
    }
    const guests = group.guests
    function guest(u, v, angle, style, level = 0.24) {
      const { x, y, z } = locate(u, v)
      if (
        site.trunks.some((t) => Math.hypot(u - t.u, v - t.v) < 0.54) ||
        roadDist(x, z) < 0.69 ||
        guests.some((a) => Math.hypot(x - a.x, z - a.z) < 0.565) ||
        lots.blocks(x, z)?.some((b) => contactVector(b, x, z, 0.244))
      )
        return
      const phase = random() * 6.28
      const a = {
        x,
        y,
        z,
        yaw: yaw + angle,
        phase,
        stance: random() < 0.5 ? -1 : 1,
        style,
        width: 0.9 + random() * 0.22,
        size: style === 'host' ? 1.07 : 0.907 + random() * 0.143,
        look: style === 'host' ? 3 : Math.floor(random() * 8),
        dye: style === 'host' ? 8 : Math.floor(random() * 21),
        tempo: ((records[stage?.track ?? group.track]?.bpm ?? 108) * Math.PI) / 30,
        level,
        active: true,
        contact: new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, y + 0.042, z),
      }
      if (a.look === guests.at(-1)?.look) a.look = (a.look + 3) % 8
      guests.push(a)
      lots.collider(x, z, 0.374, 0.355, a.yaw, site.b, a)
    }
    if (club) {
      const end = half - 0.77
      const rows = setback >= 5 ? 3 : setback >= 3.15 ? 2 : 1
      const pitch = Math.min(1.23, (setback - 1.1) / rows)
      // Mirror the rope run when the entrance is on the left. Keep the
      // admissions stand beside the actual recessed door, clear of its path.
      const side = site.doorU < 0 ? -1 : 1
      const head = Math.min(end, Math.abs(site.doorU ?? 0) + 0.41)
      const entry = locate(side * head, 1.09)
      Object.assign(group, entry, {
        track: clubTrack(clubs.length),
        edge: side * head,
        rows,
        pitch,
        accent: clubs.length % 4,
      })
      clubs.push(group)
      guest(side * head, 0.85, side * 1.99, 'host')
      if (!guests.length) guest(side * (head - 0.59), 0.92, side * 1.99, 'host')
      for (let i = 0; i < rows; i++) {
        const sign = i % 2 ? -1 : 1
        const v = 0.94 + pitch * i
        const hi = i === 0 ? head - 0.85 : end - 0.07
        // Alternate singles and tight pairs, sometimes turning away from
        // the entrance to talk to the person immediately behind them.
        const span = hi + end
        let at = 0
        while (at < span) {
          const u = sign === 1 ? hi - at : at - end
          const pair = pitch >= 1.08 && random() < 0.53
          const face = -sign * Math.PI * 0.5 + (random() - 0.5) * 1.84
          const progress = (i + at / span) / rows
          const level = 0.22 + Math.max(0, progress - 0.54) * 1.16
          const style = party[Math.floor(random() * party.length)]
          guest(
            side * u,
            v + (pair ? -0.175 : (random() - 0.44) * 0.36),
            pair ? Math.PI + random() * 0.73 : side * face + (random() < 0.22 ? Math.PI : 0),
            style,
            level,
          )
          if (pair) guest(side * (u + 0.24 * sign), v + 0.402, (random() - 0.5) * 1.42, 'talk', level)
          at += 0.707 + random() * 0.245 + (pair ? 0.12 : 0)
        }
        // Break at one end of each rail for the queue to double back.
        const lo = -end - (i === rows - 1 || sign < 0 ? 0.28 : -0.74)
        const top = end - (i === rows - 1 || sign > 0 ? 0.38 : 1.05)
        const count = Math.ceil((top - lo) / 1.88)
        group.ropes.push(
          Array.from({ length: count + 1 }, (_, k) =>
            locate(side * (lo + ((top - lo) * k) / count), v + 0.46 * pitch + 0.067),
          ),
        )
      }
    } else if (stage) {
      // Listeners fill in beside a band on deep and shallow pavements.
      const su = (stage.x - x) * nz - (stage.z - z) * nx
      const front = (stage.x - x) * nx + (stage.z - z) * nz + stage.depth * 0.5
      for (let v = 0.96; v < setback - 0.75; v += 0.82)
        for (let u = -half + 0.91; u < half - 0.68; u += 0.79 + random() * 0.21) {
          if (Math.abs(u - su) < stage.width / 2 + 0.43 && v < front + 0.56) continue
          if (Math.abs(u - su) > 5.9 || random() < 0.18) continue
          guest(
            u,
            v + random() * 0.19,
            Math.atan2(u - su, v - front + 0.58) + random() * 0.51 - 0.255,
            fan[Math.floor(random() * fan.length)],
            0.265 + random() * 0.119,
          )
        }
    } else if (waiting) {
      // Short groups at the pizzeria, wine bar and bakery. Leave the outer
      // part of the pavement open to walkers and a gap around the door.
      const sign = site.doorU > 0 ? -1 : 1
      for (let i = 0; i < Math.min(11, width / 1.17); i++) {
        const u = sign * (0.83 * i - half + 0.84)
        if (Math.abs(u - site.doorU) < 0.62) continue
        const v = 0.89 + random() * 0.51
        guest(
          u,
          v,
          Math.atan2(u - site.doorU, 0.43),
          i % 3 === 0 ? 'phone' : i % 3 === 1 ? 'listen' : 'talk',
          0.24 + random() * 0.231,
        )
      }
    } else {
      const mid = (random() - 0.5) * (width - 3.2)
      const count = setback > 3.53 ? 5 : 3
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count
        guest(
          mid + Math.cos(angle) * 0.76,
          (count === 3 ? 1.15 : 1.52) + Math.sin(angle) * (count === 3 ? 0.43 : 0.76),
          Math.atan2(Math.cos(angle), Math.sin(angle)) + 0.42 * (random() - 0.5),
          party[Math.floor(random() * party.length)],
          0.22 + 0.32 * random(),
        )
      }
    }
    if (guests.length) groups.push(group)
  }
  return { groups, clubs }
}
