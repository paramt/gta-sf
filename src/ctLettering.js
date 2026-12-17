// The Chinatown sign shop. One typographic atlas feeds both the small shop
// signs and the double-sided light boxes. Ink, glass and tubes share a draw.
import * as T from 'three'
import { cityProbe } from './radiance.js'
import { night } from './surfaces.js'
import { rooms, paintRoom } from './ctShopWindows.js'
import { artAtlas } from './ctShopArt.js'
import { textures } from './textures.js'

// Lacquer, shadow, lettering, tube and ground reflection tint.
export const paints = {
  red: ['#be1622', '#59111d', '#ffdd91', '#ff3622', 3],
  wine: ['#802036', '#421320', '#ffe393', '#ff486b', 3],
  jade: ['#046157', '#0a292c', '#ffe6b4', '#16f6b1', 1],
  turquoise: ['#118576', '#103740', '#fff1bf', '#71ffd2', 1],
  blue: ['#167398', '#0b334d', '#ffeccd', '#2ddffd', 1],
  cobalt: ['#203b69', '#111f36', '#f9e7bd', '#32baf9', 1],
  gold: ['#eeac38', '#9c4124', '#70101c', '#ff8d1b', 2],
  ink: ['#27232d', '#15131c', '#e5c17e', '#ffa634', 0],
  plum: ['#723e66', '#442048', '#ffe5c1', '#ff6892', 5],
  ivory: ['#fff2cc', '#773425', '#af1820', '#ff592e', 4],
}
const typefaces = [
  '"Kaiti TC", KaiTi, "Songti TC", "Noto Serif CJK TC", "PMingLiU", serif',
  '"PingFang TC","Microsoft JhengHei","Noto Sans CJK TC",sans-serif',
]
const gold = '#ffdb87',
  cream = '#fff3d1'
const face = (s, style = 0) => 'bold ' + s + 'px ' + typefaces[style % 2]
const english = (s, style = 0) =>
  'bold ' + s + 'px ' + (style % 2 ? 'Barlow Condensed, sans-serif' : 'Georgia, serif')
const fill = (c, color, ...rect) => {
  c.fillStyle = color
  c.fillRect(...rect)
}
function frame(c, x, y, w, h, color, t) {
  c.strokeStyle = color
  c.lineWidth = t
  c.strokeRect(x, y, w, h)
}
function label(c, color, font, word, x, y, width) {
  c.font = font
  c.fillStyle = color
  c.fillText(word, x, y, width)
}
function title(c, s) {
  const [base, dark, ink] = paints[s.paint]
  const { style, name, hanzi } = s
  fill(c, base, 0, 0, 320, 56)
  c.shadowColor = dark
  c.shadowOffsetY = 1.6
  c.letterSpacing = '1px'
  if (style === 0 || style === 4) {
    frame(c, 5, 4, 310, 48, ink, 0.9)
    frame(c, 8, 7, 304, 42, ink, 0.6)
    label(c, ink, face(25), hanzi, 160, 20, 272)
    label(c, ink, english(11, style), name.toUpperCase(), 160, 42, 270)
    for (const x of [15, 291])
      for (const y of [11, 34]) {
        frame(c, x, y, 11, 11, ink, 1.1)
        frame(c, x + 3, y + 3, 5, 5, ink, 0.7)
      }
  } else if (style === 1 || style === 2) {
    const w = Math.min(178, hanzi.length * 30)
    label(c, ink, face(36, style), hanzi, w * 0.5 + 8, 29, w)
    fill(c, ink, w + 14, 10, 1, 36)
    const words = name.split(' ')
    const split = Math.max(1, Math.floor(words.length / 2))
    for (const [i, part] of [words.slice(0, split), words.slice(split)].entries()) {
      label(c, ink, english(19, style), part.join(' ').toUpperCase(), 164 + w * 0.5, 20 + i * 19, 288 - w)
    }
  } else if (style === 3) {
    label(c, ink, english(26, style), name.toUpperCase(), 160, 17, 290)
    label(c, ink, face(19, style), hanzi, 160, 42, 180)
    for (const x of [15, 254]) fill(c, ink, x, 39, 51, 1.1)
  } else {
    const segment = 205 / hanzi.length
    for (const [i, glyph] of [...hanzi].entries()) {
      const x = 160 + (i + 0.5 - hanzi.length / 2) * segment
      const radius = Math.min(16, segment * 0.46)
      c.beginPath()
      c.arc(x, 23, radius, 0, 2 * Math.PI)
      c.fillStyle = dark
      c.fill()
      label(c, gold, face(23), glyph, x, 23, radius * 1.68)
    }
    label(c, ink, english(10), name.toUpperCase(), 160, 48, 282)
    for (const x of [12, 275]) for (const y of [20, 26, 32]) fill(c, ink, x, y, 33, 1)
  }
}
function tube(c, tint, ...points) {
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  c.strokeStyle = tint
  c.lineWidth = 3.4
  c.shadowColor = tint
  c.shadowBlur = 6
  c.stroke()
  c.shadowBlur = 0
  c.lineWidth = 1.1
  c.strokeStyle = cream
  c.stroke()
}
function neon(c, s) {
  const { blade, style } = s
  const [base, dark, , tint] = paints[s.paint]
  const han = /[^ A-Z]/.test(blade)
  const bright = han && (style === 2 || style === 4)
  const bg = bright
    ? '#dbbe89'
    : han && style === 1 && s.paint !== 'ivory' && s.paint !== 'gold'
      ? base
      : dark
  fill(c, bg, 0, 0, 90, 360)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  frame(c, 5, 6, 80, 348, bright ? '#d62222' : tint, 3)
  frame(c, 6, 7, 78, 346, bright ? '#8d1817' : gold, 1)
  const cocktail = blade === 'BUDDHA',
    wok = blade === 'WOK'
  const start = blade === 'BAKERY' || wok ? 52 : 20
  const end = cocktail ? 275 : wok ? 279 : 338
  const word = [...blade.replaceAll(' ', '')]
  const cell = (end - start) / word.length
  if (cocktail) {
    tube(c, '#72dfff', [14, 284], [76, 284], [45, 316], [14, 284])
    tube(c, '#72dfff', [45, 316], [45, 337])
    tube(c, '#72dfff', [30, 338], [59, 338])
    tube(c, '#ff5f38', [61, 277], [42, 302], [37, 299])
  }
  if (wok) {
    label(c, cream, english(25), 'THE', 45, 30, 68)
    label(c, cream, english(25), 'SHOP', 45, 323, 70)
    tube(c, tint, [18, 281], [26, 295], [45, 299], [64, 295], [72, 281], [18, 281])
  } else if (blade === 'BAKERY') {
    label(c, gold, face(29), '餅家', 45, 31, 62)
  }
  if (!cocktail && !wok && !bright) {
    for (const y of [13, 346]) for (let i = 0; i < 6; i++) fill(c, cream, 16 + i * 11, y, 3, 3)
  }
  for (const [i, glyph] of word.entries()) {
    c.save()
    c.translate(45, start + (i + 0.5) * cell)
    if (han) {
      const disc = style === 0 || style === 3
      if (disc) {
        c.beginPath()
        c.arc(0, 0, 35, 0, 2 * Math.PI)
        c.strokeStyle = tint
        c.lineWidth = 2.4
        c.stroke()
        c.fillStyle = '#160f19'
        c.fill()
      }
      const size = Math.min(cell * 0.87, disc ? 50 : 65)
      c.shadowColor = bright ? '#cc6e42' : tint
      c.shadowBlur = bright ? 1 : 7
      label(c, bright ? '#a5130f' : style === 1 ? cream : tint, face(size, style), glyph, 0, 1, 70)
      if (!bright) {
        c.shadowBlur = 0
        c.strokeStyle = cream
        c.lineWidth = 0.82
        c.strokeText(glyph, 0, 1, 70)
      }
    } else {
      c.font = english(66, 1)
      c.scale(1.3, cell / 58)
      c.lineWidth = 5.4
      c.strokeStyle = tint
      c.shadowColor = tint
      c.shadowBlur = 8
      c.strokeText(glyph, 0, 1, 43)
      c.shadowBlur = 0
      c.strokeStyle = cream
      c.lineWidth = 1.65
      c.strokeText(glyph, 0, 1, 43)
    }
    c.restore()
  }
}

const tradesign = {
  tea: '茗茶',
  restaurant: '點心',
  jewelry: '翡翠',
  bakery: '餅家',
  gifts: '禮品',
  arts: '藝廊',
  bar: '酒吧',
  hotel: '旅店',
  books: '書局',
  herbs: '藥材',
  salon: '美髮',
  market: '果菜',
  wok: '鑊店',
  fortune: '幸運',
}
// Painted gold foil and red paper seals on the glass. The foil's black
// backing is keyed away in the shader, so the doors stay opaque to the GPU.
function door(c, trade) {
  fill(c, '#000', 0, 0, 192, 144)
  for (const [r, t] of [
    [63, 3],
    [57, 1.1],
  ]) {
    c.beginPath()
    c.ellipse(96, 72, r * 1.34, r * 0.81, 0, 0, Math.PI * 2)
    c.lineWidth = t
    c.strokeStyle = gold
    c.stroke()
  }
  label(c, gold, face(48), tradesign[trade], 96, 68, 118)
  c.letterSpacing = '1px'
  label(c, cream, english(14, 1), 'SAN FRANCISCO', 96, 99, 103)
}

function atlas(sites) {
  const canvas = document.createElement('canvas')
  const signs = new Map()
  for (const s of sites) if (s.blade && !signs.has(s.blade)) signs.set(s.blade, s)
  const bladesY = Math.ceil(sites.length / 12) * 56
  const decalsY = bladesY + Math.ceil(signs.size / 45) * 360
  const roomsY = decalsY + 144
  const w = (canvas.width = 4096),
    h = (canvas.height = roomsY + 512)
  const c = canvas.getContext('2d', { alpha: false })
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  function tile(i, y, width, height, draw) {
    const cols = Math.floor(w / width)
    const x = (i % cols) * width
    y += Math.floor(i / cols) * height
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.rect(0, 0, width, height)
    c.clip()
    draw()
    c.restore()
    return [(x + 2) / w, (y + height - 2) / h, (x + width - 2) / w, (y + 2) / h]
  }
  const uv = new Map()
  for (const [i, s] of [...signs.values()].entries())
    uv.set(
      s.blade,
      tile(i, bladesY, 90, 360, () => neon(c, s)),
    )
  const seals = rooms.map((trade, i) => tile(i, decalsY, 192, 144, () => door(c, trade)))
  rooms.forEach((trade, i) => tile(i, roomsY, 512, 256, () => paintRoom(c, trade, i)))
  for (const [i, site] of sites.entries()) {
    site.label = tile(i, 0, 320, 56, () => title(c, site))
    site.sign = uv.get(site.blade)
    site.room = rooms.indexOf(site.cookie ? 'fortune' : site.trade)
    site.seal = seals[site.room]
  }
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

// Finishes 1 & 2 are painted and backlit signs, 3 is a tube, 4 is applied
// lettering, 5 is a silk valance, 6 a turned tile, 7 a fretwork screen,
// 8-10 are printed goods, murals and luminous transfers, 11 a silk lantern.
// Negative finishes address the optical rooms on the lower two atlas rows.
export function ctMaterial(sites) {
  const mat = new T.MeshLambertMaterial({ map: atlas(sites), vertexColors: true, side: T.DoubleSide })
  const murals = artAtlas()
  mat.customProgramCacheKey = () => 'chinatown-shops'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      ctNight: night,
      ctProbe: cityProbe,
      ctArt: { value: murals },
      ctStucco: { value: textures.stucco },
    })
    s.vertexShader =
      'attribute float ctFinish; varying float paint; varying vec3 panel;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      paint=ctFinish;
      panel=position;
    `,
      )
    s.fragmentShader =
      `
      varying float paint;
      varying vec3 panel;
      uniform float ctNight;
      uniform samplerCube ctProbe;
      uniform sampler2D ctArt,ctStucco;
    ` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      float accent=0.;
      if((paint>.5&&paint<2.5)||abs(paint-4.)<.4){
        vec3 ink=texture2D(map,vMapUv).rgb;
        if(paint>3.5 && ink.r<.145)discard;
        diffuseColor.rgb*=ink;
      }else if(paint>7.5&&paint<10.5){
        vec4 ink=texture2D(ctArt,vMapUv);
        if(ink.a<.385)discard;
        diffuseColor.rgb*=ink.rgb;
      }else if(paint>4.5&&paint<7.5){
        vec2 uv=vMapUv;
        if(paint<5.5){
          float hem=uv.y-.184*pow(abs(sin(3.14159*uv.x)),2.);
          if(hem<0.)discard;
          accent=1.-smoothstep(.041,.079,abs(hem-.097));
        } else if(paint<6.5){
          float crest=cos(6.283185*uv.x);
          float tile=fwidth(uv.x);
          float ribs=clamp(1.-tile,0.,1.);
          diffuseColor.rgb*=1.+ribs*(crest*.36-.36*step(.945,fract(uv.y*4.)));
          accent=.33*ribs*pow(max(0.,crest),4.);
        }else{
          // Quarter-turn fret motifs and a central circular opening.
          vec2 p=abs(fract(uv)-.5);
          float d=abs(length(p*vec2(1.84,1.))-.276);
          d=min(d,abs(max(p.x*1.84,p.y)-.354));
          d=min(d,min(.5-p.x,.5-p.y));
          vec2 corner=abs(p-vec2(.35,.254));
          d=min(d,abs(max(corner.x*1.84,corner.y)-.137));
          d=min(d,min(max(.18-p.x,p.y),max(.23-p.x,abs(.404-p.y))));
          if(d>.028)discard;
          accent=.54*(1.-smoothstep(.008,.027,abs(length(p*vec2(1.84,1.))-.276)));
        }
      }
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if(paint<-.5){
        // View-dependent back wall. Keep each column straight even when
        // the camera looks almost parallel to the glass.
        vec3 dir=normalize(panel-cameraPosition);
        vec3 N=normal*mat3(viewMatrix);
        float incidence=max(.07,dot(N,-dir));
        vec2 d=vec2(dot(dir.xz,vec2(N.z,-N.x)),-dir.y)/(incidence+.31);
        vec2 sheet=vec2(textureSize(map,0));
        float room=-paint-1.;
        vec2 origin=vec2(mod(room,8.)*512.+2.,sheet.y-510.+256.*floor(room/8.));
        vec2 pos=vec2(vMapUv.x,.904-vMapUv.y*.792)+d*vec2(.163,.24);
        vec2 delta=vec2(508.,252.)/sheet;
        vec2 coord=origin/sheet+vec2(fract(pos.x),clamp(pos.y,.012,.988))*delta;
        vec3 roomColor=textureGrad(map,coord,dFdx(pos)*delta,dFdy(pos)*delta).rgb;
        vec3 sky=textureLod(ctProbe,reflect(dir,N),.94).rgb;
        float reflectance=.196+.66*pow(1.-clamp(incidence,0.,1.),2.3);
        vec3 tint=room<.5?vec3(.8,1.,.81):room<1.5?vec3(1.,.69,.52):
          room<2.5?vec3(.86,1.,1.):room>7.5&&room<8.5?vec3(.82,.42,.96):vec3(1.);
        float light=.82+.166*sin(17.*room);
        float foot=.33+.67*smoothstep(.01,.31,vMapUv.y);
        outgoingLight=mix(roomColor*tint*(.72+1.18*ctNight)*light+vec3(.004,.009,.016),
          sky*sky*.95,reflectance)*foot;
        diffuseColor.rgb=vec3(.007,.012,.022);
      }else if(paint>10.5){
        // Fine vertical silk ribs and a hot centre behind each shop lantern.
        float rib=.66+.34*abs(sin(3.14159*vMapUv.x*2.));
        float silk=.67+.33*cos(6.28318*(vMapUv.y-.50));
        float bulb=pow(max(0.,sin(3.14159*clamp(vMapUv.y,0.,1.))),2.);
        outgoingLight=outgoingLight*.32+rib*silk*(vec3(.99,.073,.022)+vec3(.69,.198,.023)*bulb)*(.68+ctNight*1.01);
      }else if(paint>.5&&paint<4.5){
        vec3 pigment=diffuseColor.rgb;
        diffuseColor.rgb*=.11;
        float strength=paint<1.5?.14+ctNight*.74:paint<2.5?.405+ctNight*1.63:paint<3.5?.69+ctNight*1.89:.38+ctNight*.48;
        outgoingLight+=pigment*strength;
      }else{
        float grit=fract(52.9829189*fract(dot(floor(panel*140.),vec3(.06711056,.00583715,.01493))));
        vec2 grainUV=vec2(panel.x+panel.z,panel.y);
        float grain=texture2D(ctStucco,grainUV*vec2(.21,.104)).r;
        outgoingLight*=.781+.169*grit+.304*grain;
        if(abs(paint-6.)<.5)outgoingLight+=accent*vec3(.25,.345,.272);
        else if(accent>.01)outgoingLight=mix(outgoingLight,vec3(1.,.58,.177)*(.62+ctNight*.28),accent);
        if(paint>7.5){
          float emission=paint>9.5?.6:paint>8.5?.115:.36;
          outgoingLight+=diffuseColor.rgb*(.134+emission*ctNight);
          if(paint>8.5&&paint<9.5)outgoingLight*=.50+.94*grain;
        }else outgoingLight+=diffuseColor.rgb*ctNight*.057;
      }
      #include <opaque_fragment>
    `,
        )
  }
  return mat
}
