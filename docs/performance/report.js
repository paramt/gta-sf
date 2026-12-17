const { scenes, chrome: version, buffer, gpu, viewport, deviceScaleFactor } = window.baylineResults
const $ = (id) => document.getElementById(id)
const icon = (name) => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
const sizes = (mode) => buffer[mode].join(' × ')
const modes = { before: 'Before', after: 'Max FPS', quality: 'Quality' }
const starts = { 'north-beach': 'marquee', chinatown: 'dragon' }
const short = {
  cookie: 'Fortune Cookie Factory',
  cathedral: "Old Saint Mary’s",
  molinari: 'Molinari Deli',
  stockton: 'Stockton Market',
  lanterns: 'Grant lanterns',
  'park-drive': 'Columbus by the park',
  'broadway-drive': 'Toward Broadway',
}
const cut = $('wipe')
const viewer = $('viewer')
const metric = $('metric')
let selected, area, rows, mean, request = 0
const videoCard = gpu?.match(/Renderer: ([^,]+)/)?.[1] || gpu || 'WebGL 2'
$('setup').textContent = [videoCard, 'Chrome ' + version.split('.')[0], viewport.width + ' × ' + viewport.height + ' at ' + deviceScaleFactor + '×', 'Uncapped'].join('   ·   ')
$('machine').textContent = 'Chrome ' + version + ' on ' + videoCard + ', with a ' + viewport.width + ' × ' + viewport.height + ' viewport and a ' + deviceScaleFactor + '× pixel ratio. Frame limits and GPU vsync were disabled in the test browser.'
$('modes').textContent = 'Before uses the pre-optimization game at ' + sizes('before') + '. After uses the new Max FPS default at ' + sizes('after') + '. Quality runs the new code at ' + sizes('quality') + '.'

function aggregate(group) {
  const result = {}
  for (const mode in modes) {
    result[mode] = {}
    for (const key of Object.keys(group[0][mode])) {
      result[mode][key] = group.reduce((sum, r) => sum + r[mode][key], 0) / group.length
    }
  }
  return result
}
const format = (n, key) => n.toFixed(key === 'p95' ? 1 : 0)
function delta(a, b, key) {
  if (key === 'fps' || key === 'peak') {
    const ratio = b / a
    return ratio.toFixed(Math.abs(ratio - 2) < 0.005 ? 3 : 2) + '×'
  }
  return (b > a ? '+' : '−') + Math.abs(100 * (b / a - 1)).toFixed(0) + '%'
}
function setMetric(el, scene, label) {
  const key = metric.value
  const a = scene.before[key], b = scene.after[key]
  const gain = delta(a, b, key)
  el.classList.toggle('slower', key === 'fps' || key === 'peak' ? b < a : b > a)
  const values = [label, format(a, key), format(b, key), gain]
  el.innerHTML = values.map((v) => '<span>' + v + '</span>').join('')
  const what = metric.selectedOptions[0].text
  el.setAttribute('aria-label', [scene.name || label, what, 'Before ' + values[1], 'After ' + values[2], gain].join(', '))
}
function refreshList() {
  for (const [i, button] of [...$('scenes').children].entries()) {
    setMetric(button, rows[i], short[rows[i].id] || rows[i].name)
    button.setAttribute('aria-pressed', rows[i] === selected)
  }
  setMetric($('mean'), mean, 'Scene mean')
}
function switchArea(region) {
  area = region
  rows = scenes.filter((s) => s.district === area)
  mean = aggregate(rows)
  for (const button of document.querySelectorAll('[data-area]')) {
    button.setAttribute('aria-pressed', button.dataset.area === area)
  }
  const gain = delta(mean.before.fps, mean.after.fps, 'fps')
  $('overview').innerHTML = rows.length + ' scenes · Average FPS <strong>' + Math.round(mean.before.fps) +
    ' → ' + Math.round(mean.after.fps) + '</strong><b>' + gain + '</b>'
  $('scenes').replaceChildren(...rows.map((s) => {
    const button = document.createElement('button')
    button.className = 'row cols'
    button.onclick = () => {
      show(s)
      if (matchMedia('(max-width: 920px)').matches) $('inspection').scrollIntoView({ block: 'start' })
    }
    return button
  }))
}

// Decode both frames before displaying either. Fast navigation must never
// leave frames from different streets on opposite sides of the divider.
async function loadScene(s) {
  const serial = ++request
  $('loading').textContent = 'Loading frames…'
  viewer.setAttribute('aria-busy', 'true')
  viewer.classList.remove('error')
  const frames = ['after', 'before'].map((mode) => {
    const img = new Image()
    img.className = mode
    img.alt = s.name + ' · ' + modes[mode]
    img.src = mode + '/' + s.id + '.webp'
    return img
  })
  try {
    await Promise.all(frames.map((img) => img.decode()))
    if (serial === request) $('plates').replaceChildren(...frames)
  } catch {
    if (serial !== request) return
    $('loading').textContent = 'Could not load this image pair.'
    viewer.classList.add('error')
  } finally {
    if (serial === request) viewer.setAttribute('aria-busy', 'false')
  }
}
function show(scene) {
  if (scene.district !== area) switchArea(scene.district)
  selected = scene
  starts[area] = scene.id
  history.replaceState(null, '', '#' + scene.id)
  const number = (n) => String(n).padStart(2, '0')
  const count = number(rows.indexOf(scene) + 1) + ' / ' + rows.length
  const sky = scene.weather === 'Rain' ? 'rain' : scene.time.toLowerCase()
  $('conditions').innerHTML = '<span>' + count + '</span><em>·</em>' + icon(sky) + scene.time +
    ' · ' + scene.weather.toLowerCase() + '<em>·</em>' + scene.camera
  $('name').textContent = scene.name
  $('original').innerHTML = 'Before<strong>' + Math.round(scene.before.fps) + ' FPS</strong>'
  $('new').innerHTML = 'Max FPS<strong>' + Math.round(scene.after.fps) + ' FPS</strong>'
  $('readings').innerHTML = Object.entries(modes).map(([mode, name]) => {
    const s = scene[mode]
    const cells = [s.fps.toFixed(1), s.peak, s.p95.toFixed(1), s.draws]
    return '<tr><th scope="row">' + name + '<span>' + sizes(mode) + '</span></th>' +
      cells.map((v) => '<td>' + v + '</td>').join('') + '</tr>'
  }).join('')
  const change = 100 * (scene.quality.fps / scene.before.fps - 1)
  const quality = Math.abs(change) < 0.5 ? 'within 0.5% of' : Math.abs(change).toFixed(0) + '% ' + (change > 0 ? 'above' : 'below')
  $('note').textContent = 'Max FPS averaged ' + delta(scene.before.fps, scene.after.fps, 'fps') +
    ' the original frame rate. At the original resolution, Quality was ' + quality + ' the original average.'
  refreshList()
  loadScene(scene)
}
function move(step) {
  show(rows[(rows.indexOf(selected) + step + rows.length) % rows.length])
}
function split(value) {
  cut.value = value
  const n = cut.valueAsNumber
  viewer.style.setProperty('--x', n + '%')
  viewer.classList.toggle('single', n === 100 || n === 0)
  $('original').hidden = n < 18
  $('new').hidden = n > 82
  cut.setAttribute('aria-valuetext', n + '% before, ' + (100 - n) + '% after')
  for (const button of document.querySelectorAll('[data-split]')) {
    const state = n === 100 || n === 0 ? n : 50
    button.setAttribute('aria-pressed', +button.dataset.split === state)
  }
}
function expand(on) {
  document.body.classList.toggle('large', on)
  const button = $('expand-view')
  button.setAttribute('aria-pressed', on)
  button.setAttribute('aria-label', on ? 'Exit enlarged comparison' : 'Enlarge comparison')
  button.innerHTML = icon(on ? 'close' : 'expand')
  for (const el of document.querySelectorAll('.mast,.district-line,.directory,footer')) el.inert = on
  button.focus({ preventScroll: true })
}
for (const button of document.querySelectorAll('[data-area]')) {
  button.onclick = () => show(scenes.find((s) => s.id === starts[button.dataset.area]))
}
for (const button of document.querySelectorAll('[data-split]')) button.onclick = () => split(button.dataset.split)
cut.oninput = () => split(cut.value)
metric.onchange = refreshList
$('back').onclick = () => move(-1)
$('next').onclick = () => move(1)
$('method').onclick = () => $('details').showModal()
$('expand-view').onclick = () => expand(!document.body.classList.contains('large'))
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.altKey || e.ctrlKey || $('details').open) return
  if (e.key === 'Escape' && document.body.classList.contains('large')) expand(false)
  if (e.key === '[' || e.key === ']') move(e.key === '[' ? -1 : 1)
})
function openHash() {
  const target = location.hash.slice(1)
  show(scenes.find((s) => s.id === target) || scenes.find((s) => s.id === 'marquee'))
}
window.addEventListener('hashchange', openHash)
openHash()
split(50)
