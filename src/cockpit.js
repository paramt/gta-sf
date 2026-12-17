import * as T from 'three'
import { cityProbe, wetness } from './radiance.js'

const { clamp, damp, degToRad } = T.MathUtils

// The dash has two small illuminated LCDs. Repaint and upload only if the
// speed, transmission state, station, or equalizer actually changes.
function lcd(mesh, w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  mesh.material = new T.MeshBasicMaterial({ map })
  let last
  return (key, ...args) => {
    if (last === key) return
    last = key
    c.shadowBlur = 0
    c.fillStyle = '#051421'
    c.fillRect(0, 0, w, h)
    c.textBaseline = 'middle'
    paint(c, ...args)
    map.needsUpdate = true
  }
}

function trip(c, speed, gear) {
  c.textAlign = 'right'
  c.font = 'bold 93px monospace'
  c.fillStyle = '#473c32'
  c.fillText('000', 188, 59)
  c.fillStyle = '#ffda8d'
  c.shadowBlur = 7
  c.shadowColor = '#f7a04780'
  c.fillText(speed, 188, 59)
  c.fillStyle = '#e88551'
  c.fillRect(199, 12, 3, 84)
  c.textAlign = 'center'
  c.fillStyle = '#defffb'
  c.font = 'bold 63px monospace'
  c.fillText(gear, 232, 59)
}

// The driver view uses its own close-focus camera. Rotate the view-space
// reflected ray back to the city so the hood, dial covers and metal bezels
// all pick up the same changing streetscape as the bodywork.
function cabinFinishes() {
  const rotation = { value: new T.Matrix3() }
  const dark = { value: 0 }
  function material(kind) {
    const paint = kind === 'lacquer'
    const lens = kind === 'glass'
    const trim = kind === 'leather'
    const m = new T.MeshPhongMaterial({
      vertexColors: !paint,
      shininess: paint ? 95 : lens ? 114 : trim ? 32 : 42,
      specular: paint ? 0x9ba5ab : lens ? 0xf7e1c2 : trim ? 0x35322b : 0x424044,
      transparent: lens,
      depthWrite: !lens,
    })
    m.customProgramCacheKey = () => 'Driver materials ' + kind
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { cityProbe, cabBasis: rotation, cabNight: dark, vehicleRain: wetness })
      s.vertexShader =
        'varying vec3 surfacePoint;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsurfacePoint=position;')
      s.fragmentShader =
        `
        varying vec3 surfacePoint;
        uniform mat3 cabBasis;
        uniform samplerCube cityProbe;
        uniform float cabNight,vehicleRain;
        float seedValue(vec2 p){
          vec3 h=fract(p.xyx*vec3(.097,.103,.141));
          h+=dot(h,h.zyx+21.33);
          return fract((h.y+h.z)*h.x);
        }
        float grainNoise(vec2 p){
          vec2 i=floor(p),s=fract(p);
          s=s*s*(3.-2.*s);
          return mix(mix(seedValue(i),seedValue(i+vec2(1.,0.)),s.x),
                     mix(seedValue(i+vec2(0.,1.)),seedValue(i+1.),s.x),s.y);
        }
      ` +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 v=normalize(vViewPosition);
        vec3 r=cabBasis*reflect(-v,normal);
        float fresnel=pow(1.-clamp(dot(normal,v),0.,1.),4.);
        vec3 p=surfacePoint;
        vec2 q=p.xy+p.z*vec2(.496,.82);
        ${
          paint
            ? `
          vec3 reflection=textureCube(cityProbe,r,-.27).rgb;
          vec3 light=pow(reflection,vec3(2.2));
          float grain=seedValue(floor(q*243.));
          outgoingLight=outgoingLight*(.69-.12*vehicleRain)+light*(.07+.43*fresnel+.12*vehicleRain);
          outgoingLight+=light*diffuseColor.rgb*.12;
          outgoingLight+=grain*grain*.021*vehicleRain*(1.-.75*cabNight);
        `
            : lens
              ? `
          vec3 reflection=textureCube(cityProbe,r,.9).rgb;
          float edge=length(vec2(abs(p.x+.036)-.096,p.y+.339));
          outgoingLight=reflection*reflection*.57+vec3(.021,.033,.044);
          diffuseColor.a=.071+.138*smoothstep(.051,.073,edge);
        `
              : `
          vec3 c=diffuseColor.rgb;
          float grain=grainNoise(q*1074.);
          bool chrome=c.g>.11&&c.b>c.r&&c.r>.078;
          bool brass=c.r>.67&&c.g>.20&&c.b<.09;
          bool veneer=c.r>c.g*1.95&&c.r>.079&&p.z<-.682&&p.y<-.276&&p.y>-.463;
          vec3 reflected=textureCube(cityProbe,r,chrome?.6:2.85).rgb;
          vec3 metal=reflected*reflected;
          float illumination=dot(textureCube(cityProbe,vec3(0.,1.,0.),5.).rgb,vec3(.24,.62,.14));
          outgoingLight*=.61+.39*max(illumination,cabNight);
          if(chrome||brass){
            float brushing=.915+.085*sin(p.y*1604.);
            vec3 coat=brass?vec3(1.,.63,.18):vec3(.91,.95,1.);
            outgoingLight=(outgoingLight*.41+coat*metal*(.47+.29*fresnel))*brushing;
          }else if(veneer){
            vec2 axis=vec2(p.x*5.,p.y*123.);
            axis.y+=sin(axis.x*2.71)*.84+grainNoise(axis*.19)*3.;
            float curl=grainNoise(axis)*.74+grainNoise(axis*vec2(2.,4.))*.26;
            float rings=sin(axis.y*5.1+curl*7.);
            outgoingLight*=vec3(.69,.47,.42)*(.51+.63*curl+.088*rings);
            outgoingLight+=metal*.036;
          }else{
            // Pores in the wheel wrap and grain on the crash pad. Cut back
            // the ambient spill under the brow and along the lower console.
            float high=smoothstep(-.45,-.24,p.y);
            float occlusion=p.z<-.589?.56+.38*high:.86;
            float textureGain=(grain-.5)*${trim ? '.405' : '.278'};
            outgoingLight*=occlusion*(1.+textureGain);
            outgoingLight+=metal*(.009+.042*fresnel)*(.6+grain*.8);
            outgoingLight+=vec3(.0056,.0049,.0033)*grain*(1.-.87*cabNight);
            if(p.z<-.64){
              vec2 gauge=vec2(abs(p.x+.036)-.096,p.y+.339);
              float scale=1.-smoothstep(.074,.115,length(gauge));
              outgoingLight+=vec3(.011,.004,.001)*scale*cabNight;
            }
          }
        `
        }
        #include <opaque_fragment>`,
        )
    }
    return m
  }
  function update(camera, night) {
    dark.value = night
    rotation.value.setFromMatrix4(camera.matrixWorld)
  }
  return { material, update }
}

function stereo(c, on, sound) {
  c.textAlign = 'left'
  c.shadowBlur = on ? 6 : 0
  c.shadowColor = '#53eeea8c'
  c.fillStyle = on ? '#90fded' : '#59828d'
  c.font = 'bold 39px monospace'
  c.fillText(on ? 'BAY FM' : 'RADIO OFF', 20, 32)
  c.fillStyle = on ? '#ffca7d' : '#59828d'
  c.font = 'bold 80px monospace'
  c.fillText('98.3', 15, 97)
  const spectrum = sound.radioLevels()
  if (on) {
    c.fillStyle = '#90fded'
    c.font = 'bold 23px monospace'
    c.fillText(spectrum ? sound.segment?.title.toUpperCase() || 'TUNING' : 'MUTED', 229, 28, 225)
  }
  for (let i = 0; i < 16; i++) {
    const v = spectrum ? spectrum[Math.round(1.36 ** i)] / 34 : 0
    for (let row = 0; row < 7; row++) {
      c.fillStyle = row >= v ? '#113440' : row > 4 ? '#ff9b65' : '#64d5c9'
      c.fillRect(230 + 14 * i, 115 - 11 * row, 10, 8)
    }
  }
}

// Both mirrors share a rear camera. The driver's door mirror samples a
// wider-angle crop toward the adjacent lane. Skip the shadow atlas update.
function mirrors(parts, world) {
  if (!world) return () => {}
  const target = new T.WebGLRenderTarget(384, 96)
  const rear = new T.PerspectiveCamera(26, 4, 0.23, 35000)
  rear.layers.enable(2)
  rear.layers.enable(3)
  rear.layers.enable(7)
  rear.layers.enable(8)
  let last = -1
  for (const mesh of [parts.rearGlass, parts.wingGlass]) {
    const side = mesh === parts.wingGlass
    mesh.material = new T.ShaderMaterial({
      uniforms: {
        image: { value: target.texture },
        crop: { value: new T.Vector2(side ? 0.98 : 0.92, side ? 0.47 : 0.84) },
      },
      vertexShader: `
        varying vec2 coord;
        void main() {
          coord = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: `
        varying vec2 coord;
        uniform sampler2D image;
        uniform vec2 crop;
        void main() {
          vec3 c = texture2D(image, vec2(crop.x-coord.x*crop.y,1.-coord.y)).rgb;
          float edge = length(coord-.5);
          c = mix(c,vec3(.36,.52,.69), .125)*(.98-edge*edge*.4);
          gl_FragColor = vec4(c,1.);
        }
      `,
    })
  }
  return (renderer, camera, g) => {
    if (g.t - last < 0.092) return
    last = g.t
    rear.position.copy(camera.position)
    rear.rotation.set(-g.p.pitch - 0.07, g.p.yaw + Math.PI, -g.p.roll, 'YXZ')
    const auto = renderer.shadowMap.autoUpdate
    const update = world.matrixWorldAutoUpdate
    const saved = renderer.getRenderTarget()
    try {
      world.matrixWorldAutoUpdate = false
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(world, rear)
    } finally {
      renderer.setRenderTarget(saved)
      renderer.shadowMap.autoUpdate = auto
      world.matrixWorldAutoUpdate = update
    }
  }
}

function windshield(mesh) {
  const uniforms = { time: { value: 0 }, wet: { value: 0 }, sweep: { value: 0 }, day: { value: 1 } }
  mesh.material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 point;
      void main() {
        point=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 point;
      uniform float time,wet,sweep,day;
      float noise(vec2 p){
        vec3 q=fract(p.xyx*vec3(.113,.093,.197));
        q+=dot(q,q.yxz+23.93);
        return fract((q.x+q.y)*q.z);
      }
      float cleared(float pivot) {
        vec2 v = vec2(pivot-point.x,(point.y+.276)*1.414);
        float r = length(v);
        float a = atan(v.y,v.x);
        float path = smoothstep(.162,.18,r)*(1.-smoothstep(.625,.642,r));
        return path*smoothstep(-.04,.04,a)*(1.-smoothstep(1.22,1.27,a))*
          (.55+.45*exp(-abs(a-sweep)*3.));
      }
      void main(){
        float shade = smoothstep(.12,.335,point.y)*.27;
        float glare = smoothstep(.46,.5,point.x-point.y*.69)*.041*day;
        vec3 color = mix(vec3(.42,.68,.86),vec3(.06,.16,.29),shade*3.65);
        float alpha=.019+shade+glare;
        if(wet>.005){
          vec2 cell=point*vec2(83.,102.);
          float seed=noise(floor(cell));
          vec2 p=fract(cell)-(.22+vec2(seed,fract(seed*153.13))*.56);
          float phase=fract(seed*136.43+time*(.57+.53*seed));
          float drop=smoothstep(.08,.22,phase)*(1.-smoothstep(.83,.998,phase));
          float scale = (1.-max(cleared(.12),cleared(.813)))*wet;
          float d=length(p);
          float bead=(1.-smoothstep(.12,.2,d))*scale*drop*step(.51,seed);
          color=mix(color,vec3(.075,.147,.21)+vec3(.92)*smoothstep(-.071,.095,p.y),min(1.,bead*4.));
          alpha+=bead*.63;
        }
        gl_FragColor=vec4(color,alpha);
      }
    `,
  })
  let phase = 0
  return (weather, dt, t, night) => {
    const rain = weather === 2
    uniforms.wet.value = damp(uniforms.wet.value, rain ? 1 : 0, 2.5, dt)
    uniforms.day.value = 1 - night
    uniforms.time.value = t
    if (rain || phase > 0) {
      phase += Math.min(dt, 0.115) * 0.85
      if (phase >= 1) phase = rain ? phase - 1 : 0
    }
    return (uniforms.sweep.value = (1 - Math.cos(phase * Math.PI * 2)) * 0.604)
  }
}

export function createCockpit(assets, world) {
  const scene = new T.Scene()
  const cab = assets.cockpit.clone()
  scene.add(cab)
  const eye = new T.PerspectiveCamera(65, 1, 0.014, 5)
  const parts = {}
  const finishes = cabinFinishes()
  const vinyl = finishes.material('trim')
  const leather = finishes.material('leather')
  const glow = new T.MeshBasicMaterial({ vertexColors: true })
  cab.traverse((o) => {
    if (!o.isMesh) return
    o.receiveShadow = o.castShadow = false
    parts[o.name] = o
    o.material = vinyl
  })
  const { steering, paint, accent, stripes, speedNeedle, revNeedle, backlight } = parts
  steering.material = leather
  revNeedle.material = speedNeedle.material = backlight.material = glow
  paint.material = finishes.material('lacquer')
  accent.material = finishes.material('lacquer')
  stripes.material = finishes.material('lacquer')
  parts.gaugeGlass.material = finishes.material('glass')
  const mirror = mirrors(parts, world)
  const glass = windshield(parts.windscreen)
  const readout = lcd(parts.trip, 266, 112, trip)
  const station = lcd(parts.radioScreen, 480, 136, stereo)
  const arms = [-1, 1].map((side) => {
    const id = side < 0 ? 'L' : 'R'
    const hand = parts['grip' + id],
      sleeve = parts['sleeve' + id]
    steering.add(hand)
    sleeve.material = hand.material = leather
    hand.rotation.z = 0.091 * side
    const wrist = new T.Vector3(0.202 * side, -0.078, 0.111).applyQuaternion(hand.quaternion)
    const elbow = new T.Vector3(0.29 * side, -0.59, -0.124)
    return () => {
      sleeve.position.copy(wrist).applyQuaternion(steering.quaternion).add(steering.position)
      sleeve.lookAt(elbow)
    }
  })
  const sky = new T.HemisphereLight(0xfffafa, 0x92746e, 2.85)
  const sun = new T.DirectionalLight(0xffecd4, 2.75)
  const fill = new T.PointLight(0xffb067, 0.015, 1.2, 1.7)
  fill.position.set(0.083, -0.245, -0.695)
  scene.add(sky, sun, fill)
  const daylight = new T.Color(0xfffafa),
    dusk = new T.Color(0xffc08b),
    moon = new T.Color(0x8594cb)
  const ray = new T.Vector3()
  let previous = -1,
    mode = 0,
    rpm = 0
  function draw(renderer, camera, g) {
    const p = g.p
    const yaw = camera.rotation.y - p.yaw
    const relative = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    if (Math.abs(relative) > 1.66) return
    const dt = g.t - previous
    previous = g.t
    const speed = Math.abs(p.v) * 2.23694
    const gear = Math.min(5, Math.floor(Math.round(speed) / 24) + 1)
    const rev = p.v < 0 ? speed / 26 : (speed - 24 * (gear - 1)) / 24
    rpm = damp(rpm, clamp(0.125 + 0.812 * rev, 0.11, 0.98), 14, dt)
    speedNeedle.rotation.z = degToRad(128 - (256 * speed) / 160)
    revNeedle.rotation.z = degToRad(128 - 256 * rpm)
    const shift = p.v < -0.1 ? 'R' : Math.round(speed) ? String(gear) : 'N'
    readout(Math.round(speed) + shift, Math.round(speed), shift)
    station(g.profile.carRadio ? Math.floor(g.t * 14) : -1, g.profile.carRadio, g.sound)
    const wheel = p.steer * (1.06 - 0.0063 * Math.min(48, Math.abs(p.v)))
    steering.rotation.set(-0.285, 0, wheel)
    for (const pose of arms) pose()
    const bodyColor = p.body?.geometry.attributes.color
    if (bodyColor) paint.material.color.fromBufferAttribute(bodyColor, 0)
    accent.material.color.copy(paint.material.color).multiplyScalar(0.38)
    stripes.visible = p.model === 'hero'
    stripes.material.color.set(g.profile.paint === 7 ? 0xed8736 : 0xffe9b2)

    mode = damp(mode, g.profile.night, 3.7, dt)
    const night = Math.max(0, mode - 1),
      sunset = Math.min(1, mode)
    const overcast = g.profile.weather === 0 ? 1 : 0.36
    sky.color
      .copy(daylight)
      .lerp(dusk, sunset * 0.6)
      .lerp(moon, night)
    sky.intensity = 2.53 - 0.41 * sunset - 0.92 * night
    sun.intensity = (2.7 - 0.65 * sunset - 1.65 * night) * overcast
    sun.color.copy(daylight).lerp(dusk, sunset).lerp(moon, night)
    ray.set(-0.88, 0.618 - 0.527 * sunset + 0.332 * night, -0.478)
    sun.position
      .set(
        ray.x * Math.cos(p.yaw) - ray.z * Math.sin(p.yaw),
        ray.y,
        ray.x * Math.sin(p.yaw) + ray.z * Math.cos(p.yaw),
      )
      .normalize()
    fill.intensity = 0.018 + 0.093 * night
    const sweep = glass(g.profile.weather, dt, g.t, night)
    parts.wiperL.rotation.set(0.785, 0, -sweep)
    parts.wiperR.rotation.set(0.785, 0, -sweep)
    eye.fov = camera.fov
    eye.aspect = camera.aspect
    eye.updateProjectionMatrix()
    eye.rotation.set(clamp(camera.rotation.x - p.pitch, -0.49, 0.23), relative, 0, 'YXZ')
    eye.position.x = -Math.max(0, 1 - camera.aspect) * 0.041
    eye.position.z = 0.039
    eye.position.y =
      -0.019 + 0.0013 * Math.sin(g.t * 26) * Math.min(1, speed / 52) + 0.005 * Math.min(1, p.air || 0)
    finishes.update(camera, night)
    mirror(renderer, camera, g)
    const clear = renderer.autoClear
    try {
      renderer.autoClear = false
      renderer.clearDepth()
      renderer.render(scene, eye)
    } finally {
      renderer.autoClear = clear
    }
  }
  return { draw }
}
