import * as T from 'three'
import { seedRandom } from './city.js'

export function artAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 1280
  const c = canvas.getContext('2d')
  const tile = (i, w, h, y, draw) => {
    c.save()
    c.translate(i * w, y)
    c.beginPath()
    c.rect(0, 0, w, h)
    c.clip()
    draw(c, i)
    c.restore()
  }
  for (let i = 0; i < 8; i++) tile(i % 4, 1024, 352, Math.floor(i / 4) * 352, () => mural(c, i))
  for (let i = 0; i < 16; i++) tile(i, 256, 320, 704, poster)
  for (let i = 0; i < 16; i++) tile(i, 256, 256, 1024, print)
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
export function panelUV(i) {
  const x = (i % 4) * 0.25,
    v = Math.floor(i / 4) * 352
  return [x + 0.0006, (v + 350) / 1280, x + 0.2494, (v + 2) / 1280]
}
export function cardUV(i) {
  const x = i / 16
  return [x + 0.0006, 1022 / 1280, x + 0.062, 706 / 1280]
}
export function printUV(i) {
  return [i / 16 + 0.0006, 1278 / 1280, (i + 1) / 16 - 0.0006, 1026 / 1280]
}

const red = '#be2e22',
  vermilion = '#ee532e',
  gold = '#e9b65d',
  paper = '#f4deb1',
  ink = '#172737',
  ocean = '#195152',
  celadon = '#578e85'
const face = '"Kaiti TC", KaiTi, "Songti TC", "Noto Serif CJK TC", serif'
function oval(c, col, x, y, rx, ry, a = 0) {
  c.fillStyle = col
  c.beginPath()
  c.ellipse(x, y, rx, ry, a, 0, 2 * Math.PI)
  c.fill()
}
function path(c, fill, d, stroke, width = 2) {
  const p = new Path2D(d)
  if (fill) {
    c.fillStyle = fill
    c.fill(p)
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke(p)
  }
}
function fish(c, x, y, scale, angle, color) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(scale, scale)
  path(
    c,
    color,
    'M-55 1 C-124 -29 -135 -5 -148 -42 Q-151 -4 -127 12 Q-150 12 -161 41 C-127 29 -123 57 -56 9 Z',
    gold,
  )
  path(c, color, 'M25 -17 Q-29 -74 -76 -39 Q-37 -46 5 5 Z M23 18 Q-27 40 -47 77 Q-6 67 24 29 Z', gold)
  const body = 'M-103 5 C-38 -39 72 -71 101 -13 C114 20 57 51 5 35 Q-65 8 -103 6Z'
  path(c, color, body, gold, 3)
  c.save()
  c.clip(new Path2D(body))
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 6; j++) {
      c.beginPath()
      c.arc(56 - i * 17, -37 + j * 15 + (i % 2) * 7, 9, 2.07, 4.32)
      c.strokeStyle = '#ffe5a69b'
      c.lineWidth = 1.5
      c.stroke()
    }
  c.restore()
  path(c, color, 'M68 -40 Q8 -4 51 27 C87 27 128 -11 90 -30Z')
  path(c, null, 'M57 -42 Q27 -9 58 19 Q75 34 93 17 M81 13 Q111 18 117 2', gold, 2.5)
  oval(c, ink, 77, -13, 7.3, 7.1)
  oval(c, paper, 79, -15, 2.7, 2.5)
  c.restore()
}
function plum(c, rng, x, y, len, angle, depth) {
  const dx = x + Math.cos(angle) * len,
    dy = y + Math.sin(angle) * len
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo((x + dx) * 0.5 + len * 0.129, (y + dy) * 0.5 + len * 0.167, dx, dy)
  c.strokeStyle = ink
  c.lineWidth = depth ** 2 * 0.81 + 0.6
  c.stroke()
  if (depth > 0) {
    plum(c, rng, dx, dy, len * 0.78, angle + (rng() - 0.5) * 0.72, depth - 1)
    plum(c, rng, dx, dy, len * 0.63, angle + (rng() > 0.5 ? 1 : -1) * (0.56 + rng()), depth - 1)
  } else {
    for (let j = 0; j < 4; j++) {
      const a = dx + 53 * (rng() - 0.5),
        b = dy + 52 * (rng() - 0.5)
      const tone = [vermilion, '#f6e5c9', '#fbad85', red][Math.floor(rng() * 4)]
      for (let k = 0; k < 5; k++)
        oval(c, tone, a + Math.cos(k * 1.257) * 5, b + Math.sin(k * 1.257) * 5, 5, 6, k)
      oval(c, gold, a, b, 2.8, 2.8)
    }
  }
}
function bird(c, x, y, angle, s) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.rotate(angle)
  path(
    c,
    paper,
    'M-86 1 Q-46 -9 -14 -11 Q-36 -60 -82 -82 Q-19 -76 24 -28 Q38 -68 85 -81 Q51 -50 30 -13 L78 -16 L103 -11 L64 -8 Q23 19 -51 6 Z',
  )
  path(
    c,
    ink,
    'M-81 0 L-126 -7 L-92 3 L-126 14 L-68 8 L-29 1 Z M-89 -82 Q-43 -86 -15 -55 L-39 -58 L-29 -42 Q-56 -70 -89 -82 M43 -53 Q53 -77 98 -81 L77 -68 L82 -62 L57 -57Z',
  )
  oval(c, red, 71, -15, 6, 3)
  c.restore()
}
function waves(c, rng, tint) {
  c.lineWidth = 2
  for (let i = 0; i < 8; i++)
    for (let x = -40; x < 1100; x += 78) {
      const z = x + (i % 2) * 39,
        y = 197 + i * 34 + Math.sin(x * 0.009 + i * 0.26) * 34
      oval(c, [ocean, celadon, ink][Math.floor(rng() * 3)], z, y, 49, 49)
      for (let j = 0; j < 4; j++) {
        c.strokeStyle = tint
        c.beginPath()
        c.arc(z, y, 49 - j * 8, Math.PI, Math.PI * 2)
        c.stroke()
      }
    }
}
function bridge(c) {
  for (let i = 0; i < 2; i++) {
    const x = 209 + i * 445
    c.fillStyle = red
    for (const dx of [-19, 9]) c.fillRect(x + dx, 40, 10, 244)
    for (let j = 0; j < 5; j++) c.fillRect(x - 18, 50 + j * 41, 36, 10)
  }
  c.lineWidth = 1.4
  c.strokeStyle = red
  for (let x = -5; x < 1034; x += 15) {
    const y = 179 - 135 * ((((x + 236) % 445) - 222.5) / 222.5) ** 2
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x, 215)
    c.stroke()
  }
  c.fillRect(0, 212, 1024, 12)
  path(c, null, 'M-14 179 Q99 179 209 44 Q430 316 654 44 Q876 316 1099 44', red, 5)
}
function mural(c, i) {
  const rng = seedRandom(34167 + i)
  const color = [ocean, red, '#cf8a53', ink, '#71866c', '#173b51', '#7a382b', ink][i]
  c.fillStyle = color
  c.fillRect(0, 0, 1024, 352)
  oval(c, [gold, paper, '#ffdf90', paper, gold, '#eff0df', gold, red][i], i % 2 ? 722 : 311, 142, 113, 113)
  for (let j = 0; j < 5; j++) {
    c.fillStyle = ['#f8cf9941', '#23334246', '#30534c8d', '#223c4793', '#273349c4'][j]
    c.beginPath()
    c.moveTo(0, 360)
    for (let k = 0; k <= 180; k++) {
      const x = k * 6
      c.lineTo(
        x,
        114 + j * 49 + Math.sin(x * 0.018 + i + j) * 30 + Math.sin(x * 0.0065 - j * 0.7) * 41 + rng() * 13,
      )
    }
    c.lineTo(1044, 360)
    c.fill()
  }
  if (i === 0 || i === 5) {
    waves(c, rng, '#ecc674')
    fish(c, 391, 139, 1.49, i === 5 ? -0.6 : -0.227, vermilion)
    fish(c, 755, 211, 1.15, i === 5 ? -0.98 : 3.5, paper)
    fish(c, 120, 247, 0.684, -1.32, red)
  } else if (i === 1 || i === 3) {
    plum(c, rng, -30, 231, 206, -0.26, 5)
    plum(c, rng, 1072, 420, 194, -2.46, 5)
    if (i === 1) bird(c, 707, 118, 0.26, 1.04)
  } else if (i === 2) {
    bridge(c)
    c.fillStyle = '#516e73'
    c.fillRect(0, 277, 1024, 76)
    for (let j = 0; j < 80; j++) {
      c.fillStyle = paper
      c.fillRect(rng() * 1024, 280 + rng() * 72, 5 + rng() * 40, 1)
    }
    bird(c, 490, 66, 0.05, 0.3)
  } else if (i === 4) {
    for (let j = 0; j < 17; j++) {
      c.save()
      c.translate(rng() * 1024, 375)
      c.rotate((rng() - 0.5) * 1)
      for (let k = 0; k < 5; k++) {
        c.fillStyle = j % 2 === 0 ? ink : ocean
        c.fillRect(-6, -100 * k, 13, 98)
        for (let a = 0; a < 4; a++)
          oval(c, j % 2 === 0 ? ink : ocean, rng() * 95 - 47, 26 - 100 * k, 42, 5, rng() * 2)
      }
      c.restore()
    }
    bird(c, 458, 185, -0.28, 1.37)
  } else if (i === 6) {
    for (let j = 0; j < 26; j++) {
      const x = j * 39,
        h = 34 + 116 * rng()
      c.fillStyle = ink
      c.fillRect(x, 289 - h, 41, h)
      c.fillStyle = '#e7b55a'
      for (let k = 0; k < h / 14; k++)
        if (rng() > 0.38) c.fillRect(x + 5, 290 - h + k * 12, 12 + rng() * 17, 3)
    }
    path(c, ink, 'M560 275 L610 6 L658 275 Z M720 275 L727 107 Q760 74 793 107 L800 275 Z')
    c.fillStyle = ocean
    c.fillRect(0, 276, 1024, 76)
    for (let i = 0; i < 110; i++) {
      c.fillStyle = '#eccaa892'
      c.fillRect(rng() * 1024, 281 + rng() * 70, rng() * 68, 1 + rng() * 3)
    }
  } else {
    waves(c, rng, '#99cdbc')
    for (let j = 0; j < 3; j++) bird(c, 255 + j * 220, 161 - j * 30, 0.16 - j * 0.2, 1.21 - j * 0.26)
  }
  // Ghosted brick courses tie the paint to the actual geometry.
  c.fillStyle = '#290d1526'
  for (let j = 0; j < 15; j++) {
    c.fillRect(0, j * 26, 1024, 1.8)
    for (let k = 0; k < 17; k++) c.fillRect(k * 66 + (j % 2) * 33, j * 26, 1.6, 26)
  }
  c.fillStyle = paper
  c.fillRect(896, 17, 55, 224)
  c.fillStyle = ink
  c.font = 'bold 42px ' + face
  c.textAlign = 'center'
  const words = [
    '年年有餘',
    '松鶴延年',
    '金門大橋',
    '花開富貴',
    '四季平安',
    '如魚得水',
    '舊金山',
    '一帆風順',
  ][i]
  for (const [k, letter] of [...words].entries()) c.fillText(letter, 923, 63 + k * 45)
  c.fillStyle = red
  c.fillRect(911, 207, 25, 25)
  c.fillStyle = paper
  c.font = '19px ' + face
  c.fillText('印', 923, 226)
}

const cards = [
  ['點心', 'DIM SUM', '蝦餃', '燒賣', '叉燒包', '腸粉'],
  ['新茶', 'FRESH TEA', '龍井', '烏龍', '普洱', '茉莉'],
  ['鮮果', 'FRESH FRUIT', '芒果', '蜜柑', '荔枝', '龍眼'],
  ['熱賣', 'BAKERY', '蛋撻', '菠蘿包', '老婆餅', '月餅'],
  ['新品', 'FINE JADE', '玉器', '手鐲', '翡翠', '珠寶'],
  ['特價', 'SPECIALS', '瓷器', '茶具', '禮品', '古玩'],
  ['湯麵', 'NOODLES', '雲吞', '牛腩', '魚蛋', '蝦子'],
  ['幸運', 'FORTUNE', '現做', '香脆', '新鮮', '手製'],
]
function poster(c, i) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  if (i < cards.length) {
    const [title, sub, ...items] = cards[i]
    c.fillStyle = i % 2 === 0 ? paper : gold
    c.fillRect(0, 0, 256, 320)
    c.strokeStyle = red
    c.lineWidth = 5
    c.strokeRect(9, 9, 238, 302)
    c.fillStyle = red
    c.font = 'bold 75px ' + face
    c.fillText(title, 128, 63)
    c.fillRect(12, 108, 233, 42)
    c.fillStyle = paper
    c.font = 'bold 30px Barlow Condensed, sans-serif'
    c.letterSpacing = '2px'
    c.fillText(sub, 128, 130, 203)
    c.fillStyle = ink
    c.font = 'bold 34px ' + face
    items.forEach((w, k) => c.fillText(w, 128, 178 + 34 * k))
  } else if (i === 8) {
    c.translate(128, 160)
    c.rotate(Math.PI / 4)
    c.fillStyle = red
    c.fillRect(-89, -89, 178, 178)
    c.strokeStyle = gold
    c.lineWidth = 3
    c.strokeRect(-83, -83, 166, 166)
    c.rotate(-Math.PI / 4)
    c.fillStyle = gold
    c.font = 'bold 116px ' + face
    c.fillText('福', 0, 6)
  } else if (i === 9) {
    oval(c, ink, 128, 160, 124, 67)
    c.strokeStyle = '#4cfff3'
    c.lineWidth = 4
    c.stroke()
    c.fillStyle = '#ff6759'
    c.font = 'bold 81px Barlow Condensed, sans-serif'
    c.fillText('OPEN', 128, 160)
  } else if (i === 10) {
    // Folded cookies with a paper slip visible in the opening.
    oval(c, ink, 128, 170, 116, 122)
    oval(c, red, 128, 170, 107, 113)
    path(c, paper, 'M36 189 L194 126 L213 150 L48 212Z')
    path(
      c,
      gold,
      'M57 187 C6 105 92 77 144 94 C211 114 222 180 182 222 Q160 241 137 186 Q121 142 89 177 Q70 212 57 187Z',
      '#fff2ae',
      4,
    )
    path(c, null, 'M57 187 Q113 64 183 221', '#a34621', 6)
  } else {
    // Porcelain vessels behind a second pane, independent of the back wall.
    const base = [paper, celadon, red, paper, ocean][i - 11]
    c.translate(128, 310)
    c.scale(0.83 + (i % 3) * 0.068, 1)
    path(
      c,
      base,
      'M-58 1 C-68 -89 -142 -132 -44 -211 L-31 -237 L-54 -282 L48 -282 L32 -237 L44 -211 C142 -132 68 -89 58 1 Z',
      ink,
      4,
    )
    oval(c, ink, 0, -284, 54, 11)
    oval(c, gold, 0, -281, 45, 8)
    oval(c, base === paper ? ocean : paper, 0, -132, 60, 64)
    plum(c, seedRandom(i), -36, -135, 30, -0.22, 2)
    oval(c, '#f6f3d260', -63, -126, 10, 49, 0.13)
    for (const h of [-235, -20]) {
      c.fillStyle = gold
      c.fillRect(h === -20 ? -62 : -39, h, h === -20 ? 124 : 78, 7)
    }
  }
}

// Cut-paper and sign-painter's transfers. Couplets are read from the top
// down on the right jamb before continuing on the left.
function print(c, i) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  if (i < 4) {
    const poem = ['財源茂盛達三江', '生意興隆通四海', '福星高照合家歡', '春滿人間百花開'][i]
    c.fillStyle = red
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = gold
    c.fillRect(8, 5, 237, 2)
    c.fillRect(8, 249, 237, 2)
    c.fillRect(9, 4, 7, 245)
    c.fillRect(238, 5, 7, 245)
    c.scale(6.18, 1)
    c.fillStyle = ink
    c.font = 'bold 28px ' + face
    for (const [j, char] of [...poem].entries()) c.fillText(char, 20.7, 27 + j * 33)
  } else if (i === 4) {
    c.fillStyle = ink
    c.fillRect(0, 0, 256, 256)
    c.strokeStyle = gold
    c.lineWidth = 4
    c.strokeRect(9, 9, 238, 238)
    c.lineJoin = 'round'
    c.shadowBlur = 18
    c.shadowColor = '#4abaff'
    const martini = 'M52 32 L204 32 L128 103 Z M128 103 L128 161 M93 161 L163 161'
    path(c, null, martini, '#57afff', 13)
    path(c, null, martini, '#e4faff', 4)
    path(c, null, 'M165 16 L118 69', red, 7)
    oval(c, vermilion, 118, 69, 12, 13)
    c.font = 'bold 39px Barlow Condensed, sans-serif'
    c.fillStyle = gold
    c.fillText('COCKTAILS', 128, 203, 202)
  } else if (i < 11) {
    const [hanzi, title, tone] = [
      ['正宗點心', 'DIM SUM', vermilion],
      ['新鮮出爐', 'FRESH BAKED', red],
      ['名茶', 'FINE TEA', ocean],
      ['足金翡翠', 'GOLD · JADE', ink],
      ['古董瓷器', 'PORCELAIN', celadon],
      ['新鮮果菜', 'FRESH PRODUCE', red],
    ][i - 5]
    c.fillStyle = tone
    c.fillRect(0, 0, 256, 256)
    c.strokeStyle = gold
    c.lineWidth = 3
    c.strokeRect(10, 14, 236, 228)
    c.fillStyle = paper
    c.font = 'bold 81px ' + face
    c.fillText(hanzi, 128, 91, 212)
    c.font = 'bold 58px Barlow Condensed, sans-serif'
    c.fillText(title, 128, 186, 201)
  } else if (i === 11) {
    c.save()
    c.translate(128, 128)
    for (let a = 0; a < 12; a++) {
      c.rotate(Math.PI / 6)
      oval(c, '#8d1814', 0, -88, 25, 31)
      oval(c, '#d6371c', 0, -89, 17, 25)
    }
    oval(c, gold, 0, 0, 82, 82)
    oval(c, red, 0, 0, 72, 72)
    c.fillStyle = gold
    c.font = 'bold 100px ' + face
    c.fillText('喜', 0, 0)
    c.restore()
  } else if (i === 12) {
    // Rolled paper and folded fortune cookies on a tray.
    for (let j = 0; j < 9; j++) {
      c.save()
      c.translate(46 + 80 * (j % 3), 51 + 67 * Math.floor(j / 3))
      c.rotate(Math.sin(j * 3.8) * 0.58)
      path(c, '#fff2d3', 'M-36 16 L39 -8 L41 2 L-33 25 Z')
      path(c, '#ffa434', 'M-32 12 C-48 -23 13 -43 32 -14 Q43 9 21 22 Q12 5 -3 6 Q-11 2 -26 23Z', '#9d4117', 3)
      path(c, null, 'M-24 21 Q-5 -24 25 21', gold, 5)
      path(c, null, 'M-19 15 Q-3 -13 24 21', '#9d4117', 3)
      c.restore()
    }
  } else {
    // Signed landscape prints for the galleries.
    const rng = seedRandom(447 + i)
    c.fillStyle = paper
    c.fillRect(0, 0, 256, 256)
    oval(c, i === 14 ? red : gold, 120, 83, 56, 56)
    if (i === 13) plum(c, rng, -16, 178, 75, -0.35, 4)
    else {
      waves(c, rng, i === 14 ? gold : paper)
      if (i === 14) bird(c, 126, 95, 0.146, 0.76)
      else fish(c, 133, 119, 0.84, -0.41, red)
    }
    c.strokeStyle = ink
    c.lineWidth = 8
    c.strokeRect(5, 5, 246, 246)
    c.fillStyle = red
    c.fillRect(221, 17, 14, 23)
  }
}
