// Oxidized copper, white terra cotta, and the crimson cafe awnings at the
// acute corner of Kearny and Columbus. All coordinates are local to the dome.
import * as T from 'three'
import { night } from './surfaces.js'
import { pool } from './streetLights.js'
import { textures } from './textures.js'
import { cityProbe } from './radiance.js'

function cafeLettering() {
  const art = document.createElement('canvas')
  art.width = 1024
  art.height = 1024
  const c = art.getContext('2d')
  c.fillStyle = '#a0172a'
  c.fillRect(0, 0, 1024, 512)
  c.strokeStyle = '#e9ac71'
  c.lineWidth = 4
  c.strokeRect(4, 12, 1016, 122)
  c.strokeRect(29, 151, 966, 350)
  c.fillStyle = '#ffdf9a'
  c.textAlign = 'center'
  function line(s, y, size, stretch) {
    c.save()
    c.translate(512, y)
    c.scale(stretch, 1)
    c.font = `${size}px Georgia,serif`
    c.fillText(s, 0, 0, 904 / stretch)
    c.restore()
  }
  line('C A F E   Z O E T R O P E', 101, 83, 1)
  line('✦', 217, 37, 6)
  line('AMERICAN', 277, 33, 4.5)
  line('ZOETROPE', 316, 34, 4.5)
  line('916', 411, 63, 5)
  line('K E A R N Y', 469, 24, 5)
  c.fillStyle = '#1b302e'
  c.fillRect(0, 512, 1024, 512)
  c.fillStyle = '#ffefd0'
  line('APERITIVO', 598, 53, 2.76)
  line('—  •  —', 642, 20, 4.7)
  line('Espresso', 704, 42, 2.57)
  line('Panini', 776, 42, 2.57)
  line('Dolci', 848, 42, 2.57)
  c.fillStyle = '#dbaa69'
  line('BENVENUTI', 969, 52, 2.55)
  const map = new T.CanvasTexture(art)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function patina() {
  const letters = cafeLettering()
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = (s) => {
    s.uniforms.copperPatina = { value: textures.stucco }
    s.uniforms.cafeInk = { value: letters }
    s.uniforms.copperNight = night
    s.uniforms.copperProbe = cityProbe
    s.vertexShader =
      `
      attribute float _finish;
      varying float treatment;
      varying vec2 mapUV;
      varying vec3 localPos,localN;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      localPos=position;
      localN=normal;
      treatment=_finish;
      mapUV=uv;
    `,
      )
    s.fragmentShader =
      `
      varying float treatment;
      varying vec2 mapUV;
      varying vec3 localPos, localN;
      uniform sampler2D copperPatina, cafeInk;
      uniform samplerCube copperProbe;
      uniform float copperNight;
    ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 spanUV=vec2(dot(localPos.xz,vec2(localN.z,-localN.x)),localPos.y);
      float dark=smoothstep(.06,.65,copperNight);
      vec3 pN=normalize(localN);
      vec3 refl=reflect(normalize(localPos+vec3(3076.15,10.59,-3508.47)-cameraPosition),pN);
      float awning=0.;
      float copper=0.;
      if(treatment==2.){
        float mottled=texture2D(copperPatina,spanUV*vec2(.58,.098)).r;
        float oxide=texture2D(copperPatina,spanUV*.132).r;
        float crust=clamp(4.8*(oxide*.53+mottled*.47-.384),0.,1.);
        diffuseColor.rgb*=mix(vec3(.58,.67,.68),vec3(1.63,1.51,1.77),crust);
        diffuseColor.rgb+=vec3(.025,.005,0.)*mottled;
        copper=.12+.24*crust;
      }else if(treatment==1.){
        vec2 blocks=spanUV*vec2(3.26,6.54);
        blocks.x+=mod(floor(blocks.y),2.)*.5;
        vec2 distToJoint=.5-abs(fract(blocks)-.5);
        vec2 soft=fwidth(spanUV)*vec2(3.26,6.54);
        vec2 seam=1.-smoothstep(vec2(0.),vec2(.035,.063)+soft,distToJoint);
        diffuseColor.rgb*=1.-.28*max(seam.x,seam.y)*(1.-smoothstep(.06,.66,soft.y));
      }else if(treatment>=4. && treatment<8.){
        vec2 page=vec2(-1.);
        if(treatment==4. && localPos.y<3.571 && length(localPos.xz)<3.573){
          vec2 side=vec2(-.8698,.4934);
          float theta=atan(dot(localPos.xz,side),dot(localPos.xz,vec2(-.4934,-.8698)));
          if(abs(theta)<.789) page=vec2(theta*.63+.5,mix(.745,.972,clamp((localPos.y-3.091)*2.05,0.,1.)));
        }else if(treatment==5.)page=vec2(mapUV.x, .98-.232*mapUV.y);
        else if(treatment==6.)page=vec2(mapUV.x,.711-.699*mapUV.y);
        else if(treatment==7.)page=vec2(mapUV.x,-.001-.999*mapUV.y);
        if(page.x>=0.){
          page.y=.5+.5*page.y;
          diffuseColor.rgb=texture2D(cafeInk,page).rgb;
          awning=.16+1.28*diffuseColor.g;
        }
      }
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if(copper>.001){
        vec3 env=textureLod(copperProbe,refl,3.1).rgb;
        outgoingLight+=env*env*copper*vec3(.45,.78,.65);
        float tower=exp(-.067*dot(localPos.xz,localPos.xz));
        float glow=.26+.74*smoothstep(23.,28.,localPos.y);
        outgoingLight+=dark*diffuseColor.rgb*(.17+.57*tower)*glow;
      }else if(treatment>=20.){
        float phase=fract(treatment);
        vec3 reflection=textureLod(copperProbe,refl,1.23).rgb;
        float shop=step(30.,treatment);
        float h=localPos.y;
        float floorH=fract((h-5.81)/3.54)*3.54;
        float shade=step((1.-phase)*1.98,floorH)*(1.-shop);
        float slat=smoothstep(.29,.47,fract(h*11.3))*(1.-smoothstep(.73,.93,fract(h*11.3)));
        float warm=smoothstep(.47,.67,phase);
        vec3 room=mix(vec3(.06,.09,.13),vec3(.96,.56,.254),warm);
        room=mix(room,vec3(1.,.412,.144)*(.33+.52*phase)*(.461+.539*exp(-.707*(h-2.17)*(h-2.17))),shop);
        vec3 shadeTint=vec3(.215,.087,.038)*(.44+.3*phase+.26*slat);
        outgoingLight=.37*outgoingLight+mix(.39,.23,dark)*reflection*reflection;
        outgoingLight+=shadeTint*shade*(1.-.78*dark);
        outgoingLight+=room*(dark+.137*shop)*mix(1.,.48+.31*slat,shade);
      }else if(treatment==3.){
        outgoingLight+=diffuseColor.rgb*(.25+2.24*dark);
      }else {
        outgoingLight+=dark*diffuseColor.rgb*(awning+.139*step(4.,treatment));
      }
      #include <opaque_fragment>
    `,
        )
  }
  return mat
}

export function northSentinel(scene, assets) {
  const building = assets.northsentinel
  building.position.set(3076.15, 10.59, -3508.47)
  const mat = patina()
  const skyline = building.getObjectByName('ColumbusTower')
  const sashes = building.getObjectByName('Sashes')
  const cafe = building.getObjectByName('Cafe')
  for (const mesh of [skyline, sashes, cafe]) {
    mesh.material = mat
    mesh.receiveShadow = true
    mesh.castShadow = mesh !== cafe
  }
  skyline.layers.enable(6)
  sashes.layers.set(3)
  cafe.layers.set(3)
  scene.add(building)
  return (p, time, rebuild) => {
    const r2 = (p.x - 3081) ** 2 + (p.z + 3501) ** 2 + (p.y - 27) ** 2
    building.visible = r2 < 2270 ** 2
    sashes.visible = r2 < 365 ** 2
    cafe.visible = r2 < 149 ** 2
    if (rebuild && r2 < 320 ** 2) {
      pool(3074.1, -3512.26, 10.69, 9.4, 0.72, 2)
      pool(3084.2, -3505.49, 10.32, 8, 0.46, 0)
      pool(3073.5, -3500.32, 10.42, 7.3, 0.43, 0)
    }
  }
}
