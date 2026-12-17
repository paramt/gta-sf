import { clamp, district, ground, coordinates } from './city.js'
import { walkingTours } from './ctWalk.js'
import './ctWalk.css'
import { homePanel } from './homePanel.js'

// Freeze the simulation and move an independent camera. Streaming follows the
// lens, so a photographer can go beyond the loaded area without moving the car.
export function photoMode(g, camera, canvas) {
  const overlay = document.getElementById('photo')
  const caption = overlay.querySelector('span')
  const degrees = overlay.querySelector('small')
  const lens = (g.lens = { aperture: 0, x: 0.5, y: 0.5, distance: 0 })
  const focusButton = overlay.querySelector('[data-photo="KeyF"]')
  const point = overlay.querySelector('i')
  function updateLens(mode) {
    lens.aperture = mode
    focusButton.textContent = ['Deep focus', 'Soft focus', 'Portrait'][mode]
    point.hidden = !mode
    point.style.left = lens.x * 100 + '%'
    point.style.top = (1 - lens.y) * 100 + '%'
  }
  let press
  canvas.addEventListener('pointerdown', (e) => {
    if (g.photo) press = { x: e.clientX, y: e.clientY }
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!g.photo || !press || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 3) return
    const r = canvas.getBoundingClientRect()
    lens.x = clamp((e.clientX - r.left) / r.width, 0, 1)
    lens.y = clamp(1 - (e.clientY - r.top) / r.height, 0, 1)
    updateLens(lens.aperture || 1)
  })
  let title,
    pos,
    yaw,
    pitch,
    fov,
    shutter = false
  function frame(view) {
    pos.set(view.x, view.y, view.z)
    yaw = view.yaw
    pitch = view.pitch
    fov = view.fov
  }
  const panel = homePanel(g, overlay, camera, frame, close)
  const tour = walkingTours(overlay, g, close)
  function open(view) {
    if (g.inside || g.pause) return
    g.photo = true
    press = null
    lens.x = lens.y = 0.5
    updateLens(0)
    pos = camera.position.clone()
    yaw = camera.rotation.y
    pitch = camera.rotation.x
    fov = camera.fov
    title = view?.name ? view : null
    if (view) frame(view)
    panel.show(view)
    tour.show(view)
    overlay.hidden = false
    overlay.classList.remove('clean')
  }
  function close() {
    panel.show(null)
    overlay.hidden = true
    g.photo = false
    shutter = false
  }
  function action(code) {
    if (panel.intercept(code)) return
    switch (code) {
      case 'Escape':
      case 'KeyP':
        close()
        break
      case 'BracketLeft':
        tour.step(-1)
        break
      case 'BracketRight':
        tour.step(1)
        break
      case 'KeyF':
        updateLens((lens.aperture + 1) % 3)
        break
      case 'KeyH':
        overlay.classList.toggle('clean')
        break
      case 'Enter':
        shutter = true
        break
      case 'KeyY':
        g.profile.night = (g.profile.night + 1) % 3
        g.save()
        break
      case 'KeyB':
        g.profile.weather = (g.profile.weather + 1) % 3
        g.save()
        break
    }
  }
  for (const button of overlay.querySelectorAll('[data-photo]'))
    button.onclick = () => action(button.dataset.photo)
  canvas.addEventListener(
    'wheel',
    (ev) => {
      if (!g.photo) return
      ev.preventDefault()
      fov = clamp(fov + ev.deltaY * 0.042, 17, 91)
    },
    { passive: false },
  )
  function move(dx, dy) {
    yaw -= (dx * 0.005 * fov) / 54
    pitch = clamp(pitch - (dy * 0.005 * fov) / 54, -1.565, 1.52)
  }
  function draw(dt, keys) {
    const d = dt * (keys.shift ? 137 : 14)
    const forward = (keys.up - keys.down) * d,
      right = (keys.right - keys.left) * d
    pos.x = clamp(pos.x - Math.sin(yaw) * forward + Math.cos(yaw) * right, -7960, 7960)
    pos.z = clamp(pos.z - Math.cos(yaw) * forward - Math.sin(yaw) * right, -8150, 6840)
    const floor = ground(pos.x, pos.z)
    pos.y = clamp(pos.y + d * (keys.space - keys.rear), Math.max(0.6, floor + 0.64), 780)
    camera.position.copy(pos)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.fov = fov
    camera.updateProjectionMatrix()
    const [lon, lat] = coordinates(pos.x, pos.z)
    if (title && Math.hypot(title.x - pos.x, title.z - pos.z) > 110) {
      title = null
      panel.show(null)
      tour.show(null)
    }
    caption.textContent = title?.name || district(pos.x, pos.z)
    degrees.textContent =
      lat.toFixed(4) +
      '° N · ' +
      (-lon).toFixed(4) +
      '° W   /   ' +
      Math.round(pos.y) +
      ' m   /   ' +
      Math.round(fov) +
      '°'
  }
  function finish() {
    if (!shutter) return
    shutter = false
    canvas.toBlob(
      (blob) => {
        if (!blob) return
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.download = 'Bayline - ' + caption.textContent.replaceAll('/', '-') + '.jpg'
        link.href = url
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 30000)
      },
      'image/jpeg',
      0.97,
    )
  }
  return {
    open,
    close,
    action,
    move,
    draw,
    finish,
    get saving() {
      return shutter
    },
  }
}
