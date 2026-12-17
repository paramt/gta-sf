import { districtLight, sunAtlas } from './sunlight.js'
import { streetView } from './instances.js'
import { refreshDue } from './graphics.js'
import { streetLightMap, streetLightOrigin, streetLightGLSL } from './streetLights.js'
import * as T from 'three'
import { heights, ground as terrainHeight } from './city.js'
import { textures } from './textures.js'
import { cityProbe, wetness } from './radiance.js'

export const sunDirection = new T.Vector3()
export const sunVisibility = { value: 1 }
// The primary floating-point render target can retain scene radiance.
// Rear-view mirrors and the streets' moving cube probe remain display encoded.
export const linearPass = { value: false }

// Follow the sun towards the surveyed skyline. This stops the Pacific from
// reflecting the solar disc through the hills at the mouth of the Bay.
function solarAccess(eye, direction) {
  if (!heights || direction.y > 0.56) return 1
  const inv = 1 / Math.hypot(direction.x, direction.z)
  const sx = direction.x * inv,
    sz = direction.z * inv
  const projection = direction.y * inv
  let margin = 1
  for (let d = 12; d < 7300; d = d * 1.047 + 9) {
    const y = terrainHeight(eye.x + sx * d, eye.z + sz * d)
    margin = Math.min(margin, projection - (y - eye.y) / d)
  }
  return T.MathUtils.smoothstep(margin, -0.028, 0.017)
}

// Two scales of detail packed into a single tiled texture. Red carries broad
// variations in roughness, green carries fine independent grain.
function weatherMap() {
  const size = 512
  const pixels = new Uint8Array(size * size * 2)
  let seed = 3451
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const values = Float32Array.from({ length: size * size }, rand)
  const at = (x, y, mask) => values[(x & mask) + (y & mask) * size]
  function noise(x, y, mask) {
    const i = Math.floor(x),
      j = Math.floor(y)
    const a = x - i,
      b = y - j
    const u = a * a * (3 - 2 * a),
      v = b * b * (3 - 2 * b)
    return (
      ((1 - u) * at(i, j, mask) + u * at(i + 1, j, mask)) * (1 - v) +
      ((1 - u) * at(i, j + 1, mask) + u * at(i + 1, j + 1, mask)) * v
    )
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = x + size * y
      let w = 0.445,
        k = 8,
        density = 0
      const u = x / size,
        v = y / size
      for (let o = 0; o < 6; o++, k *= 2, w *= 0.57) {
        const layer = noise(u * k, v * k, k - 1)
        density += w * layer
      }
      pixels[i * 2] = Math.min(255, Math.max(0, (density - 0.11) * 313))
      pixels[i * 2 + 1] = values[i] * 255
    }
  }
  const tex = new T.DataTexture(pixels, size, size, T.RGFormat)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

function depthMap() {
  // Eight meters per pixel in the real-world survey. Keep just the shallow
  // shelf around sea level, quantized to a few centimeters per step.
  const n = heights ? 2049 : 1
  const data = new Uint8Array(n * n)
  if (heights) {
    for (let i = 0; i < data.length; i++) data[i] = Math.max(0, Math.min(255, 217 + heights[i] * 1.18))
  }
  const map = new T.DataTexture(data, n, n, T.RedFormat)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// One periodic patch of choppy water for use at several physical scales. Build
// it once from a directional wave spectrum. Fourier differentiation preserves
// the phase relationship between surface slopes and the breaking crests.
function swellMap() {
  const n = 256,
    half = n / 2
  const rg = new Float32Array(n * n * 2)
  const table = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    table[i * 2] = Math.cos((i * Math.PI * 2) / n)
    table[i * 2 + 1] = Math.sin((i * Math.PI * 2) / n)
  }
  function fft(offset, stride) {
    for (let i = 1, j = 0; i < n; i++) {
      let bit = half
      while (j & bit) {
        j ^= bit
        bit >>= 1
      }
      j ^= bit
      if (i >= j) continue
      const a = offset + i * stride,
        b = offset + j * stride
      const re = rg[a],
        im = rg[a + 1]
      rg[a] = rg[b]
      rg[a + 1] = rg[b + 1]
      rg[b] = re
      rg[b + 1] = im
    }
    for (let k = 1; k < n; k *= 2) {
      for (let i = 0; i < n; i += k * 2) {
        for (let j = 0; j < k; j++) {
          const a = offset + (i + j) * stride,
            b = a + k * stride,
            t = (j * n) / k
          const re = rg[b] * table[t] - rg[b + 1] * table[t + 1]
          const im = rg[b] * table[t + 1] + rg[b + 1] * table[t]
          rg[b] = rg[a] - re
          rg[b + 1] = rg[a + 1] - im
          rg[a] += re
          rg[a + 1] += im
        }
      }
    }
  }
  let seed = 3185041
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const kx = i < half ? i : i - n,
        kz = j < half ? j : j - n
      const k2 = kx * kx + kz * kz
      if (!k2) continue
      const alignment = (kx * 0.937 + kz * 0.349) ** 2 / k2
      const directional = 0.056 + 0.944 * alignment ** 2
      const power = (directional * Math.exp(-19 / k2 - k2 * 0.000129)) / (k2 * k2)
      const magnitude = Math.sqrt(-2 * Math.log(1 - random()) * power)
      const phase = random() * Math.PI * 2,
        ptr = 2 * (i + j * n)
      rg[ptr] = magnitude * Math.cos(phase)
      rg[ptr + 1] = magnitude * Math.sin(phase)
    }
  for (let i = 0; i < n; i++) fft(i * n * 2, 2)
  for (let i = 0; i < n; i++) fft(i * 2, n * 2)
  const pixels = new Uint8Array(n * n * 4)
  const value = (x, z) => rg[((x & (n - 1)) + (z & (n - 1)) * n) * 2]
  const pack = (v) => Math.max(0, Math.min(255, Math.round(127.5 + v * 127.5)))
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const h = value(i, j)
      const x0 = value(i - 1, j),
        x1 = value(i + 1, j),
        z0 = value(i, j - 1),
        z1 = value(i, j + 1)
      const m = 4 * (i + n * j)
      pixels[m] = pack((x0 - x1) * 2.01)
      pixels[m + 1] = pack((z0 - z1) * 2.01)
      pixels[m + 2] = pack(h * 1.22)
      pixels[m + 3] = pack((4 * h - x0 - x1 - z0 - z1) * 3.418)
    }
  const map = new T.DataTexture(pixels, n, n, T.RGBAFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

const common = /* glsl */ `
  uniform bool bayLinear;
  uniform vec3 baySun;
  uniform float bayDusk, bayNight;
  uniform float bayVisibility;
  uniform vec3 bayHorizon;
  vec3 airColor(float alignment) {
    float f=max(0.,alignment);
    float f3=f*f*f;
    float f6=f3*f3;
    vec3 dust=mix(vec3(1.,.957,.882),vec3(1.,.648,.376),bayDusk);
    dust=mix(dust,vec3(.297,.324,.428),bayNight);
    return mix(bayHorizon,dust,.73*f6*f6+.24*f3);
  }
  vec3 finishColor(vec3 col){
    // Stable subpixel noise suppresses banding. Keep the grading invariant
    // across cube faces so car paint and glazing never reflect a lens edge.
    float dither=fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    return col+(dither-.5)/255.;
  }
`

const weather = /* glsl */ `
  uniform sampler2D bayMap,bayDaySky,bayDuskSky,bayNightSky;
  uniform float bayTime;

  // Upper hemispheres of Sunflowers, Industrial Sunset and Qwantani Moonrise
  // (CC0, Poly Haven). Align each measured solar elevation with the key light
  // while preserving the horizon and zenith. Azimuth wraps at the back.
  vec3 panorama(vec3 ray,float mip){
    float anchor=smoothstep(.36,.987,dot(ray,baySun));
    float angle=atan(ray.z,ray.x+1.e-8);
    float u=.60054+angle*.159154943;
    float y=max(.0001,ray.y);
    float h=max(.0001,length(ray.xz));
    float v=atan(y,h)*.636619772;
    vec2 wind=vec2(sin(.011*bayTime),sin(.017*bayTime+.78));
    vec2 shift=wind*vec2(.009,.008)*smoothstep(.0,.189,y)*(1.-anchor)*(1.-bayNight);
    vec3 c=vec3(0.);
    if(bayDusk<1.){
      float dayV=mix(v,atan(y*1.016,h)*.636619772,anchor);
      c+=textureLod(bayDaySky,vec2(u-.32215,dayV)+shift,mip).rgb*(1.-bayDusk);
    }
    if(bayDusk>bayNight){
      float duskV=v-.01326*anchor*smoothstep(.0,.053,v);
      vec3 evening=textureLod(bayDuskSky,vec2(u+.42144,duskV)+shift,mip).rgb;
      evening*=mix(vec3(1.053,.848,.656),vec3(.531,.56,.809),smoothstep(.007,.39,y));
      c+=evening*(bayDusk-bayNight);
    }
    if(bayNight>0.){
      float moonV=v-.10079*anchor*smoothstep(.0,.209,v);
      c+=textureLod(bayNightSky,vec2(u+.42093,moonV),mip).rgb*bayNight;
    }
    vec3 color=sRGBTransferOETF(vec4(c,1.)).rgb;
    // Let the photographic sky approach the same air color as the distant
    // terrain when the lens is high above the hills.
    float veil=1.-smoothstep(.004,.136+.018*bayNight,ray.y);
    float disc=anchor*smoothstep(.002,.064,ray.y);
    return mix(color,airColor(dot(ray,baySun)),veil*(1.-.655*disc));
  }
`

const skyFragment = /* glsl */ `
  varying vec3 skyDirection;
  ${common}
  ${weather}
  void main(){
    vec3 dir=normalize(skyDirection);
    vec3 sky=panorama(dir,0.);
    float angle=length(dir-baySun);
    vec3 sunlight=mix(vec3(1.,.940,.784),vec3(1.,.542,.186),bayDusk);
    sunlight=mix(sunlight,vec3(.486,.661,1.),bayNight);
    float halo=.091*exp(-9.89*angle)+.283*exp(-56.*angle);
    sky+=sunlight*halo*(1.-.608*bayNight)*(.46+.54*bayVisibility);
    // Solar disc spans about half a degree. The outer glow is an exposure
    // effect and stays independent of the disc's angular size.
    float radius=mix(.0056,.0068,bayDusk);
    float edge=max(fwidth(angle)*.71,.00034);
    float disc=1.-smoothstep(radius-edge,radius+edge,angle);
    sky=mix(sky,mix(vec3(1.,.991,.928),vec3(.921,.968,1.),bayNight),disc);
    if (bayNight>.001) {
      vec2 st=dir.xz/(.65+max(0.,dir.y))*413.;
      vec2 cell=floor(st);
      float intensity=textureLod(bayMap,(cell+.5)/512.,0.).g;
      vec2 shift=fract(cell*vec2(.754877,.56984)+intensity)-.5;
      float star=1.-smoothstep(.011,.216,length(fract(st)-.5-shift*.59));
      sky+=star*step(.985,intensity)*bayNight*smoothstep(.045,.44,dir.y)*(.23+.071*cos(cell.x+bayTime*1.26));
    }
    gl_FragColor=vec4(finishColor(sky),1.);
    if(bayLinear){
      gl_FragColor=sRGBTransferEOTF(gl_FragColor);
      gl_FragColor.rgb+=sunlight*(disc*8.+halo*1.22)*(1.-.93*bayNight)*bayVisibility;
    }
  }
`

const seaFragment = /* glsl */ `
  varying vec3 seaWorld;
  ${common}
  ${weather}
  uniform mat4 bayGolden, bayOakland;
  uniform sampler2D bayDepth,baySwell;
  uniform samplerCube bayProbe;
  uniform float bayWet;

  // Intersect the reflected ray with each actual bridge's center plane. This
  // gives rippled tower, lamp and deck reflections without a second scene pass.
  vec3 crossing(vec3 water, mat4 local, vec3 plane, vec3 dir, vec2 slope, bool golden) {
    if (local[3].w<.5) return water;
    vec3 v = (local*vec4(dir,0.)).xyz;
    vec3 p = (local*vec4(plane,1.)).xyz;
    float limit = golden ? 1180.085 : 1405.23;
    float under = abs(p.x+baySun.x*17.);
    if (abs(p.z)<limit) water *= .72+.28*smoothstep(4.,48.,under);
    if (p.x*v.x>=0. || abs(v.x)<.001) return water;
    float t = -p.x/v.x;
    if (t>3700.) return water;
    vec3 q = p+t*v;
    q.yz += slope*vec2(.087,.038)*clamp(t,45.,560.);
    float z = abs(q.z);
    if (z>limit || q.y>151.) return water;
    float mast = golden ? abs(z-640.) : min(abs(z-350.615),abs(z-1054.615));
    float support = 1.-smoothstep(q.y<0.?12.:5.,q.y<0.?17.:11.,mast);
    if(q.y>(golden?146.:84.))support=0.;
    if(golden && z>983. && q.y<0.)support=max(support,1.-smoothstep(2.,6.,abs(mod(z-984.+24.5,49.)-24.5)));
    float deck = 1.-smoothstep(5.,12.,abs(q.y+4.93));
    float anchor = golden ? abs(z-985.) : z*.63;
    if(q.y<9.)support=max(support,1.-smoothstep(10.,14.,anchor));
    vec3 reflected = golden ? vec3(.725,.187,.108) : vec3(.338,.426,.492);
    reflected *= 1.-bayNight*.51;
    float f=smoothstep(.017,.34,abs(v.x))*(1.-smoothstep(1350.,3700.,t));
    float mixRatio=max(deck,support)*.287*f;
    water=mix(water,reflected,mixRatio);
    float lamp=1.-smoothstep(.33,3.6,abs(mod(q.z+18.,36.)-18.));
    float streak=exp(-abs(q.y-9.)*.028);
    vec3 glow=golden ? vec3(1.,.425,.183) : vec3(.378,.664,1.);
    water+=glow*streak*f*lamp*(.19*bayDusk+.25*bayNight);
    return water;
  }
  void main(){
    vec3 ray=seaWorld-cameraPosition;
    float dist=max(length(ray),.001);
    vec3 dir=ray/dist;
    vec2 p=seaWorld.xz;
    vec2 drift=vec2(.0037,.0084)*bayTime;
    vec2 wind=vec2(.94,.342);
    mat2 crossWind=mat2(.507,-.862,.862,.507);
    mat2 local=mat2(.895,.446,-.446,.895);
    // Dominant wavelengths of 11 m, 3.3 m, 0.9 m and 0.21 m, each
    // travelling at its deep-water phase velocity. Fold steep wave faces.
    vec4 a=texture2D(baySwell,p/58.-wind*bayTime*.0719)*2.-1.;
    vec4 b=texture2D(baySwell,crossWind*p/16.9-wind*bayTime*.133)*2.-1.;
    vec4 c=texture2D(baySwell,local*p/4.81-wind*bayTime*.243)*2.-1.;
    vec4 d=texture2D(baySwell,p/1.129-wind*bayTime*.526)*2.-1.;
    vec2 w=a.xy*(.97+.26*a.w)+(b.xy*crossWind)*.913+(c.xy*local)*.804+d.xy*.661;
    float coast=1.-smoothstep(-6250.,-5220.,p.x);
    float roughness=.172+.044*coast+.038*bayWet;
    vec3 normal=normalize(vec3(w.x*roughness,1.,w.y*roughness));
    vec3 ref=reflect(dir,normal);
    float spec=max(0.,dot(ref,baySun));
    float facing=max(0.,dot(dir,baySun));
    float nDotV=clamp(-dot(dir,normal),0.,1.);
    float fresnel=.021+.944*pow(1.-nDotV,5.);
    float glancing=1.-smoothstep(.0,.12,-dir.y);
    // A cube capture can supply the nearby piers and shoreline. Distant
    // reflections follow the photo sky and large bridge silhouettes.
    vec3 sky=panorama(normalize(vec3(ref.x,abs(ref.y)+.014,ref.z)),2.4+glancing);
    float localScene=1.-smoothstep(47.,439.,dist);
    if(localScene>.001){
      vec3 captured=textureLod(bayProbe,ref,1.11+bayWet*.46).rgb;
      float valid=step(.029,dot(captured,vec3(1.)));
      sky=mix(sky,captured,valid*localScene*.84);
    }
    float turbulence=texture2D(bayMap,p*.000893+drift*.043).r;
    float kelp=smoothstep(.26,.681,turbulence);
    vec3 deep=mix(vec3(.049,.217,.277),vec3(.109,.359,.361),kelp);
    deep=mix(deep,vec3(.157,.193,.245),bayDusk);
    deep=mix(deep,vec3(.022,.042,.069),bayNight);
    float backLight=(.73+.224*a.z+.101*b.z)*(.765+.426*max(0.,dot(normal,baySun)));
    vec3 water=mix(deep*backLight,sky,.121+fresnel*(.829-.277*glancing));
    vec3 shine=mix(vec3(1.,.935,.852),vec3(1.,.648,.346),bayDusk);
    shine=mix(shine,vec3(.508,.625,.817),bayNight);
    vec2 flatSun=normalize(baySun.xz);
    float path=max(.0,dot(normalize(dir.xz+vec2(.0001)),flatSun));
    float scattered=pow(path,43.)*(.105+.187*bayDusk)*(1.-bayNight*.77);
    float sparkle=pow(spec,1294.)*2.91+pow(spec,332.)*.43;
    float shaft=pow(path,76.)*smoothstep(.081,.39,dot(w,flatSun))*(.18+.32*bayDusk);
    float solar=.023+.977*bayVisibility;
    water+=shine*((sparkle*(1.-.37*bayNight)+shaft)*solar+scattered*(.243+.757*solar));
    float caps=smoothstep(.763,1.19,.14*a.z+.4*a.w+.35*b.w+.42*c.w+.18*d.w);
    water=mix(water,shine*.92,caps*(.256+.52*coast));
    vec2 shelfUV=(p/8.+1024.5)/2049.;
    float shallow=texture2D(bayDepth,shelfUV).r;
    if(shallow>.53 && max(abs(p.x),abs(p.y))<8191.) {
      // Shallows use the exact bathymetry of the measured terrain. Long
      // wind streaks break on the ocean side, smaller ones inside the Bay.
      vec3 foamColor=mix(vec3(.946,.968,.968),vec3(.962,.807,.716),bayDusk);
      foamColor=mix(foamColor,vec3(.278,.343,.453),bayNight);
      vec3 emerald=mix(vec3(.188,.533,.517),vec3(.321,.378,.425),bayDusk);
      emerald=mix(emerald,vec3(.084,.11,.156),bayNight);
      float light=smoothstep(.53,.854,shallow);
      float swell=texture2D(bayMap,p*vec2(.027,.007)-drift*.73).r;
      float spray=texture2D(bayMap,p*.183+drift*1.21).g;
      float phase=p.x*.48-p.y*.082-bayTime*1.67+4.261*swell+b.z*.54;
      float crest=smoothstep(.617,.993,cos(phase))*(.47+swell*.56);
      float line=smoothstep(.817,.851,shallow+a.z*.041+.017*cos(bayTime*1.119));
      float foam=clamp(.59*line+light*crest*mix(.17,.812,coast),0.,1.);
      water=mix(water,emerald,.419*light);
      water=mix(water,foamColor,foam*(.55+spray*.43));
    }
    vec3 reflected=vec3(dir.x,-dir.y,dir.z);
    water=crossing(water,bayGolden,seaWorld,reflected,w,true);
    water=crossing(water,bayOakland,seaWorld,reflected,w,false);
    float mist=1.-exp(-dist*.000197-dist*dist*.000000014);
    water=mix(water,airColor(facing)+shine*.061*pow(facing,8.),mist);
    gl_FragColor=vec4(finishColor(water),1.);
    if(bayLinear)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
  }
`

function skyAndSea(scene, assets, uniforms) {
  const sky = new T.Mesh(
    assets.sky.geometry,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
      varying vec3 skyDirection;
      void main() {
        skyDirection=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }
    `,
      fragmentShader: skyFragment,
    }),
  )
  sky.name = 'Firmament'
  sky.frustumCulled = false
  sky.renderOrder = 105
  const sea = new T.Mesh(
    assets.sea.geometry,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      vertexShader: /* glsl */ `
      varying vec3 seaWorld;
      void main(){
        vec4 worldPos=modelMatrix*vec4(position,1.);
        seaWorld=worldPos.xyz;
        gl_Position=projectionMatrix*viewMatrix*worldPos;
      }
    `,
      fragmentShader: seaFragment,
    }),
  )
  sea.name = 'Pacific'
  sea.geometry.computeBoundingBox()
  sea.scale.setScalar(42000 / sea.geometry.boundingBox.max.x)
  sea.frustumCulled = false
  sea.renderOrder = 70
  scene.add(sky, sea)
}

// The bridge cutout follows actual baluster spacing in object space. Reuse
// that spacing in the sun's depth pass so railings cast perforated shadows.
const railCutout = /* glsl */ `
  if(bayLamp>.5 && abs(fract(bayLocal.z*5.32)-.5)>.106)discard;
`
const cableVertex = /* glsl */ `
  #include <begin_vertex>
  bayLocal=position;
  bayLamp=_lamp;
  if(_lamp<-.5){
    // The four edge tags are supplied by Blender. Widen only those
    // suspenders that would intermittently miss the screen's pixel centers.
    float distanceToEye=length((modelViewMatrix*vec4(position,1.)).xyz);
    float extra=clamp(bayPixel*distanceToEye*.704-.098,0.,.58);
    if(_lamp> -2.5)transformed.x+=(_lamp> -1.5?extra:-extra);
    else transformed.z+=(_lamp> -3.5?extra:-extra);
  }
`
function bridgeDepth() {
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  depth.customProgramCacheKey = () => 'pier-shadow'
  depth.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute float _lamp; varying float bayLamp; varying vec3 bayLocal;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nbayLocal=position;bayLamp=_lamp;',
      )
    s.fragmentShader =
      'varying float bayLamp; varying vec3 bayLocal;\n' +
      s.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n' + railCutout,
      )
  }
  return depth
}
const architectureHeader = /* glsl */ `
  varying vec3 bayLocal;
  varying float bayLamp;
  uniform sampler2D bayMap,bayAggregate,bayPaving,bayWall,bayTar,bayTarNormal,bayTarRough;
  uniform samplerCube bayProbe;
  uniform float bayTime,bayWet;
  float bayGrain(vec2 p){return texture2D(bayMap,p/512.).g-.5;}
  vec3 bayBounce(vec3 direction,float lod){
    vec3 image=textureLod(bayProbe,direction,lod).rgb;
    return image*image;
  }
`
const stoneDetails = /* glsl */ `
  #include <normal_fragment_maps>
  vec3 faceNormal=normal*mat3(viewMatrix);
  vec3 at=cameraPosition+bayRay;
  bool roof=abs(faceNormal.y)>.718;
  vec2 wallUV=roof?at.xz:vec2(abs(faceNormal.x)>.71?at.z:at.x,at.y);
  float distanceFade=1.-smoothstep(78.,390.,length(bayRay));
  if(bayLamp<.5||bayLamp>7.5){
    // Fine pits, mortar and rain staining. The broad run-off streaks are
    // mapped vertically so their orientation stays consistent across corners.
    float grit=texture2D(bayWall,wallUV/4.768).g;
    float mottling=texture2D(bayAggregate,wallUV*vec2(.13,.043)).g;
    float rain=texture2D(bayMap,wallUV*vec2(.033,.0028)).r;
    float dirty=clamp((.26-mottling)*1.04+.49*(rain-.53),0.,.61);
    float steps=abs(fract(bayLocal.y/.862)-.5);
    float seam=(1.-smoothstep(.006,.025,steps))*distanceFade;
    float patina=clamp(.839+grit*.588+(mottling-.123)*.44-.34*dirty,.532,1.39);
    diffuseColor.rgb*=mix(1.,patina,distanceFade)*(1.-.186*seam);
    diffuseColor.rgb*=.838+.162*smoothstep(.05,1.352,bayLocal.y);
    float detail=bayGrain(wallUV*24.34);
    normal=normalize(normal+vec3(.074*detail,.046*detail,0.)*distanceFade);
  }
`
const bridgeMaterials = /* glsl */ `
  #include <normal_fragment_maps>
  ${railCutout}
  float across=abs(bayLocal.x);
  float along=abs(bayLocal.z);
  float height=bayLocal.y;
  float distanceFade=1.-smoothstep(34.,187.,length(bayRay));
  vec3 faceNormal=normal*mat3(viewMatrix);
  vec3 at=cameraPosition+bayRay;
  vec2 st=bayLocal.xz;
  float rough=.7;
  bool roadway=across<9.59&&height<.061&&height>-.021;
  bool concrete=height<-.915||diffuseColor.r<diffuseColor.g*1.61;
  if(roadway){
    vec2 uv=at.xz/4.26;
    vec3 scan=texture2D(bayTar,uv).rgb;
    float fine=dot(scan,vec3(.213,.718,.069));
    float slab=texture2D(bayAggregate,at.xz/22.).g;
    float variable=bayGrain(st*.106)*.52+bayGrain(st*1.41)*.28+bayGrain(st*12.5)*.19;
    rough=texture2D(bayTarRough,uv).r;
    vec3 base=mix(vec3(fine),scan,.38)*vec3(.461,.488,.519);
    base*=clamp(.726+slab*1.95+variable*.613,.41,1.44);
    // Paint belongs to separate faces raised slightly above the deck.
    float paint=smoothstep(.005,.021,height);
    float chips=bayGrain(st*1.17)*.29+bayGrain(st*39.)*.57;
    float cover=paint*mix(.774,.946,smoothstep(-.12,.14,chips));
    diffuseColor.rgb=mix(base,diffuseColor.rgb*(.767+.42*chips),cover)*(1.-.261*bayWet);
    vec2 slope=(texture2D(bayTarNormal,uv).xy*2.-1.)*.381*distanceFade;
    faceNormal=normalize(faceNormal+vec3(slope.x,0.,slope.y));
    normal=mat3(viewMatrix)*faceNormal;
  }else{
    vec2 uv=abs(faceNormal.y)>.714?at.xz:vec2(abs(faceNormal.x)>.708?at.z:at.x,at.y);
    float grain=texture2D(bayAggregate,uv*.341).r;
    float streak=texture2D(bayMap,uv*vec2(.041,.004)).r;
    float weathering=(streak-.5)*.28+(grain-.119)*.67;
    float rim=1.-smoothstep(0.,.049,abs(fract(height*.385)-.5));
    if(concrete){
      float pores=texture2D(bayPaving,uv*.364).r;
      diffuseColor.rgb*=clamp(.79+weathering+pores*1.305,.47,1.48);
      diffuseColor.rgb*=1.-.131*rim*distanceFade;
    }else{
      float bolt=1.-smoothstep(.003,.047,length(fract(uv*1.623)-.5));
      diffuseColor.rgb*=clamp(.944+weathering+.071*bayGrain(uv*31.)-.41*bolt,.517,1.179);
      diffuseColor.rgb*=1.-.064*bayWet;
    }
    diffuseColor.rgb*=.82+.18*smoothstep(.17,2.34,abs(height));
  }
`

// Road-scale detail is evaluated in bridge space so every light and expansion
// joint stays registered when the crossing is rotated to its real bearing.
function bridgeDetail(goldenGate) {
  return /* glsl */ `
    float laneWidth=${goldenGate ? '3.2' : '3.16667'};
    float mastDistance=${goldenGate ? 'abs(along-640.)' : 'min(abs(along-1054.615),abs(along-350.615))'};
    vec3 amber=${goldenGate ? 'vec3(1.,.461,.128)' : 'vec3(.422,.642,1.)'};
    float lit=mix(.42*bayDusk,1.,bayNight);
    vec2 offset=vec2(across-7.68,mod(along+18.,36.)-18.);
    if(roadway){
      float fine=texture2D(bayMap,st*.169).g;
      float patches=texture2D(bayMap,st*.00384).r-.5;
      float lane=abs(mod(across,laneWidth)-laneWidth*.5);
      float wear=1.-smoothstep(.061,.527,abs(lane-.854));
      float seam=1.-smoothstep(.017,.086,abs(mod(along+24.,48.)-24.));
      float close=1.-smoothstep(24.,127.,length(bayRay));
      float edge=1.-.378*smoothstep(8.39,9.68,across);
      outgoingLight *= edge*(1.+.237*patches+close*((fine-.5)*.34-.144*wear-.587*seam));
      vec3 reflected=reflect(normalize(bayRay),faceNormal);
      float grazing=pow(1.-clamp(-dot(normalize(bayRay),faceNormal),0.,1.),4.);
      float sheen=.024+grazing*.069+.081*(1.-rough)+.047*bayWet;
      outgoingLight+=sheen*bayBounce(reflected,5.-bayWet*2.314)*(.74+.24*wear);
      outgoingLight += amber*(.036+.156*exp(-dot(offset,offset)*.015))*lit;
      float streak=exp(-offset.x*offset.x*1.82);
      outgoingLight+=amber*.052*lit*streak*(.3+fine);
    }else if(!concrete){
      float gloss=max(.0,dot(reflect(normalize(bayRay),faceNormal),baySun));
      outgoingLight+=vec3(.078,.061,.039)*pow(gloss,27.)*(1.-.89*bayNight);
    }
    if (lit>.001) {
      if(abs(bayLocal.y-9.92)<.051 && abs(offset.x)<1. && abs(offset.y)<.37)
        outgoingLight+=amber*lit*2.1;
      float y=bayLocal.y;
      float spill=exp(-dot(offset,offset)*.027);
      if(y>.13)outgoingLight+=amber*lit*spill*.166*(1.-smoothstep(4.,10.,y));
      float cone=exp(-.12*abs(across-13.42));
      float high=smoothstep(1.,23.,y);
      float wash=cone*(.045+.37*exp(-y*.008))*(1.-smoothstep(5.,17.,mastDistance));
      vec3 accent=${goldenGate ? 'vec3(1.,.113,.024)' : 'vec3(.199,.512,1.)'};
      outgoingLight+=accent*lit*high*(wash+.034);
      if(y>${goldenGate ? '145.' : '83.2'})outgoingLight+=vec3(1.39,.12,.025)*lit;
    }
  `
}

// A pair of low-cost batches adds a soft halo around each deck light. Use
// the existing Blender contact quad as an animated camera-facing sprite.
function bridgeLamps(obj, geometry, uniforms, goldenGate) {
  const matrix = new T.Matrix4()
  const lights = new T.ShaderMaterial({
    uniforms: { ...uniforms, bridgePose: { value: matrix } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      uniform mat4 bridgePose;
      varying vec2 offset;
      varying float viewDistance;
      void main(){
        vec4 view = modelViewMatrix*bridgePose*instanceMatrix*vec4(0.,0.,0.,1.);
        offset=position.xz*2.;
        viewDistance=max(0.,-view.z);
        view.xy+=offset*vec2(4.2,3.1)*min(2.4,1.+viewDistance*.00138);
        view.z+=.38;
        gl_Position=projectionMatrix*view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float bayDusk,bayNight;
      varying vec2 offset;
      varying float viewDistance;
      void main(){
        float r=dot(offset,offset);
        float alpha=exp(-r*6.)*.226+exp(-r*25.)*.424+exp(-r*165.)*1.23;
        alpha*=mix(.45*bayDusk,1.,bayNight)*(1.-smoothstep(720.,2350.,viewDistance));
        vec3 amber=${goldenGate ? 'vec3(1.,.634,.242)' : 'vec3(.416,.692,1.)'};
        gl_FragColor=vec4(amber,alpha);
      }
    `,
  })
  lights.forceSinglePass = true
  const half = goldenGate ? 31 : 38
  const points = new T.InstancedMesh(geometry, lights, (2 * half + 1) * 2)
  points.frustumCulled = false
  const m = new T.Matrix4()
  let k = 0
  for (let j = -half; j <= half; j++) {
    for (const side of [-1, 1]) points.setMatrixAt(k++, m.makeTranslation(side * 7.68, 9.841, j * 36))
  }
  points.name = 'Bridge lamps'
  obj.add(points)
  const local = goldenGate ? uniforms.bayGolden.value : uniforms.bayOakland.value
  return () => {
    points.visible = uniforms.bayDusk.value > 0.001 && (!obj.isInstancedMesh || obj.count > 0)
    if (obj.isInstancedMesh && obj.count === 0) {
      local.elements[15] = 0
      return
    }
    if (obj.isInstancedMesh) obj.getMatrixAt(0, matrix)
    obj.updateWorldMatrix(true, false)
    local.multiplyMatrices(obj.matrixWorld, matrix).invert()
  }
}

// Leaves occupy the upper three quarters of the tree atlas. Keep bark and
// twigs anchored. Each planting gets its own phase and a shared gentle breeze.
const canopyWind = /* glsl */ `
  #include <begin_vertex>
  bayLeaf = 1.-step(.753,uv.y);
  float phase=position.x*.69+position.y*.33+position.z*.61;
  #ifdef USE_INSTANCING
    phase+=dot(instanceMatrix[3].xz,vec2(.154,.115));
  #endif
  float wind=sin(bayTime*1.44+phase)+.33*sin(bayTime*3.26+phase*2.);
  float give=bayLeaf*smoothstep(.026,.68,.753-uv.y);
  transformed.xz+=give*vec2(.063*wind,.023*sin(phase+.6*bayTime));
  transformed.y+=give*.026*sin(bayTime*4.17+phase);
`
const barkRelief = /* glsl */ `
  #include <normal_fragment_maps>
  // Estimate the rough surface of the bole from the high-frequency bark
  // albedo. World derivatives keep this stable as the tree is scaled.
  vec3 texelX=dFdx(vViewPosition),texelY=dFdy(vViewPosition);
  float bark=diffuseColor.g*.048*(1.-bayLeaf);
  vec3 bx=cross(texelY,normal),by=cross(normal,texelX);
  float det=dot(texelX,bx);
  vec3 bevel=dFdx(bark)*bx+dFdy(bark)*by;
  normal=normalize(normal+sign(det)*bevel/(abs(det)+.000002));
`
const canopyLight = /* glsl */ `
  float transmission=max(0.,dot(baySun,normalize(bayRay)));
  float through=.63*pow(transmission,4.)+.19;
  float glitter=pow(max(.0,dot(reflect(normalize(bayRay),normal*mat3(viewMatrix)),baySun)),21.);
  outgoingLight+=diffuseColor.rgb*bayLeaf*through*vec3(1.04,1.,.62)*(1.-.87*bayNight);
  outgoingLight+=vec3(.033,.043,.031)*glitter*bayLeaf*(1.-.91*bayNight);
  #include <opaque_fragment>
`

// The Blender meshes store a stable seed for each pane and a light type on
// clock faces, letters, beacons, floodlights and illuminated architectural trim.
const landmarkLight = /* glsl */ `
  float lamps=mix(.38*bayDusk,1.,bayNight);
  vec3 warm=vec3(1.,.548,.221);
  if(bayLamp<.5){
    float wash=.036+.114*exp(-.052*abs(bayLocal.y-11.));
    outgoingLight+=warm*diffuseColor.rgb*wash*lamps;
  }else if(bayLamp<2.5){
    vec3 reflected=reflect(normalize(bayRay),normal*mat3(viewMatrix));
    float glint=max(0.,dot(reflected,baySun));
    outgoingLight+=vec3(.097,.164,.23)*max(0.,reflected.y+.17)*(1.-bayNight);
    outgoingLight+=vec3(.718,.524,.316)*pow(glint,62.)*(1.-bayNight);
    float fresnel=pow(1.-abs(dot(faceNormal,normalize(bayRay))),4.);
    float room=bayLamp-1.;
    vec3 ref=bayBounce(reflected,.72+(1.-distanceFade)*2.12);
    float blinds=1.-smoothstep(.071,.187,abs(fract(bayLocal.y*6.72)-.5));
    float curtains=step(.54,fract(room*5.55));
    float floorShadow=1.-.217*curtains*blinds*distanceFade;
    outgoingLight=mix(outgoingLight,ref*vec3(.709,.844,.953),clamp(.354+.51*fresnel,0.,.891))*floorShadow;
    vec3 tint=mix(warm,vec3(.476,.672,1.),step(.91,room));
    outgoingLight+=tint*step(.683,room)*lamps*(.218+.434*fract(room*8.))*floorShadow;
  }else if(bayLamp<3.5){
    outgoingLight+=warm*lamps*(bayLocal.y>40.?.932:.309);
  }else if(bayLamp<4.5){
    outgoingLight+=vec3(1.6,1.42,1.1)*lamps;
  }else if(bayLamp<5.5){
    float beam=dot(normalize(bayRay.xz),vec2(cos(bayTime),sin(bayTime)));
    outgoingLight+=warm*lamps*(.518+1.86*pow(abs(beam),24.));
  }else if(bayLamp<6.5){
    outgoingLight+=lamps*vec3(2.,.112,.025)*smoothstep(-.33,.192,sin(bayTime*3.65));
  }else if(bayLamp<7.5){
    float w=.5+.5*sin(bayTime*.361+atan(bayLocal.z,bayLocal.x)*4.+bayLocal.y*.44);
    outgoingLight+=lamps*mix(vec3(.107,.31,.71),vec3(.061,.72,.79),w);
  }else if(bayLamp<8.5){
    outgoingLight+=lamps*vec3(.131,.179,.235);
  }else if(bayLamp<9.5){
    outgoingLight+=lamps*vec3(.87,.526,.175);
  }else{
    outgoingLight+=lamps*vec3(.984,.071,.014);
  }
  #include <opaque_fragment>
`

/**
 * Preserve the game's material effects in the main view and probes.
 * The height term keeps distant hilltops and upper skyscrapers above the fog.
 * Only patch materials in this scene. Other renderers (e.g. garage) are local.
 */
function grade(uniforms, assets, lamps) {
  const shadowChunk = T.ShaderChunk.shadowmap_pars_fragment.replace(
    'return mix( 1.0, shadow, shadowIntensity );',
    'return mix(1.,shadow,shadowIntensity*(1.-smoothstep(.346,.497,max(abs(shadowCoord.x-.5),abs(shadowCoord.y-.5)))));',
  )
  const prepared = new WeakMap()
  const seen = new WeakSet()
  const monument = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const branches = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.296,
    map: assets.treeA?.material?.map || null,
  })
  const haze = /* glsl */ `
    #ifdef USE_FOG
    {
      float dist = length(bayRay);
      vec3 ray = bayRay/max(.001,dist);
      float alignment = dot(ray,baySun);
      float landHeight = cameraPosition.y + bayRay.y;
      float marine = 1.-smoothstep(15.,205.,landHeight);
      float above = 1.-smoothstep(130.,540.,landHeight);
      float scatter = dist*(.000104+.000071*marine+.000092*max(0.,alignment));
      scatter += dist*dist*.000000013;
      scatter *= .59+.41*above;
      float haze = 1.-exp(-scatter);
      vec3 color = gl_FragColor.rgb;
      float luma = dot(color,vec3(.239,.661,.100));
      color = mix(vec3(luma),color,.978);
      if(bayLinear){
        // Diffuse sky light in the marine layer. Blend along the ray before
        // exposure so that distant lights can still bloom through the haze.
        vec3 air=sRGBTransferEOTF(vec4(airColor(alignment),1.)).rgb;
        gl_FragColor.rgb=mix(color,air,haze*(.81-.32*bayDusk+.25*bayNight));
      }else{
        color += vec3(.003,.005,.009)*(1.-min(1.,luma));
        gl_FragColor.rgb=finishColor(mix(color, airColor(alignment),haze));
      }
    }
    #endif
  `
  function material(m, crossing) {
    if (!m || seen.has(m) || !m.fog || m.isShaderMaterial || m.isSpriteMaterial) return
    seen.add(m)
    const prepare = m.onBeforeCompile
    const leaves = m !== branches && m.map && m.map === assets.treeA?.material?.map
    const id =
      m.customProgramCacheKey() + (crossing || (leaves ? 'leaves' : m === monument ? 'monument' : ''))
    m.customProgramCacheKey = () => 'bay-air-v1:' + id
    m.onBeforeCompile = function (s, r) {
      prepare.call(this, s, r)
      if (!s.vertexShader.includes('#include <fog_vertex>')) return
      Object.assign(s.uniforms, uniforms)
      s.vertexShader =
        'varying vec3 bayRay;\n' +
        s.vertexShader.replace('#include <fog_vertex>', 'bayRay = mvPosition.xyz * mat3(viewMatrix);')
      s.fragmentShader =
        'varying vec3 bayRay;\n' +
        common +
        streetLightGLSL +
        s.fragmentShader
          .replace(
            '#include <opaque_fragment>',
            `
            outgoingLight+=streetRadiance(bayRay+cameraPosition)*diffuseColor.rgb;
            #include <opaque_fragment>
          `,
          )
          .replace('#include <fog_fragment>', haze)
          .replace(
            '#include <colorspace_fragment>',
            `if(!bayLinear){
            vec3 peak=max(vec3(.0),gl_FragColor.rgb-.696);
            gl_FragColor.rgb=min(vec3(.696),gl_FragColor.rgb)+.337*peak/(.337+peak);
            gl_FragColor=sRGBTransferOETF(gl_FragColor);
          }`,
          )
          .replace('#include <shadowmap_pars_fragment>', shadowChunk)
      if (m.isMeshLambertMaterial || m.isMeshStandardMaterial) {
        s.fragmentShader =
          sunAtlas +
          s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          float shadeWide=districtShade(bayRay,normal*mat3(viewMatrix));
          outgoingLight*=mix(vec3(1.),vec3(.41,.489,.577),shadeWide*(1.-bayNight*.82));
          #include <opaque_fragment>
        `,
          )
      }
      if (leaves) {
        s.vertexShader =
          'varying float bayLeaf; uniform float bayTime;\n' +
          s.vertexShader.replace('#include <begin_vertex>', canopyWind)
        s.fragmentShader =
          'varying float bayLeaf;\n' +
          s.fragmentShader
            .replace('#include <normal_fragment_maps>', barkRelief)
            .replace('#include <opaque_fragment>', canopyLight)
      } else if (crossing || m === monument) {
        s.vertexShader =
          'varying vec3 bayLocal; attribute float _lamp; varying float bayLamp; uniform float bayPixel;\n' +
          s.vertexShader.replace(
            '#include <begin_vertex>',
            crossing ? cableVertex : '#include <begin_vertex>\n bayLocal=position; bayLamp=_lamp;',
          )
        const details = crossing
          ? bridgeDetail(crossing === 'bridge') + '\n#include <opaque_fragment>'
          : landmarkLight
        s.fragmentShader =
          architectureHeader +
          s.fragmentShader
            .replace('#include <normal_fragment_maps>', crossing ? bridgeMaterials : stoneDetails)
            .replace('#include <opaque_fragment>', details)
        if (crossing)
          s.fragmentShader = s.fragmentShader.replace(
            'float haze = 1.-exp(-scatter);',
            `
          if(bayLamp<-.5)scatter+=.925*smoothstep(118.,779.,dist);
          float haze=1.-exp(-scatter);`,
          )
      }
    }
    m.needsUpdate = true
  }
  return (obj) => {
    if (!obj.isMesh || prepared.get(obj) === obj.material) return
    if (
      obj.geometry.attributes.section ||
      obj.geometry.attributes._arch ||
      obj.geometry.attributes._lamp ||
      obj.name === 'Distant blocks'
    )
      obj.layers.enable(6)
    if (Array.isArray(obj.material)) obj.material.forEach((m) => material(m))
    else if (obj.geometry === assets.bridge?.geometry || obj.geometry === assets.bayBridge?.geometry) {
      const goldenGate = obj.geometry === assets.bridge?.geometry
      obj.material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
      obj.customDepthMaterial = bridgeDepth()
      material(obj.material, goldenGate ? 'bridge' : 'bayBridge')
      if (assets.contact) lamps.push(bridgeLamps(obj, assets.contact.geometry, uniforms, goldenGate))
    } else {
      if (obj.material !== monument && obj.geometry.attributes._lamp) obj.material = monument
      if (obj.geometry === assets.tree?.geometry && assets.treeFar) {
        obj.geometry = assets.treeFar.geometry
        obj.material = branches
      } else if (obj.geometry === assets.cypress?.geometry && assets.cypressFar) {
        obj.geometry = assets.cypressFar.geometry
        obj.material = branches
      }
      material(obj.material)
    }
    prepared.set(obj, obj.material)
  }
}

const sky = [0xbbd8ff, 0xb6b6d7, 0x7692ce].map((c) => new T.Color(c))
const ground = [0xf8d9b4, 0xdeaf9d, 0x74688e].map((c) => new T.Color(c))
const sunlight = [0xffedd7, 0xffac6a, 0xa3c1eb].map((c) => new T.Color(c))
const air = [0xd2dde3, 0xc49080, 0x2c3956].map((c) => new T.Color(c).convertLinearToSRGB())
const blend = (a, v) => (v === 2 ? a[2] : a[Math.floor(v)])
function lerpPalette(dest, palette, v) {
  dest.lerpColors(blend(palette, v), palette[Math.min(2, Math.floor(v) + 1)], v % 1)
}

export function environment(scene, renderer, assets) {
  // The city root stays at the origin. All passes see the same transforms,
  // including the six views rendered on arrival at a new location.
  scene.matrixWorldAutoUpdate = false
  const sun = new T.DirectionalLight()
  const ambient = new T.HemisphereLight()
  const texel = 144 / 2048
  scene.add(sun, sun.target, ambient)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  sun.castShadow = true
  sun.shadow.camera.layers.enable(3)
  sun.shadow.camera.layers.enable(4)
  Object.assign(sun.shadow.camera, { left: -72, right: 72, top: 72, bottom: -72, near: 1, far: 600 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.000054
  sun.shadow.normalBias = 0.048
  sun.shadow.radius = 1.18
  const longShadows = districtLight(scene, renderer)
  const uniforms = {
    ...longShadows.uniforms,
    bayLinear: linearPass,
    bayMap: { value: weatherMap() },
    bayDepth: { value: depthMap() },
    bayGolden: { value: new T.Matrix4().multiplyScalar(0) },
    bayOakland: { value: new T.Matrix4().multiplyScalar(0) },
    bayDaySky: { value: textures['sky-day'] },
    bayDuskSky: { value: textures['sky-dusk'] },
    bayNightSky: { value: textures['sky-night'] },
    baySwell: { value: swellMap() },
    bayAggregate: { value: textures.aggregate },
    bayPaving: { value: textures.walk },
    bayWall: { value: textures.stucco },
    bayTar: { value: textures.asphalt },
    bayTarNormal: { value: textures['asphalt-n'] },
    bayTarRough: { value: textures['asphalt-r'] },
    streetLightMap,
    streetLightOrigin,
    bayProbe: cityProbe,
    bayWet: wetness,
    bayTime: { value: 0 },
    bayDusk: { value: 0 },
    bayNight: { value: 0 },
    baySun: { value: sunDirection },
    bayVisibility: sunVisibility,
    bayPixel: { value: 0.001 },
    bayHorizon: { value: new T.Color() },
  }
  skyAndSea(scene, assets, uniforms)
  const lamps = []
  const prepare = grade(uniforms, assets, lamps)
  const view = streetView()
  let currentView
  function process(obj) {
    prepare(obj)
    obj.updateView?.(currentView)
  }
  scene.fog = new T.FogExp2(0xd1dee8, 0.00023)
  let mode = null,
    lastTime = 0,
    lastShadow = -Infinity
  const frameSize = new T.Vector2()
  const center = new T.Vector3(),
    right = new T.Vector3(),
    up = new T.Vector3()
  return function update(p, t, night, camera, graphics, photoDt) {
    const goal = Math.min(2, Math.max(0, Number(night) || 0))
    const dt = photoDt ?? Math.max(0, Math.min(0.16, t - lastTime))
    lastTime = t
    mode = mode === null ? goal : T.MathUtils.damp(mode, goal, 3.7, dt)
    if (Math.abs(goal - mode) < 0.001) mode = goal
    const moon = (uniforms.bayNight.value = Math.max(0, mode - 1))
    const dusk = (uniforms.bayDusk.value = Math.min(1, mode))
    uniforms.bayTime.value = t
    uniforms.bayPixel.value =
      2 / Math.max(1, renderer.getDrawingBufferSize(frameSize).y * camera.projectionMatrix.elements[5])
    lerpPalette(ambient.color, sky, mode)
    lerpPalette(ambient.groundColor, ground, mode)
    lerpPalette(sun.color, sunlight, mode)
    lerpPalette(uniforms.bayHorizon.value, air, mode)
    scene.fog.color.copy(uniforms.bayHorizon.value).convertSRGBToLinear()
    ambient.intensity = 1.918 - 0.249 * dusk - 0.891 * moon
    sun.intensity = 3.38 - 0.71 * dusk - 1.89 * moon
    const direction = uniforms.baySun.value
      .set(-0.438 - 0.442 * dusk, 0.919 - 0.828 * dusk + 0.332 * moon, 0.899 - 1.377 * dusk)
      .normalize()
    sunVisibility.value = solarAccess(camera.position, direction)

    // Stabilize the shadow atlas on the light's texel grid rather than snapping
    // world coordinates. Changes in viewing direction do not rotate shadows.
    camera.getWorldDirection(center)
    currentView = view(camera)
    center.multiplyScalar(23)
    center.x += p.x
    center.y += p.y
    center.z += p.z
    right.set(direction.z, 0, -direction.x).normalize()
    up.crossVectors(direction, right)
    const snap = (axis) => {
      const d = axis.dot(center)
      center.addScaledVector(axis, Math.round(d / texel) * texel - d)
    }
    snap(right)
    snap(up)
    // Keep the previous shadow projection between refreshes. Rebuild it
    // immediately on travel or a large change in camera direction.
    sun.shadow.autoUpdate =
      refreshDue(t, lastShadow, graphics.shadowHz) ||
      sun.target.position.distanceToSquared(center) > 6 ** 2
    if (sun.shadow.autoUpdate) lastShadow = t
    sun.target.position.copy(center)
    sun.position.copy(center).addScaledVector(direction, 338)
    for (const obj of scene.children) {
      if (!obj.visible) continue
      obj.updateMatrixWorld()
      if (obj.children.length) obj.traverseVisible(process)
      else process(obj)
    }
    longShadows.update(p, direction, mode)
    for (const update of lamps) update()
  }
}
