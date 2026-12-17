import { movingLights } from './streetLights.js'
import {
  northHydraulics,
  cruiserSurfaces,
  cruiserPaint,
  cruiserFinish,
  speakerTravel,
} from './northHydraulics.js'
import * as T from 'three'
import { cityProbe, probeOrigin, wetness } from './radiance.js'
import { assets, contact, contactShader } from './visuals.js'
import { clamp, seedRandom, inChinatown } from './city.js'
import { groupSizes } from './fleet.js'
import { extraWalkers, rush } from './northTraffic.js'
import { reset, damping } from './dynamics.js'

const visualRandom = seedRandom(30128)
const paints = {
  sedan: ['68aec1', 'c49d73', '902d41', '25756b', '434254', 'f1eac9', 'dedadd', '534839'],
  compact: ['ffcf85', 'bd5c43', 'a0bd73', 'e6dcc7', '82b9c4', '5b788a', 'dfb357', '8e4040'],
  van: ['30a79b', 'c47059', '4f6997', 'dca849', 'f5e9cc', '7e4445'],
}
const variants = new Map()
const lenses = {
  hero: [2.38, 0.605, 0.639, 2.38, 0.605, 0.689],
  sedan: [2.51, 0.68, 0.76, 2.5, 0.73, 0.705],
  van: [2.43, 0.68, 0.9, 2.426, 0.856, 0.6],
  compact: [1.94, 0.567, 0.62, 1.935, 0.71, 0.6],
  ipace: [2.34, 0.704, 0.769, 2.32, 0.685, 1.013],
  ojai: [2.32, 0.612, 0.993, 2.318, 0.598, 1.102],
  bus: [5.566, 0.884, 0.939, 5.575, 0.937, 0.772],
  streetcar: [4.395, 0, 1.33, 4.395, 0, 1.33],
}
const vehicleTime = { value: 0 },
  lighting = { value: 0 }
const surfaces = {
  193045: 1,
  '314b5e': 1, // glazing
  dae4e3: 2,
  '8b9da8': 2, // stainless and chrome
  fff3d5: 3,
  fff3cf: 3, // headlamps
  ff292a: 4, // stop lamps
  ffb622: 5, // line and destination display
  ff9e23: 6, // amber indicators
  101420: 7,
  '20212b': 7,
  '0d1825': 7,
  352725: 7,
  '201b1a': 7,
  302422: 7,
  141316: 7,
  272325: 7,
  '0f1012': 7,
  '18191a': 7,
  '1d1e20': 7,
  343436: 7,
  464238: 7,
  a69573: 8,
  eca125: 8,
  887042: 8,
  ad1114: 9,
  e41d17: 9,
  731013: 10,
  500709: 10,
  '760b0e': 10,
  c7bbb0: 11,
  '2d2d36': 7, // rubber and trim
  '23cdc3': 12, // robotaxi roof display and status band
  '288dfa': 12,
  '1db374': 12,
  ...cruiserSurfaces,
}
// Classify once from the Blender palette. The attribute survives garage repaints.
function annotate(geometry) {
  if (geometry.attributes.surface) return
  const { color } = geometry.attributes,
    ids = new Uint8Array(color.count),
    temp = new T.Color()
  for (let i = 0; i < ids.length; i++)
    ids[i] = surfaces[temp.fromBufferAttribute(color, i).getHexString()] || 0
  geometry.setAttribute('surface', new T.BufferAttribute(ids, 1))
}
function repaint(type, mesh, index) {
  const list = paints[type]
  if (!list) return
  const colorIndex = index % list.length
  if (!colorIndex) return
  const key = mesh.geometry.uuid + ':' + colorIndex
  if (!variants.has(key)) {
    const geo = mesh.geometry.clone(),
      col = geo.attributes.color
    const tmp = new T.Color(),
      target = new T.Color('#' + list[colorIndex])
    for (let i = 0; i < col.count; i++) {
      if (tmp.fromBufferAttribute(col, i).getHexString() === list[0])
        col.setXYZ(i, target.r, target.g, target.b)
    }
    variants.set(key, geo)
  }
  mesh.geometry = variants.get(key)
}
// Local clear coat and the surrounding city are evaluated separately. The
// garage uses a pair of studio soft boxes in its own WebGL context.
const heroLamps = { value: new T.Vector3() }
function enamel(kind = 'traffic') {
  const workshop = kind === 'studio'
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.26 })
  material.customProgramCacheKey = () => 'Bayline coachwork ' + kind
  material.onBeforeCompile = (s) => {
    s.uniforms.vehicleTime = vehicleTime
    s.uniforms.vehicleLight = workshop ? { value: 0 } : lighting
    s.uniforms.vehicleRain = workshop ? { value: 0 } : wetness
    s.uniforms.lampState = workshop ? { value: new T.Vector3() } : heroLamps
    if (!workshop) Object.assign(s.uniforms, { cityProbe, probeOrigin })
    s.vertexShader =
      `
      attribute float surface;
      varying vec4 carProps;
      varying vec3 shellPoint;
    ` +
      s.vertexShader
        .replace(
          '#include <color_vertex>',
          `
      vColor=color;
      vec4 state=vec4(1.,0.,0.,0.);
      #ifdef USE_BATCHING_COLOR
        state=getBatchingColor(getIndirectIndex(gl_DrawID));
        ${cruiserPaint}
      #endif
      carProps=vec4(surface,state.rgb);
      shellPoint=position;
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      ${speakerTravel}
    `,
        )
    s.fragmentShader =
      (workshop ? '#define STUDIO\n' : '') +
      (kind !== 'traffic' ? '#define FASTBACK\n' : '') +
      `
      uniform float vehicleTime, vehicleLight, vehicleRain;
      uniform vec3 lampState;
      varying vec4 carProps;
      varying vec3 shellPoint;
      #ifndef STUDIO
        uniform samplerCube cityProbe;
        uniform vec3 probeOrigin;
      #endif
      float carHash(vec2 p) {
        vec3 k=fract(p.xyx*vec3(.1031,.1030,.0973));
        k+=dot(k,k.yzx+33.33);
        return fract((k.x+k.y)*k.z);
      }
      vec3 carReflection(vec3 pos, vec3 ray, float blur){
        #ifdef STUDIO
          vec3 c=mix(vec3(.045,.041,.065),vec3(.27,.296,.39),smoothstep(-.41,.44,ray.y));
          c+=vec3(1.36,1.59,1.93)*smoothstep(.28,.34,ray.y)*(1.-smoothstep(.55,.69,ray.y));
          c+=vec3(2.9,2.78,2.56)*smoothstep(.76,.795,abs(ray.x))*(1.-smoothstep(.899,.938,abs(ray.x)));
          c+=vec3(.89,.79,.73)*(1.-smoothstep(.015,.03,abs(ray.y+.11)));
          return c;
        #else
          vec3 offset=pos-probeOrigin;
          // Local parallax correction is strongest near road level. Farther
          // traffic shares the panorama without projecting across the map.
          float weight=1.-smoothstep(3.,11.,length(offset));
          vec3 sampleRay=ray+offset*weight*mix(.072,.017,smoothstep(-.18,.76,ray.y));
          vec3 rgb=textureCube(cityProbe,sampleRay,blur).rgb;
          vec3 linearRGB=pow(max(rgb,vec3(0.)),vec3(2.2));
          return linearRGB*(1.18+1.35*linearRGB*linearRGB);
        #endif
      }
      vec3 beading(vec2 p){
        vec2 i=floor(p), q=fract(p)-.5;
        q+=.54*(vec2(carHash(i),carHash(i+78.2))-.5);
        float r=.028+.175*carHash(i-19.);
        float d=length(q);
        float alpha=(1.-smoothstep(.66,1.,d/r))*(1.-smoothstep(.24,.83,length(fwidth(p))));
        return vec3(q*alpha/r,alpha);
      }
    ` +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      float coating=floor(carProps.x+.5);
      roughnessFactor=coating==7. ? .76 : coating==2. ? .184 : coating==1. ? .13 : .241;
      roughnessFactor*=1.-.16*vehicleRain;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float dusk=clamp(vehicleLight,0.,1.);
      float night=max(0.,vehicleLight-1.);
      float headlamps=(.38*dusk+.62*night)*carProps.y;
      #ifdef FASTBACK
        headlamps*=lampState.x;
      #endif
      if(coating!=7.){
        vec3 viewDir=normalize(vViewPosition);
        vec3 ray=reflect(-viewDir,normal)*mat3(viewMatrix);
        vec3 pos=cameraPosition-vViewPosition*mat3(viewMatrix);
        float f=1.-clamp(dot(normal,viewDir),0.,1.);
        float fresnel=f*f*f*f;
        vec3 film=vec3(0.);
        #ifdef FASTBACK
          if(vehicleRain>.02 && coating<=2.){
            vec2 panel=vec2(shellPoint.x+.605*shellPoint.y,shellPoint.z+.715*shellPoint.y);
            film=beading(panel*31.)*vehicleRain;
            ray=normalize(ray+vec3(film.x,.8*film.y,.07*film.z)*.74);
          }
        #endif
        vec3 env=carReflection(pos,ray,coating==1. ? -.65 : coating==2. ? .0 : .6);
        float occlusion=smoothstep(.09,.65,shellPoint.y);
        if(coating==1.) {
          float high=smoothstep(.91,1.38,shellPoint.y);
          vec3 tint=vec3(.73,.88,.94);
          vec3 dark=vec3(.0036,.008,.014)*(1.-.81*night);
          outgoingLight=dark+outgoingLight*.112+env*tint*(.091+.102*high+.59*fresnel);
          #ifdef FASTBACK
            // Visible light transmission falls at grazing angles. The ten
            // rear demister elements are filtered to avoid subpixel shimmer.
            diffuseColor.a=.816+.173*fresnel;
            if(shellPoint.z>.76) {
              float wire=shellPoint.z*11.;
              float aa=max(.012,fwidth(wire));
              float line=(1.-smoothstep(.008,.012+aa,abs(fract(wire)-.5)))*.021/aa;
              outgoingLight*=1.-.43*clamp(line,0.,1.);
            }
          #endif
        } else if(coating==2.) {
          outgoingLight=outgoingLight*.117+env*vec3(.74,.78,.81)+.01;
        } else if(coating==0.){
          // Enamel and pearlescent lacquer. The dry base absorbs a larger
          // share of the incident light at the rockers and around the sills.
          float coat=.058+.65*fresnel+.053*vehicleRain;
          vec3 pigment=diffuseColor.rgb;
          outgoingLight*=mix(.51,.876,occlusion)*(1.-.12*vehicleRain);
          outgoingLight*=vec3(.98,.94,.93);
          outgoingLight+=env*(coat+pigment*.134)*(.52+.48*occlusion);
          outgoingLight+=pigment*.044*night;
          #ifdef FASTBACK
            if(headlamps>.01&&shellPoint.z>2.4&&shellPoint.y<.52&&abs(shellPoint.x)<.24){
              vec2 number=shellPoint.xy*vec2(4.,8.)-vec2(0.,3.74);
              outgoingLight+=headlamps*pigment*.86*exp(-dot(number,number));
            }
          #endif
        } else if(coating==8. || coating==18.) {
          outgoingLight=diffuseColor.rgb*(.106+env*.72)+outgoingLight*.39;
        }
        ${cruiserFinish}
        if(coating==3.||coating==9.||coating==10.||coating==11.){
          // Vertical flutes and a silvered reflector seen through the lens.
          vec2 uv=vec2(abs(abs(shellPoint.x)-.605)-.123,shellPoint.y-(coating==3.?.639:.689))/.097;
          float r=length(uv);
          float flutes=sin(uv.x*70.)*.12+sin(uv.y*26.)*.13;
          float facet=max(0.,sin(uv.x*48.)*cos(uv.y*41.));
          #ifndef FASTBACK
            r=0.;flutes=0.;facet=.1;
          #endif
          float lens=.68+.38*cos(r*10.)+.153*uv.y+flutes+.67*facet;
          if(coating==3.){
            outgoingLight=vec3(.43,.44,.446)*max(.08,lens)*(.93-.81*night);
            outgoingLight+=vec3(3.43,2.81,1.95)*headlamps;
          }else if(coating==11.){
            outgoingLight=vec3(.51,.487,.44)*max(.12,lens)*(.91-.8*night)+vec3(1.8,1.59,1.2)*lampState.z;
          }else{
            float power=lampState.x*.096+headlamps*.69+lampState.y*2.76;
            outgoingLight=vec3(.227,.0021,.0027)*max(.07,lens)*(1.-.92*night);
            if(coating==9.)outgoingLight+=vec3(1.,.012,.002)*power*(.65+.51*lens);
          }
          outgoingLight+=env*(.105+.51*fresnel);
        }
        outgoingLight+=vec3(.26,.335,.373)*max(.0,film.x-film.y)*(1.-.55*night);
      }else{
        outgoingLight*=.615;
      }
      if(coating==4.) outgoingLight+=vec3(1.03,.033,.006)*(.34*headlamps+1.42*carProps.z);
      if(coating==5.) outgoingLight+=vec3(1.,.44,.061)*(.42+.69*headlamps);
      if(coating==6. && shellPoint.x*carProps.w<-.15 && sin(vehicleTime*8.6)>.0)
        outgoingLight+=vec3(2.,.65,.031);
      if(coating==12.) outgoingLight=diffuseColor.rgb*(.48+carProps.y*(.8+.38*night));
      #include <opaque_fragment>
    `,
        )
  }
  return material
}
const bodyPaint = enamel()
function finishFastback(car, kind) {
  const finish = enamel(kind)
  const glazing = enamel(kind)
  glazing.transparent = true
  glazing.depthWrite = false
  car.traverse((o) => {
    if (!o.isMesh) return
    annotate(o.geometry)
    o.material = o.name === 'glazing' ? glazing : finish
  })
}
export function applyStudioPaint(car) {
  finishFastback(car, 'studio')
}
// The visible driver uses the same Blender clothing and joints as on foot.
function seatedDriver(body) {
  const occupant = new T.Group()
  occupant.position.set(-0.36, -0.377, 0.172)
  occupant.scale.setScalar(0.914)
  for (const part of ['body', 'armL', 'armR', 'forearmL', 'forearmR']) {
    const mesh = assets['player-low'].getObjectByName(part).clone()
    mesh.name = 'driver-' + part
    occupant.add(mesh)
  }
  for (const side of ['L', 'R']) {
    const arm = occupant.getObjectByName('driver-arm' + side)
    const hand = occupant.getObjectByName('driver-forearm' + side)
    arm.attach(hand)
    arm.rotation.x = 1.02
    hand.rotation.x = 0.76
    hand.rotation.y = side === 'L' ? -0.24 : 0.24
  }
  body.add(occupant)
  return occupant
}
const grab = (o, name) => o.getObjectByName(name)
export function makeCar(scene, model, x, z, yaw, id = 0) {
  const obj = assets[model].clone(),
    body = grab(obj, 'body')
  annotate(body.geometry)
  repaint(model, body, id)
  body.material = bodyPaint
  let driver
  if (model === 'hero') {
    finishFastback(obj, 'hero')
    driver = seatedDriver(body)
    obj.traverse((o) => {
      if (!o.isMesh) return
      o.layers.set(3)
      o.layers.enable(5)
      o.castShadow = false
    })
    const caster = grab(assets['vehicles-low'], 'hero').clone()
    caster.layers.set(4)
    caster.castShadow = true
    caster.receiveShadow = false
    obj.add(caster)
  }
  const wheels = ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'].map((k) => grab(obj, k))
  const red = grab(obj, 'lightRed'),
    blue = grab(obj, 'lightBlue')
  if (red) {
    red.material = red.material.clone()
    blue.material = blue.material.clone()
  }
  const lens = lenses[model] || lenses.sedan
  const halfLength = lens[0],
    transit = model === 'bus' || model === 'streetcar'
  const shadow = contact(transit ? 2.48 : 2, halfLength * 2)
  const car = {
    obj,
    model,
    waymo: model === 'ipace' || model === 'ojai',
    paintIndex: id,
    body,
    wheels,
    driver,
    glazing: grab(obj, 'glazing'),
    shadow,
    red,
    blue,
    brakeLamp: grab(obj, 'brake'),
    mode: 'park',
    halfLength,
    transit,
    lens,
    radius: wheels[0].position.y,
    suspension: 0,
    previousV: 0,
    indicator: 0,
  }
  obj.add(shadow)
  scene.add(obj)
  reset(car, x, z, yaw)
  return car
}
export function drawCar(c, dt, t) {
  const { obj, wheels, red, blue, brakeLamp, body } = c
  obj.position.set(c.x, c.y + 0.009, c.z)
  obj.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ')
  for (let i = 0; i < 4; i++) {
    const w = wheels[i]
    w.rotation.order = 'YXZ'
    w.rotation.x -= (c.v * dt) / c.radius
    w.rotation.y = i < 2 && c.model !== 'streetcar' ? c.steer * 0.43 : 0
  }
  const accel = (c.v - c.previousV) / Math.max(0.004, dt)
  c.previousV = c.v
  c.suspension = damping(c.suspension, clamp(accel, -18, 14) * 0.0013, 8, dt)
  body.rotation.x = c.suspension
  if (c.custom) body.position.y = body.rotation.z = 0
  if (brakeLamp) {
    c.driver.visible = c.mode === 'controlled'
    c.glazing.rotation.x = brakeLamp.rotation.x = c.suspension
    heroLamps.value.set(c.mode === 'park' ? 0 : 1, c.brake ? 1 : 0, c.v < -0.25 ? 1 : 0)
  }
  c.shadow.position.y = 0.034 - c.air
  if (red) {
    const on = c.mode === 'police' || c.siren
    const phase = Math.sin(t * 20)
    red.material.emissive.setHex(on && phase > 0 ? 0xff1319 : 0x200000)
    blue.material.emissive.setHex(on && phase < 0 ? 0x136eff : 0x000032)
    red.material.emissiveIntensity = blue.material.emissiveIntensity = on ? 2 : 0
  }
}
export function person(scene, type) {
  const obj = assets[type].clone(),
    shadow = contact(0.9, type === 'cyclist' ? 1.85 : 0.95),
    player = type === 'player'
  obj.add(shadow)
  scene.add(obj)
  if (type === 'cyclist') {
    const frame = grab(obj, 'frame')
    const legs = ['L', 'R'].map((end) => ({
      upper: grab(obj, 'thigh' + end),
      lower: grab(obj, 'calf' + end),
      foot: grab(obj, 'shoe' + end),
    }))
    return {
      obj,
      body: frame,
      type,
      shadow,
      legs,
      bike: true,
      yaw: 0,
      phase: visualRandom() * 6,
      front: grab(obj, 'wheelF'),
      back: grab(obj, 'wheelR'),
      v: 0,
      air: 0,
    }
  }
  const body = grab(obj, 'body')
  const limbs = ['legL', 'legR', 'armL', 'armR'].map((n) => grab(obj, n))
  const joints = ['shinL', 'shinR', 'forearmL', 'forearmR'].map((n) => grab(obj, n))
  for (let i = 0; i < 4; i++) limbs[i].attach(joints[i])
  const torso = new T.Group()
  torso.position.y = 0.96
  obj.add(torso)
  for (const part of [body, limbs[2], limbs[3]]) torso.attach(part)
  if (player) {
    // Attach each shadow part directly to its animated counterpart.
    const template = assets['player-low']
    for (const part of [body, ...limbs, ...joints]) {
      part.layers.set(3)
      part.layers.enable(5)
      part.castShadow = false
      const low = grab(template, part.name)
      const caster = new T.Mesh(low.geometry, low.material)
      caster.layers.set(4)
      caster.castShadow = true
      part.add(caster)
    }
  }
  const scale = player ? 1 : 0.89 + visualRandom() * 0.156
  obj.scale.set(scale * (player ? 1 : 0.87 + visualRandom() * 0.34), scale, scale)
  const phase = visualRandom() * 6
  return {
    obj,
    limbs,
    joints,
    body,
    torso,
    type,
    shadow,
    scale,
    phase,
    clock: visualRandom() * 10,
    stance: phase > 3 ? 1 : -1,
    air: 0,
    yaw: 0,
    v: 0,
    vy: 0,
  }
}
// Two-link inverse kinematics keeps both feet locked to the cranks.
function drawCyclist(p, dt) {
  const { obj, front, back, legs } = p
  obj.position.set(p.x, p.y + 0.015, p.z)
  obj.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ')
  p.phase += (p.v * dt) / 0.965
  front.rotation.x = back.rotation.x = front.rotation.x - (p.v * dt) / 0.337
  for (let i = 0; i < 2; i++) {
    const { upper, lower, foot } = legs[i],
      angle = p.phase + i * Math.PI
    foot.position.z = 0.039 - 0.155 * Math.sin(angle)
    foot.position.y = 0.437 + 0.155 * Math.cos(angle)
    const drop = upper.position.y - foot.position.y,
      forward = upper.position.z - foot.position.z
    const a = Math.atan2(forward, drop),
      bend = Math.acos(clamp(Math.hypot(drop, forward) / 0.862, 0, 1))
    upper.rotation.x = a + bend
    lower.position.set(
      upper.position.x,
      upper.position.y - 0.431 * Math.cos(a + bend),
      upper.position.z - 0.431 * Math.sin(a + bend),
    )
    lower.rotation.x = a - bend
  }
}
export function drawPerson(p, dt, umbrella = false) {
  if (p.bike) return drawCyclist(p, dt)
  const { obj, limbs, joints, torso } = p,
    speed = Math.abs(p.v)
  p.clock += dt
  const stride = clamp(speed / 1.38, 0, 1),
    running = clamp((speed - 2.6) / 3.75, 0, 1)
  p.phase += dt * Math.min(15, (speed * 4.2) / (p.scale * (1 + speed * 0.146)))
  const wave = Math.sin(p.phase),
    swing = wave * stride * (0.393 + running * 0.336)
  const carry = p.type === 'ped8',
    leap = p.air > 0.1
  const flex = 0.081 + running * 0.42,
    lift = stride * (0.52 + running * 0.57)
  // The relaxed leg is staggered and the weight sits over the opposite hip.
  // The offsets fade into the gait as the first foot leaves the ground.
  const idle = leap ? 0 : 1 - stride,
    breath = Math.sin(p.clock * 1.76),
    balance = idle * p.stance,
    shift = Math.sin(p.clock * 0.91)
  const knee = (side) => flex * stride + lift * Math.max(0, side * Math.cos(p.phase))
  for (let i = 0; i < 2; i++) {
    const side = i ? -1 : 1,
      leg = swing * side,
      bend = knee(side)
    const rest = side === p.stance
    limbs[i].rotation.x = leap ? 0.36 + 0.42 * side : leg + 0.49 * bend + idle * (rest ? 0.136 : -0.046)
    limbs[i].rotation.y = side * idle * (rest ? 0.145 : 0.066)
    limbs[i].rotation.z = -side * idle * (rest ? 0.044 : 0.022)
    joints[i].rotation.x = leap ? -(0.68 + 0.21 * side) : -bend - idle * (rest ? 0.104 : 0.041)
    const holding = carry && i === 1
    limbs[i + 2].rotation.x = holding
      ? -0.12
      : leap
        ? -0.66 * side
        : -leg * 0.9 - 0.23 * running - idle * ((rest ? 0.049 : 0.116) + 0.019 * breath * side)
    limbs[i + 2].rotation.z =
      side * (leap ? -0.34 : -0.041 * stride - idle * ((rest ? 0.057 : 0.081) + 0.015 * shift))
    joints[i + 2].rotation.x = holding
      ? 0.085
      : 0.061 + idle * (rest ? 0.13 : 0.022) + stride * 0.18 + 0.89 * running + (leap ? 0.36 : 0)
  }
  if (umbrella) {
    // Hold the left elbow close and keep the hand in front of the shoulder.
    limbs[2].rotation.x = 0.19 + 0.039 * wave
    limbs[2].rotation.z = 0.043
    joints[2].rotation.x = 1.88 + 0.027 * breath
  }
  const bob = leap ? 0 : stride * (0.013 + 0.054 * wave * wave) + idle * 0.007
  obj.position.set(p.x, p.y - p.scale * bob, p.z)
  obj.rotation.y = p.yaw
  torso.position.x = balance * (0.019 + 0.004 * shift)
  torso.position.y = 0.96 + 0.005 * idle * breath
  torso.rotation.set(
    -0.048 * stride - 0.124 * running + idle * (0.023 + 0.009 * breath),
    -swing * 0.23 + balance * (0.062 + 0.022 * shift),
    0.034 * Math.cos(p.phase) * stride + balance * (0.023 + 0.009 * shift),
  )
  p.shadow.position.y = 0.043 - p.air / p.scale + bob
}

// Layer 3 is reserved for close inspection by the game and mirrors. Layer 4
// is seen by the sun's shadow camera only. Long shots and reflections share
// ordinary layer 0. The caster and both levels of detail use the same pivots.
function actorBatch(scene, name, capacity, vertices, indices, material, layer) {
  const mesh = new T.BatchedMesh(capacity, vertices, indices, material)
  mesh.name = name
  mesh.layers.set(layer)
  if (layer === 3) mesh.layers.enable(5)
  mesh.sortObjects = false
  mesh.frustumCulled = false
  mesh.castShadow = layer === 4
  mesh.receiveShadow = layer === 3
  scene.add(mesh)
  const sources = new Map()
  function add(geometry) {
    if (!sources.has(geometry)) sources.set(geometry, mesh.addGeometry(geometry))
    const id = mesh.addInstance(sources.get(geometry))
    mesh.setVisibleAt(id, false)
    return id
  }
  return { mesh, add }
}

function batch(scene, vehicles) {
  const name = vehicles ? 'Motor traffic' : 'Street life'
  const material = vehicles
    ? bodyPaint
    : new T.MeshLambertMaterial({
        vertexColors: true,
        map: assets.player.getObjectByName('body').material.map ?? null,
      })
  const cars = groupSizes.moving + groupSizes.park + groupSizes.bus + groupSizes.rail
  const near = vehicles
    ? actorBatch(scene, name, cars * 15, 178000, 502000, material, 3)
    : actorBatch(scene, name, 960 + 9 * extraWalkers, 185000, 560000, material, 3)
  const capacity = vehicles ? cars : 960 + 9 * extraWalkers
  const distant = actorBatch(scene, name + ' distant', capacity, 26000, 82000, material, 0)
  const casters = actorBatch(scene, name + ' shadows', capacity, 24576, 80000, material, 4)
  const state = new T.Vector4()
  const hydraulics = vehicles && northHydraulics(scene, assets, near, distant, annotate)
  function attach(actor) {
    actor.parts = []
    actor.obj.visible = false
    actor.obj.traverse((o) => {
      if (!o.isMesh || o === actor.shadow) return
      if (vehicles) annotate(o.geometry)
      const id = near.add(o.geometry)
      // Only the close-up traffic mesh has independent wheels. Distant
      // vehicles carry all four in the single rigid body.
      if (vehicles && o !== actor.body) {
        actor.parts.push({ id, o })
        return
      }
      let proxy
      if (vehicles) {
        const body = grab(assets[actor.waymo ? 'waymo-low' : 'vehicles-low'], actor.model).clone()
        annotate(body.geometry)
        repaint(actor.model, body, actor.paintIndex)
        proxy = body.geometry
      } else proxy = grab(assets[actor.type + '-low'], o.name).geometry
      actor.parts.push({ id, o, low: distant.add(proxy), shadow: casters.add(proxy) })
    })
    actor.lod = 0
  }
  function update(actor, visible, d2) {
    // Hysteresis keeps an actor on its current mesh when the camera
    // oscillates by a metre or two near the changeover point.
    const range = vehicles ? (actor.transit ? 78 : 54) : 35
    const threshold = range + (actor.lod === 1 ? 3 : 0)
    const level = !visible ? 0 : d2 < threshold * threshold ? 1 : 2
    const shadow = visible && d2 < (vehicles ? 66 * 66 : 45 * 45)
    if (level !== actor.lod || shadow !== actor.casts) {
      for (const part of actor.parts) {
        near.mesh.setVisibleAt(part.id, level === 1)
        if (part.low === undefined) continue
        distant.mesh.setVisibleAt(part.low, level === 2)
        casters.mesh.setVisibleAt(part.shadow, shadow)
      }
      actor.lod = level
      actor.casts = shadow
    }
    if (!visible) return
    actor.obj.updateMatrixWorld(true)
    for (const part of actor.parts) {
      const { id, o, low } = part
      if (level === 1) near.mesh.setMatrixAt(id, o.matrixWorld)
      if (low === undefined) continue
      if (level === 2) distant.mesh.setMatrixAt(low, o.matrixWorld)
      if (shadow) casters.mesh.setMatrixAt(part.shadow, o.matrixWorld)
      if (vehicles) {
        const mesh = level === 1 ? near.mesh : distant.mesh
        mesh.setColorAt(
          level === 1 ? id : low,
          state.set(
            actor.mode === 'park' && !(actor.custom && actor.bass) ? 0 : 1,
            actor.brake ? 1 : 0,
            actor.mode === 'traffic' ? actor.indicator : 0,
            actor.custom ? actor.lacquer + actor.bass * 0.5 : 0,
          ),
        )
      }
    }
  }
  return { attach, update, hydraulics }
}

function contactBatch(scene) {
  const mesh = new T.InstancedMesh(
    assets.contact.geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
      varying vec2 local;
      varying float vehicle;
      void main(){
        local=position.xz;
        vehicle=step(2.,length(instanceMatrix[0].xyz));
        gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
      }`,
      fragmentShader: contactShader,
    }),
    400,
  )
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.name = 'Tire and foot contact'
  scene.add(mesh)
  return mesh
}

function lightSprites(scene) {
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(640 * 3), 3)
  const light = new T.BufferAttribute(new Float32Array(640 * 4), 4)
  geometry.setAttribute('position', position)
  geometry.setAttribute('halo', light)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec4 halo;
      varying vec3 tint;
      void main(){
        tint=halo.rgb;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        gl_PointSize=clamp(halo.w*820./max(.01,gl_Position.w),3.,172.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main() {
        vec2 q=gl_PointCoord-.5;
        float d=dot(q,q);
        float falloff=.43*exp(-d*26.)+.64*exp(-d*350.);
        gl_FragColor=vec4(tint,falloff);
      }`,
  })
  const group = new T.Points(geometry, material)
  group.frustumCulled = false
  group.name = 'Headlamp and tail glow'
  scene.add(group)
  let n = 0
  const point = new T.Vector3(),
    color = new T.Color()
  function lamp(obj, x, y, z, rgb, strength, size) {
    if (n >= position.count || strength <= 0.005) return
    point.set(x, y, z).applyMatrix4(obj.matrixWorld)
    position.setXYZ(n, point.x, point.y, point.z)
    color.setHex(rgb).multiplyScalar(strength)
    light.setXYZW(n++, color.r, color.g, color.b, size)
  }
  function emit(c, t) {
    if (c.mode === 'park' && !(c.custom && c.bass)) return
    const [front, x, y, rear, rx, ry] = c.lens
    const warm = Math.max(lighting.value * 0.55, wetness.value * 0.52)
    for (const sign of x ? [-1, 1] : [1]) {
      if (c.custom && c.lod === 1) {
        for (const offset of [0.546, 0.794])
          lamp(c.body, sign * offset, 0.697, -2.55, 0xffe3ab, warm * 0.81, 1.17)
        for (const offset of [0.438, 0.628, 0.818])
          lamp(c.body, sign * offset, 0.697, 2.55, 0xff3120, c.brake ? 1.04 : warm * 0.48, 0.81)
        continue
      }
      lamp(c.obj, sign * x, y, -front - 0.04, 0xffe3ab, warm, 1.42)
      if (c.model === 'hero') {
        for (const dx of [-0.123, 0.123])
          lamp(
            c.obj,
            sign * (rx + dx),
            ry,
            rear + 0.045,
            0xff321e,
            c.brake ? 1.32 : warm * 0.46,
            c.brake ? 1.19 : 0.93,
          )
      } else
        lamp(c.obj, sign * rx, ry, rear + 0.045, 0xff3120, c.brake ? 1.6 : warm * 0.69, c.brake ? 1.56 : 1.04)
    }
    if (c.red && (c.mode === 'police' || c.siren)) {
      const red = Math.sin(t * 20) > 0
      lamp(c.obj, red ? -0.41 : 0.41, 1.711, 0.155, red ? 0xff142a : 0x237dff, 2.18, 3.32)
    }
  }
  function finish() {
    geometry.setDrawRange(0, n)
    position.needsUpdate = light.needsUpdate = true
    n = 0
  }
  return { emit, finish }
}

// Track the hand after applying the pedestrian rig. Decouple the shaft
// orientation from the wrist so the umbrella stays upright at every stride.
function umbrellas(scene) {
  const mesh = new T.InstancedMesh(
    assets.ctstreet.getObjectByName('Umbrella').geometry,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    groupSizes.ped + extraWalkers,
  )
  mesh.name = 'Rain umbrellas'
  mesh.layers.set(3)
  mesh.layers.enable(5)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  const colors = [0xc83232, 0x216854, 0xffbf34, 0x34549a, 0x343342, 0xc95667, 0xcf3321, 0x487c95].map(
    (x) => new T.Color(x),
  )
  const handle = new T.Object3D()
  function hold(ped) {
    handle.position.set(0.011, -0.308, -0.06).applyMatrix4(ped.joints[2].matrixWorld)
    handle.rotation.set(0.16 + 0.035 * Math.cos(ped.phase), ped.yaw, -0.123, 'YXZ')
    handle.scale.setScalar(ped.scale)
    handle.updateMatrix()
    mesh.setMatrixAt(mesh.count, handle.matrix)
    mesh.setColorAt(mesh.count++, colors[ped.id % colors.length])
  }
  return { mesh, hold }
}

export function actorRenderer(scene) {
  const traffic = batch(scene, true),
    walkers = batch(scene, false)
  const contact = contactBatch(scene),
    glow = lightSprites(scene)
  const rain = umbrellas(scene)
  // Keep the number of dynamic lights constant to avoid shader recompilation at dusk.
  const beams = [-1, 1].map((side) => {
    const lamp = new T.SpotLight(0xffebb9, 0, 48, 0.375, 0.77, 1.42)
    lamp.name = side < 0 ? 'Left headlamp' : 'Right headlamp'
    scene.add(lamp, lamp.target)
    return lamp
  })
  function draw(g, dt, t, cars, crowd, patrol, eye) {
    // Photo mode normally stops the world clock. A moving camera can still
    // follow live traffic when the simulation is stepped for a recording.
    const still = g.photo && t === vehicleTime.value
    vehicleTime.value = t
    movingLights(g, cars, patrol)
    lighting.value = damping(lighting.value, Number(g.profile.night) || 0, 4, dt)
    if (still) dt = 0
    const inCab = g.cockpit && (!g.photo || g.lens.distance < 2.8)
    contact.count = 0
    traffic.hydraulics.floor.count = 0
    for (const c of cars) {
      const d2 = (c.x - eye.x) ** 2 + (c.z - eye.z) ** 2
      const visible = c.active !== false && d2 < 245 * 245 && !(inCab && c === g.p)
      if (visible || (inCab && c === g.p)) drawCar(c, dt, t)
      if (c.parts) {
        if (visible && c.model === 'sedan' && (c.lowrider || c.stereo || c.custom))
          traffic.hydraulics.pose(
            c,
            t,
            !g.stars && c !== g.car && rush(c, g.profile.night),
            d2,
            g.sound.nightlife,
          )
        traffic.update(c, visible, d2)
        if (c.custom && c.lod === 1) traffic.hydraulics.detail(c, lighting.value)
        if (visible) contact.setMatrixAt(contact.count++, c.shadow.matrixWorld)
      } else {
        c.obj.visible = visible
        if (visible) c.obj.updateMatrixWorld(true)
      }
      if (inCab && c === g.p) c.obj.updateMatrixWorld(true)
      if (visible) glow.emit(c, t)
    }
    traffic.hydraulics.finish()
    for (const c of patrol) {
      drawCar(c, dt, t)
      c.obj.updateMatrixWorld(true)
      glow.emit(c, t)
    }
    glow.finish()
    rain.mesh.count = 0
    const goingOut = g.city.nightlife.walkers
    goingOut.length = 0
    for (const ped of crowd) {
      const d2 = (ped.x - eye.x) ** 2 + (ped.z - eye.z) ** 2
      const visible = ped.active && d2 < 104 * 104
      const local = visible && !ped.bike && !!rush(ped, g.profile.night)
      const dressed = local && ped.type !== 'ped7' && ped.id % 11 !== 9
      const carry =
        visible &&
        !ped.bike &&
        wetness.value > 0.39 &&
        ped.type !== 'ped7' &&
        ped.id % 4 !== 2 &&
        (inChinatown(ped.x, ped.z) || (local && ped.id % 3 === 0))
      if (visible) drawPerson(ped, dt, carry)
      walkers.update(ped, visible && !dressed, d2)
      if (dressed) {
        ped.obj.updateMatrixWorld(true)
        ped.nodes ??= [ped.body, ...ped.limbs, ...ped.joints]
        ped.look = (ped.id * 5 + Math.floor(ped.id / 8)) % 8
        ped.dye = (ped.id * 7 + Math.floor(ped.id / 5)) % 21
        goingOut.push(ped)
      }
      if (carry) rain.hold(ped)
      if (visible) contact.setMatrixAt(contact.count++, ped.shadow.matrixWorld)
    }
    rain.mesh.visible = rain.mesh.count > 0
    if (rain.mesh.visible) rain.mesh.instanceColor.needsUpdate = rain.mesh.instanceMatrix.needsUpdate = true
    contact.instanceMatrix.needsUpdate = true
    const p = g.p
    for (let i = 0; i < 2; i++) {
      const beam = beams[i]
      beam.intensity = g.walking ? 0 : Math.max(0.77 * wetness.value, lighting.value - 0.4) * 74
      if (!beam.intensity) continue
      const [front, x, y] = p.lens
      const side = i ? 1 : -1
      beam.position.set(side * x, y, -front - 0.09).applyMatrix4(p.obj.matrixWorld)
      beam.target.position.set(side * (x + 0.9), -0.37, -front - 16.5).applyMatrix4(p.obj.matrixWorld)
    }
  }
  return { traffic, walkers, draw }
}
