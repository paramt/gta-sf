// One pair of geometry buffers for everyone going out, whether the player
// passes them on the way to the club or finds them already in the queue.
import * as T from 'three'
import { night } from './surfaces.js'
import { groupSizes } from './fleet.js'
import { extraWalkers } from './northTraffic.js'
import { contactPass } from './northRetail.js'

const palette = [
  0xff3651, 0x1bae9c, 0xffb12f, 0x293568, 0xa83df1, 0xfaf1da, 0xdb4985, 0x468dff, 0x262439, 0x87cec2,
  0xfc7432, 0x721936, 0xb9c635, 0x087375, 0xf0acc9, 0x9ebdf6,
].map((c) => new T.Color(c))
const unchanged = new T.Color(1, 1, 1)
const parts = ['body', 'legL', 'legR', 'armL', 'armR', 'shinL', 'shinR', 'forearmL', 'forearmR']
const seats = 224,
  capacity = seats + groupSizes.ped + extraWalkers

// One skeleton suffices for all standing poses. The Blender pivots match
// those used by the game's gait solver, including the offsets at the wrists.
function standingRig(model, look) {
  const root = new T.Group(),
    torso = new T.Group()
  root.add(torso)
  torso.position.y = 0.902
  const nodes = parts.map((name) => {
    const joint = new T.Object3D()
    joint.position.copy(model.getObjectByName('look' + look + '_' + name).position)
    return joint
  })
  for (let i = 0; i < 5; i++) {
    if (i) nodes[i].attach(nodes[i + 4])
    if (i === 1 || i === 2) root.add(nodes[i])
    else torso.attach(nodes[i])
  }
  function pose(a, t) {
    const { x, y, z, yaw, phase, size, style } = a
    const breath = Math.sin(t * 1.88 + phase),
      sway = Math.cos(t * (1.1 + 0.025 * phase) + phase)
    const speaking = 0.5 + 0.5 * Math.cos(t * 1.53 + phase),
      glance = Math.sin(t * 0.72 + phase)
    const beat = style === 'dance' ? Math.cos(t * a.tempo + phase * 0.2) : 0
    const bounce = style === 'dance' ? 0.048 * (1 - beat) : 0
    const step = a.stance
    root.position.set(x, y - 0.007 - bounce, z)
    root.scale.set(size * a.width, size, size)
    root.rotation.y = yaw
    torso.position.set(0.019 * step + 0.017 * sway + beat * 0.036, 0.904 + 0.004 * breath, 0)
    torso.rotation.set(
      style === 'phone' ? -0.21 + 0.05 * glance : -0.045 + 0.04 * speaking,
      0.164 * glance + 0.135 * beat,
      0.033 * sway + beat * 0.087,
    )
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const lead = step === side
      const leg = nodes[1 + i],
        knee = nodes[5 + i],
        arm = nodes[3 + i],
        lower = nodes[7 + i]
      const bend = style === 'dance' ? 0.34 * (1 - beat) : lead ? 0.08 : 0.017
      leg.rotation.set((lead ? 0.08 : -0.072) + bend * 0.51, -side * 0.12, side * (lead ? 0.075 : 0.041))
      knee.rotation.x = -bend
      let raise = lead ? 0.054 : -0.068,
        elbow = 0.13,
        spread = 0.061,
        cross = 0.08
      if (style === 'host' || style === 'phone') {
        raise = style === 'host' ? 0.29 : 0.43
        elbow = style === 'host' ? 1.58 + 0.08 * sway : 1.74 + 0.1 * speaking
        cross = 0.62
      } else if (style === 'dance') {
        raise = 0.52 + 0.3 * sway * side + 0.12 * beat
        elbow = 1.27 + 0.36 * sway * side
        spread = 0.35 + 0.11 * beat
        cross = 0.31
      } else if (style === 'cheer' && lead) {
        raise = 1.9 + 0.8 * speaking
        spread = 0.39 + 0.16 * sway
        elbow = 0.7 + 0.22 * beat
      } else if (style === 'listen' && lead) {
        raise = 0.17
        elbow = 1.06
        cross = 0.47
      } else if (style === 'talk' && lead) {
        raise = 0.22 + 0.24 * speaking
        elbow = 0.51 + speaking * 1.06
        spread = 0.12 + 0.22 * speaking
        cross = 0.27 + 0.22 * sway
      }
      arm.rotation.set(raise + 0.046 * breath, 0.08 * side, side * spread)
      lower.rotation.set(elbow, cross * side, 0.05 * side, 'YXZ')
    }
    root.updateMatrixWorld(true)
  }
  return { nodes, pose }
}

function eveningMaterial(map) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, map })
  material.customProgramCacheKey = () => 'nightwear'
  material.onBeforeCompile = (s) => {
    s.uniforms.evening = night
    s.vertexShader =
      'attribute float _dye;\n' +
      s.vertexShader.replace(
        '#include <color_vertex>',
        `
      vColor = color;
      #ifdef USE_BATCHING_COLOR
        vec3 fabric = getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
        float value = max(max(color.r,color.g),color.b);
        if (_dye > .5 && fabric.r + fabric.g + fabric.b < 2.97)
          vColor.rgb = fabric * (.35 + .67 * value);
      #endif
    `,
      )
    // Warm light from the shop windows and a cool sky-facing edge on
    // shoulders. Preserve the normal shadow map and the cloth's own shading.
    s.fragmentShader =
      'uniform float evening;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 n = inverseTransformDirection( normal, viewMatrix );
      float rim=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
      outgoingLight+=evening*(diffuseColor.rgb*(vec3(.32,.215,.155)+
        vec3(.23,.104,.045)*max(0.,dot(n,vec3(-.61,.55,.55))))+
        rim*vec3(.095,.088,.17)*(.72+.46*n.y));
      #include <opaque_fragment>
    `,
      )
  }
  return material
}

function wardrobe(scene, model, material, near) {
  const pieces = Array.from({ length: 8 }, (_, look) =>
    parts.map((n) => model.getObjectByName('look' + look + '_' + n).geometry),
  )
  const geometry = pieces.flat()
  const mesh = new T.BatchedMesh(
    capacity * parts.length,
    geometry.reduce((sum, g) => sum + g.attributes.position.count, 0),
    geometry.reduce((sum, g) => sum + g.index.count, 0),
    material,
  )
  mesh.name = near ? 'Evening crowd' : 'Evening crowd • distant'
  mesh.layers.set(3)
  mesh.layers.enable(5)
  mesh.frustumCulled = mesh.sortObjects = false
  mesh.receiveShadow = true
  mesh.castShadow = !near
  scene.add(mesh)
  const templates = pieces.map((look) => look.map((geo) => mesh.addGeometry(geo)))
  const slots = []
  function assign(index, a) {
    const ids = (slots[index] ??= templates[0].map((id) => mesh.addInstance(id)))
    for (let j = 0; j < ids.length; j++) {
      if (a) {
        mesh.setGeometryIdAt(ids[j], templates[a.look][j])
        mesh.setColorAt(ids[j], palette[a.dye] || unchanged)
      }
      mesh.setVisibleAt(ids[j], !!a)
    }
    return ids
  }
  return { mesh, assign }
}

export function summerCast(scene, assets) {
  const rigs = [0, 1].map((i) => standingRig(assets.nightwear, i))
  const mat = eveningMaterial(assets.player.getObjectByName('body').material.map ?? null)
  const near = wardrobe(scene, assets.nightwear, mat, true),
    far = wardrobe(scene, assets['nightwear-low'], mat, false)
  const shadows = contactPass(scene, 'Nightlife • foot contact', seats)
  const previous = Array.from({ length: capacity }, () => ({}))
  const phone = new T.InstancedMesh(
    new T.BoxGeometry(0.078, 0.154, 0.013),
    new T.MeshBasicMaterial({ color: 0x8fcde6 }),
    seats,
  )
  phone.name = 'Guest lists and phones'
  phone.frustumCulled = false
  phone.layers.set(3)
  scene.add(phone)
  const screen = new T.Matrix4()
    .makeTranslation(0.015, -0.337, -0.047)
    .multiply(new T.Matrix4().makeRotationX(-0.66))
  const temp = new T.Matrix4()
  let used = 0
  return (guests, walkers, p, time) => {
    let n = 0,
      m = 0,
      slot = 0
    phone.count = shadows.count = 0
    const display = (a, moving) => {
      const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2
      const last = previous[slot]
      const tier = d < (last.tier === near ? 17 : 15) ** 2 ? near : far
      if (tier === near) n++
      else m++
      const change = last.tier !== tier || last.actor !== a
      if (change) {
        if (last.tier && last.tier !== tier) last.tier.assign(slot, null)
        last.ids = tier.assign(slot, a)
        last.actor = a
        last.tier = tier
      }
      slot++
      const inspect = d < 26 ** 2
      if (!moving && inspect) shadows.setMatrixAt(shadows.count++, a.contact)
      if (
        !moving &&
        !inspect &&
        !change &&
        time >= last.time &&
        time - last.time < (d < 44 ** 2 ? 0.064 : 0.168)
      )
        return
      last.time = time
      const rig = rigs[a.look % 2]
      if (!moving) rig.pose(a, time)
      const nodes = moving ? a.nodes : rig.nodes
      for (let j = 0; j < nodes.length; j++) tier.mesh.setMatrixAt(last.ids[j], nodes[j].matrixWorld)
      if (!moving && inspect && (a.style === 'phone' || a.style === 'host')) {
        phone.setMatrixAt(phone.count++, temp.multiplyMatrices(nodes[8].matrixWorld, screen))
      }
    }
    for (let i = 0; i < Math.min(seats, guests.length); i++) display(guests[i], false)
    for (const a of walkers) display(a, true)
    for (let i = slot; i < used; i++) {
      const last = previous[i]
      last.tier.assign(i, null)
      last.tier = last.actor = null
    }
    used = slot
    near.mesh.visible = n > 0
    far.mesh.visible = m > 0
    for (const mesh of [shadows, phone]) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  }
}
