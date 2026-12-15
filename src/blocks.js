// Beyond the high-detail radius, share vertices between walls and roofs. This
// preserves the complete Blender triangulation with 16 bytes per vertex.
import * as T from 'three'
import { footprints } from './city.js'
import { gx, gz, roofRise } from './stock.js'
import { distantSurvey } from './aerial.js'
import { release } from './terrain.js'

function shade() {
  const material = new T.MeshLambertMaterial({ flatShading: true, vertexColors: true, side: T.FrontSide })
  material.onBeforeCompile = (s) => {
    s.uniforms.overhead = distantSurvey
    s.fragmentShader =
      'uniform sampler2D overhead;\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec3 worldNormal=normal*mat3(viewMatrix);
      vec3 ws=bayRay+cameraPosition;
      vec3 photo=texture2D(overhead,ws.xz/16384.+.5).rgb;
      if(worldNormal.y>.25){
        diffuseColor.rgb=clamp(photo*.74+.037,vec3(.064),vec3(.624));
      }else{
        vec2 uv=vec2(dot(ws.xz,vec2(worldNormal.z,-worldNormal.x))*.419,ws.y*.301);
        vec2 pixel=max(vec2(.00001),fwidth(uv));
        vec2 end=uv+.5*pixel,begin=end-pixel;
        vec2 dim=vec2(.63,.651);
        vec2 mask=((floor(end)-floor(begin))*dim+min(dim,fract(end))-min(dim,fract(begin)))/pixel;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.041,.061,.075),clamp(mask.x*mask.y,0.,1.));
      }
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if(worldNormal.y<.2){
        float row=floor(ws.y*.301);
        outgoingLight+=vec3(.136,.073,.027)*bayNight*step(.69,fract(sin(row+vColor.x*34.6)*217.24));
      }
      #include <opaque_fragment>
    `,
        )
  }
  return material
}
function compress(items, material, finish, range) {
  let size = 0,
    length = 0
  const chosen = []
  for (const b of items) {
    if (b.special || b.h < range) continue
    chosen.push(b)
    size += b.nv + b.n
    length += b.nt * 3 + b.n * 6
  }
  if (!size) return null
  const xyz = new Float32Array(size * 3),
    rgb = new Uint8Array(size * 3)
  const faces = size > 65535 ? new Uint32Array(length) : new Uint16Array(length)
  let offset = 0,
    at = 0
  for (const b of chosen) {
    const tone = finish(b)
    const bottom = offset + b.nv
    for (let i = 0; i < b.nv; i++) {
      const k = (offset + i) * 3
      xyz[k] = gx(b, i)
      xyz[k + 1] = b.y + b.h + roofRise(b, i)
      xyz[k + 2] = gz(b, i)
      rgb[k] = tone.r * 255
      rgb[k + 1] = tone.g * 255
      rgb[k + 2] = tone.b * 255
      if (i < b.n) {
        const j = (bottom + i) * 3
        xyz[j] = xyz[k]
        xyz[j + 1] = b.y - 14
        xyz[j + 2] = xyz[k + 2]
        rgb[j] = rgb[k]
        rgb[j + 1] = rgb[k + 1]
        rgb[j + 2] = rgb[k + 2]
      }
    }
    for (let i = 0; i < 3 * b.nt; i++) {
      faces[at++] =
        offset + (b.nv > 256 ? footprints.getUint16(b.tri + i * 2, true) : footprints.getUint8(b.tri + i))
    }
    let start = 0
    for (const end of b.ends || [b.n]) {
      for (let i = start; i < end; i++) {
        const j = i + 1 === end ? start : i + 1
        faces[at++] = bottom + i
        faces[at++] = offset + j
        faces[at++] = bottom + j
        faces[at++] = bottom + i
        faces[at++] = offset + i
        faces[at++] = offset + j
      }
      start = end
    }
    offset += b.nv + b.n
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.BufferAttribute(rgb, 3, true))
  g.setIndex(new T.BufferAttribute(faces, 1))
  g.computeBoundingSphere()
  const mesh = new T.Mesh(g, material)
  mesh.name = 'Distant blocks'
  mesh.layers.set(3)
  mesh.matrixAutoUpdate = false
  return mesh
}

export function backdrop(scene, tiles, finish) {
  const material = shade()
  // Group distant blocks by four nearby parcels of terrain. Keep a single
  // indexed mesh for each group instead of a draw call for every lot.
  const regions = new Map()
  for (const tile of tiles) {
    const x = Math.floor(tile.x / 384) * 384 + 192,
      z = Math.floor(tile.z / 384) * 384 + 192
    const id = x * 32768 + z
    if (!regions.has(id)) regions.set(id, { tiles: [], x, z })
    regions.get(id).tiles.push(tile)
  }
  return (p, flight) => {
    const radius = flight ? 2210 : 1530
    for (const region of regions.values()) {
      const { x, z, tiles } = region
      const d = (p.x - x) ** 2 + (p.z - z) ** 2
      let bits = 0
      for (let i = 0; i < tiles.length; i++) if (!tiles[i].lod) bits |= 1 << i
      const threshold =
        d < (radius + (region.threshold === 4 ? 212 : 0)) ** 2
          ? 4
          : d < (flight ? 3060 : 2230) ** 2
            ? 13
            : Infinity
      if (bits === region.bits && threshold === region.threshold) continue
      if (region.mesh) release(scene, region.mesh)
      region.mesh = null
      region.bits = bits
      region.threshold = threshold
      if (bits && threshold < Infinity) {
        const list = tiles.flatMap((t) => (t.lod ? [] : t.items))
        region.mesh = compress(list, material, finish, threshold)
        if (region.mesh) scene.add(region.mesh)
      }
    }
  }
}
