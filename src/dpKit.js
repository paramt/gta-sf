// Walls, trusses, track and street furniture share a block mesh. X runs
// left to right as seen from outside. Positive Z projects into the street.
import * as T from 'three'
import { interiors } from './northGlass.js'
import { Batch, release } from './terrain.js'
import { night } from './surfaces.js'
import { cityProbe } from './radiance.js'
import { textures } from './textures.js'
import { pool } from './streetLights.js'
import { ground } from './city.js'
import { gx, gz } from './stock.js'

export const iron = '#292f31',
  cream = '#efe6d3',
  chalk = '#fffdf0',
  brass = '#b58c53',
  dark = '#142028'
export const BRICK = 1,
  BOARD = 2,
  RIB = 3,
  LETTER = 4,
  LIGHT = 5,
  LAWN = 6,
  INK = 7,
  STONE = 8,
  SHOP = 9
const colors = new Map(),
  unit = [0, 0, 1, 1]
const displays = [
  'bar',
  'pizza',
  'bakery',
  'cafe',
  'art',
  'market',
  'books',
  'deli',
  'restaurant',
  'wine',
  'apparel',
  'salon',
]
function windowDisplay(x, z) {
  if (x > 4539 && z > 605 && z < 618) return 1
  if (x > 4545 && z > 584 && z < 605) return 2
  if (x > 4630 && z < 681) return 4
  if (x > 4600 && z < 509) return 10
  if (z < 509) return x < 4510 || (x > 4545 && z > 479) ? 8 : 0
  if (z > 1160) return 4
  if (z > 740 && z < 780 && x > 4515 && x < 4540) return 0
  if (z > 770 && z < 783 && x >= 4499 && x <= 4515) return x < 4506 ? 8 : 9
  if (x < 4401 && z > 800) return 8
  if (x > 4550 && z > 788 && z < 803) return 3
  if (x > 4550 && z > 803 && z < 825) return 8
  if (x > 4550 && z > 875 && z < 925) return 4
  if (z > 739 && z < 780) return x > 4550 ? 10 : 6
  return Math.abs(Math.floor((x + z) * 0.14)) % displays.length
}
export function districtKit() {
  // Allocate on the first visit. Keep all sign faces in the same small atlas,
  // including service lettering, glazed retail doors and the station blades.
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 2048
  const c = canvas.getContext('2d'),
    map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const rooms = interiors(
    displays.map((display, i) => ({
      x: 4400 + i * 2.3,
      z: 790 + i,
      slot: 310 + i,
      front: { display, base: '#524237', trim: '#723a25', ink: '#fff1cd', title: display.toUpperCase() },
    })),
  )
  const cards = new Map()
  function type(label, font = 'bold 90px "Barlow Condensed", sans-serif', style = '') {
    const key = label + '|' + font + '|' + style
    if (cards.has(key)) return cards.get(key)
    const i = cards.size
    if (i >= 128) throw Error('Dogpatch lettering atlas is full')
    const x = (i % 8) * 512,
      y = Math.floor(i / 8) * 128
    c.save()
    c.translate(x + 256, y + 64)
    c.font = font
    c.fillStyle = chalk
    c.strokeStyle = chalk
    c.textAlign = 'center'
    const lines = label.split('|'),
      line = 102 / lines.length
    if (style === 'frame') {
      c.lineWidth = 3
      c.strokeRect(-242, -53, 484, 106)
    }
    for (let n = 0; n < lines.length; n++) {
      c.save()
      c.translate(0, line * (n - (lines.length - 1) * 0.5))
      const m = c.measureText(lines[n])
      const a = m.actualBoundingBoxAscent,
        d = m.actualBoundingBoxDescent
      c.scale(
        (style === 'frame' ? 436 : 478) / Math.max(m.width, 1),
        (line * (style === 'frame' ? 0.61 : 0.93)) / Math.max(a + d, 1),
      )
      c.lineWidth = style === 'outline' ? 3.1 : 1.8
      if (style === 'outline') c.strokeText(lines[n], 0, (a - d) / 2)
      else c.fillText(lines[n], 0, (a - d) / 2)
      c.restore()
    }
    c.restore()
    const uv = [(x + 6) / 4096, 1 - (y + 122) / 2048, (x + 506) / 4096, 1 - (y + 6) / 2048]
    cards.set(key, uv)
    map.needsUpdate = true
    return uv
  }
  const material = new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide })
  material.customProgramCacheKey = () => 'dogpatch'
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      dpRooms: { value: rooms },
      dpNight: night,
      dpSky: cityProbe,
      dpGrain: { value: textures.stucco },
      dpGrass: { value: textures.lawn },
      dpBrick: { value: textures.masonry },
    })
    s.vertexShader =
      'attribute float surface; varying float coat; varying vec3 world;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    coat=surface; world=(modelMatrix*vec4(position,1.)).xyz;
   `,
      )
    s.fragmentShader =
      `
    varying float coat; varying vec3 world;
    uniform sampler2D dpRooms,dpGrain,dpGrass,dpBrick;
    uniform samplerCube dpSky;
    uniform float dpNight;
    float dpHash(vec2 q){return fract(sin(dot(q,vec2(117.37,24.19)))*43758.545);}
    float dpLine(float x,float width){float a=min(.2,.55*fwidth(x)+.0005);return 1.-smoothstep(width-a,width+a,abs(x));}
   ` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    vec2 p=vec2(world.x+world.z,world.y);
    if(abs(coat-6.)<.3||abs(coat-8.)<.3)p=world.xz;
    float grain=texture2D(dpGrain,p*.19).r;
    vec2 uv=vMapUv;
    if(abs(coat-1.)<.4){
      vec2 row=vec2(p.x*3.86,p.y*12.);
      row.x+=.5*mod(floor(row.y),2.);
      float seam=max(dpLine(fract(row.y)-.5,.04),dpLine(fract(row.x)-.5,.019));
      vec3 fired=texture2D(dpBrick,p*vec2(.31,.26)).rgb;
      diffuseColor.rgb*=.57+1.9*fired.r+.22*dpHash(floor(row));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.33,.25),seam*.36);
    }else if(abs(coat-2.)<.4){
      float row=fract(p.y*6.3);
      diffuseColor.rgb*=.89+.15*row-.39*dpLine(row-.5,.047);
    }else if(abs(coat-3.)<.4){
      diffuseColor.rgb*=.84+.15*sin(49.*p.x);
    }else if(abs(coat-4.)<.4||abs(coat-7.)<.4){
      if(texture2D(map,uv).a<.36)discard;
    }else if(abs(coat-6.)<.4){
      diffuseColor.rgb*=texture2D(dpGrass,p*.115).rgb*2.4;
    }else if(abs(coat-8.)<.4){
      diffuseColor.rgb*=1.-.46*max(dpLine(fract(uv.x)-.5,.006),dpLine(fract(uv.y)-.5,.006));
    }
    diffuseColor.rgb*=.805+.39*grain;
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    if(coat>8.5||coat<-.5){
      vec3 eye=normalize(world-cameraPosition);
      vec3 N=inverseTransformDirection(normal,viewMatrix);
      vec3 refl=textureCube(dpSky,reflect(eye,N)).rgb;
      float grid=floor(coat);
      vec2 panes=coat<9.5?vec2(1.):vec2(floor((grid-10.)/10.),mod(grid,10.));
      vec2 v=uv*panes;
      float lattice=max(dpLine(abs(fract(v.x+.5)-.5),.018),dpLine(abs(fract(v.y+.5)-.5),.024));
      vec2 corner=min(uv,1.-uv);
      float edge=smoothstep(.003,.068,min(corner.x,corner.y));
      float random=fract(coat);
      float lit=step(.66,random)*(.26+.48*dpNight);
      vec3 room=vec3(.026,.036,.044)+vec3(.43,.22,.08)*lit;
      if(coat<-.5){
        vec2 q=uv*.77+.115+vec2(dot(eye,vec3(N.z,0.,-N.x)),eye.y)*.234/max(.45,abs(dot(N,eye)));
        float falloff=.33+.67*smoothstep(0.,.107,min(q.x,1.-q.x));
        q=clamp(q,vec2(.018),vec2(.982));
        vec3 back=texture2D(dpRooms,vec2((q.x-coat-1.)/12.,1.-q.y)).rgb;
        room=back*(.73+dpNight*1.64)*falloff;
      }
      float fresnel=pow(1.-abs(dot(eye,N)),3.);
      vec3 glass=(room+refl*refl*(.37+.45*fresnel))*mix(.45,1.,edge);
      outgoingLight=mix(glass,outgoingLight,lattice*.95);
    }else if(abs(coat-4.)<.4)outgoingLight+=diffuseColor.rgb*(.13+.83*dpNight);
    else if(abs(coat-5.)<.4)outgoingLight+=diffuseColor.rgb*(.51+2.4*dpNight);
    #include <opaque_fragment>
   `,
        )
  }
  return { material, type }
}
const a = new T.Vector3(),
  n = new T.Vector3(),
  up = new T.Vector3(0, 1, 0),
  east = new T.Vector3(1, 0, 0)
export function block(kit) {
  const guests = [],
    lights = []
  const light = (...params) => lights.push(params)
  const mesh = new Batch({ color: 3, uv: 2, surface: 1 })
  function frame(x = 0, y = 0, z = 0, theta = 0, width = 0) {
    const c = Math.cos(theta),
      s = Math.sin(theta)
    const at = (u, h, d) => [x + c * u + s * d, y + h, z - s * u + c * d]
    function quad(A, B, C, D, color, finish = 0, uv = unit) {
      let rgb = colors.get(color)
      if (!rgb) colors.set(color, (rgb = new T.Color(color)))
      n.set(B[0] - A[0], B[1] - A[1], B[2] - A[2])
      a.set(D[0] - A[0], D[1] - A[1], D[2] - A[2])
      n.cross(a).normalize()
      if (finish === SHOP) {
        const [wx, , wz] = at((A[0] + B[0]) / 2, 0, A[2])
        finish = -1 - windowDisplay(wx, wz)
      }
      // Keep the same lighting across an entire sash. Pack a stable seed
      // after the integer mullion count, well away from float rounding.
      else if (finish > 9)
        finish += 0.04 + 0.92 * (Math.abs(x * 31.7 + z * 7.13 + A[0] * 8.12 + A[1] * 4.69) % 1)
      const offset = mesh.count
      for (const [u, h, d] of [A, B, C, D]) {
        mesh.position.push(x + c * u + s * d, y + h, z - s * u + c * d)
        mesh.normal.push(c * n.x + s * n.z, n.y, -s * n.x + c * n.z)
        mesh.color.push(rgb.r, rgb.g, rgb.b)
        mesh.surface.push(finish)
      }
      const [u0, v0, u1, v1] = uv
      mesh.uv.push(u0, v0, u1, v0, u1, v1, u0, v1)
      mesh.faces.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
    }
    function front(u, h, d, w, H, color, f = 0, uv) {
      const l = u - w / 2,
        r = u + w / 2,
        b = h - H / 2,
        t = h + H / 2
      quad([l, b, d], [r, b, d], [r, t, d], [l, t, d], color, f, uv)
    }
    function box(u, h, d, w, H, D, color, f = 0) {
      const l = u - w / 2,
        r = u + w / 2,
        b = h - H / 2,
        t = h + H / 2,
        k = d - D / 2,
        j = d + D / 2
      front(u, h, j, w, H, color, f)
      quad([l, b, k], [l, b, j], [l, t, j], [l, t, k], color, f)
      quad([r, b, j], [r, b, k], [r, t, k], [r, t, j], color, f)
      quad([l, t, j], [r, t, j], [r, t, k], [l, t, k], color, f)
      quad([l, b, k], [r, b, k], [r, b, j], [l, b, j], color, f)
      quad([r, b, k], [l, b, k], [l, t, k], [r, t, k], color, f)
    }
    // Square tubes with open ends for tension wires, rails and diagonal bracing.
    function bar(A, B, w, color, f = 0) {
      const axis = new T.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize()
      const e = new T.Vector3()
        .crossVectors(axis, Math.abs(axis.y) > 0.95 ? east : up)
        .normalize()
        .multiplyScalar(w * 0.5)
      const b = new T.Vector3().crossVectors(axis, e)
      const ring = (p, i, j) => [p[0] + i * e.x + j * b.x, p[1] + i * e.y + j * b.y, p[2] + i * e.z + j * b.z]
      let l = ring(A, -1, 1),
        r = ring(B, -1, 1)
      for (const [i, j] of [
        [1, 1],
        [1, -1],
        [-1, -1],
        [-1, 1],
      ]) {
        const m = ring(A, i, j),
          o = ring(B, i, j)
        quad(l, r, o, m, color, f)
        l = m
        r = o
      }
    }
    function sign(u, h, d, w, H, label, color = chalk, font, style, finish = LETTER) {
      front(u, h, d, w, H, color, finish, kit.type(label, font, style))
    }
    function move(u, h, d, angle = 0, w = width) {
      return frame(...at(u, h, d), theta + angle, w)
    }
    function grade(u = 0, d = 0) {
      const [x, , z] = at(u, 0, d)
      return ground(x, z) - y
    }
    function seat(u, h, d, angle, shelter = false) {
      const [x, H, z] = at(u, h, d),
        phase = Math.abs(x * 731 + z * 53)
      guests.push({
        x,
        y: H,
        z,
        yaw: theta + angle,
        phase: phase % 6.28,
        type: Math.floor(phase) % 6,
        size: 0.942 + 0.081 * (phase % 1),
        shelter,
      })
    }
    return { x, y, z, theta, width, quad, at, front, box, bar, move, sign, grade, seat, light }
  }
  // Read clockwise exterior boundaries in reverse to keep lettering upright.
  function wall(b, i, j = (i + 1) % b.n, base, offset = 0) {
    const x = gx(b, i),
      z = gz(b, i),
      dx = gx(b, j) - x,
      dz = gz(b, j) - z
    const X = x + dx / 2,
      Z = z + dz / 2
    return frame(X, base ?? ground(X, Z), Z, Math.atan2(dz, -dx), Math.hypot(dx, dz)).move(0, 0, offset)
  }
  return {
    frame,
    wall,
    guests,
    lights,
    finish: (name, shadow = true) => mesh.finish(kit.material, name, shadow),
  }
}
// Rebuild only on crossing a streaming boundary or changing a house. Do
// not allocate any Dogpatch textures or geometry elsewhere in the city.
export function stream(scene, cells) {
  let kit
  return (p, time, rebuild) => {
    if (!rebuild) return
    for (const cell of cells) {
      const range = Math.hypot(p.x - cell.x, p.z - cell.z)
      const active = range < cell.range
      if (!active && !cell.obj) continue
      const state = cell.state?.()
      if (cell.obj && (range > cell.range + 95 || state !== cell.prev)) {
        release(scene, cell.obj)
        cell.obj = null
      }
      if (active && !cell.obj) {
        kit ??= districtKit()
        const batch = block(kit)
        cell.draw(batch)
        cell.guests = batch.guests
        cell.lights = batch.lights
        cell.obj = batch.finish(cell.name, cell.shadow !== false)
        if (cell.obj) scene.add(cell.obj)
        cell.prev = state
      }
      // startLights clears the city light map at each streaming boundary.
      if (active) for (const lamp of cell.lights) pool(...lamp)
      cell.fine = cell.obj
      if (cell.obj) cell.obj.visible = active
    }
  }
}
