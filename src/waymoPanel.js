import { district, dist, nearest, spots } from './city.js'
import { searchCity } from './search.js'
import { carNames } from './fleet.js'
import { planWaymo } from './waymo.js'
import { ridePreview } from './map.js'
import './waymo.css'

const $ = (id) => document.getElementById(id)
const distance = (m) => (m < 1000 ? Math.ceil(m) + ' m' : (m / 1000).toFixed(1) + ' km')
const estimate = (seconds) => (seconds < 60 ? '<1 min' : '~' + Math.ceil(seconds / 60) + ' min')

export function waymoPanel(g) {
  const dialog = $('waymoDialog'),
    input = $('waymoSearch'),
    results = $('wmResults')
  let preview, lastTrip, lastRemaining
  function close() {
    preview = null
    g.pickup = null
    if (g.pause === 'waymo') g.pause = ''
    dialog.close()
  }
  function message(text) {
    $('wmMessage').textContent = text
    $('wmMessage').hidden = !text
  }
  function review(hit) {
    const trip = planWaymo(g.pickup, hit)
    if (!trip || trip.distance < 3) {
      message(
        trip
          ? 'You’re already here. Try a different destination.'
          : 'No connected route to this stop. Try another street nearby.',
      )
      return
    }
    preview = trip
    $('wmTitle').textContent = 'Your route'
    $('wmFrom').textContent = g.pickup.edge.r.name
    $('wmTo').textContent = trip.name
    $('wmEstimate').textContent = distance(trip.distance) + '  ·  ' + estimate(trip.seconds)
    $('wmStart').firstElementChild.textContent = g.ride ? 'Update ride' : 'Start ride'
    $('wmSearch').hidden = true
    $('wmReview').hidden = false
    ridePreview($('wmMap'), g.pickup, trip)
    $('wmStart').focus()
  }
  function suggestions() {
    const gps = g.waypoint
    const items = spots
      .filter((p) => !p.name.endsWith('Bridge') && p.name !== 'Golden Gate' && dist(g.pickup, p) > 65)
      .sort((a, b) => dist(g.pickup, a) - dist(g.pickup, b))
      .slice(0, 4)
      .map((spot) => ({ name: spot.name, spot }))
    if (gps)
      items.unshift({ name: gps.name || gps.road?.name || 'GPS destination', spot: gps, road: gps.road })
    return items.slice(0, 4)
  }
  function query() {
    const value = input.value.trim()
    const hits = value.length >= 2 ? searchCity(value, g.pickup, g.city.lots) : value ? [] : suggestions()
    results.replaceChildren()
    $('wmHeading').textContent = value ? 'Search results' : 'Suggested stops'
    message(
      hits.length
        ? ''
        : value.length < 2
          ? 'Type at least two characters.'
          : 'No matches. Try a San Francisco address, landmark or intersection.',
    )
    for (const hit of hits.slice(0, 5)) {
      const row = document.createElement('button')
      row.innerHTML =
        '<span><svg aria-hidden="true"><use href="#wmPin"/></svg></span><div><b></b><small></small></div><small></small>'
      row.querySelector('b').textContent = hit.name
      const area = district(hit.spot.x, hit.spot.z)
      const subtitle =
        area === hit.name
          ? (hit.road || nearest(hit.spot.x, hit.spot.z)?.road)?.name || 'San Francisco'
          : area
      row.querySelector('div small').textContent = hit.spot === g.waypoint ? 'Current GPS pin' : subtitle
      row.lastElementChild.textContent = distance(dist(g.pickup, hit.spot))
      row.onclick = () => review(hit)
      results.append(row)
    }
  }
  function search() {
    preview = null
    $('wmTitle').textContent = g.ride ? 'Change destination' : 'Where to?'
    $('wmReview').hidden = true
    $('wmSearch').hidden = false
    query()
    input.focus()
    input.select()
  }
  // Never pass a dialog keystroke through as a game action, including
  // Escape after its handler has already resumed the simulation.
  dialog.addEventListener('keydown', (event) => event.stopPropagation())
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    if (preview) search()
    else close()
  })
  $('wmDismiss').onclick = close
  $('wmBack').onclick = search
  $('wmStart').onclick = () => {
    if (!preview) return
    g.confirmWaymo(preview)
    close()
  }
  input.addEventListener('input', query)
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      results.firstElementChild?.click()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      results.firstElementChild?.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      close()
    }
  })
  results.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const next = e.key === 'ArrowUp' ? e.target.previousElementSibling : e.target.nextElementSibling
    ;(next || input).focus()
  })
  window.addEventListener('resize', () => {
    if (dialog.open && preview) ridePreview($('wmMap'), g.pickup, preview)
  })
  $('wmChange').onclick = () => g.use()
  $('wmEnd').onclick = () => g.interact()
  $('wmRate').onclick = () => {
    const trip = g.ride?.trip
    if (!trip) return
    trip.rate = trip.rate === 1 ? 4 : trip.rate === 4 ? 8 : 1
    lastRemaining = -1
  }
  return () => {
    if (g.pause === 'waymo' && !dialog.open) {
      $('wmModel').textContent = carNames[g.pickup.model]
      input.value = ''
      dialog.showModal()
      search()
    } else if (g.pause !== 'waymo' && dialog.open) close()
    const trip = g.ride?.trip
    $('waymoTrip').hidden = !trip
    if (!trip) return
    if (lastTrip !== trip) {
      $('wmTarget').textContent = trip.name
      lastTrip = trip
      lastRemaining = -1
    }
    const m = Math.ceil(trip.remaining)
    if (lastRemaining === m) return
    lastRemaining = m
    $('wmRate').lastElementChild.textContent = trip.rate + '×'
    $('wmRate').classList.toggle('fast', trip.rate > 1)
    const fraction = trip.remaining / trip.distance
    $('wmProgress').style.transform = 'scaleX(' + (1 - fraction) + ')'
    $('wmRemaining').textContent =
      m <= 22 ? 'Arriving' : distance(m) + '  ·  ' + estimate((trip.seconds * fraction) / trip.rate)
  }
}
