const fonts = {
  script: '50px Yellowtail, cursive',
  serif: 'bold 42px Georgia,serif',
  condensed: '900 51px Barlow Condensed,sans-serif',
  sans: '600 40px Barlow,sans-serif',
  block: '900 47px Barlow,sans-serif',
  italic: 'italic bold 43px Georgia,serif',
  deco: '38px Georgia,serif',
  neon: 'bold 51px Barlow Condensed,sans-serif',
}
function line(c, text, x, y, style, color, w, glow) {
  if (!text) return
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = fonts[style] || style
  c.fillStyle = color
  c.lineJoin = 'round'
  c.shadowBlur = glow ? 6 : 0
  c.shadowColor = glow || 'transparent'
  if (style === 'neon') {
    c.strokeStyle = glow || color
    c.lineWidth = 3
    c.strokeText(text, x, y, w)
    c.lineWidth = 1
    c.strokeStyle = '#fff3d6'
    c.strokeText(text, x, y, w)
  } else c.fillText(text, x, y, w)
  c.shadowBlur = 0
}
function ground(c, w, h, ink) {
  c.fillStyle = ink
  c.fillRect(0, 0, w, h)
}
function rule(c, x, y, w, h, ink) {
  c.strokeStyle = ink
  c.lineWidth = 1.4
  c.strokeRect(x, y, w, h)
}
const red = '#f43121',
  gold = '#ffd276'
export function fascia(c, { front: f, slot }) {
  const { title, style = 'serif', sub, ink, base, neon, trim } = f
  ground(c, 384, 72, f.board || base)
  if (style === 'none') return
  if (slot === 33 || slot === 34) {
    ground(c, 384, 72, '#f8edd4')
    line(c, title, 192, 39, slot === 34 ? 'serif' : '36px Georgia,serif', '#1c1814', 360)
    return
  }
  if (slot === 167) {
    c.beginPath()
    c.ellipse(173, 14, 14, 7, -0.22, 0, 7)
    c.ellipse(211, 14, 14, 7, 0.22, 0, 7)
    c.fillStyle = '#268bb4'
    c.fill()
    c.strokeStyle = '#161826'
    c.lineWidth = 1.9
    c.stroke()
    line(c, 'E Y E   S T U D I O', 192, 38, 'bold 26px Barlow,sans-serif', ink, 333)
    line(c, '藝 鏡 廊', 192, 60, '16px sans-serif', ink, 122)
    return
  }
  if (slot === 173) {
    line(c, 'PANAME', 192, 25, '900 50px Barlow,sans-serif', '#f9f2eb', 321)
    ;['#1b4eef', '#eee8eb', '#ff353a'].forEach((color, i) => {
      c.fillStyle = color
      c.fillRect(34 + i * 105, 48, 105, 4)
    })
    line(c, 'SAN FRANCISCO', 273, 62, 'bold 13px Barlow,sans-serif', ink, 139)
    return
  }
  if (slot === 183) {
    line(c, 'SW', 192, 38, 'bold 52px Georgia,serif', ink, 145)
    return
  }
  if (slot === 63) {
    line(c, 'TAQUERIA', 192, 22, '900 27px Barlow,sans-serif', '#ffac53', 320, red)
    line(c, 'Z', 192, 48, 'italic bold 43px Georgia,serif', '#eeeefe', 150, '#827aff')
    return
  }
  if (slot === 161) {
    line(c, '中 國 來 了', 94, 35, 'bold 25px sans-serif', red, 125)
    line(c, 'CHINA LIVE', 253, 35, 'bold 31px Georgia,serif', ink, 175)
    return
  }
  if (slot === 70) {
    c.beginPath()
    c.ellipse(192, 88, 154, 78, 0, Math.PI, Math.PI * 2)
    c.strokeStyle = gold
    c.lineWidth = 2
    c.stroke()
    line(c, 'T O S C A', 192, 40, 'serif', gold, 244, '#ff7a12')
    return
  }
  if (f.symbol === 'eden') {
    line(c, 'GARDEN of EDEN', 192, 37, 'bold 43px Georgia,serif', '#67fcb4', 343, '#21c988')
    return
  }
  if (f.symbol === 'hungry') {
    line(c, 'HUNGRY i CLUB', 192, 39, 'bold 44px Georgia,serif', '#ffde76', 355, '#ffb637')
    return
  }
  if (f.symbol === 'bigal') {
    line(c, 'AN  ADULT  BOOK  STORE', 192, 38, '900 39px Barlow,sans-serif', '#ffe495', 350, '#ffbe55')
    return
  }
  if (f.symbol === 'roaring') {
    line(c, 'ROARING 20’s', 192, 37, 'bold 46px Barlow Condensed,sans-serif', '#ff5832', 347, '#ff3716')
    return
  }
  if (style === 'serif' || style === 'italic' || style === 'deco') {
    rule(c, 6, 5, 372, 62, ink)
    if (style === 'deco') rule(c, 10, 9, 364, 54, ink)
  }
  c.letterSpacing = style === 'deco' ? '5px' : style === 'block' ? '1px' : '0px'
  c.save()
  c.translate(192, sub ? 28 : 36)
  if (sub) c.scale(1, 0.77)
  c.shadowOffsetY = 1.7
  c.shadowColor = trim
  line(c, title, 0, 0, style, ink, style === 'script' ? 321 : 354, f.lit ? neon || ink : null)
  c.restore()
  if (sub) {
    c.letterSpacing = '2px'
    line(c, sub, 192, 54, 'bold 14px Barlow Condensed,sans-serif', ink, 344)
  }
}

export function transfer(c, { front: f }) {
  const tone = f.glassInk || '#ffeacc'
  if (f.detail === 'roundel') {
    c.beginPath()
    c.ellipse(90, 32, 78, 27, 0, 0, Math.PI * 2)
    c.strokeStyle = tone
    c.lineWidth = 1.6
    c.stroke()
  }
  const n = f.address?.match(/^\d+[A-Za-z]?/)?.[0]
  const title = f.window || f.title
  line(
    c,
    title,
    90,
    n ? 24 : 32,
    f.style === 'script' ? '29px Yellowtail,cursive' : 'bold 21px Georgia,serif',
    tone,
    136,
  )
  if (n) line(c, '— ' + n + ' —', 90, 45, 'bold 13px Georgia,serif', tone, 96)
}

export function hem(c, { front: f }) {
  line(
    c,
    f.valance,
    112,
    19,
    f.style === 'script' ? '32px Yellowtail,cursive' : 'bold 26px Barlow Condensed,sans-serif',
    f.hemInk || f.ink,
    209,
  )
}

export function menu(c, { front: f }) {
  ground(c, 128, 152, '#1c2423')
  rule(c, 5, 5, 118, 142, '#dabb85')
  line(c, f.title, 64, 24, '22px Yellowtail,cursive', '#ffcb85', 105)
  line(c, '◆', 64, 40, '10px Georgia', gold, 30)
  const list = f.menu || [f.window, f.sub, f.valance].filter(Boolean)
  for (const [i, t] of list.entries())
    line(c, t, 64, 56 + 18 * i, 'italic 15px Georgia,serif', '#fff0d6', 108)
  line(c, f.address || 'NORTH BEACH', 64, 132, 'bold 11px Barlow Condensed,sans-serif', gold, 104)
}

// Blade faces use a transparent margin. Neon outlines, bulbs and clips are
// separate from the steel case, including the two-sided signs on Broadway.
export function blade(c, site) {
  const { front: f, slot, b } = site
  const { neon = gold, ink, trim } = f
  const text = f.blade
  const sign = f.symbol
  const dark = f.case || '#181521'
  const tall = site.shape === 'tower'
  const center = 56
  c.save()
  ground(c, 112, 320, dark)
  if (!tall) {
    c.scale(1, site.shape === 'panel' ? 3.9 : 2.95)
    const h = 320 / (site.shape === 'panel' ? 3.9 : 2.95)
    ground(c, 112, h, f.case || f.base)
    rule(c, 4, 4, 104, h - 8, ink)
    if (slot === 53) {
      line(c, 'STELLA', 56, 27, 'bold 25px Barlow Condensed,sans-serif', '#fff7ec', 89, '#61bfff')
      line(c, 'PASTRY', 56, 55, 'bold 25px Barlow Condensed,sans-serif', '#fff7ec', 89, '#61bfff')
    } else if (slot === 96) {
      c.strokeStyle = '#eb2037'
      c.lineWidth = 2
      c.strokeRect(8, 8, 96, h - 16)
      line(c, 'TONY’S', 56, 33, '900 33px Barlow Condensed,sans-serif', '#fff4e9', 84, red)
      line(c, 'PIZZA NAPOLETANA', 56, 56, 'bold 10px Barlow Condensed,sans-serif', '#fff4e9', 84)
    } else if (slot === 181) {
      line(c, 'VESUVIO', 56, 21, '900 23px Barlow Condensed,sans-serif', '#ffb236', 92, red)
      line(c, 'CAFE', 56, 37, 'bold 13px Georgia,serif', '#ffe589', 72, red)
      c.beginPath()
      c.moveTo(29, 50)
      c.lineTo(80, 50)
      c.lineTo(55, 69)
      c.closePath()
      c.moveTo(55, 69)
      c.lineTo(55, 80)
      c.moveTo(45, 80)
      c.lineTo(65, 80)
      c.shadowBlur = 4
      c.shadowColor = '#1e99f0'
      c.lineWidth = 2
      c.strokeStyle = '#66e0fc'
      c.stroke()
      line(c, 'COCKTAILS', 56, 92, 'bold 14px Barlow Condensed,sans-serif', '#ffeb86', 85, red)
    } else if (slot === 182) {
      ground(c, 112, h, '#ffe7b1')
      line(c, 'Sam’s', 23, 26, '22px Yellowtail,cursive', '#251e27', 34)
      line(c, 'PIZZA', 73, 26, 'bold 23px Georgia,serif', '#27213e', 60)
      line(c, 'HAMBURGERS', 56, 55, 'bold 21px Barlow Condensed,sans-serif', '#211c32', 99)
      rule(c, 3, 3, 106, h - 6, '#731918')
    } else if (slot === 65 || slot === 90) {
      line(c, text, 56, h * 0.5, '42px Yellowtail,cursive', ink, 89, slot === 90 ? '#f3a444' : null)
    } else if (slot === 153) {
      line(c, 'CAFFÈ TRIESTE', 56, 20, 'bold 13px Georgia', red, 98)
      c.fillStyle = '#fde4ac'
      c.fillRect(30, 40, 52, 25)
      c.fillRect(27, 37, 58, 5)
      c.fillRect(28, 70, 56, 5)
      c.fillStyle = trim
      for (let x = 35; x < 80; x += 13) c.fillRect(x, 45, 8, 13)
      line(c, 'ESPRESSO', 56, 89, 'bold 11px Georgia', '#fff4d9', 69)
    } else if (slot === 121) {
      c.translate(56, h * 0.38)
      c.fillStyle = gold
      for (let j = 0; j < 8; j++) {
        c.rotate(Math.PI / 4)
        c.beginPath()
        c.moveTo(-4, 0)
        c.lineTo(0, j % 2 ? 28 : 16)
        c.lineTo(4, 0)
        c.fill()
      }
      line(c, text, 0, h * 0.36, 'bold 16px Georgia', gold, 93)
    } else if (b.id === 112244) {
      line(c, 'COLUMBUS', 56, 30, 'bold 21px Barlow Condensed,sans-serif', '#4cdb78', 97, '#00ad33')
      line(c, 'CAFE', 56, 56, 'bold 24px Barlow Condensed,sans-serif', '#ff8062', 96, red)
    } else {
      line(c, text, 56, h / 2, 'bold 35px Barlow Condensed,sans-serif', ink, 96, f.lit ? neon : null)
    }
    c.restore()
    return
  }
  const pen = (color, r) => {
    c.strokeStyle = color
    c.lineWidth = r
    c.stroke()
  }
  c.beginPath()
  c.roundRect(6, 5, 100, 310, sign === 'roaring' ? 49 : 7)
  pen(neon, 2)
  let top = 13,
    bottom = 305
  let label = text
  if (sign === 'bigal') {
    ground(c, 112, 320, '#151319')
    c.fillStyle = '#f5dfb8'
    c.fillRect(8, 7, 96, 170)
    // Painted suit, tie and fedora. One hand points down at the lettering.
    c.fillStyle = '#171927'
    c.beginPath()
    c.moveTo(42, 63)
    c.lineTo(71, 59)
    c.lineTo(90, 117)
    c.lineTo(76, 120)
    c.lineTo(79, 177)
    c.lineTo(31, 177)
    c.lineTo(38, 109)
    c.lineTo(19, 97)
    c.closePath()
    c.fill()
    c.fillStyle = '#cc9662'
    c.beginPath()
    c.ellipse(55, 47, 14, 19, 0, 0, 7)
    c.fill()
    c.fillStyle = '#19171b'
    c.fillRect(28, 31, 56, 7)
    c.fillRect(37, 15, 36, 17)
    c.fillStyle = '#f6e5c7'
    c.fillRect(41, 25, 29, 4)
    c.fillRect(48, 66, 13, 21)
    c.fillStyle = red
    c.fillRect(52, 68, 6, 24)
    line(c, 'BIG', 56, 203, 'block', '#ff7937', 89, red)
    line(c, 'AL’S', 56, 252, 'block', '#ff7937', 90, red)
    line(c, 'ADULT BOOKS', 56, 296, 'bold 15px Georgia', gold, 96)
    c.restore()
    return
  }
  if (sign === 'hungry') {
    line(c, 'HUNGRY', 56, 34, 'bold 24px Georgia', gold, 95, '#ff6919')
    line(c, 'i CLUB', 56, 64, 'bold 27px Georgia', gold, 91, '#ff6919')
    // Marquee star, high heel and trails of neon against black enamel.
    for (let j = 0; j < 2; j++) {
      c.shadowBlur = 9
      c.shadowColor = '#ff176c'
      c.beginPath()
      c.moveTo(22, 150)
      c.bezierCurveTo(48, 137, 58, 75, 80, 96)
      c.lineTo(89, 149)
      c.lineTo(84, 149)
      c.lineTo(73, 115)
      c.bezierCurveTo(55, 168, 44, 182, 16, 164)
      c.closePath()
      pen(j ? '#fffbde' : '#ff3286', j ? 2 : 7)
      c.beginPath()
      c.moveTo(27, 205)
      c.bezierCurveTo(121, 138, 99, 240, 46, 246)
      c.bezierCurveTo(18, 249, 15, 218, 47, 214)
      pen(j ? '#ffeea6' : '#e41932', j ? 2 : 6)
    }
    c.shadowBlur = 0
    line(c, 'TOPLESS', 56, 273, '900 18px Barlow,sans-serif', '#fff1ca', 96, '#437cff')
    line(c, 'ENTERTAINMENT', 56, 294, 'bold 12px Barlow Condensed,sans-serif', '#bedaff', 93, '#436cff')
    c.restore()
    return
  }
  if (sign === 'eden') {
    c.lineCap = 'round'
    for (let j = 0; j < 2; j++) {
      c.beginPath()
      c.moveTo(51, 307)
      c.bezierCurveTo(106, 213, 18, 220, 49, 133)
      c.bezierCurveTo(-41, 186, 70, 249, 92, 166)
      c.bezierCurveTo(105, 82, 7, 105, 40, 156)
      pen(j ? '#a0ff81' : '#009d53', j ? 4 : 13)
      c.beginPath()
      c.moveTo(57, 49)
      c.bezierCurveTo(-17, -5, 12, 159, 54, 122)
      c.bezierCurveTo(85, 159, 129, 9, 57, 49)
      c.fillStyle = '#b31022'
      c.fill()
      pen(j ? '#ffdfb1' : '#ff1242', j ? 2 : 7)
    }
    c.fillStyle = '#45cd50'
    c.beginPath()
    c.ellipse(68, 23, 20, 9, -0.63, 0, 6.3)
    c.fill()
    line(c, 'EDEN', 56, 84, 'bold 26px Georgia', '#ffecae', 73)
    c.restore()
    return
  }
  if (slot === 24) {
    // Chef's toque, moustache, checked scarf, and a copper pan.
    c.fillStyle = '#eebb76'
    c.beginPath()
    c.ellipse(50, 40, 16, 16, 0, 0, 7)
    c.fill()
    c.fillStyle = gold
    for (let x = 35; x <= 65; x += 15) {
      c.beginPath()
      c.arc(x, 20, 12, 0, 7)
      c.fill()
    }
    c.fillRect(34, 19, 32, 13)
    c.fillStyle = red
    c.fillRect(42, 53, 23, 6)
    c.fillStyle = gold
    c.fillRect(35, 59, 29, 12)
    line(c, '⌁', 50, 44, 'bold 24px Georgia', '#121318', 29)
    c.fillStyle = '#d87735'
    c.fillRect(62, 63, 32, 5)
    c.fillRect(68, 68, 21, 4)
    top = 75
  }
  if (slot === 67) {
    ground(c, 112, 320, '#202728')
    c.fillStyle = '#a7752f'
    c.fillRect(42, 15, 28, 70)
    c.fillRect(23, 82, 66, 218)
    c.beginPath()
    c.ellipse(56, 89, 33, 22, 0, 0, 7)
    c.fill()
    c.fillStyle = '#ecd9a2'
    c.fillRect(28, 117, 56, 127)
    c.fillStyle = '#49301d'
    c.fillRect(38, 16, 36, 18)
    line(c, 'THE', 56, 139, 'bold 16px Georgia', '#362113', 43)
    line(c, 'DEVIL’S', 56, 163, 'bold 18px Georgia', '#362113', 48)
    line(c, 'ACRE', 56, 188, 'bold 17px Georgia', '#362113', 44)
    line(c, '◆', 56, 220, '21px Georgia', '#b23126', 33)
    c.restore()
    return
  }
  if (sign === 'condor') {
    rule(c, 12, 10, 88, 300, '#3a6afd')
    line(c, '♥', 56, 28, 'bold 32px Georgia', '#ff5574', 60, red)
    line(c, 'CLUB', 56, 295, 'bold 21px Barlow,sans-serif', '#ff4385', 85, red)
    top = 50
    bottom = 277
  } else if (sign === 'roaring') {
    c.beginPath()
    c.roundRect(12, 12, 88, 296, 41)
    pen('#80adff', 2)
    top = 26
    bottom = 236
    label = 'ROARING'
    line(c, '20’s', 56, 257, 'block', '#fff0bf', 85, red)
    line(c, 'CLUB', 56, 289, 'bold 18px Georgia', red, 68, red)
  } else if (slot === 120) {
    line(c, 'Little', 56, 25, '36px Yellowtail,cursive', '#ffe8ce', 91, red)
    line(c, 'Choice', 56, 262, '26px Yellowtail,cursive', '#ffe8ce', 91)
    line(c, 'MEATS', 56, 289, 'block', '#ffe0be', 95, red)
    top = 49
    bottom = 235
  } else if (b.id === 34483) label = 'GINO&CARLO'
  const letters = [...label.replaceAll(' ', '')]
  const size = (bottom - top) / letters.length
  for (const [i, t] of letters.entries()) {
    const y = top + (i + 0.54) * size,
      sz = Math.min(79, Math.round(size * 1.1))
    c.save()
    c.translate(center, y)
    c.scale(Math.min(1.85, 74 / sz), 1)
    const glow = sign === 'roaring' || b.id === 34483 ? '#ff3027' : neon
    line(
      c,
      t,
      0,
      0,
      '900 ' + sz + 'px Barlow Condensed,sans-serif',
      f.bladeInk || ink,
      73,
      f.lit || sign ? glow : null,
    )
    c.restore()
  }
  c.restore()
}

// Painted advertisement on the side of Liguria Bakery. A glazed oven with
// iron stays, the counterweight and a flue below the arched lettering.
export function oven(c) {
  ground(c, 720, 380, '#ba8255')
  for (let j = 0; j < 36; j++)
    for (let i = -1; i < 23; i++) {
      c.fillStyle = ['#e5b47a', '#e0ad77', '#e1b27f', '#ecbc8d'][(j * i + 3 * i + j) & 3]
      c.fillRect(i * 33 + (j % 2) * 16.5, j * 11, 32, 10.3)
    }
  const heading = 'LIGURIA BAKERY'
  for (const [i, ch] of [...heading].entries()) {
    const t = (i - 6.5) * 0.063
    c.save()
    c.translate(360 + Math.sin(t) * 458, 523 - Math.cos(t) * 458)
    c.rotate(t)
    line(c, ch, 0, 0, 'bold 36px Georgia,serif', '#442127', 31)
    c.restore()
  }
  line(c, 'SORACCO & CO.', 360, 108, 'bold 16px Georgia,serif', '#713721', 260)
  line(c, 'FOCACCIA OUR SPECIALTY', 360, 137, 'bold 19px Georgia,serif', '#482816', 312)
  line(c, 'EST. 1911', 360, 157, '13px Georgia,serif', '#6b3531', 116)
  for (const [x, y, w, h] of [
    [263, 179, 187, 36],
    [208, 210, 300, 112],
    [117, 206, 19, 130],
    [551, 196, 19, 140],
    [101, 224, 512, 8],
    [238, 245, 239, 68],
  ]) {
    c.fillStyle = '#7c8787'
    c.fillRect(x, y, w, h)
    rule(c, x + 3, y + 3, w - 6, h - 6, '#415359')
    for (let j = 0; j < (w * h) / 91; j++) {
      c.fillStyle = j % 2 ? '#d3e5d84c' : '#32334050'
      c.fillRect(x + ((j * 47) % w), y + ((j * 53) % h), 6, 4)
    }
  }
  for (const r of [84, 67, 49]) {
    c.beginPath()
    c.ellipse(358, 297, r, r * 0.54, 0, Math.PI, Math.PI * 2)
    c.fillStyle = r === 84 ? '#383d45' : r === 67 ? '#b3b2a1' : '#e7cfaa'
    c.fill()
  }
  c.fillStyle = '#453f40'
  c.fillRect(276, 296, 171, 7)
  c.beginPath()
  c.moveTo(570, 311)
  c.bezierCurveTo(611, 341, 633, 337, 630, 303)
  c.lineTo(624, 166)
  c.lineWidth = 3
  c.strokeStyle = '#5f5f64'
  c.stroke()
}
