import * as T from 'three'
import { applyStudioPaint } from './actorVisuals.js'
import { assets, contact } from './visuals.js'

export const finishes = [
  ['Vermilion', 'fb4126', 'a91921'],
  ['Marina blue', '36b5df', '196096'],
  ['Marigold', 'ffb524', 'c16a13'],
  ['Midnight', '202d43', '0b1321'],
  ['Sea glass', '67dac0', '207a70'],
  ['Mulberry', 'a144ae', '582969'],
  ['Coral', 'ff7392', 'bd375c'],
  ['Mixtape gold', 'faf0c8', 'd68628'],
]
function paintKit(geometry) {
  const attr = geometry.attributes.color
  const orig = new T.Color()
  const indices = [[], [], []]
  for (let i = 0; i < attr.count; i++) {
    const hex = orig.fromBufferAttribute(attr, i).getHexString()
    const k = ['fb4126', 'a91921', 'ffe9b2'].indexOf(hex)
    if (k !== -1) indices[k].push(i)
  }
  return (finish) => {
    const [, paint, accent] = finishes[finish]
    const stripe = finish === 7 ? 'ed8736' : 'ffe9b2'
    ;[paint, accent, stripe].forEach((hex, i) => {
      const col = new T.Color('#' + hex)
      for (const j of indices[i]) attr.setXYZ(j, col.r, col.g, col.b)
    })
    attr.needsUpdate = true
  }
}

export function garage(game) {
  const get = (id) => document.getElementById(id)
  const profile = game.profile
  const apply = paintKit(game.actors.hero.obj.getObjectByName('body').geometry)
  const tune = () => {
    game.actors.hero.turbo = profile.turbo
    game.actors.hero.grip = profile.grip
    apply(profile.paint)
  }
  tune()
  let renderer,
    camera,
    scene,
    car,
    repaint,
    angle = 0.72,
    selection = profile.paint
  function create() {
    const canvas = get('preview')
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
    scene = new T.Scene()
    camera = new T.PerspectiveCamera(32, 1, 0.1, 50)
    camera.position.set(0, 3.3, 9.4)
    camera.lookAt(0, 0.68, 0)
    car = assets.hero.clone()
    const body = car.getObjectByName('body')
    body.geometry = body.geometry.clone()
    applyStudioPaint(car)
    repaint = paintKit(body.geometry)
    const sun = new T.DirectionalLight(0xffe2c4, 2.55)
    sun.position.set(3, 6, 4)
    const rim = new T.DirectionalLight(0x9fc8ff, 2.5)
    rim.position.set(-3, 4, -7)
    car.add(contact(2.5, 5.2))
    scene.add(car, sun, rim, new T.HemisphereLight(0xfffdf6, 0xc7b6c3, 1.95))
    let drag
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      drag = e.clientX
    }
    canvas.onpointermove = (e) => {
      if (drag !== undefined) {
        angle += (e.clientX - drag) * 0.013
        drag = e.clientX
      }
    }
    canvas.onlostpointercapture = () => (drag = undefined)
  }
  const draw = (dt) => {
    if (!renderer) create()
    const el = renderer.domElement
    const w = el.clientWidth,
      h = el.clientHeight,
      scale = Math.min(2, devicePixelRatio)
    if (!w || !h) return
    if (el.width !== Math.floor(w * scale) || el.height !== Math.floor(h * scale)) {
      renderer.setSize(w * scale, h * scale, false)
      camera.aspect = w / h
      camera.fov = Math.max(28, 39 / camera.aspect)
      camera.updateProjectionMatrix()
    }
    angle += dt * 0.16
    car.rotation.y = angle
    renderer.render(scene, camera)
  }
  const open = () => {
    if (!renderer) create()
    selection = profile.paint
    const spend = (price, fn) => {
      if (profile.cash < price) return
      profile.cash -= price
      fn()
      tune()
      game.save()
      game.sound.effect('up')
      choices()
    }
    function choices() {
      repaint(selection)
      get('balance').textContent = '$' + profile.cash.toLocaleString('en-US')
      const c = get('garageOptions')
      c.replaceChildren()
      const label = document.createElement('div')
      label.className = 'kicker'
      label.textContent = 'Finish  /  ' + finishes[selection][0]
      c.append(label)
      const colors = document.createElement('div')
      colors.id = 'colors'
      finishes.forEach(([name, paint], i) => {
        const b = document.createElement('button')
        b.style.background = '#' + paint
        b.classList.toggle('active', selection === i)
        b.title = name
        b.setAttribute('aria-label', name)
        b.onclick = () => {
          selection = i
          choices()
        }
        colors.append(b)
      })
      c.append(colors)
      const option = (text, price, disabled, fn) => {
        const b = document.createElement('button')
        b.innerHTML = text + '<b>' + price + '</b>'
        b.disabled = disabled
        b.onclick = fn
        c.append(b)
      }
      const owned = profile.colors.includes(selection),
        cost = owned || selection === 7 ? 0 : 800
      const locked = selection === 7 && profile.found.length < 12
      const equipped = profile.paint === selection
      option(
        equipped ? 'Equipped' : locked ? 'Collect all tapes' : owned ? 'Equip paint' : 'Buy paint',
        locked ? profile.found.length + ' / 12' : cost ? '$800' : '✓',
        locked || equipped || profile.cash < cost,
        () =>
          spend(cost, () => {
            profile.paint = selection
            if (!owned) profile.colors.push(selection)
          }),
      )
      const update = (key, name, price, desc) =>
        option(
          '<span>' + name + '<small>' + desc + '</small></span>',
          profile[key] ? '✓' : '$' + price.toLocaleString('en-US'),
          profile[key] || profile.cash < price,
          () => spend(price, () => (profile[key] = true)),
        )
      update('turbo', 'Turbo kit', 3200, 'Faster acceleration and higher top speed')
      update('grip', 'Sport tires', 1800, 'Shorter braking and sharper turns')
      option('Drive Comet GT', '→', !!game.action || !!game.stars, () => {
        game.disembark()
        if (!game.walking) {
          game.p.mode = 'park'
          game.p.v = 0
        }
        game.enter(game.actors.hero)
        game.pause = ''
        game.notify('Comet GT  /  ' + finishes[profile.paint][0])
      })
    }
    choices()
  }
  return { open, draw }
}
