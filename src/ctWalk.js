// Ordered walking destinations. The camera can fly over the roadway, the
// player lands on foot, and their vehicle stays in reach on a wider road.
// Format per stop: name, Chinese caption, lens, walking position and bearing,
// parking reference. Bearings use the game's negative-Z forward axis.
import { streetSpot, inChinatown, inNorthBeach, district } from './city.js'
import { contactVector } from './districts.js'
import { dpWalk } from './dpWalk.js'
import { inDogpatch } from './dpPlan.js'
import { northWalk } from './northWalk.js'

const route = [
  [
    'Dragon Gate',
    '天下為公',
    [3035.74, 25.28, -2836.93, 3033, 28.87, -2852.09, 49],
    [3028.6, -2847.3, -0.28, 0.21],
    [3038, -2801, 0.16, 'Grant Ave'],
  ],
  [
    'Sing Fat Building',
    '金銀珠寶',
    [3001, 33, -3059, 2995, 41, -3035, 66],
    [3005.6, -3057.6, 2.52, 0.28],
    [3015, -2964, 0.16, 'Grant Ave'],
  ],
  [
    'Sing Chong Building',
    '國泰樓',
    [3007.2, 33.6, -3026.5, 2990, 44, -3062, 49],
    [3009.6, -3038, 0.74, 0.29],
    [3007, -3017, 0.16, 'Grant Ave'],
  ],
  [
    "Old Saint Mary's Cathedral",
    '老聖瑪利大教堂',
    [3012, 29.62, -3047, 3019, 41.32, -3075, 71],
    [3012, -3057, -0.35, 0.32],
    [3018, -3050, 1.72, 'California St'],
  ],
  [
    'Eastern Bakery',
    '東亞餅家',
    [2980, 26.15, -3191, 2983.4, 25.9, -3194.8, 52],
    [2982.69, -3191.3, -0.168, -0.11],
    [2981, -3170, 0.16, 'Grant Ave'],
  ],
  [
    'Chinatown',
    '都板街',
    [2966.7, 26.25, -3262, 2954, 29.1, -3341, 57],
    [2974.6, -3178.1, -0.28, 0.039],
    [2983, -3159, 0.16, 'Grant Ave'],
  ],
  [
    'Waverly Place',
    '天后廟街',
    [2936.8, 31.6, -3157, 2923, 34, -3241, 52],
    [2932.35, -3157.8, -0.14, 0.091],
    [2910, -3139, -1.42, 'Sacramento St'],
  ],
  [
    'Portsmouth Square',
    '花園角',
    [3042.6, 19.56, -3291.2, 3041.7, 21.8, -3306, 48],
    [3042.6, -3291.2, 0.12, 0.048],
    [3044, -3259, -1.42, 'Clay St'],
  ],
  [
    'Buddha Lounge',
    '佛爺酒吧',
    [2953.3, 24.6, -3349.5, 2946.1, 26.6, -3357.3, 60],
    [2958.1, -3353.15, 1.24, 0.161],
    [2958, -3321, 0.16, 'Grant Ave'],
  ],
  [
    'Ross Alley',
    '舊呂宋巷',
    [2881, 30.4, -3345, 2868, 28.4, -3426, 58],
    [2881, -3345, 0.155, 0.045],
    [2898, -3337, -1.42, 'Washington St'],
  ],
  [
    'Golden Gate Fortune Cookie Factory',
    '金門幸運餅家',
    [2876.45, 29.4, -3389.6, 2872.35, 29.6, -3397, 66],
    [2875.72, -3389.3, 0.38, 0.034],
    [2878, -3432, -1.42, 'Jackson St'],
  ],
  [
    'Stockton Street Market',
    '市德頓街',
    [2811.5, 36.5, -3330, 2796.6, 35.2, -3427, 51],
    [2803, -3332.4, -0.1, 0.075],
    [2816, -3303, 0.16, 'Stockton St'],
  ],
]
export const ctWalk = new Map(
  route.map(([name, caption, pose, foot, car], i) => [name, { name, caption, pose, foot, car, i }]),
)
export const ctPlaces = [
  'Waverly Place',
  'Ross Alley',
  'Stockton Street Market',
  'Eastern Bakery',
  'Buddha Lounge',
  'Golden Gate Fortune Cookie Factory',
].map((name) => {
  const [x, , z] = ctWalk.get(name).pose
  return { name, x, z }
})

export function landing(lots, stop) {
  const [x, z, yaw, tilt] = stop.foot
  if (lots.blocks(x, z)?.some((b) => contactVector(b, x, z, 0.36))) return
  return { p: { x, z }, spot: streetSpot(stop.name, ...stop.car), yaw, pitch: Math.max(-0.27, -tilt - 0.055) }
}

const chinatown = { name: 'Chinatown', stops: ctWalk, lang: 'zh-Hant' }
const dogpatch = { name: 'Dogpatch', stops: dpWalk, lang: 'en' }
const northBeach = { name: 'North Beach', stops: northWalk, lang: 'en' }

// Broadway and the lower end of Columbus belong to both detailed areas.
// Offer both walks there, even after walking to a stop on the other side.
export function nearbyTours(x, z) {
  if (inDogpatch(x, z)) return [dogpatch]
  const ct = inChinatown(x, z)
  const nb = inNorthBeach(x, z)
  if (ct && nb) return district(x, z) === 'Chinatown' ? [chinatown, northBeach] : [northBeach, chinatown]
  if (ct) return [chinatown]
  return nb ? [northBeach] : []
}

export function walkingTours(overlay, g, close) {
  const nav = document.createElement('nav')
  nav.id = 'chinaTour'
  nav.hidden = true
  nav.innerHTML = `
    <button type="button" class="tourArrow" data-photo="BracketLeft" aria-label="Previous view" title="Previous view  [">‹</button>
    <div aria-live="polite"><b lang="zh-Hant"></b><strong></strong></div>
    <button type="button" class="tourArrow" data-photo="BracketRight" aria-label="Next view" title="Next view  ]">›</button>
    <button type="button" class="onFoot">Walk here</button>`
  overlay.append(nav)
  const buttons = ['startTour', 'otherTour'].map((id) => {
    const button = document.createElement('button')
    button.id = id
    button.type = 'button'
    button.hidden = true
    overlay.append(button)
    return button
  })
  let current, walk, tour
  function go({ stops }, i) {
    const stop = [...stops.values()][(i + stops.size) % stops.size]
    g.inspect(stop, stop.name)
  }
  const walkButton = nav.querySelector('.onFoot')
  walkButton.onclick = () => {
    if (!walk || g.action) return
    const destination = walk,
      name = current.name
    close()
    g.walkHere(destination, name)
  }
  return {
    show(pose) {
      const nearby = pose ? [] : nearbyTours(g.p.x, g.p.z)
      buttons.forEach((button, i) => {
        const option = nearby[i]
        button.hidden = !option
        if (!option) return
        button.textContent = 'Explore ' + option.name + '  ›'
        button.onclick = () => go(option, 0)
      })
      tour = dpWalk.has(pose?.name) ? dogpatch : northWalk.has(pose?.name) ? northBeach : chinatown
      current = tour.stops.get(pose?.name)
      nav.hidden = !current
      if (!current) return
      nav.setAttribute('aria-label', tour.name + ' tour')
      walk = !g.action && landing(g.city.lots, current)
      walkButton.hidden = !walk
      nav.querySelector('b').lang = tour.lang
      nav.querySelector('b').textContent = current.caption
      nav.querySelector('strong').textContent =
        tour.name.toUpperCase() + '   ' + (current.i + 1) + ' / ' + tour.stops.size
    },
    step(direction) {
      if (current) go(tour, current.i + direction)
    },
  }
}
