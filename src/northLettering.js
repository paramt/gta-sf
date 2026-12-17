// One set of shared textures for the whole neighbourhood. Shop windows
// have a second atlas so parallax never samples an adjacent sign.
import * as T from 'three'
import { cityProbe } from './radiance.js'
import { night } from './surfaces.js'
import { interiors } from './northGlass.js'
import { fascia, transfer, hem, menu, blade, oven } from './northGraphics.js'

function cover(c, index) {
  const [title, stock, ink, accent] = [
    ['FOG', '#274c61', '#fff0c2', '#c0c8be'],
    ['THE BEAT', '#f1deab', '#281f20', '#b81e19'],
    ['HAIKU', '#202224', '#f0daa1', '#bb3825'],
    ['PACIFIC', '#195f58', '#ffefcc', '#98b4b6'],
    ['POEMS', '#f2e5bc', '#873028', '#211f1b'],
    ['GHOSTS', '#b72c1f', '#171717', '#fff4d9'],
    ['BAY CITY', '#282838', '#ffd5ae', '#c65439'],
    ['STEPS', '#b4832d', '#f9edd0', '#463031'],
  ][index]
  c.fillStyle = stock
  c.fillRect(0, 0, 64, 95)
  c.fillStyle = ink
  c.textAlign = 'center'
  c.font = index % 2 ? 'bold 19px Georgia,serif' : 'bold 25px Barlow Condensed,sans-serif'
  c.fillText(title, 33, 24, 51)
  c.fillRect(8, 29, 50, 1)
  c.font = 'bold 5px Georgia,serif'
  c.fillText('N O R T H   B E A C H', 33, 87, 47)
  c.fillStyle = accent
  c.beginPath()
  c.arc(index % 2 ? 42 : 25, 52, 16, 0, Math.PI * 2)
  c.fill()
  if (index % 2) {
    c.translate(13, 74)
    c.rotate(-0.4)
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 2 ? ink : stock
      c.fillRect(i * 6, -28 - (i % 3) * 7, 5, 29 + (i % 3) * 7)
    }
  } else {
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i % 2 ? stock : ink
      c.fillRect(7 + i * 5, 63 - ((i * 7) % 13), 6, 16 + ((i * 7) % 13))
    }
  }
}

function atlas(sites) {
  const width = 4096
  let height = 0
  const sections = []
  const books = Array.from({ length: 8 }, (_, i) => ({ i }))
  function rows(list, w, h, key, paint) {
    const columns = Math.floor(width / (w + 4))
    sections.push({ list, w, h, key, paint, columns, y: height })
    height += Math.ceil(list.length / columns) * (h + 4)
  }
  rows(
    sites.filter((s) => s.front.style !== 'none'),
    384,
    72,
    'signUv',
    fascia,
  )
  rows(
    sites.filter((s) => s.slot === 78),
    720,
    380,
    'muralUv',
    oven,
  )
  rows(
    sites.filter((s) => s.blade),
    112,
    320,
    'bladeUv',
    blade,
  )
  rows(
    sites.filter((s) => s.front.valance),
    224,
    36,
    'hemUv',
    hem,
  )
  rows(
    sites.filter((s) => s.front.window),
    180,
    64,
    'windowUv',
    transfer,
  )
  rows(
    sites.filter((s) => s.front.tables || s.front.detail === 'poster' || s.front.menu),
    128,
    152,
    'menuUv',
    menu,
  )
  rows(books, 64, 95, 'uv', (c, s) => cover(c, s.i))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')
  for (const row of sections) {
    const { w, h, columns } = row
    for (const [i, s] of row.list.entries()) {
      const x = (i % columns) * (w + 4) + 2,
        y = row.y + Math.floor(i / columns) * (h + 4) + 2
      c.save()
      c.translate(x, y)
      c.beginPath()
      c.rect(0, 0, w, h)
      c.clip()
      row.paint(c, s)
      c.restore()
      s[row.key] = [(x + 1) / width, (y + h - 1) / height, (x + w - 1) / width, (y + 1) / height]
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return { map, rooms: interiors(sites), books: books.map((b) => b.uv) }
}

export function shopMaterial(sites) {
  const { map, rooms, books } = atlas(sites)
  const mat = new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide })
  mat.customProgramCacheKey = () => 'north-beach-shop-windows'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { shopRooms: { value: rooms }, shopNight: night, shopProbe: cityProbe })
    s.vertexShader =
      'attribute float finishCode; varying float layer; varying vec3 worldPoint;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        layer=finishCode;
        worldPoint=position;
      `,
      )
    s.fragmentShader =
      `
      varying float layer;
      varying vec3 worldPoint;
      uniform float shopNight;
      uniform samplerCube shopProbe;
      uniform sampler2D shopRooms;
    ` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        if((layer>.5&&layer<2.5)||layer>3.5){
          vec4 art=texture2D(map,vMapUv);
          if(layer>3.5&&art.a<.28)discard;
          diffuseColor.rgb*=art.rgb;
        }
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if(layer<-.5){
        // Recess the back wall optically. The transom, sash and door
        // are geometry, so close views retain depth and a sharp silhouette.
        vec3 dir=normalize(worldPoint-cameraPosition);
        vec3 N=normal*mat3(viewMatrix);
        float c=max(.1,dot(N,-dir));
        float index=floor(-layer-.5);
        vec2 room=vMapUv;
        room.x+=dot(dir.xz,vec2(N.z,-N.x))*.121/(c+.4);
        room.y-=dir.y*.19/(c+.36);
        vec2 coord=clamp(room,vec2(.007),vec2(.993));
        vec2 base=vec2(mod(index,12.),floor(index/12.))*vec2(320.,160.);
        vec2 texel=1./vec2(textureSize(shopRooms,0));
        vec2 atlasPosition=room*vec2(316.,156.)*texel;
        vec3 interior=textureGrad(shopRooms,(base+2.+coord*vec2(316.,156.))*texel,dFdx(atlasPosition),dFdy(atlasPosition)).rgb;
        vec3 outside=textureLod(shopProbe,reflect(dir,N),.87).rgb;
        float r=.16+.58*pow(clamp(1.-c,0.,1.),2.48);
        float shade=.69+.15*sin(15.*layer);
        outgoingLight=mix(interior*shade*(.95+shopNight*1.35)+vec3(.005,.009,.014),outside*outside,r);
        // The interior is already lit. The shared street-light pass should
        // tint the window glass as little as a coated dark surface.
        diffuseColor.rgb=vec3(.008,.012,.015);
      } else if(layer>.5) {
        vec3 pigment=diffuseColor.rgb;
        diffuseColor.rgb*=.16;
        if(layer<1.5||abs(layer-4.)<.5)outgoingLight+=pigment*(.27+.73*shopNight);
        else if(layer<2.5)outgoingLight+=pigment*(.98+1.44*shopNight);
        else outgoingLight+=pigment*(.97+1.79*shopNight);
      } else {
        vec3 p=worldPoint;
        outgoingLight*=.972+.058*fract(sin(dot(floor(p*98.),vec3(1.21,2.54,3.658)))*194.31);
      }
      #include <opaque_fragment>
    `,
        )
  }
  return { mat, books }
}
