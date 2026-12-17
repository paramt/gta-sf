import { streamSurvey } from './aerial.js'
import { visibility } from './visibility.js'
import { startLights } from './streetLights.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { streetTiles } from './terrain.js'
import { cityLots, districts } from './districts.js'
import { streetscape } from './streetscape.js'
import { night } from './surfaces.js'
import { northChurch } from './northChurch.js'
import { northSentinel } from './northSentinel.js'
import { northAvenue } from './northAvenue.js'
import { northPark } from './northPark.js'
import { northRetail } from './northRetail.js'
import { northCrowds } from './northCrowds.js'
import { northStages } from './northStage.js'
import { ctGate } from './ctGate.js'
import { ctTowers } from './ctTowers.js'
import { ctRetail } from './ctRetail.js'
import { streetKit, furnishGrant } from './ctStreet.js'
import { chinaMarkets } from './ctMarkets.js'
import { fitSidewalks } from './ctPaths.js'
import { portsmouth } from './ctSquare.js'
export { environment } from './atmosphere.js'
export const assets = {}

async function loadModel(loader, key) {
  const url = import.meta.env.BASE_URL + 'models/' + key + '.glb'
  try {
    return await loader.loadAsync(url)
  } catch (error) {
    // A transient CDN error on any one model would otherwise block startup.
    if (![502, 503, 504].includes(error.response?.status)) throw error
    await new Promise((resolve) => setTimeout(resolve, 1000))
    return loader.loadAsync(url)
  }
}

export async function preload(progress) {
  const list =
    'landscape hero architecture landmarks icons fronts housefronts thresholds planting sedan van taxi compact ipace ojai police player ped1 ped2 ped3 ped4 ped5 ped6 ped7 ped8 signals bus streetcar cyclist interiors foliage cockpit vehicles-low waymo-low player-low ped1-low ped2-low ped3-low ped4-low ped5-low ped6-low ped7-low ped8-low cyclist-low'.split(
      ' ',
    )
  list.push('northchurch', 'northpark', 'northsentinel', 'northtrim')
  list.push('nightwear', 'nightwear-low', 'northcruiser', 'northstage')
  list.push('ctgate', 'ctstreet', 'cttowers')
  const loader = new GLTFLoader()
  let ready = 0
  await Promise.all(
    list.map(async (key) => {
      const embedded = document.getElementById('model-' + key)
      let file
      if (embedded) {
        const binary = atob(embedded.textContent)
        embedded.remove()
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
        const compressed = new Blob([bytes]).stream()
        const buffer = await new Response(
          compressed.pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer()
        file = await loader.parseAsync(buffer, '')
      } else file = await loadModel(loader, key)
      assets[key] = file.scene
      file.scene.traverse((o) => {
        if (!o.isMesh) return
        o.castShadow = o.receiveShadow = true
        if (
          [
            'architecture',
            'landmarks',
            'landscape',
            'foliage',
            'icons',
            'fronts',
            'housefronts',
            'thresholds',
            'planting',
            'northtrim',
          ].includes(key)
        )
          assets[o.name] = o
      })
      progress(++ready / list.length)
    }),
  )
}

export function cityscape(scene) {
  const lots = cityLots()
  const skyAccess = visibility(lots)
  const terrain = streetTiles(scene, assets)
  const shops = northRetail(scene, assets, lots)
  const markets = ctRetail(scene, assets, lots)
  const buildings = districts(scene, assets, lots)
  const props = streetscape(scene, assets, lots.collider)
  const kit = streetKit(scene, assets)
  const grant = furnishGrant(scene, kit, lots)
  const bands = northStages(scene, assets, lots)
  const nightlife = northCrowds(scene, assets, lots, bands.stages)
  const local = [
    ctGate(scene, assets, lots),
    ctTowers(scene, assets, lots),
    chinaMarkets(scene, lots, kit),
    portsmouth(scene, assets, lots, kit),
    kit.finish(),
    (p, time, rebuild) => grant(p, rebuild),
    northChurch(scene, assets, lots),
    northSentinel(scene, assets),
    northAvenue(scene),
    northPark(scene, assets, lots),
    shops,
    bands.update,
    nightlife.update,
    markets,
  ]
  fitSidewalks(lots)
  let x = Infinity,
    y = Infinity,
    z = Infinity,
    last = 0
  function cull(p, yaw, time, mode, photoDt) {
    const rebuild = (p.x - x) ** 2 + (p.z - z) ** 2 > 23 * 23 || Math.abs(p.y - y) > 48
    if (rebuild) {
      y = p.y
      x = p.x
      z = p.z
      streamSurvey(p)
      startLights(p)
      skyAccess(p)
      terrain(p)
      buildings(p)
      props.rebuild(p, nightlife.occupied)
    }
    const goal = [0, 0.42, 1][Number(mode)] || 0
    night.value = last ? T.MathUtils.damp(night.value, goal, 3.7, photoDt ?? time - last) : goal
    last = time
    for (const tick of local) tick(p, time, rebuild)
    props.animate(time)
  }
  return {
    lots,
    nightlife,
    blocks: lots.blocks,
    cull,
    refreshHome(b) {
      buildings.refresh(b)
      x = Infinity
    },
  }
}
function shader(vertexShader, fragmentShader) {
  return new T.ShaderMaterial({ vertexShader, fragmentShader, side: T.DoubleSide })
}
// Narrow parallel footprints beneath a person and a larger soft penumbra
// under the engine and chassis. The batch uses the same function as the player.
export const contactShader = /* glsl */ `
varying vec2 local;
varying float vehicle;
void main(){
  vec2 d=max(abs(local)-vec2(.147,.244),0.);
  float chassis=.72*(1.-smoothstep(0.,.232,length(d)));
  vec2 shoes=vec2(abs(local.x)-.105,local.y)*vec2(1.47,1.);
  float foot=.47*exp(-dot(shoes,shoes)*53.)+.18*exp(-dot(local,local)*16.);
  gl_FragColor=vec4(.026,.027,.043,mix(foot,chassis,vehicle));
}`
export function contact(w, l) {
  const shadow = new T.Mesh(
    assets.contact.geometry,
    shader(
      `
    varying vec2 local;
    varying float vehicle;
    void main(){
      local=position.xz;
      vehicle=step(2.,length(modelMatrix[0].xyz));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      contactShader,
    ),
  )
  shadow.scale.set(w * 1.53, 1, l * 1.15)
  shadow.material.transparent = true
  shadow.material.depthWrite = false
  shadow.position.y = 0.047
  return shadow
}
