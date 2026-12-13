import * as T from 'three'
import { assets } from './visuals.js'
import { heightAt, dist } from './city.js'
import { orientation } from './dynamics.js'

export function streetEffects(scene) {
  const glow = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { cyan: { value: 0 }, t: { value: 0 } },
    vertexShader: `
      varying float h;
      void main(){
        h=position.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying float h;
      uniform float cyan,t;
      void main(){
        vec3 tint=mix(vec3(1.,.7,.1),vec3(.13,.84,1.),cyan);
        float alpha=(1.-smoothstep(.0,2.6,h))*.46+.38*(1.-smoothstep(.06,.12,abs(h-.18)));
        gl_FragColor=vec4(tint,alpha*(.92+.08*sin(t*6.)));
      }`,
  })
  const post = new T.Mesh(assets.checkpoint.geometry, glow)
  post.frustumCulled = false
  scene.add(post)
  const marks = new T.InstancedMesh(
    assets.tracks.geometry,
    new T.MeshBasicMaterial({
      color: 0x131420,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    240,
  )
  marks.count = 0
  marks.frustumCulled = false
  scene.add(marks)
  const scratch = new T.Object3D()
  const disc = document.createElement('canvas')
  disc.width = disc.height = 32
  const ctx = disc.getContext('2d')
  const gradient = ctx.createRadialGradient(16, 16, 1, 16, 16, 16)
  gradient.addColorStop(0, '#fff')
  gradient.addColorStop(1, '#ffffff00')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 32, 32)
  const map = new T.CanvasTexture(disc)
  const clouds = Array.from({ length: 32 }, () => {
    const obj = new T.Sprite(
      new T.SpriteMaterial({ map, transparent: true, depthWrite: false, color: 0xece5dd }),
    )
    obj.visible = false
    scene.add(obj)
    return obj
  })
  let index = 0,
    c = 0,
    last = null
  return (g, dt) => {
    const p = g.p
    post.visible = !!g.target
    if (post.visible) {
      const { x, z } = g.target
      post.position.set(x, heightAt(x, z) + 0.07, z)
      const { pitch, roll } = orientation({ x, z, yaw: 0 })
      post.rotation.set(pitch, 0, roll)
      post.scale.setScalar(g.onFootJob ? 0.38 : 1)
      glow.uniforms.cyan.value = g.action ? 0 : 1
      glow.uniforms.t.value = g.t
    }
    for (const s of clouds) {
      if (!s.visible) continue
      s.age += dt
      s.position.y += dt * 1.1
      s.scale.setScalar(0.36 + s.age * 2.65)
      s.material.opacity = 0.61 * (1 - s.age / 0.72)
      if (s.age > 0.72) s.visible = false
    }
    if (g.walking || !p.skid) {
      last = null
      return
    }
    const x = p.x + Math.sin(p.yaw) * 1.45,
      z = p.z + Math.cos(p.yaw) * 1.45
    const d = last ? dist(last, { x, z }) : 0.43
    if (d < 0.35) return
    const a = last && d < 3 ? Math.atan2(last.x - x, last.z - z) : p.yaw
    scratch.position.set(x, heightAt(x, z) + 0.052, z)
    scratch.scale.z = Math.min(d + 0.12, 1.82)
    const { pitch, roll } = orientation({ x, z, yaw: a })
    scratch.rotation.set(pitch, a, roll, 'YXZ')
    scratch.updateMatrix()
    marks.setMatrixAt(index++ % 240, scratch.matrix)
    marks.count = Math.min(index, 240)
    marks.instanceMatrix.needsUpdate = true
    last = { x, z }
    for (let side of [-1, 1]) {
      const s = clouds[c++ % clouds.length]
      s.visible = true
      s.age = 0
      s.scale.setScalar(0.28)
      s.position.set(x + Math.cos(p.yaw) * 0.88 * side, p.y + 0.23, z - Math.sin(p.yaw) * 0.88 * side)
      s.material.opacity = 0.54
    }
  }
}
