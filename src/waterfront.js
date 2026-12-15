import * as T from 'three'
import { roads, ground, roadDist, waterfront, clamp } from './city.js'
import { Batch } from './terrain.js'

// Apply the Blender section templates with an affine shear so the supports
// stay plumb even at the steep approaches to the two suspension spans.
export function spanMatrix(x, z, u, v, y, y2, width) {
  const len = Math.hypot(u - x, v - z) || 0.01
  return new T.Matrix4().set(
    (width * (v - z)) / len,
    0,
    u - x,
    (x + u) * 0.5,
    0,
    1,
    y2 - y,
    (y + y2) * 0.5,
    (-width * (u - x)) / len,
    0,
    v - z,
    (z + v) * 0.5,
    0,
    0,
    0,
    1,
  )
}
function instanced(scene, assets, name, mat, transforms) {
  if (!transforms.length) return
  const mesh = new T.InstancedMesh(assets[name].geometry, mat, transforms.length)
  mesh.castShadow = mesh.receiveShadow = true
  transforms.forEach((m, i) => mesh.setMatrixAt(i, m))
  mesh.name = name
  scene.add(mesh)
  return mesh
}

function viaducts(scene, assets, material) {
  const beams = [],
    supports = []
  for (const e of roads) {
    if (e.bridge || e.fromY === undefined || e.len < 2) continue
    const { p, q, fromY, toY, width, len } = e
    beams.push(spanMatrix(p.x, p.z, q.x, q.z, fromY, toY, width + 1.64))
    const n = Math.max(1, Math.ceil(len / 74))
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const x = p.x + (q.x - p.x) * t,
        z = p.z + (q.z - p.z) * t,
        y = fromY + (toY - fromY) * t
      const h = y - ground(x, z)
      if (h < 3) continue
      const m = new T.Matrix4().makeRotationY(Math.atan2(e.dx, e.dz))
      m.scale(new T.Vector3(width, h + 1, 1))
      supports.push(m.setPosition(x, y - 1.45, z))
    }
  }
  instanced(scene, assets, 'spanBeam', material, beams)
  instanced(scene, assets, 'stanchion', material, supports)
}

const colors = {
  pier: 0xa49680,
  breakwater: 0x746e61,
  tennis: 0x316c82,
  soccer: 0x558146,
  baseball: 0x839355,
  track: 0x954836,
  basketball: 0x925e48,
  water: 0x427d84,
}
export function waterfrontDetails(scene, assets) {
  const solid = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  viaducts(scene, assets, solid)
  const walls = [],
    mooring = [],
    nets = [],
    leisure = new Batch({ color: 3, parcel: 3 })
  const kinds = Object.keys(colors)
  for (const [kind, , ring, base, tris] of waterfront) {
    if (kind === 'marina') continue
    const [cx, cz, angle, w, d, median] = base,
      c = Math.cos(angle),
      s = Math.sin(angle)
    const dock = kind === 'pier' || kind === 'breakwater',
      water = kind === 'water'
    const color = new T.Color(colors[kind])
    const start = leisure.count
    const type = kinds.indexOf(kind)
    for (let i = 0; i < ring.length; i++) {
      const [x, z] = ring[i]
      const h = ground(x, z)
      const top = Math.max(h - 0.091, kind === 'pier' ? 2.46 : 1.62)
      const y = dock ? top : water ? median + 0.05 : h - 0.082
      leisure.position.push(x, y, z)
      leisure.color.push(color.r, color.g, color.b)
      leisure.normal.push(0, 1, 0)
      const u = (x - cx) * c + (z - cz) * s,
        v = (z - cz) * c - (x - cx) * s
      const track = dock || water
      leisure.parcel.push(track ? u : u / w, track ? v : v / d, type)
      if (dock) {
        const [a, b] = ring[(i + 1) % ring.length]
        const dx = a - x,
          dz = b - z
        const len = Math.hypot(dx, dz)
        if (len < 0.04) continue
        const t = Math.max(ground(a, b) - 0.091, kind === 'pier' ? 2.46 : 1.62)
        walls.push(
          new T.Matrix4().set(
            dx,
            0,
            -dz / len,
            (x + a) / 2,
            t - top,
            10,
            0,
            (t + top) / 2,
            dz,
            0,
            dx / len,
            (z + b) / 2,
            0,
            0,
            0,
            1,
          ),
        )
        if (kind === 'pier' && len > 15 && ground(x, z) < 2.35) {
          for (let j = 4; j < len; j += 15) {
            const m = new T.Matrix4().makeRotationY(angle)
            mooring.push(m.setPosition(x + (j * dx) / len, y, z + (j * dz) / len))
          }
        }
      }
    }
    for (const i of tris) leisure.faces.push(start + i)
    if (kind === 'tennis' && roadDist(cx, cz) > 2) {
      const m = new T.Matrix4().makeRotationY(-angle + Math.PI / 2)
      m.scale(new T.Vector3(clamp(d / 11, 0.66, 1.33), 1, 1))
      nets.push(m.setPosition(cx, ground(cx, cz) - 0.15, cz))
    }
  }
  instanced(scene, assets, 'seaWall', solid, walls)
  // A single bounding sphere for every mooring on the entire waterfront
  // submitted all of them at every street, including both shadow passes.
  const tiles = new Map()
  for (const m of mooring) {
    const x = m.elements[12],
      z = m.elements[14]
    const k = Math.floor(x / 240) * 2048 + Math.floor(z / 240)
    if (!tiles.has(k)) tiles.set(k, [])
    tiles.get(k).push(m)
  }
  const piers = []
  for (const tile of tiles.values()) {
    const mesh = instanced(scene, assets, 'bollard', solid, tile)
    mesh.computeBoundingSphere()
    mesh.layers.set(3)
    piers.push(mesh)
  }
  instanced(scene, assets, 'tennisNet', solid, nets)
  const mat = solid.clone()
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec3 parcel;varying vec3 plot;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nplot=parcel;')
    s.fragmentShader =
      'varying vec3 plot;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      {
        vec2 q=abs(plot.xy);
        float channel=plot.z;
        if(channel<.5){
          float plank=fract(plot.x*4.8);
          float fade=1.-smoothstep(10.,89.,length(vViewPosition));
          diffuseColor.rgb*=1.-fade*(.42*step(plank,.066)+.069*sin(floor(plot.x*4.8)*27.18));
        }else if(channel>1.5&&channel<6.5){
          vec2 edge=abs(q-.474);
          float distField=min(edge.x,edge.y*.62);
          if(channel<2.5){
            distField=min(distField,abs(q.y-.369));
            if(q.y<.37)distField=min(distField,abs(q.x-.256));
            if(q.x<.26)distField=min(distField,q.y);
          }else if(channel<3.5||channel>5.5){
            distField=min(distField,min(q.x,.64*abs(length(plot.xy*vec2(1.6,1.))-.132)));
            diffuseColor.rgb*=1.-.082*step(.5,fract(plot.x*8.));
            if(q.y<.252)distField=min(distField,abs(q.x-.316));
            if(q.x>.316)distField=min(distField,abs(q.y-.252));
          }else if(channel<4.5){
            float field=length(vec2(plot.x,plot.y+.26));
            diffuseColor.rgb=mix(vec3(.52,.195,.097),diffuseColor.rgb,smoothstep(.235,.25,field));
          }
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.87,.76),1.-smoothstep(.003,.003+fwidth(distField),distField));
        }else if(channel>6.5){
          diffuseColor.rgb*=1.+.036*sin(3.*plot.y+sin(plot.x+plot.y));
        }
      }
    `,
      )
  }
  scene.add(leisure.finish(mat, 'Parks and piers'))
  return (p) => {
    for (const group of piers) {
      const { center, radius } = group.boundingSphere
      group.visible = (p.x - center.x) ** 2 + (p.z - center.z) ** 2 < (radius + 260) ** 2
    }
  }
}
