import { seedRandom } from './city.js'

// Two rows of illustrated rooms, read as continuous strips across the panes.
export const rooms = [
  'tea',
  'restaurant',
  'gifts',
  'jewelry',
  'market',
  'bakery',
  'arts',
  'herbs',
  'bar',
  'books',
  'hotel',
  'salon',
  'wok',
  'fortune',
]
const walls = [
  '#5b4327',
  '#91312a',
  '#6f2f2e',
  '#232b38',
  '#355b4a',
  '#d79351',
  '#7c5638',
  '#5c3020',
  '#532239',
  '#413427',
  '#586661',
  '#856657',
  '#804633',
  '#8d4e28',
]
const lacquer = ['#a32023', '#ebae49', '#216f68', '#6d4355', '#FBE4B9', '#366582', '#9b4918', '#301c21']
export function paintRoom(c, trade, index) {
  const rng = seedRandom(index * 3841 + 34)
  const pick = () => lacquer[Math.floor(rng() * lacquer.length)]
  function box(color, ...dims) {
    c.fillStyle = color
    c.fillRect(...dims)
  }
  function oval(color, x, y, w, h, tilt = 0) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, w, h, tilt, 0, Math.PI * 2)
    c.fill()
  }
  function glow(x, y, r, intensity) {
    const gradient = c.createRadialGradient(x, y, 0, x, y, r)
    gradient.addColorStop(0, 'rgba(255,214,122,' + intensity + ')')
    gradient.addColorStop(1, 'rgba(226,128,34,0)')
    box(gradient, x - r, y - r, r * 2, r * 2)
  }
  function porcelain(x, y, h, color) {
    oval(color, x, y - h * 0.41, h * 0.31, h * 0.41)
    box(color, x - h * 0.13, y - h, h * 0.26, h * 0.42)
    box('#eee1d3', x - h * 0.21, y - h, h * 0.42, h * 0.063)
    oval('#346e8b', x, y - h * 0.41, h * 0.27, h * 0.143)
    oval('#fffdda8c', x - h * 0.135, y - h * 0.452, h * 0.086, h * 0.24)
    oval('#331f205a', x + h * 0.165, y - h * 0.364, h * 0.098, h * 0.27)
  }
  function lantern(x, y, size) {
    box('#2b1517', x - 1, 0, 2, y)
    c.save()
    c.translate(x, y)
    c.scale(size, size)
    glow(0, 0, 84, 0.92)
    oval('#b12e12', 0, 0, 21, 17)
    oval('#ec4921', 0, 0, 17, 17)
    oval('#fd8634', 0, 0, 11, 16)
    oval('#ffd860', 0, 0, 5, 15)
    for (const j of [-17, 13]) {
      box('#461917', -9, j, 18, 5)
      box('#f7bd4e', -9, j + 1, 18, 1)
    }
    box('#ed5e21', -2, 18, 4, 14)
    c.restore()
  }
  function wok(x, y, r) {
    box('#ccc9c3', x - 1, 0, 2, y)
    c.save()
    c.translate(x, y)
    c.rotate(-0.65)
    box('#d28b44', -2.2, -r * 1.98, 4.4, r * 1.3)
    oval('#dad5b4', 0, 0, r, r)
    oval('#28242d', 0, 0, r * 0.94, r * 0.94)
    oval('#726353', 2, 3, r * 0.75, r * 0.76)
    oval('#23272e', -1, -2, r * 0.73, r * 0.72)
    c.restore()
  }
  box('#291b21', 0, 0, 512, 256)
  box(walls[index], 0, 28, 512, 192)
  for (let i = 0; i < 23; i++) box('#22090f33', 23 * i, 8, 1.5, 216)
  box('#1f111b', 0, 25, 512, 8)
  const landscape = trade === 'restaurant' || trade === 'hotel' || trade === 'salon' || trade === 'arts'
  for (let slot = 0; slot < 4; slot++) {
    const x = slot * 128 + 7
    box('#160f15', x, 40, 114, 134)
    glow(x + 58, 95, 110, 0.23)
    if (trade === 'fortune') {
      // A rack of pale rounds, the circular hot irons and a shelf of tins.
      for (let i = 0; i < 4; i++) {
        const y = 69 + i * 31
        box('#c69152', x + 3, y, 108, 4)
        for (let k = 0; k < 4; k++) {
          const a = x + 18 + k * 25
          box('#eba947', a - 10, y - 20, 21, 20)
          oval('#f9da87', a, y - 20, 10.5, 4)
          box(i % 2 ? '#bb2218' : '#903620', a - 10, y - 17, 21, 13)
          box('#ffda8a', a - 6, y - 12, 14, 3)
        }
      }
      if (slot === 1 || slot === 3) {
        oval('#7c7a70', x + 55, 126, 51, 51)
        oval('#2e2526', x + 55, 126, 48, 48)
        oval('#ccb482', x + 55, 126, 20, 20)
        oval('#292429', x + 55, 126, 13, 13)
        for (let i = 0; i < 10; i++) {
          const a = x + 55 + Math.cos(i * 0.628) * 35,
            b = 126 + Math.sin(i * 0.628) * 35
          oval('#cfaf7a', a, b, 10, 10)
          oval('#f8d789', a, b, 8, 8)
        }
      }
    } else if (landscape) {
      const mirror = trade === 'salon'
      box('#daa66e', x + 3, 43, 108, 128)
      box(mirror ? '#aa9d92' : '#ecce94', x + 7, 47, 100, 119)
      if (mirror) {
        box('#785d52', x + 7, 135, 100, 31)
        box('#cfe8db', x + 7, 88, 100, 12)
        for (const side of [-1, 1])
          for (let i = 0; i < 6; i++) oval('#fff1bc', x + 57 + side * 53, 56 + 18 * i, 2.7, 2.7)
      } else {
        oval('#c54c2f', x + 41, 80, 19, 19)
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 50; j++) {
            const h = 73 + i * 21 + Math.cos((j + slot * 17) * 0.13) * 17 + rng() * 5
            box(['#a19e70', '#637562', '#1e4143'][i], x + 7 + j * 2, h, 2.3, 166 - h)
          }
        }
        box('#c52e17', x + 87, 55, 12, 15)
        box('#39371d', x + 94, 72, 3, 8)
        box('#39371d', x + 94, 82, 3, 6)
      }
    } else
      for (let row = 0; row < 4; row++) {
        const y = 75 + 32 * row
        if (trade === 'books') {
          for (let j = 0; j < 17; j++) {
            const h = 17 + rng() * 14
            box(pick(), x + j * 6.4 + 3, y - h, 6, h)
            box('#dec09d', x + j * 6.4 + 4, y - h + 3, 3, 0.9)
          }
        } else
          for (let j = 0; j < 6; j++) {
            const a = x + 12 + 18 * j
            if (trade === 'herbs') {
              box('#9f522b', a - 8, y - 30, 16, 29)
              box('#ffdda6', a - 6, y - 25, 12, 6)
              oval('#431c13', a, y - 9, 2.5, 2.5)
              oval('#e7ac4b', a, y - 10, 1.3, 1.3)
            } else if (trade === 'market' || trade === 'bakery') {
              for (let k = 0; k < 5; k++) {
                const fruit = ['#dd4a1b', '#c3d431', '#fc9426', '#4a9a36', '#d0af32', '#f6ce44']
                const color = trade === 'market' ? fruit[(slot + row) % 6] : '#e49134'
                oval(color, a + rng() * 14 - 7, y - 4 - k * 3.9, 6, 5)
                oval('#fff8b657', a + rng() * 9 - 4, y - 6 - k * 3.9, 3, 2)
              }
              box('#95532a', a - 9, y - 5, 18, 6)
            } else if (trade === 'gifts' || trade === 'wok') {
              porcelain(a, y, 17 + rng() * 11, j % 2 === 0 ? '#f5dfc3' : '#5a9d97')
            } else if (trade === 'jewelry') {
              oval('#755748', a, y - 9, 7, 10)
              oval('#442626', a, y - 14, 8, 10)
              for (let k = 0; k < 9; k++) {
                const u = k - 4
                oval('#feec97', a + u * 1.6, y + Math.cos(0.39 * u) * 10 - 18, 1, 1)
              }
            } else {
              const h = 18 + rng() * 8
              box(pick(), a - 6, y - h, 12, h)
              box('#f7d47c', a - 6, y - h, 12, 2)
              box('#fbe1a9', a - 5, y - 14, 10, 7)
              if (trade === 'bar') box('#67523a', a - 3, y - h - 6, 6, 8)
            }
          }
        box('#23130f', x + 2, y, 110, 4)
        box('#e8a356', x + 2, y - 1, 110, 1.5)
      }
    if (trade === 'wok') for (let i = 0; i < 3; i++) wok(x + 21 + 34 * i, 75 + 34 * (i % 2), 18)
  }
  // Front counter with separate foreground merchandise.
  box('#632e1b', 0, 168, 512, 77)
  box('#261619', 0, 167, 512, 9)
  box('#facd80', 0, 167, 512, 1.5)
  for (let j = 0; j < 16; j++) box('#250f16', j * 32, 179, 3, 55)
  if (trade === 'restaurant' || trade === 'bar' || trade === 'hotel' || trade === 'salon') {
    for (let i = 0; i < 7; i++) {
      const x = i * 76
      box('#39151b', x, 183, 42, 24)
      box('#b76126', x + 3, 185, 36, 12)
      box('#311114', x, 202, 5, 29)
      box('#311114', x + 36, 202, 5, 29)
      if (trade === 'restaurant') {
        for (let j = 0; j < 1 + rng() * 5; j++) {
          box('#ffaa4f', x, 155 - j * 10, 34, 10)
          box('#934621', x, 155 - j * 10, 34, 1.5)
          oval('#c58341', x + 17, 155 - j * 10, 17, 3)
        }
      } else if (trade === 'bar') {
        oval('#f9e5be', x + 21, 162, 9, 2)
        box('#f9e5be', x + 20, 145, 2, 18)
        oval('#ddcaab', x + 21, 144, 10, 6)
      }
    }
  } else if (trade === 'bakery' || trade === 'market' || trade === 'jewelry') {
    box('#b0d6d936', 0, 134, 512, 90)
    for (let j = 0; j < 3; j++) {
      const y = 158 + j * 25
      for (let i = 0; i < 20; i++) {
        const x = i * 26 + 12
        if (trade === 'jewelry') {
          box('#70221e', x - 11, y - 17, 23, 18)
          oval('#fbde7d', x, y - 9, 7, 6)
          oval('#70221e', x, y - 10, 6, 5)
          oval('#fff7cd', x + 6, y - 11, 2, 2)
        } else if (trade === 'bakery') {
          oval('#e6a242', x, y - 8, 11, 8)
          oval('#ffe6b0', x, y - 9, 9, 6)
          oval(j === 1 ? '#ba2c1c' : '#ffb417', x, y - 10, j === 1 ? 2 : 7, j === 1 ? 2 : 4)
        } else {
          oval(['#f99c27', '#84b13f', '#ee5b22'][(Math.floor(i / 4) + j) % 3], x, y - 9, 11, 10)
          oval('#ffdfa6', x - 5, y - 13, 3, 1.4, -0.5)
        }
      }
      box('#d5c4ab', 0, y, 512, 2)
      box('#291915', 0, y + 2, 512, 2)
    }
    for (let i = 0; i < 5; i++) box('#c5e7f272', i * 110 + 19, 133, 5, 80)
  } else if (trade === 'fortune') {
    for (let j = 0; j < 40; j++) {
      const x = 6 + j * 13
      box('#c9b79b', x, 167, 1, 24)
      oval('#edaf44', x, 177, 6, 7)
    }
    box('#41271d', 0, 190, 512, 7)
  } else {
    for (let i = 0; i < 17; i++)
      porcelain(17 + i * 30, 167, rng() * 23 + 16, i % 3 === 0 ? '#eec692' : '#f3ebe0')
  }
  for (let j = 0; j < 4; j++) {
    const x = j * 128 + 35 + rng() * 44,
      y = 52 + rng() * 24
    if (landscape || trade === 'tea' || trade === 'gifts' || trade === 'bar') lantern(x, y, 1.08)
    else {
      box('#21171b', x, 0, 2, y)
      glow(x, y, 74, 0.68)
      oval('#fff1c0', x, y, 11, 11)
      box('#331a1c', x - 19, y - 12, 38, 8)
    }
    glow(x, 167, 69, 0.32)
  }
  const shade = c.createLinearGradient(0, 0, 0, 256)
  shade.addColorStop(0, '#170a14b0')
  shade.addColorStop(0.26, '#18091000')
  shade.addColorStop(0.74, '#08061323')
  shade.addColorStop(1, '#110a19cc')
  box(shade, 0, 0, 512, 256)
}
