// The center of the roadway just beyond Bush, facing back down Grant.
import * as T from 'three'
import { ground } from './city.js'
import { pool } from './streetLights.js'
import { cityProbe, wetness } from './radiance.js'
import { night } from './surfaces.js'
import { textures } from './textures.js'

export const dragonGate = { x: 3033, z: -2852.09, yaw: 0.161667 }

// A single atlas for the three lacquer panels and the carved, ochre frieze.
// The inscriptions run from right to left, as seen approaching from Bush.
function gatePanels() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1792
  const c = canvas.getContext('2d')
  const gold = '#ffc058'
  const bronze = '#ab5c18'
  const ink = '#102135'
  const red = '#8a241a'
  const jade = '#157064'
  function box(x, y, width, height, colour, weight = 0) {
    if (weight) {
      c.lineWidth = weight
      c.strokeStyle = colour
      c.strokeRect(x, y, width, height)
    } else {
      c.fillStyle = colour
      c.fillRect(x, y, width, height)
    }
  }
  function line(colour, w, path) {
    c.lineWidth = w
    c.strokeStyle = colour
    c.stroke(new Path2D(path))
  }
  function blossom(x, y, radius) {
    c.save()
    c.translate(x, y)
    c.scale(radius / 100, radius / 100)
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4)
      c.fillStyle = i % 2 ? jade : red
      const petal = new Path2D('M0 0Q-47 58 0 93Q47 58 0 0')
      c.fill(petal)
      c.strokeStyle = gold
      c.lineWidth = 6
      c.stroke(petal)
      line('#ffdb92', 4, 'M0 27L0 62')
    }
    c.fillStyle = gold
    c.beginPath()
    c.arc(0, 0, 17, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }
  for (const text of ['天下為公', '信義和平', '忠孝仁愛']) {
    const lacquer = c.createLinearGradient(0, 0, 0, 256)
    lacquer.addColorStop(0, '#060f24')
    lacquer.addColorStop(0.55, '#13375a')
    lacquer.addColorStop(1, '#091830')
    box(0, 0, 1024, 256, lacquer)
    box(11, 9, 1002, 238, gold, 4)
    box(16, 14, 992, 228, bronze, 2)
    for (const x of [0, 1024]) {
      for (const y of [0, 256]) {
        c.save()
        c.translate(x, y)
        c.scale(x ? -1 : 1, y ? -1 : 1)
        line(gold, 5, 'M29 14L29 40L54 40L54 24L42 24L42 53L19 53L19 72L34 72')
        c.restore()
      }
    }
    c.font = 'bold 192px "BiauKai", "STKaiti", KaiTi, "Songti TC", "Noto Serif CJK TC", serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const foil = c.createLinearGradient(0, 35, 0, 220)
    foil.addColorStop(0, '#ffefb1')
    foil.addColorStop(0.41, '#ffc64e')
    foil.addColorStop(0.64, '#fff5ac')
    foil.addColorStop(1, '#eda038')
    for (const [i, letter] of [...text].entries()) {
      c.save()
      c.translate(857 - 230 * i, 116)
      c.rotate(-0.032 + 0.027 * Math.sin(3.86 * i))
      for (const [depth, colour] of [
        [8, '#030c15'],
        [4, bronze],
        [0, foil],
      ]) {
        c.fillStyle = colour
        c.fillText(letter, -0.4 * depth, depth)
      }
      c.restore()
    }
    box(38, 164, 23, 43, '#ce2d1d')
    box(41, 167, 17, 37, gold, 2)
    line(gold, 2, 'M45 171H54V180H45V186H54V198H45V190H49V171')
    c.translate(0, 256)
  }

  // Alternating flower tiles and a fret band above the plaques.
  box(0, 0, 1024, 256, ink)
  for (const y of [64, 192]) {
    for (let i = 0; i < 8; i++) {
      const x = i * 128
      box(x + 5, y - 59, 118, 118, bronze)
      box(x + 10, y - 54, 108, 108, i % 2 ? '#753b1d' : '#14504d')
      blossom(x + 64, y, 53)
    }
  }
  c.translate(0, 256)
  box(0, 0, 1024, 256, red)
  c.save()
  c.scale(4, 1)
  blossom(128, 128, 122)
  c.restore()
  c.translate(0, 256)
  box(0, 0, 1024, 256, jade)
  for (let i = 0; i < 4; i++) {
    line(gold, 23, 'M0 55H196V195H62V118H135M256 55V243H0')
    c.translate(256, 0)
  }
  // Lotus caissons on the underside of the arch.
  c.translate(-1024, 256)
  c.scale(4, 1)
  box(0, 0, 256, 256, '#451a1d')
  box(10, 10, 236, 236, jade)
  box(15, 15, 226, 226, gold, 4)
  c.translate(128, 128)
  for (let i = 0; i < 4; i++) {
    line(gold, 4, 'M-104 -42V-103H-42V-84H-63V-93H-92V-63H-82V-82H-72V-53H-103')
    c.rotate(Math.PI / 2)
  }
  const frame = new Path2D('M-39 -94H39L94 -39V39L39 94H-39L-94 39V-39Z')
  c.fillStyle = ink
  c.fill(frame)
  c.strokeStyle = gold
  c.stroke(frame)
  c.rotate(Math.PI / 8)
  blossom(0, 0, 89)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function paintedGate(clock) {
  const atlas = gatePanels()
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      gateNight: night,
      gateTime: clock,
      gateWet: wetness,
      gateProbe: cityProbe,
      gateStone: { value: textures.stucco },
      gatePanels: { value: atlas },
    })
    const varyings = /* glsl */ `
      varying vec3 gateLocal, gateN;
      varying float finish;
      varying vec2 tileUV;
    `
    s.vertexShader =
      'attribute float _finish;uniform float gateTime;' +
      varyings +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
          #include <begin_vertex>
          gateLocal=position;
          gateN=normal;
          finish=_finish;
          if(_finish>19.5){
            finish-=20.;
            float pivot=abs(position.x)<5.?6.126:(position.x<0.?4.413:3.604);
            float drop=max(0.,pivot-position.y);
            float phase=sign(position.x)*2.2+sign(position.z)*.57;
            float wind=.057*sin(1.81*gateTime+phase)+.03*sin(.96*gateTime+phase);
            transformed.x+=drop*wind;
            transformed.z+=drop*.025*cos(gateTime*1.46+phase*1.3);
            transformed.y+=drop*.5*wind*wind;
          }
          tileUV=uv;
        `,
      )
    s.fragmentShader =
      varyings +
      `
      uniform sampler2D gateStone, gatePanels;
      uniform samplerCube gateProbe;
      uniform float gateNight,gateWet;
    ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          float x=abs(gateLocal.x), h=gateLocal.y;
          float night=smoothstep(.025,.58,gateNight);
          vec3 n=abs(gateN);
          vec2 surface=n.y>.73?gateLocal.xz:vec2(n.x>n.z?gateLocal.z:gateLocal.x,h);
          float grain=texture2D(gateStone,surface*.713).r;
          float film=texture2D(gateStone,surface*vec2(.834,.051)).r;
          float stone=1.-step(.5,abs(finish-1.));
          float glaze=1.-step(.5,abs(finish-2.));
          float gold=1.-step(.5,abs(finish-3.));
          float ink=0.;
          if(finish>4.5&&finish<11.5){
            vec2 uv=tileUV;
            if(abs(finish-10.)<.5)uv.x=fract(uv.x*(h<5.64?8.:16.));
            // glTF stores V from the top. CanvasTexture samples from below.
            uv.y=(12.-floor(finish+.5)-mix(.014,.986,uv.y))/7.;
            diffuseColor.rgb=texture2D(gatePanels,uv).rgb;
            ink=1.;
          }
          float base=1.-smoothstep(-.29,1.7,h+.064*gateLocal.x);
          diffuseColor.rgb*=.87+.29*grain+stone*(.39*(grain-.42)-.24*film*base);
          diffuseColor.rgb*=1.-(.13+.088*gateWet)*stone*base;
          diffuseColor.rgb*=1.-.114*glaze*gateWet;
        `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
          // Two pairs of amber up-lights rake the columns. A second,
          // cooler wash catches the barrel tiles and the high-relief crest.
          float cap=smoothstep(7.9,9.66,h);
          float shaft=abs(x-4.83)/(.23+.082*max(h,0.));
          float lion=abs(x-7.675)/(.32+.133*max(h,0.));
          float gleam=exp(-shaft*shaft)*.49+exp(-lion*lion)*.42;
          float wash=.10+.36*ink+.14*smoothstep(5.85,6.3,h)+.31*gold;
          outgoingLight+=night*diffuseColor.rgb*vec3(1.,.68,.34)*(gleam+wash);
          outgoingLight+=glaze*diffuseColor.rgb*vec3(.24,.62,.54)*(.31+night*(.85+.62*cap));
          if(glaze+gold>.5){
            vec3 eyeDir=normalize(vViewPosition);
            vec3 ray=reflect(-eyeDir,normal)*mat3(viewMatrix);
            vec3 bounced=textureLod(gateProbe,ray,2.67-gateWet).rgb;
            float edgeSheen=1.-clamp(dot(eyeDir,normal),.0,1.);
            vec3 spec=mix(vec3(.79,1.,.9),vec3(1.,.664,.29),gold);
            outgoingLight+=spec*bounced*bounced*(.105+.24*edgeSheen+.161*gateWet);
            outgoingLight+=spec*pow(max(0.,dot(ray,baySun)),31.)*.39*(1.-night);
          }
          if(ink>.5&&finish<7.5){
            outgoingLight+=diffuseColor.rgb*(.23+.92*night);
          }
          if(finish>12.5){
            float rib=.91+.09*cos(h*125.);
            outgoingLight+=diffuseColor.rgb*(.19+3.38*night)*rib;
          }else if(abs(finish-4.)<.5) outgoingLight+=diffuseColor.rgb*(.23+3.19*night);
          #include <opaque_fragment>
        `,
        )
  }
  return mat
}

export function ctGate(scene, assets, lots) {
  const gate = assets.ctgate
  const { x, z, yaw } = dragonGate
  const h = ground(x, z)
  gate.position.set(x, h, z)
  gate.rotation.y = yaw
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const east = (u, v) => x + c * u + s * v
  const south = (u, v) => z - s * u + c * v
  for (const side of [-1, 1]) {
    for (const [u, v, width, depth] of [
      [4.826 * side, 0, 1.13, 1.13],
      [7.75 * side, 0, 0.89, 0.89],
      [7.656 * side, 1.116, 1.08, 1.33],
    ])
      lots.collider(east(u, v), south(u, v), width, depth, yaw)
  }
  const clock = { value: 0 }
  const paint = paintedGate(clock)
  const groups = [
    ['Paifang', 620],
    ['Crest', 268],
    ['Carpentry', 162],
    ['Clay', 117],
    ['Guardians', 144],
  ].map(([name, range]) => {
    const part = gate.getObjectByName(name)
    part.material = paint
    part.castShadow = name !== 'Clay'
    part.receiveShadow = true
    if (name === 'Paifang') part.layers.enable(6)
    else part.layers.set(3)
    return { part, limit: range * range }
  })
  scene.add(gate)
  return (p, time, rebuild) => {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2 + (p.y - h - 5) ** 2
    gate.visible = d < groups[0].limit
    if (!gate.visible) return
    clock.value = time
    for (const { part, limit } of groups) part.visible = d < limit
    if (rebuild && d < 303 ** 2) {
      for (const i of [-1, 1]) {
        pool(east(4.8 * i, 0.68), south(4.8 * i, 0.68), h + 0.93, 7, 0.63, 2)
        pool(east(7.6 * i, 2.23), south(7.6 * i, 2.23), h + 0.72, 4.73, 0.41)
      }
    }
  }
}
