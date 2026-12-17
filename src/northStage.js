// Sidewalk sets, in metres along each shopfront and out towards the curb.
// The three positions in each lineup are keys, alto sax and upright bass.
import * as T from 'three'
import { ground, sidewalkRise, roadDist, clamp } from './city.js'
import { editsFor } from './homeStore.js'
import { retailSites } from './northDirectory.js'
import { pool } from './streetLights.js'
import { night } from './surfaces.js'
import { jazz } from './northRecords.js'

const lineup = [
  // shop key, displacement along facade, track, costumes
  [54, 5.9, 0, [0, 5, 7]],
  // The Grant sidewalk is very narrow. Use the club's Fresno St wall.
  ['100839/-171/0', 3.21, 1, [3, 0, 5]],
  [152, 0, 0, [5, 2, 3]],
  [121, 0.63, 1, [4, 7, 2]],
  ['113353/-81/0', -0.45, 0, [3, 0, 1]],
  [38, 1.2, 1, [1, 6, 5]],
  [70, 0, 2, [5, 4, 7]],
  [96, -0.4, 2, [6, 1, 3]],
  ['69913/99/0', 0.16, 2, [7, 5, 4]],
  [67, -2.47, 1, [2, 3, 6]],
]
const tempos = jazz.map((song) => song.bpm)
const tau = Math.PI * 2

function fixtures(lots) {
  const sites = retailSites(lots)
  const stages = []
  for (const [slot, offset, track, looks] of lineup) {
    const site = sites.find((s) => s.slot === slot)
    if (!site) continue
    const { nx, nz, name } = site
    const wallX = site.x + offset * nz
    const wallZ = site.z - offset * nx
    const narrow = name === 'The Saloon'
    const width = narrow ? 3.6 : 4.2
    const depth = narrow ? 0.97 : 1.26
    const front = 0.28 + depth
    const clearance = roadDist(wallX, wallZ) - front
    const x = wallX + (front - depth / 2) * nx
    const z = wallZ + (front - depth / 2) * nz
    // Keep all four deck corners above the sidewalk on Grant and Broadway.
    let y = ground(x, z) + sidewalkRise(x, z) + 0.19
    for (const a of [-width / 2, width / 2]) {
      for (const b of [-depth / 2, depth / 2]) {
        const u = x + a * nz + b * nx
        const v = z - a * nx + b * nz
        y = Math.max(y, ground(u, v) + sidewalkRise(u, v) + 0.126)
      }
    }
    const yaw = Math.atan2(nx, nz)
    const stage = { x, y, z, nx, nz, yaw, width, depth, clearance, site, track, name, looks, active: true }
    lots.collider(x, z, width, depth, yaw, site.b, stage)
    stages.push(stage)
  }
  return stages
}

// All bands share two draw batches. Each instance carries its stage origin
// and bearing so the lights stay fixed above the deck as the musicians move.
function footlights(clock, textile) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, map: textile })
  mat.customProgramCacheKey = () => (textile ? 'North Beach performers' : 'North Beach backline')
  mat.onBeforeCompile = (s) => {
    s.uniforms.stageClock = clock
    s.uniforms.stageDark = night
    s.uniforms.stageTempos = { value: tempos }
    const common = /* glsl */ `
      varying vec3 stagePoint, leftGel, rightGel;
      varying vec2 facing, floorPoint;
      varying float coating, beat;
    `
    s.vertexShader =
      common +
      (textile ? 'attribute float _dye;\n' : 'attribute float _finish;\n') +
      'uniform float stageClock, stageTempos[3];\n' +
      s.vertexShader
        .replace(
          '#include <color_vertex>',
          `
        vColor=color;
        coating=${textile ? '0.' : '_finish'};
      `,
        )
        .replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        vec4 origin=getBatchingColor(getIndirectIndex(gl_DrawID));
        float track=floor(origin.w*.1+.5);
        float yaw=origin.w-10.*track;
        facing=vec2(sin(yaw), cos(yaw));
        vec3 delta=(batchingMatrix*vec4(position,1.)).xyz-origin.xyz;
        stagePoint=vec3(dot(delta.xz,vec2(facing.y,-facing.x)),delta.y,dot(delta.xz,facing));
        floorPoint=position.xz;
        beat=stageClock*stageTempos[int(track)]*.104719755;
        leftGel=track==0.?vec3(1.,.037,.23):track==1.?vec3(.24,.085,1.):vec3(1.,.193,.043);
        rightGel=track==0.?vec3(.055,.37,1.):track==1.?vec3(.007,.75,1.):vec3(.041,.78,.53);
        float venue=fract(origin.x*.089);
        if(venue<.37){
          vec3 store=leftGel;
          leftGel=rightGel;
          rightGel=store;
        }
        ${
          textile
            ? `
          if(_dye>.5&&venue>.43&&venue<.68){
            vColor.rgb=mix(vColor.rgb,color.gbr*vec3(.85,1.,.91),.93);
          }
        `
            : ''
        }
      `,
        )
    s.fragmentShader =
      common +
      'uniform float stageDark;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 wn=normal*mat3(viewMatrix);
        vec3 n=vec3(dot(wn.xz,vec2(facing.y,-facing.x)),wn.y,dot(wn.xz,facing));
        vec3 eye=normalize(vViewPosition)*mat3(viewMatrix);
        vec3 v=vec3(dot(eye.xz,vec2(facing.y,-facing.x)),eye.y,dot(eye.xz,facing));
        vec3 p=stagePoint;
        float power=mix(.48,1.,stageDark);
        float pulse=.5+.5*cos(beat);
        float sweep=sin(beat*.125);
        vec3 key=normalize(vec3(-.41*sweep,2.36,1.48)-p);
        vec3 a=normalize(vec3(-1.84,1.99,-.32)-p);
        vec3 b=normalize(vec3(1.84,1.99,-.32)-p);
        vec3 pink=leftGel*(1.46+.54*sweep);
        vec3 blue=rightGel*(1.47-.57*sweep);
        vec3 warm=vec3(1.,.723,.46)*(.97+.165*pulse);
        vec3 sides=pink*max(dot(n,a),0.)+blue*max(dot(n,b),0.);
        float edge=pow(1.-clamp(dot(v,n),0.,1.),3.);
        vec3 paint=diffuseColor.rgb;
        vec3 light=sides*.83+warm*max(0.,dot(n,key));
        // The canopy cuts street light but preserves light from the sides.
        outgoingLight*=.61;
        diffuseColor.rgb*=.46;
        outgoingLight+=power*(paint*light+edge*sides*.255);
        if(coating==1.){
          vec3 refl=reflect(-v,n);
          vec3 glint=warm*pow(max(0.,dot(key,refl)),10.)*3.
            +pink*pow(max(0.,dot(a,refl)),12.)+blue*pow(max(0.,dot(b,refl)),12.);
          outgoingLight+=paint*(glint+vec3(.21)*edge);
        }else if(coating>=2.&&coating<=4.){
          vec3 glow=coating==2.?paint*2.8:coating==3.?pink:blue;
          outgoingLight=power*glow*(2.17+.6*pulse);
        }else if(coating==5.){
          float folds=.32+.68*pow(max(n.z,0.),2.);
          float u=p.x+.39*sweep;
          vec3 wash=mix(pink,blue,smoothstep(-1.2,1.2,u));
          float r=abs(u)-1.03+.28*p.y;
          float cone=exp(-12.*r*r);
          outgoingLight=(paint*.29+wash*(.076+.174*cone))*folds*power;
        }else if(coating==6.){
          // Soft contact under shoe pairs, amp cabinets and the piano.
          vec2 d=vec2(abs(floorPoint.x),floorPoint.y);
          vec2 soles=d.x<.56?d:vec2(abs(d.x-1.11),d.y+.148);
          float feet=length(vec2((abs(soles.x)-.136)*1.4,soles.y-.036));
          float shoeShadow=1.-smoothstep(.032,.238,feet);
          float penumbra=1.-smoothstep(.104,.522,length(soles));
          float ampShadow=1.-smoothstep(.095,.348,length(d-vec2(1.84,.17)));
          float dim=(1.-.75*shoeShadow)*(1.-.79*ampShadow)*(1.-.54*penumbra);
          vec3 wash=mix(pink,blue,smoothstep(-1.4,1.4,p.x+.46*sweep));
          outgoingLight=dim*(.49*outgoingLight+.084*wash);
          diffuseColor.rgb*=dim;
        }
        #include <opaque_fragment>
      `,
      )
  }
  return mat
}

function group(parent, x, y, z, yaw = 0) {
  const obj = new T.Group()
  obj.position.set(x, y, z)
  obj.rotation.y = yaw
  parent.add(obj)
  return obj
}

const across = new T.Vector3()
const pole = new T.Vector3()
const elbow = new T.Vector3()
const goal = new T.Vector3()
const axis = new T.Vector3()
const inverse = new T.Matrix4()

// Solve a two-bone chain in torso space. The hand is part of the forearm
// mesh, so measure the second segment to the curled fingers, past the wrist.
function reach({ arm, forearm, upper, lower, side }, x, y, z, roll = 0) {
  goal.set(x, y, z).applyMatrix4(inverse)
  across.subVectors(goal, arm.position)
  const len = clamp(across.length(), 0.12, upper.length() + lower.length() - 0.0001)
  across.normalize()
  const d = (upper.lengthSq() - lower.lengthSq() + len * len) / (2 * len)
  const bend = Math.sqrt(Math.max(0, upper.lengthSq() - d * d))
  pole.set(0.61 * side, -1, 0.44)
  pole.addScaledVector(across, -pole.dot(across)).normalize()
  elbow.copy(arm.position).addScaledVector(across, d).addScaledVector(pole, bend)
  arm.quaternion.setFromUnitVectors(
    axis.copy(upper).normalize(),
    pole.subVectors(elbow, arm.position).normalize(),
  )
  forearm.position.copy(elbow)
  forearm.quaternion.setFromUnitVectors(
    axis.copy(lower).normalize(),
    pole.subVectors(goal, elbow).normalize(),
  )
  if (roll) forearm.rotateOnAxis(axis, roll * side)
}

function performer(assets, model, style, kind, x, z, yaw, scale) {
  const position = group(model, x, 0, z, yaw)
  position.scale.setScalar(scale)
  // Bind poses look down -Z. Instruments and the stage face +Z.
  const feet = group(position, 0, 0, 0, Math.PI)
  const chest = group(feet, 0, 0.902, 0)
  const part = (name) => assets.nightwear.getObjectByName('look' + style + '_' + name).clone()
  const body = part('body')
  body.position.y -= chest.position.y
  chest.add(body)
  const arms = [],
    legs = []
  for (const side of [-1, 1]) {
    const suffix = side < 0 ? 'L' : 'R'
    const leg = part('leg' + suffix)
    const shin = part('shin' + suffix)
    shin.position.sub(leg.position)
    leg.add(shin)
    leg.rotation.set(0, -0.108 * side, 0.066 * side)
    shin.rotation.z = -0.064 * side
    feet.add(leg)
    legs.push({ leg, shin, side })
    const arm = part('arm' + suffix)
    const forearm = part('forearm' + suffix)
    const upper = forearm.position.clone().sub(arm.position)
    const lower = new T.Vector3(-0.017 * side, kind === 'Keys' ? -0.397 : -0.371, -0.061)
    arm.position.y -= chest.position.y
    chest.add(arm, forearm)
    arms.push({ arm, forearm, upper, lower, side })
  }
  const prop = assets.northstage.getObjectByName(kind).clone()
  if (kind === 'Horn') {
    prop.position.set(0, 0.655, -0.139)
    chest.add(prop)
    const mic = assets.northstage.getObjectByName('Mic').clone()
    mic.position.set(0.315, 0, 0.382)
    position.add(mic)
  } else {
    prop.position.set(kind === 'Bass' ? 0.117 : 0, 0, kind === 'Bass' ? 0.281 : 0.433)
    position.add(prop)
  }
  const phase = style * 2.71
  const [left, right] = arms
  return (beat, bar) => {
    const nod = Math.sin(beat - 0.12 * style)
    const slow = Math.sin(bar + phase)
    const sway = Math.sin(beat * 0.5 + phase)
    const lean = kind === 'Keys' ? -0.181 : kind === 'Bass' ? -0.098 : 0.016
    const bend = 0.152 + 0.076 * nod
    const bounce = 0.44 * bend * bend
    feet.position.y = 0.003 - bounce
    for (const { leg, shin, side } of legs) {
      leg.rotation.x = bend + 0.059 * side
      shin.rotation.x = -bend * 2
    }
    chest.rotation.set(lean + nod * 0.054, slow * 0.151, sway * 0.088, 'YXZ')
    if (kind === 'Horn') {
      prop.rotation.set(-0.063 + 0.16 * slow, Math.PI + sway * 0.24, -0.181 + nod * 0.075, 'YXZ')
    } else if (kind === 'Bass') {
      prop.rotation.set(-0.036, -0.175, -0.098 + 0.031 * sway)
    }
    chest.updateWorldMatrix(true, false)
    prop.updateWorldMatrix(false, false)
    inverse.copy(chest.matrixWorld).invert().multiply(prop.matrixWorld)
    if (kind === 'Horn') {
      reach(left, 0.048, -0.158 + 0.011 * nod, 0.192)
      reach(right, -0.043, -0.356 + 0.01 * sway, 0.235)
    } else if (kind === 'Bass') {
      const h = 1.373 + 0.12 * slow + 0.045 * nod
      reach(left, 0.035, h, 0.119 - 0.13 * (h - 1.37))
      reach(right, -0.035 + 0.037 * nod, 1.024 + 0.033 * sway, 0.174 + 0.007 * nod)
    } else {
      const tap = Math.sin(2 * beat + phase)
      reach(left, 0.174 + 0.093 * sway, 0.952 + 0.024 * nod, -0.092 + 0.011 * tap, -1.29)
      reach(right, -0.162 + 0.101 * slow, 0.952 + 0.024 * tap, -0.089 + 0.019 * sway, -1.29)
    }
  }
}

function band(assets, stage) {
  const { x, y, z, yaw, width, depth, looks, track } = stage
  const root = new T.Group()
  root.position.set(x, y, z)
  root.rotation.y = yaw
  const riser = assets.northstage.getObjectByName('Riser').clone()
  riser.scale.set(width / 4.2, 1, depth / 1.26)
  riser.add(assets.northstage.getObjectByName(['Deco', 'Starlight', 'Loggia'][track]).clone())
  root.add(riser)
  const flip = track === 2 || stage.name === 'Tony Nik’s' ? -1 : 1
  for (const side of [-1, 1]) {
    const amp = assets.northstage.getObjectByName('Amp').clone()
    amp.position.set((width / 2 - 0.24) * side, 0, side === -flip && width < 4 ? -0.12 : depth * 0.16)
    amp.rotation.y = 0.15 * side
    if (side === -flip && [54, 152, 38, 96, 67].includes(stage.site.slot)) {
      const live = assets.northstage.getObjectByName('Live').clone()
      live.position.y = 0.65
      live.rotation.y = side * 0.24
      amp.add(live)
    }
    root.add(amp)
  }
  const players = [
    performer(assets, root, looks[0], 'Keys', -width * 0.264 * flip, -0.199, 0.149 * flip, 0.964),
    performer(assets, root, looks[1], 'Horn', 0, -0.104, -0.095 * flip, 0.991),
    performer(assets, root, looks[2], 'Bass', width * 0.253 * flip, -0.152, -0.15 * flip, 1.014),
  ]
  function play(time) {
    const beat = (time * tempos[track] * tau) / 60
    const bar = beat / (track === 1 ? 6 : 4)
    for (const animate of players) animate(beat, bar)
    root.updateMatrixWorld(true)
  }
  return { root, stage, play, parts: [], last: -Infinity }
}

function batch(scene, assets, bands, clock, clothes) {
  const geometryIds = new Map()
  const instances = []
  let vertices = 0,
    indices = 0
  function register(geometry) {
    if (geometryIds.has(geometry)) return
    geometryIds.set(geometry, null)
    vertices += geometry.attributes.position.count
    indices += geometry.index.count
  }
  for (const band of bands) {
    band.root.traverse((obj) => {
      if (!obj.isMesh || obj.name.startsWith('look') !== clothes) return
      register(obj.geometry)
      const low = clothes ? assets['nightwear-low'].getObjectByName(obj.name).geometry : obj.geometry
      register(low)
      instances.push({ obj, low, band })
    })
  }
  const map = clothes ? assets.ped1.getObjectByName('body').material.map : null
  const mesh = new T.BatchedMesh(instances.length, vertices, indices, footlights(clock, map))
  mesh.name = clothes ? 'North Beach • house bands' : 'North Beach • live stages'
  mesh.layers.set(3)
  mesh.layers.enable(5)
  mesh.frustumCulled = false
  mesh.sortObjects = false
  mesh.visible = false
  scene.add(mesh)
  for (const geometry of geometryIds.keys()) geometryIds.set(geometry, mesh.addGeometry(geometry))
  for (const { obj, low, band } of instances) {
    const { x, y, z, yaw, track } = band.stage
    const coarse = geometryIds.get(low)
    const fine = geometryIds.get(obj.geometry)
    const id = mesh.addInstance(coarse)
    mesh.setColorAt(id, new T.Vector4(x, y, z, yaw + 10 * track))
    mesh.setVisibleAt(id, false)
    band.parts.push({ obj, id, mesh, fine, coarse })
  }
  return mesh
}

export function northStages(scene, assets, lots) {
  const stages = fixtures(lots)
  const clock = { value: 0 }
  let bands, gear, players
  function update(p, time, rebuild) {
    let count = 0
    for (const stage of stages) {
      const { x, y, z, nx, nz, track } = stage
      const open = !editsFor(stage.site.b)
      stage.active = open && night.value > 0.26
      if (open && rebuild) {
        pool(x + nx * 1.85, z + nz * 1.85, y, 4.88, 0.82, [3, 5, 2][track])
      }
      stage.d2 = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2
      if (stage.active && stage.d2 < 96 ** 2) count++
    }
    if (!bands) {
      if (!count) return
      bands = stages.map((stage) => band(assets, stage))
      gear = batch(scene, assets, bands, clock, false)
      players = batch(scene, assets, bands, clock, true)
    }
    gear.visible = players.visible = count > 0
    clock.value = time
    for (const band of bands) {
      const { active, d2 } = band.stage
      const visible = active && d2 < 96 ** 2
      const near = visible && d2 < (band.near ? 22 : 19) ** 2
      const changed = band.visible !== visible || band.near !== near
      if (changed) {
        for (const { id, mesh, fine, coarse } of band.parts) {
          mesh.setVisibleAt(id, visible)
          if (visible && fine !== coarse) mesh.setGeometryIdAt(id, near ? fine : coarse)
        }
        band.visible = visible
        band.near = near
      }
      if (!visible || (!changed && time >= band.last && time - band.last < (d2 > 37 ** 2 ? 0.11 : 0.001)))
        continue
      band.play(time)
      for (const { id, mesh, obj } of band.parts) mesh.setMatrixAt(id, obj.matrixWorld)
      band.last = time
    }
  }
  return { stages, update }
}
