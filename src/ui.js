import * as T from 'three'
import { clamp, dist, spots, district, heightAt } from './city.js'
import { missions, tapes, route } from './routes.js'
import { renderMap } from './map.js'
import { angleDelta, heading } from './dynamics.js'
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
  ['Start nearby job', 'E'],
  ['Look around', 'Drag'],
  ['Look back', 'Q'],
  ['Change camera', 'C'],
  ['Horn', 'H'],
  ['Radio', 'T'],
  ['Sound', 'V'],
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
function menu(g) {
  $('overlay').hidden = !g.pause
  $('hud').hidden = !!g.pause
  if (!g.pause) return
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
    $('summary').textContent =
      '♫  ' +
      g.profile.found.length +
      ' / ' +
      tapes.length +
      ' mixtapes    ·    ' +
      Object.keys(g.profile.best).length +
      ' / 4 jobs'
    $('mapTip').textContent = g.action
      ? 'GPS following job route'
      : g.waypoint
        ? 'Click to reroute  ·  X to clear'
        : 'Click a street to set GPS'
    renderMap($('bigmap'), g, true)
  } else {
    $('bindings').innerHTML = binding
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
    option('Bay FM', o.radio ? 'On' : 'Off', () => (o.radio = !o.radio))
    option('Time of day', o.night ? 'Sunset' : 'Day', () => (o.night = !o.night))
    option('Camera', ['Chase', 'Wide', 'Close'][g.view], () => (g.view = (g.view + 1) % 3))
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
  if (!target) {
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
  $('hud').hidden = false
  $('stars').innerHTML = star.repeat(5)
  $('rpm').innerHTML = '<i></i>'.repeat(25)
  $('job').onclick = () => action('KeyE')
  $('radar').onclick = () => action('KeyM')
  $('resume').onclick = () => (g.pause = '')
  $('openGarage').onclick = () => (g.pause = 'garage')
  $('openMap').onclick = () => (g.pause = 'map')
  $('openSettings').onclick = () => (g.pause = 'settings')
  window.addEventListener('resize', () => menu(g))
  let prev = '',
    lastMap = -1
  return (camera) => {
    if (prev !== g.pause) {
      prev = g.pause
      menu(g)
    }
    if (g.pause) return
    const p = g.p
    html($('district'), district(p.x, p.z))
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
    $('speed').hidden = g.walking
    const speed = Math.round(Math.abs(p.v) * 2.23694)
    const gear = Math.min(5, Math.floor(speed / 24) + 1)
    const rev = p.v < 0 ? speed / 26 : (speed - (gear - 1) * 24) / 24
    html($('num'), '<i>' + '0'.repeat(Math.max(0, 3 - String(speed).length)) + '</i>' + speed)
    html($('gear'), p.v < -0.1 ? 'R' : speed ? String(gear) : 'N')
    ;[...$('rpm').children].forEach((s, i) => {
      const c = (i < Math.round(4 + 21 * rev) ? 'active ' : '') + (i > 20 ? 'hot' : '')
      if (s.className !== c) s.className = c
    })
    html($('toast'), g.until > g.t ? g.message : '')
    let job = ''
    if (g.action) {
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
    } else if (g.nearby) {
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
    const exit = g.walking ? 'Enter' : 'Exit'
    const hints = g.walking
      ? [
          ['W A S D', 'Move'],
          ['Shift', 'Sprint'],
          ['F', 'Enter car'],
          ['Space', 'Jump'],
          ['M', 'Map'],
          ['Esc', 'Pause'],
        ]
      : [
          ['W A S D', 'Drive'],
          ['Space', 'Handbrake'],
          ['F', 'Exit car'],
          ['C', 'Camera'],
          ['M', 'Map'],
          ['Esc', 'Pause'],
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
      document.querySelector('[data-hold="space"]').innerText = g.walking ? 'Jump' : 'Drift'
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
