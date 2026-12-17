import { nearSurvey, distantSurvey, photoOrigin, aerialGLSL } from './aerial.js'
import { trafficPose, trafficShape, beamGLSL } from './streetLights.js'
import * as T from 'three'
import { seedRandom } from './city.js'
import { textures } from './textures.js'
import { cityProbe, probeOrigin, wetness } from './radiance.js'
import { ambientGLSL, skylineField, skylineOrigin } from './visibility.js'

export const night = { value: 0 }
const random = seedRandom(782)
const data = Uint8Array.from({ length: 512 ** 2 }, () => random() * 256)
const noise = new T.DataTexture(data, 512, 512, T.RedFormat)
noise.wrapS = noise.wrapT = T.RepeatWrapping
noise.generateMipmaps = true
noise.magFilter = T.LinearFilter
noise.minFilter = T.LinearMipmapLinearFilter
noise.needsUpdate = true

const header = /* glsl */ `
uniform sampler2D grit;
uniform samplerCube cityProbe;
uniform vec3 probeOrigin;
uniform float nightAmount,wetness;
varying vec3 terrainPos;
${ambientGLSL}
float grain(vec2 p){return texture2D(grit,p/512.).r-.5;}
float hash1(vec2 p){return fract(sin(dot(p,vec2(37.281,17.73)))*538.52);}
float lineMask(float edge, float w){
  float a=min(.21,fwidth(edge)*.47+.004);
  return 1.-smoothstep(w-a,w+a,abs(edge));
}
float lumaOf(vec3 c){return dot(c,vec3(.213,.718,.069));}
vec3 environmentAt(vec3 r,float level){
  vec3 panorama=textureLod(cityProbe,r,level).rgb;
  return panorama*panorama;
}
`
function surface(
  name,
  fragment,
  emit = '',
  attribute = '',
  vertex = '',
  varyings = '',
  colors = false,
  maps = {},
  bump = '',
  helpers = '',
) {
  const mat = new T.MeshLambertMaterial({ vertexColors: colors, side: T.DoubleSide })
  mat.customProgramCacheKey = () => name
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      nearSurvey,
      distantSurvey,
      photoOrigin,
      trafficPose,
      trafficShape,
      grit: { value: noise },
      nightAmount: night,
      cityProbe,
      probeOrigin,
      wetness,
      skylineOrigin,
      skylineField,
    })
    let uniforms = ''
    for (const [id, key] of Object.entries(maps)) {
      uniforms += 'uniform sampler2D ' + id + ';\n'
      s.uniforms[id] = { value: textures[key] }
    }
    s.vertexShader =
      'varying vec3 terrainPos;\n' +
      attribute +
      '\n' +
      varyings +
      '\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
    #include <project_vertex>
    terrainPos=mvPosition.xyz*mat3(viewMatrix)+cameraPosition;
    ${vertex}
    `,
      )
    const traffic = name === 'road' || name === 'walkway'
    const glow = traffic
      ? `
      if(rangeToEye<87.){
        vec3 pools=roadBeams(terrainPos,max(wetness*.26,nightAmount));
        outgoingLight+=pools*(.053+diffuseColor.rgb*.69);
      }
    `
      : ''
    s.fragmentShader =
      header +
      (name === 'land' || name === 'footprint' ? aerialGLSL : '') +
      (traffic ? beamGLSL : '') +
      uniforms +
      helpers +
      varyings +
      '\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        vec3 wn=normalize(normal*mat3(viewMatrix));
        vec3 eyeRay=normalize(terrainPos-cameraPosition);
        float rangeToEye=length(terrainPos-cameraPosition);
        if(dot(wn,eyeRay)>0.){wn*=-1.;normal*=-1.;}
        float accessSky=openness(terrainPos,wn);
        ${fragment}
        ${bump}
      `,
        )
        .replace(
          '#include <dithering_fragment>',
          `
        // Encode the amount of water standing on this surface in the
        // otherwise unused alpha of the opaque offscreen color target.
        #include <dithering_fragment>
        ${name === 'road' ? 'gl_FragColor.a=1.-rainPool;' : name === 'walkway' ? 'gl_FragColor.a=.73+.075*cut+.15*curb;' : ''}
      `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=vec3(.92,.97,1.03)*accessSky;
      `,
        )
        .replace('#include <opaque_fragment>', emit + glow + '\n#include <opaque_fragment>')
  }
  return mat
}

export function streetMaterials() {
  const road = surface(
    'road',
    /* glsl */ `
    vec2 p=terrainPos.xz;
    float ax=abs(lane.x),width=layoutA.x,fromEdge=width-ax;
    float t=lane.y;
    float edge=min(lane.z,lane.w);
    float corner=smoothstep(-.15,.35,edge);
    float dash=step(4.9,mod(t,9.2));
    float dual=step(0.,layoutA.y);
    float n=max(1.,floor(width/3.22+.14));
    float wheel=abs(mod(ax,width/n)-width/n*.5);
    float wear=(1.-smoothstep(.12,.54,abs(wheel-.93)))*corner;
    vec2 uv=p/4.26;
    vec3 stone=texture2D(tar,uv).rgb;
    float fine=lumaOf(stone);
    float slab=lumaOf(texture2D(patches,p/26.).rgb);
    float rough=texture2D(tarRough,uv).x;
    float variable=grain(p*.11)*.48+grain(p*1.33)*.23+grain(p*13.)*.19;
    float fade=1.-smoothstep(35.,190.,rangeToEye);
    float residue=clamp(.42+.59*variable+.25*grain(p*.21),0.,1.);
    float seams=1.-smoothstep(.0,.23,abs(mod(lane.x+variable*.06+1.5,3.5)-1.75));
    float paintNoise=grain(p*87.)*.43+grain(p*27.)*.35+grain(p*5.1)*.29;
    float shoulder=smoothstep(.0,.93,fromEdge);
    bool avenue=layoutA.w<-.5;
    vec3 base=mix(vec3(fine),stone,.34)*vec3(.445,.482,.505);
    base*=clamp(.67+slab*2.14+variable*.54,.43,1.56);
    base*=.93-.19*wear-.076*seams;
    base+=vec3(.027,.019,.013)*(1.-shoulder)*residue;
    base*=.76+.24*shoulder;
    if(avenue){
      // Saw cuts, oxidized paving and tar repairs don't follow the tile grid.
      float patchNoise=grain(p*.082)+grain(p*.47)*.22+grain(p*4.)*.05;
      base*=1.-.174*smoothstep(.06,.115,patchNoise);
      vec2 trench=abs(vec2(lane.x+width*.67,mod(t+2.4,29.)-14.5)+variable*.074);
      float band=min(trench.x+.02,trench.y+.08);
      base*=1.-.15*(1.-smoothstep(.09,.25,band));
      float seal=abs(grain(p*.24)+grain(p*1.08)*.27+grain(p*4.)*.14);
      base*=1.-fade*.43*(1.-smoothstep(.004,.018,seal))*smoothstep(.02,.26,patchNoise);
      base*=1.-.32*exp(-abs(fromEdge)*2.);
    }
    // Worn dual center stripes, reflector studs and chipped thermoplastic.
    float median=max(lineMask(ax-.16,.059),lineMask(ax,.05)*step(width,4.9));
    float preserved=smoothstep(.53,.926,rough+paintNoise+.06);
    float painted=clamp(.64+paintNoise*.8+fine*.83,.27,1.)*corner*preserved;
    float stripe=lineMask(fromEdge-.41,.065)*step(4.5,width);
    stripe=max(stripe,step(1.5,n)*step(n,2.5)*lineMask(ax-width*.5,.073)*dash);
    if(n>2.5) stripe=max(stripe,max(lineMask(ax-width*.333,.07),lineMask(ax-width*.667,.07))*dash);
    float band=step(.15,edge)*step(edge,2.62);
    float crossing=lineMask(mod(lane.x+1.,1.08)-.54,.286)*band;
    float stop=lineMask(edge-3.26,.15);
    if(avenue){
      crossing*=.82+.18*smoothstep(-.34,.25,paintNoise);
      crossing=max(crossing,max(lineMask(edge-.15,.09),lineMask(edge-2.62,.09)));
      stop*=step(0.,(lane.z-lane.w)*lane.x);
      stripe*=step(3.24,edge);
    }
    stripe=max(stripe,max(crossing,stop)*step(.44,fromEdge));
    // T Third has one through lane and an outer parking strip next to each curb.
    float divider=layoutA.y < -1.5 ? lineMask(lane.x-1.74,.064) : lineMask(ax,.07);
    float white=painted*max(stripe,(1.-dual)*divider*dash)*(.68+.32*fade);
    float yellow=median*dual*painted*(.46+.54*fade)*step(3.52,edge);
    base=mix(base,vec3(.79,.457,.044),yellow);
    base=mix(base,vec3(.627,.617,.536),white);
    float dotMark=lineMask(mod(t,5.)-2.5,.062)*lineMask(ax,.076)*step(4.,edge)*dual;
    base=mix(base,vec3(.7,.52,.15),dotMark);
    // Cast-iron covers, segmented gutter drains, and repaved repair strips.
    vec2 cover=vec2(lane.x-.752,mod(t+6.,55.)-27.5);
    float radius=length(cover);
    float lid=(1.-smoothstep(.373,.384,radius))*corner*fade;
    float ridges=step(.48,fract(16.*dot(cover,vec2(.7,.7))))*step(.37,fract(16.*dot(cover,vec2(.7,-.7))));
    vec3 iron=vec3(.069,.066,.057)*(1.+ridges*.69+.39*grain(p*12.));
    iron*=1.-.8*lineMask(radius-.343,.023)-.69*lineMask(radius-.263,.012);
    base=mix(base,iron,lid);
    float gutter=1.-smoothstep(.27,.33,fromEdge);
    base=mix(base,vec3(.236,.227,.21)*(1.+paintNoise*.54),gutter*.66*corner);
    float storm=lineMask(fromEdge-.236,.217)*lineMask(mod(t+5.,34.)-17.,.57)*corner;
    base=mix(base,vec3(.032,.03,.027)*(.14+step(.46,fract(t*16.))),storm);
    float polished=lid*.36+storm*.31;
    if(layoutA.z>.5){
      float gauge=abs(ax-1.72);
      float rail=lineMask(gauge-.54,.081);
      float joint=lineMask(gauge-.767,.021);
      float bed=1.-smoothstep(.73,.78,gauge);
      base=mix(base,vec3(.176,.159,.144)*(.9+fine*.48+variable*.81),bed*.81*corner);
      base=mix(base,vec3(.023,.021,.018),max(max(rail,lineMask(gauge,.079)),joint)*.86);
      float steel=lineMask(gauge-.568,.041);
      polished=max(polished,steel);
      base+=vec3(.22,.219,.21)*steel*fade;
      if(avenue){
        // Flush track plates and burnished rail heads, set in older asphalt.
        float groove=lineMask(gauge-.51,.047);
        float jointMark=lineMask(mod(t+1.4,2.83)-1.41,.019);
        vec3 pad=vec3(.105,.104,.099)*(.82+.68*variable+.92*fine-.21*jointMark);
        pad*=1.-.35*max(lineMask(gauge-.707,.016),lineMask(gauge,.037));
        pad=mix(pad,vec3(.027,.022,.021),groove*.92);
        pad+=vec3(.148,.143,.132)*steel*(.82+fine);
        base=mix(base,pad,bed*corner*(1.-.83*white));
      }
    }
    if(layoutA.w< -1.5){
      // A narrow pedestrian-scale lane. Vitrified brick with a flush
      // granite drain along each wall, meeting asphalt at both ends.
      vec2 block=vec2(lane.x/.342,t/.172);
      block.x+=mod(floor(block.y),2.)*.5;
      float grout=min(.5-abs(fract(block.x)-.5),.5-abs(fract(block.y)-.5));
      float joint=1.-smoothstep(.006,.047,grout);
      float tone=hash1(floor(block));
      float trim=1.-smoothstep(.184,.196,fromEdge);
      vec3 fired=mix(vec3(.232,.092,.055),vec3(.388,.198,.107),tone);
      fired=mix(fired,vec3(.105,.083,.073),joint*.79*fade);
      fired=mix(fired,vec3(.18,.154,.133)*(.69+.29*step(.023,mod(t,.523))),trim);
      base=mix(vec3(.054,.057,.061),fired,corner)*(.58+fine*.88+variable*.23);
      base*=.83+.17*shoulder;
      white=0.;
      yellow=0.;
      dotMark=0.;
    }
    if(layoutA.w>.5){
      float row=floor(t/.203);
      float brick=max(lineMask(mod(t,.203)-.10,.008),lineMask(mod(lane.x+mod(row,2.)*.16,.34)-.17,.008));
      base=mix(vec3(.259,.073,.036),vec3(.085,.067,.051),brick)*(.77+fine+variable*.35);
    }
    float pools=grain(p*.47)*.74+grain(p*1.66)*.28+grain(p*8.61)*.08;
    float rainPool=.377+.48*smoothstep(-.391,.27,pools)+.072*wear-.084*yellow+.041*polished;
    if(avenue){
      float puddle=smoothstep(-.11,.21,pools+.33*variable-.06*wear+.11*(1.-shoulder));
      rainPool=clamp(.14+.75*puddle+.11*polished-.09*max(white,yellow),.06,.96);
      base*=1.-wetness*puddle*.26;
    }
    float damp=clamp(wetness+.11*(.71-rough),0.,1.);
    diffuseColor.rgb=base*(1.-damp*.24);
  `,
    /* glsl */ `
    vec3 norm=normal*mat3(viewMatrix);
    float grazing=pow(1.-clamp(dot(-eyeRay,norm),0.,1.),4.);
    float sheen=clamp(.028+grazing*.088+.086*(1.-rough)+damp*.045,0.,.38);
    vec3 ambientSpec=environmentAt(reflect(eyeRay,norm),mix(5.5,1.21,polished));
    outgoingLight+=ambientSpec*accessSky*(sheen+polished*.434)*(.64+.32*wear);
    float glint=max(0.,dot(reflect(eyeRay,norm),baySun));
    float sun=pow(glint,12.)*(.11+.11*wear+.63*polished)*(1.-.94*nightAmount);
    outgoingLight+=reflectedLight.directDiffuse*sun*vec3(1.24,1.,.84)+.08*dotMark;
  `,
    'attribute vec4 street;attribute vec4 roadKind;',
    'lane=street;layoutA=roadKind;',
    'varying vec4 lane; varying vec4 layoutA;',
    false,
    { tar: 'asphalt', tarNormal: 'asphalt-n', tarRough: 'asphalt-r', patches: 'aggregate' },
    `
    vec2 slope=texture2D(tarNormal,uv).xy*2.-1.;
    slope*=.42*fade*(1.-.82*polished);
    normal=mat3(viewMatrix)*normalize(wn+vec3(slope.x,0.,slope.y));
  `,
  )

  const pavement = surface(
    'walkway',
    /* glsl */ `
    vec2 p=terrainPos.xz;
    float edge=walkUV.x;
    float distSeam=min(abs(mod(walkUV.y,1.91)-.955),abs(mod(edge+.18,1.65)-.825));
    float cut=lineMask(distSeam,.011);
    vec2 uv=p*.365;
    vec3 scan=texture2D(walkStone,uv).rgb;
    float cloud=lumaOf(texture2D(walkStone,p*.11).rgb);
    float dirt=grain(p*.45)+.72*grain(p*7.);
    float cell=hash1(floor(vec2(walkUV.y/1.91,(edge+.18)/1.65)+.5));
    vec3 base=mix(vec3(lumaOf(scan)),scan,.235)*vec3(1.56,1.61,1.72);
    base*=.845+cell*.11+cloud*.49+.116*dirt;
    base*=1.-.58*cut-.143*lineMask(distSeam,.052);
    float curb=1.-smoothstep(.19,.24,edge);
    float raw=step(0.,edge);
    vec3 rim=mix(vec3(.444,.437,.398),vec3(.406,.028,.016),step(0.,5.-walkUV.z)*smoothstep(-.35,.1,dirt+.49));
    base=mix(base,rim*(.79+scan*.59+dirt*.22)*(.63+.37*raw),curb);
    if(walkUV.w<-.5){
      float stains=grain(p*.23)+.46*grain(p*.056)+dirt*.18;
      base*=vec3(1.02,.945,.856)*(.84+.28*stains);
      base*=1.-.32*exp(-abs(edge-.235)*3.1);
      float zone=1.-smoothstep(4.95,5.05,walkUV.z);
      vec3 red=vec3(.495,.024,.013)*(.8+scan*.64+dirt*.24);
      base=mix(base,red,curb*zone*smoothstep(-.47,-.22,grain(p*46.)));
    }
    if(walkUV.w>.5&&walkUV.w<1.5)base=vec3(.41,.287,.166)*(.57+scan*1.6);
    if(walkUV.w>2.5)base*=1.-.7*lineMask(mod(walkUV.y,.35)-.175,.026);
    diffuseColor.rgb=base*(1.-wetness*.26);
  `,
    '',
    'attribute vec4 street;',
    'walkUV=street;',
    'varying vec4 walkUV;',
    false,
    { walkStone: 'walk', walkNormal: 'walk-n' },
    `
    vec2 slope=texture2D(walkNormal,uv).xy*2.-1.;
    normal=mat3(viewMatrix)*normalize(wn+vec3(slope.x,0.,slope.y)*.35);
  `,
  )

  const terrain = surface(
    'land',
    /* glsl */ `
    vec2 p=terrainPos.xz;
    float d=rangeToEye;
    float field=grain(p*.017)*.6+grain(p*.071)*.42+grain(p*.5)*.26+grain(p*12.)*.23;
    float m=clamp(vColor.r,0.,1.);
    vec3 scrub=texture2D(ridge,p/19.).rgb*vec3(.73,1.22,1.04);
    vec3 sod=texture2D(sward,p/3.65).rgb*vec3(.66,1.42,1.);
    vec3 grass=mix(sod,scrub,clamp(.29+field+.37*smoothstep(80.,380.,d),0.,1.));
    float arid=smoothstep(127.,280.,terrainPos.y);
    grass*=mix(vec3(1.),vec3(1.27,1.,1.),arid);
    vec3 groundTile=texture2D(cement,p/4.8).rgb;
    groundTile=mix(vec3(lumaOf(groundTile)),groundTile,.44);
    vec3 base=mix(groundTile*1.42,grass,m);
    base=mix(base,texture2D(beach,p*.077).rgb*1.61,vColor.g);
    float distant=smoothstep(700.,2350.,d)*(1.-m);
    float blocks=grain(p*.088);
    float extent=1.-smoothstep(7700.,8190.,max(abs(p.x),abs(p.y)));
    vec3 city=orthophoto(p);
    float sunlit=smoothstep(.022,.169,lumaOf(city));
    vec3 survey=city*(1.37-.35*sunlit)+vec3(.019,.02,.021);
    base=mix(base,survey,extent*mix(.13,.979,smoothstep(32.,350.,d)));
    blocks=clamp(lumaOf(survey)*1.92,.04,1.);
    diffuseColor.rgb=base*(.96+.47*field)*(1.-wetness*.27);
  `,
    `
    outgoingLight+=nightAmount*vec3(.51,.22,.059)*distant*step(.435,blocks);
  `,
    '',
    '',
    '',
    true,
    { sward: 'lawn', ridge: 'ridge', beach: 'dune', cement: 'walk' },
  )
  return { road, pavement, terrain }
}
// Trace into a small virtual room behind each window. All coordinates are
// pane-relative, so even angled Victorian bays have the right parallax.
const windows = /* glsl */ `
  vec3 glazing(vec2 uv,vec3 ray,vec3 n,float seed,float shop,float range,float exposure){
    vec2 edge=min(uv,1.-uv);
    float near=1.-smoothstep(45.,186.,range);
    float front=clamp(dot(n,-ray),.035,1.);
    float id=fract(seed*14.067);
    vec3 tangent=vec3(n.z,0.,-n.x);
    vec3 stepRay=vec3(dot(ray,tangent)*.74,ray.y*.81,front);
    vec3 start=vec3(.5+(uv-.5)*vec2(.52,.76),0.);
    vec3 limits=(step(vec3(0.),stepRay)-start)/(sign(stepRay)*max(abs(stepRay),vec3(.0001))+vec3(1.e-6));
    if(abs(stepRay.x)<.0001)limits.x=20.;
    if(abs(stepRay.y)<.0001)limits.y=20.;
    float at=min(limits.x,min(limits.y,limits.z));
    vec3 hit=start+at*stepRay;
    float lit=smoothstep(.58,.64,id);
    float light=nightAmount*min(1.,lit+.65*shop);
    float side=step(limits.x,at);
    float ceiling=step(limits.y,at)*step(0.,stepRay.y);
    float floorHit=step(limits.y,at)-ceiling;
    vec2 local=vec2(mix(hit.x,hit.z,side),hit.y);
    float picture=step(abs(local.x-.46),.18)*step(abs(local.y-.61),.16);
    float desk=step(hit.y,.31)*step(abs(local.x-.5),.36);
    float lamp=ceiling*step(abs(hit.z-.47),.083)*step(abs(hit.x-.54),.24);
    vec3 tint=mix(vec3(1.,.524,.197),vec3(.98,.92,.756),fract(seed*6.27));
    vec3 room=mix(vec3(.71,.66,.55),vec3(.45,.533,.57),seed);
    room*=.63+.35*hit.y-.35*floorHit-.27*side;
    room*=1.-.65*near*max(picture,desk);
    room+=near*lamp*2.2;
    // Curtains in front of the walls and rolled blinds placed just behind the pane.
    vec2 closeUV=uv+.066*stepRay.xy/front;
    float fold=cos(closeUV.x*44.+id)*.18+.64;
    float curtains=step(.39,seed)*(1.-smoothstep(.0,.026,min(closeUV.x,1.-closeUV.x)-seed*.21));
    float shade=step(.48,id)*smoothstep(.0,.018,closeUV.y-.96+.74*fract(seed*21.));
    float slats=1.-.26*near*lineMask(fract(closeUV.y*28.)-.5,.21);
    room=mix(room,vec3(.735,.668,.514)*fold,curtains*near);
    room=mix(room,vec3(.49,.496,.454)*slats,shade);
    room*=vec3(.079,.091,.109)*exposure*(1.-nightAmount*.83)+tint*light*(.24+seed*.86);
    vec3 reflected=reflect(ray,n);
    reflected+=tangent*((seed-.5)*.025+(uv.x-.5)*.021);
    reflected.y+=(uv.y-.5)*.017;
    // Correct the local panorama for the pane's displacement from its center.
    vec3 correction=(terrainPos-probeOrigin)/max(33.,range*2.64);
    vec3 view=environmentAt(normalize(reflected+correction),.56+(1.-near)*1.74);
    float sky=smoothstep(-.05,.18,reflected.y);
    vec3 farColor=mix(vec3(.034,.061,.079),vec3(.33,.486,.62),sky)*(1.-nightAmount*.93);
    view=mix(view,farColor,smoothstep(112.,415.,range));
    float fresnel=.19+seed*.132+.55*pow(1.-front,4.);
    float border=1.-near*.44*(1.-smoothstep(.01,.056,min(edge.x,edge.y)));
    float glint=pow(max(0.,dot(reflected,baySun)),740.)*(1.-nightAmount)*(1.-wetness);
    return border*(room*(1.-fresnel)+view*vec3(.81,.944,.998)*fresnel+vec3(2.,1.72,1.33)*glint);
  }

  vec3 wallFinish(vec2 meters,vec3 tone,float variation,float base,float facing){
    vec3 raw=texture2D(plaster,meters/3.35).rgb;
    vec3 concrete=texture2D(cement,meters/5.73).rgb;
    float staining=grain(meters*vec2(6.,.22))*.18+grain(meters*.246)*.21;
    float texture1=clamp(lumaOf(raw)*3.9,.39,1.45);
    float texture2=clamp(lumaOf(concrete)*4.19,.28,1.59);
    vec3 paint=mix(tone,vec3(lumaOf(tone)),.153)*(.47+.33*texture1+.21*texture2+staining);
    if(variation<.265){
      vec3 clay=texture2D(bricks,meters/2.7).rgb;
      paint=mix(clay*vec3(1.66,1.48,1.43),paint*(.55+.75*lumaOf(clay)),smoothstep(.12,.267,variation));
    }
    float grime=1.-smoothstep(-.36,.93+.47*staining,base);
    return paint*(1.-.38*grime)*(.89+.09*facing)*(1.-.073*wetness);
  }
`
const wallMaps = {
  bricks: 'masonry',
  mortar: 'masonry-n',
  cement: 'slab',
  plaster: 'stucco',
  roofing: 'shingles',
}
export function buildingMaterials() {
  const shell = surface(
    'footprint',
    /* glsl */ `
    float u=lot.x,v=lot.y,type=lot.z,h=lot.w;
    float span=profile.x;
    float high=step(30.,h);
    float floors=profile.y;
    bool rooftop=span<0.;
    float attrs=floor(profile.w+.5);
    float facadeType=mod(attrs,32.);
    float stock=mod(floor(attrs/32.),8.);
    float hasRetail=mod(floor(attrs/256.),2.);
    float outbuilding=mod(floor(attrs/512.),2.);
    bool columbus=attrs>=1024.;
    float style=float(facadeType==16.||facadeType==18.);
    float ornament=float(facadeType<3.||facadeType==6.);
    float deco=float(facadeType==4.||facadeType==20.);
    float rendered=float(facadeType==3.||stock==6.);
    float industrial=float(facadeType==7.||stock==5.);
    float balcony=float(facadeType==8.);
    float brick=float(facadeType==21.||stock==2.||facadeType==7.);
    float timber=float(stock==1.||ornament>.5);
    float floorHt=max(2.14,(h-.36)/floors);
    vec2 dims=vec2(max(.61,span/profile.z),floorHt);
    vec2 grid=vec2(u,v)/dims;
    vec2 cell=floor(grid);
    vec2 f=fract(grid);
    vec2 edge=min(f,1.-f)*dims;
    float detail=1.-smoothstep(76.,278.,rangeToEye);
    float shop=step(v,floorHt)*step(.08,v)*hasRetail;
    float seed=hash1(cell+type*10.);
    vec2 frame=mix(vec2(.396-.08*industrial+.061*ornament,.49+.084*rendered),vec2(.061,.193),max(style,shop));
    frame.y+=.074*step(type,.62);
    // Keep the virtual rooms registered to northtrim.py at every distance.
    if(columbus && cell.y>=1.) frame=dims*vec2(.180,.187);
    vec2 reveal=edge-frame;
    vec2 aa=min(vec2(.48),fwidth(grid)*dims*.445+.002);
    vec2 inset=smoothstep(-aa,aa,reveal);
    float paneMask=inset.x*inset.y*step(.12,v)*step((cell.y+1.)*floorHt-frame.y+.1,soffit)*step(.24,h-v)*step(1.16,span)*(1.-outbuilding);
    float sill=step((cell.y+1.)*floorHt-frame.y+.1,soffit)*step(.0,v)*lineMask(reveal.y+.072,.079)*smoothstep(-.17,-.09,reveal.x);
    vec2 pane=(f*dims-frame)/max(vec2(.27),dims-2.*frame);
    float divides=max(ornament,step(.37,type))*lineMask((f.x-.5)*dims.x,.026);
    float crossbar=lineMask((f.y-.647)*dims.y,.036);
    float steelGrid=max(lineMask((fract(pane.x*4.)-.5)*dims.x*.25,.014),
        lineMask((fract(pane.y*3.)-.5)*dims.y*.33,.016))*industrial;
    float metal=max(max(divides,crossbar),steelGrid)*detail;
    float glass=paneMask*(1.-metal);
    vec2 meters=vec2(u,v)+type*12.;
    float wallType=mix(.82,.074+.143*type,brick);
    vec3 wall=wallFinish(meters,diffuseColor.rgb,wallType,v,high);
    // Profile of a clapboard course or a panelized high-rise spandrel.
    float joint=(.17+.035*type);
    float join=lineMask(mod(v,joint)-joint*.5,.007);
    wall*=1.-timber*detail*(1.-rendered)*(.31*join-.084*fract(v/joint));
    wall*=1.-.26*max(deco,high)*lineMask(edge.x,.034);
    wall*=1.-.23*max(deco,high)*lineMask(edge.y-.06,.023);
    if(style>.5)wall=mix(vec3(.064,.087,.096),vec3(.149,.204,.217),type);
    float casing=step((cell.y+1.)*floorHt-frame.y+.1,soffit)*step(-.086,min(reveal.x,reveal.y))*step(.0,v)*step(.4,h-v)*detail*(1.-outbuilding);
    float shadow=step(-.1,reveal.x)*smoothstep(-.33,-.05,reveal.y);
    wall*=1.-detail*.31*shadow*(1.-outbuilding);
    vec3 trim=mix(vec3(.584,.537,.474),vec3(.081,.089,.087),max(max(style,shop),max(industrial,step(.62,type))));
    if(balcony>.5)trim=vec3(.34,.057,.031);
    wall=mix(wall,trim*(.57+.324*step(f.y,.5)),max(casing,sill*(1.-outbuilding)));
    wall=mix(wall,trim*.76,metal*paneMask);
    float strip=step(.34,v)*lineMask(edge.y,.098);
    wall*=1.-strip*(.17+.18*ornament);
    wall*=1.-.28*lineMask(v-h+.51,.15);
    if(columbus){
      float drip=(1.-smoothstep(.012,.13,abs(reveal.x+.08)))*(1.-smoothstep(.0,.57,frame.y-f.y*dims.y));
      wall*=1.-.162*drip*detail;
      wall*=1.-.18*(1.-smoothstep(.01,.45,h-.5-v))*detail;
    }
    if(rooftop){
      glass=0.;
      vec2 p=terrainPos.xz;
      vec3 skyPhoto=orthophoto(p);
      // NAIP is not true ortho over every tall roof. Cap parallax at
      // high-rise scale and preserve the tagged roof colour where available.
      vec3 paper=texture2D(cement,p/6.7).rgb;
      vec3 membrane=mix(vec3(.142,.14,.139),vec3(.402,.398,.36),type)*(.42+paper*2.86);
      vec3 photo=max(vec3(.031),skyPhoto*.93);
      float tree=smoothstep(.006,.125,photo.g-max(photo.r,photo.b));
      float coverage=(.92-.69*smoothstep(22.,56.,h))*(1.-tree*.77);
      wall=mix(membrane,photo,coverage);
      if(profile.w>.5)wall=mix(wall,diffuseColor.rgb,.73);
      wall*=1.-wetness*.15;
      vec3 roofNormal=normalize(cross(dFdx(terrainPos),dFdy(terrainPos)));
      normal=mat3(viewMatrix)*roofNormal;
    }
    diffuseColor.rgb=wall;
  `,
    /* glsl */ `
    if(glass>.002)outgoingLight=mix(outgoingLight,glazing(pane,eyeRay,wn,seed,shop,rangeToEye,accessSky),glass);
  `,
    'attribute vec4 facade; attribute vec4 section; attribute float eaves;',
    'lot=facade;profile=section;soffit=eaves;',
    'varying vec4 lot;varying vec4 profile;varying float soffit;',
    true,
    wallMaps,
    `
    if(wallType<.265&&glass<.95&&v<h){
      vec2 slope=texture2D(mortar,meters/2.7).xy*2.-1.;
      normal=mat3(viewMatrix)*normalize(wn+vec3(wn.z*slope.x,slope.y,-wn.x*slope.x)*detail*.58);
    }
  `,
    windows,
  )
  const paint = surface(
    'cornices',
    /* glsl */ `
    float glass=step(1.5,kind.x);
    float roof=1.-step(.1,abs(kind.x+2.));
    float wood=1.-step(.1,abs(kind.x+1.));
    vec2 pane=vec2(mod(kind.x,2.),kind.y);
    float detail=1.-smoothstep(61.,181.,rangeToEye);
    float seed=hash1(floor(kind.zw*.586)+floor(kind.x*.5));
    vec2 meters=vec2(dot(terrainPos.xz,vec2(wn.z,-wn.x)),terrainPos.y);
    vec3 tone=diffuseColor.rgb;
    if(glass<.5){
      float brick=step(tone.b*1.79,tone.r)*step(tone.g*1.51,tone.r)*step(.109,tone.g)*step(tone.g,.38);
      #ifdef HOME
        brick=0.;
      #endif
      vec3 wall=wallFinish(meters,tone,mix(.78,.204,brick),localY,0.);
      #ifdef HOME
        // Less soot on painted timber, satin enamel on doors and trims.
        wall=mix(wall,tone,kind.x< -3.5?.56:.20);
        wall*=1.+.11*max(0.,dot(wn,-eyeRay));
      #endif
      vec2 atlas=terrainPos.xz+wn.xz*terrainPos.y;
      if(roof>.5){
        wall=texture2D(roofing,atlas/2.68).rgb*vec3(.377,.47,.595);
      }
      if(abs(wn.y)>.91)wall=texture2D(cement,terrainPos.xz/6.7).rgb*tone*4.2;
      float join=lineMask(mod(meters.y,.159)-.079,.008);
      float slats=1.-wood*detail*(join*.39-.09*fract(meters.y/.159));
      diffuseColor.rgb=wall*slats;
    }
  `,
    /* glsl */ `
    #ifdef HOME
      if(glass>.5)outgoingLight=glazing(pane,eyeRay,wn,seed,0.,rangeToEye,accessSky);
      // One brass fixture per entrance. Reuse its actual instance transform
      // so the light stays over the number plaque on mirrored porches too.
      if(porch.w>.5 && nightAmount>.01 && rangeToEye<75.) {
        vec3 delta=porch.xyz-terrainPos;
        float d2=dot(delta,delta);
        float diffuse=max(0.,dot(wn,delta)*inversesqrt(d2+.012));
        float bulb=nightAmount*(.21+diffuse)*(.84+.51*smoothstep(-.48,.32,delta.y))/(.34+d2);
        outgoingLight+=vec3(.71,.362,.128)*diffuseColor.rgb*bulb*(1.-.86*glass)*(1.-smoothstep(5.,9.,d2));
      }
      if(kind.x < -5.5) outgoingLight+=nightAmount*vec3(4.4,2.16,.82);
    #else
      if(glass>.5)outgoingLight=glazing(pane,eyeRay,wn,seed,step(localY,3.3),rangeToEye,accessSky);
    #endif
  `,
    `
    #ifdef HOME
      attribute vec3 houseTrim;
      attribute vec4 houseDoor;
    #endif
    `,
    `
    vec2 base=instanceMatrix[3].xz;
    localY=position.y;
    kind=vec4(uv,base);
    #ifdef HOME
      vColor.rgb=color.rgb;
      if(uv.x==-1. || uv.x==-3.) vColor.rgb*=instanceColor;
      if(uv.x==-4.) vColor.rgb*=houseTrim;
      if(uv.x==-5.) vColor.rgb*=houseDoor.rgb;
      porch=vec4((instanceMatrix*vec4(-1.119,2.248,.655,1.)).xyz,houseDoor.w);
      if(uv.x>=2.)kind.w+=instanceMatrix[3].y*7.;
    #endif
  `,
    'varying vec4 kind;varying float localY;\n#ifdef HOME\nvarying vec4 porch;\n#endif\n',
    true,
    wallMaps,
    '',
    windows,
  )
  const house = paint.clone()
  house.onBeforeCompile = paint.onBeforeCompile
  house.customProgramCacheKey = () => 'residential'
  house.defines = { HOME: 1 }
  const apron = surface(
    'driveway',
    `
    vec2 uv=terrainPos.xz*.34;
    float scan=lumaOf(texture2D(walkStone,uv).rgb);
    float dirt=grain(terrainPos.xz*3.25)*.12+grain(terrainPos.xz*.34)*.19;
    diffuseColor.rgb*=clamp(.44+scan*1.41+dirt,.32,1.14)*(1.-wetness*.35);
    `,
    '',
    '',
    '',
    '',
    true,
    { walkStone: 'walk' },
  )
  return { shell, paint, house, apron }
}
