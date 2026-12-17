import { preloadSurvey } from './aerial.js'
import * as T from 'three'
import { preloadTextures } from './textures.js'
import { reflections } from './radiance.js'
import { preload, environment, cityscape, assets } from './visuals.js'
import { initRoutes } from './routes.js'
import { clamp, loadCity, spots } from './city.js'
import { loadAddresses } from './addresses.js'
import { loadDriveways } from './homes.js'
import { loadGardens } from './gardens.js'
import { loadHomeEdits } from './homeStore.js'
import { createCockpit } from './cockpit.js'
import { sightline } from './sightline.js'
import { photoMode } from './photo.js'
import { optics } from './optics.js'
import { graphicsFor, pixelRatio } from './graphics.js'
import { Game } from './game.js'
import { AudioBus } from './audio.js'
import { ui, $ } from './ui.js'

async function main() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(54, innerWidth / innerHeight, 0.22, 35000)
  // Layer 1 holds camera-culled instances. Layer 2 is ground omitted from
  // street reflections. Layer 3 carries detail omitted from both reflections.
  camera.layers.enable(1)
  camera.layers.enable(2)
  camera.layers.enable(3)
  const renderer = new T.WebGLRenderer({
    canvas: $('game'),
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.info.autoReset = false
  await Promise.all([
    loadCity().then(loadAddresses),
    loadDriveways(),
    loadGardens(),
    loadHomeEdits(),
    preloadTextures(),
    preloadSurvey(),
    preload((n) => ($('progress').firstChild.style.width = n * 83 + '%')),
  ])
  initRoutes()
  const env = environment(scene, renderer, assets),
    city = cityscape(scene)
  const reflect = reflections(renderer, scene)
  const render = optics(renderer)
  const arrivals = new Map([
    ['north-beach', 'North Beach'],
    ['chinatown', 'Chinatown'],
    ['dogpatch', 'Dogpatch'],
  ])
  const arrival = arrivals.get(import.meta.env.MODE) || arrivals.get(location.hash.slice(1))
  const audio = new AudioBus(),
    g = new Game(scene, city, audio, arrival)
  const dash = createCockpit(assets, scene)
  const photos = photoMode(g, camera, renderer.domElement)
  if (arrival) g.toSpot(spots.find((s) => s.name === arrival))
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
    if (g.pause === 'waymo') return
    if (g.photo) return photos.action(code)
    if (code === 'KeyP' && !g.inside && !g.pause) {
      release()
      return photos.open()
    }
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
    if (code === 'KeyB' && !g.inside) {
      g.profile.weather = (g.profile.weather + 1) % 3
      g.save()
      g.notify(['Clear skies', 'Marine fog', 'Rain'][g.profile.weather], 1.55)
    }
    if (code === 'KeyE') g.use()
    if (code === 'KeyF') g.interact()
    if (code === 'KeyR') g.recover()
    if (code === 'KeyC' && g.walking && !g.inside) {
      g.eyeLevel = !g.eyeLevel
      g.notify(g.eyeLevel ? 'First person' : 'Follow camera', 1.2)
    }
    if (code === 'KeyC' && !g.walking && !g.ride) {
      g.view = (g.view + 1) % 4
      g.notify(['Chase camera', 'Wide camera', 'Close camera', 'Driver view'][g.view], 1.5)
    }
    if (code === 'KeyN' && g.inCar && g.profile.carRadio) audio.nextSegment()
    if (code === 'KeyT' && g.inCar && audio.hasStation) {
      g.profile.carRadio = !g.profile.carRadio
      g.save()
      if (!g.profile.carRadio) g.notify('Radio off', 1.75)
      else if (g.profile.mute) g.notify('Bay FM muted · V for sound', 1.75)
      else g.until = 0
    }
    if (code === 'KeyV') {
      g.profile.mute = !g.profile.mute
      g.save()
      g.notify(g.profile.mute ? 'Sound off' : 'Sound on', 1.75)
    }
  }
  window.addEventListener('keydown', (e) => {
    if (g.pause === 'waymo') return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    audio.start()
    if (e.code in keyMap) {
      if (!g.pause) keys[keyMap[e.code]] = true
      e.preventDefault()
    }
    if (!e.repeat) action(e.code)
    audio.syncRadio(g)
  })
  window.addEventListener('keyup', (e) => {
    if (e.code in keyMap) keys[keyMap[e.code]] = false
  })
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      release()
      if (g.photo) photos.close()
      if (!g.pause) g.pause = 'settings'
      audio.syncRadio(g)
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
    audio.syncRadio(g)
  })
  window.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId || g.pause) return
    if (g.photo) {
      photos.move(e.clientX - drag.x, e.clientY - drag.y)
      drag.x = e.clientX
      drag.y = e.clientY
      return
    }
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
  g.inspect = (place, name) => {
    if (g.inside || !place) return
    release()
    g.pause = ''
    drawHud(camera)
    photos.open(sightline(city.lots, place, name, camera.aspect))
  }
  let previous = 0,
    pause = false
  let activeMode
  window.addEventListener('resize', () => (activeMode = null))
  const frame = (now) => {
    const dt = previous ? clamp((now - previous) / 1000, 0.0001, 0.1) : 1 / 60
    renderer.info.reset()
    previous = now
    const mode = graphicsFor(g)
    if (!g.pause && mode !== activeMode) {
      const ratio = pixelRatio(mode, innerWidth, innerHeight, devicePixelRatio)
      renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio)
      camera.aspect = innerWidth / innerHeight
      camera.updateProjectionMatrix()
      activeMode = mode
    }
    audio.update(g, keys)
    $('hud').hidden = !!g.photo || !!g.pause
    if (g.photo) {
      // Resume and P can land before the next menu refresh. Photo mode
      // skips drawHud, so dismiss any leftover pause layer here too.
      $('overlay').hidden = true
      photos.draw(dt, keys)
      const loc = camera.position
      // Export a separate, supersampled frame without changing CSS size.
      if (photos.saving) {
        const zoom = Math.min(
          3,
          Math.sqrt(5.95e6 / (innerWidth * innerHeight)),
          renderer.capabilities.maxTextureSize / Math.max(innerWidth, innerHeight),
        )
        renderer.setDrawingBufferSize(innerWidth, innerHeight, zoom)
        activeMode = null
      }
      g.lens.distance = loc.distanceTo(g.p.obj.position)
      g.actors.draw(g, dt, g.t, loc)
      g.city.cull(loc, camera.rotation.y, g.t, g.profile.night, dt)
      env(loc, g.t, g.profile.night, camera, mode, dt)
      reflect(g, dt, mode, loc)
      render(scene, camera, g, dt, mode)
      photos.finish()
      requestAnimationFrame(frame)
      return
    }
    if (!g.pause) {
      // Advance the whole traffic simulation during a time-lapse. Bound
      // each tick so turns, braking and lights still run at street scale.
      const rate = g.ride?.trip?.rate ?? 1
      const elapsed = dt * rate
      const steps = Math.ceil(elapsed * (rate > 1 ? 30 : 90))
      for (let n = 0; n < steps; n++) {
        g.tick(elapsed / steps, keys)
        if (rate > 1 && !g.ride) break
      }
      g.draw(elapsed, camera, keys)
      if (!g.inside) {
        env(g.p, g.t, g.profile.night, camera, mode)
        reflect(g, dt, mode)
      }
      if (g.inside) renderer.render(g.room.scene, camera)
      else render(scene, camera, g, dt, mode, keys.rear)
      if (g.cockpit && !keys.rear) dash.draw(renderer, camera, g)
    } else if (!pause) {
      release()
    }
    pause = !!g.pause
    drawHud(camera)
    if (g.pause === 'garage') g.garage.draw(dt)
    requestAnimationFrame(frame)
  }
  if (import.meta.env.DEV) window.bayline = { g, camera, renderer, keys, scene, photos }
  frame(performance.now())
  $('loading').hidden = true
}
main().catch((e) => {
  console.error(e)
  $('loading').querySelector('small').textContent = 'Unable to load the city. Check WebGL 2 and reload.'
})
