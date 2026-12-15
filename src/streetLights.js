import * as T from 'three'

// Rasterize nearby stationary lights when a block streams in. A metre per
// texel is enough for the broad, diffuse pools. Alpha stores the elevation
// of the dominant source so a storefront won't light the floors above it.
const size = 384
const bytes = new Uint8Array(size * size * 4)
const lights = new T.DataTexture(bytes, size, size, T.RGBAFormat)
lights.magFilter = lights.minFilter = T.LinearFilter
export const streetLightMap = { value: lights }
export const streetLightOrigin = { value: new T.Vector2() }
export function startLights(p) {
  streetLightOrigin.value.set(Math.round(p.x) - size / 2, Math.round(p.z) - size / 2)
  bytes.fill(0)
  lights.needsUpdate = true
}
const colors = [
  [1, 0.677, 0.323],
  [0.427, 0.783, 1],
  [1, 0.483, 0.213],
  [1, 0.24, 0.174],
  [0.946, 0.856, 0.679],
  [0.451, 0.29, 0.88],
]
export function pool(x, z, y, width, power, style = 0) {
  x -= streetLightOrigin.value.x
  z -= streetLightOrigin.value.y
  if (x < -width || x > size + width || z < -width || z > size + width) return
  const color = colors[style % colors.length]
  const base = T.MathUtils.clamp(Math.round((y + 12) * 0.75), 0, 255)
  const r2 = width * width
  for (let j = Math.max(0, Math.floor(z - width)); j <= Math.min(size - 1, z + width); j++) {
    const dz = j + 0.5 - z
    for (let i = Math.max(0, Math.floor(x - width)); i <= Math.min(size - 1, x + width); i++) {
      const dx = i + 0.5 - x
      const falloff = 1 - (dx * dx + dz * dz) / r2
      if (falloff <= 0) continue
      const gain = power * 255 * falloff * falloff * falloff
      const k = 4 * (i + j * size)
      if (gain > Math.max(bytes[k], bytes[k + 1], bytes[k + 2])) bytes[k + 3] = base
      for (let ch = 0; ch < 3; ch++) bytes[k + ch] = Math.min(255, bytes[k + ch] + gain * color[ch])
    }
  }
}

export const streetLightGLSL = /* glsl */ `
uniform sampler2D streetLightMap;
uniform vec2 streetLightOrigin;
vec3 streetRadiance(vec3 p){
  vec2 uv=(p.xz-streetLightOrigin)/${size}.;
  if(bayDusk<.003||any(greaterThan(abs(uv-.5),vec2(.498))))return vec3(0.);
  vec4 field=texture2D(streetLightMap,uv);
  float height=field.a*340.-12.;
  float attenuation=1.-smoothstep(3.,9.,abs(height-p.y));
  return field.rgb*attenuation*(.37*bayDusk+.772*bayNight);
}
`

// Analytic pools on the road for nearby moving headlights and brake lamps.
// Cars behind a hill or on a different deck fail the elevation comparison.
const count = 8
export const trafficPose = { value: Array.from({ length: count }, () => new T.Vector4()) }
export const trafficShape = { value: Array.from({ length: count }, () => new T.Vector4()) }
const candidates = []
export function movingLights(g, cars, patrol) {
  candidates.length = 0
  const sample = (c) => {
    if (c.active === false || c.mode === 'park' || !c.lens) return
    const r = (c.x - g.p.x) ** 2 + (c.z - g.p.z) ** 2
    if (r < 65 ** 2) candidates.push({ c, r })
  }
  for (const car of cars) sample(car)
  for (const car of patrol) sample(car)
  candidates.sort((a, b) => a.r - b.r)
  for (let i = 0; i < count; i++) {
    const shape = trafficShape.value[i]
    if (i >= candidates.length) {
      shape.set(0, 0, 0, 0)
      continue
    }
    const { c, r } = candidates[i]
    const [front] = c.lens
    trafficPose.value[i].set(c.x, c.z, -Math.sin(c.yaw), -Math.cos(c.yaw))
    const scale = 1 - T.MathUtils.smoothstep(r, 39 ** 2, 65 ** 2)
    shape.set(c.y, Math.sin(c.pitch), c === g.p ? -front : front, (c.brake ? 1 : 0.264) * scale)
  }
}

export const beamGLSL = /* glsl */ `
uniform vec4 trafficPose[${count}], trafficShape[${count}];
vec3 roadBeams(vec3 p,float dark){
  vec2 glow=vec2(0.);
  for(int i=0;i<${count};i++){
    vec4 pose=trafficPose[i],shape=trafficShape[i];
    if(shape.z==0.)break;
    vec2 offset=p.xz-pose.xy;
    float along=dot(offset,pose.zw);
    float across=abs(dot(offset,vec2(-pose.w,pose.z)));
    float d=along-abs(shape.z);
    float vertical=abs(p.y-shape.x-along*shape.y);
    float valid=1.-smoothstep(.81,2.42,vertical);
    if(d>0.&&shape.z>0.){
      float width=.51+.276*d;
      float lateral=(across-.711)/width;
      float energy=smoothstep(.3,3.6,d)*(1.-smoothstep(8.,23.,d));
      glow.x+=valid*energy*exp(-lateral*lateral)*min(1.,shape.w*4.);
    }else{
      vec2 uv=vec2((across-.673)*.91,(-along-abs(shape.z)-.31)*.52);
      glow.y+=shape.w*valid*exp(-dot(uv,uv));
    }
  }
  return vec3(1.,.81,.49)*glow.x*dark+vec3(.96,.037,.005)*glow.y*(.12+.88*dark);
}`
