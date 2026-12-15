import { finish } from './districts.js'
import { streetPose, styles } from './homes.js'
import { editsFor, setEdits } from './homeStore.js'
import { projection, rectify } from './registration.js'
import { clamp } from './city.js'
import { walkingView } from './sightline.js'
import './homePanel.css'

export function homePanel(g, overlay, camera, frame, close) {
  const panel = document.createElement('div')
  panel.id = 'house'
  panel.setAttribute('aria-label', 'House details')
  panel.hidden = true
  panel.innerHTML = `
    <div class="streetViews" role="group" aria-label="Street view">
      <button data-look="-.76" aria-label="View from the left" title="View from the left">‹</button>
      <button data-look="0" title="Return to front view">Street view</button>
      <button data-look=".76" aria-label="View from the right" title="View from the right">›</button>
      <button id="walkHere">Walk here</button>
      <button id="editHome" aria-expanded="false" aria-controls="homeDetails">Edit house</button>
    </div>
    <div id="homeDetails" hidden>
      <div class="byline"></div>
      <h2></h2>
      <p class="survey"></p>
      <div id="modelChoice">
        <label>Architecture<select id="design"></select></label>
        <label>Floors<select id="floors"></select></label>
        <label>Street level<select id="homeGarage">
          <option value="right">Garage on right</option><option value="left">Garage on left</option>
          <option value="roomsLeft">Entry on left</option><option value="roomsRight">Entry on right</option>
        </select></label>
        <div id="housePaint">
          <label><input aria-label="Wall color" type="color" id="wall">Walls</label>
          <label><input aria-label="Trim color" type="color" id="trim">Trim</label>
          <label><input aria-label="Front door color" type="color" id="door">Door</label>
        </div>
      </div>
      <div id="photoChoice" hidden>
        <label>Front shape<select id="profile">
          <option value="Plane">Flat wall</option><option value="Left">Bay on left</option>
          <option value="Right">Bay on right</option><option value="Pair">Twin bays</option>
        </select></label>
        <button id="removeWall">Remove photo</button>
      </div>
      <input id="homeFile" type="file" accept="image/jpeg,image/png,image/webp" hidden>
      <button id="addWall">Fit a photo</button>
      <p>Use a clear photo of the front from across the street. The selected area stays in this browser.</p>
      <footer><button id="resetHome">Reset house</button><output aria-live="polite"></output></footer>
    </div>
    <div id="align" role="dialog" aria-label="Fit a house photo" aria-modal="true" hidden>
      <div class="workspace">
        <div class="photoTitle"><h2>Fit the front wall</h2><p>Drag the four handles to the roofline and the base of the wall. Leave out the sky and sidewalk.</p></div>
        <div id="register">
          <canvas></canvas>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path fill-rule="evenodd"></path><polygon vector-effect="non-scaling-stroke"></polygon>
          </svg>
        </div>
        <footer>
          <button id="cancelWall">Cancel</button>
          <button id="clearPins">Reset corners</button>
          <button id="applyWall">Apply to house</button>
        </footer>
      </div>
    </div>`
  overlay.append(panel)
  const $ = (selector) => panel.querySelector(selector)
  const details = $('#homeDetails'),
    toggle = $('#editHome'),
    info = $('output')
  const picker = $('#homeFile'),
    align = $('#align'),
    board = $('#register'),
    preview = $('canvas'),
    apply = $('#applyWall')
  for (const style of styles) $('#design').add(new Option(style, style))
  for (let i = 1; i <= 6; i++) $('#floors').add(new Option(String(i), String(i)))
  let view,
    bitmap,
    pins,
    walk,
    version = 0
  $('#walkHere').onclick = () => {
    if (!walk || g.action) return
    const destination = walk,
      name = view.name
    close()
    g.walkHere(destination, name)
  }
  function render() {
    const h = view.home,
      b = h.b,
      edit = editsFor(b)
    const current = { ...h, ...edit }
    const face = !!edit?.photo
    $('.byline').textContent = (b.year ? 'Built ' + b.year + '  ·  ' : '') + h.w.toFixed(1) + ' m wide'
    $('h2').textContent = view.name
    $('.survey').textContent =
      (face ? 'Local photograph' : edit ? 'Custom facade' : 'Estimated facade') +
      (h.driveway ? '  ·  Mapped driveway' : '') +
      (h.address?.confidence === 'parcel'
        ? '  ·  Parcel match'
        : h.address?.confidence === 'nearby'
          ? '  ·  Nearby match'
          : '')
    $('#design').value = current.style
    $('#floors').value = String(current.floors)
    $('#homeGarage').value =
      current.garage === 'none' ? (current.entry === 'left' ? 'roomsLeft' : 'roomsRight') : current.garage
    $('#wall').value = '#' + finish(b).getHexString()
    if (!h.photoOnly) {
      $('#trim').value = current.trim
      $('#door').value = current.door
    }
    $('#profile').value = current.profile || 'Plane'
    $('#modelChoice').hidden = face || !!h.photoOnly
    $('#photoChoice').hidden = !face
    $('#addWall').textContent = face ? 'Replace photo' : 'Fit a photo'
    $('#resetHome').disabled = !edit
  }
  function update(patch) {
    const id = ++version,
      b = view.home.b
    info.textContent = 'Saving…'
    const write = setEdits(b, patch)
    g.city.refreshHome(b)
    render()
    write.then((saved) => {
      if (id === version) info.textContent = saved ? 'Saved locally' : 'Session only'
    })
  }
  const closed = () => {
    details.hidden = true
    toggle.setAttribute('aria-expanded', 'false')
    toggle.textContent = 'Edit house'
  }
  toggle.onclick = () => {
    if (!view?.home) return
    if (!details.hidden) return closed()
    render()
    details.hidden = false
    toggle.setAttribute('aria-expanded', 'true')
    toggle.textContent = 'Done'
  }
  $('#design').onchange = (e) => update({ style: e.target.value })
  $('#floors').onchange = (e) => update({ floors: Number(e.target.value) })
  $('#homeGarage').onchange = (e) => {
    const value = e.target.value
    update(
      value.startsWith('rooms')
        ? { garage: 'none', entry: value === 'roomsLeft' ? 'left' : 'right' }
        : { garage: value },
    )
  }
  $('#profile').onchange = (e) => update({ profile: e.target.value })
  for (const key of ['wall', 'trim', 'door']) $('#' + key).onchange = (e) => update({ [key]: e.target.value })
  $('#resetHome').onclick = () => update(null)
  $('#removeWall').onclick = () => update({ photo: null })
  panel.querySelectorAll('[data-look]').forEach((button) => {
    button.onclick = () => frame(streetPose(view.home, camera.aspect, Number(button.dataset.look)))
  })
  $('#addWall').onclick = () => picker.click()
  function cancel() {
    bitmap?.close()
    bitmap = null
    preview.width = preview.height = 1
    align.hidden = true
    picker.value = ''
    if (!details.hidden) $('#addWall').focus()
  }
  $('#cancelWall').onclick = cancel
  const handles = []
  function drawPins() {
    let coords = ''
    for (const [i, [x, y]] of pins.entries()) {
      handles[i].style.left = x * 100 + '%'
      handles[i].style.top = y * 100 + '%'
      coords += x * 100 + ',' + y * 100 + ' '
    }
    $('polygon').setAttribute('points', coords)
    $('path').setAttribute('d', 'M0,0 H100 V100 H0 Z M' + coords + 'Z')
    apply.disabled = !projection(pins)
    board.classList.toggle('invalid', apply.disabled)
  }
  function resetPins() {
    pins = [
      [0.15, 0.12],
      [0.85, 0.12],
      [0.85, 0.9],
      [0.15, 0.9],
    ]
    drawPins()
  }
  $('#clearPins').onclick = resetPins
  for (const corner of ['Upper left', 'Upper right', 'Lower right', 'Lower left']) {
    const handle = document.createElement('button'),
      i = handles.length
    handle.className = 'handle'
    handle.setAttribute('aria-label', corner + ' corner')
    handle.onpointerdown = (e) => handle.setPointerCapture(e.pointerId)
    handle.onpointermove = (e) => {
      if (!handle.hasPointerCapture(e.pointerId)) return
      const r = board.getBoundingClientRect()
      pins[i] = [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]
      drawPins()
    }
    handle.onkeydown = (e) => {
      if (!e.key.startsWith('Arrow')) return
      for (const [j, pair] of [
        ['ArrowLeft', 'ArrowRight'],
        ['ArrowUp', 'ArrowDown'],
      ].entries())
        pins[i][j] = clamp(
          pins[i][j] + ((e.key === pair[1]) - (e.key === pair[0])) * (e.shiftKey ? 0.025 : 0.003),
          0,
          1,
        )
      e.preventDefault()
      drawPins()
    }
    board.append(handle)
    handles.push(handle)
  }
  picker.onchange = async () => {
    const file = picker.files[0],
      id = version
    if (!file) return
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error()
      const source = await createImageBitmap(file, { imageOrientation: 'from-image' })
      if (id !== version) {
        source.close()
        return
      }
      bitmap = source
      const scale = Math.min(1, 1700 / Math.max(source.width, source.height))
      preview.width = source.width * scale
      preview.height = source.height * scale
      preview.getContext('2d').drawImage(source, 0, 0, preview.width, preview.height)
      align.hidden = false
      resetPins()
      handles[0].focus()
    } catch {
      info.textContent = 'Try a JPG, PNG or WebP.'
      picker.value = ''
    }
  }
  apply.onclick = async () => {
    apply.disabled = true
    const image = bitmap
    try {
      const photo = await rectify(image, pins, view.home.w / view.home.height)
      if (bitmap !== image) return
      cancel()
      update({ photo, face: view.home.face })
    } catch {
      if (bitmap === image) {
        cancel()
        info.textContent = 'Could not fit photo.'
      }
    }
  }
  function intercept(code) {
    if (!align.hidden) {
      if (code === 'Escape') cancel()
      return true
    }
    if (code === 'Escape' && !details.hidden) {
      closed()
      return true
    }
    return false
  }
  panel.addEventListener('keydown', (e) => {
    if (!align.hidden && e.key === 'Tab') {
      const buttons = [...align.querySelectorAll('button:enabled')]
      const idx = buttons.indexOf(document.activeElement)
      buttons[(idx + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus()
      e.preventDefault()
    }
    if (e.key === 'Escape') {
      if (intercept(e.code)) e.stopPropagation()
    } else if (!align.hidden || e.target.matches('input,select') || ['Enter', 'Space'].includes(e.code))
      e.stopPropagation()
  })
  return {
    show(pose) {
      view = pose
      walk = pose?.home && !g.action ? walkingView(g.city.lots, pose.home) : null
      $('#walkHere').hidden = !walk
      ++version
      panel.hidden = !pose?.home
      closed()
      cancel()
      info.textContent = ''
    },
    intercept,
    get fitting() {
      return !align.hidden
    },
  }
}
