import { dpPlaces } from './dpWalk.js'
import { ctPlaces, ctWalk } from './ctWalk.js'
import { retailSites } from './northDirectory.js'
import { northPlaces } from './northWalk.js'
import { knownPlaces } from './stock.js'
import { searchAddresses } from './addresses.js'
import { focusPlace } from './map.js'
import {
  dist,
  district,
  geo,
  nearest,
  project,
  roads,
  spots,
  venues,
  coordinates,
  footpaths,
  neighborhoods,
  parks,
  waterfront,
  roadsNear,
} from './city.js'

function normalize(s) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .replaceAll('.', '')
    .replaceAll('’', "'")
    .replace(/\bstreet\b/g, 'st')
    .replace(/\bavenue\b/g, 'ave')
    .replace(/\bboulevard\b/g, 'blvd')
    .replace(/\broad\b/g, 'rd')
    .replace(/\bdrive\b/g, 'dr')
    .replace(/\bhighway\b/g, 'hwy')
}

const localNames = new Map([...ctWalk.values()].map((stop) => [stop.caption, stop.name]))
localNames.set('華埠', 'Chinatown')
localNames.set('龍門牌坊', 'Dragon Gate')
let index
function streetIndex() {
  if (index) return index
  index = new Map()
  for (const e of roads) {
    if (!e.name || e.name.startsWith('Unnamed') || !e.p.main) continue
    const name = normalize(e.name)
    if (!index.has(name)) index.set(name, [])
    index.get(name).push(e)
  }
  return index
}

export function searchCity(text, center, lots) {
  const input = normalize(localNames.get(text.trim()) || text).replace(/^espirit\b/, 'esprit')
  if (input.length < 2) return []
  const out = []
  function result(score, name, at, e, target = at) {
    const [lon, lat] = coordinates(at.x, at.z)
    const subtitle = district(at.x, at.z) + '   ·   ' + lat.toFixed(4) + ', ' + lon.toFixed(4)
    const spot = { x: at.x, z: at.z, name, angle: e ? Math.atan2(-e.dx, -e.dz) : at.angle }
    out.push({ score, name, spot, road: e, subtitle, target, venue: at.doorX !== undefined ? at : null })
  }
  for (const { label, location, target, score } of searchAddresses(text, center, lots))
    result(score, label, location, location.road, target)
  if (out.length) return out
  // The same DataSF identifier may refer to several detached structures.
  // Resolve to the largest part when someone pastes a survey number.
  const id = input.match(/^(?:datasf\s*(?:footprint\s*)?#?|#)\s*(\d+)$/)
  const way = input.match(/^(?:osm|openstreetmap)\s*(?:footprint|way)?\s*#?\s*(\d+)$/)
  if ((id || way) && lots) {
    const key = id ? Number(id[1]) : -Number(way[1])
    const b = lots.all
      .filter((b) => b.id === key || (key < 0 && b.way === key))
      .sort((a, b) => b.w * b.d - a.w * a.d)[0]
    if (b) {
      const s = nearest(b.x, b.z, (e) => e.p.main && !e.kind.startsWith('motorway'))
      const label = key < 0 ? 'OSM footprint #' + -key : 'DataSF footprint #' + key
      result(0, b.name || label, s, s.road, b)
    }
    return out
  }
  const coords = text
    .trim()
    .split(/[,\s]+/)
    .map(Number)
  if (coords.length === 2 && coords.every(Number.isFinite)) {
    const [lon, lat] = coords[0] < 0 ? coords : coords.reverse()
    const p = geo(lon, lat)
    if (Math.abs(p.x) < 7930 && Math.abs(p.z) < 8450) {
      const s = nearest(p.x, p.z, (r) => r.p.main)
      result(0, s.road.name, s, s.road, p)
    }
    return out
  }
  const [street, cross] = dpPlaces.some((place) => normalize(place.name) === input)
    ? [input]
    : input.split(/\s*(?:&|\/|,|@|\band\b|\bat\b)\s*/)
  if (street.length < 2 && !cross) return []
  for (const [name, list] of streetIndex()) {
    if (street.length < 2) break
    const offset = name.indexOf(street)
    if (offset === -1) continue
    const direct = offset === 0 ? (name === street ? 0 : 1) : 2
    if (cross !== undefined) {
      const visited = new Set()
      for (const e of list)
        for (const p of [e.p, e.q]) {
          if (visited.has(p.id)) continue
          visited.add(p.id)
          for (const id of p.links) {
            const other = roads[id]
            if (e.name === other.name) continue
            const second = normalize(other.name)
            if (!second.startsWith(cross)) continue
            result(
              direct * 10000 + dist(center, p),
              e.name + ' & ' + other.name,
              p,
              e.oneway && e.q === p ? list.find((r) => r.p === p) || e : e,
            )
            break
          }
        }
      continue
    }
    let near,
      score = Infinity
    for (const e of list) {
      const a = project(center.x, center.z, e)
      if (a.d < score) {
        score = a.d
        near = a
      }
    }
    result(10000 * direct + score, list[0].name, near, near.road)
  }
  if (cross && out.length === 0) {
    for (const a of footpaths) {
      const name = normalize(a.name)
      if (!name) continue
      const other = name.startsWith(street) ? cross : name.startsWith(cross) ? street : null
      if (!other) continue
      for (const [x, z] of [a.path[0], a.path.at(-1)]) {
        for (const e of roadsNear(x, z, 4)) {
          if (!e.p.main || !normalize(e.name).startsWith(other)) continue
          const p = project(x, z, e)
          if (p.d > 3) continue
          const label = a.name + ' & ' + e.name
          if (!out.some((r) => r.name === label)) result(200 + dist(p, center), label, p, e)
          break
        }
      }
    }
  }
  if ((!cross || !out.length) && input.length > 2) {
    const landmarks = [
      ['Coit Tower', -122.40582, 37.8024],
      ['Ferry Building', -122.39329, 37.79555],
      ['City Hall', -122.41926, 37.77928],
      ['Salesforce Tower', -122.39696, 37.78985],
      ['Transamerica Pyramid', -122.40278, 37.79518],
      ['Palace of Fine Arts', -122.44841, 37.80295],
      ['Oracle Park', -122.38925, 37.77858],
      ['Sutro Tower', -122.45284, 37.75522],
      ['Dragon Gate', -122.405576, 37.790696],
    ]
    for (const a of [
      ...ctPlaces,
      ...dpPlaces,
      ...northPlaces,
      ...knownPlaces,
      ...neighborhoods.filter(
        (n) => n.name !== 'North Beach' && n.name !== 'Chinatown' && n.name !== 'Dogpatch',
      ),
      ...parks.filter((park) => park.name !== 'Esprit Park'),
      ...landmarks.map(([name, x, z]) => ({ name, ...geo(x, z) })),
      ...waterfront
        .filter(([kind, name]) => kind === 'pier' && name)
        .map(([, name, , [x, z]]) => ({ name, x, z })),
    ]) {
      const label = normalize(a.name)
      const prefix = label.startsWith(input)
      if (!prefix && (input.length < 4 || !label.includes(input))) continue
      if (out.some((r) => normalize(r.name) === label)) continue
      const s = nearest(a.x, a.z, (e) => e.p.main && !e.kind.startsWith('motorway'))
      result(label === input ? -5 : (prefix ? 14000 : 28000) + dist(s, center), a.name, s, s.road, a)
    }
  }
  // A shop can wrap several walls on the same parcel. Prefer the entrance,
  // unless there is an explicitly directed tour camera for that name.
  if (lots?.all) {
    const words = (s) =>
      normalize(s)
        .replace(/['’]/g, '')
        .replace(/\bcaffe\b/g, 'cafe')
        .replace(/\s*(&|\band\b)\s*/g, ' and ')
    const match = words(input)
    const shops = new Map()
    for (const site of retailSites(lots)) {
      const label = words(site.name)
      const full = site.front.sub ? label + ' ' + words(site.front.sub) : label
      if (!full.startsWith(match) && (match.length < 4 || !label.includes(match))) continue
      const rank =
        (site.front.fit === 'return' ? 0 : 4) +
        (site.front.door === -1 ? 0 : 2) +
        (site.front.symbol ? 3 : site.blade ? 1 : 0)
      if (rank > (shops.get(label)?.rank ?? -1)) shops.set(label, { site, rank })
    }
    for (const [label, { site }] of shops) {
      const { name, x, z, nx, nz, b } = site
      // City Lights also names a building elsewhere in SF. Preserve separate
      // places, keep one hit for a shop already pinned at this address and
      // leave curated walking-tour cameras and parks alone.
      const known = out.find((h) => words(h.name) === label)
      const target = { x, z, ids: [b.id], frontage: site }
      if (known) {
        if (!known.target.id) continue
        if (known.target.id === b.id || dist(known.target, site) < 35) {
          known.target = target
          known.subtitle = site.front.address + '   ·   North Beach'
          continue
        }
      }
      const at = nearest(
        x + nx * site.setback,
        z + nz * site.setback,
        (e) => e.p.main && !e.kind.startsWith('motorway'),
      )
      const score =
        label === match
          ? known && dist(known.target, center) < dist(site, center)
            ? -4
            : -6
          : (label.startsWith(match) ? 14500 : 28000) + dist(at, center)
      result(score, name, at, at.road, target)
      if (site.front.address) out.at(-1).subtitle = site.front.address + '   ·   North Beach'
    }
  }
  for (const v of [...venues, ...spots])
    if (normalize(v.name).includes(input)) {
      result(-1, v.name, v)
    }
  return out.sort((a, b) => a.score - b.score).slice(0, 5)
}

export function citySearch(g) {
  const input = document.querySelector('#lookup'),
    list = document.querySelector('#matches')
  input.placeholder = 'Address, street or storefront'
  input.setAttribute(
    'aria-label',
    'Search addresses, streets, intersections, shops, buildings, DataSF or OSM footprint IDs, or coordinates',
  )
  function clear() {
    list.hidden = true
    input.blur()
    input.value = ''
  }
  function query() {
    const hits = searchCity(input.value, g.p, g.city.lots)
    list.replaceChildren()
    for (const h of hits) {
      const row = document.createElement('div')
      const label = document.createElement('strong')
      label.textContent = h.name
      const hint = document.createElement('small')
      hint.textContent = h.subtitle
      label.append(hint)
      const travel = document.createElement('button')
      travel.textContent = 'Travel'
      travel.onclick = () => {
        clear()
        if (h.venue) g.toVenue(h.venue)
        // Keep the map pin on the arch. For Travel, face the arch from
        // just beyond Bush so the driver can pass beneath it.
        else if (h.name === 'Dragon Gate') g.travel({ ...h.spot, x: 3033.92, z: -2840.2, angle: 0.122 })
        else g.travel(h.spot)
      }
      const gps = document.createElement('button')
      gps.textContent = 'GPS'
      gps.disabled = !!g.action
      gps.title = g.action ? 'Finish the job first' : 'Navigate here'
      gps.onclick = () => {
        clear()
        g.waypoint = h.spot
        g.pause = ''
        if (g.inside) g.leave()
        g.notify('GPS  /  ' + h.name)
      }
      const view = document.createElement('button')
      view.textContent = 'View'
      view.title = 'Zoom to ' + h.name + ' on the map'
      view.style.color = '#e2eaf6'
      const selected = () => {
        const at = h.target
        if (at.frontage) return at.frontage.b
        // Authored towers may reference several survey IDs. The original
        // way ID often links them to a building in the municipal inventory.
        const b =
          at.offset !== undefined
            ? at
            : g.city.lots
                .blocks(at.x, at.z)
                ?.find(
                  (b) =>
                    b.n &&
                    (b.name === h.name ||
                      at.ids?.includes(b.id) ||
                      at.ids?.includes(b.way) ||
                      (h.name === 'City Hall' && b.name === 'San Francisco City Hall')),
                )
        return b
      }
      view.onclick = () => {
        clear()
        focusPlace(document.querySelector('#bigmap'), h.target, selected())
      }
      const model = document.createElement('button')
      model.textContent = '3D'
      model.title = 'Explore ' + h.name + ' in photo mode'
      model.onclick = () => {
        clear()
        g.inspect(h.target.frontage ? h.target : selected() || h.target, h.name)
      }
      row.append(label, gps, view)
      if (!g.inside) row.append(model)
      row.append(travel)
      list.append(row)
    }
    const show = input.value.trim().length > 1
    if (!hits.length && show)
      list.textContent = 'Try a street address, a building, two streets joined by & or a DataSF #ID'
    list.hidden = !show
  }
  input.addEventListener('input', query)
  input.addEventListener('focus', query)
  input.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') list.querySelector('button:enabled')?.click()
    if (e.key === 'Escape') clear()
  })
  window.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#findPlace')) clear()
  })
}
