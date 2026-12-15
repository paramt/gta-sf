import { pool } from './streetLights.js'
import * as T from 'three'
import { ground, roadDist, venues, clamp } from './city.js'

const businesses = [
  'ROAST   &   RYE',
  'THE  CABLE  ROOM',
  'FILM   SUPPLY',
  'PACIFIC  BAKERY',
  'NORTH / SOUTH',
  'STILL  LIFE',
  'GREEN  VALLEY',
  'PIZZA  ALTA',
  'METRO   CINEMA',
  'CLOUD  NINE',
  'WEEKEND  BOOKS',
  'ORCHID  ROOM',
  'SUNSET   STUDIO',
  'HEART  OF  THE  CITY',
  'CROSS  STREET',
  'PHOTO  LAB',
  'GOLD   COAST',
  'HOTEL  PEARL',
  'BLUE  WILLOW',
  'OLIVE  MARKET',
  'THE   PLAYHOUSE',
  'WEST  END  DELI',
  'BOXCAR  RECORDS',
  'PETAL  &  STEM',
  'LOST   HORIZON',
  'SUNDAY  ROAST',
  'BAY  CITY  RADIO',
  'LUCKY  BIRD',
  'BAYVIEW  OPTICS',
  'CINNAMON',
  'PETRICHOR',
  'PASTA   BAR',
  'HALF   LIGHT',
  'ORANGE   BLOSSOM',
  'RIDGE   CYCLES',
  'VELVET  LOUNGE',
]
function lettering(template) {
  const strip = document.createElement('canvas')
  strip.width = 768
  strip.height = 64 * businesses.length
  const ctx = strip.getContext('2d')
  ctx.fillStyle = '#fff0c5'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [i, text] of businesses.entries()) {
    ctx.font = i % 3 === 1 ? 'bold 53px Georgia' : 'bold 51px Arial'
    ctx.fillText(text, 384, i * 64 + 34, 727)
  }
  const map = new T.CanvasTexture(strip)
  map.flipY = false
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const materials = new T.MeshBasicMaterial({ map, alphaTest: 0.4, side: T.DoubleSide })
  const geometry = template.clone(),
    p = geometry.attributes.position
  geometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      Array.from({ length: p.count }, (_, i) => [p.getX(i) + 0.5, 0.5 - p.getY(i)]).flat(),
      2,
    ),
  )
  geometry.setAttribute('row', new T.InstancedBufferAttribute(new Float32Array(320), 1))
  materials.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute float row;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vMapUv.y=(vMapUv.y+row)/${businesses.length}.;
    `,
      )
  }
  const labels = new T.InstancedMesh(geometry, materials, 320)
  labels.name = 'Business signs'
  return labels
}
export function storefronts(scene, assets, paint, gx, gz) {
  const labels = lettering(assets.label.geometry)
  const groups = Array.from({ length: 6 }, (_, i) => {
    const m = new T.InstancedMesh(assets['retail' + i].geometry, paint, 118)
    m.name = 'Street shops'
    m.castShadow = m.receiveShadow = true
    return m
  })
  const protectedBuildings = new Set(venues.map((v) => v.building))
  scene.add(...groups, labels)
  const scale = new T.Vector3(),
    m = new T.Matrix4()
  const row = labels.geometry.attributes.row
  function visit(p, b) {
    if (b.venue || b.h < 6.5 || b.r < 7 || protectedBuildings.has(b)) return
    if (Math.abs(p.x - b.x) > 157 + b.r || Math.abs(p.z - b.z) > 157 + b.r) return
    const n = b.ends?.[0] ?? b.n
    for (let i = 0; i < n; i++) {
      const x = gx(b, i),
        z = gz(b, i)
      const dx = gx(b, (i + 1) % n) - x,
        dz = gz(b, (i + 1) % n) - z
      const len = Math.hypot(dx, dz)
      if (len < 7.84) continue
      const c = -dx / len,
        s = dz / len
      const count = Math.min(14, Math.round(len / 11))
      for (let j = 0; j < count; j++) {
        const px = x + (dx * (j + 0.5)) / count,
          pz = z + (dz * (j + 0.5)) / count
        if ((p.x - px) ** 2 + (p.z - pz) ** 2 > 149 ** 2) continue
        const setback = roadDist(px, pz)
        if (setback < 1.8 || setback > 11.45 || roadDist(px + s * 3, pz + c * 3) > setback - 2.36) continue
        const variation = (b.offset + i * 19 + j * 13) % businesses.length
        const obj = groups[variation % 6]
        if (labels.count >= 320 || obj.count >= 118) return
        const y = ground(px, pz)
        pool(px + 2.36 * s, pz + 2.36 * c, y, 7.5, 0.546, variation % 6)
        const width = clamp(len / count / 10, 0.65, 1.49)
        const angle = Math.atan2(s, c)
        obj.setMatrixAt(
          obj.count++,
          m
            .makeRotationY(angle)
            .scale(scale.set(width, 1, 1))
            .setPosition(px + s * 0.024, y, pz + c * 0.024),
        )
        row.setX(labels.count, variation)
        labels.setMatrixAt(
          labels.count++,
          m
            .makeRotationY(angle)
            .scale(scale.set(7.8 * width, 0.621, 1))
            .setPosition(px + s * 0.34, y + 3.035, pz + c * 0.34),
        )
      }
    }
  }
  return {
    start() {
      labels.count = 0
      for (const m of groups) m.count = 0
    },
    visit,
    finish() {
      for (const m of [labels, ...groups]) {
        m.visible = m.count > 0
        m.instanceMatrix.needsUpdate = true
        if (m.visible) m.computeBoundingSphere()
      }
      row.needsUpdate = true
    },
  }
}
