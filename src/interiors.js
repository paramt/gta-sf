// In-world activity spaces. Keep the street simulation's player and camera state
// independent. The corresponding geometry and layouts are authored in Blender.
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { assets, contact } from './visuals.js'

const { clamp, damp } = T.MathUtils
const streetSoundOnly =
  import.meta.env?.MODE === 'dogpatch' ||
  import.meta.env?.MODE === 'north-beach' ||
  import.meta.env?.MODE === 'chinatown'
const pi = Math.PI
const tau = 2 * pi
const names = ['left', 'up', 'down', 'right']
const letters = ['A', 'W', 'S', 'D']
const arrows = ['←', '↑', '↓', '→']
const intro = {
  diner: 'Work a shift at the counter or play the jukebox',
  club: 'Join the dance floor or head to the DJ booth',
  gallery: 'Inspect all six prints for a collector bonus',
  penthouse: 'Look through the telescope or change the hour at the bar',
  arcade: 'Play Orbit at the center cabinet',
  garage: 'Check out the cars or visit the paint desk',
}
const prints = ['Vermilion Tide', 'Cypress Ridge', 'Last Light', 'Electric Span', 'Blue Hour', 'Night Market']
const labels = {
  orbit: 'Play Orbit',
  dj: 'Play a DJ set',
  coffee: 'Start a diner shift',
  jukebox: 'Play the jukebox',
  paint: 'Customize the Comet GT',
  inspect: 'Inspect the showcase car',
  time: 'Change time of day',
  records: 'Play a record',
  view: 'Use the telescope',
  exit: 'Exit to street',
}
// The regulars know their neighborhood. A few move between stations, taking
// their collider with them and waiting for the player to clear the aisle.
const regulars = {
  diner: [
    1,
    'Eddie',
    [-2.58, 3.16],
    [
      'Those tickets come in fast. Tap the highlighted letter first.',
      'The jukebox still works. Last booth by the entrance.',
    ],
  ],
  arcade: [
    4,
    'June',
    [3.21, 1.32],
    [
      'Center cabinet is free. See if you can beat my run.',
      'Red rocks cost 25. Gold stars are worth double that.',
    ],
  ],
  gallery: [
    1,
    'Leila',
    [5.69, -6.38],
    [
      'There are three prints on each wall. Look for the little black plaques.',
      'My favorite is Electric Span. That violet sky takes four layers of ink.',
    ],
  ],
  garage: [
    3,
    'Cal',
    [-6.52, 1.25],
    [
      'We saved the right bay for your Comet. Pick out a finish at the desk.',
      'Find all twelve mixtapes and we can do the gold paint.',
    ],
  ],
  penthouse: [
    1,
    'Mae',
    [2.13, -6.83],
    [
      'Stop by the bar to catch the sunset, then try the telescope.',
      'The turntable is by the door. I left Summer Fog on the shelf.',
    ],
  ],
  club: [
    5,
    'Andre',
    null,
    [
      'Line the arrows up with the white stripe. This one runs at 120.',
      'When the bass drops, go up to the DJ booth. You can take the next set.',
    ],
  ],
}
const games = {
  orbit: [
    'ORBIT',
    'Dodge red rocks. Catch gold stars.',
    'Steer with WASD or arrows',
    22,
    '#62f9eb',
    '#131333',
  ],
  coffee: [
    'RUSH HOUR',
    'Match the order from left to right.',
    'Tap the keys on each ticket',
    24,
    '#ffcb76',
    '#163733',
  ],
  dj: [
    'LUNA LIVE',
    'Play each note when it hits the line.',
    'Tap A W S D or arrows on the beat',
    22,
    '#ff61c2',
    '#221534',
  ],
}

// Screens are real surfaces in the room. They stay lit even from a distance.
function display(mesh) {
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 480
  const ctx = canvas.getContext('2d')
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  const geometry = mesh.geometry
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox
  const center = geometry.boundingBox.getCenter(new T.Vector3())
  const pos = geometry.attributes.position
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2)
  for (let i = 0; i < pos.count; i++)
    uv.setXY(i, (pos.getX(i) - min.x) / (max.x - min.x), (pos.getY(i) - min.y) / (max.y - min.y))
  geometry.setAttribute('uv', uv)
  mesh.material = new T.MeshBasicMaterial({ map: texture, toneMapped: false })
  return { ctx, texture, center, width: max.x - min.x, height: max.y - min.y }
}

const PALE = '#fff3d5',
  GOLD = '#ffcf55',
  RED = '#ff496b',
  MINT = '#68ffdb'
function showScreen(screen, kind, state, t, best = 0) {
  const { ctx: c, texture } = screen
  const [title, hint, help, duration, accent, bg] = games[kind]
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const text = (string, x, y, size, color, align = 'center') => {
    c.font = '900 ' + size + 'px Barlow, sans-serif'
    c.fillStyle = color
    c.textAlign = align
    c.fillText(string, x, y, 660)
  }
  rect(0, 0, 720, 480, bg)
  for (let i = 0; i < 53; i++) {
    const x = (i * 173 + Math.cos(i) * 21 + 720) % 720
    const y = (i * 89 + t * 19) % 480
    rect(x, y, 3, 3, '#ffffff42')
  }
  if (!state) {
    for (let i = 0; i < 36; i++) {
      const h = 15 + 12 * Math.sin(3.4 * t + i * 0.82)
      rect(i * 20 + 2, 471 - h, 14, h, accent)
    }
    text('BAYLINE    /    BEST  ' + best, 360, 84, 28, PALE)
    text(title, 360, 227, 93, accent)
    text('PRESS  E  TO  START', 360, 340, 38, PALE)
  } else if (state.ended) {
    text(title, 360, 96, 40, accent)
    text(state.score + ' PTS', 360, 231, 92, PALE)
    text('BEST  ' + best + '     /     +$' + state.payout, 360, 315, 38, GOLD)
    text('E   BACK TO THE ROOM', 360, 408, 27, accent)
  } else if (state.age < 0) {
    text(title, 360, 109, 76, accent)
    text(hint, 360, 207, 34, PALE)
    text(help, 360, 263, 32, PALE)
    text(Math.ceil(-state.age), 360, 398, 84, GOLD)
  } else {
    const remaining = clamp(1 - state.age / duration, 0, 1)
    rect(0, 0, 720, 62, '#00000066')
    text(title, 20, 43, 33, accent, 'left')
    text(state.score + ' PTS', 380, 43, 33, PALE)
    text(Math.ceil(remaining * duration) + 's', 694, 43, 33, remaining < 0.18 ? RED : GOLD, 'right')
    rect(0, 62, 720 * remaining, 5, accent)
    if (kind === 'orbit') {
      const { x, y, rocks } = state
      for (const o of rocks) {
        c.beginPath()
        const n = o.star ? 10 : 7
        for (let i = 0; i < n; i++) {
          const theta = (i * tau) / n + state.age * (o.star ? 2 : 0.57)
          const radius = o.r * (o.star && i % 2 ? 0.41 : 1)
          c.lineTo(o.x + Math.cos(theta) * radius, o.y + Math.sin(theta) * radius)
        }
        c.closePath()
        c.fillStyle = o.star ? GOLD : RED
        c.fill()
      }
      const col = state.flash > 0 ? state.feedback : MINT
      rect(x - 9, y, 18, 20, GOLD)
      rect(x - 24, y + 3, 48, 7, col)
      rect(x - 13, y - 4, 26, 8, col)
      rect(x - 5, y - 15, 10, 21, col)
      rect(x - 4, y, 8, 8, bg)
    } else if (kind === 'coffee') {
      const items = ['PIE', 'LATTE', 'SHAKE', 'TOAST']
      text('TICKET  ' + (state.orders + 1), 360, 134, 32, accent)
      const spacing = 632 / state.ticket.length
      state.ticket.forEach((item, i) => {
        const x = 44 + spacing * (i + 0.5)
        const color = i < state.index ? '#38675a' : i === state.index ? accent : PALE
        rect(x - spacing * 0.47, 169, spacing * 0.94, 155, color)
        text(letters[item], x, 250, 78, bg)
        text(items[item], x, 300, 29, bg)
      })
      text(
        state.flash > 0 ? state.result : 'TAP THE KEYS IN ORDER',
        360,
        410,
        34,
        state.flash > 0 ? state.feedback : PALE,
      )
    } else {
      for (let i = 0; i < 4; i++) {
        const x = 126 + i * 156
        rect(x - 68, 72, 136, 387, '#121126')
        rect(x - 68, 335, 136, 52, '#512856')
        text(letters[i], x, 443, 44, accent)
      }
      rect(35, 356, 650, 6, PALE)
      for (const beat of state.beats) {
        const y = 358 + (state.age - beat.at) * 185
        if (y < 77 || y > 408) continue
        const x = 126 + beat.lane * 156
        rect(x - 55, y - 21, 110, 42, beat.lane % 2 === 0 ? accent : MINT)
        text(arrows[beat.lane], x, y + 10, 34, bg)
      }
      if (state.flash > 0) text(state.result, 360, 124, 40, state.feedback)
    }
  }
  for (let i = 0; i < 480; i += 4) rect(0, i, 720, 1, '#03001526')
  texture.needsUpdate = true
}

function note(g, hz, duration = 0.12, gain = 0.05, type = 'sine', end = hz) {
  const audio = g.sound
  if (audio.ctx && audio.note) audio.note(hz, audio.ctx.currentTime, duration, gain, type, end)
}

const ticket = (n) =>
  Array.from({ length: 3 + Math.min(3, Math.floor(n / 2)) }, () => Math.floor(Math.random() * 4))
function startGame(kind) {
  const beats = Array.from({ length: 40 }, (_, i) => ({
    at: 1.5 + i * 0.5,
    lane: Math.floor(Math.random() * 4),
  }))
  return {
    kind,
    age: -3,
    flash: 0,
    score: 0,
    keys: [],
    taps: [],
    payout: 0,
    rocks: [],
    x: 360,
    y: 383,
    next: 0,
    orders: 0,
    ticket: ticket(0),
    index: 0,
    beats,
    ended: false,
  }
}

function playGame(state, dt, keys, g) {
  if (state.ended) return
  const active = names.map((name) => !!keys[name])
  const tap = state.taps.length ? state.taps.shift() : active.findIndex((held, i) => held && !state.keys[i])
  state.keys = active
  state.age += dt
  state.flash = Math.max(0, state.flash - dt)
  const { kind, age } = state
  if (age <= 0) {
    if (Math.ceil(age) !== Math.ceil(age - dt)) note(g, 440)
    return
  }
  const award = (points, msg, hz = 740) => {
    state.score = Math.max(0, state.score + points)
    state.flash = 0.32
    state.result = msg
    state.feedback = points > 0 ? MINT : RED
    note(g, points > 0 ? hz : 124, 0.18, 0.09, 'triangle')
  }
  if (kind === 'orbit') {
    const [left, up, down, right] = active
    state.x = clamp(state.x + (right - left) * 369 * dt, 24, 696)
    state.y = clamp(state.y + (down - up) * 324 * dt, 86, 459)
    if (age > state.next) {
      const star = Math.random() < 0.33
      state.rocks.push({
        x: 39 + Math.random() * 642,
        y: 74,
        speed: 120 + Math.random() * 53 + age * 4,
        star,
        r: star ? 21 : 12 + Math.random() * 11,
      })
      state.next += 0.32 - age * 0.007
    }
    state.rocks = state.rocks.filter((rock) => {
      rock.y += rock.speed * dt
      if (Math.hypot(rock.x - state.x, rock.y - state.y) < rock.r + 13) {
        if (rock.star) award(50, 'STAR')
        else award(-25, 'HIT')
        return false
      }
      return rock.y < 503
    })
  } else if (kind === 'coffee') {
    if (tap >= 0) {
      if (tap === state.ticket[state.index]) {
        state.index++
        award(5, 'GOOD', 380 + state.index * 88)
        if (state.index === state.ticket.length) {
          award(35, 'ORDER UP!', 960)
          state.index = 0
          state.ticket = ticket(++state.orders)
        }
      } else {
        state.index = 0
        award(-10, 'TRY AGAIN')
      }
    }
  } else {
    const beat = state.beats[0]
    if (Math.floor(age * 2) !== Math.floor((age - dt) * 2)) note(g, 152, 0.27, 0.21, 'sine', 37)
    if (beat && age - beat.at > 0.188) {
      state.beats.shift()
      award(0, 'MISS')
    } else if (tap >= 0 && beat) {
      const delta = Math.abs(age - beat.at)
      if (delta < 0.186 && tap === beat.lane) {
        const perfect = delta < 0.082
        award(perfect ? 30 : 20, perfect ? 'PERFECT' : 'GOOD', [440, 554, 659, 880][tap])
        state.beats.shift()
      } else award(-5, 'MISS')
    }
  }
  if (age >= games[kind][3]) {
    state.ended = true
    const best = g.profile.roomBest
    best[kind] = Math.max(best[kind] || 0, state.score)
    state.payout = Math.round(state.score / 2)
    g.profile.cash += state.payout
    g.save()
    g.sound.effect('win')
  }
}

// A soft glow anchored to actual fixtures. The material's opacity is animated
// with the light output while depth testing keeps halos behind people and props.
function haloTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [stop, a] of [
    [0, 0.96],
    [0.25, 0.53],
    [0.55, 0.17],
    [1, 0],
  ])
    glow.addColorStop(stop, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}

// Shared grain channels for the plaster, glazed tiles, anodized metal and
// timber. Band-limit the noise with texture mip levels at shallow angles.
let samples
function surfaceSamples() {
  if (samples) return samples
  const n = 256,
    data = new Uint8Array(n * n * 4)
  let seed = 9153
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const field = Float32Array.from({ length: n * n }, rand)
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j
    const at = (x, y) => field[(x & 255) + (y & 255) * 256]
    return (
      ((1 - u) * at(i, j) + u * at(i + 1, j)) * (1 - v) + ((1 - u) * at(i, j + 1) + u * at(i + 1, j + 1)) * v
    )
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (x + y * n)
      data[i] = 255 * rand()
      data[i + 1] = 255 * (0.49 * noise(x / 8, y / 8) + 0.33 * noise(x / 4, y / 4) + 0.18 * rand())
      data[i + 2] = 255 * (0.56 * noise(x / 2, y / 32) + 0.27 * noise(x, y / 16) + 0.17 * rand())
      data[i + 3] =
        255 * (0.58 * noise(x / 32, y / 32) + 0.26 * noise(x / 8, y / 8) + 0.16 * noise(x / 4, y / 4))
    }
  samples = new T.DataTexture(data, n, n, T.RGBAFormat)
  samples.wrapS = samples.wrapT = T.RepeatWrapping
  samples.magFilter = T.LinearFilter
  samples.minFilter = T.LinearMipmapLinearFilter
  samples.anisotropy = 4
  samples.generateMipmaps = samples.needsUpdate = true
  return samples
}

function interiorMaterial(id, layout) {
  const samples = Uint8Array.from(atob(layout.ambient), (c) => c.charCodeAt(0))
  const n = Math.sqrt(samples.length)
  const contactLight = new T.DataTexture(samples, n, n, T.RedFormat)
  contactLight.magFilter = contactLight.minFilter = T.LinearFilter
  contactLight.needsUpdate = true
  const neon = id === 'club' || id === 'arcade'
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: neon ? 0.46 : 0.58,
    metalness: 0.027,
  })
  const clock = (m.userData.clock = { value: 0 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.roomGrain = { value: surfaceSamples() }
    shader.uniforms.contactLight = { value: contactLight }
    shader.uniforms.floorSize = { value: new T.Vector2(layout.w, layout.d) }
    shader.uniforms.roomAge = clock
    shader.vertexShader =
      'varying vec3 vRoom, vPlane;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRoom = position;vPlane = abs(normal);',
      )
    shader.fragmentShader =
      `
      varying vec3 vRoom,vPlane;
      uniform sampler2D roomGrain,contactLight;
      uniform vec2 floorSize;
      uniform float roomAge;
      float grout(vec2 uv,float w){
        vec2 d=abs(fract(uv+.5)-.5);
        return 1.-smoothstep(w,w+max(.001,fwidth(uv.x)+fwidth(uv.y)),min(d.x,d.y));
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 plane = vPlane.y>.75 ? vRoom.xz : vPlane.x>.65?vRoom.zy:vRoom.xy;
        vec4 grain = texture2D(roomGrain,plane*.54);
        vec4 patina = texture2D(roomGrain,plane*.121);
        vec3 paint = diffuseColor.rgb;
        float stone = grain.g*.34+grain.r*.25+patina.a*.27+patina.g*.14;
        float scruff = abs(patina.a-.53);
        float metal = smoothstep(.12,.44,paint.b)*step(paint.r,paint.b*1.1)*step(paint.g,paint.b*1.11);
        float timber = step(1.32*paint.g,paint.r)*step(paint.r,.61)*step(.056,paint.g)*step(paint.b,.13);
        float rug = 0.;
        float edge = 0.;
        float floorMask = step(vRoom.y,.035)*step(.95,vPlane.y);
        if(floorMask>.5) {
          metal=0.;
          ${
            id === 'penthouse'
              ? `
            timber=1.-step(.004,vRoom.y);
            rug=1.-timber;
            edge=timber*(1.-smoothstep(.002,.008,abs(fract(plane.x*3.+.5)-.5)));
          `
              : id === 'club'
                ? `
            edge=grout(plane*1.28205+vec2(0.,.5),.006)*step(.02,vRoom.y);
          `
                : id === 'garage'
                  ? `
            edge=grout(plane*.4,.0011);
            diffuseColor.rgb*=.84+.31*patina.a;
          `
                  : `
            edge=grout(plane*${id === 'diner' ? '2.' : '1.'},.004);
          `
          }
          diffuseColor.rgb*=1.+(stone-.5)*.36+(grain.r-.5)*.09;
          diffuseColor.rgb*=1.-.52*edge;
          float unblocked=texture2D(contactLight, vRoom.xz/floorSize+.5).r;
          diffuseColor.rgb*=mix(.24,1.,unblocked*unblocked);
        } else if(vPlane.y>.99 && vRoom.y>4.28) {
          edge=grout(plane*vec2(.74,1.48),.005);
          diffuseColor.rgb*=1.-.4*edge;
        } else {
          diffuseColor.rgb*=1.+(grain.r-.5)*.14+(stone-.5)*.24;
        }
        if(timber>.5){
          float rings=plane.x*187.+patina.a*8.+grain.a*3.;
          vec2 uv = vec2(plane.x+.006*sin(rings*.31),plane.y*.65);
          vec4 wood=texture2D(roomGrain,uv);
          float cut=sin(rings)*.077+.32*(wood.b-.5)+.17*(wood.a-.5);
          diffuseColor.rgb*=1.+cut*(1.-smoothstep(.009,.044,length(fwidth(plane))));
        }
        diffuseColor.rgb*=1.+metal*(grain.b-.5)*.22;
        diffuseColor.rgb*=1.+rug*(grain.r-.5)*.48;
        ${
          id === 'arcade' || id === 'club'
            ? `
          float spill=exp(-max(0.,vRoom.y-.2)*.57);
          vec3 hue=mix(vec3(1.,.097,.48),vec3(.061,.57,1.),smoothstep(-2.,2.,vRoom.x));
          diffuseColor.rgb+=.016*spill*hue;
        `
            : ''
        }
        ${
          id === 'club'
            ? `
          vec3 dist=vRoom-vec3(0.,4.41,.2);
          float t=roomAge*.19;
          vec3 ray=normalize(dist);
          vec2 st=vec2(atan(ray.z,ray.x)+t,asin(ray.y))*vec2(15.279,9.55);
          float glitter=(1.-smoothstep(.02,.14,length(fract(st)-.5)))*step(.72,texture2D(roomGrain,(floor(st)+.5)/256.).r);
          diffuseColor.rgb+=glitter*.42*vec3(.44,.84,1.)/(1.+.021*dot(dist,dist));
        `
            : ''
        }
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        float smoothFinish = .22+.21*grain.g+.12*scruff;
        roughnessFactor=mix(roughnessFactor,smoothFinish,floorMask);
        roughnessFactor=mix(roughnessFactor,.23+.09*grain.g,metal);
        roughnessFactor=clamp(roughnessFactor+.24*edge+.32*rug,.17,.94);
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,.35,metal);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        float relief = .00052*(grain.g-.5)+.00023*(grain.r-.5)+.00065*(patina.a-.5)-.0016*edge;
        vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
        vec3 dx=cross(ty,normal),dy=cross(normal,tx);
        float det=dot(tx,dx);
        vec3 grad=sign(det)*(dFdx(relief)*dx+dFdy(relief)*dy);
        normal=normalize(max(abs(det),.00000003)*normal-grad);
      `,
        )
  }
  m.customProgramCacheKey = () => 'venue-surface-' + id
  return m
}

function skyGradient() {
  if (!assets.sky) return
  const mat = new T.ShaderMaterial({
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      hour: { value: 0 },
      weather: { value: 0 },
      field: { value: surfaceSamples() },
      time: { value: 0 },
    },
    vertexShader: `
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      varying vec3 dir;
      uniform float hour, weather, time;
      uniform sampler2D field;
      void main() {
        vec3 d = normalize(dir);
        float dusk = min(1., hour);
        float night = max(0., hour - 1.);
        vec3 horizon = mix(mix(vec3(1.,.81,.63),vec3(1.,.39,.19),dusk),vec3(.29,.17,.34),night);
        vec3 top = mix(mix(vec3(.1,.57,.98),vec3(.26,.17,.54),dusk),vec3(.04,.04,.18),night);
        vec3 sky = mix(horizon,top,smoothstep(-.12,.61,d.y));
        vec2 uv=d.xz/max(.054,d.y+.057)*.058+time*vec2(.0017,.001);
        float clouds=texture2D(field,uv).a*.59+texture2D(field,uv*1.69).a*.32+texture2D(field,uv*4.22).g*.09;
        float layer=smoothstep(.46,.72,clouds)*smoothstep(.0,.138,d.y);
        sky=mix(sky,mix(vec3(.99,.95,.89),vec3(.88,.39,.41),dusk),layer*(1.-.93*night));
        vec3 v = normalize(vec3(-.41,mix(.32,.14,dusk),-1.));
        float r = max(0.,dot(d,v));
        sky += (vec3(1.,.81,.57) - vec3(.45,.25,0.) * night) * (smoothstep(.998,.9983,r) + .39*pow(r,63.));
        vec2 starPos = d.xy * 220.;
        float star = fract(sin(dot(floor(starPos),vec2(117.6,13.1)))*4637.54);
        sky += night * step(.988,star) * (.51-.51*smoothstep(0.,.24,length(fract(starPos)-.5)));
        vec3 overcast = mix(vec3(.70,.77,.81),vec3(.16,.18,.27),night);
        sky = mix(sky,overcast,weather==1. ? .94 : weather==2. ? .74 : 0.);
        gl_FragColor=vec4(sky,1.);
      }`,
  })
  const mesh = new T.Mesh(assets.sky.geometry, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 90
  return mesh
}

function rainGlass(mesh) {
  mesh.material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { seconds: { value: 0 } },
    vertexShader: `
      varying vec2 panes;
      void main(){
        panes=vec2(position.x+position.z,position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float seconds;
      varying vec2 panes;
      float hash(float seed){return fract(sin(seed*34.27)*7521.21);}
      float rain(vec2 p,float scale){
        p*=scale;
        p.x=p.x*26.+p.y*2.1;
        float seed=hash(floor(p.x));
        float y=fract(p.y+seconds*(.5+seed)*4.+seed*6.);
        float x=abs(fract(p.x)-.5);
        return (1.-smoothstep(.018,.105,x))*(1.-smoothstep(.0,.23,y))*step(.48,seed);
      }
      void main(){
        float a=rain(panes,.93)+rain(panes,1.55)*.72;
        gl_FragColor=vec4(.69,.85,1.,a*.29);
      }`,
  })
  return mesh
}

function person(key) {
  const obj = assets[key].clone()
  const limbs = ['armL', 'armR', 'legL', 'legR'].map((part) => obj.getObjectByName(part))
  const joints = ['forearmL', 'forearmR', 'shinL', 'shinR'].map((part) => obj.getObjectByName(part))
  for (let i = 0; i < limbs.length; i++) limbs[i].attach(joints[i])
  const chest = new T.Group()
  chest.position.y = 0.97
  obj.add(chest)
  for (const part of [obj.getObjectByName('body'), limbs[0], limbs[1]]) chest.attach(part)
  obj.traverse((piece) => {
    if (piece.isMesh) piece.castShadow = piece.receiveShadow = true
  })
  const shadow = contact(0.77, 0.74)
  shadow.position.y = 0.04
  obj.add(shadow)
  return { obj, limbs, joints, chest, shadow }
}

// A low-resolution, blurred planar reflection makes the luminous signs and
// moving dancers reflect on the floor without redrawing the main city.
function lacquer() {
  const plane = assets.interiors.getObjectByName('lacquer')
  const result = new Reflector(plane.geometry, {
    textureWidth: 608,
    textureHeight: 352,
    multisample: 0,
    clipBias: 0.001,
    shader: {
      uniforms: { ...Reflector.ReflectorShader.uniforms, strength: { value: 0.14 } },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 uvScreen;
        varying vec3 world;
        void main(){
          world = (modelMatrix * vec4(position,1.)).xyz;
          uvScreen = textureMatrix * vec4(position,1.);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float strength;
        varying vec4 uvScreen;
        varying vec3 world;
        void main(){
          vec2 uv = uvScreen.xy / uvScreen.w;
          float smudges = .5+.5*sin(world.x*41.+.047*sin(world.z*17.))*sin(world.z*23.);
          vec2 px = vec2(.0028,.0067)*(1.14-.55*(1.-normalize(cameraPosition-world).y));
          uv += vec2(smudges-.5,cos(world.x*28.+world.z*53.))*.00069;
          float tilt = 1. - normalize(cameraPosition-world).y;
          vec3 reflection = texture2D(tDiffuse,uv).rgb*.25;
          for(int i=0;i<6;i++){
            float a = float(i)*1.0472;
            reflection += .125*texture2D(tDiffuse,uv+vec2(cos(a),sin(a))*px).rgb;
          }
          gl_FragColor=vec4(reflection,strength*(.38+tilt));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  })
  result.rotation.x = -pi * 0.5
  result.position.y = 0.033
  result.material.transparent = true
  result.material.depthWrite = false
  result.renderOrder = 1
  return result
}

function waterfrontMaterial() {
  const m = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  const u = (m.userData.view = { age: { value: 0 }, hour: { value: 0 }, field: { value: surfaceSamples() } })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader =
      'varying vec3 outside, facade;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n outside=position;facade=abs(normal);',
      )
    s.fragmentShader =
      `
      uniform float age,hour;
      uniform sampler2D field;
      varying vec3 outside,facade;
    ` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float night=max(0.,hour-1.);
      vec3 lit=vec3(1.,.587,.245);
      if(outside.y< -8.97 && facade.y>.95){
        vec3 v=normalize(cameraPosition-outside);
        vec2 sea=outside.xz*vec2(.041,.136);
        float swell=texture2D(field,sea+vec2(age*.009,-age*.012)).a;
        float ripples=texture2D(field,sea*1.49+vec2(.0,age*.039)).g;
        float wave=ripples*.64+swell*.36;
        vec3 water=mix(vec3(.035,.147,.21),vec3(.207,.434,.529),wave);
        water=mix(water,vec3(.27,.44,.57),pow(1.-v.y,4.));
        vec3 ray=reflect(-v,normalize(vec3((swell-.5)*.34,1.,(ripples-.5)*.77)));
        float gleam=dot(ray,normalize(vec3(-.41,.29,-1.)));
        water+=pow(max(0.,gleam),93.)*vec3(1.,.89,.72);
        diffuseColor.rgb=water*diffuseColor.rgb*vec3(7.,2.1,1.65);
      }else if(facade.y<.35){
        vec2 plane=vec2(outside.x+outside.z,outside.y);
        float glow=step(.69,vColor.r)*step(.1,vColor.g)*step(vColor.b,.27);
        diffuseColor.rgb*=.86+.2*texture2D(field,plane*.071).g;
        diffuseColor.rgb+=lit*glow*(night*.85+.047);
      }
    `,
      )
  }
  return m
}

function panorama(id, group) {
  const skyline = new T.Group()
  group.add(skyline)
  if (id === 'diner') skyline.rotation.y = pi / 2
  const mat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  function add(name, x, y, z, scale, yaw = 0) {
    const src = assets[name] || assets.landmarks?.getObjectByName(name)
    if (!src) return
    const o = new T.Mesh(src.geometry, mat)
    o.position.set(x, y, z)
    o.rotation.y = yaw
    o.scale.setScalar(scale)
    skyline.add(o)
    return o
  }
  const bridge = add('bridge', 0, -1.1, -60, 1, pi * 0.5 - 0.23)
  bridge?.scale.set(0.145, 0.078, 0.029)
  add('coit', -18, -8, -39, 0.234)
  add('transamerica', 29, -9, -38, 0.13)
  add('salesforce', -31, -9, -54, 0.143)
  add('alcatraz', 14, -7.93, -52, 0.212)
  const boats = []
  for (let i = 0; i < 5; i++) {
    const boat = add('sailboat', 0, -8.87, -31 - i * 4.7, 0.33, pi * 0.63)
    if (boat) boats.push(boat)
  }
  return (t, hour) => {
    mat.color.setHex([0xffffff, 0xffbca2, 0x9f85cb][hour] || 0xffffff)
    boats.forEach((boat, i) => {
      boat.position.x = ((i * 17.2 + 10 + t * 0.47) % 44) - 22
      boat.rotation.z = 0.069 * Math.sin(t * 1.2 + i)
    })
  }
}

function stageRig(group) {
  const beams = []
  const disco = assets.interiors.getObjectByName('clubBall')?.clone()
  if (disco) {
    disco.material = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.115,
      metalness: 0.33,
      emissive: 0x170e21,
      side: T.DoubleSide,
    })
    group.add(disco)
  }
  const geo = assets.interiors.getObjectByName('beam').geometry
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const col = new T.Color(i % 2 ? 0x28e7ff : 0xff57c8)
      const shader = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        uniforms: { hue: { value: col } },
        vertexShader: `
        varying float strength;
        void main(){
          strength = pow(max(0.,1.+position.y),2.);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
        fragmentShader: `
        varying float strength;
        uniform vec3 hue;
        void main(){gl_FragColor=vec4(hue,.22*strength);}
      `,
      })
      const beam = new T.Mesh(geo, shader)
      beam.position.set(s * (3.4 + i * 0.83), 5.31, -4.94)
      beam.scale.set(4.5, 8.5, 4.5)
      group.add(beam)
      beams.push({ beam, s, i })
    }
  return (t) => {
    if (disco) disco.rotation.y = t * 0.19
    beams.forEach(({ beam, s, i }) => {
      beam.rotation.set(
        -0.58 - 0.31 * Math.cos(t * 0.96 + i),
        0,
        -s * (0.42 + 0.32 * Math.sin(t * 0.74 + i * 1.6)),
        'ZXY',
      )
    })
  }
}

function roomGroup(id, halo) {
  const group = new T.Group()
  const part = (suffix = '') => assets.interiors.getObjectByName(id + suffix)?.clone()
  const room = part()
  const layout = JSON.parse(room.userData.layout)
  room.material = interiorMaterial(id, layout)
  room.receiveShadow = room.castShadow = true
  const lighting = part('Lights')
  lighting.material = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: T.DoubleSide })
  group.add(room, lighting)
  const mesh = part('Display')
  const screen = mesh ? display(mesh) : null
  if (mesh) group.add(mesh)
  const backdrop = part('Backdrop')
  const glass = part('Glass')
  if (backdrop) {
    backdrop.material = waterfrontMaterial()
    group.add(backdrop)
    if (glass) group.add(rainGlass(glass))
  }
  const neon = id === 'club' || id === 'arcade'
  const animate = backdrop ? panorama(id, group) : id === 'club' ? stageRig(group) : null
  const ambient = new T.HemisphereLight('#' + layout.mood, neon ? 0x874f9a : 0xe5c2b2, layout.light)
  group.add(ambient)
  // One shadow map per occupied room, plus local photometric lights.
  const key = new T.SpotLight(neon ? 0xe0c8ff : 0xffead4, neon ? 17 : 34, 20, 1.23, 0.73, 1.81)
  key.position.set(-0.74, layout.h - 0.28, 1.26)
  key.target.position.set(0.61, 0, -0.64)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.near = 0.16
  key.shadow.camera.far = 18
  key.shadow.normalBias = 0.038
  key.shadow.bias = -0.00033
  group.add(key, key.target)
  const lights = layout.lights.map(([x, y, z, color, power, distance]) => {
    const light = new T.PointLight('#' + color, power, distance, 1.74)
    light.position.set(x, y, z)
    group.add(light)
    const haloMat = new T.SpriteMaterial({
      map: halo,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      color: light.color,
      opacity: neon ? 0.21 : 0.059,
    })
    const sprite = new T.Sprite(haloMat)
    sprite.position.copy(light.position)
    sprite.scale.setScalar(neon ? 3 : 1.8)
    group.add(sprite)
    return { light, power, haloMat }
  })
  // Sun through the mullions casts real window shadows across the furniture.
  let sunlight
  if (backdrop) {
    sunlight = new T.DirectionalLight(0xffdeb3, 1.9)
    sunlight.castShadow = true
    sunlight.position.set(-14, 7.3, -6.4)
    sunlight.target.position.set(0, 0, 1.1)
    Object.assign(sunlight.shadow.camera, { left: -12, right: 12, bottom: -9, top: 9, near: 0.3, far: 39 })
    sunlight.shadow.camera.updateProjectionMatrix()
    sunlight.shadow.mapSize.set(1536, 1536)
    sunlight.shadow.bias = -0.00036
    sunlight.shadow.normalBias = 0.022
    group.add(sunlight, sunlight.target)
  }
  for (const [x, y, z, color, size] of layout.fixtures || []) {
    const material = new T.SpriteMaterial({
      map: halo,
      color: '#' + color,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: neon ? 0.39 : 0.22,
    })
    const lamp = new T.Sprite(material)
    lamp.position.set(x, y, z)
    lamp.scale.set(size * 1.53, size, 1)
    group.add(lamp)
  }
  const crowd = layout.guests.map(([key, x, z, yaw, role, height], i) => {
    const actor = person('ped' + (assets['ped' + key] ? key : ((key - 1) % 4) + 1))
    group.add(actor.obj)
    actor.obj.position.set(x, height, z)
    // Foreground people face Blender -Y after glTF export, opposite camera forward.
    actor.obj.rotation.y = pi + yaw
    return { ...actor, role, x, z, yaw, height, phase: i * 2.64, side: i % 2 ? 1 : -1 }
  })
  const [index, name, destination, lines] = regulars[id]
  const guest = crowd[index]
  const hitbox = layout.walls.find(
    ([x, z, w, d]) =>
      Math.abs(guest.x - x) < 0.01 && Math.abs(guest.z - z) < 0.01 && w === 0.45 && d === 0.45,
  )
  const regular = {
    guest,
    hitbox,
    name,
    lines,
    line: 0,
    destination,
    origin: [guest.x, guest.z],
    goingOut: true,
    wait: 2.5,
    chat: 0,
    nearby: ['chat', guest.x, guest.z, 1.8],
  }
  if (id === 'garage') {
    for (const s of [-1, 1]) {
      const car = assets[s > 0 ? 'hero' : 'compact'].clone()
      car.rotation.y = pi
      car.position.set(4.22 * s, 0.33, -3.81)
      car.add(contact(2.12, 4.92))
      group.add(car)
    }
  }
  return {
    group,
    room,
    layout,
    lights,
    backdrop,
    sunlight,
    glass,
    ambient,
    lighting,
    crowd,
    screen,
    id,
    animate,
    regular,
  }
}

function stroll(regular, p, dt) {
  const { guest, hitbox, destination } = regular
  const dx = p.x - guest.x,
    dz = p.z - guest.z
  const near = Math.hypot(dx, dz) < 1.8
  regular.chat -= dt
  regular.wait -= dt
  guest.walk = false
  if (near || regular.chat > 0) {
    guest.yaw = Math.atan2(dx, dz)
  } else if (destination && hitbox && regular.wait <= 0) {
    const target = regular.goingOut ? destination : regular.origin
    const x = target[0] - guest.x,
      z = target[1] - guest.z
    const d = Math.hypot(x, z)
    if (d < 0.035) {
      regular.wait = 3.6
      regular.goingOut = !regular.goingOut
      guest.yaw += pi * 0.5
    } else {
      const step = Math.min(d, dt * 1.07) / d
      guest.walk = true
      guest.x += x * step
      guest.z += z * step
      guest.yaw = Math.atan2(x, z)
      regular.nearby[1] = hitbox[0] = guest.x
      regular.nearby[2] = hitbox[1] = guest.z
    }
  }
  return near ? regular.nearby : null
}

function animatePeople(room, t, tempo) {
  for (const guest of room.crowd) {
    const { obj, limbs, joints, chest, role, phase, side } = guest
    const cycle = Math.sin(t * 2.17 + phase)
    const dance = role === 'dance' || role === 'dj'
    const beat = Math.sin(t * tempo + phase)
    const bob = dance ? 0.006 - 0.031 * (beat + 1) : 0
    const dancing = role === 'dance'
    const mixing = role === 'dj' || role === 'play'
    chest.rotation.set(
      mixing ? -0.13 : -0.03 + 0.02 * cycle,
      dancing ? 0.34 * beat : 0.08 * cycle,
      0.018 * cycle,
    )
    chest.scale.y = 1 + 0.009 * cycle
    obj.position.y = guest.height + bob
    obj.position.x = guest.x + (dance ? 0.123 * Math.sin(t * tempo * 0.5 + phase) : 0.009 * cycle)
    obj.position.z = guest.z
    const yaw = pi + guest.yaw + cycle * (dance ? 0.33 : 0.088)
    const turn = yaw - obj.rotation.y
    obj.rotation.y += 0.16 * Math.atan2(Math.sin(turn), Math.cos(turn))
    obj.rotation.z = dance ? 0.057 * Math.sin(t * tempo * 0.5 + phase) : 0.012 * cycle
    guest.shadow.position.y = 0.045 - bob
    const lift = mixing ? 0.72 : role === 'serve' ? 0.31 : -0.12
    limbs[0].rotation.x = dancing ? 1.07 + beat * 0.68 : lift + 0.073 * cycle
    limbs[1].rotation.x = dancing ? 1.22 - beat * 0.71 : lift - 0.063 * cycle
    const bend = mixing ? 0.82 : role === 'serve' ? 0.64 : dancing ? 0.92 : 0.24
    joints[0].rotation.x = bend + 0.074 * cycle
    joints[1].rotation.x = bend - 0.06 * cycle
    const swing = guest.walk ? 0.31 * Math.sin(t * 4.11) : 0
    limbs[2].rotation.x = swing
    limbs[3].rotation.x = -swing
    if (guest.walk) {
      limbs[0].rotation.x = -swing
      limbs[1].rotation.x = swing
      for (let i = 0; i < 2; i++) {
        const flex = Math.max(0, Math.cos(t * 4.11) * (i ? -1 : 1)) * 0.32
        joints[i + 2].rotation.x = -flex
        limbs[i + 2].rotation.x += flex * 0.5
      }
      obj.position.y -= 0.79 * (1 - Math.cos(swing))
      guest.shadow.position.y = 0.045 - obj.position.y
    } else joints[2].rotation.x = joints[3].rotation.x = 0
    if (dance) {
      limbs[0].rotation.z = -0.22 + 0.19 * beat
      limbs[1].rotation.z = 0.22 + 0.19 * beat
      const knee = 0.24 + 0.19 * beat
      joints[2].rotation.x = joints[3].rotation.x = -2 * knee
      limbs[2].rotation.x = knee + side * 0.118 * beat
      limbs[3].rotation.x = knee - side * 0.118 * beat
    }
  }
}

function motion(dir, keys, dt, p, layout) {
  const dx = +!!keys.right - !!keys.left
  const dz = +!!keys.up - !!keys.down
  const moving = dx || dz
  const heading = dir + Math.atan2(-dx, dz)
  p.v = damp(p.v, moving ? (keys.shift ? 4.94 : 2.87) : 0, 14, dt)
  if (moving) {
    p.yaw += Math.atan2(Math.sin(heading - p.yaw), Math.cos(heading - p.yaw)) * (1 - Math.exp(-18 * dt))
    p.x -= Math.sin(heading) * dt * p.v
    p.z -= Math.cos(heading) * dt * p.v
  }
  for (let pass = 0; pass < 3; pass++) {
    for (const [x, z, w, d] of layout.walls) {
      const a = w * 0.5 + 0.29 - Math.abs(p.x - x)
      const b = d * 0.5 + 0.29 - Math.abs(p.z - z)
      if (a <= 0 || b <= 0) continue
      if (a < b) p.x += Math.sign(p.x - x || 1) * a
      else p.z += Math.sign(p.z - z || 1) * b
    }
    p.x = clamp(p.x, 0.39 - layout.w * 0.5, layout.w * 0.5 - 0.39)
    p.z = clamp(p.z, 0.42 - layout.d * 0.5, layout.d * 0.5 - 0.42)
  }
  p.phase += p.v * 3.95 * dt
}

function playerPose(p) {
  const sweep = Math.sin(p.phase) * Math.min(0.57, p.v * 0.156)
  p.obj.position.set(p.x, -0.81 * (1 - Math.cos(sweep)), p.z)
  p.obj.rotation.y = p.yaw
  p.limbs[0].rotation.x = p.limbs[3].rotation.x = sweep
  p.limbs[1].rotation.x = p.limbs[2].rotation.x = -sweep
  const stride = Math.min(1, p.v / 1.72)
  p.chest.rotation.set(-0.026 - 0.069 * stride, -0.16 * sweep, 0.024 * Math.cos(p.phase) * stride)
  for (let i = 0; i < 2; i++) {
    const flex = stride * Math.max(0, Math.cos(p.phase) * (i ? 1 : -1)) * 0.62
    p.joints[i + 2].rotation.x = -flex
    p.limbs[i + 2].rotation.x += flex * 0.5
    p.limbs[i].rotation.x -= 0.12
    p.joints[i].rotation.x = 0.18 + 0.28 * stride
  }
  p.shadow.position.y = 0.047 - p.obj.position.y
}

function nearest(p, layout) {
  let active = null,
    distance = Infinity
  for (const zone of layout.zones) {
    const [, x, z, r] = zone
    const d = Math.hypot(x - p.x, z - p.z)
    if (d <= r && d < distance) {
      active = zone
      distance = d
    }
  }
  return active
}

// Small spatial markers identify activity stations. They are projected as
// sprites with depth testing so they disappear behind solid furnishings.
const icons = {
  orbit: '★',
  coffee: '☕︎',
  dj: '♫',
  jukebox: '♪',
  records: '♪',
  view: '◎',
  paint: '◆',
  inspect: '◉',
  time: '☀︎',
}
function stationMarker(kind) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')
  c.beginPath()
  c.arc(64, 59, 49, 0, tau)
  c.fillStyle = '#101323e8'
  c.fill()
  c.strokeStyle = '#ffcf72'
  c.lineWidth = 6
  c.stroke()
  c.fillStyle = '#ffcf72'
  c.beginPath()
  c.moveTo(53, 106)
  c.lineTo(64, 124)
  c.lineTo(75, 106)
  c.fill()
  c.font = 'bold 58px Arial, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(icons[kind] || 'E', 64, 63)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }))
}

function setFov(camera, fov) {
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
}

function chase(p, layout, camera, g, dt) {
  const width = layout.w / 2,
    depth = layout.d / 2
  const s = Math.sin(g.orbit),
    c = Math.cos(g.orbit)
  const pitch = clamp(0.202 + g.pitch, -0.24, 0.66)
  const radius = 3.27
  let target = radius
  // Sample the camera arm from the player's shoulder to avoid backing through
  // a cabinet or getting a view from the other side of a wall.
  for (let dist = 0.19; dist < radius; dist += 0.064) {
    const x = p.x + s * dist,
      z = p.z + c * dist
    const y = 1.39 + dist * Math.tan(pitch)
    if (
      Math.abs(x) > width - 0.38 ||
      Math.abs(z) > depth - 0.43 ||
      layout.walls.some(
        ([a, b, w, d, h]) =>
          h + 0.22 > y && Math.abs(x - a) < w * 0.5 + 0.19 && Math.abs(z - b) < d * 0.5 + 0.19,
      )
    ) {
      target = Math.max(0.07, dist - 0.11)
      break
    }
  }
  p.radius = Math.min(target, damp(p.radius, target, 12, dt))
  const first = p.radius < 1.05
  const distance = first ? 0.02 : p.radius
  p.obj.visible = !first
  camera.position.set(
    p.x + s * distance,
    (first ? 1.58 : 1.37) + distance * Math.tan(pitch),
    p.z + c * distance,
  )
  camera.rotation.set(-pitch, g.orbit, 0, 'YXZ')
  setFov(camera, 65 + Math.max(0, 1.31 - camera.aspect) * 13)
}

function focus(zone, room, camera, g, age) {
  const [kind, x, z] = zone
  const narrow = Math.min(camera.aspect, 1)
  if (games[kind]) {
    const { center, width, height } = room.screen
    const short = innerHeight < 535 && matchMedia('(pointer: coarse), (max-width: 650px)').matches
    const offset = Math.max(height * (short ? 1.06 : 0.91), (width / camera.aspect) * 0.72)
    camera.position.copy(center)
    camera.position.z += offset
    if (short) camera.position.y -= 0.075 * height
    camera.rotation.set(0, 0, 0)
    setFov(camera, 72)
  } else if (kind === 'art') {
    const distance = Math.max(3.62, 4.91 / camera.aspect)
    camera.position.set(Math.sign(x) * (8.74 - distance), 2.35, z)
    camera.rotation.set(0, x < 0 ? pi / 2 : -pi / 2, 0)
    setFov(camera, 62)
  } else if (kind === 'view') {
    camera.position.set(0, 2.05, -8.82)
    camera.rotation.set(clamp(-0.015 - g.pitch, -0.25, 0.31), clamp(g.orbit, -1.02, 1.02), 0, 'YXZ')
    setFov(camera, Math.min(87, 32 / narrow))
  } else if (kind === 'inspect') {
    const angle = Math.sin(age * 0.54) * 0.36 - 0.12 + clamp(g.orbit, -0.34, 0.34)
    camera.position.set(-4.22 + Math.sin(angle) * 4.37, 1.49 + clamp(g.pitch * 4, -0.5, 2.07), 0.96)
    camera.lookAt(-4.22, 1.04, -3.86)
    setFov(camera, 42 + Math.max(0, 1 - camera.aspect) * 27)
  }
}

// Each venue's score is sequenced against the game clock so pause freezes
// the beat and the animations together. All sounds respect the main mixer.
function music(g, id, song, step) {
  if (!g.sound.ctx || g.profile.mute || song < 0) return
  const pulse = id === 'club' || id === 'arcade'
  const root = [
    [110, 138.59, 146.83, 164.81],
    [98, 116.54, 146.83, 130.81],
    [130.81, 110, 146.83, 98],
  ][song][Math.floor(step / 16) % 4]
  const level = pulse ? 0.084 : 0.057
  if (step % 8 === 0) for (const r of [1, 1.5, 2, 2.38]) note(g, root * r, 1.14, level * 0.27, 'triangle')
  if (step % 4 === 0) note(g, root * 0.5, 0.46, level * 1.43, 'triangle')
  if (step % 4 === 2) note(g, 6100, 0.069, 0.012, 'sine', 1700)
  if (pulse && !(step % 4)) note(g, 151, 0.31, 0.132, 'sine', 42)
  if (step % 2 === 1) {
    const interval = [2, 0, 3, 4, 0, 3.56, 3, 2.36][((step >> 1) + song * 2) % 8]
    if (interval) note(g, root * interval, 0.27, level * 0.57, pulse ? 'triangle' : 'sine')
  }
}

export function createInteriors() {
  const scene = new T.Scene()
  scene.background = new T.Color(0xffc389)
  scene.fog = new T.Fog(0xe3d2c4, 14, 148)
  const halo = haloTexture()
  const mirror = lacquer()
  scene.add(mirror)
  const sky = skyGradient()
  if (sky) scene.add(sky)
  const p = person('player')
  scene.add(p.obj)
  const rooms = {}
  let room, zone, task, focused, activeTime, age, savedOrbit, savedPitch
  let song, nextStep, beat
  function enter(id, g) {
    if (room) scene.remove(room.group)
    if (!rooms[id]) {
      const created = roomGroup(id, halo)
      created.markers = created.layout.zones
        .filter(([kind]) => icons[kind])
        .map((station) => {
          const sprite = stationMarker(station[0])
          created.group.add(sprite)
          return { sprite, station }
        })
      rooms[id] = created
    }
    room = rooms[id]
    scene.add(room.group)
    mirror.scale.set(room.layout.w, room.layout.d, 1)
    mirror.material.uniforms.strength.value = {
      diner: 0.13,
      club: 0.26,
      arcade: 0.22,
      gallery: 0.1,
      penthouse: 0.13,
      garage: 0.12,
    }[id]
    Object.assign(p, { x: 0, z: room.layout.d * 0.5 - 3.81, yaw: 0, phase: 0, v: 0, radius: 3.27 })
    g.orbit = g.pitch = 0
    g.profile.roomBest ??= {}
    g.profile.artSeen ??= []
    activeTime = age = nextStep = beat = 0
    song = streetSoundOnly ? -1 : id === 'club' ? 1 : id === 'arcade' ? 0 : -1
    focused = task = null
    zone = nearest(p, room.layout)
    g.notify(intro[id], 4)
  }

  function interact(g) {
    if (focused) {
      focused = task = null
      g.orbit = savedOrbit
      g.pitch = savedPitch
      g.sound.effect('up')
      return
    }
    if (!zone) {
      g.notify(intro[room.id], 2.8)
      return
    }
    const [kind, , , , index] = zone
    if (kind === 'exit') return g.leave()
    if (kind === 'chat') {
      const person = room.regular
      person.chat = 4.5
      g.notify(person.name + '   /   ' + person.lines[person.line++ % person.lines.length], 4.5)
      return
    }
    if (kind === 'paint') {
      g.pause = 'garage'
      return
    }
    if (kind === 'time') {
      g.profile.night = ((Number(g.profile.night) || 0) + 1) % 3
      g.save()
      g.notify(['Morning over the Bay', 'Golden hour', 'Midnight'][g.profile.night], 2)
      g.sound.effect('up')
      return
    }
    if (kind === 'records' || kind === 'jukebox') {
    if (streetSoundOnly) return g.notify('Music unavailable in this edition', 2)
      song = song === 2 ? -1 : song + 1
      nextStep = age
      beat = 0
      g.notify(song < 0 ? 'Music off' : ['Polk Street Swing', 'Late Check-out', 'Summer Fog'][song], 2.4)
      g.sound.effect('up')
      return
    }
    focused = zone
    activeTime = 0
    savedOrbit = g.orbit
    savedPitch = g.pitch
    g.orbit = g.pitch = 0
    if (games[kind]) {
      task = startGame(kind)
      g.notify('', 0)
    } else if (kind === 'art') {
      const seen = g.profile.artSeen
      let bonus = 0
      if (!seen.includes(index)) {
        seen.push(index)
        if (seen.length === prints.length) {
          bonus = 750
          g.profile.cash += bonus
        }
        g.save()
      }
      g.notify(prints[index] + '   /   ' + seen.length + ' of 6' + (bonus ? '   /   +$750' : ''), 4)
    } else if (kind === 'view') g.notify('Drag to pan across the bay', 2)
    else if (kind === 'inspect') g.notify('Mini Sport   /   Drag to look around', 2.4)
    g.sound.effect('up')
  }

  function tick(dt, keys, g) {
    age += dt
    if (!streetSoundOnly && age >= nextStep) {
      if (!task || task.kind !== 'dj') music(g, room.id, song, beat)
      nextStep += room.id === 'club' ? 0.125 : 0.157
      beat++
    }
    if (focused) {
      activeTime += dt
      if (task) playGame(task, dt, keys, g)
    } else {
      motion(g.orbit, keys, dt, p, room.layout)
      const guest = stroll(room.regular, p, dt)
      zone = nearest(p, room.layout) || guest
    }
  }

  function draw(dt, camera, g) {
    const { id, lights, screen, markers, layout, backdrop, ambient } = room
    room.room.material.userData.clock.value = age
    const hour = clamp(Number(g.profile.night) || 0, 0, 2)
    const weather = Number(g.profile.weather) || 0
    for (const guest of room.crowd) guest.obj.visible = !focused || !['art', 'inspect'].includes(focused[0])
    mirror.visible = !focused
    room.animate?.(age, hour)
    if (sky) {
      sky.material.uniforms.hour.value = hour
      sky.material.uniforms.weather.value = weather
      sky.material.uniforms.time.value = age
    }
    if (backdrop) {
      scene.fog.color.setHex(
        weather ? (hour === 2 ? 0x292e45 : 0xb4c5cf) : [0xe3d2c4, 0xe99882, 0x28203d][hour],
      )
      scene.fog.far = [196, 70, 117][weather] || 196
      if (room.glass) {
        room.glass.visible = weather === 2
        room.glass.material.uniforms.seconds.value = age
      }
      backdrop.material.userData.view.age.value = age
      backdrop.material.userData.view.hour.value = hour
      backdrop.material.color.setHex([0xfffcfc, 0xffc8a1, 0x706795][hour] || 0xfffcfc)
      room.sunlight.intensity = [2.06, 1.35, 0.33][hour] * [1, 0.17, 0.24][weather]
      room.sunlight.color.setHex([0xffebd0, 0xff9759, 0x6b9aff][hour])
      ambient.intensity = layout.light * (1 - hour * 0.113 - weather * 0.057)
    }
    if (focused) {
      p.obj.visible = false
      focus(focused, room, camera, g, activeTime)
    } else {
      playerPose(p)
      chase(p, layout, camera, g, dt)
    }
    for (const { sprite, station } of markers) {
      const [kind, x, z] = station
      const d = Math.hypot(x - p.x, z - p.z)
      sprite.visible = !focused && zone !== station && d > 1.54
      if (sprite.visible) {
        const h = kind === 'orbit' ? 2.78 : kind === 'dj' ? 2.32 : 2.26
        sprite.position.set(x, h + 0.063 * Math.sin(age * 2.58 + x), z)
        sprite.scale.setScalar(0.22 + Math.min(0.31, d * 0.026))
      }
    }
    if (screen) {
      const kind = { diner: 'coffee', arcade: 'orbit', club: 'dj' }[id]
      showScreen(screen, kind, task, age, g.profile.roomBest[kind])
    }
    animatePeople(room, age, id === 'club' ? tau * 2 : 6)
    if (id === 'club' || id === 'arcade') {
      lights.forEach(({ light, power, haloMat }, i) => {
        const wave = 0.86 + 0.29 * Math.sin(beat * 0.23 + i * 1.51 + age * 3)
        light.intensity = power * wave
        haloMat.opacity = 0.17 * wave
      })
    }
  }

  return {
    scene,
    enter,
    tick,
    draw,
    interact,
    // A tap can start and finish between two rendered frames on touchscreens.
    press(direction) {
      if (!task || task.ended || task.age < 0 || task.kind === 'orbit') return
      const key = names.indexOf(direction)
      if (key >= 0) task.taps.push(key)
    },
    get focused() {
      return !!focused
    },
    get playing() {
      return !!task && !task.ended
    },
    get prompt() {
      if (focused) return task && !task.ended ? 'Stop playing' : 'Back to room'
      if (!zone) return ''
      const [kind] = zone
      if (kind === 'chat') return 'Talk to ' + room.regular.name
      if (kind === 'art') return 'Inspect ' + prints[zone[4]]
      if ((kind === 'records' || kind === 'jukebox') && song >= 0)
        return song === 2 ? 'Stop music' : 'Next track'
      return labels[kind] || ''
    },
  }
}
