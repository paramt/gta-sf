import { citySearch } from './search.js'
import { carNames } from './fleet.js'
import { waymoPanel } from './waymoPanel.js'
import * as T from 'three'
import { clamp, dist, spots, district, inChinatown, inNorthBeach, heightAt, nearest, venues } from './city.js'
import { missions, tapes, route } from './routes.js'
import { renderMap } from './map.js'
import { angleDelta, heading } from './dynamics.js'
import { jazz, dance, rap } from './northRecords.js'
import './hud.css'

export const $ = (id) => document.getElementById(id)
const flag =
  '<svg viewBox="0 0 28 28" fill="currentColor"><path d="M3 3H5V26H3zM5 3h6v5H5zm6 5h6v5h-6zm6-5h6v5h-6zm0 10h6v5h-6zM5 13h6v5H5z"/><path d="M4 3h20v15H4z" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>'
const star =
  '<svg viewBox="0 0 24 24"><path d="M12 1.6l3 6.75 7.41.74-5.53 4.99 1.53 7.36L12 17.73l-6.4 3.71 1.52-7.36-5.53-4.99L9 8.35Z"/></svg>'
const binding = [
  ['Drive or move', 'W A S D'],
  ['Handbrake or jump', 'Space'],
  ['Sprint on foot', 'Shift'],
  ['Enter or exit vehicle', 'F'],
  ['Waymo, job, transit or activity', 'E'],
  ['Leave venue', 'F'],
  ['Look around', 'Drag'],
  ['Look back', 'Q'],
  ['Change camera', 'C'],
  ['Photo mode', 'P'],
  ['Horn', 'H'],
  ['98.3 Bay FM', 'T'],
  ['Next radio segment', 'N'],
  ['Sound', 'V'],
  ['Cycle weather', 'B'],
  ['Return to road', 'R'],
  ['Garage', 'G'],
  ['Map & jobs', 'M'],
  ['Pause or resume', 'Esc'],
]
function html(el, value) {
  if (el._cache === value) return false
  el.innerHTML = el._cache = value
  return true
}
const money = (x) => x.toLocaleString('en-US')
const venueActivities = {
  diner: 'Counter shift · Jukebox',
  arcade: 'Orbit · Arcade cabinet',
  club: 'Rhythm game · DJ set',
  gallery: 'Art collection · 6 prints',
  garage: 'Paint shop · Upgrades',
  penthouse: 'Telescope · Record player',
}
const categories = [
  ['showJobs', 'jobs', 'Street jobs'],
  ['showSpots', 'spots', 'Fast travel'],
  ['showVenues', 'venues', 'Visit a venue'],
]
function selectCategory(id) {
  for (const [button, section, title] of categories) {
    const visible = id === section
    $(button).setAttribute('aria-pressed', String(visible))
    $(section).hidden = !visible
    if (visible) $('directoryHeading').textContent = title
  }
  $('directoryHeading').parentElement.scrollTop = 0
}

function menu(g) {
  $('overlay').hidden = !g.pause || g.pause === 'waymo'
  $('hud').hidden = !!g.pause
  if (!g.pause || g.pause === 'waymo') return
  const map = g.pause === 'map',
    garage = g.pause === 'garage'
  $('mapPane').hidden = !map
  $('settings').hidden = map || garage
  $('garage').hidden = !garage
  $('openGarage').classList.toggle('active', garage)
  $('openMap').classList.toggle('active', map)
  $('openSettings').classList.toggle('active', !map && !garage)
  if (garage) {
    g.garage.open()
    return
  }
  if (map) {
    $('jobs').innerHTML = ''
    missions.forEach((m, i) => {
      const b = document.createElement('button'),
        best = g.profile.best[m.name]
      const current = m === g.action
      b.classList.toggle('selected', current)
      b.innerHTML =
        '<span>' +
        (i + 1) +
        '. ' +
        m.name +
        '<small>' +
        m.type +
        ' · ' +
        (best ? 'Best ' + best.toFixed(1) + 's' : m.time + ' sec') +
        '</small></span><b>' +
        (current ? 'End' : '$' + money(m.pay)) +
        '</b>'
      b.title = current ? 'End this job' : 'Travel and start this job'
      b.onclick = () => {
        if (current) {
          g.finish(false)
          g.pause = ''
        } else {
          if (g.action) g.finish(false)
          g.start(m)
        }
      }
      $('jobs').appendChild(b)
    })
    $('spots').innerHTML = ''
    for (const spot of spots) {
      const b = document.createElement('button')
      b.textContent = spot.name
      b.onclick = () => g.travel(spot)
      $('spots').appendChild(b)
    }
    $('venues').replaceChildren()
    for (const venue of venues) {
      const button = document.createElement('button')
      const title = document.createElement('span')
      const subtitle = document.createElement('small')
      title.textContent = venue.name
      subtitle.textContent = venueActivities[venue.id] || 'Visit this venue'
      const highScore = g.profile.roomBest?.[{ diner: 'coffee', club: 'dj', arcade: 'orbit' }[venue.id]]
      if (highScore)
        subtitle.textContent = subtitle.textContent.split(' · ')[0] + ' · Best ' + money(highScore) + ' pts'
      if (venue.id === 'gallery' && g.profile.artSeen?.length)
        subtitle.textContent = 'Art collection · ' + g.profile.artSeen.length + ' / 6 prints'
      title.appendChild(subtitle)
      const arrow = document.createElement('b')
      arrow.textContent = '↗'
      button.append(title, arrow)
      button.onclick = () => g.toVenue(venue)
      $('venues').appendChild(button)
    }
    selectCategory(g.inside ? 'venues' : 'jobs')
    $('summary').textContent =
      '♫  ' +
      g.profile.found.length +
      ' / ' +
      tapes.length +
      ' mixtapes    ·    ' +
      missions.filter((mission) => g.profile.best[mission.name]).length +
      ' / ' +
      missions.length +
      ' jobs'
    const touch = window.matchMedia('(pointer: coarse)').matches
    $('mapTip').textContent = g.action
      ? 'GPS following job route'
      : g.waypoint
        ? touch
          ? 'Tap to reroute'
          : 'Click to reroute  ·  X to clear'
        : touch
          ? 'Drag to pan  ·  Pinch to zoom  ·  Tap for GPS'
          : 'Drag to pan  ·  Scroll to zoom  ·  Click for GPS'
    renderMap($('bigmap'), g, true)
  } else {
    $('bindings').innerHTML = binding
      .filter(([, key]) => g.sound.hasStation || !['T', 'N'].includes(key))
      .map(
        ([label, key]) =>
          '<div>' +
          label +
          '<span>' +
          key
            .split(' ')
            .map((k) => '<kbd>' + k + '</kbd>')
            .join('') +
          '</span></div>',
      )
      .join('')
    $('options').innerHTML = ''
    const option = (label, value, fn) => {
      const b = document.createElement('button')
      b.innerHTML = label + '<b>' + value + '</b>'
      b.onclick = () => {
        fn()
        g.save()
        menu(g)
      }
      $('options').appendChild(b)
    }
    const o = g.profile
    option('Sound', o.mute ? 'Off' : 'On', () => (o.mute = !o.mute))
    if (g.sound.hasStation)
      option('Bay FM in cars', o.carRadio ? 'On' : 'Off', () => (o.carRadio = !o.carRadio))
    if (g.sound.hasStation && g.inCar && o.carRadio)
      option('Next radio segment', '▶▶', () => {
        g.sound.nextSegment()
        g.pause = ''
      })
    const presets = (label, key, choices) => {
      const group = document.createElement('div')
      group.className = 'presets'
      group.setAttribute('role', 'group')
      group.setAttribute('aria-label', label)
      group.innerHTML = '<span>' + label + '</span>'
      choices.forEach((name, i) => {
        const button = document.createElement('button')
        button.textContent = name
        button.setAttribute('aria-pressed', String(Number(o[key] || 0) === i))
        button.onclick = () => {
          o[key] = i
          g.save()
          for (const item of group.querySelectorAll('button'))
            item.setAttribute('aria-pressed', String(item === button))
        }
        group.appendChild(button)
      })
      $('options').appendChild(group)
    }
    presets('Time of day', 'night', ['Day', 'Sunset', 'Night'])
    presets('Weather', 'weather', ['Clear', 'Fog', 'Rain'])
    presets('Graphics', 'graphics', ['Max FPS', 'Balanced', 'Quality'])
    option('Camera', ['Chase', 'Wide', 'Close', 'Driver'][g.view], () => (g.view = (g.view + 1) % 4))
    option('Return to road', 'R', () => {
      g.recover()
      g.pause = ''
    })
    if (g.action)
      option('End job', '×', () => {
        g.finish(false)
        g.pause = ''
      })
    if (g.waypoint) option('Clear GPS', '×', () => (g.waypoint = null))
  }
}
function waypoint(g, camera) {
  const el = $('marker'),
    p = g.p
  let target = g.target
  if (!target || g.ride?.trip) {
    el.hidden = true
    return
  }
  const path = route(p, target),
    d = dist(p, target)
  const next = d < 58 ? target : path.find((q) => dist(q, p) > 19) || target
  const angle = angleDelta(g.viewYaw, heading(p, next))
  const pos = new T.Vector3(next.x, heightAt(next.x, next.z) + 4, next.z).project(camera)
  const x = Math.abs(angle) > 1.35 ? Math.sign(-angle) : pos.x
  const y = Math.abs(angle) > 1.35 ? 0.15 : pos.y
  el.hidden = false
  el.style.left = clamp(50 + x * 50, 7, 93) + '%'
  el.style.top = clamp(50 - y * 50, 20, g.walking ? 35 : 53) + '%'
  $('symbol').style.transform = 'rotate(' + (x < -0.84 ? 180 : x > 0.84 ? 0 : 90) + 'deg)'
  let hint = ''
  if (g.action && !g.onFootJob && d < 110) {
    const after = g.action.legs?.[g.stage]?.find((q) => dist(q, target) > 18)
    if (after) {
      const turn = angleDelta(heading(p, target), heading(target, after))
      if (Math.abs(turn) > 0.79) hint = turn > 0 ? 'Left  ·  ' : 'Right  ·  '
    } else if (g.stage === g.action.path.length - 1) hint = 'Finish  ·  '
  }
  $('distance').textContent = hint + (d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.ceil(d) + ' m')
}
export function ui(g, action) {
  citySearch(g)
  const updateWaymo = waymoPanel(g)
  const credits = $('streetCredits').querySelector('div')
  for (const [source, songs] of [
    ['Bands', jazz],
    ['Clubs', dance],
    ['Car stereos', rap],
  ]) {
    const label = document.createElement('b')
    label.textContent = source
    credits.append(label)
    for (const song of songs) {
      const row = document.createElement('p')
      const link = document.createElement('a')
      link.href = song.url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = song.title
      row.append(link, ' · ' + song.artist)
      credits.append(row)
    }
  }
  $('hud').hidden = false
  $('stars').innerHTML = star.repeat(5)
  $('rpm').innerHTML = '<i></i>'.repeat(25)
  $('job').onclick = () => action('KeyE')
  $('interaction').onclick = () => action('KeyE')
  $('gamePad').addEventListener('pointerdown', (event) => {
    if (g.inside && !g.pause) g.room.press(event.target.closest('button')?.dataset.hold)
  })
  const directions = {
    KeyA: 'left',
    KeyD: 'right',
    KeyW: 'up',
    KeyS: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
  }
  window.addEventListener('keydown', (event) => {
    if (g.inside && !g.pause && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey)
      g.room.press(directions[event.code])
  })
  for (const [button, id] of categories) $(button).onclick = () => selectCategory(id)
  $('radar').onclick = () => action('KeyM')
  $('resume').onclick = () => (g.pause = '')
  $('openGarage').onclick = () => (g.pause = 'garage')
  $('openMap').onclick = () => (g.pause = 'map')
  $('openSettings').onclick = () => (g.pause = 'settings')
  window.addEventListener('resize', () => menu(g))
  let prev = '',
    lastMap = -1,
    lastStreet = -1,
    lastSegment,
    radioUntil = 0,
    lastPlace = null
  return (camera) => {
    updateWaymo()
    if (prev !== g.pause) {
      prev = g.pause
      menu(g)
    }
    if (g.pause) return
    const p = g.p
    const inside = !!g.inside
    $('tips').hidden = g.cockpit
    if (g.inside !== lastPlace || g.t - lastStreet >= 0.21 || g.t < 0.05) {
      $('district').textContent = inside ? g.inside.name : district(p.x, p.z)
      $('street').textContent = inside ? '' : nearest(p.x, p.z)?.road.name || ''
      $('locationHint').textContent = inside ? district(p.x, p.z) : 'San Francisco'
      lastStreet = g.t
      lastPlace = g.inside
    }
    const playing = inside && g.room.playing
    const focus = inside && g.room.focused
    const prompt = g.ride?.waymo
      ? ''
      : inside
        ? g.room.prompt
        : g.entrance
          ? 'Enter ' + g.entrance.name
          : g.ride
            ? 'Get off ' + carNames[g.ride.model]
            : g.transit
              ? (g.transit.waymo ? 'Ride in ' : 'Board ') + carNames[g.transit.model]
              : ''
    $('hud').classList.toggle('indoors', inside)
    $('hud').classList.toggle('focused', !!focus)
    $('hud').classList.toggle('playing', !!playing)
    $('radar').hidden = inside
    $('interaction').hidden = !prompt
    if (prompt && $('interactionText').textContent !== prompt) $('interactionText').textContent = prompt
    $('pad').hidden = $('pedals').hidden = !!focus || !!g.ride?.waymo
    $('gamePad').hidden = !playing
    html($('cash'), '<span>$</span>' + money(g.profile.cash))
    ;[...$('stars').children].forEach((s, i) => s.classList.toggle('lit', i < g.stars))
    const chase = g.chase
    html(
      $('chase'),
      !g.stars
        ? ''
        : chase.arrest > 0.1
          ? 'Busted in ' + Math.ceil(4 - chase.arrest)
          : chase.lost > 0.1
            ? 'Evading  ' + Math.min(99, Math.round((chase.lost / 5.5) * 100)) + '%'
            : 'In pursuit',
    )
    $('speed').hidden = g.walking || inside || !!g.ride || g.cockpit
    const speed = Math.round(Math.abs(p.v) * 2.23694)
    const gear = Math.min(5, Math.floor(speed / 24) + 1)
    const rev = p.v < 0 ? speed / 26 : (speed - (gear - 1) * 24) / 24
    html($('num'), '<i>' + '0'.repeat(Math.max(0, 3 - String(speed).length)) + '</i>' + speed)
    html($('gear'), p.v < -0.1 ? 'R' : speed ? String(gear) : 'N')
    ;[...$('rpm').children].forEach((s, i) => {
      const c = (i < Math.round(4 + 21 * rev) ? 'active ' : '') + (i > 20 ? 'hot' : '')
      if (s.className !== c) s.className = c
    })
    // Keep job prompts and driving alerts ahead of station announcements.
    const segment = g.sound.tuned ? g.sound.segment : null
    if (lastSegment !== segment) {
      lastSegment = segment
      radioUntil = g.t + 3.5
    }
    let notice = g.until > g.t && g.message !== g.entrance?.name ? g.message : ''
    if (!notice && segment && g.t < radioUntil)
      notice = `<div class="broadcast"><span><small><i class="stripes"></i>98.3 Bay FM</small>${segment.title}</span>
        <button data-tap="KeyN" aria-label="Next radio segment"><kbd>N</kbd> Next</button></div>`
    html($('toast'), notice)
    let job = ''
    if (!inside && g.action) {
      const m = g.action,
        sec = Math.max(Math.ceil(g.time), 0)
      const timer = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
      job =
        '<div class="status">' +
        flag +
        '<div><small>' +
        (g.onFootJob
          ? g.stage === 1
            ? 'Pick up on foot'
            : 'Deliver on foot'
          : g.target
            ? 'Checkpoint ' + g.stage + ' / ' + (m.path.length - 1)
            : 'Evade patrol') +
        '</small><b>' +
        m.name +
        '</b></div><strong>' +
        timer +
        '</strong></div>'
    } else if (!inside && !g.entrance && g.nearby) {
      job =
        '<button aria-label="Start ' +
        g.nearby.name +
        '">' +
        flag +
        '<div><small>' +
        g.nearby.type +
        ' · $' +
        money(g.nearby.pay) +
        '</small><b>' +
        g.nearby.name +
        '</b></div><kbd>E</kbd></button>'
    }
    $('job').hidden = !job
    html($('job'), job)
    const exit = inside ? 'Leave' : g.walking ? (g.transit?.waymo ? 'Ride' : 'Enter') : 'Exit'
    const tour = (inChinatown(p.x, p.z) || inNorthBeach(p.x, p.z)) && !g.action
    const hints = g.ride
      ? [
          ...(g.ride.waymo
            ? [
                ['E', 'Change destination'],
                ['F', 'End ride'],
              ]
            : [['F', 'Get off']]),
          ['M', 'Map'],
          ['Esc', 'Pause'],
        ]
      : inside
        ? [
            ['W A S D', 'Move'],
            ['Shift', 'Sprint'],
            ['F', 'Leave venue'],
            ['M', 'Map'],
            ['Esc', 'Pause'],
          ]
        : g.walking
          ? [
              ['W A S D', 'Move'],
              ['Shift', 'Sprint'],
              ['F', g.transit?.waymo ? 'Ride in Waymo' : 'Enter car'],
              ['Space', 'Jump'],
              ['C', 'Camera'],
              ['M', 'Map'],
              tour ? ['P', 'Photo tour'] : ['Esc', 'Pause'],
            ]
          : [
              ['W A S D', 'Drive'],
              ['Space', 'Handbrake'],
              ['F', 'Exit car'],
              ['C', 'Camera'],
              ...(g.sound.hasStation ? [['T', 'Radio']] : []),
              ['M', 'Map'],
              tour ? ['P', 'Photo tour'] : ['Esc', 'Pause'],
            ]
    if (
      html(
        $('tips'),
        hints
          .map(
            ([key, desc]) =>
              '<button data-key="' +
              key +
              '">' +
              key
                .split(' ')
                .map((k) => '<kbd>' + k + '</kbd>')
                .join('') +
              desc +
              '</button>',
          )
          .join(''),
      )
    ) {
      document.querySelector('[data-tap="KeyF"]').innerText = exit
      const extra = $('pad').lastElementChild
      extra.dataset.hold = inside ? 'shift' : 'space'
      extra.innerText = inside ? 'Sprint' : g.walking ? 'Jump' : 'Drift'
    }
    if (inside) {
      $('marker').hidden = true
      return
    }
    if (g.t - lastMap > 1 / 26 || g.t < 0.05) {
      renderMap($('mini'), g, false)
      $('north').style.left = 50 + Math.sin(g.viewYaw) * 49 + '%'
      $('north').style.top = 50 - Math.cos(g.viewYaw) * 49 + '%'
      lastMap = g.t
    }
    waypoint(g, camera)
  }
}
