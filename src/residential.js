import * as T from 'three'
import { clamp, ground, roadDist, sidewalkRise } from './city.js'
import { homeFor, apartmentFace } from './homes.js'
import { editsFor } from './homeStore.js'
import { gardensFor } from './gardens.js'
import { Batch, release } from './terrain.js'

// Only the visible set of house numbers occupies texture memory. A label has
// its own upright matrix even when the adjacent door and stairs are mirrored.
function plates() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1536
  const c = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshBasicMaterial({ map })
  material.customProgramCacheKey = () => 'house-numbers'
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec2 tile;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nvMapUv=(tile+uv*.94+.03)/vec2(16.,32.);',
      )
  }
  const labels = []
  return {
    material,
    draw(mesh, index, label) {
      const col = index % 16,
        row = Math.floor(index / 16)
      mesh.geometry.attributes.tile.setXY(index, col, 31 - row)
      if (labels[index] === label) return
      labels[index] = label
      c.fillStyle = '#172329'
      c.fillRect(col * 128, row * 48, 128, 48)
      c.font = 'bold 40px Arial, sans-serif'
      c.fillStyle = '#fffbe6'
      c.textAlign = 'center'
      c.fillText(label, col * 128 + 64, row * 48 + 38, 115)
      map.needsUpdate = true
    },
  }
}

// Blend the curb centerline with the game road edge. Following the Blender
// grid across the hill avoids a floating slab on a street with a steep grade.
function driveway(batch, model, h, flip) {
  if (h.gap < 0.9 || h.gap > 18) return
  const { x, z, nx, nz, driveway: cut, w } = h
  const start = (flip * (h.style === 'Mission' ? 1.66 : 1.48) * w) / 7.62
  const end = cut ? clamp((cut.cx - x) * nz - (cut.cz - z) * nx, start - 1.54, start + 1.54) : start
  const width = clamp((cut?.width || 3.72) * 0.84, 2.21, Math.min(4.5, w * 0.55))
  const dist = clamp(roadDist(x + end * nz, z - end * nx), 0.86, h.gap + 1)
  const { position, color } = model.attributes
  batch.addIndices(model)
  for (let i = 0; i < position.count; i++) {
    const t = position.getZ(i),
      u = start + (end - start) * t + position.getX(i) * width
    const a = x + u * nz + nx * dist * t,
      b = z - u * nx + nz * dist * t
    const fall = cut ? clamp(((1 - t) * dist) / 2.05, 0.04, 1) : 1
    const y = ground(a, b) + sidewalkRise(a, b, 0.39) * fall + 0.031 + position.getY(i)
    batch.position.push(a, y, b)
    batch.normal.push(0, 1, 0)
    batch.color.push(color.getX(i), color.getY(i), color.getZ(i))
  }
}

// Photo faces share Blender geometry and release textures on eviction. Keep
// the modeled version in place while a locally stored crop is being decoded.
function projections(scene, assets) {
  const active = new Map()
  function drop(b) {
    const item = active.get(b)
    if (item.mesh) {
      scene.remove(item.mesh)
      item.mesh.material.map.dispose()
      item.mesh.material.dispose()
    }
    active.delete(b)
  }
  return {
    start() {
      for (const item of active.values()) item.visible = false
    },
    draw(h) {
      const { b, photo, profile = 'Plane' } = h
      if (!photo) return false
      if (active.has(b) && active.get(b).photo !== photo) drop(b)
      if (!active.has(b)) {
        const item = { photo, visible: true }
        active.set(b, item)
        const img = new Image(),
          url = URL.createObjectURL(photo)
        img.onload = () => {
          URL.revokeObjectURL(url)
          if (active.get(b) !== item) return
          const map = new T.Texture(img)
          map.colorSpace = T.SRGBColorSpace
          map.anisotropy = 8
          map.needsUpdate = true
          const material = new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide })
          const mesh = (item.mesh = new T.Mesh(assets.SFPlane.geometry, material))
          mesh.layers.set(3)
          mesh.name = 'Local house photo'
          mesh.castShadow = mesh.receiveShadow = true
          scene.add(mesh)
          item.place()
        }
        img.onerror = () => URL.revokeObjectURL(url)
        img.src = url
      }
      const item = active.get(b)
      item.visible = true
      item.place = () => {
        const mesh = item.mesh
        mesh.geometry = assets['SF' + profile].geometry
        mesh.rotation.y = h.yaw
        mesh.scale.set(h.w, h.height, 1)
        mesh.position.set(h.x + 0.052 * h.nx, h.y, h.z + 0.052 * h.nz)
      }
      if (item.mesh) item.place()
      return true
    },
    finish() {
      for (const [b, item] of active) if (!item.visible) drop(b)
    },
  }
}

export function residential(scene, assets, house, apron, finish) {
  const groups = new Map(),
    labels = plates(),
    photos = projections(scene, assets)
  const matrix = new T.Matrix4(),
    scale = new T.Vector3()
  const trim = new T.Color(),
    door = new T.Color()
  const leaves = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  let paving, aprons
  const bushes = new Map()
  const plantColor = new T.Color()
  function garden(h, edit) {
    if (edit && ((edit.garage && edit.garage !== h.garage) || (edit.entry && edit.entry !== h.entry))) return
    for (const { x, z, yaw, w, d, h: height, green } of gardensFor(h.b)) {
      const variant = (h.b.tint * 14 + Math.abs(x + z) * 0.82) % 1
      const name =
        height > 0.8 || (w > 2 && green > 0.55)
          ? 'SFHedge'
          : height < 0.46 || w > 2 * d || d > 2 * w
            ? 'SFBorder'
            : variant < 0.48
              ? 'SFYucca'
              : 'SFRoses'
      if (!bushes.has(name)) {
        const m = new T.InstancedMesh(assets[name].geometry, leaves, 160)
        m.layers.set(3)
        m.name = name
        m.castShadow = m.receiveShadow = true
        m.count = 0
        bushes.set(name, m)
        scene.add(m)
      }
      const m = bushes.get(name)
      if (m.count >= m.instanceMatrix.count) continue
      const angle = yaw + (d > w ? Math.PI / 2 : 0)
      const y = ground(x, z) + sidewalkRise(x, z)
      const width = Math.max(w, d),
        depth = Math.min(w, d)
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const slope = (dx, dz) => clamp((ground(x + dx, z + dz) - ground(x - dx, z - dz)) * 0.5, -0.26, 0.26)
      // Match the soil plane on hills, keeping the stems vertical.
      matrix.set(
        c * width,
        0,
        s * depth,
        x,
        slope(c, -s) * width,
        height,
        slope(s, c) * depth,
        y - 0.045,
        -s * width,
        0,
        c * depth,
        z,
        0,
        0,
        0,
        1,
      )
      m.setMatrixAt(m.count, matrix)
      m.setColorAt(
        m.count++,
        plantColor.setRGB(0.86 + variant * 0.23, 0.8 + green * 0.47, 0.77 + variant * 0.32),
      )
    }
  }
  function pool(name) {
    if (groups.has(name)) return groups.get(name)
    const label = name === 'SFNumeral'
    const size = label ? 512 : name.endsWith('Upper') ? 480 : 256
    const geo = assets[name].geometry
    for (const attr of label ? ['tile'] : ['houseTrim', 'houseDoor']) {
      const len = label ? 2 : attr === 'houseDoor' ? 4 : 3
      geo.setAttribute(attr, new T.InstancedBufferAttribute(new Float32Array(size * len), len))
    }
    const m = new T.InstancedMesh(geo, label ? labels.material : house, size)
    m.name = name
    m.layers.set(3)
    m.castShadow = m.receiveShadow = !label
    m.count = 0
    groups.set(name, m)
    scene.add(m)
    return m
  }
  function visit(b, p) {
    if ((b.x - p.x) ** 2 + (b.z - p.z) ** 2 > (96 + b.r * 0.48) ** 2) return false
    const edit = editsFor(b)
    const profile = homeFor(b)
    if (!profile) {
      if (!edit?.photo) return false
      const face = apartmentFace(b, edit.face)
      return face ? photos.draw({ ...face, ...edit }) : false
    }
    garden(profile, edit)
    const h = edit ? { ...profile, ...edit } : profile
    const { yaw, x, y, z, nx, nz, w, style, garage, height, depth, address } = h
    const front = 'SF' + style
    const open = garage !== 'none'
    const mirrored = open ? garage === 'left' : h.entry === 'right'
    const flip = mirrored ? -1 : 1
    const across = w / 7.62,
      up = height / (3.05 * h.floors)
    const base = finish(b)
    trim.set(h.trim)
    door.set(h.door)
    function put(name, at, sx, sy, sz, right = 0, fwd = 0, number) {
      const m = pool(name),
        i = m.count
      if (i >= m.instanceMatrix.count) return
      m.count++
      matrix.makeRotationY(yaw).scale(scale.set(sx, sy, sz))
      matrix.setPosition(x + right * nz + fwd * nx, at, z - right * nx + fwd * nz)
      m.setMatrixAt(i, matrix)
      if (name === 'SFNumeral') labels.draw(m, i, number)
      else {
        m.setColorAt(i, base)
        m.geometry.attributes.houseTrim.setXYZ(i, trim.r, trim.g, trim.b)
        m.geometry.attributes.houseDoor.setXYZW(
          i,
          door.r,
          door.g,
          door.b,
          Number(name.endsWith('Ground') || name.endsWith('Rooms')),
        )
      }
    }
    put('SFReturns', y, w - 0.04, height, depth, 0, -0.016)
    if (open) driveway(aprons, assets.SFApron.geometry, h, flip)
    if (photos.draw(h)) return true
    const relief = clamp(h.gap / 2.1, 0.45, 1)
    put(front + (open ? 'Ground' : 'Rooms'), y, across * flip, up, relief)
    if (address) {
      const numbers = h.numbers.length > 3 ? [h.numbers[0] + '–' + h.numbers.at(-1)] : h.numbers
      numbers.forEach((number, i) =>
        put(
          'SFNumeral',
          y + (1.81 + (0.5 * (numbers.length - 1) - i) * 0.161) * up,
          0.55 * across,
          (numbers.length > 1 ? 0.162 : 0.177) * up,
          1,
          -1.1 * flip * across,
          0.566 * relief,
          number,
        ),
      )
    }
    for (let i = 1; i < h.floors; i++) put(front + 'Upper', y + i * 3.05 * up, across * flip, up, relief)
    put(front + 'Roof', y + height, across * flip, clamp(up, 0.78, 1.16), relief)
    return true
  }
  return {
    visit,
    start() {
      for (const m of groups.values()) m.count = 0
      for (const m of bushes.values()) m.count = 0
      photos.start()
      aprons = new Batch({ color: 3 })
    },
    finish() {
      photos.finish()
      for (const m of [...groups.values(), ...bushes.values()]) {
        m.visible = m.count > 0
        if (!m.visible) continue
        m.instanceMatrix.needsUpdate = true
        if (m.instanceColor) m.instanceColor.needsUpdate = true
        for (const attr of Object.values(m.geometry.attributes))
          if (attr.isInstancedBufferAttribute) attr.needsUpdate = true
        m.computeBoundingSphere()
      }
      if (paving) release(scene, paving)
      paving = aprons.finish(apron, 'Driveways')
      if (paving) {
        paving.layers.set(3)
        scene.add(paving)
      }
    },
  }
}
