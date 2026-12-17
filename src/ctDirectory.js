// The street is fitted to the survey, including the deep setbacks of the
// projecting bays. The shop names mix local institutions and fictional tenants.
// Historic context and the Wok Shop sign:
// https://sfplanning.org/sites/default/files/documents/preserv/ChineseAmericanHCS/ChineseAmericanHCS-draft.pdf
// https://commissions.sfplanning.org/hpcpackets/LBR%20HPC%20Packet%20-%20UPDATED.pdf
// https://wokshop.com/
// https://www.sf.gov/sites/default/files/2022-04/Item%202a.%20LBR-2021-22-18%20Buddha%20Lounge_0.pdf
import { gx, gz } from './stock.js'
import { roadsNear, project, roadDist, trees, ground } from './city.js'
import { retailSites } from './northDirectory.js'

const northSouth = new Set(['Grant Ave', 'Stockton St', 'Waverly Pl', 'Ross Aly'])
const cross = new Set([
  'Bush St',
  'Pine St',
  'California St',
  'Sacramento St',
  'Commercial St',
  'Clay St',
  'Washington St',
  'Jackson St',
  'Pacific Ave',
  'Broadway',
])
// Skip the bespoke landmarks, schools, and rear sections of stepped façades.
const reserved = new Set([
  7662, 4867, 2205, 5030, 4046, 8797, 1471, 3271, 15999, 8508, 7869, 1352, 4130, 9407, 6859, 22504, 21281,
])
const grantX = (z) => 3033.7 + (z + 2847.8) * 0.159

function frontage(b) {
  const n = b.ends?.[0] ?? b.n
  const edges = new Map()
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      x = gx(b, i),
      z = gz(b, i)
    const dx = gx(b, j) - x,
      dz = gz(b, j) - z
    const length = Math.hypot(dx, dz)
    if (length < 0.7) continue
    const nx = dz / length,
      nz = -dx / length
    const u = x + dx * 0.5,
      v = z + dz * 0.5
    const fromGrant = u - grantX(v)
    for (const e of roadsNear(u, v, 16)) {
      if (!northSouth.has(e.name) && !cross.has(e.name)) continue
      if (e.name === 'Bush St' && b.id !== 7164 && b.id !== 8475) continue
      if (v < -3610 || v > -2840) continue
      if (e.name === 'Stockton St' && v > -3130) continue
      if (cross.has(e.name)) {
        if (fromGrant < -165 || fromGrant > (e.name === 'Jackson St' ? 109 : 56)) continue
        if (v > -3080 && Math.abs(fromGrant) > 48) continue
      }
      const q = project(u, v, e)
      const clear = q.d - e.width * 0.5
      if (Math.abs(nx * e.dx + nz * e.dz) > 0.22) continue
      // In the narrow alley even the facing wall lies within ordinary
      // storefront range. Use the wall normal to select its exposed side.
      if (e.name === 'Ross Aly') {
        if (q.d > 4 || (q.x - u) * nx + (q.z - v) * nz < -0.38) continue
      } else if (
        clear < -0.68 ||
        clear > (northSouth.has(e.name) || e.name === 'Bush St' ? 6.55 : 5.2) ||
        (q.x - u) * nx + (q.z - v) * nz < 0.976 * q.d
      )
        continue
      const run = edges.get(e.name) ?? []
      run.push({ x, z, dx, dz, length, nx, nz })
      edges.set(e.name, run)
    }
  }
  const faces = []
  for (const [street, run] of edges) {
    const { nx, nz } = run.sort((a, b) => b.length - a.length)[0]
    let front = -Infinity
    for (const e of run) {
      const dot = e.nx * nx + e.nz * nz
      if (dot < 0.94) continue
      e.depth = Math.max(e.x * nx + e.z * nz, (e.x + e.dx) * nx + (e.z + e.dz) * nz)
      e.right = e.x * nz - e.z * nx
      e.left = e.right - e.length * dot
      front = Math.max(front, e.depth)
    }
    const visible = run.filter((e) => e.depth > front - 1.86)
    const left = Math.min(...visible.map((e) => e.left))
    const width = Math.max(...visible.map((e) => e.right)) - left
    if (width < 3.8) continue
    const count = Math.max(1, Math.round(width / (northSouth.has(street) ? 8.4 : 8.9)))
    for (let i = 0; i < count; i++) {
      const offset = left + ((i + 0.5) * width) / count
      if (!visible.some((e) => e.left - 0.3 <= offset && offset <= e.right + 0.3)) continue
      const x = offset * nz + front * nx,
        z = front * nz - offset * nx
      const gap = roadDist(x, z)
      if ((street !== 'Ross Aly' && gap < -0.66) || gap > 7 || b.y + b.h - ground(x, z) < 3.18) continue
      // Treat a surveyed wall that meets the road as a flush cabinet.
      // The minimum .33 m covers the fascia. Sidewalk props independently
      // check the actual curb and collision geometry before placement.
      faces.push({ b, x, z, nx, nz, street, width: width / count, setback: Math.max(0.33, gap), index: i })
    }
  }
  return faces
}

const cache = new WeakMap()
// On Ross Alley, trade opens intermittently into service courts and painted
// doorways. Keep those walls out of the market and pedestrian generators.
const passages = new Map([
  [3810, [0, null, 1, 'gate', 2]],
  [16727, ['loading', 3, null]],
  [11142, [5, 'gate']],
  [93566, ['loading']],
  [11869, [null, 4]],
  [22190, [7]],
  [14783, ['gate']],
  [12299, ['loading', 6]],
  [40521, [null, null]],
])
export function ctFronts(lots) {
  if (cache.has(lots)) return cache.get(lots)
  // The north-facing bays on Broadway can share a corner parcel with
  // Stockton shops. Only reserve a whole building if it has no shared wall.
  const skip = new Set()
  const shared = new Map()
  for (const { b, nx, nz, front } of retailSites(lots)) {
    if (front.cornerStreet) shared.set(b, { nx, nz })
    else skip.add(b)
  }
  const sites = []
  for (const b of lots.all) {
    if (
      b.z < -3670 ||
      b.z > -2800 ||
      Math.abs(b.x - grantX(b.z) + 40) > 185 ||
      b.special ||
      b.venue ||
      b.h < 3.15 ||
      b.h > 51 ||
      skip.has(b) ||
      reserved.has(b.id)
    )
      continue
    const wall = shared.get(b)
    for (const s of frontage(b)) if (!wall || s.nx * wall.nx + s.nz * wall.nz < 0.8) sites.push(s)
  }
  const trunks = []
  for (let i = 0; i < trees.length; i += 3) {
    const x = trees[i] * 0.25,
      z = trees[i + 1] * 0.25
    if (z < -3660 || z > -2820 || Math.abs(x - grantX(z) + 45) > 185) continue
    trunks.push({ x, z })
  }
  for (const s of sites) {
    const { x, z, nx, nz, width } = s
    s.trunks = []
    for (const t of trunks) {
      const dx = t.x - x,
        dz = t.z - z,
        u = dx * nz - dz * nx,
        v = dx * nx + dz * nz
      if (v > -0.28 && v < 5.13 && Math.abs(u) < width * 0.5 + 0.92) s.trunks.push({ u, v })
    }
    s.bays = Math.max(2, Math.round((width - 0.34) / 1.57))
    s.doorIndex = s.b.id % 3 === 0 ? 0 : s.b.id % 3 === 1 ? s.bays - 1 : Math.floor(s.bays * 0.5)
    s.door = ((s.doorIndex + 0.5 - s.bays * 0.5) * (width - 0.34)) / s.bays
  }
  const shops = [],
    alley = []
  for (const s of sites) {
    const entry = s.street === 'Ross Aly' ? passages.get(s.b.id)?.[s.index] : null
    if (entry == null) shops.push(s)
    else {
      s.passage = entry
      alley.push(s)
    }
  }
  assignShops(shops)
  const result = { shops, alley }
  cache.set(lots, result)
  return result
}
export function ctSites(lots) {
  return ctFronts(lots).shops
}

// Directory anchors. Each unit is numbered from left to right when facing
// the shop. Projecting neon is deliberately irregular in height and spacing.
const addresses = [
  [
    'Bush St',
    [
      [8475, 0, 'Gold Street Books', '金街書局', 'books', 'ink'],
      [8475, 1, 'Chinatown Bazaar', '華埠百貨', 'gifts', 'jade'],
      [7164, 0, 'Golden Gate Art', '金門藝廊', 'arts', 'wine'],
      [7164, 1, 'Imperial Jade', '御寶玉器', 'jewelry', 'ink'],
    ],
  ],
  [
    'Grant Ave',
    [
      [8475, 0, 'Chinatown Bazaar', '華埠百貨', 'gifts', 'jade'],
      [8475, 1, 'Dragon Gate Tea', '龍門茶莊', 'tea', 'red'],
      [7164, 2, 'Golden Gate Art', '金門藝廊', 'arts', 'wine'],
      [7164, 1, 'Nine Dragons', '九龍酒樓', 'restaurant', 'red'],
      [110145, 0, 'San Francisco Silk', '金山絲綢', 'gifts', 'blue', 'SILK'],
      [32693, 0, 'Canton Bazaar', '廣州百貨', 'gifts', 'red', 'BAZAAR'],
      [18091, 0, 'Jade Garden', '翠園', 'restaurant', 'jade', '翠園'],
      [7483, 1, 'Golden Lotus', '金蓮珠寶', 'jewelry', 'ink', '金蓮珠寶'],
      [11175, 1, 'Pine & Crane', '松鶴茶莊', 'tea', 'jade', 'TEA'],
      [7771, 0, 'Eastern Arts', '東方藝品', 'arts', 'wine', '東方藝品'],
      [8042, 0, 'Grant Emporium', '都板百貨', 'gifts', 'red', '都板百貨'],
      [141696, 0, 'Far East Café', '遠東咖啡', 'restaurant', 'red', 'FAR EAST'],
      [29058, 0, 'Shanghai Bazaar', '上海百貨', 'gifts', 'jade', '上海'],
      [21128, 0, 'Four Seas', '四海酒樓', 'restaurant', 'wine', '四海酒樓'],
      [112168, 0, 'Imperial Tea', '御香茶莊', 'tea', 'cobalt', '茗茶'],
      [5311, 0, 'Oriental Art Gallery', '東方畫廊', 'arts', 'ink', 'ARTS'],
      [73860, 1, 'Celestial Jade', '天寶玉器', 'jewelry', 'jade', '天寶'],
      [8179, 0, 'New Canton', '新廣州', 'restaurant', 'red', 'CANTON'],
      [3386, 1, 'China Bazaar', '中華百貨', 'gifts', 'jade', '中華百貨'],
      [9711, 0, 'Canton Building', '廣東大廈', 'hotel', 'ink', '廣東大廈'],
      [16910, 0, 'Red Blossom Tea', '紅花茶莊', 'tea', 'wine', '茗茶'],
      [8995, 0, 'Lotus Garden', '蓮香樓', 'restaurant', 'red', 'LOTUS'],
      [7990, 1, 'Gold Mountain Monastery', '金山聖寺', 'books', 'ink', '金山聖寺'],
      [9764, 1, 'The Wok Shop', '鑊店', 'wok', 'red', 'WOK'],
      [106215, 0, 'Pacific Porcelain', '太平洋瓷器', 'arts', 'cobalt', '瓷器'],
      [9260, 0, 'Eastern Bakery', '東亞餅家', 'bakery', 'jade', 'BAKERY'],
      [7607, 0, 'Sun Sing', '新聲唱片', 'gifts', 'blue', '新聲'],
      [17421, 0, 'Silk Road', '絲綢之路', 'gifts', 'plum', 'SILK'],
      [27198, 0, 'Golden Dragon', '金龍酒家', 'restaurant', 'red', '金龍'],
      [41161, 0, 'Jade Palace', '翠玉樓', 'jewelry', 'jade', '翠玉樓'],
      [16428, 1, 'Canton Tea', '廣東茶莊', 'tea', 'wine', '廣東茶莊'],
      [10640, 0, 'Clay House', '花園酒家', 'restaurant', 'ink', '花園'],
      [11294, 0, 'Empress Garden', '皇后花園', 'restaurant', 'red', 'EMPRESS'],
      [7513, 1, 'Moon Gate', '月門藝坊', 'arts', 'blue', '月門'],
      [11452, 0, 'House of Jade', '翡翠玉器', 'jewelry', 'jade', 'JADE'],
      [10918, 1, 'Lucky Dragon', '福龍餅家', 'bakery', 'red', '福龍餅家'],
      [7343, 1, 'Shanghai Silk', '上海絲綢', 'gifts', 'plum', '上海絲綢'],
      [4042, 1, 'China Trade Center', '中國貿易中心', 'arts', 'red', '中國貿易'],
      [13048, 1, 'Grand View', '大觀樓', 'restaurant', 'ink', '大觀樓'],
      [15951, 0, 'Grant Camera', '金山攝影', 'gifts', 'blue', 'PHOTO'],
      [140135, 0, 'Canton Jewels', '廣州珠寶', 'jewelry', 'red', '金銀珠寶'],
      [22981, 1, 'Golden Tea', '金香茶莊', 'tea', 'jade', '茗茶'],
      [13944, 0, 'Buddha Lounge', '佛爺酒吧', 'bar', 'ink', 'BUDDHA'],
      [6862, 1, 'Li Po Cocktail Lounge', '李白酒廊', 'bar', 'wine', '李白'],
      [31566, 0, 'Washington Bakery', '華盛頓餅家', 'bakery', 'red', '餅家'],
      [15698, 1, 'East West Bank', '華美銀行', 'hotel', 'ink', '華美銀行'],
      [6465, 0, 'Eight Immortals', '八仙酒家', 'restaurant', 'jade', '八仙酒家'],
      [9208, 1, 'Golden Gate Bakery', '金門餅家', 'bakery', 'red', '金門餅家'],
      [37741, 0, 'Jade Centre', '翠玉軒', 'jewelry', 'jade', 'JADE'],
      [33729, 0, 'Flying Eagle', '飛鷹書店', 'books', 'blue', '飛鷹書店'],
      [21866, 1, 'Jackson Café', '積臣咖啡', 'restaurant', 'wine', 'CAFE'],
      [11489, 1, 'House of Noodles', '麵家', 'restaurant', 'red', 'NOODLES'],
      [17424, 0, 'Sing Sing Center', '星星中心', 'gifts', 'jade', '星星'],
      [136487, 0, 'Pacific Seafood', '太平洋海鮮', 'market', 'blue', '海鮮'],
      [17905, 2, 'New Asia', '新亞洲酒樓', 'restaurant', 'red', '新亞洲'],
      [17122, 0, 'Broadway Hotel', '百老匯酒店', 'hotel', 'jade', 'HOTEL'],
      [15169, 0, 'New Sun', '新日酒吧', 'bar', 'wine', 'BAR'],
    ],
  ],
  [
    'Waverly Pl',
    [
      [16583, 0, 'Waverly House', '天后樓', 'restaurant', 'jade', '天后樓'],
      [15668, 0, 'Tin How Temple', '天后古廟', 'arts', 'red', '天后古廟'],
      [19512, 1, 'Painted Balconies', '彩樓畫廊', 'arts', 'red', '彩樓'],
      [11726, 1, 'Lotus Association', '蓮花會館', 'books', 'ink', '蓮花會館'],
      [78836, 0, 'The Empress', '皇后酒樓', 'restaurant', 'wine', '皇后酒樓'],
      [53348, 0, 'Jade Pavilion', '翠亭茶軒', 'tea', 'jade', '翠亭'],
      [52531, 0, 'Golden Mountain', '金山會館', 'books', 'red', '金山會館'],
    ],
  ],
  [
    'Ross Aly',
    [
      [3810, 1, 'Ross Alley Arts', '舊呂宋巷藝廊', 'arts', 'ink', '藝術'],
      [11869, 0, 'Golden Gate Fortune Cookie Factory', '金門幸運餅家', 'bakery', 'red', '幸運餅'],
      [16727, 2, 'Sun Wah Books', '新華書局', 'books', 'wine', '書局'],
      [99508, 0, 'Ross Alley Tea', '舊呂宋巷茶莊', 'tea', 'jade'],
      [40521, 1, 'Dragon Noodles', '龍記麵家', 'restaurant', 'ink'],
      [40521, 0, 'Good Fortune', '如意餅家', 'bakery', 'red', '如意'],
    ],
  ],
  [
    'Stockton St',
    [
      [171189, 0, 'Chinese Consolidated Benevolent Association', '中華總會館', 'books', 'ink', '中華總會館'],
      [12059, 0, 'Kong Chow Temple', '岡州古廟', 'arts', 'red', '岡州古廟'],
      [3137, 3, 'Stockton Market', '市德頓市場', 'market', 'jade', '生果'],
      [8874, 0, 'Good Harvest', '豐收果菜', 'market', 'red', '豐收'],
      [5607, 0, 'New Ming', '新明果菜', 'market', 'jade', '果菜'],
      [44280, 0, 'Sun Hing', '新興海味', 'market', 'blue', '新興海味'],
      [10047, 0, 'Golden Plaza', '金華廣場', 'gifts', 'red', '金華廣場'],
      [2591, 2, 'Pacific Market', '太平洋市場', 'market', 'jade', '太平洋'],
    ],
  ],
  ['Jackson St', [[166961, 0, 'Great Star Theater', '大明星戲院', 'arts', 'red', 'GREAT STAR']]],
]
const anchors = new Map()
for (const [street, entries] of addresses)
  for (const [id, i, ...entry] of entries) anchors.set([street, id, i].join('/'), entry)

// Short given names paired with an appropriate business suffix in both scripts.
const names = [
  ['Wing On', '永安'],
  ['Sun Wah', '新華'],
  ['San Hing', '新興'],
  ['Kam Fat', '金發'],
  ['Wo Hop', '和合'],
  ['Yee Kee', '義記'],
  ['Ming Kee', '明記'],
  ['Wing Kee', '永記'],
  ['On Lok', '安樂'],
  ['Hop Lee', '合利'],
  ['Mei Wah', '美華'],
  ['Sun Lee', '新利'],
  ['Tong Kee', '唐記'],
  ['Fung Shing', '豐盛'],
  ['Hung Kee', '洪記'],
  ['Tung Hing', '東興'],
  ['Chung Wah', '中華'],
  ['Yuen Fat', '源發'],
  ['Bo Kee', '寶記'],
  ['Hing Lung', '興隆'],
  ['Kam Wah', '金華'],
  ['Sing Tao', '星島'],
  ['Kwong Lee', '廣利'],
  ['Tin Yat', '天一'],
  ['Double Happiness', '雙喜'],
  ['Red Lantern', '紅燈籠'],
  ['Spring Garden', '春園'],
  ['Good Luck', '吉祥'],
  ['New Star', '新星'],
  ['Pearl River', '珠江'],
  ['Moon Lake', '月湖'],
  ['Red Peony', '紅牡丹'],
  ['White Orchid', '白蘭'],
  ['Four Seasons', '四季'],
  ['King Fong', '景芳'],
  ['Mai Tai', '美泰'],
  ['Blue Willow', '青柳'],
  ['Twin Pines', '雙松'],
  ['Mountain View', '山景'],
  ['Royal', '皇家'],
  ['Lotus', '蓮花'],
  ['Jade Dragon', '玉龍'],
  ['White Cloud', '白雲'],
  ['Golden Sun', '金日'],
  ['Silver Moon', '銀月'],
  ['Golden Rose', '金玫瑰'],
  ['Golden Phoenix', '金鳳'],
  ['Golden Star', '金星'],
]
const labels = {
  tea: ['Tea Co.', '茶莊', 'TEA'],
  restaurant: ['Restaurant', '酒家', '點心'],
  gifts: ['Gifts', '禮品', 'GIFTS'],
  jewelry: ['Jewelers', '珠寶', '珠寶'],
  market: ['Produce', '果菜', '果菜'],
  bakery: ['Bakery', '餅家', 'BAKERY'],
  arts: ['Gallery', '藝廊', '畫廊'],
  herbs: ['Herbs', '藥材行', '參茸'],
  bar: ['Lounge', '酒廊', 'BAR'],
  books: ['Books', '書局', '書局'],
  hotel: ['Hotel', '酒店', 'HOTEL'],
  salon: ['Salon', '髮廊', '髮廊'],
}
const trades = Object.keys(labels)
const paints = [
  'red',
  'jade',
  'cobalt',
  'ink',
  'wine',
  'turquoise',
  'gold',
  'blue',
  'red',
  'jade',
  'plum',
  'ivory',
]
const stalls = [
  'market',
  'bakery',
  'market',
  'restaurant',
  'herbs',
  'market',
  'restaurant',
  'market',
  'gifts',
  'market',
  'tea',
  'salon',
]
function assignShops(sites) {
  const occupied = new Map()
  const roots = new Map()
  sites.sort((a, b) => a.street.localeCompare(b.street) || b.z - a.z)
  // Keep long runs of one tenant out of the sightline and reserve space on
  // either side of the historic signs before hanging the smaller trade signs.
  for (const s of sites) {
    const { b, index: i, street } = s
    const anchor = anchors.get([street, b.id, i].join('/'))
    const seed = Math.imul(b.id + i * 12347 + (northSouth.has(street) ? 0 : 51), 2654435761) >>> 0
    if (anchor) {
      ;[s.name, s.hanzi, s.trade, s.paint, s.blade] = anchor
      s.anchor = true
    } else {
      const pick = street === 'Stockton St' ? stalls : trades
      const trade = pick[seed % pick.length]
      const [suffix, han] = labels[trade]
      const chosen = roots.get(trade) ?? new Set()
      if (chosen.size === names.length) chosen.clear()
      let k = (seed >>> 9) % names.length
      while (chosen.has(k)) k = (k + 1) % names.length
      chosen.add(k)
      roots.set(trade, chosen)
      s.name = names[k][0] + ' ' + suffix
      s.hanzi = names[k][1] + han
      s.trade = trade
      s.paint = paints[(seed >>> 15) % paints.length]
    }
    s.seed = seed
    s.cookie = b.id === 11869 && street === 'Ross Aly' && s.index === 0
    s.gate = (b.id === 7164 || b.id === 8475) && s.z > -2862
    s.style = s.cookie ? 3 : (seed >>> 12) % 6
    s.gallery =
      !s.gate &&
      (street === 'Waverly Pl' ||
        (street === 'Grant Ave' && b.id % 5 < 2) ||
        (street !== 'Ross Aly' && b.id % 11 === 5))
    s.canopy =
      street === 'Ross Aly' || s.gate
        ? 'none'
        : s.trade === 'market'
          ? 'cloth'
          : street === 'Waverly Pl' || s.trade === 'tea' || s.trade === 'arts'
            ? 'tile'
            : ['none', 'cloth', 'tile', 'cloth', 'none', 'stripe'][s.style]
    const nearby = occupied.get(street) ?? []
    if (s.blade) nearby.push(s)
    occupied.set(street, nearby)
  }
  for (const s of sites) {
    if (s.gate || s.anchor || s.b.h < 4.4) continue
    const nearby = occupied.get(s.street)
    const gap =
      s.street === 'Grant Ave' ? 12 : s.street === 'Stockton St' ? 16 : s.street === 'Ross Aly' ? 25 : 21
    if (nearby.some((o) => o.nx * s.nx + o.nz * s.nz > 0.8 && Math.hypot(s.x - o.x, s.z - o.z) < gap))
      continue
    s.blade = s.seed % 3 === 0 ? s.hanzi : labels[s.trade][2]
    nearby.push(s)
  }
}
