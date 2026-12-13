import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  seedRandom,
  ground,
  heightAt,
  isPark,
  B,
  LEFT,
  RIGHT,
  NORTH,
  SOUTH,
  bridgeStart,
  bridgeEnd,
  bridgeAngle,
  dist,
} from './city.js'

export const assets = {}
export async function preload(progress) {
  const list =
    'landscape hero architecture architecture-low landmarks sedan van taxi compact police player ped1 ped2 ped3 ped4'.split(
      ' ',
    )
  const loader = new GLTFLoader()
  let ready = 0
  await Promise.all(
    list.map(async (key) => {
      const embedded = document.getElementById('model-' + key)
      let file
      if (embedded) {
        const binary = atob(embedded.textContent)
        embedded.remove()
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
        file = await loader.parseAsync(bytes.buffer, '')
      } else file = await loader.loadAsync('/models/' + key + '.glb')
      assets[key] = file.scene
      file.scene.traverse((o) => {
        if (!o.isMesh) return
        if (key === 'architecture-low') assets['low' + o.name] = o
        o.castShadow = o.receiveShadow = true
        if (['architecture', 'landmarks', 'landscape'].includes(key)) assets[o.name] = o
      })
      progress(++ready / list.length)
    }),
  )
}
const rng = seedRandom(462)
function noiseTexture() {
  const data = Uint8Array.from({ length: 256 * 256 }, () => rng() * 256)
  const tex = new T.DataTexture(data, 256, 256, T.RedFormat)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipMapLinearFilter
  tex.needsUpdate = true
  return tex
}
const noise = noiseTexture()
const clock = { value: 0 }
const evening = { value: 0 }
const noiseGLSL = `
uniform sampler2D tNoise;
uniform float time, dusk;
float n(vec2 uv){return texture2D(tNoise,uv/256.).r;}
float fbm(vec2 p){
  return n(p)*.5+n(p*2.24)*.27+n(p*4.4)*.14+n(p*8.36)*.09;
}`
function shader(vertexShader, fragmentShader) {
  return new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { tNoise: { value: noise }, time: clock, dusk: evening },
    side: T.DoubleSide,
  })
}
function skyAndSea(scene) {
  const sky = new T.Mesh(
    assets.sky.geometry,
    shader(
      `
    varying vec3 vDir;
    void main(){
      vDir=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      gl_Position.z=gl_Position.w;
    }`,
      `
    varying vec3 vDir;
    ${noiseGLSL}
    void main(){
      vec3 dir=normalize(vDir);
      float h=max(0.,dir.y);
      vec2 p=dir.xz/(h+.03)*vec2(1.8,4.)+vec2(time*.034,35.);
      float cloud=smoothstep(.51,.69,fbm(p+fbm(p*.5)*2.5))*smoothstep(.02,.19,h);
      vec3 horizon=mix(vec3(1.,.88,.76),vec3(1.,.54,.33),dusk);
      vec3 top=mix(vec3(.18,.59,.93),vec3(.20,.19,.47),dusk);
      vec3 skyColor=mix(horizon,top,pow(smoothstep(-.04,.48,h),.48));
      float sun=max(0.,dot(dir,normalize(vec3(-.63,.29,-.85))));
      skyColor=mix(skyColor,mix(vec3(1.,.995,.95),vec3(1.,.65,.50),dusk),cloud*.85);
      skyColor+=vec3(1.,.72,.37)*(.24*pow(sun,9.)+.55*pow(sun,120.)+smoothstep(.998,.9983,sun));
      gl_FragColor=vec4(skyColor,1.);
    }`,
    ),
  )
  // Draw only the far background. The cube directions keep the horizon fixed as the camera moves.
  sky.frustumCulled = false
  sky.material.depthWrite = false
  sky.renderOrder = 50
  scene.add(sky)
  const water = new T.Mesh(
    assets.sea.geometry,
    shader(
      `
    varying vec3 w;
    void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
    `,
      `
    varying vec3 w;
    ${noiseGLSL}
    void main(){
      vec2 p=w.xz*vec2(.27,1.8);
      float rip=fbm(p+time*.56)+.23*fbm(p*.28-time*.62);
      vec3 base=mix(vec3(.06,.55,.64),vec3(.14,.20,.39),dusk);
      vec3 sea=base+vec3(.14,.21,.22)*(rip-.27)+.38*smoothstep(.74,.9,rip);
      float mist=smoothstep(120.,1200.,distance(w,cameraPosition));
      sea=mix(sea,mix(vec3(.93,.9,.8),vec3(.94,.59,.49),dusk),mist);
      gl_FragColor=vec4(sea,1.);
    }`,
    ),
  )
  scene.add(water)
}
const sunDay = new T.Color(0xffebca),
  sunEve = new T.Color(0xff965e)
const skyDay = new T.Color(0xe4efff),
  skyEve = new T.Color(0xb2abff)
const fogDay = new T.Color(0xffe9cc),
  fogEve = new T.Color(0xf6a482)
export function environment(scene, renderer) {
  skyAndSea(scene)
  scene.fog = new T.FogExp2(fogDay, 0.00136)
  const sun = new T.DirectionalLight(0xffe7ca, 2.28),
    ambient = new T.HemisphereLight(0xdbefff, 0xe1c5c7, 2.0)
  scene.add(ambient, sun, sun.target)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -84, right: 84, top: 84, bottom: -84, near: 3, far: 410 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.052
  sun.shadow.bias = -0.00018
  sun.shadow.radius = 1.26
  const stone = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  for (const id of ['asphalt', 'markings', 'paving', 'headlands', 'wires']) {
    const o = assets[id]
    o.material = stone
    o.castShadow = id === 'wires'
    if (id === 'asphalt' || id === 'paving') {
      o.material = stone.clone()
      o.material.customProgramCacheKey = () => id
      o.material.onBeforeCompile = (s) => {
        s.uniforms.tNoise = { value: noise }
        s.vertexShader =
          'varying vec3 world;\n' +
          s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n world=position;')
        s.fragmentShader =
          'varying vec3 world;\n' +
          noiseGLSL +
          '\n' +
          s.fragmentShader.replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          vec2 p=world.xz;
          vec2 line=abs(mod(p+42.,84.)-42.);
          float toCenter=min(line.x,line.y);
          float across=max(line.x,line.y);
          float grain=n(p*54.)-.5;
          float patches=n(p*.38)+.5*n(p*1.4)-.75;
          ${
            id === 'asphalt'
              ? `
          float wear=sin(toCenter*4.93)*.5+.5;
          float curb=smoothstep(6.6,8.,toCenter);
          diffuseColor.rgb*=1.+grain*.48+patches*.126-.093*wear*smoothstep(9.,15.,across)-curb*.40;
          `
              : `
          vec2 panel=abs(fract(p/2.)-.5);
          float joint=smoothstep(.487,.50,max(panel.x,panel.y))*(1.-smoothstep(12.,13.,toCenter));
          diffuseColor.rgb*=1.+grain*.26+patches*.116-joint*.23;
          `
          }`,
          )
      }
    }
    scene.add(o)
  }
  return (p, t, night) => {
    clock.value = t
    let v = (evening.value = T.MathUtils.lerp(evening.value, night ? 1 : 0, 0.04))
    ambient.color.lerpColors(skyDay, skyEve, v)
    ambient.intensity = 1.81 - v * 0.52
    sun.color.lerpColors(sunDay, sunEve, v)
    sun.intensity = 2.52 - v * 0.58
    scene.fog.color.lerpColors(fogDay, fogEve, v)
    const x = Math.round(p.x / 10) * 10,
      z = Math.round(p.z / 10) * 10
    const y = Math.round(p.y / 10) * 10
    sun.target.position.set(x, y, z)
    sun.position.set(x - 156, y + 125 - v * 54, z - 59)
  }
}

export function cityscape(scene) {
  const random = seedRandom(675),
    choose = (a) => a[Math.floor(random() * a.length)]
  const items = {},
    walls = new Map()
  const model = new T.Object3D()
  const half = Math.PI / 2
  function add(id, x, z, rotation = 0, scale = 1, y = null, sy = scale, tint = 1) {
    if (
      ['tree', 'cypress', 'palm', 'bentPalm', 'pole', 'lamp'].includes(id) &&
      z >= -344 &&
      z <= 680 &&
      Math.abs(x) < 597
    )
      collider(x, z, 0.44, 0.44)
    model.position.set(x, y ?? heightAt(x, z), z)
    model.rotation.y = rotation
    model.scale.set(scale, sy, scale)
    model.updateMatrix()
    ;(items[id] ??= []).push({ matrix: model.matrix.clone(), x, z, tint })
  }
  function collider(x, z, w, d) {
    const key = Math.floor(x / B) * 100 + Math.floor(z / B)
    if (!walls.has(key)) walls.set(key, [])
    walls.get(key).push({ x, z, w: w / 2, d: d / 2 })
  }
  function tree(x, z, kind) {
    add(kind || choose(['tree', 'tree', 'palm', 'cypress']), x, z, random() * 6, 0.7 + random() * 0.66)
  }
  const centerX = 3
  for (let i = LEFT; i < RIGHT; i++) {
    for (let j = NORTH; j < SOUTH; j++) {
      const x = i * B + 42,
        z = j * B + 42
      const downtown = Math.hypot(i - centerX, j)
      const high = downtown < 2.45 && i > 1 && j > -2
      if (isPark(i, j)) {
        const palace = i === -3 && j === -4,
          windmill = i === -6 && j === 2
        if (palace) {
          add('palace', x, z, 0, 1, ground(x, z))
          collider(x, z, 28, 28)
        } else if (windmill) {
          add('windmill', x, z)
          collider(x, z, 12, 12)
        } else if (i === 2 && j === -2) {
          add('coit', x, z, 0, 1.15)
          collider(x, z, 18, 18)
        }
        for (let k = 0; k < 15; k++) {
          let dx = random() * 52 - 26,
            dz = random() * 52 - 26
          if ((!palace || Math.hypot(dx, dz) > 20) && Math.abs(dx) > 6 && Math.abs(dz) > 6)
            tree(x + dx, z + dz)
        }
        if (!windmill && !palace) add('picnic', x + 19, z - 3)
        for (let k = -1; k <= 1; k += 2) add('bench', x + 12 * k, z + 26)
      } else if (high || ((downtown < 4 || j >= 3) && random() < 0.48)) {
        if (i === 3 && (j === -1 || j === 1)) {
          add(j === -1 ? 'transamerica' : 'salesforce', x, z, 0, 1, ground(x, z) - 0.25)
          collider(x, z, 37, 37)
          for (let k = 0; k < 10; k++) tree(x + (k % 2 ? 26 : -26), z + Math.floor(k / 2) * 11 - 22, 'palm')
        } else {
          for (let a of [-1, 1])
            for (let b of [-1, 1]) {
              let ox = x + 15 * a,
                oz = z + 15 * b
              const tall = high && random() < 0.7
              const name = (tall ? 'Tower' : 'Apartment') + Math.ceil(random() * (tall ? 6 : 4))
              add(
                name,
                ox,
                oz,
                b < 0 ? Math.PI : 0,
                1,
                ground(ox, oz),
                0.82 + random() * 0.35,
                0.91 + random() * 0.18,
              )
              collider(ox, oz, 23, 23)
            }
        }
      } else {
        const shops = j === -4 || j === 2 || i === 1 || i === -3 || j === 6
        let last = ''
        function lot(ox, oz, angle) {
          let type
          do {
            const shop = shops ? random() < 0.65 : random() < 0.12
            type = (shop ? 'Shop' : 'House') + Math.ceil(random() * (shop ? 6 : 8))
          } while (type === last)
          last = type
          const h = ground(ox + Math.sin(angle) * 6, oz + Math.cos(angle) * 6) + 0.12
          add(type, ox, oz, angle, 1, h, 0.94 + random() * 0.17, 0.91 + random() * 0.18)
          collider(ox, oz, Math.abs(angle) === half ? 14 : 11.94, Math.abs(angle) === half ? 11.94 : 14)
        }
        // Alternate the frontage so an avenue has long rows of painted ladies.
        const flip = i === 0 || i === -1 || i % 3 === 0
        for (let side of [-1, 1]) {
          for (let k = -2; k <= 2; k++) {
            if (flip) lot(x + side * 22, z + k * 12, side * half)
            else lot(x + k * 12, z + side * 22, side === 1 ? 0 : Math.PI)
          }
          for (let k of [-1, 1]) {
            if (flip) lot(x + 6 * k, z + side * 22, side === 1 ? 0 : Math.PI)
            else lot(x + 22 * side, z + 6 * k, side * half)
          }
        }
        tree(x, z)
      }
      for (const s of [-1, 1]) {
        const avenue = (i + (s === 1 ? 1 : 0)) % 3 === 0
        for (let m of [-21, 10]) {
          tree(
            x + 32.8 * s,
            z + m + (i === -1 && s === 1 && j === -2 && m === 10 ? 4 : 0),
            avenue ? choose(['palm', 'palm', 'bentPalm']) : choose(['tree', 'cypress']),
          )
        }
        if (random() < 0.76) tree(x - 17 * s, z + s * 32.65)
        add('lamp', x + 33 * s, z + 23 * s, s * half)
        add('lamp', x - 20 * s, z + s * 33, s === 1 ? 0 : Math.PI)
        add('hydrant', x + 32.9 * s, z - 28 * s, random() * 6)
        if (random() < 0.52) add('bin', x + s * 32, z - 4 * s, random() * 6)
        if (s === 1 && i >= -2 && i <= 1 && j < 4) add('pole', x - 31.5, z - 31, 0)
      }
    }
  }
  for (let i = -7; i <= 7; i++) {
    for (let k of [-20, 17]) {
      let x = i * B + k
      if (Math.abs(x) < 592) tree(x, -347, 'palm')
      tree(x, 683, 'tree')
      if (k === 17) add('lamp', x, -346)
    }
  }
  for (let i = -4; i <= 7; i++) {
    for (let k of [17, 42, 66]) {
      const z = i * B + k
      tree(-599, z, 'bentPalm')
      tree(599, z, 'palm')
    }
  }
  add('bridge', (bridgeStart.x + bridgeEnd.x) / 2, (bridgeStart.z + bridgeEnd.z) / 2, bridgeAngle, 1, 29)
  add('alcatraz', 139, -456, 0, 1, 10)
  add('lighthouse', -511, -445, 0.5, 1, 29)
  for (let k = 0; k < 32; k++) {
    const x = random() * 720 - 299,
      z = -382 - random() * 149
    if (Math.hypot(x - 139, z + 456) > 75) add('sailboat', x, z, random() * 6, 0.61 + random() * 0.78, 0)
  }
  for (let k = 0; k < 20; k++)
    add('sailboat', random() < 0.5 ? -698 : 705, random() * 900 - 300, random() * 6, 0.8 + random() * 0.58, 0)
  const ray = new T.Raycaster()
  for (let k = 0; k < 78; k++) {
    const x = random() * 350 + 315,
      z = -839 - random() * 75
    ray.set(new T.Vector3(x, 190, z), new T.Vector3(0, -1, 0))
    const hit = ray.intersectObject(assets.headlands)[0]
    if (hit && hit.point.y > 0) add('cypress', x, z, random() * 6, 1 + random() * 0.68, hit.point.y - 0.35)
  }
  for (let j = -4; j <= 7; j++) add('umbrella', -612, j * 84 + 20, random() * 6, 1, 3)
  for (let x of [-108, -99, -88, -81, -74]) add('raft', x, -358 - random() * 10, random() * 1.8, 1, 0.05)
  add('gate', 168, -23)
  const sails = assets.windmillSails?.clone()
  if (sails) {
    sails.position.set(-462, heightAt(-462, 210) + 18.8, 217.1)
    scene.add(sails)
  }
  const simple = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const batches = []
  for (const [id, list] of Object.entries(items)) {
    const obj = assets[id]
    if (!obj) {
      console.warn('Missing mesh', id)
      continue
    }
    const mesh = new T.InstancedMesh(obj.geometry, simple, list.length)
    mesh.name = id
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    const range =
      /^Tower|bridge|coit|salesforce|transamerica|alcatraz|lighthouse|sailboat|windmill|palace/.test(id)
        ? 1800
        : /^Apartment/.test(id)
          ? 500
          : /^House|^Shop/.test(id)
            ? 330
            : /hydrant|bin|bench/.test(id)
              ? 98
              : 240
    const low = assets['low' + id]
    if (low) {
      const far = new T.InstancedMesh(low.geometry, simple, list.length)
      far.frustumCulled = false
      far.castShadow = false
      far.name = 'far' + id
      batches.push({ mesh: far, list, range: /Tower/.test(id) ? 1800 : 575, min: 180 })
      scene.add(far)
    }
    batches.push({ mesh, list, range: low ? 180 : range, min: 0 })
    scene.add(mesh)
  }
  const color = new T.Color()
  let from = { x: 1e6, z: 1e6 },
    lastDir = 10
  function cull(p, dir, t) {
    if (sails) sails.rotation.z = t * 0.57
    if (dist(p, from) < 12 && Math.abs(dir - lastDir) < 0.27) return
    from = { x: p.x, z: p.z }
    lastDir = dir
    const fx = -Math.sin(dir),
      fz = -Math.cos(dir)
    for (const { mesh, list, range, min } of batches) {
      let n = 0
      for (const entry of list) {
        const dx = entry.x - p.x,
          dz = entry.z - p.z,
          dd = dx * dx + dz * dz
        if (dd > range * range || dd <= min * min) continue
        if (range < 1500 && dd > 10000 && dx * fx + dz * fz < 0.26 * Math.sqrt(dd)) continue
        mesh.setMatrixAt(n, entry.matrix)
        mesh.setColorAt(n++, color.setScalar(entry.tint))
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  function blocks(x, z) {
    return walls.get(Math.floor(x / B) * 100 + Math.floor(z / B))
  }
  return { cull, blocks }
}
export function contact(w, l) {
  const shadow = new T.Mesh(
    assets.contact.geometry,
    shader(
      `
    varying vec2 uvp;
    void main(){uvp=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `,
      `
    varying vec2 uvp;
    void main(){
      vec2 d=max(abs(uvp)-vec2(.15,.255),0.);
      gl_FragColor=vec4(.028,.016,.039,.73*(1.-smoothstep(.035,.24,length(d))));
    }
  `,
    ),
  )
  shadow.scale.set(w * 1.53, 1, l * 1.15)
  shadow.material.transparent = true
  shadow.material.depthWrite = false
  shadow.position.y = 0.047
  return shadow
}
