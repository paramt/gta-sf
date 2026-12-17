// Reuse the street actors' Blender meshes and joint pivots. Share one rig of
// each body type across the diners by sampling each pose into a batched mesh.
import * as T from 'three'
import { wetness } from './radiance.js'

function makeRig(model) {
  const human = new T.Group()
  const torso = new T.Group()
  torso.position.y = 0.902
  human.add(torso)
  const body = model.getObjectByName('body').clone()
  torso.attach(body)
  const arms = []
  const legs = []
  for (const suffix of ['L', 'R']) {
    const arm = model.getObjectByName('arm' + suffix).clone()
    const sleeve = model.getObjectByName('forearm' + suffix).clone()
    const leg = model.getObjectByName('leg' + suffix).clone()
    const calf = model.getObjectByName('shin' + suffix).clone()
    arm.attach(sleeve)
    leg.attach(calf)
    torso.attach(arm)
    human.add(leg)
    arms.push({ arm, sleeve })
    legs.push({ leg, calf })
  }
  return { human, torso, arms, legs }
}

function pose(rig, guest, time) {
  const { human, torso, arms, legs } = rig
  const { x, y, z, yaw, phase, size } = guest
  const breath = Math.sin(time * 1.86 + phase)
  const talk = 0.5 + 0.5 * Math.sin(time * 0.84 + phase)
  const reach = guest.chess ? Math.pow(Math.max(0, Math.cos(time * 0.79 + phase)), 6) : 0
  human.position.set(x, y + 0.57 - 0.902 * size, z)
  human.rotation.y = yaw
  human.scale.setScalar(size)
  torso.rotation.set(
    -0.092 - 0.046 * talk - 0.013 * breath - 0.24 * reach,
    0.14 * Math.sin(phase + time * 0.71),
    0.027 * breath,
  )
  // In the pedestrian bind pose the knee is 411 mm below the hip,
  // 31 mm forward, and 489 mm above the sole. Keep short and tall
  // diners planted at the same table by varying thigh angle.
  const seated = Math.acos((0.57 / size - 0.489) / Math.hypot(0.411, 0.031)) - Math.atan2(0.031, 0.411)
  for (let j = 0; j < 2; j++) {
    const { leg, calf } = legs[j],
      { arm, sleeve } = arms[j]
    const turn = j ? 1 : -1
    leg.rotation.set(seated + 0.012 * turn, -turn * 0.093, turn * 0.042)
    calf.rotation.x = -seated - 0.085 * Math.sin(phase + j)
    const gesture = j === Math.round(phase) % 2 ? talk * talk : 0
    const play = guest.chess && j === 1 ? reach : 0
    arm.rotation.set(0.452 + 0.09 * gesture - 0.051 * breath + play * 0.75, turn * 0.098, turn * 0.075)
    sleeve.rotation.set(
      1.34 + 0.55 * gesture + 0.036 * breath - play * 1.12,
      turn * 0.221,
      turn * 0.09,
      'YXZ',
    )
  }
  human.updateMatrixWorld(true)
}

// Nearby tables always win the fixed seat budget. A fast-travel step can
// replace the whole group without allocating new models or draw calls.
export function diners(scene, assets) {
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    map: assets.player.getObjectByName('body').material.map ?? null,
  })
  const capacity = 48
  const guests = []
  const rigs = [1, 2, 3, 4, 5, 6].map((i) => makeRig(assets['ped' + i]))
  function tier(near) {
    const g = new T.BatchedMesh(capacity * 9, near ? 158000 : 17500, near ? 490000 : 46000, material)
    g.name = 'Sidewalk diners' + (near ? '' : ' distant')
    g.sortObjects = false
    g.frustumCulled = false
    g.layers.set(3)
    g.castShadow = !near
    g.receiveShadow = true
    scene.add(g)
    const parts = rigs.map((rig, i) => {
      const nodes = []
      rig.human.traverse((obj) => {
        if (!obj.isMesh) return
        const geometry = near
          ? obj.geometry
          : assets['ped' + (i + 1) + '-low'].getObjectByName(obj.name).geometry
        nodes.push({ obj, geometry: g.addGeometry(geometry) })
      })
      return nodes
    })
    const slots = []
    for (let j = 0; j < capacity; j++)
      slots.push(
        parts[0].map((part) => {
          const index = g.addInstance(part.geometry)
          g.setVisibleAt(index, false)
          return index
        }),
      )
    function display(slot, show, type) {
      slots[slot].forEach((index, k) => {
        if (show) g.setGeometryIdAt(index, parts[type][k].geometry)
        g.setVisibleAt(index, show)
      })
    }
    function draw(slot, type) {
      const list = parts[type]
      for (let k = 0; k < list.length; k++) g.setMatrixAt(slots[slot][k], list[k].obj.matrixWorld)
    }
    return { g, display, draw }
  }
  const near = tier(true),
    far = tier(false)
  const previous = Array.from({ length: capacity }, () => ({}))
  return (cells, p, time, rebuild) => {
    if (rebuild) {
      guests.length = 0
      for (const cell of cells.values())
        if (cell.fine?.visible)
          for (const guest of cell.guests) {
            guest.d2 = (guest.x - p.x) ** 2 + (guest.z - p.z) ** 2
            if (guest.d2 < 91 ** 2) guests.push(guest)
          }
      guests.sort((a, b) => a.d2 - b.d2)
      if (guests.length > capacity) guests.length = capacity
    }
    if (!rebuild && !guests.length) return
    let closeCount = 0,
      farCount = 0
    for (let i = 0; i < capacity; i++) {
      const guest = guests[i],
        last = previous[i]
      const d2 = guest ? (guest.x - p.x) ** 2 + (guest.z - p.z) ** 2 : Infinity
      const close = d2 < (last.tier === near ? 14 : 12) ** 2
      const tier = d2 > 75 ** 2 || (wetness.value > 0.5 && !guest.shelter) ? null : close ? near : far
      const changed = tier !== last.tier || last.guest !== guest
      if (changed) {
        if (last.tier) last.tier.display(i, false)
        if (tier) tier.display(i, true, guest.type)
        last.tier = tier
        last.guest = guest
      }
      if (!tier) continue
      if (close) closeCount++
      else farCount++
      if (!changed && (time === last.time || (d2 > 33 ** 2 && time - last.time < 0.12 && last.time < time)))
        continue
      last.time = time
      const rig = rigs[guest.type]
      pose(rig, guest, time)
      tier.draw(i, guest.type)
    }
    near.g.visible = closeCount > 0
    far.g.visible = farCount > 0
  }
}
