// Overhead signs share the surveyed signal poses. The mounting hardware uses
// the same local axes as the Blender mast in tools/vehicles.py (+Z faces traffic).
import * as T from 'three'
import { roads, nodes, detailedStreet, avenueWidth } from './city.js'
import { Batch } from './terrain.js'
import { night } from './surfaces.js'

// Prefer the more perpendicular cross street, using width to break near ties.
// At the six-way intersection with Green and Stockton, take the first axis
// counterclockwise instead. Each pair of masts then names a different street.
export function crossingName(node, approach) {
  let name,
    best = 0
  for (const id of node.links) {
    const r = roads[id]
    if (!r.name || r.name === approach.name || avenueWidth(r) < 7.8 || r.len < 16 || r.bridge) continue
    const sine = r.dx * approach.dz - r.dz * approach.dx
    if (Math.abs(sine) < 0.4) continue
    let score = Math.abs(sine) * Math.sqrt(r.width)
    if (node.links.length === 6) {
      const turn = Math.atan2(sine, r.dx * approach.dx + r.dz * approach.dz)
      score = Math.PI - ((turn + Math.PI) % Math.PI)
    }
    if (score > best) {
      name = r.name
      best = score
    }
  }
  return name
}

function enamel(junction) {
  const rows = new Map()
  for (const n of nodes) {
    if (n.links.length < 3 || !detailedStreet(n.x, n.z) || !junction(n)?.signal) continue
    for (const id of n.links) {
      const name = crossingName(n, roads[id])
      if (name && !rows.has(name)) rows.set(name, rows.size)
    }
  }
  // Pad the top and bottom of each cell so mip filtering picks up the enamel
  // rather than white trim from the neighboring row.
  const art = document.createElement('canvas')
  art.width = 384
  art.height = 108 * (rows.size + 1)
  const c = art.getContext('2d')
  c.fillStyle = '#00613e'
  c.fillRect(0, 0, art.width, art.height)
  c.scale(0.75, 0.75)
  for (const name of rows.keys()) {
    c.fillStyle = '#f9ffef'
    c.strokeStyle = '#e8f4e8'
    c.lineWidth = 4
    c.beginPath()
    c.roundRect(12, 14, 488, 116, 10)
    c.stroke()
    const suffix = / (St|Ave)$/.exec(name)?.[1] || ''
    const stem = suffix ? name.slice(0, -suffix.length - 1) : name
    c.font = 'bold 60px Arial, sans-serif'
    const tail = suffix ? c.measureText(suffix).width + 21 : 0
    c.font = 'bold 97px Arial, sans-serif'
    const width = c.measureText(stem).width
    c.save()
    c.translate(256, 0)
    c.scale(Math.min(1.12, 442 / (width + tail)), 1)
    c.fillText(stem, -(width + tail) / 2, 101)
    c.font = 'bold 60px Arial, sans-serif'
    c.fillText(suffix, (width - tail) / 2 + 19, 78)
    c.restore()
    for (const x of [26, 486]) {
      c.fillStyle = '#263b37'
      c.fillRect(x - 3, 70, 6, 7)
      c.fillStyle = '#a6afaa'
      c.fillRect(x - 3, 69, 6, 5)
    }
    c.translate(0, 144)
  }
  // The final row serves every pedestrian button. Local UVs use the left
  // 112 × 128 pixels of this row, leaving space between neighboring legends.
  c.fillStyle = '#e7e4dc'
  c.fillRect(0, 0, 128, 144)
  c.strokeStyle = c.fillStyle = '#1d2427'
  c.strokeRect(12, 12, 104, 120)
  c.font = 'bold 24px Arial, sans-serif'
  c.textAlign = 'center'
  c.fillText('PUSH', 64, 40)
  c.fillText('BUTTON', 64, 64, 92)
  c.fillText('TO CROSS', 64, 88, 92)
  c.font = 'bold 30px Arial, sans-serif'
  c.fillText('←', 64, 118)
  const map = new T.CanvasTexture(art)
  map.colorSpace = T.SRGBColorSpace
  map.flipY = false
  map.anisotropy = 4
  return { rows, map }
}

function fittings() {
  const b = new Batch({ color: 3, uv: 2 })
  const cube = new T.BoxGeometry()
  const ring = new T.CylinderGeometry(0.5, 0.5, 1, 8, 1, true)
  const button = new T.CylinderGeometry(0.5, 0.5, 1, 10).rotateX(Math.PI / 2)
  const ink = new T.Color()
  function piece(x, y, z, w, h, d, tint, shape = cube, label) {
    const { position: p, normal: n, uv } = shape.attributes
    b.addIndices(shape)
    ink.setHex(tint)
    for (let j = 0; j < p.count; j++) {
      b.position.push(x + w * p.getX(j), y + h * p.getY(j), z + d * p.getZ(j))
      b.normal.push(n.getX(j), n.getY(j), n.getZ(j))
      b.color.push(ink.r, ink.g, ink.b)
      if (!label || n.getZ(j) < 0.99) b.uv.push(-1, 0)
      else if (label === 'button') b.uv.push((8 + 112 * uv.getX(j)) / 512, -(8 + 128 * uv.getY(j)) / 144)
      else b.uv.push(uv.getX(j), 1 - uv.getY(j))
    }
  }

  // Enamel blade, rear channel, hanger clamps, and the mast's bolted collar.
  piece(-2.05, 5.38, 0.128, 2.54, 0.665, 0.046, 0x879294, cube, 'street')
  piece(-2.05, 5.38, 0.076, 2.4, 0.064, 0.063, 0x566367)
  for (const x of [-2.92, -1.18]) {
    piece(x, 5.48, 0.022, 0.074, 0.75, 0.089, 0x758085)
    piece(x, 5.8, 0, 0.118, 0.16, 0.184, 0x454f55)
    piece(x, 5.804, 0.098, 0.071, 0.068, 0.02, 0xabb1b3)
  }
  for (const y of [1.14, 1.47, 3.45, 4.91, 5.78]) piece(0, y, 0, 0.224, 0.063, 0.224, 0x77858a, ring)
  piece(0, 5.91, 0, 0.194, 0.085, 0.194, 0x444e56, ring)
  piece(0, 5.96, 0, 0.202, 0.028, 0.202, 0x89989d)
  // Call button, sun-faded yellow case and reflective instruction plate.
  piece(0, 1.31, 0.136, 0.183, 0.382, 0.118, 0x26323a)
  piece(0, 1.31, 0.184, 0.175, 0.355, 0.053, 0xe2aa37)
  piece(0, 1.373, 0.217, 0.146, 0.174, 0.017, 0xe7e4dc, cube, 'button')
  piece(0, 1.208, 0.228, 0.104, 0.104, 0.039, 0x313637, button)
  piece(0, 1.208, 0.251, 0.071, 0.071, 0.019, 0x99a0a2, button)
  // Curbs often expose the back of the controller. Give each rear shell
  // a gasket, stamped rectangular doors and a vertical cable duct.
  for (const [x, y] of [
    [-0.399, 3.455],
    [-3.717, 5.242],
  ]) {
    piece(x, y, -0.143, 0.472, 1.246, 0.024, 0x955e23)
    for (const dy of [-0.404, 0, 0.404]) piece(x, y + dy, -0.166, 0.432, 0.377, 0.047, 0xe7a923)
    piece(x, y, -0.203, 0.064, 1.297, 0.052, 0x714f25)
    for (const dy of [-0.489, 0.489]) piece(x, y + dy, -0.226, 0.126, 0.092, 0.07, 0x465158)
  }
  return b
}

// One draw for all hardware and plates. Only the atlas row and transform
// change, and only on a signal rebuild.
export function northSigns(scene, masts, junction) {
  const { rows, map } = enamel(junction)
  const mat = new T.MeshLambertMaterial({ vertexColors: true, map })
  mat.onBeforeCompile = (s) => {
    s.uniforms.rowHeight = { value: 1 / (rows.size + 1) }
    s.uniforms.streetDusk = night
    s.vertexShader =
      'attribute float streetRow; uniform float rowHeight;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vMapUv.y = vMapUv.y < 0. ? 1.+vMapUv.y*rowHeight : (streetRow+.052+.896*vMapUv.y)*rowHeight;
    `,
      )
    s.fragmentShader =
      'uniform float streetDusk;\n' +
      s.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      if (vMapUv.x>=0.) diffuseColor.rgb=texture2D(map,vMapUv).rgb;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if(vMapUv.x>=0.)outgoingLight+=diffuseColor.rgb*(.18+.48*streetDusk);
      #include <opaque_fragment>
    `,
        )
  }
  const capacity = masts.instanceMatrix.count
  const row = new T.InstancedBufferAttribute(new Float32Array(capacity), 1)
  const { geometry } = fittings().finish(mat, 'Signal fittings')
  geometry.setAttribute('streetRow', row)
  const mesh = new T.InstancedMesh(geometry, mat, capacity)
  mesh.name = 'Signal street names'
  mesh.count = 0
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.layers.set(3)
  scene.add(mesh)
  const pose = new T.Matrix4()
  return (list) => {
    mesh.count = 0
    for (let i = 0; i < list.length; i++) {
      const index = rows.get(list[i].street)
      if (index === undefined) continue
      masts.getMatrixAt(i, pose)
      row.setX(mesh.count, index)
      mesh.setMatrixAt(mesh.count++, pose)
    }
    mesh.visible = mesh.count > 0
    if (mesh.visible) row.needsUpdate = mesh.instanceMatrix.needsUpdate = true
  }
}
