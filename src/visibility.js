// A moving ortho height map from the same walls used for collisions. It estimates
// how much of the sky reaches a point between buildings, even behind the camera.
import * as T from 'three'
import { footprints, trees } from './city.js'
export const skylineOrigin = { value: new T.Vector2() }
export const skylineField = { value: null }

export function visibility(lots) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')
  const top = new T.CanvasTexture(canvas)
  top.flipY = false
  top.minFilter = T.LinearMipmapLinearFilter
  skylineField.value = top
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 48
  const ink = stamp.getContext('2d')
  const gradient = ink.createRadialGradient(24, 24, 0, 24, 24, 23)
  gradient.addColorStop(0, '#00ffff')
  gradient.addColorStop(0.16, '#00d89f')
  gradient.addColorStop(0.38, '#00a80e')
  gradient.addColorStop(0.61, '#004d00')
  gradient.addColorStop(1, '#000000')
  ink.fillStyle = gradient
  ink.fillRect(0, 0, 48, 48)
  let ox = Infinity,
    oz = Infinity
  function building(b) {
    if (Math.max(Math.abs(b.x - ox), Math.abs(b.z - oz)) > b.r + 257) return
    ctx.fillStyle = 'rgb(' + Math.round((b.y + b.h) * 0.5) + ' 0 0)'
    ctx.beginPath()
    let start = 0
    for (const end of b.ends || [b.n]) {
      for (let i = start; i < end; i++) {
        const x = b.x + footprints.getInt16(b.offset + 4 * i, true) * 0.1
        const z = b.z + footprints.getInt16(b.offset + 4 * i + 2, true) * 0.1
        if (i === start) ctx.moveTo(x, z)
        else ctx.lineTo(x, z)
      }
      start = end
      ctx.closePath()
    }
    ctx.fill('evenodd')
  }
  return (p) => {
    if (Math.max(Math.abs(p.x - ox), Math.abs(p.z - oz)) < 52) return
    ox = Math.round(p.x / 8) * 8
    oz = Math.round(p.z / 8) * 8
    skylineOrigin.value.set(ox, oz)
    ctx.setTransform(2, 0, 0, 2, 512 - ox * 2, 512 - oz * 2)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = 'black'
    ctx.fillRect(ox - 256, oz - 256, 512, 512)
    for (const b of lots.tall) building(b)
    for (const tile of lots.tiles)
      if (Math.max(Math.abs(ox - tile.x), Math.abs(oz - tile.z)) < 446)
        for (const b of tile.items) building(b)
    ctx.globalCompositeOperation = 'lighter'
    for (let k = 0; k < trees.length; k += 3) {
      const x = trees[k] * 0.25,
        z = trees[k + 1] * 0.25
      if (Math.abs(ox - x) < 266 && Math.abs(oz - z) < 266) ctx.drawImage(stamp, x - 5, z - 5, 10, 10)
    }
    top.needsUpdate = true
  }
}

export const ambientGLSL = /* glsl */ `
  uniform sampler2D skylineField;
  uniform vec2 skylineOrigin;
  float scanSide(vec2 uv, float y, vec2 dir){
    vec2 scale=dir/512.;
    float a=textureLod(skylineField,uv+scale*2.,.6).r*510.-y;
    float b=textureLod(skylineField,uv+scale*9.,2.2).r*510.-y;
    float c=textureLod(skylineField,uv+scale*24.,3.25).r*510.-y;
    return max(smoothstep(.7,7.,a)*1.26,max(smoothstep(3.,16.,b),smoothstep(9.,49.,c)*.63));
  }
  float openness(vec3 p,vec3 n){
    vec2 uv=(p.xz-skylineOrigin)*(.001953125)+.5;
    float radius=max(abs(uv.x-.5),abs(uv.y-.5));
    if(radius>.43)return 1.;
    vec2 axis=normalize(n.xz+vec2(.00032,.00025));
    vec2 wing=vec2(axis.y,-axis.x);
    vec2 o=uv+n.xz*.0026;
    float h=p.y+.7;
    float horizon=scanSide(o,h,axis)+scanSide(o,h,wing)+scanSide(o,h,-wing);
    horizon+=scanSide(o,h,-axis)*max(n.y,0.);
    vec2 tree=textureLod(skylineField,uv,.44).gb;
    float occluded=clamp(.175*horizon+.28*tree.x+.31*tree.y,.0,.81);
    return 1.-occluded*(1.-smoothstep(.26,.427,radius));
  }
`
