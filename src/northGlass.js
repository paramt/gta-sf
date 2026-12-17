// Paint into one continuous strip behind all the windows of a business.
// The shader projects onto this back wall, independently of the street glass.
import * as T from 'three'
import { seedRandom } from './city.js'

const cols = 12,
  width = 320,
  height = 160
export function interiors(sites) {
  const canvas = document.createElement('canvas')
  canvas.width = cols * width
  canvas.height = Math.ceil(sites.length / cols) * height
  const c = canvas.getContext('2d', { alpha: false })
  for (const [i, s] of sites.entries()) {
    c.save()
    c.translate((i % cols) * width, Math.floor(i / cols) * height)
    c.beginPath()
    c.rect(0, 0, width, height)
    c.clip()
    room(c, s)
    c.restore()
    s.room = -1 - i
  }
  const texture = new T.CanvasTexture(canvas)
  texture.flipY = false
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function room(c, { front: f, x, z, slot }) {
  const rng = seedRandom((x * 271 + z * 19189) | 0)
  const { display: d, base, trim, ink, neon = '#ffaf47' } = f
  const rect = (a, b, w, h, color) => {
    c.fillStyle = color
    c.fillRect(a, b, w, h)
  }
  function orb(a, b, w, h, color) {
    c.beginPath()
    c.ellipse(a, b, w, h, 0, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function glow(a, b, r, color) {
    const g = c.createRadialGradient(a, b, 1, a, b, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'transparent')
    rect(a - r, b - r, 2 * r, 2 * r, g)
  }
  function print(a, b, text, color, max = 100, h = 8) {
    c.textAlign = 'center'
    c.font = 'bold ' + h + 'px Georgia, serif'
    c.fillStyle = color
    c.fillText(text, a, b, max)
  }
  const venue = d === 'club' || d === 'theatre'
  const cellar = ['bar', 'wine', 'pasta', 'club', 'music', 'hotel'].includes(d)
  const cool = ['art', 'bank', 'office', 'seafood', 'salon', 'vacant'].includes(d)
  const goods = ['boutique', 'market', 'produce', 'deli', 'books', 'bakery', 'apparel'].includes(d)
  const wall = cellar ? '#471f1b' : cool ? '#677578' : goods ? '#b18256' : '#99603e'
  rect(0, 0, 320, 160, wall)
  rect(0, 0, 320, 160, base + '61')
  rect(0, 0, 320, 27, '#140c0cbd')
  rect(0, 24, 320, 5, trim)
  rect(0, 26, 320, 1, '#ffe396')
  rect(0, 126, 320, 34, '#261815')
  const bays = 3 + Math.floor(rng() * 3),
    w = 314 / bays
  const condor = slot === 61 || slot === 62 || f.symbol === 'condor'
  const theater = f.symbol === 'hungry' || d === 'theatre'
  const velvet = condor ? '#631515' : theater ? '#202256' : f.symbol === 'roaring' ? '#38132e' : trim
  for (let i = 0; i < bays; i++) {
    const a = i * w + 4
    rect(a, 29, 5, 97, '#1c1416')
    rect(a + 2, 29, 1, 98, '#bc946c')
    const middle = a + w * 0.5
    if (venue) {
      // Blackout drapes and illuminated lobby cards, separate from the
      // neon cases outside. Each lobby takes its color from its owner.
      rect(a, 0, w, 160, velvet)
      for (let k = 0; k < 18; k++) {
        const x = a + (w * k) / 18
        rect(x, 0, w / 18, 160, k % 2 ? '#09070f6a' : '#fed2bb1a')
        rect(x + 1, 0, 1, 160, '#06030550')
      }
      if (condor) {
        // Diamond pattern and embroidered centers on the Condor curtains.
        for (let y = 12; y < 163; y += 16)
          for (let j = 0; j < 8; j++) {
            const x = a + (j * w) / 8 + (y % 32 < 16 ? w / 16 : 0)
            orb(x, y, 2, 4, '#f4bd773a')
            orb(x, y, 4, 2, '#e48c6b4c')
            orb(x, y, 0.6, 0.9, '#ffd794')
          }
        rect(a, 111, w, 8, '#150e19')
        rect(a, 110, w, 1, '#bd7734')
        continue
      }
      if (i % 2 === 0) {
        const cardW = w * 0.67
        const left = middle - cardW / 2
        rect(left - 2, 35, cardW + 4, 75, '#b69660')
        rect(left, 37, cardW, 71, '#1a0b19')
        for (let j = 0; j < 13; j++) {
          const t = (j / 13) * Math.PI * 2
          c.beginPath()
          c.moveTo(middle, 69)
          c.lineTo(middle + Math.sin(t) * cardW * 0.46, 69 + Math.cos(t) * 19)
          c.lineTo(middle + Math.sin(t + 0.17) * cardW * 0.46, 69 + Math.cos(t + 0.17) * 19)
          c.fillStyle = neon + '70'
          c.fill()
        }
        print(middle, 48, '★   ★   ★', ink, cardW * 0.7)
        print(middle, 73, f.title, '#fff9dd', cardW * 0.91, 11)
        print(middle, 97, d === 'theatre' ? 'SHOWTIME' : '21 +', ink, cardW * 0.75, 9)
        for (const x of [left - 1, left + cardW + 1])
          for (let p = 36; p < 109; p += 7) orb(x, p, 1, 1, '#fff692')
      } else {
        rect(a + 4, 22, w - 8, 126, '#0f0812')
        for (let j = 0; j < 7; j++) {
          const color = j % 2 ? '#381028' : base
          rect(a + 4 + j * 1.75, 117 - j * 4, w - 8 - 3.5 * j, 3.9, color)
          rect(a + 4 + j * 1.75, 117 - j * 4, w - 8 - 3.5 * j, 0.65, neon)
        }
        glow(middle, 88, w * 0.61, neon + 'a3')
      }
      continue
    }
    if (d === 'vacant') {
      for (let j = 0; j < 22; j++) rect(a + 4, 30 + j * 4, w - 4, 3, j % 2 ? '#333537' : '#404446')
      continue
    }
    // Tiled hearth with a recessed mouth, peel and individual coals.
    if (d === 'pizza' && i === 1) {
      orb(middle, 79, w * 0.48, 50, '#883b1b')
      for (let j = 0; j < 7; j++) {
        const span = Math.sqrt(1 - (j / 8) ** 2) * w * 0.46
        rect(middle - span, 77 - 6 * j, span * 2, 1, '#edb46d')
      }
      orb(middle, 83, w * 0.38, 34, '#e2b272')
      orb(middle, 83, w * 0.33, 29, '#210e0d')
      for (let j = 0; j < 19; j++) orb(middle + (rng() - 0.5) * w * 0.52, 81, 2, 3 + rng() * 14, '#ff862e')
      glow(middle, 80, 58, '#ff913f')
      rect(a, 88, w, 5, '#e7c8ad')
      continue
    }
    if (d === 'apparel' || d === 'boutique') {
      rect(a + 4, 47, w - 4, 1.8, '#251312')
      for (let j = 0; j < 7; j++) {
        const l = a + 6 + (j * (w - 10)) / 7
        rect(l, 47, 1, 7, '#eac38c')
        orb(l, 56, 6, 3, '#c19662')
        rect(l - 3, 56, w / 8, 24 + rng() * 17, [ink, base, trim, '#bb6634', '#796271'][j % 5])
        rect(l - 3, 57, 2, 29, '#09050978')
      }
    } else if (
      d === 'books' ||
      d === 'market' ||
      d === 'deli' ||
      d === 'bar' ||
      d === 'wine' ||
      d === 'music' ||
      (d === 'cafe' && i === 0)
    ) {
      rect(a + 5, 30, w - 5, 72, '#211318')
      for (let j = 0; j < 3; j++) {
        const bottom = 52 + j * 22
        for (let p = a + 6; p < a + w - 4;) {
          const h = 10 + rng() * 9,
            b = 2 + rng() * 4
          if (d === 'books') {
            rect(
              p,
              bottom - h,
              b,
              h,
              ['#d49b3f', '#c4472b', '#e8e1c2', '#65788d', '#512334'][Math.floor(rng() * 5)],
            )
            rect(p, bottom - h + 2, b, 0.8, '#231911')
          } else {
            const col = ['#85472b', '#5c7645', '#b78343', '#aea473', '#68442d'][Math.floor(rng() * 5)]
            rect(p, bottom - 0.77 * h, b, 0.77 * h, col)
            rect(p + b * 0.29, bottom - h, b * 0.43, h * 0.36, col)
            rect(p, bottom - h * 0.53, b, h * 0.32, ink)
            rect(p, bottom - h * 0.77, 1.1, h * 0.77, '#fffdce55')
          }
          p += b + 1
        }
        rect(a + 4, bottom, w - 3, 3, '#774328')
        rect(a + 4, bottom, w - 3, 1, '#ffcd73')
      }
    } else if (d === 'salon' || d === 'bank' || d === 'office') {
      rect(a + 10, 40, w - 16, 53, trim)
      rect(a + 13, 43, w - 22, 47, '#a2aba8')
      rect(a + 14, 44, w * 0.24, 45, '#d7e7e7')
      rect(a + 8, 90, w - 14, 3, '#261715')
      rect(middle - 9, 77, 18, 14, '#303236')
    } else {
      rect(a + w * 0.14, 38, w * 0.74, 46, trim)
      rect(a + w * 0.14 + 2, 40, w * 0.74 - 4, 42, '#e4bd83')
      rect(a + w * 0.14 + 4, 42, w * 0.74 - 8, 38, i % 2 ? '#472a21' : '#212321')
      if (f.menu && i % 2 === 0) {
        for (const [j, title] of f.menu.entries()) print(middle, 52 + 7 * j, title, '#ffe9bf', w * 0.55, 5)
      } else {
        orb(middle, 58, w * 0.16, 12, i % 2 ? '#ad6b37' : '#9a513e')
        print(middle, 76, f.window || f.title, '#fff1cb', w * 0.56, 7)
      }
      rect(a + 4, 93, w - 4, 14, '#201714')
      rect(a + 6, 94, w - 8, 9, base)
    }
  }
  if (d === 'vacant' || venue) return
  const glass = slot !== 182 && ['deli', 'bakery', 'seafood', 'market', 'produce'].includes(d)
  if (glass) {
    rect(6, 76, 308, 54, '#502f20')
    for (let j = 0; j < 3; j++) {
      const y = 91 + j * 16
      for (let i = 0; i < 19; i++) {
        let a = i * 16 + 12
        if (d === 'seafood') {
          rect(a - 6, y - 6, 17, 6, '#cce5ee')
          orb(a, y - 6, 9, 3, i % 2 ? '#a5b0b7' : '#ff8466')
          orb(a - 5, y - 7, 1, 1, '#0c1117')
        } else if (d === 'bakery') {
          orb(a, y - 4, 7, 5, ['#d18b43', '#853a23', '#efa947'][j])
          rect(a - 6, y - 7, 12, 2, '#ffe9c0')
          if (j < 2) orb(a, y - 9, 2, 2, '#c61930')
        } else {
          for (let k = 0; k < 6; k++)
            orb(
              a + rng() * 11,
              y - 2 - rng() * 7,
              3,
              3,
              ['#6b9827', '#c4421c', '#e2ad30', '#fa7638'][(i + j) % 4],
            )
        }
      }
      rect(6, y, 308, 2, '#dbba84')
    }
    rect(4, 73, 310, 58, '#b5dbe32e')
    for (let i = 0; i < 5; i++) rect(6 + i * 77, 73, 2, 58, '#ebe0b8')
    if (d === 'deli')
      for (let i = 0; i < 14; i++) {
        const a = i * 13 + 12,
          y = 26 + rng() * 16
        rect(a, 10, 1, y, '#ffe6aa')
        orb(a, y + 12, 4.5, 11 + rng() * 6, i % 2 ? '#b83a23' : '#893420')
        for (let j = 0; j < 4; j++) rect(a - 4, y + 7 * j, 8, 1, '#e9cca4')
      }
  } else if (cellar || d === 'cafe' || d === 'pizza' || d === 'chinese' || slot === 182) {
    // Diners behind the tables, lit from the back by the room.
    for (let i = 0; i < 6; i++) {
      if (rng() < 0.37) continue
      const x = 24 + i * 54 + rng() * 9,
        y = 80 + rng() * 11
      const shirt = ['#542623', '#8f5c39', '#253637', '#e0b486', '#392c27'][Math.floor(rng() * 5)]
      orb(x, y + 26, 13, 17, shirt)
      orb(x, y + 10, 4, 8, '#955236')
      orb(x, y, 7.4, 10, '#c58253')
      orb(x - 0.4, y - 5, 8, 6, '#25130f')
      orb(x + (i % 2 ? 5 : -5), y, 3, 8, '#25130f')
      rect(x + (i % 2 ? -5 : 4), y + 2, 1.35, 1.6, '#19121a')
      if (i % 2) orb(x + 6, y - 10, 4, 5, '#281514')
    }
    const bar = d === 'bar' || d === 'cafe' || slot === 70 || slot === 182
    for (let j = 0; j < (bar ? 1 : 4); j++) {
      const a = bar ? 0 : 9 + 78 * j,
        w = bar ? 320 : 61
      rect(a, 106, w, 30, bar ? '#562d1a' : '#e0b89d')
      rect(a, 105, w, 3, bar ? '#a95c35' : '#f5e4ba')
      for (let k = 0; k < (bar ? 8 : 2); k++) {
        let p = a + (bar ? 22 + 40 * k : k * 44 + 6)
        rect(p, 119, 3, 37, '#2c1d17')
        orb(p, 118, 13, 6, slot === 70 || slot === 182 ? '#b9211a' : trim)
        rect(p - 5, 95, 1, 10, '#fbd1a2')
        orb(p - 5, 96, 3, 3, '#ffde8d')
        glow(p - 5, 95, 17, '#ffc35dbb')
      }
    }
  }
  // Pendant pools on the bar. Each frontage gets its own spacing and fittings.
  for (let j = 0; j < bays; j++) {
    const p = (j + 0.5) * w + 6,
      y = 31 + rng() * 20
    rect(p, 0, 1, y, '#180f0d')
    glow(p, y, 48, cellar ? '#ff993dcc' : '#ffefbbad')
    orb(p, y, 7, 6, '#fff5d6')
    if (d === 'chinese') orb(p, y, 9, 12, '#ed3916e0')
    else if (!cool) rect(p - 11, y - 6, 22, 5, trim)
  }
  const fade = c.createLinearGradient(0, 0, 0, 160)
  fade.addColorStop(0, '#090711ac')
  fade.addColorStop(0.5, '#35150703')
  fade.addColorStop(1, '#0b080cad')
  rect(0, 0, 320, 160, fade)
}
