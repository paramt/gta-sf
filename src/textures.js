import * as T from 'three'
import { loadAsset } from './loadAsset.js'

// Shared between the served and the single-file build. Albedo is decoded to
// linear RGB by WebGL. Measured normals and scalar roughness remain in data space.
const scans = [
  'asphalt',
  'asphalt-n',
  'asphalt-r',
  'aggregate',
  'walk',
  'walk-n',
  'slab',
  'masonry',
  'masonry-n',
  'stucco',
  'lawn',
  'ridge',
  'dune',
  'shingles',
  'sky-day',
  'sky-dusk',
  'sky-night',
]
export const textures = {}
export async function preloadTextures() {
  const loader = new T.TextureLoader()
  await Promise.all(
    scans.map(async (name) => {
      const embedded = document.getElementById('scan-' + name)
      const map = embedded
        ? await loader.loadAsync('data:image/jpeg;base64,' + embedded.textContent)
        : await loadAsset('textures/' + name + '.jpg', (url) => loader.loadAsync(url))
      embedded?.remove()
      map.name = name
      if (!/-[nr]$/.test(name)) map.colorSpace = T.SRGBColorSpace
      map.wrapS = T.RepeatWrapping
      map.wrapT = name.startsWith('sky-') ? T.ClampToEdgeWrapping : T.RepeatWrapping
      map.anisotropy = name.startsWith('sky-') ? 1 : name.startsWith('asphalt') ? 8 : 4
      textures[name] = map
    }),
  )
}
