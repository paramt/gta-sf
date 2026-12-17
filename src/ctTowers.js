// Grant and California. One local coordinate frame serves the two pagodas
// and the cathedral. Positive model Z points back down Grant toward Bush.
import * as T from 'three'
import { night } from './surfaces.js'
import { textures } from './textures.js'
import { pool } from './streetLights.js'
import { cityProbe } from './radiance.js'

const signs = [
  ['CATHAY  HOUSE', '國泰樓', '#821d1e', '#ffdc86'],
  ['SING  CHONG', '百貨', '#1b3a38', '#ffeebf'],
  ['FINE  JADE', '翡翠玉器', '#195648', '#e0e8bb'],
  ['SING  FAT', '金銀珠寶', '#752029', '#ffd36b'],
  ['CHINA  SILK', '絲綢莊', '#293b59', '#ffebcb'],
  ['GOLD LEAF TEA', '金葉茶莊', '#662021', '#ffe3a7'],
]

function dial(c) {
  c.save()
  c.translate(256, 1792)
  c.fillStyle = '#141c29'
  c.beginPath()
  c.arc(0, 0, 256, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#fff6ce'
  c.strokeStyle = '#ece0c5'
  c.lineWidth = 3
  for (const radius of [237, 223, 152]) {
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.stroke()
  }
  for (let j = 0; j < 60; j++) {
    c.fillRect(-2, -238, 4, j % 5 === 0 ? 16 : 9)
    c.rotate(Math.PI / 30)
  }
  c.font = 'bold 51px Georgia, serif'
  for (const roman of ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']) {
    c.fillText(roman, 0, -185, 77)
    c.rotate(Math.PI / 6)
  }
  c.fillStyle = '#ffda90'
  for (const [angle, r] of [
    [-1.03, 132],
    [1.14, 209],
  ]) {
    c.save()
    c.rotate(angle)
    c.beginPath()
    c.moveTo(-5, 46)
    c.lineTo(-10, -r * 0.73)
    c.lineTo(0, -r)
    c.lineTo(10, -r * 0.73)
    c.lineTo(5, 46)
    c.fill()
    c.beginPath()
    c.arc(0, -r * 0.66, 14, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }
  c.beginPath()
  c.arc(0, 0, 18, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

// Paint merchandise on a second plane behind the glass. The width is three
// times the visible area so it slides past the jambs at oblique angles.
function cases(c, i) {
  const paint = ['#3b1d15', '#331916', '#151e20', '#401514', '#292132', '#3a1e15'][i]
  const rect = (x, y, w, h, col) => {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  const oval = (x, y, w, h, col) => {
    c.fillStyle = col
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    c.fill()
  }
  c.save()
  c.translate(1024, 340 * i)
  rect(0, 0, 1024, 340, paint)
  const palette = ['#e9c084', '#c04527', '#c5954e', '#528580', '#763028', '#997154', '#efbe7b', '#d4ab92']
  const decor = (j) => palette[(11 + j * 3 + i * 5) % 8]
  for (let j = 0; j < 12; j++) {
    const x = 43 + j * 86
    rect(x - 41, 58, 78, 235, '#2b1c18')
    for (let k = 0; k < 6; k++) rect(x - 36 + 13 * k, 73, 4, 199, '#634022')
    const glow = c.createRadialGradient(x, 82, 1, x, 82, 94)
    glow.addColorStop(0, '#ffac57b7')
    glow.addColorStop(1, '#f06e1800')
    rect(x - 74, 5, 148, 183, glow)
    rect(x - 7, 36, 14, 9, '#241516')
    oval(x, 47, 7, 3, '#fff9c0')
    if (i === 0) {
      // Lamp, table and spindle-back dining chairs.
      if (j % 2 === 0) {
        rect(x - 1, 52, 2, 38, '#351314')
        oval(x, 107, 22, 24, '#fb401d')
        oval(x, 108, 15, 21, '#ff7d28')
        oval(x, 109, 8, 16, '#ffb145')
        rect(x - 4, 132, 8, 9, '#d2a930')
      } else {
        rect(x - 25, 82, 50, 74, '#26110f')
        rect(x - 21, 86, 42, 66, '#bb9d6d')
        oval(x - 6, 103, 9, 9, '#d86b43')
        for (let q = 0; q < 6; q++) oval(x + 12 - q * 3, 135 + q * 2, 6, 8 - q * 0.43, '#535941')
      }
      for (const dx of [-24, 24]) {
        rect(x + dx - 15, 178, 30, 42, '#964026')
        rect(x + dx - 13, 181, 26, 39, '#211318')
        rect(x + dx - 2, 183, 4, 37, '#88361c')
      }
      rect(x - 40, 217, 80, 29, '#944527')
      rect(x - 41, 212, 82, 6, '#fff3c9')
      oval(x - 13, 209, 9, 4, '#ecd9bc')
      rect(x + 10, 202, 6, 10, '#eed1b6')
    } else if (i === 2 || i === 3) {
      // Necklaces alternating with circular jade pendants and lidded cases.
      if ((j + i) % 3 === 0) {
        rect(x - 31, 153, 62, 37, '#571518')
        rect(x - 31, 153, 62, 4, '#e5bd79')
        oval(x, 119, 21, 28, '#b78651')
        oval(x, 119, 18, 24, i === 2 ? '#507859' : '#934c37')
        oval(x, 119, 9, 12, '#34231d')
        oval(x - 8, 107, 3, 5, '#fada8f')
      } else if ((j + i) % 3 === 1) {
        for (let k = 0; k < 3; k++) {
          rect(x - 38, 176 - k * 30, 76, 17, '#331f19')
          rect(x - 38, 176 - k * 30, 76, 3, '#b59a60')
          for (let u = 0; u < 4; u++) {
            rect(x - 34 + 18 * u, 159 - k * 30, 14, 17, k === 1 ? '#502733' : '#d3ba93')
            oval(x - 27 + 18 * u, 164 - k * 30, 5, 4, i === 2 ? '#418262' : '#d39856')
          }
        }
      } else {
        oval(x, 189, 32, 10, '#9e633b')
        oval(x, 183, 29, 9, '#352524')
        rect(x - 12, 121, 24, 63, '#251c1a')
        oval(x, 124, 29, 12, '#eed1b7')
        rect(x - 11, 105, 22, 18, '#efd1b6')
        oval(x, 133, 21, 23, '#e4c6ad')
        for (let p = -9; p <= 9; p++)
          oval(x + p * 1.8, 151 - p * p * 0.384, 2.4, 2.4, i === 2 ? '#256b53' : '#c28629')
        oval(x, 155, 4, 6, i === 2 ? '#138474' : '#fff082')
      }
      rect(x - 42, 213, 84, 46, '#8c5238')
      rect(x - 42, 209, 84, 4, '#ffecb2')
      for (let p = -2; p <= 2; p++) {
        rect(x + p * 15 - 6, 227, 12, 11, '#572320')
        oval(x + p * 15, 226, 3.1, 2.6, '#ffc750')
      }
    } else {
      for (let k = 0; k < 3; k++) {
        const y = 130 + k * 63
        rect(x - 41, y, 83, 7, '#995435')
        rect(x - 41, y, 83, 2, '#edba79')
        for (let p = -1; p <= 1; p++) {
          const u = x + 24 * p
          const tint = decor(k * 3 + p * 2 + j)
          if (i === 1) {
            // Glazed vases.
            oval(u, y - 17, 11, 17, tint)
            rect(u - 4, y - 40, 8, 17, tint)
            oval(u, y - 40, 7, 2.4, '#ede3bf')
            rect(u - 10, y - 19, 20, 4, '#2d3844')
            oval(u - 6, y - 20, 2, 7, '#fff5b085')
          } else if (i === 4) {
            // Bolts of silk.
            rect(u - 11, y - 53, 22, 53, tint)
            for (let m = 0; m < 4; m++) oval(u + 1, y - 6 - m * 12, 5, 4, decor(p + k + m))
            rect(u - 10, y - 53, 4, 53, '#fff3d842')
          } else {
            // Lidded tea tins.
            rect(u - 9, y - 37, 19, 37, tint)
            rect(u - 10, y - 39, 21, 5, '#dab15b')
            oval(u + 1, y - 19, 6, 8, '#efd5ad')
            rect(u - 1, y - 23, 3, 10, '#8b332b')
          }
        }
      }
    }
  }
  for (let k = 0; k < 6; k++) rect(3 + k * 172, 41, 9, 238, '#6f3b29')
  rect(0, 276, 1024, 4, '#ffb762')
  rect(0, 281, 1024, 20, '#64331e')
  c.restore()
}

function neon(c, i) {
  c.save()
  c.translate(512 + 112 * i, 1664)
  c.fillStyle = i ? '#0c2a25' : '#260d12'
  c.fillRect(0, 0, 112, 384)
  c.strokeStyle = i ? '#5bdbb1' : '#ff4e32'
  c.shadowColor = i ? '#5eeac0' : '#ff3e24'
  c.shadowBlur = 10
  c.lineWidth = 3
  c.strokeRect(8, 7, 96, 370)
  const letters = i ? '金銀珠寶' : 'CATHAY'
  c.font = i ? 'bold 76px "Songti TC","PingFang TC",serif' : 'bold 54px Georgia,serif'
  c.fillStyle = i ? '#bcffdf' : '#ffcb8d'
  for (let j = 0; j < letters.length; j++) {
    const y = 16 + ((j + 0.5) * 350) / letters.length
    c.strokeText(letters[j], 56, y, 80)
    c.fillText(letters[j], 56, y, 80)
  }
  c.restore()
}

function upstairs(c, i) {
  c.save()
  c.translate(768, 1664 + 128 * i)
  c.fillStyle = i === 1 ? '#deb077' : '#c39171'
  c.fillRect(0, 0, 256, 128)
  c.fillStyle = '#76442f'
  c.fillRect(0, 101, 256, 27)
  c.fillStyle = '#764738'
  c.fillRect(0, 14, 256, 3)
  c.fillStyle = '#f7d19f'
  c.fillRect(0, 0, 256, 14)
  for (let j = 0; j < 3; j++) {
    const x = 43 + j * 85
    c.fillStyle = '#52382d'
    if (i === 1) {
      c.fillRect(x - 31, 24, 62, 80)
      for (let k = 0; k < 4; k++) {
        for (let p = 0; p < 9; p++) {
          c.fillStyle = ['#843e28', '#372521', '#582e25', '#ac7047'][(p * 2 + k + j) % 4]
          c.fillRect(x - 28 + p * 6, 29 + k * 19, 5, 13)
        }
        c.fillStyle = '#edb179'
        c.fillRect(x - 31, 43 + k * 19, 62, 2)
      }
    } else {
      c.fillRect(x - 17, 34, 34, 38)
      c.fillStyle = i === 0 ? '#524342' : '#af7947'
      c.fillRect(x - 14, 37, 28, 32)
      c.fillStyle = '#582f1d'
      c.fillRect(x - 33, 83, 65, 9)
      for (const d of [-25, 25]) c.fillRect(x + d, 89, 5, 15)
    }
    c.fillStyle = '#392726'
    c.fillRect(x + 24, 0, 2, 27 + j * 5)
    const glow = c.createRadialGradient(x + 25, 28 + j * 5, 4, x + 25, 28 + j * 5, 45)
    glow.addColorStop(0, '#ffe9a9')
    glow.addColorStop(1, '#ffc87100')
    c.fillStyle = glow
    c.fillRect(x - 20, 14, 85, 76)
    c.fillStyle = i ? '#fff5c0' : '#ed6b35'
    c.beginPath()
    c.arc(x + 25, 28 + j * 5, 7, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}

function transfers() {
  const atlas = document.createElement('canvas')
  atlas.width = 2048
  atlas.height = 2048
  const c = atlas.getContext('2d')
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const [row, [name, zh, bg, ink]] of signs.entries()) {
    c.save()
    c.translate(0, row * 256)
    c.fillStyle = bg
    c.fillRect(0, 0, 1024, 256)
    c.strokeStyle = '#b89750'
    c.lineWidth = 3
    c.strokeRect(11, 12, 1002, 232)
    c.strokeRect(18, 23, 988, 210)
    c.fillStyle = ink
    c.save()
    c.translate(367, 137)
    c.scale(1, 1.62)
    c.font = 'bold 93px Georgia, serif'
    c.fillText(name, 0, 0, 634)
    c.restore()
    c.fillRect(705, 54, 4, 151)
    c.save()
    c.translate(854, 134)
    c.scale(0.73, 1.38)
    c.font = 'bold 104px "Songti TC", "PingFang TC", serif'
    c.fillText(zh, 0, 0, 338)
    c.restore()
    c.restore()
    cases(c, row)
  }
  c.fillStyle = '#bba989'
  c.fillRect(512, 1536, 512, 128)
  c.fillStyle = '#3b2b20'
  c.font = 'bold 35px Georgia, serif'
  c.fillText('SON, OBSERVE THE TIME', 768, 1579, 470)
  c.fillText('AND FLY FROM EVIL', 768, 1626, 458)
  dial(c)
  neon(c, 0)
  neon(c, 1)
  for (let i = 0; i < 3; i++) upstairs(c, i)
  const t = new T.CanvasTexture(atlas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function glazed() {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const art = transfers()
  mat.onBeforeCompile = (s) => {
    s.uniforms.ctDusk = night
    s.uniforms.ctGrain = { value: textures.stucco }
    s.uniforms.ctSigns = { value: art }
    s.uniforms.ctSky = cityProbe
    const varying = `
      varying vec3 ctLocal, ctNormal, ctRay, ctWorldN;
      varying float ctLayer;
      varying vec2 ctUv;
    `
    s.vertexShader =
      'attribute float _finish;\n' +
      varying +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      ctLocal=position;
      ctNormal=normal;
      ctLayer=_finish;
      ctUv=vec2(uv.x,1.-uv.y);
      ctRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
      ctWorldN=mat3(modelMatrix)*normal;
    `,
      )
    s.fragmentShader =
      varying +
      `
      uniform float ctDusk;
      uniform sampler2D ctGrain, ctSigns;
      uniform samplerCube ctSky;
      float ctSeed(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 grid=abs(ctNormal.y)>.67?ctLocal.xz:vec2(abs(ctNormal.x)>abs(ctNormal.z)?ctLocal.z:ctLocal.x,ctLocal.y);
      float patina=texture2D(ctGrain,grid*.176).r;
      float rainMarks=texture2D(ctGrain,grid*vec2(.431,.046)).r;
      float dark=smoothstep(.049,.719,ctDusk);
      vec3 reflectedRay=reflect(normalize(ctRay),normalize(ctWorldN));
      float shop=0.;
      float ink=0.;
      float upper=0.;
      if(ctLayer<4.5){
        diffuseColor.rgb*=.91+.212*patina+.14*(rainMarks-.54);
        if(ctLayer>3.5){
          vec2 st=grid*vec2(4.01,10.27);
          st.x+=.5*mod(floor(st.y),2.);
          vec2 grad=max(vec2(.001),fwidth(st));
          vec2 d=.5-abs(fract(st)-.5);
          vec2 joint=1.-smoothstep(vec2(.015,.028),vec2(.036,.062)+grad*.52,d);
          float soft=1.-smoothstep(.133,1.44,grad.y);
          float pressure=(ctSeed(floor(st))-.5)*.259;
          vec3 grout=vec3(.497,.36,.241);
          diffuseColor.rgb=mix(diffuseColor.rgb*(1.+soft*pressure),grout,.51*soft*max(joint.x,joint.y));
        }
      } else if(ctLayer<12.5){
        vec2 p;
        if(ctLayer>5.68 && ctLayer<5.98){
          float phase=(ctLayer-5.75)/.19;
          vec3 side=vec3(ctWorldN.z,0.,-ctWorldN.x);
          vec3 ray=normalize(ctRay);
          float entry=max(.38,abs(dot(normalize(ctWorldN),ray)));
          float hor=ctUv.x*.256+.372+dot(side,ray)*.148/entry;
          float vert=ctUv.y*.786+.054+ray.y*.119/entry;
          p=vec2(770.+251.*clamp(hor,0.,1.),1670.+115.*clamp(1.-vert,0.,1.)+128.*floor(phase*3.));
          upper=1.;
        } else if(abs(fract(ctLayer)-.25)<.06){
          p=vec2(513.+112.*(floor(ctLayer)-5.)+110.*ctUv.x,1666.+380.*(1.-ctUv.y));
          ink=1.91;
        } else if(fract(ctLayer)>.4){
          vec3 side=vec3(ctWorldN.z,0.,-ctWorldN.x);
          vec3 ray=normalize(ctRay);
          float nearFace=max(.28,abs(dot(normalize(ctWorldN),ray)));
          vec2 parallax=vec2(dot(side,ray),ray.y)/nearFace;
          vec2 back=clamp(ctUv+parallax*vec2(.257,.106), vec2(-.94,-.04), vec2(1.94,1.04));
          p=vec2(1535.+339.*(back.x-.5), 13.+311.*(1.-back.y)+340.*(floor(ctLayer)-5.));
          shop=1.;
        } else if(ctLayer<10.9){
          p=vec2(2.+1020.*ctUv.x,2.+(1.-ctUv.y)*252.+256.*(ctLayer-5.));
          ink=1.;
        } else if(ctLayer<11.5){
          p=vec2(514.+508.*ctUv.x,1538.+(1.-ctUv.y)*124.);
          ink=.166;
        } else {
          if(length(ctUv-.5)>.494)discard;
          p=vec2(2.+508.*ctUv.x,1538.+508.*(1.-ctUv.y));
          ink=.74;
        }
        diffuseColor.rgb=texture2D(ctSigns,vec2(p.x,2048.-p.y)/2048.).rgb;
      }
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float h=ctLocal.y;
      float high=smoothstep(12.,19.,h);
      if(ctLayer<4.5){
        // Concealed uplights skim the terra cotta, and graze the belfry.
        vec2 d1=abs(ctLocal.xz-vec2(-8.52,-16.36));
        vec2 d2=abs(ctLocal.xz-vec2(-9.55,13.97));
        vec2 d3=abs(ctLocal.xz-vec2(19.86,-21.04));
        float pagoda=min(max(d1.x,d1.y),max(d2.x,d2.y));
        float altar=max(d3.x,d3.y);
        float lum=high*(1.-smoothstep(3.2,5.1,pagoda));
        float spire=(1.-smoothstep(3.4,5.7,altar))*(.38+.62*high);
        float warmth=ctLocal.x<0.? .148+.45*lum:.093+.617*spire;
        float brace=1.-smoothstep(.4,1.4,abs(d3.x-3.05));
        warmth+=.56*brace*(1.-smoothstep(2.,5.,d3.y))*exp(-abs(h-6.5)*.2);
        outgoingLight+=dark*diffuseColor.rgb*vec3(1.,.676,.385)*warmth;
        if(ctLayer>.5 && ctLayer<2.5){
          float gold=1.-step(1.5,ctLayer);
          vec3 env=textureLod(ctSky,reflectedRay,2.1).rgb;
          outgoingLight+=env*env*(.174+.148*gold)*sqrt(diffuseColor.rgb);
          outgoingLight+=diffuseColor.rgb*mix(vec3(.12,.82,.79),vec3(1.13,.72,.25),gold)*(.16+dark)*(.58+.53*high);
          float shine=pow(max(.0,dot(reflectedRay,baySun)),34.);
          outgoingLight+=shine*(1.-dark)*.42*mix(vec3(.61,.91,.86),vec3(1.,.68,.36),gold);
        }else if(ctLayer>2.5 && ctLayer<3.5){
          outgoingLight+=diffuseColor.rgb*(.122+3.41*dark);
        }
      } else if(upper>.5){
        float seed=(ctLayer-5.75)/.19;
        float live=smoothstep(.454,.699,seed);
        float blind=smoothstep(.98-seed,.99-seed,ctUv.y*.83);
        float slat=.819+.181*sin(h*62.)*(1.-smoothstep(.051,.16,fwidth(h)));
        vec3 drape=mix(vec3(.179,.104,.077),vec3(.488,.321,.197),seed)*slat;
        vec3 wall=mix(diffuseColor.rgb,drape,.71*blind);
        float border=min(min(ctUv.x,1.-ctUv.x),min(ctUv.y,1.-ctUv.y));
        vec3 glow=wall*mix(vec3(.069,.083,.103),vec3(1.32,.971,.853),live);
        vec3 reflection=textureLod(ctSky,reflectedRay,1.061).rgb;
        outgoingLight=reflection*reflection*(.334-.225*dark);
        outgoingLight+=(.133*wall+.92*dark*glow)*(.56+.44*smoothstep(.0,.19,border));
        diffuseColor.rgb*=.133;
      } else if(ctLayer<12.5){
        if(shop>.5){
          vec3 reflection=textureLod(ctSky,reflectedRay,.91).rgb;
          float border=min(min(ctUv.x,1.-ctUv.x),min(ctUv.y,1.-ctUv.y));
          float glow=.296+.793*dark;
          float grazing=1.-abs(dot(normalize(ctWorldN),normalize(ctRay)));
          outgoingLight=reflection*reflection*(.215+.195*grazing-.111*dark)+outgoingLight*.118;
          outgoingLight+=glow*diffuseColor.rgb*(.51+.51*smoothstep(.0,.119,border));
          diffuseColor.rgb*=.277;
        }else outgoingLight+=diffuseColor.rgb*(.154+1.96*dark)*ink;
      } else if(ctLayer<13.5){
        vec2 lead=fract(vec2(grid.x+grid.y,grid.x-grid.y)*2.56);
        vec2 dist=.5-abs(lead-.5);
        float body=smoothstep(.014,.115,min(dist.x,dist.y));
        vec3 tint=mix(diffuseColor.rgb,diffuseColor.gbr,ctSeed(floor(grid*2.56))*.276);
        outgoingLight+=tint*(.137+1.766*dark)*(.46+.54*body);
      } else if(ctLayer<14.5){
        float pulse=sin(grid.x*21.24);
        float softness=smoothstep(.04,.24,fwidth(grid.x));
        float lamp=mix(smoothstep(.569,.86,pulse),.268,softness);
        outgoingLight=diffuseColor.rgb*(.486+dark*(.625+4.13*lamp));
      } else if(ctLayer<15.5){
        float rib=.831+.169*sin(h*61.);
        outgoingLight+=diffuseColor.rgb*rib*(.218+2.93*dark);
      } else {
        float seed=fract(ctLayer);
        float shade=smoothstep(.39,.7,seed);
        float warm=step(21.,ctLayer);
        float phase=fract(h*.267+seed*.733);
        float blind=smoothstep(.14,.19,phase)*(.63+.37*step(.62,seed));
        float slat=.874+.126*sin(h*46.)*(1.-smoothstep(.051,.21,fwidth(h)))*blind;
        vec3 reflection=textureLod(ctSky,reflectedRay,1.19).rgb;
        vec3 room=mix(vec3(.028,.034,.039),vec3(.839,.388,.151),shade);
        room+=warm*vec3(.383,.215,.035);
        outgoingLight=.233*outgoingLight+reflection*reflection*(.29-.136*dark);
        float lateral=sin(grid.x*6.2+h*.661)*.5+.5;
        vec3 curtain=mix(vec3(.136,.072,.035),vec3(.185,.146,.116),lateral);
        outgoingLight+=room*(.045+.76*dark)*slat*(.41+.62*blind);
        outgoingLight+=curtain*blind*(1.-dark)*.346;
      }
      #include <opaque_fragment>
    `,
        )
  }
  return mat
}

export function ctTowers(scene, assets, lots) {
  const block = assets.cttowers
  block.position.set(3001.2, 30, -3046.8)
  block.rotation.y = 0.161
  const c = Math.cos(block.rotation.y),
    s = Math.sin(block.rotation.y)
  const east = (x, y) => block.position.x + c * x - s * y
  const south = (x, y) => block.position.z - s * x - c * y
  const mat = glazed()
  const lettering = block.getObjectByName('Lettering')
  const finish = block.getObjectByName('Carpentry')
  const close = block.getObjectByName('Metalwork')
  const far = block.getObjectByName('GrantSkyline')
  const shells = ['SingChong', 'SingFat', 'OldStMary'].map((name) => block.getObjectByName(name))
  for (const mesh of block.children) {
    mesh.material = mat
    mesh.receiveShadow = true
    mesh.castShadow = mesh !== close && mesh !== lettering && mesh !== finish
    if (mesh === finish || mesh === close) mesh.layers.set(3)
    else if (mesh !== lettering) mesh.layers.enable(6)
  }
  // The original survey ends at the cathedral's masonry. Keep the steps
  // clear of people while leaving space to pass along California.
  for (const [x, y, width, depth] of [
    [19.86, 15.41, 7.11, 4.54],
    [12.766, 19.31, 4.11, 3.21],
    [26.954, 17.84, 4.11, 6.08],
    [6.12, 55.48, 1.46, 3.78],
  ])
    lots.collider(east(x, y), south(x, y), width, depth, block.rotation.y)
  scene.add(block)
  return (p, _time, rebuild) => {
    const d = (p.x - 3000) ** 2 + (p.z + 3055) ** 2 + (p.y - 41) ** 2
    block.visible = d < 2360 ** 2
    far.visible = d >= 440 ** 2
    for (const mesh of shells) mesh.visible = !far.visible
    finish.visible = d < 245 ** 2
    close.visible = d < 128 ** 2
    lettering.visible = d < 350 ** 2
    if (rebuild && d < 330 ** 2) {
      for (const [x, y, h, r, k, tint] of [
        [-4.1, 14.7, 30.1, 8.5, 0.71, 2],
        [-17.2, 11.8, 31.1, 8.7, 0.46, 0],
        [-3.9, 25.2, 29.3, 7.9, 0.42, 0],
        [-4.03, -11.1, 31.1, 7.6, 0.49, 0],
        [-4.28, -21.1, 31.38, 6.6, 0.54, 2],
        [-13.5, -8.7, 31.3, 8.31, 0.51, 2],
        [15.7, 14.41, 29, 6, 0.36, 0],
        [23.4, 14.41, 29, 6, 0.36, 0],
      ])
        pool(east(x, y), south(x, y), h, r, k, tint)
    }
  }
}
