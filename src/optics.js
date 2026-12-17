// Screen-space lighting. Retain scene-linear light and the original depth
// through reflections, glare and atmospheric scattering when supported.
import * as T from 'three'
import { sunDirection, sunVisibility, linearPass } from './atmosphere.js'
import { cityProbe } from './radiance.js'
import { textures } from './textures.js'
import { wetMirror } from './wetMirror.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const vertex = /* glsl */ `
  varying vec2 uvp;
  void main(){uvp=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const header = /* glsl */ `
  varying vec2 uvp;
  uniform sampler2D pixels, zMap;
  uniform vec2 texel, view;
  uniform float clipNear, clock, speed, rollOff, rain, mist, moon, dusk;
  uniform vec3 up,sunView;
  uniform float windscreen,visibleSun;
  uniform mat3 cameraBasis;
  uniform samplerCube cityProbe;
  uniform bool hdr;
  float noise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  float depth(vec2 p){return clipNear/max(1e-7,1.-texture2D(zMap,p).r*rollOff);}
  vec2 snapUV(vec2 p){return (floor(p/texel)+.5)*texel;}
  vec3 pos(vec2 p){return vec3((2.*p-1.)*view,-1.)*depth(p);}
  vec3 face(vec2 p,vec3 center){
    vec3 a=pos(p+vec2(texel.x,0.))-center;
    vec3 b=center-pos(p-vec2(texel.x,0.));
    vec3 c=pos(p+vec2(0.,texel.y))-center;
    vec3 d=center-pos(p-vec2(0.,texel.y));
    return normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
  }
  float luma(vec3 c){return dot(c,vec3(.263,.65,.087));}
`
const gather = /* glsl */ `
  // Interleaved spiral samples for near-field ambient occlusion. Work in view
  // space to keep the radius fixed in meters as the vehicle moves.
  void main(){
    vec2 sampleUV=snapUV(uvp);
    vec3 v=pos(sampleUV);
    float ao=0.;
    if(v.z> -135.){
      vec3 n=face(sampleUV,v);
      float r=clamp(-v.z*.11,.84,3.6);
      float angle=noise(gl_FragCoord.xy)*6.283;
      vec2 offset=vec2(cos(angle),sin(angle));
      vec2 radius=r/(view*(-2.*v.z));
      for(int i=0;i<14;i++){
        offset=mat2(-.7374,-.67549,.67549,-.7374)*offset;
        float f=(float(i)+1.)/14.;
        vec3 dv=pos(snapUV(sampleUV+radius*offset*(.038+f*f)))-v;
        float d=dot(dv,dv);
        ao+=max(0.,dot(dv,n)*inversesqrt(d+.0005)-.084)*max(0.,1.-d/(r*r));
      }
      ao=clamp(ao*.137,0.,.53)*(1.-smoothstep(70.,135.,-v.z));
    }
    vec3 light=vec3(0.);
    for(int i=0;i<8;i++){
      float a=float(i)*2.4;
      vec3 c=texture2D(pixels,uvp+texel*vec2(cos(a),sin(a))*(1.+float(i)*.97)).rgb;
      float lit=dot(c,vec3(.31,.53,.16));
      if(hdr){
        float peak=max(c.r,max(c.g,c.b));
        light+=min(c,vec3(7.))*smoothstep(.49-.21*moon,1.45-.52*moon,peak);
      }else light+=c*smoothstep(.63-moon*.28,1.,lit);
    }
    light*=.125;
    // Depth-weighted scattering from gaps between trees and buildings.
    // Evaluate this at reduced resolution, using the same kernel as the bloom.
    if(sunView.z<-.31&&visibleSun>.01&&moon<.96){
      vec2 sun=.5-.5*sunView.xy/(sunView.z*view);
      vec2 delta=sun-uvp;
      float alignment=max(0.,dot(normalize(v),sunView));
      float strength=smoothstep(.67,.99,alignment)*visibleSun*(1.-moon)*(1.-rain*.84);
      strength*=1.-smoothstep(.485,.831,max(abs(sun.x-.5),abs(sun.y-.5)));
      if(strength>.007){
        float vis=0.;
        float shift=noise(gl_FragCoord.xy+3.74);
        for(int i=0;i<13;i++){
          float t=(shift+float(i))*.076923;
          vec2 q=uvp+delta*t;
          float farSky=smoothstep(840.,7600.,depth(q));
          float edge=smoothstep(.0,.07,.5-max(abs(q.x-.5),abs(q.y-.5)));
          vis+=farSky*edge*(.37+t*t);
        }
        float flare=vis*strength*(.081+.10*dusk+.132*mist);
        if(hdr)flare*=1.49;
        light+=mix(vec3(1.,.92,.79),vec3(1.,.628,.279),dusk)*flare;
      }
    }
    gl_FragColor=vec4(light,ao);
  }
`
const finish = /* glsl */ `
  uniform sampler2D layers;
  uniform sampler2D pavement, asphaltNormal;
  uniform mat4 mirrorProject;
  uniform vec4 mirrorPlane;
  uniform float mirrorWeight;
  // Filter high-contrast diagonals along their tangent in the existing
  // resolve. This keeps the single-sample path free of a separate AA pass.
  uniform bool softenEdges;
  vec3 smoothEdge(vec2 p, vec3 color){
    float l=luma(texture2D(pixels,p-vec2(texel.x,0.)).rgb);
    float r=luma(texture2D(pixels,p+vec2(texel.x,0.)).rgb);
    float t=luma(texture2D(pixels,p+vec2(0.,texel.y)).rgb);
    float b=luma(texture2D(pixels,p-vec2(0.,texel.y)).rgb);
    vec2 edge=vec2(t-b,l-r);
    float span=max(abs(edge.x),abs(edge.y));
    if(span<max(.035,.24*luma(color)))return color;
    vec2 along=.74*texel*edge/span;
    vec3 neighbors=texture2D(pixels,p-along).rgb+texture2D(pixels,p+along).rgb;
    return mix(color,neighbors*.5,.57);
  }
  uniform vec3 eye;
  vec3 printFilm(vec3 rgb, vec3 glow, float r){
    // Wide veiling glare, a fine halation ring and a soft toe. A common
    // highlight scale retains the colour of neon tubes as they approach white.
    float hour=dusk-moon;
    vec3 x=max(vec3(0.),rgb+glow*(.089+.11*hour+.17*moon));
    x*=vec3(1.016,1.,.967)+vec3(.054,-.009,-.028)*hour+vec3(-.026,.001,.072)*moon;
    x*=1.045+.13*hour+.047*moon;
    float lum=luma(x);
    x=mix(vec3(lum),x,1.043-.062*moon);
    vec3 toe=vec3(.0024,.0054,.0091)*(1.-smoothstep(.019,.23,lum));
    x=max(x,vec3(0.));
    x*=.75+.32*smoothstep(.0,.19,lum);
    x+=toe;
    float peak=max(max(x.r,x.g),x.b);
    float knee=max(0.,peak-.49);
    float compressed=min(peak,.49)+.534*knee/(.534+knee);
    vec3 roll=x*compressed/max(peak,.001);
    vec3 channel=max(x-.49,vec3(0.));
    vec3 soft=min(x,vec3(.49))+.534*channel/(.534+channel);
    vec3 paper=mix(roll,soft,.68+.29*smoothstep(1.2,4.6,peak));
    paper*=1.037-.22*r*r;
    vec3 c=sRGBTransferOETF(vec4(paper,1.)).rgb;
    return c+.006*(noise(gl_FragCoord.xy)-.5);
  }
  // Trace a reflected view ray, then converge on its first depth crossing.
  vec3 puddle(vec3 v, vec3 n, vec2 center, vec3 env){
    vec3 ray=reflect(normalize(v),n);
    float reach=1.52;
    float d=.31;
    float prev=d;
    vec2 p=center;
    for(int i=0;i<14;i++){
      vec3 q=v+ray*d;
      if(q.z>-.32)break;
      p=.5-.5*q.xy/(q.z*view);
      if(any(greaterThan(abs(p-.5),vec2(.49))))break;
      float delta=-q.z-depth(p);
      if(delta>=0.&&delta<2.+d*.6){
        for(int j=0;j<4;j++){
          float a=.5*(d+prev);
          vec3 hit=v+ray*a;
          p=.5-.5*hit.xy/(hit.z*view);
          if(-hit.z-depth(p)>0.)d=a;else prev=a;
        }
        float w=smoothstep(.0,.094,.5-max(abs(p.x-.5),abs(p.y-.5)));
        return mix(env,texture2D(pixels,p).rgb,w*(1.-smoothstep(66.,160.,d)));
      }
      prev=d;d*=reach;
    }
    return env;
  }
  float drops(vec2 p,float rate){
    p*=vec2(175.,6.)*rate;
    p.y+=clock*(4.+2.*rate);
    p.x+=p.y*.03;
    vec2 q=floor(p);
    float s=noise(q*13.2);
    float x=fract(p.x)-s;
    float y=fract(p.y);
    return smoothstep(.81,1.,s)*exp(-x*x*44.-(y-.5)*(y-.5)*27.);
  }
  // Two scales of water collect differently on a sloping pane. Large drops
  // move down the glass as they grow, leaving small streaks in their wake.
  vec3 beads(vec2 uv,float scale,float t,float wipe){
    vec2 p=uv*scale;
    vec2 cell=floor(p);
    float seed=noise(cell*73.69);
    float life=fract(t*(.074+.18*seed)+seed*21.);
    vec2 center=vec2(.24+.52*fract(seed*134.54),.77-.52*life*life);
    vec2 dir=fract(p)-center;
    float radius=clamp(.19*sin(3.14159*life)*(.49+.64*fract(seed*6.17)),.024,.19);
    vec2 unit=dir/vec2(radius,radius*(1.+.26*life));
    float core=1.-smoothstep(.52,1.,dot(unit,unit));
    float trail=(1.-smoothstep(.01,.028,abs(dir.x)))*smoothstep(.015,.17,dir.y)*(1.-smoothstep(.16,.4,dir.y));
    float amount=step(.29,seed)*wipe;
    return vec3(unit*core,core+.24*trail)*amount;
  }
  vec3 windshield(vec3 color,vec2 uv){
    vec2 coord=(uv-vec2(.5,.215))*vec2(view.x/view.y,1.);
    float r=length(coord);
    float rim=smoothstep(.23,.72,r);
    float clear=clamp(.088+.86*rim+.12*sin(clock*.54),0.,1.);
    vec3 d=beads(coord,22.,clock,clear)+beads(coord,59.,clock*.78,clear)*.68;
    vec2 offset=d.xy*vec2(.017,.025);
    vec3 reflected=texture2D(pixels,uv+offset).rgb;
    float edge=length(d.xy);
    float sparkle=pow(clamp(dot(d.xy,vec2(-.84,.94))+.41,0.,1.),5.);
    color=mix(color,reflected,min(.92,d.z)*.88);
    color+=(.13*edge+.34*sparkle-.23*d.y)*d.z*vec3(.87,.9,1.);
    return color;
  }
  void main(){
    vec2 p=uvp;
    vec3 v=pos(p);
    float z=-v.z;
    float fog=mist*.014+rain*(hdr?.0038:.006);
    vec4 passColor=texture2D(pixels,p);
    vec3 c=softenEdges?smoothEdge(p,passColor.rgb):passColor.rgb;
    vec2 center=p-vec2(.5,.535);
    float r=length(center);
    float blur=clamp(speed*speed*.041,0.,.063)*smoothstep(.21,.69,r);
    if(blur>.001){
      vec3 tinted=vec3(0.);
      for(int i=0;i<6;i++)tinted+=texture2D(pixels,p-center*blur*float(i)*.16667).rgb;
      c=mix(c,tinted/6.,.82);
    }
    vec4 a=texture2D(layers,p+texel*vec2(1.24,1.24));
    vec4 b=texture2D(layers,p+texel*vec2(1.24,-1.24));
    vec4 d=texture2D(layers,p+texel*vec2(-1.24,1.24));
    vec4 e=texture2D(layers,p-texel*vec2(1.24,1.24));
    vec4 local=(a+b+d+e)*.25;
    c*=1.-local.a*(hdr?1.48:.86);
    vec3 bloom;
    if(hdr){
      // The bright-pass pyramid already contains low-pass filtered light at
      // each of these radii. Reuse it instead of sampling another spiral.
      bloom=local.rgb*.29+.31*textureLod(layers,p,2.41).rgb+
            .35*textureLod(layers,p,3.65).rgb+.27*textureLod(layers,p,5.1).rgb;
    }else{
      bloom=local.rgb*.45;
      for(int i=0;i<8;i++){
        float alpha=2.4*float(i);
        bloom+=texture2D(layers,p+texel*vec2(cos(alpha),sin(alpha))*(4.+float(i)*2.42)).rgb*.06875;
      }
    }
    vec3 sky=mix(vec3(.71,.78,.85),vec3(.839,.642,.589),dusk);
    sky=mix(sky,vec3(.152,.174,.258),moon);
    if(hdr)sky=sRGBTransferEOTF(vec4(sky,1.)).rgb;
    if(fog>.0001){
      float y=dot(normalize(v),up);
      float distanceFade=exp(-z*fog);
      if(rain>.001 && passColor.a<.97 && z<106. && y<.23){
        vec3 n=face(p,v);
        float wet=dot(up,n);
        if(wet>.844){
          float pool=1.-passColor.a;
          vec2 world=(cameraBasis*v+eye).xz;
          float mip=clamp(log2(z*.118),.1,3.7);
          vec2 slope=textureLod(asphaltNormal,world*.17,mip).rg-.5;
          slope+=.52*(textureLod(asphaltNormal,world*.051+clock*.002,mip).rg-.5);
          float rough=1.-pool;
          vec2 wave=slope*vec2(.049,.21)*(.31+rough);
          vec3 reflection=vec3(0.);
          float weight=0.;
          if(mirrorWeight>.001){
            vec4 hit=mirrorProject*vec4(v,1.);
            vec2 uv=.5+.5*hit.xy/max(hit.w,.01);
            float gap=abs(dot(mirrorPlane,vec4(v,1.)));
            float edge=.5-max(abs(uv.x-.5),abs(uv.y-.5));
            weight=mirrorWeight*smoothstep(.007,.072,edge)*(1.-smoothstep(.24,1.28,gap));
            weight*=1.-smoothstep(43.,73.,z);
            reflection=textureLod(pavement,uv+wave,.42+2.92*rough*rough+.27*mip).rgb;
          }
          if(weight<.999){
            vec3 rayN=normalize(n+vec3(wave*.65,0.));
            vec3 ray=cameraBasis*reflect(normalize(v),rayN);
            vec3 fallback=textureLod(cityProbe,ray,1.6).rgb;
            if(hdr)fallback=sRGBTransferEOTF(vec4(fallback,1.)).rgb;
            reflection=mix(puddle(v,rayN,p,fallback),reflection,weight);
          }
          float fresnel=.37+.63*pow(1.-max(0.,dot(n,normalize(-v))),4.);
          float strength=rain*clamp(7.*(wet-.844),0.,1.)*(1.-smoothstep(72.,104.,z));
          c=mix(c,mix(c*.8,reflection,fresnel*(pool*.84+.14)),strength);
        }
      }
      float density=mix(.91,.58,smoothstep(.06,.55,y));
      c=mix(c,sky,(1.-distanceFade)*density);
      c=mix(c,vec3(luma(c)),rain*(hdr?.072:.22)+mist*.11);
      c*=1.-rain*.085;
      vec2 streak=p;
      streak.x+=.043*p.y+speed*center.x*center.y*.63;
      c+=rain*vec3(.55,.62,.75)*(.15*drops(streak,1.)+.18*drops(streak,.57))*(hdr?.32:1.);
    }
    if(windscreen>.5&&rain>.025)c=mix(c,windshield(c,p),rain);
    if(hdr){
      gl_FragColor=vec4(printFilm(c,bloom,r),1.);
      return;
    }
    c+=bloom*(.117+.128*dusk+.28*moon)*(1.-c*.57);
    vec3 cool=vec3(.006,.028,.046);
    vec3 warm=vec3(1.04,1.008,.961);
    c=mix(c,c*warm+cool*(1.-smoothstep(.1,.62,luma(c))),.44*(1.-moon));
    // A gentle S curve preserves shadow color and highlight rolloff.
    c=mix(vec3(luma(c)),c,.938+.068*moon);
    c+=.178*c*(1.-c)*(c-.419);
    c=(c-.39)*(1.057-.034*moon)+.388;
    c=c*(1.045-.12*r*r);
    c+=.006*(noise(gl_FragCoord.xy)-.5);
    gl_FragColor=vec4(c,1.);
  }
`

// Thin lens bokeh. The separation of reciprocal depths gives a circle of
// confusion in screen space. Far highlights bloom into disks; samples on
// sharp foreground silhouettes keep their edge against distant backgrounds.
const lens = /* glsl */ `
  uniform sampler2D film;
  uniform float aperture;
  uniform vec2 subject;
  float radiusAt(float z,float power,float focus){
    return min(.023,abs(1./z-focus)*power);
  }
  void main(){
    float focus=1./max(.51,depth(snapUV(subject)));
    float power=.021*aperture/max(.21,view.y);
    float z=depth(uvp);
    float coc=radiusAt(z,power,focus);
    vec3 rgb=texture2D(film,uvp).rgb;
    if(coc<texel.y*.73){
      gl_FragColor=vec4(rgb,1.);
      return;
    }
    vec3 accum=rgb*rgb;
    float weight=1.;
    vec2 ray=vec2(0.,1.);
    vec2 spread=coc*vec2(view.y/view.x,1.);
    for(int i=0;i<39;i++){
      ray=mat2(-.7374,-.67549,.67549,-.7374)*ray;
      float k=sqrt((float(i)+.5)/39.);
      vec2 p=uvp+ray*k*spread;
      float d=depth(p);
      float extent=radiusAt(d,power,focus);
      vec3 c=texture2D(film,p).rgb;
      float w=mix(smoothstep(k*coc-texel.y*1.5,k*coc+texel.y,extent),1.,step(z-.035,d));
      w*=1.+smoothstep(.56,.99,luma(c))*3.1;
      accum+=c*c*w;
      weight+=w;
    }
    gl_FragColor=vec4(sqrt(accum/weight),1.);
  }
`

export function optics(renderer) {
  const gl = renderer.getContext()
  const hdr =
    renderer.extensions.has('EXT_color_buffer_float') &&
    Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) ?? []).some(
      (n) => n >= 2,
    )
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType
  const depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const rt = new T.WebGLRenderTarget(1, 1, { type, depthTexture, samples: 2 })
  const layers = new T.WebGLRenderTarget(1, 1, {
    type,
    depthBuffer: false,
    generateMipmaps: hdr,
    minFilter: hdr ? T.LinearMipmapLinearFilter : T.LinearFilter,
  })
  const film = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const size = new T.Vector2()
  const mirror = wetMirror(renderer, type)
  const uniforms = {
    ...mirror.uniforms,
    asphaltNormal: { value: textures['asphalt-n'] },
    eye: { value: new T.Vector3() },
    hdr: { value: hdr },
    softenEdges: { value: false },
    pixels: { value: rt.texture },
    film: { value: film.texture },
    aperture: { value: 0 },
    subject: { value: new T.Vector2(0.5, 0.5) },
    zMap: { value: depthTexture },
    layers: { value: layers.texture },
    view: { value: new T.Vector2() },
    texel: { value: new T.Vector2() },
    up: { value: new T.Vector3() },
    visibleSun: sunVisibility,
    sunView: { value: new T.Vector3() },
    cameraBasis: { value: new T.Matrix3() },
    windscreen: { value: 0 },
    cityProbe,
  }
  for (const k of ['speed', 'mist', 'rain', 'moon', 'dusk', 'clipNear', 'rollOff', 'clock'])
    uniforms[k] = { value: 0 }
  const pass = (fragment) =>
    new FullScreenQuad(
      new T.ShaderMaterial({
        uniforms,
        vertexShader: vertex,
        fragmentShader: header + fragment,
        depthTest: false,
        depthWrite: false,
      }),
    )
  const ao = pass(gather),
    resolve = pass(finish),
    focus = pass(lens)
  let last = -1
  return function render(scene, camera, g, frameDt, graphics, rear = false) {
    renderer.getDrawingBufferSize(size)
    if (rt.samples !== graphics.samples) {
      rt.dispose()
      rt.samples = graphics.samples
    }
    rt.setSize(size.x, size.y)
    const downsample = graphics.samples ? 2 : 3
    layers.setSize(Math.ceil(size.x / downsample), Math.ceil(size.y / downsample))
    const u = uniforms,
      dt = frameDt ?? (last < 0 ? 5 : g.t - last)
    last = g.t
    u.texel.value.set(1 / size.x, 1 / size.y)
    u.clipNear.value = camera.near
    u.rollOff.value = 1 - camera.near / camera.far
    u.clock.value = g.t
    u.softenEdges.value = graphics.samples === 0
    u.speed.value = g.walking || g.photo ? 0 : Math.abs(g.p.v) / 47
    u.mist.value = T.MathUtils.damp(u.mist.value, g.profile.weather === 1 ? 1 : 0, 2.7, dt)
    u.rain.value = T.MathUtils.damp(u.rain.value, g.profile.weather === 2 ? 1 : 0, 2.7, dt)
    u.moon.value = T.MathUtils.damp(u.moon.value, g.profile.night === 2 ? 1 : 0, 3.7, dt)
    u.dusk.value = T.MathUtils.damp(u.dusk.value, g.profile.night ? 1 : 0, 3.7, dt)
    const f = Math.tan((camera.fov * Math.PI) / 360)
    u.view.value.set(camera.aspect * f, f)
    u.eye.value.copy(camera.position)
    linearPass.value = hdr
    try {
      mirror.draw(scene, camera, size, u.rain.value, g.t, graphics.mirrorHz)
      renderer.setRenderTarget(rt)
      renderer.render(scene, camera)
    } finally {
      linearPass.value = false
    }
    u.up.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse)
    u.sunView.value.copy(sunDirection).transformDirection(camera.matrixWorldInverse)
    u.cameraBasis.value.setFromMatrix4(camera.matrixWorld)
    u.windscreen.value = Number(!!g.cockpit && !g.photo && !rear)
    renderer.setRenderTarget(layers)
    ao.render(renderer)
    if (g.photo && g.lens.aperture) {
      film.setSize(size.x, size.y)
      u.aperture.value = g.lens.aperture
      u.subject.value.set(g.lens.x, g.lens.y)
      renderer.setRenderTarget(film)
      resolve.render(renderer)
      renderer.setRenderTarget(null)
      focus.render(renderer)
    } else {
      renderer.setRenderTarget(null)
      resolve.render(renderer)
    }
  }
}
