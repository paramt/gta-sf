// Local meters. Angle is Three.js yaw. Width and depth are full building extents.
// Positive IDs are the numeric suffixes from DataSF SF16_BLDGID, negatives are OSM IDs.
import * as T from 'three'
import { ground } from './city.js'
import { textures } from './textures.js'

// First number after the dimensions is yaw, followed by architectural
// height and the source IDs. A single site may cover several roof elements.
// prettier-ignore
export const monuments = [
  ['181 Fremont', 'fremont181', 3937.69, -2748.74, 35.6, 40.6, -0.7854, 246.9, [7679, 3335, -445566153]],
  ['555 California Street', 'cal555', 3193.28, -3008.5, 74.2, 44.1, 0.16, 237.4, [769, -288511106, -1243267628, -1244283830, -1244283832, -1244283833, -1244283834, -1244283835, -1244283836]],
  ['345 California Center', 'cal345', 3484.2, -3061.97, 85, 42, 0.16, 211.8, [518, -588355355, -616812351, -616812352, -616812353, -616812354, -616812355, -616812356, -616812357, -616812358, -616812359, -616812360, -616812361, -616812362]],
  ['Millennium Tower', 'millennium', 3860.76, -2820.74, 47.8, 33, -0.7854, 196.6, [1788, -72963089]],
  ['The Avery', 'avery', 4012.22, -2533.09, 43.5, 57.7, -0.7854, 188.4, [-693629257, -945194177, -945194178, -945194179, -945194180]],
  ['Park Tower at Transbay', 'parkTower', 4028.43, -2823.19, 55, 56.8, -0.7854, 184.5, [2719, 24431, -611390934, -693630045, -693630047, -693630048]],
  ['One Rincon Hill', 'rincon', 4215.04, -2329.13, 82.3, 55.5, -0.7854, 184.4, [534, -260320982, -944990390]],
  ['101 California Street', 'cal101', 3690.6, -3102.65, 83.5, 83.7, 0.16, 183, [392, -1279505488, -436484073, -436484078, -1089398909, -1279505487]],
  ['50 Fremont Street', 'fremont50', 3766.24, -2831.88, 52.3, 38.5, -0.7854, 183, [1244, -288716396]],
  ['575 Market Street', 'market575', 3493.42, -2727.07, 47.4, 25.5, -0.7854, 174.7, [2341, -32963382]],
  ['Four Embarcadero Center', 'emb4', 3859.24, -3363.01, 63.5, 37.7, 0.16, 173.7, [633, -616812910, -616812906, -616812907, -616812908, -616812909, -616812911]],
  ['One Embarcadero Center', 'emb1', 3557.73, -3272.45, 75.2, 33.2, 0.16, 173.4, [909, -32612608, -944870412, -944870413, -944870414, -944870415, -944870416]],
  ['44 Montgomery Street', 'mont44', 3369.72, -2750.71, 50.3, 50.2, 0.16, 172.3, [1326, -32963370, -690644020, -690644021, -690644022, -690644023]],
  ['Spear Tower', 'spearTower', 4008.15, -3141.19, 52.8, 36.1, -0.7854, 172, [1309, -132238423]],
  ['One Sansome Street', 'sansome', 3410.66, -2821.64, 39.4, 36.3, 0.16, 168, [1892, -32963344, -942665599, -942665600, -1547826803, -1547826804, -1547826805, -1547826806, -1547826807, -1547826808, -1547826809, -1547826810]],
  ['The Harrison', 'harrison', 4224.76, -2375.02, 38.5, 32.3, -0.7854, 165, [2533, -944990391]],
  ['One Front Street', 'front1', 3618.96, -2971.06, 59.5, 55.7, 0.16, 164, [1082, -148710877]],
  ['One Post Street', 'post1', 3289.67, -2639.67, 36.6, 33.7, 0.16, 161.2, [2430, -32946671]],
  ['First Market Tower', 'market525', 3598.94, -2832.51, 47.5, 56.7, -0.7854, 161.2, [822, -32946570]],
  ['425 Market Street', 'market425', 3686.82, -2908.73, 62.8, 41.6, -0.7854, 159.7, [852, -32946526]],
  ['706 Mission Street', 'mission706', 3276.15, -2336.31, 37.5, 36.8, -0.7854, 155.5, [-693632325]],
  ['One Montgomery Tower', 'montOne', 3232.99, -2687.48, 51.5, 36.8, 0.16, 152.4, [1304, -148716020]],
  ['333 Bush Street', 'bush333', 3253.99, -2842.69, 46.2, 41.8, 0.16, 150.9, [1572, -132125167, -1091966772, -1091966773, -1091966774, -1091966775, -1091966776, -1091966777, -1091966778, -1091966781, -1091966782, -1091966783, -1091966784, -1091966785, -1091966786, -1091966787, -1091966788, -1091966789, -1091966790, -1091966791, -1091966792, -1091966793, -1091966794, -1112133667, -1112133668, -1112133669, -1112133670, -1112133671, -1112133672, -1112133673, -1112133674, -1112133675, -1112133676, -1112133677, -1112133678, -1112133679, -1112133680, -1112133681, -1112133682, -1112133683, -1112133684, -1112133685, -1112133686, -1112133687, -1112133688, -1112133689, -1112133690, -1112133691, -1112133692, -1112133693, -1112133694, -1112133695, -1112133696, -1112133697, -1112133698, -1112133699, -1112133700, -1112133701, -1112133702, -1112133703, -1112133704, -1112133705, -1112133706, -1112133707, -1112133708, -1112133709, -1112133710, -1112133711]],
  ['Hilton Union Square Tower II', 'hilton', 2558.73, -2263.86, 22, 41.7, 0.16, 150.3, [3301, -79375246]],
  ['77 Beale Street', 'beale', 3899.72, -2973.24, 43.9, 59, -0.7854, 150, [930, -260291405]],
  ['50 California Street', 'cal50', 3756.38, -3228.85, 41.7, 61.9, 0.16, 148.4, [987, -32612484, -944093113, -944093114]],
  ['555 Mission Street', 'mission555', 3651.13, -2611.72, 48.4, 45.9, -0.7854, 148.4, [1166, -80296761]],
  ['St. Regis Museum Tower', 'stRegis', 3402.07, -2363.79, 49.8, 62.9, -0.7854, 147.5, [760, -436648188, -79377186, -436648187, -1365382602]],
  ['100 Pine Center', 'pine100', 3613.69, -3065.04, 40.3, 33.2, 0.16, 145.1, [2127, -944025918, -32946479, -944025919]],
  ['45 Fremont Street', 'fremont45', 3775.09, -2913.04, 47.1, 38, -0.7854, 145, [1422, -32946535]],
  ['333 Market Street', 'market333', 3753.59, -2990.36, 39.9, 48.7, -0.7854, 144, [1373, -288505729]],
  ['650 California Street', 'cal650', 3065.4, -3092.95, 39.1, 39.2, 0.16, 142, [1729, -260520160]],
  ['100 First Plaza', 'first100', 3739.85, -2698.67, 49.1, 46.3, -0.7854, 136.2, [1162, -91626348, -1410929341]],
  ['340 Fremont Street', 'fremont340', 4147.42, -2445.33, 62.9, 38.4, -0.7854, 134.1, [1097, -359267373, -945361243, -945361244, -945361245, -945361246]],
  ['One California Street', 'cal1', 3772.01, -3133.16, 42.6, 42.7, 0.16, 133.5, [1393, -32612471]],
  ['140 New Montgomery Street', 'newMont140', 3523.61, -2400.23, 48.6, 44.7, -0.7854, 132.6, [2170, -80296766, -684195506, -684195508]],
  ['Russ Building', 'russ', 3267.66, -2929.96, 56.4, 83.3, 0.16, 132.6, [422, -129142347, -941918062, -941918063, -1091964668, -1091964669, -1091964670, -1091964671, -1091964672, -1091964673, -1091964674, -1091964675, -1091964676, -1091964677, -1091964678]],
  ['Jasper', 'jasper', 4073.36, -2317.3, 44.6, 30, -0.7854, 131, [1912, -227689990]],
  ['MIRA', 'mira', 4253.68, -2771.11, 47.8, 83.4, -0.7854, 129, [4075, 11024, -939499092, -693630795, -693630796]],
  ['Two Embarcadero Center', 'emb2', 3655.27, -3328.61, 79.3, 34, 0.16, 130, [158, -32612520, -944870409, -944870410, -944870411]],
  ['Three Embarcadero Center', 'emb3', 3757.58, -3343.51, 79.3, 35.3, 0.16, 130, [189, -32612538, -944870403, -944870407, -944870408]],
  ['Embarcadero Center West', 'embWest', 3484.25, -3204.43, 41.6, 37.6, 0.16, 123, [1688, -32947500]],
  ['Grace Cathedral', 'grace', 2334.71, -2980.3, 95.9, 43.6, 0.16, 75, [550, -32946942, -939433954, -939433955, -939433956, -939433957]],
  ['Fairmont San Francisco', 'fairmont', 2616.36, -3042.94, 74.6, 87.1, 0.16, 38, [210]],
  ['Fairmont Hotel Tower', 'fairmontTower', 2670.42, -3083.59, 39.7, 20.5, 0.16, 108, [3060, -436477702]],
  ['Painted Ladies · 710 Steiner', 'steiner710', 642.57, -1228.42, 6.9, 15.9, -1.4108, 12, [105612, -261412896]],
  ['Painted Ladies · 712 Steiner', 'steiner712', 641.39, -1235.46, 6.9, 15.9, -1.4108, 12, [93068, -261412895]],
  ['Painted Ladies · 714 Steiner', 'steiner714', 640.04, -1242.63, 6.9, 15.9, -1.4108, 12, [112735, -261412900]],
  ['Painted Ladies · 716 Steiner', 'steiner716', 639.09, -1249.49, 6.9, 15.9, -1.4108, 12, [112685, -261412894]],
  ['Painted Ladies · 718 Steiner', 'steiner718', 637.97, -1256.47, 6.9, 15.9, -1.4108, 12, [109792, -261412879]],
  ['Painted Ladies · 720 Steiner', 'steiner720', 636.97, -1263.44, 6.9, 15.9, -1.4108, 12, [110065, -261412899]],
  ['Painted Ladies · 722 Steiner', 'steiner722', 636.95, -1272.45, 9.1, 18.8, -1.4108, 13, [52851, -261412887]],
].map(([name, mesh, x, z, w, d, angle, height, ids]) => ({ name, mesh, x, z, w, d, angle, height, ids }))

// Every facade uses one material. The Blender mesh stores panel counts in
// UVs, the wall finish in _arch, and the surveyed facade tint in COLOR_0.
// The environment's material pass supplies the sun and reflection uniforms.
const header = /* glsl */ `
  varying vec3 iconLocal;
  varying vec2 iconBays;
  varying float iconSurface;
  uniform sampler2D bayWall, bayAggregate, iconShingles;
  uniform samplerCube bayProbe;
  uniform sampler2D bayDaySky,bayDuskSky;
  uniform float bayTime, bayWet;
  float panelHash(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * vec3(.1031, .0973, .1099));
    p += dot(p, p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  // Analytic coverage of one stripe in a repeating panel. Mip-sized
  // integration keeps the windows legible as a tower recedes in the haze.
  vec2 paneArea(vec2 pos, vec2 halfSize, vec2 dx){
    vec2 b = pos + dx*.5 + halfSize;
    vec2 a = b - dx;
    vec2 span = halfSize*2.;
    vec2 area = (floor(b)-floor(a))*span + min(fract(b),span)-min(fract(a),span);
    return clamp(area/dx, 0., 1.);
  }
`

const stoneAndGlass = /* glsl */ `
  #include <normal_fragment_maps>
  int k = int(iconSurface+.1);
  vec3 faceDir = normal*mat3(viewMatrix);
  vec3 ws = cameraPosition + bayRay;
  vec3 ray = normalize(bayRay);
  float d = length(bayRay);
  float detail = 1.-smoothstep(46.,263.,d);
  vec2 meter = abs(faceDir.y)>.68 ? ws.xz : vec2(abs(faceDir.x)>.72 ? ws.z:ws.x,ws.y);
  vec2 pixel=max(fwidth(iconBays),vec2(.00025));
  vec2 coord=fract(iconBays);
  vec2 pane=coord-.5;
  float sizePixels=max(pixel.x,pixel.y);
  float fine=1.-smoothstep(.28,1.37,sizePixels);
  float groups=1.-smoothstep(.47,1.55,max(pixel.x*.28,pixel.y*.84));
  float alpha=0.;
  float under=1.;
  float gloss=.01;
  vec3 tint=diffuseColor.rgb;
  vec3 dye=tint;
  vec2 halfSize=vec2(.464,.451);
  float unit=floor(dot(ws,faceDir)*.479);
  vec2 cell=floor(iconBays)+vec2(unit,unit*.0116);
  float seed=panelHash(cell);
  float odds=panelHash(vec2(floor(cell.x*.37),cell.y));
  if(k>=1 && k<=10){
    // Granite punched bays, closely spaced aluminum fins, glass spandrels,
    // postwar ribbons, hotel sash and townhouse window surrounds.
    if(k==1){
      halfSize=vec2(.463,.39);
      dye=mix(tint,vec3(.041,.063,.089),.46);
      gloss=.8;
    }else if(k==2){
      halfSize=vec2(.48,.389);
      dye=tint*1.16;
      gloss=.57;
    }else if(k==3){
      halfSize=vec2(.326,.31);
      gloss=.27;
    }else if(k==4){
      halfSize=vec2(.331,.447);
      dye=mix(tint,vec3(.44,.42,.395),.473);
      gloss=.37;
    }else if(k==5){
      halfSize=vec2(.47,.412);
      dye=mix(tint,vec3(.724,.765,.794),.66);
      gloss=.61;
    }else if(k==6 || k==7 || k==9){
      halfSize=k==7 ? vec2(.226,.309) : k==9 ? vec2(.318,.34) : vec2(.245,.354);
      gloss=.13;
    }else if(k==8){
      halfSize=vec2(.405,.337);
      gloss=.376;
    }else{
      halfSize=vec2(.467,.451);
      dye=vec3(.084,.093,.111);
      gloss=.72;
    }
    vec2 mask = paneArea(iconBays-.5,halfSize,pixel);
    alpha=mask.x*mask.y;
    vec2 frame=paneArea(iconBays-.5,halfSize+vec2(.024,.026),pixel);
    float recess=max(0.,frame.x*frame.y-alpha);
    if(k==3||k==6||k==7||k==9||k==8){
      dye*=1.-.611*recess;
      float ledge=1.-smoothstep(.015,.051,abs(pane.y+halfSize.y+.043));
      dye*=1.+.319*ledge*frame.x*fine;
      under*=1.-.36*smoothstep(halfSize.y-.096,halfSize.y,pane.y)*fine;
    }
    if(k==2 || k==5){
      float lintel=paneArea(iconBays,vec2(.5,.037),pixel).y;
      dye=mix(dye,vec3(.625,.637,.601),lintel*.84);
    }
    if(k==6||k==7||k==9||k==8||k==5||k==10){
      vec2 split=paneArea(iconBays-vec2(.5,.606),vec2(.011,.012),pixel);
      alpha*=1.-(k==5||k==8||k==9 ? split.x : split.y);
    }
    if(k==4){
      dye*=1.-.33*smoothstep(.38,.49,pane.x)*fine;
    }
  }else if(k==11){
    float seam=smoothstep(.78,.992,fract(iconLocal.y*8.8));
    dye*=1.-.362*seam*detail;
  }else if(k==12){
    vec3 tile=texture2D(iconShingles,ws.xz*.33).rgb;
    dye*=mix(vec3(1.),clamp(tile*4.2+.527,.551,1.21),detail);
  }else if(k==13){
    alpha=1.;
    gloss=.634;
  }else if(k==16){
    gloss=.821;
  }else if(k==18){
    float vent=fract(iconLocal.y*6.75);
    dye*=.728-.361*step(.66,vent)*detail;
  }
  // Slightly reflective roofing membrane and expansion seams. Large
  // high-rise roofs use a gray cap independent of the facade glass tint.
  if(k==0 && faceDir.y>.96 && iconLocal.y>18.){
    vec2 roofUV=ws.xz*.118;
    float wear=texture2D(bayAggregate,roofUV).r;
    float stain=texture2D(bayWall,ws.xz*.031).g;
    vec2 seam=paneArea(iconLocal.xz*vec2(.339,.117),vec2(.007,.009),max(vec2(.0005),fwidth(iconLocal.xz)*vec2(.339,.117)));
    vec3 tar=vec3(.142,.141,.136)*clamp(.433+wear*2.29+stain*.86,.621,1.48);
    float gray=dot(dye,vec3(.2126,.7152,.0722));
    dye=mix(dye,tar*(.73+gray*1.31),.676)*(1.-.328*max(seam.x,seam.y))*(1.-bayWet*.166);
  }
  // Surface weathering is projected in meters, with separate wall and
  // roof coordinates. Fade tiny details before they start to shimmer.
  if(detail>.002 && alpha<.996){
    float grain=texture2D(bayWall,meter*.418).g;
    float stains=texture2D(bayAggregate,meter*vec2(.164,.067)).r;
    float v=clamp(.808+grain*.57+stains*.413,.761,1.192);
    dye*=mix(1.,v,detail);
    normal=normalize(normal+vec3(.14,.093,.0)*(grain-.316)*detail);
  }
  float foot=mix(.733,1.,smoothstep(.0,1.7,iconLocal.y));
  vec3 paneDye=(k==1||k==2||k==4||k==5||k==10||k==13)?tint:vec3(.052,.071,.087);
  diffuseColor.rgb=foot*mix(dye,paneDye*.582,alpha);
`

const reflections = /* glsl */ `
  float lamps=mix(bayDusk*.427,1.,bayNight);
  if(alpha>.001){
    vec3 bounce=reflect(ray,faceDir);
    float NdotV=abs(dot(ray,faceDir));
    float edge=pow(1.-clamp(NdotV,0.,1.),4.);
    // Slight panel-to-panel variation breaks up the continuous mirrored
    // skyline. A distant facade sees more sky than the street-level probe.
    vec3 tangent=normalize(vec3(faceDir.z,0.,-faceDir.x)+vec3(.0001,0.,0.));
    bounce=normalize(bounce+tangent*(seed-.5)*.017*fine);
    vec3 nearby=textureLod(bayProbe,bounce,.54+(1.-fine)*1.9).rgb;
    nearby*=nearby;
    float sky=smoothstep(-.206,.37,bounce.y+min(.19,ws.y*.0016));
    float u=.60054+atan(bounce.z,bounce.x+.000001)*.159154943;
    float v=asin(clamp(abs(bounce.y),.001,.999))*.63662;
    vec3 clouds=vec3(0.);
    if(bayDusk<1.)clouds+=textureLod(bayDaySky,vec2(u-.32215,v),3.18).rgb*(1.-bayDusk);
    if(bayDusk>bayNight)clouds+=textureLod(bayDuskSky,vec2(u+.42144,v),3.18).rgb*
      vec3(1.063,.752,.625)*(bayDusk-bayNight);
    vec3 high=mix(vec3(.31,.501,.732),vec3(.327,.184,.194),bayDusk);
    high=mix(high,vec3(.016,.032,.079),bayNight);
    vec3 air=mix(bayHorizon*bayHorizon,high,clamp(bounce.y*2.3,0.,1.));
    // The horizon reflected below the eye gradually gives way to a
    // blue-gray sky. Retain broad tonal variation across distant panes.
    air=mix(air,clouds,.792*(1.-bayNight));
    vec3 haze=mix(vec3(.031,.045,.063)*(1.-bayNight*.88),air,sky);
    float nearFactor=(1.-smoothstep(42.,516.,d))*.873;
    nearFactor+=.183*(1.-nearFactor)*(1.-smoothstep(296.,1410.,d));
    vec3 mirror=mix(haze,nearby,nearFactor);
    float flare=pow(max(0.,dot(bounce,baySun)),484.)*(1.-bayNight);
    mirror+=vec3(1.368,1.034,.697)*flare*(1.-.59*bayWet);
    // A finite-depth room behind each pane. The view ray determines
    // whether we can see a ceiling fixture, the floor or a side partition.
    float interior=1.;
    float light=0.;
    float blinds=1.;
    if(detail>.002) {
      vec2 slope=vec2(dot(ray,tangent),ray.y)*vec2(1.,.831);
      float depth=max(.04,NdotV);
      vec2 div=(sign(slope)*.5-pane)/max(abs(slope),vec2(.001))*sign(slope);
      float hit=max(.0,min(depth,min(div.x,div.y)));
      vec2 back=pane+hit*slope;
      float wall=step(abs(back.y),abs(back.x))*step(.482,abs(back.x));
      float ceiling=step(.478,back.y);
      float fixture=ceiling*step(abs(back.x),.298)*step(abs(hit-.39),.142);
      interior=mix(1.,.554+.47*ceiling+.256*wall,detail);
      light=fixture*.658*detail;
      float curtains=step(.49,seed)*smoothstep(.02,.11,pane.y+fract(odds*6.3)-.44);
      float slats=smoothstep(.22,.72,fract(iconLocal.y*9.15));
      blinds=1.-(.33+.185*slats)*curtains*detail;
    }
    float useLight=(k==10 ? .74:.392);
    float activeRoom=smoothstep(.593,.724,.59*odds+.41*seed);
    float floorGroup=mix(.049,smoothstep(.533,.833,odds)*.434,groups);
    float power=mix(floorGroup,activeRoom*(.33+.71*fract(5.31*seed)),fine);
    float shutters=mix(.956,.657+odds*.569,groups);
    if(k==1||k==2||k==5) shutters*=mix(1.,.693+.417*seed,fine);
    if(k==10) power=max(power,.313);
    vec3 temperature=mix(vec3(1.,.65,.312),vec3(.687,.852,1.),smoothstep(.45,.82,.63*seed+.37*odds));
    float reflection=.256+.32*gloss+.317*edge;
    vec3 appearance=mirror*vec3(.728,.858,.959)*reflection;
    appearance+=paneDye*.154*(.71+seed*.49)*interior*(1.-bayNight*.953);
    appearance*=shutters;
    appearance+=temperature*(power+light)*lamps*(useLight+.342);
    outgoingLight=outgoingLight*(1.-alpha*.727)+appearance*(alpha*under*blinds);
  }else if(k==14) outgoingLight+=vec3(2.,1.218,.659)*lamps;
  else if(k==15) outgoingLight+=vec3(1.88,.091,.016)*lamps*smoothstep(.24,.63,sin(3.18*bayTime+ws.x));
  else if(k==16) {
    float spec=pow(max(0.,dot(reflect(ray,faceDir),baySun)),23.);
    outgoingLight+=vec3(.846,.515,.244)*spec;
  }else if(k==17) {
    float lead=1.-smoothstep(.01,.052,abs(fract(iconLocal.y*1.81)-.5));
    outgoingLight+=tint*lamps*1.976*(1.-lead*.92*detail);
  }
  #include <opaque_fragment>
`

function facadeMaterial() {
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  material.customProgramCacheKey = () => 'landmarks-uv-v1'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.iconShingles = { value: textures.shingles }
    shader.vertexShader =
      'attribute float _arch; varying vec3 iconLocal; varying vec2 iconBays; varying float iconSurface;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n iconLocal=position; iconSurface=_arch; iconBays=vec2(uv.x,1.-uv.y);',
      )
    shader.fragmentShader =
      header +
      shader.fragmentShader
        .replace('#include <normal_fragment_maps>', stoneAndGlass)
        .replace('#include <opaque_fragment>', reflections)
  }
  return material
}

// Compound lots have open courts and overhead walkways. Keep walkable
// parts of those sites accessible instead of blocking the entire rectangle.
const footprints = {
  cal101: [
    [-27, 0, 28, 81],
    [12, -10, 51, 37],
    [12, -10, 39, 51],
  ],
  grace: [
    [10, -0.8, 72, 25.3],
    [41, -0.8, 12, 26],
    [-13, 0, 12.5, 43.1],
    [-31, -0.8, 29, 17.1],
    [52.3, -0.8, 9.4, 27],
  ],
  emb2: [[0, -20, 80, 80]],
  emb3: [[0, -20, 80, 80]],
  rincon: [
    [-20, 1, 38, 45],
    [19, -5.3, 42, 36],
    [17, -15, 29, 20],
  ],
  mont44: [
    [-14.7, 0, 20, 48.9],
    [10, 13.9, 29.4, 20.8],
  ],
  avery: [
    [0, -11.8, 41.9, 33],
    [10.9, 13.8, 16.7, 20.2],
  ],
  russ: [
    [6, 0, 39, 81.6],
    [-20, 20, 13.8, 40.1],
  ],
  front1: [
    [9.1, 8.5, 40.42, 37.8],
    [3, -14, 19, 12],
  ],
  cal50: [
    [-4.7, 0, 32.15, 61.66],
    [15.86, -4.61, 9.53, 35.72],
  ],
  newMont140: [
    [-16.8, 0, 14.8, 44.4],
    [7.4, 13.6, 33.1, 17.5],
    [0, 1, 10, 12],
  ],
}

export function icons(scene, assets, collider) {
  const material = facadeMaterial()
  for (const item of monuments) {
    const { name, mesh, x, z, w, d, angle } = item
    const geometry = assets[mesh]?.geometry
    if (!geometry) throw new Error('Missing landmark mesh ' + mesh)
    const obj = new T.Mesh(geometry, material)
    obj.name = name
    obj.castShadow = obj.receiveShadow = true
    obj.position.set(x, ground(x, z), z)
    obj.rotation.y = angle
    scene.add(obj)
    const c = Math.cos(angle),
      s = Math.sin(angle)
    for (const [a, b, width, depth] of footprints[mesh] || [[0, 0, w, d]]) {
      collider(x + a * c - b * s, z - a * s - b * c, width, depth, angle)
    }
    if (mesh.startsWith('steiner')) {
      const dx = mesh === 'steiner722' ? -2.87 : -2.06
      collider(x + dx * c + (d / 2 + 0.87) * s, z - dx * s + (d / 2 + 0.87) * c, 2, 1.86, angle)
    }
  }
}
