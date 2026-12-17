// The upper suspension points follow the block grade, while every hanging
// light hangs along gravity. The same cable curve drives the wire and bulbs.
import * as T from 'three'
import { StreetInstances } from './instances.js'
import {
  ground,
  sidewalkRise,
  roads,
  roadDist,
  seedRandom,
  trees,
  inChinatown,
  grantCorridor as grant,
} from './city.js'
import { curbCuts, inDriveway } from './curbCuts.js'
import { night } from './surfaces.js'
import { pool } from './streetLights.js'
import { contactVector } from './districts.js'
import { Batch } from './terrain.js'
import { editsFor } from './homeStore.js'

const festoons = (r) => grant(r) || r.name === 'Waverly Pl' || r.name === 'Ross Aly'
const pavement = (x, z) => ground(x, z) + sidewalkRise(x, z)
const crowded = (lots, x, z, r) => lots.blocks(x, z)?.some((b) => contactVector(b, x, z, r))

export function grantFixtures(lots) {
  const strings = [],
    posts = [],
    kiosks = []
  const trunks = []
  for (let i = 0; i < trees.length; i += 3) {
    const x = trees[i] / 4,
      z = trees[i + 1] / 4
    if (inChinatown(x, z)) trunks.push([x, z])
  }
  const random = seedRandom(32335)
  for (const r of roads) {
    if (!festoons(r) || r.len < 22 || !inChinatown(r.p.x, r.p.z)) continue
    const { p, dx, dz, len } = r
    const main = grant(r),
      ross = r.name === 'Ross Aly'
    const at = (t, u = 0) => ({ x: p.x + dx * t - dz * u, z: p.z + dz * t + dx * u })
    // Leave the top of both pagodas and the front of the gate unobstructed.
    const bare = (z) => z > -2861 || (z > -3077 && z < -3017 && main)
    const rows = Math.max(1, Math.round((len - 10) / (main ? 15 : 14)))
    for (let i = 0; i < rows; i++) {
      const t = 9 + ((len - 18) * (i + 0.5)) / rows
      const { x, z } = at(t)
      if (bare(z)) continue
      const scale = main ? 0.96 + random() * 0.16 : ross ? 0.65 : 0.819
      const height = main ? 7.4 + random() * 1.17 : 6.68 + random() * 0.7
      const sag = main ? 0.86 + random() * 0.6 : 0.51 + random() * 0.49
      const skew = (random() - 0.5) * 0.62
      const y0 = ground(x, z) + height
      const radius = main ? 9.6 : 6.9
      const wire = (u) => ({
        ...at(t + skew * u, u),
        y: y0 + sag * (u / (main ? 6 : 4.5)) ** 2,
      })
      const paper = []
      const count = main ? 5 : ross ? 3 : 4
      const step = main ? 1.52 + random() * 0.25 : ross ? 0.917 : 1.435
      for (let k = 0; k < count; k++) {
        const u = step * (k - (count - 1) / 2)
        const loc = wire(u)
        if (crowded(lots, loc.x, loc.z, 0.53 * scale)) continue
        paper.push({
          ...loc,
          scale: scale * (0.99 + 0.064 * random()),
          yaw: random() * 6,
          gold: !main && (k + i) % 3 === 1,
        })
      }
      if (paper.length) strings.push({ x, z, y: y0, wire, radius, paper, street: r.name })
    }
    if (!main) continue
    for (const sign of [1, -1]) {
      const count = Math.max(1, Math.round(len / 37))
      const cuts = curbCuts(r, sign)
      for (let j = 0; j < count; j++) {
        const slot = (len * (j + (sign === 1 ? 0.407 : 0.59))) / count
        const booth = sign === 1 && ((z) => (z < -3170 && z > -3190) || (z < -3390 && z > -3419))(at(slot).z)
        for (const shift of [0, 2, -2, 4, -4, 6, -6, 8, -8]) {
          const t = slot + shift
          if (t < 11 || t > len - 11 || inDriveway(cuts, t)) continue
          const { x, z } = at(t, sign * (r.width / 2 + (booth ? 0.925 : 0.518)))
          if (roadDist(x, z) < (booth ? 0.79 : 0.37) || crowded(lots, x, z, booth ? 0.95 : 0.59)) continue
          if (trunks.some(([u, v]) => (u - x) ** 2 + (v - z) ** 2 < 3)) continue
          if (z > -2860 || Math.abs(z + 3046) < 12) continue
          const yaw = Math.atan2(dx, dz) + (booth ? (sign * Math.PI) / 2 : 0)
          const post = { x, y: pavement(x, z), z, yaw }
          ;(booth ? kiosks : posts).push(post)
          break
        }
      }
    }
  }
  return { strings, posts, kiosks }
}

// Only nearby blocks contribute instances. A single geometry per fixture can
// serve different cutoffs in the main view, the planar reflection and shadows.
export function streetKit(scene, assets) {
  const clock = { value: 0 }
  const objects = new Map()
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const booth = document.createElement('canvas')
  booth.width = 512
  booth.height = 136
  const c = booth.getContext('2d')
  c.fillStyle = '#f9ecd5'
  c.fillRect(0, 0, 512, 136)
  c.fillStyle = '#202e30'
  c.textAlign = 'center'
  c.font = 'bold 65px Georgia'
  c.fillText('TELEPHONE', 256, 65, 475)
  c.font = 'bold 43px "PingFang TC", sans-serif'
  c.fillText('公  用  電  話', 256, 116, 453)
  const art = new T.CanvasTexture(booth)
  art.flipY = false
  art.colorSpace = T.SRGBColorSpace
  material.onBeforeCompile = (s) => {
    s.uniforms.ctTime = clock
    s.uniforms.ctNight = night
    s.uniforms.ctKiosk = { value: art }
    s.vertexShader =
      `
      attribute float _finish;
      varying float ctFinish;
      varying vec3 ctPoint;
      varying vec2 ctLabel;
      uniform float ctTime;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      ctPoint=position; ctFinish=_finish; ctLabel=uv;
      #ifdef CT_WIND
      if(position.y<-.04){
        vec3 pivot=instanceMatrix[3].xyz;
        float sway=.103*sin(1.81*ctTime+pivot.z*.369+sin(pivot.x*1.58))
                   +.063*sin(.96*ctTime+pivot.z*.079);
        float flex=sway+.11*max(0.,-position.y-.93)*sin(ctTime*4.7+pivot.x*.94);
        transformed.xy=mat2(cos(flex),sin(flex),-sin(flex),cos(flex))*position.xy;
      }
      #endif
    `,
      )
    s.fragmentShader =
      `
      uniform float ctNight;
      uniform sampler2D ctKiosk;
      varying float ctFinish;
      varying vec3 ctPoint;
      varying vec2 ctLabel;
    ` +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float lit=smoothstep(.04,.78,ctNight);
      if(ctFinish>4.5){
        outgoingLight=texture2D(ctKiosk,ctLabel).rgb*(.64+.59*lit);
      }else if(ctFinish>2.5 && ctFinish<3.5){
        float h=(-ctPoint.y-.54)/.362;
        float a=atan(ctPoint.z,ctPoint.x);
        float comb=abs(sin(h*31.416));
        float frames=smoothstep(.05,.19,abs(sin(7.*a)));
        float cord=.58+.42*smoothstep(0.,.4,comb);
        float paper=cord*(.63+.37*frames);
        float edge=smoothstep(.71,.89,abs(h));
        float motif=step(.62,cos(a*32.))*step(.025,abs(h)-.74);
        float brass=step(.938,abs(h)) + step(.672,abs(h))*step(abs(h),.713)+motif*edge;
        float fibre=fract(sin(dot(floor(ctPoint.xy*263.),vec2(11.8,47.1)))*1132.);
        float honey=step(.12,vColor.g);
        float glow=1.-.75*pow(abs(h),1.4);
        vec3 core=mix(vec3(2.2,.016,.005),vec3(3.6,1.25,.19),honey);
        core+=vec3(1.27,.16,.003)*glow*glow;
        outgoingLight=mix(outgoingLight*1.2+vec3(.235,.007,.005),core*glow,lit);
        outgoingLight=mix(outgoingLight,vec3(1.,.48,.047)*(.65+lit),min(1.,brass));
        outgoingLight*=mix(paper,1.,smoothstep(.025,.18,fwidth(h)))*(.967+.066*fibre);
      }else if(ctFinish>3.5){
        outgoingLight+=lit*vec3(.72,.244,.02);
      }else if(ctFinish>.5){
        outgoingLight+=diffuseColor.rgb*(ctFinish<1.5?vec3(3.,1.96,1.04):vec3(2.36,1.55,.59))*(lit+.14);
      }else{
        outgoingLight+=lit*diffuseColor.rgb*vec3(.236,.149,.107);
      }
      #include <opaque_fragment>
    `,
      )
  }
  const hanging = material.clone()
  hanging.onBeforeCompile = material.onBeforeCompile
  hanging.defines = { ...material.defines, CT_WIND: 1 }
  function add(name, pose, range = 160, { low = 0, fine = false, casts = true, color = null } = {}) {
    const { x, y, z, yaw = 0, scale = 1 } = pose
    const matrix = new T.Matrix4().makeRotationY(yaw)
    if (typeof scale === 'number') matrix.scale(new T.Vector3(scale, scale, scale))
    else matrix.scale(new T.Vector3(...scale))
    matrix.setPosition(x, y, z)
    if (!objects.has(name)) objects.set(name, { items: [], fine, casts })
    objects.get(name).items.push({ x, z, matrix, range, low, color, site: pose.site })
    return matrix
  }
  const finish = () => {
    const groups = []
    for (const [name, { items, fine, casts }] of objects) {
      const geometry = assets.ctstreet.getObjectByName(name).geometry
      const wind = name === 'Silk' || name === 'SilkFar' || name === 'Fringe'
      const mesh = new StreetInstances(geometry, wind ? hanging : material, items.length)
      mesh.name = 'Chinatown • ' + name
      mesh.castShadow = casts
      mesh.receiveShadow = true
      if (fine) mesh.layers.set(3)
      mesh.count = 0
      mesh.visible = false
      scene.add(mesh)
      groups.push({ mesh, items })
    }
    return (p, time, rebuild) => {
      clock.value = time
      if (!rebuild) return
      for (const { mesh, items } of groups) {
        let count = 0
        for (const item of items) {
          const d2 = (item.x - p.x) ** 2 + (item.z - p.z) ** 2
          if (d2 >= item.range ** 2 || d2 < item.low ** 2) continue
          if (item.site && editsFor(item.site.b)) continue
          mesh.setMatrixAt(count, item.matrix)
          if (item.color) mesh.setColorAt(count, item.color)
          count++
        }
        mesh.count = count
        mesh.visible = count > 0
        if (!count) continue
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        mesh.computeBoundingSphere()
      }
    }
  }
  return { add, finish }
}

function hang(scene, strings, posts, kit) {
  const runs = new Map(),
    dots = []
  const red = new T.Color(1, 1, 1),
    yellow = new T.Color(1, 22, 3.5)
  for (const { x, z, radius, wire, paper } of strings) {
    const index = Math.floor(z / 96) * 16 + Math.floor(x / 82)
    if (!runs.has(index)) runs.set(index, { x, z, b: new Batch() })
    const batch = runs.get(index).b
    for (let i = 0; i <= 18; i++) {
      const { x, y, z } = wire((i / 9 - 1) * radius)
      const v = batch.count
      for (const a of [0, 2.094, 4.189]) {
        batch.position.push(x, y + 0.018 * Math.cos(a), z + 0.019 * Math.sin(a))
        batch.normal.push(0, Math.cos(a), Math.sin(a))
      }
      if (i)
        for (let j = 0; j < 3; j++) {
          const a = v + j,
            b = v + ((j + 1) % 3)
          batch.faces.push(a - 3, a, b, b, b - 3, a - 3)
        }
    }
    for (const light of paper) {
      const color = light.gold ? yellow : red
      kit.add('Silk', light, 106, { color, casts: false })
      kit.add('SilkFar', light, 316, { low: 106, color, casts: false })
      kit.add('Fringe', light, 81, { fine: true, casts: false })
      dots.push([light.x, light.y - 0.54 * light.scale, light.z, light.gold ? 0.81 : 0])
    }
  }
  const cable = new T.MeshLambertMaterial({ color: 0x26201f, side: T.DoubleSide })
  for (const run of runs.values()) {
    run.mesh = run.b.finish(cable, 'Grant • suspension')
    scene.add(run.mesh)
    delete run.b
  }
  for (const post of posts) dots.push([post.x, post.y + 4.88, post.z, 1])
  const geometry = new T.BufferGeometry()
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      dots.flatMap(([x, y, z]) => [x, y, z]),
      3,
    ),
  )
  geometry.setAttribute(
    'warm',
    new T.Float32BufferAttribute(
      dots.map((p) => p[3]),
      1,
    ),
  )
  const lights = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { ctDusk: night },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
      attribute float warm;
      uniform float ctDusk;
      varying vec3 rgb;
      void main(){
        vec4 center=modelViewMatrix*vec4(position,1.);
        float d=-center.z;
        rgb=mix(vec3(1.,.033,.005),vec3(1.,.64,.23),warm)
          *smoothstep(.015,.59,ctDusk)*(1.-smoothstep(86.,235.,d));
        center.z+=.38;
        gl_Position=projectionMatrix*center;
        gl_PointSize=clamp(1500.*projectionMatrix[1][1]/max(d,1.),2.,200.);
      }`,
      fragmentShader: `
      varying vec3 rgb;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float d=dot(q,q);
        gl_FragColor=vec4(rgb*(.043*exp(-4.2*d)+.141*exp(-18.*d)),1.);
      }`,
    }),
  )
  lights.name = 'Grant • halos'
  lights.layers.set(3)
  scene.add(lights)
  return (p, rebuild) => {
    lights.visible = night.value > 0.018 && Math.abs(p.x - 2970) < 320 && p.z < -2630 && p.z > -3856
    if (!rebuild) return
    for (const { x, z, mesh } of runs.values()) mesh.visible = (p.x - x) ** 2 + (p.z - z) ** 2 < 258 ** 2
    for (const { x, z } of strings) pool(x, z, ground(x, z), 9.9, 0.46, 3)
    for (const { x, z, y } of posts) pool(x, z, y, 10, 0.77, 0)
  }
}

export function registerFixtures(lots, posts, kiosks) {
  for (const post of posts) lots.collider(post.x, post.z, 0.33, 0.33, post.yaw)
  for (const box of kiosks) lots.collider(box.x, box.z, 0.94, 0.94, box.yaw)
}

export function furnishGrant(scene, kit, lots) {
  const { strings, posts, kiosks } = grantFixtures(lots)
  registerFixtures(lots, posts, kiosks)
  for (const post of posts) {
    kit.add('DragonPost', post, 170)
    kit.add('DragonWork', post, 66, { fine: true })
  }
  for (const box of kiosks) {
    kit.add('Booth', box, 135)
  }
  return hang(scene, strings, posts, kit)
}
