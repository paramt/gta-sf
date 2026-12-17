// Sculpted stone screen, two open campaniles and attached west rectory.
// Shared finishing shader preserves the atmospheric and district shadow hooks.
import * as T from 'three'
import { night } from './surfaces.js'
import { textures } from './textures.js'
import { pool } from './streetLights.js'

// The five fragments of Dante's Paradiso are ordered left to right across
// the archivolts. The other three rows are modern, illustrative signage.
function inscriptions() {
  const atlas = document.createElement('canvas')
  atlas.width = 1024
  atlas.height = 1024
  const ctx = atlas.getContext('2d')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const line = (text, y, size, color) => {
    ctx.fillStyle = color
    ctx.font = `${size}px Georgia, serif`
    ctx.save()
    ctx.translate(512, y)
    ctx.scale(950 / ctx.measureText(text).width, 1)
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }
  for (const [i, text] of [
    'LA GLORIA DI COLUI CHE TUTTO',
    'MOVE',
    'PER L’UNIVERSO',
    'PENETRA',
    'E RISPLENDE  ·  DANTE   PARADISO',
    'SAINTS PETER & PAUL',
    'SAN PIETRO E PAOLO',
    'SALESIANI   •   DON BOSCO',
  ].entries()) {
    ctx.save()
    ctx.translate(0, 128 * i)
    const board = i === 5 || i === 6
    ctx.fillStyle = board ? '#102533' : '#efe2c8'
    ctx.fillRect(0, 0, 1024, 128)
    ctx.strokeStyle = board ? '#d0aa73' : '#a28c70'
    ctx.lineWidth = 2
    ctx.strokeRect(9, 4, 1006, 120)
    if (board) {
      line(text, 26, 16, '#ffdd9f')
      line(i === 5 ? 'WASHINGTON SQUARE' : 'NORTH BEACH', 48, 9, '#fffbf2')
      line(i === 5 ? 'Welcome' : 'Benvenuti', 75, 24, '#fffbf2')
      line('666   ·   FILBERT STREET', 105, 10, '#dcbf8f')
    } else {
      line(text, 67, 87, '#fffbf0')
      line(text, 64, 87, '#735036')
    }
    ctx.restore()
  }
  const letters = new T.CanvasTexture(atlas)
  letters.colorSpace = T.SRGBColorSpace
  letters.anisotropy = 4
  return letters
}

function limestone(clock) {
  const letters = inscriptions()
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  material.onBeforeCompile = (s) => {
    s.uniforms.churchNight = night
    s.uniforms.lettering = { value: letters }
    s.uniforms.flagTime = clock
    s.uniforms.stoneGrain = { value: textures.stucco }
    s.vertexShader =
      `
      attribute float _finish;
      uniform float flagTime;
      varying float finishKind;
      varying vec2 lettersUV;
      varying vec3 facade,wallNormal;
      ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        facade=position;
        wallNormal=normal;
        finishKind=_finish;
        lettersUV=uv;
        if(_finish>12.5){
          float u=clamp(fract((position.x+28.89)/5.47+.006)*2.58,0.,1.);
          float wind=position.x*5.6+position.y*.51-flagTime*3.28;
          transformed.z+=u*(.13*sin(wind)+.06*sin(2.69+wind*.62));
          transformed.y+=u*.079*sin(wind+1.3);
        }
      `,
      )
    s.fragmentShader =
      `
      varying float finishKind;
      varying vec2 lettersUV;
      varying vec3 facade,wallNormal;
      uniform float churchNight;
      uniform sampler2D stoneGrain,lettering;
      float stoneSeed(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec3 dir=abs(wallNormal);
        vec2 tile=dir.y>.72?facade.xz:vec2(dir.x>dir.z?facade.z:facade.x,facade.y);
        vec2 course=tile*vec2(.963,2.32);
        course.x+=.5*mod(floor(course.y),2.);
        vec2 span=max(vec2(.0001),fwidth(tile)*vec2(.963,2.32));
        vec2 d=.5-abs(fract(course)-.5);
        vec2 joint=1.-smoothstep(vec2(0.),span+vec2(.009,.021),d);
        float vig=1.-smoothstep(.05,.61,max(span.x,span.y));
        float ashlar=1.-smoothstep(.001,.045,abs(finishKind-1.));
        float mottled=texture2D(stoneGrain,tile*.173).r;
        float stoneTone=(stoneSeed(floor(course))-.5)*.133;
        float rainMark=texture2D(stoneGrain,tile*vec2(.32,.027)).r;
        float deposits=1.-smoothstep(0.,1.3,mod(10.72-tile.y,3.19));
        stoneTone-=.29*deposits*rainMark;
        diffuseColor.rgb*=.927+.205*mottled+ashlar*(stoneTone-max(joint.x,joint.y)*.26*vig);
        if(finishKind>4.5 && finishKind<12.5){
          vec2 uvInk=vec2(lettersUV.x,(13.-finishKind-lettersUV.y)*.125);
          diffuseColor.rgb*=texture2D(lettering,uvInk).rgb;
        }
        float foot=1.-smoothstep(-1.,2.56,facade.y);
        diffuseColor.rgb*=1.-foot*vec3(.31,.35,.4);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Warm grazing uplights in the reveals. Independent falloff from
        // the lantern openings, the four buttresses and the front steps.
        float h=facade.y;
        float x=abs(facade.x);
        float wall=smoothstep(-.45,.78,facade.z);
        float pillar=min(abs(x-6.51),abs(x-14.38));
        float cone=pillar/(.61+.067*max(h,0.));
        float warm=exp(-cone*cone)*wall*(1.-smoothstep(14.,26.,h));
        float archLight=exp(-.13*pow(abs(x-2.53),2.)-.035*(h-6.)*(h-6.))*wall;
        float bell=exp(-.06*pow(abs(x-10.28),2.))*smoothstep(21.,31.,h);
        float evening=smoothstep(.06,.56,churchNight);
        float halo=exp(-.082*(x*x+(h-15.57)*(h-15.57)));
        float coneLine=exp(-.83*pow(abs(h-40.),2.))+.52*exp(-.28*pow(abs(h-26.),2.));
        vec3 wash=vec3(.325,.207,.109)*coneLine+vec3(.334,.253,.179);
        outgoingLight+=diffuseColor.rgb*evening*(vec3(1.,.56,.24)*(.63*warm+.67*archLight)
          +wash*bell+vec3(.049,.032,.024)+vec3(.238,.23,.28)*halo);
        if(finishKind>1.5 && finishKind<2.5){
          // Warm lancets under the rose. A much finer lattice divides the coloured glass.
          vec2 lead=fract(vec2(tile.x+tile.y,tile.x-tile.y)*4.39);
          float cell=min(min(lead.x,lead.y),min(1.-lead.x,1.-lead.y));
          float jointLight=.74+.26*smoothstep(.0,.088,cell);
          float light=stoneSeed(floor(tile*vec2(1.33,.51)));
          vec3 panes=diffuseColor.rgb*vec3(4.2,3.32,2.35);
          if(x>15.36)panes=mix(vec3(.025,.036,.051),vec3(1.,.57,.22),smoothstep(.33,.64,light));
          if(x<15.36 && h<14.)panes=mix(panes,vec3(.88,.43,.10),.57*light);
          outgoingLight+=panes*evening*(.72+.36*light);
          if(x<15.36)outgoingLight*=jointLight;
          else outgoingLight+=vec3(.068,.094,.134)*(1.-evening)*(.41+.83*mottled);
        } else if(finishKind>3.5 && finishKind<4.5){
          outgoingLight+=diffuseColor.rgb*(.0+3.64*evening);
        } else if(finishKind>2.5 && finishKind<3.5){
          outgoingLight+=diffuseColor.rgb*(.325+.86*evening);
        }
        #include <opaque_fragment>
      `,
        )
  }
  return material
}

export function northChurch(scene, assets, lots) {
  const church = assets.northchurch
  const clock = { value: 0 }
  const stone = limestone(clock)
  church.position.set(2628.1, 24.38, -4038.7)
  church.rotation.y = Math.PI - 2.991
  // Horizontal building collisions use the original survey. Its footprint
  // ends at the facade, so add the flights that descend to Filbert Street.
  // The lowest central tread leaves 2.24 metres of clear sidewalk.
  const c = Math.cos(church.rotation.y),
    s = Math.sin(church.rotation.y)
  const east = (x, z) => church.position.x + c * x + s * z
  const south = (x, z) => church.position.z - s * x + c * z
  for (const [x, z, width, depth] of [
    [0, 2.24, 9.3, 4.45],
    [-10.45, 2.1, 3.45, 4.15],
    [10.45, 0.75, 3.45, 1.46],
    [-23.42, 1.95, 3.11, 1.9],
  ])
    lots.collider(east(x, z), south(x, z), width, depth, church.rotation.y)
  const shell = church.getObjectByName('Belfry')
  const middle = church.getObjectByName('Masonry')
  const fine = church.getObjectByName('Carving')
  for (const mesh of [shell, middle, fine]) {
    mesh.material = stone
    mesh.receiveShadow = true
    mesh.castShadow = mesh !== fine
    mesh.layers.set(mesh === shell ? 0 : 3)
  }
  shell.layers.enable(6)
  scene.add(church)
  return (p, time, rebuild) => {
    clock.value = time
    const distance = (p.x - 2626) ** 2 + (p.z + 4051) ** 2 + (p.y - 52) ** 2
    church.visible = distance < 3700 ** 2
    middle.visible = distance < 476 ** 2
    fine.visible = distance < 148 ** 2
    if (rebuild && distance < 314 ** 2) {
      for (const x of [-30.61, -13.53, 13.63]) {
        pool(east(x, 6.8), south(x, 6.8), 24.46 + x * 0.065, 12.2, 0.91)
      }
      for (const x of [-4.51, 4.51]) {
        pool(east(x, 2.67), south(x, 2.67), 24.73, 5.8, 0.42)
      }
    }
  }
}
