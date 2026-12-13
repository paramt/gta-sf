import * as T from 'three'
import { preload, environment, cityscape } from './visuals.js'
import { clamp } from './city.js'
import { Game } from './game.js'
import { AudioBus } from './audio.js'
import { ui, $ } from './ui.js'

async function main() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(54, innerWidth / innerHeight, 0.13, 2400)
  const renderer = new T.WebGLRenderer({
    canvas: $('game'),
    antialias: true,
    powerPreference: 'high-performance',
  })
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, Math.sqrt(2600000 / (innerWidth * innerHeight))))
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)
  await preload((n) => ($('progress').firstChild.style.width = n * 100 + '%'))
  const env = environment(scene, renderer),
    city = cityscape(scene)
  const audio = new AudioBus(),
    g = new Game(scene, city, audio)
  const keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    space: false,
    shift: false,
    horn: false,
    rear: false,
  }
  const keyMap = {
    KeyW: 'up',
    KeyS: 'down',
    KeyA: 'left',
    KeyD: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    Space: 'space',
    ShiftLeft: 'shift',
    ShiftRight: 'shift',
    KeyH: 'horn',
    KeyQ: 'rear',
  }
  function release() {
    for (const k in keys) keys[k] = false
  }
  function action(code) {
    if (code === 'KeyM' || code === 'Escape') {
      release()
      g.pause = code === 'KeyM' ? (g.pause === 'map' ? '' : 'map') : g.pause ? '' : 'settings'
      return
    }
    if (code === 'KeyG') {
      g.pause = g.pause === 'garage' ? '' : 'garage'
      return
    }
    if (code === 'KeyX' && !g.action) {
      g.waypoint = null
      g.pause = ''
      g.notify('GPS cleared')
      return
    }
    if (g.pause) return
    if (code === 'KeyE') g.start(g.nearby)
    if (code === 'KeyF') g.interact()
    if (code === 'KeyR') g.recover()
    if (code === 'KeyC' && !g.walking) {
      g.view = (g.view + 1) % 3
      g.notify(['Chase camera', 'Wide camera', 'Close camera'][g.view], 1.5)
    }
    if (code === 'KeyT' || code === 'KeyV') {
      const key = code === 'KeyT' ? 'radio' : 'mute'
      g.profile[key] = !g.profile[key]
      g.save()
      g.notify(
        key === 'radio'
          ? g.profile.radio
            ? '98.3   Bay FM'
            : 'Radio off'
          : g.profile.mute
            ? 'Sound off'
            : 'Sound on',
        1.75,
      )
    }
  }
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    audio.start()
    if (e.code in keyMap) {
      if (!g.pause) keys[keyMap[e.code]] = true
      e.preventDefault()
    }
    if (!e.repeat) action(e.code)
  })
  window.addEventListener('keyup', (e) => {
    if (e.code in keyMap) keys[keyMap[e.code]] = false
  })
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      release()
      if (!g.pause) g.pause = 'settings'
      audio.ctx?.suspend()
    }
  })
  let drag
  window.addEventListener('pointerdown', (e) => {
    audio.start()
    const button = e.target.closest('button')
    if (button) {
      const { hold, tap, key } = button.dataset
      if (tap) action(tap)
      const keyCode =
        key === 'W A S D' ? 'KeyW' : key === 'Esc' ? 'Escape' : key?.length === 1 ? 'Key' + key : key
      const k = hold || keyMap[keyCode]
      if (k || key === 'Shift') {
        const which = k || 'shift'
        button.setPointerCapture(e.pointerId)
        button.addEventListener('lostpointercapture', () => (keys[which] = false), { once: true })
        keys[which] = true
      } else if (keyCode) action(keyCode)
    } else if (!g.pause && e.target === $('game')) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
      e.target.setPointerCapture(e.pointerId)
    }
  })
  window.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId || g.pause) return
    g.orbit -= (e.clientX - drag.x) * 0.007
    g.pitch = clamp(g.pitch + (e.clientY - drag.y) * 0.003, -0.27, 0.6)
    g.rest = 1.6
    drag.x = e.clientX
    drag.y = e.clientY
  })
  const stopDrag = (e) => {
    if (drag?.id === e.pointerId) drag = null
  }
  window.addEventListener('pointerup', stopDrag)
  window.addEventListener('pointercancel', stopDrag)
  const drawHud = ui(g, action)
  let previous = 0,
    pause = false
  const frame = (now) => {
    const dt = previous ? clamp((now - previous) / 1000, 0.0001, 0.1) : 1 / 60
    previous = now
    audio.update(g, keys)
    if (!g.pause) {
      const steps = Math.ceil(dt * 90)
      for (let n = 0; n < steps; n++) g.tick(dt / steps, keys)
      g.draw(dt, camera, keys)
      env(g.p, g.t, g.profile.night)
      renderer.render(scene, camera)
    } else if (!pause) {
      release()
    }
    pause = !!g.pause
    drawHud(camera)
    if (g.pause === 'garage') g.garage.draw(dt)
    requestAnimationFrame(frame)
  }
  if (import.meta.env.DEV) window.bayline = { g, camera, renderer, keys, scene }
  frame(performance.now())
  $('loading').hidden = true
}
main().catch((e) => {
  console.error(e)
  $('loading').querySelector('small').textContent = 'Unable to load the city. Check WebGL 2 and reload.'
})
