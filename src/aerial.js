// Single 4 m overview, with a 2 by 2 kilometer working set from the 1 m
// air photos. The map shares the image cache with the world renderer.
import * as T from 'three'
import { loadAsset } from './loadAsset.js'
import coverage from '../tools/geo/aerial-stats.json' with { type: 'json' }

const available = new Set(coverage.tiles)
const loaded = new Map()
export let overview
export const distantSurvey = { value: null },
  nearSurvey = { value: null }
export const photoOrigin = { value: new T.Vector2(1e6, 1e6) }

async function decodeImage(src) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}
function image(name, ext = 'webp') {
  const embedded = document.getElementById('roof-' + name)
  return embedded
    ? decodeImage('data:image/' + (ext === 'jpg' ? 'jpeg' : 'webp') + ';base64,' + embedded.textContent)
    : loadAsset('roofs/' + name + '.' + ext, decodeImage)
}
export function loadRoof(col, row) {
  const name = col + '-' + row
  if (!available.has(name)) return Promise.resolve(null)
  const prev = loaded.get(name)
  if (prev) {
    loaded.delete(name)
    loaded.set(name, prev)
    return prev
  }
  // A wide pan can still be decoded by the map without retaining the entire city.
  if (loaded.size >= 20) loaded.delete(loaded.keys().next().value)
  const job = image(name).catch(() => {
    loaded.delete(name)
    return null
  })
  loaded.set(name, job)
  return job
}
function sampler(bitmap) {
  const tex = new T.Texture(bitmap)
  tex.flipY = false
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 2
  tex.needsUpdate = true
  return tex
}
let backing,
  current = null
export async function preloadSurvey() {
  overview = await image('overview', 'jpg')
  distantSurvey.value = sampler(overview)
  backing = document.createElement('canvas')
  backing.width = backing.height = 2048
  nearSurvey.value = sampler(backing)
}
export async function streamSurvey(p) {
  if (current && Math.abs(p.x - current.x) < 560 && Math.abs(p.z - current.z) < 560) return
  const center = (current = { x: Math.round(p.x / 1024) * 1024, z: Math.round(p.z / 1024) * 1024 })
  const x = center.x / 1024 + 7,
    z = center.z / 1024 + 7
  const bitmaps = await Promise.all([
    loadRoof(x, z),
    loadRoof(x + 1, z),
    loadRoof(x, z + 1),
    loadRoof(x + 1, z + 1),
  ])
  if (current !== center) return
  const c = backing.getContext('2d', { alpha: false })
  c.drawImage(overview, x * 256, z * 256, 512, 512, 0, 0, 2048, 2048)
  bitmaps.forEach((img, i) => {
    if (img) c.drawImage(img, (i & 1) * 1024, (i >> 1) * 1024, 1024, 1024)
  })
  photoOrigin.value.set(center.x - 1024, center.z - 1024)
  nearSurvey.value.needsUpdate = true
}

export const aerialGLSL = /* glsl */ `
uniform sampler2D distantSurvey,nearSurvey;
uniform vec2 photoOrigin;
vec3 orthophoto(vec2 p){
  vec2 uv=(p-photoOrigin)/2048.;
  vec3 farPhoto=texture2D(distantSurvey,p/16384.+.5).rgb;
  vec3 nearPhoto=texture2D(nearSurvey,uv).rgb;
  vec2 r=abs(uv-.5);
  return mix(nearPhoto,farPhoto,smoothstep(.43,.485,max(r.x,r.y)));
}
`
