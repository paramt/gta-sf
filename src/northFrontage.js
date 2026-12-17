// Dimensions are metres. U follows the shop from left to right, V projects
// out towards the kerb. All pieces share the district's batched material.
import { clamp } from './city.js'

const brass = '#ba8b43',
  steel = '#949c9a',
  black = '#191a20',
  milk = '#fff3c3'
const white = 0xffffff

export function frontage({ site, half, top, land, box, quad, card, rod }) {
  const { front: f, slot, width, setback, room, columns, door, bay } = site
  const { base, trim, ink, cloth, neon, material, detail, awning } = f
  const joe = slot === 90,
    tony = slot === 96
  const saloon = site.b.id === 100839
  const condor = site.b.id === 3161 && (slot === 61 || slot === 62 || f.symbol === 'condor')
  const club = f.display === 'club'
  const lights = detail === 'bulbs' || condor
  const marquee = awning === 'marquee'
  const visor = awning === 'visor'
  const spread =
    awning === 'none' || !awning
      ? 0
      : clamp(setback - 0.21, 0.72, site.corner ? 1.05 : marquee ? 2.28 : visor ? 1.14 : 1.82)
  const noSign = f.style === 'none'
  const signH = noSign ? 0.15 : marquee ? 0.72 : slot === 161 ? 0.88 : f.sub ? 0.78 : 0.6
  const rail = top - signH - 0.16
  const foot = Math.min(-0.53, land(-half, 0.18) - 0.12, land(half, 0.18) - 0.12)
  const metal = material === 'metal' ? steel : brass
  const sill = clamp(f.sill ?? (material === 'metal' ? 0.21 : club ? 0.87 : 0.49), 0.08, 1.18)
  // Extend into the footprint to close the seam at the ends of bowed walls.
  box(0, (foot + top) * 0.5, -0.78, width - 0.005, top - foot, 1.7, trim)
  box(0, (foot + sill) * 0.5, 0.09, half * 2, sill - foot, 0.045, base)
  const lamp = (u, h, v) => {
    rod([u, h + 0.42, 0.17], [u, h + 0.5, v], 0.026, black)
    rod([u, h + 0.5, v], [u, h + 0.32, v], 0.024, black)
    rod([u, h + 0.21, v], [u, h + 0.34, v], 0.176, base, 0, 8, 0.061)
    rod([u, h + 0.14, v], [u, h + 0.21, v], 0.045, milk, 3, 8, 0.127)
  }
  const bulbs = (left, right, h, v, pitch = 0.23) => {
    const count = Math.max(2, Math.round((right - left) / pitch))
    for (let j = 0; j <= count; j++) card(left + ((right - left) * j) / count, h, v, 0.061, 0.061, milk, 3)
  }
  const arch = (u, w, h, v) => {
    const radius = Math.min(w * 0.5, 0.83)
    const point = (a, r = 1) => [u + Math.cos(a) * w * 0.5 * r, h + Math.sin(a) * radius * r, v]
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * i) / 14,
        b = (Math.PI * (i + 1)) / 14
      const p = point(a),
        q = point(b)
      quad(q, p, [p[0], h + radius + 0.021, v], [q[0], h + radius + 0.021, v], base)
      rod(q, p, 0.048, condor ? '#ecc690' : trim)
      if (lights) card(p[0], p[1], v + 0.054, 0.075, 0.075, milk, 3)
    }
    box(u, h + radius - 0.01, v + 0.05, 0.18, 0.161, 0.08, lights ? milk : metal)
  }
  for (let i = 0; i < columns; i++) {
    const entry = i === door,
      u = -half + 0.11 + (i + 0.5) * bay
    const threshold = entry ? clamp(land(u, 0.35), -0.54, 0.56) : 0
    const low = entry ? threshold + 0.16 : sill,
      high = rail - 0.045
    // The façade on Filbert is mostly masonry, with the small glass
    // bakery front at the west end and the oven mural on the right.
    if (slot === 78 && i >= 2 && i <= 5) continue
    const w = bay - (condor ? 0.32 : f.arch ? 0.185 : 0.105)
    const v = entry ? 0.147 : 0.269
    const t = high - low,
      h = (high + low) / 2
    const transom = clamp(2.25 + threshold, high - 0.63, high - 0.26)
    if (!entry) {
      box(u, (sill + foot) / 2, 0.162, w, sill - foot, 0.16, material === 'brick' ? '#9f4f38' : base)
      if (material === 'tile' || material === 'brick' || detail === 'mosaic') {
        const brick = material === 'brick',
          size = slot === 64 ? 0.185 : brick ? 0.128 : 0.165
        const cols = Math.round(w / (brick ? 0.28 : size))
        for (let j = 0; j < Math.ceil((sill - Math.min(land(u, 0.31), 0)) / size); j++) {
          const mid = sill - size * (j + 0.5)
          for (let k = 0; k < cols; k++) {
            const a = (w / cols) * (k + (brick && j % 2 ? 0.5 : 0))
            const tileW = Math.min(w / cols, w - a) - 0.009
            const tone =
              slot === 64
                ? (j + k) % 2
                  ? '#f9efdc'
                  : '#1e1b1e'
                : brick
                  ? ['#95422c', '#af5e3c', '#a95336'][(k + 3 * j + i * j) % 3]
                  : (j + k) % 2
                    ? trim
                    : ink
            card(u - w * 0.5 + a + tileW * 0.5, mid, 0.247, tileW, size - 0.009, tone)
          }
        }
      } else if (material === 'wood' || material === 'panel') {
        card(u, sill * 0.48, 0.25, w - 0.12, sill * 0.79, trim)
        card(u, sill * 0.48, 0.255, w - 0.18, sill * 0.79 - 0.056, base)
        if (material === 'wood')
          for (let a = 0.14; a < w - 0.11; a += 0.114)
            card(u + a - w / 2, sill * 0.48, 0.26, 0.009, sill * 0.71, trim)
      } else if (material === 'stone') {
        for (let j = 0.22; j < sill; j += 0.235) card(u, j, 0.248, w, 0.015, trim)
        card(u - 0.09, sill * 0.5, 0.25, 0.014, sill, trim)
      }
      box(u, sill - 0.036, 0.226, w + 0.085, 0.079, 0.25, material === 'stone' ? ink : trim)
    } else {
      box(u, threshold - 0.047, 0.265, w, 0.099, 0.44, metal)
      box(u, threshold + 0.086, v, w, 0.153, 0.084, trim)
      const left = u - w / 2,
        right = u + w / 2
      for (const k of [-1, 1]) {
        const x = k < 0 ? left : right
        box(x, h - 0.057, 0.205, 0.064, t + 0.145, 0.209, base)
        box(x - k * 0.096, threshold + 1.04, 0.195, 0.026, 0.57, 0.072, metal)
      }
      if (w > 1.54) {
        box(u, h, v + 0.027, 0.064, t, 0.084, base)
        for (const k of [-1, 1]) box(u + k * 0.098, threshold + 1.02, 0.204, 0.029, 0.47, 0.082, metal)
      }
    }
    // Share one panorama across the entire wall, keeping uprights stationary.
    const group = Math.ceil(columns / Math.ceil(width / 12))
    const panes = Math.min(group, columns - Math.floor(i / group) * group)
    const left = (i % group) / panes
    card(u, h, v, w, t, white, room, [left, entry ? 0.98 : 0.88, left + 1 / panes, 0.036])
    if (slot === 139 && i > 0) {
      const center = entry ? high - 0.41 : h + 0.04
      const radius = Math.min(0.354, w * 0.32)
      if (!entry) card(u, h, v + 0.027, w, t, base)
      for (let j = 0; j < 22; j++) {
        const pt = (j) => [
          u + Math.cos((j * Math.PI) / 11) * radius,
          center + Math.sin((j * Math.PI) / 11) * radius,
          0.337,
        ]
        quad([u, center, 0.337], pt(j), pt(j + 1), [u, center, 0.337], trim)
        rod(pt(j), pt(j + 1), 0.042, metal)
      }
    }
    if (condor && !entry) {
      for (const y of [sill + 0.067, sill + 0.26]) box(u, y, v + 0.092, w, 0.037, 0.062, black)
      for (let x = 0.05; x < w; x += 0.128) {
        const at = u + x - w * 0.5
        card(at, sill + 0.16, v + 0.085, 0.026, 0.34, black)
        rod([at, sill + 0.292, v + 0.084], [at, sill + 0.377, v + 0.084], 0.044, black, 0, 4, 0.005)
      }
    }
    if (slot === 59 && entry) {
      box(u, threshold + 0.56, v + 0.047, w - 0.12, 0.76, 0.061, '#faae18')
      card(u, threshold + 0.56, v + 0.082, w - 0.224, 0.597, '#d48212')
    }
    if (saloon && !entry) {
      box(u, 0.58, 0.33, w, 1.224, 0.121, '#6c7773')
      const horizontal = site.slot === '100839/-81/0'
      const span = horizontal ? w * 0.933 : w * 0.888
      if ((horizontal && i === 1) || (!horizontal && i === 2)) {
        box(u, 1.79, 0.34, span + 0.06, 0.634, 0.114, '#353d3e')
        for (const y of [1.495, 2.082]) box(u, y, 0.407, span, 0.052, 0.03, '#ffbf26')
        card(u, 1.75, 0.411, span, 0.678, white, 4, site.windowUv)
      }
    }
    if (slot === 176) {
      const top = rail - 0.05
      for (let k = 0; k < 16; k++) {
        const x = (j) => u + w * (j / 16 - 0.5)
        const pt = (j) => [x(j), top - 0.964 * Math.sin((j * Math.PI) / 16), 0.414]
        quad(pt(k), pt(k + 1), [x(k + 1), top, 0.414], [x(k), top, 0.414], '#e1dac8')
        rod(pt(k), pt(k + 1), 0.024, '#a48148')
      }
    }
    if (!f.arch) {
      box(u, transom, v + 0.008, w, 0.053, 0.067, base)
      if (high - transom > 0.34) {
        const panes = clamp(Math.round(w / 0.55), 2, 8)
        for (let j = 1; j < panes; j++)
          card(u + (j / panes - 0.5) * w, (transom + high) / 2, v + 0.013, 0.028, high - transom, trim)
      }
    } else arch(u, w, high - Math.min(w * 0.5, 0.83), 0.31)
    if (!entry && (detail === 'grille' || detail === 'shutters')) {
      if (detail === 'grille') {
        for (let j = 0.09; j < w; j += 0.14) card(u - w / 2 + j, h, 0.31, 0.024, t, trim)
        for (let j = 0.2; j < t; j += 0.36) card(u, low + j, 0.312, w, 0.018, trim)
      } else {
        for (let j = 0.06; j < t; j += 0.111) card(u, low + j, 0.309, w, 0.085, base)
      }
    }
    if (site.windowUv && !saloon && i === (door === 0 ? columns - 1 : 0)) {
      const k = Math.min(w * 0.93, 1.75)
      card(u, Math.max(1.42, sill + 0.27), 0.326, k, k * 0.356, white, f.lit ? 5 : 4, site.windowUv)
    }
    if (site.menuUv && i === (door === columns - 1 ? columns - 2 : columns - 1) && !entry) {
      box(u, 1.36, 0.323, 0.451, 0.575, 0.05, metal)
      card(u, 1.36, 0.352, 0.403, 0.528, white, 1, site.menuUv)
    }
    if (i > 0) {
      const x = u - bay / 2
      box(x, (foot + rail) / 2, 0.178, f.arch ? 0.185 : 0.104, rail - foot, 0.327, trim)
      if (condor) {
        box(x, rail / 2, 0.19, 0.31, rail, 0.34, base)
        for (let y = 0.095; y < rail; y += 0.118) card(x, y, 0.363, 0.303, 0.012, '#e2ab84')
        if (i === 2 && slot === 61) {
          box(x, 1.39, 0.376, 0.29, 0.36, 0.05, '#68523e')
          card(x, 1.39, 0.405, 0.253, 0.317, '#26252a')
          for (let y = 1.34; y < 1.45; y += 0.036) card(x, y, 0.409, 0.196, 0.007, '#b4a480')
        }
      } else if (f.arch) {
        box(x, rail - 0.73, 0.258, 0.238, 0.165, 0.29, ink)
        box(x, 0.21, 0.239, 0.263, 0.53, 0.294, base)
      }
    }
  }
  for (const k of [-1, 1]) {
    const x = k * (half - 0.073)
    box(x, (foot + rail) / 2, 0.113, 0.189, rail - foot, 0.51, base)
    card(x, rail / 2, 0.372, 0.063, rail - 0.29, trim)
    box(x, rail - 0.11, 0.205, 0.243, 0.173, 0.453, trim)
    if (detail === 'lamps' || club) lamp(k * (half - 0.26), Math.min(2.26, rail - 0.48), 0.646)
  }
  if (slot === 78) {
    const x = -half + 0.11 + 4 * bay
    box(x, (top + foot) / 2, 0.205, bay * 4 + 0.102, top - foot, 0.338, '#d9a569')
    card(x, top * 0.49, 0.388, bay * 4, top + 0.124, white, 1, site.muralUv)
    for (let j = 0; j < 5; j++) box(x + j * bay - bay * 2, 0.097, 0.269, 0.104, 0.211, 0.234, trim)
  }
  // Modillions, carved mouldings, sheet metal flashing and light boxes.
  box(0, top - 0.052, 0.192, width, 0.112, 0.543, trim)
  box(0, top - 0.127, 0.183, half * 2, 0.053, 0.406, base)
  if (condor || f.style === 'deco' || f.material === 'stone') {
    for (let x = -half + 0.095; x < half; x += 0.285) box(x, top - 0.183, 0.343, 0.122, 0.122, 0.154, ink)
    box(0, top + 0.06, 0.212, width, 0.104, 0.605, base)
  }
  const sy = rail + signH * 0.5
  const edge = joe ? 0.35 : marquee ? spread : 0.349
  box(0, sy, edge * 0.5, half * 2, signH, edge, base)
  if (!noSign && !joe) {
    const w = Math.min(half * 2 - 0.074, f.symbol || f.sub ? 10.3 : f.title.length * 0.52 + 1.76)
    card(0, sy, edge + 0.014, w, signH - 0.042, white, f.lit ? 2 : 1, site.signUv)
  }
  box(0, rail, edge * 0.5, half * 2, 0.075, edge + 0.055, trim)
  if ((lights || marquee) && !joe) {
    for (const h of [rail + 0.044, rail + signH - 0.035]) {
      card(0, h, edge + 0.025, half * 2, 0.047, black)
      bulbs(-half + 0.055, half - 0.055, h, edge + 0.037)
    }
  }
  // Rounded entrance with the lettering following the sweep of the canopy.
  if (joe || tony) {
    const x = -half + (joe ? 1.57 : 1.24)
    const radius = joe ? 2.066 : 1.59
    const topY = joe ? top + 0.206 : rail - 0.144
    const bottom = topY - (joe ? 1.011 : 0.303)
    const point = (i, y, r = radius) => [
      x - Math.cos((i * Math.PI) / 22) * r,
      y,
      0.17 + Math.sin((i * Math.PI) / 22) * r,
    ]
    const [left, low, right, high] = site.signUv
    const uv = (i) => left + ((right - left) * (i - 1)) / 20
    for (let i = 0; i < 22; i++) {
      const face = joe && i >= 1 && i < 21
      quad(
        point(i, bottom),
        point(i + 1, bottom),
        point(i + 1, topY),
        point(i, topY),
        face ? white : joe ? black : cloth,
        face ? 2 : 0,
        face ? [uv(i), low, uv(i + 1), high] : undefined,
      )
      for (const y of [bottom, topY]) {
        const center = [x, y, 0.17]
        quad(point(i, y), point(i + 1, y), center, center, joe ? black : cloth)
        rod(point(i, y), point(i + 1, y), 0.043, joe ? '#ff8926' : trim, joe ? 3 : 0)
      }
      if (i % 2 === 0)
        rod(point(i, bottom - 0.012, 0.095), point(i, bottom - 0.012, radius), 0.025, joe ? brass : ink)
      if (i % 2)
        rod(
          point(i, bottom - 0.032, radius * 0.78),
          point(i, bottom + 0.014, radius * 0.78),
          0.057,
          milk,
          3,
          6,
        )
    }
    if (joe) {
      for (const k of [-1, 1]) {
        const a = x + k * 1.196
        rod([a, land(a, 1.008), 1.008], [a, bottom, 1.008], 0.084, brass, 0, 10)
        box(a, 1.22, 1.097, 0.472, 0.613, 0.121, black)
        card(a, 1.22, 1.164, 0.428, 0.565, white, 1, site.menuUv)
      }
    }
  }
  if (marquee) {
    for (let i = 0.48; i < edge; i += 0.36) {
      box(0, rail - 0.051, i, half * 2 - 0.21, 0.043, 0.044, i < 0.84 ? neon : milk, 3, true)
    }
    for (const k of [-1, 1]) {
      const x = k * (half + 0.006)
      for (const h of [rail + 0.105, rail + signH - 0.096])
        box(x, h, edge * 0.5, 0.037, 0.032, edge, neon, 3, true)
      rod([x, top + 0.62, 0.12], [x, top - 0.097, edge - 0.15], 0.021, black)
    }
  }
  if (spread && !marquee) {
    // A quarter cylinder of fabric with stitched gores. The Broadway
    // corner has one short striped awning on each arcade opening.
    const groups = condor ? columns : 1
    const span = (2 * half) / groups
    const pieces = f.stripe ? Math.max(7, Math.round(span / 0.24)) : 1
    const bent = awning === 'barrel' || condor
    const steps = bent ? 7 : 1
    const rise = visor ? 0.088 : Math.min(Math.max(rail - 2.381, 0.184), bent ? 0.702 : 0.457)
    const bottom = rail - rise
    const point = (x, k) => {
      const a = (Math.PI * 0.5 * k) / steps
      return [
        x,
        rail - 0.013 - rise * (bent ? 1 - Math.cos(a) : k),
        0.316 + (spread - 0.316) * (bent ? Math.sin(a) : k),
      ]
    }
    for (let g = 0; g < groups; g++) {
      const mid = -half + (g + 0.5) * span
      const a = mid - span * 0.5 + 0.04,
        b = mid + span * 0.5 - 0.04
      for (let j = 0; j < pieces; j++) {
        const tone = j % 2 ? f.stripe : cloth
        const left = a + ((b - a) * j) / pieces,
          right = a + ((b - a) * (j + 1)) / pieces
        for (let k = 0; k < steps; k++)
          quad(point(left, k + 1), point(right, k + 1), point(right, k), point(left, k), tone)
        if (!f.valance) card((left + right) / 2, bottom - 0.091, spread, right - left, 0.188, tone)
      }
      for (const x of [a, b]) {
        for (let k = 0; k < steps; k++) {
          const p = point(x, k),
            q = point(x, k + 1)
          quad([x, bottom - 0.087, p[2]], [x, bottom - 0.087, q[2]], q, p, cloth)
        }
        rod([x, bottom - 0.355, 0.27], [x, bottom - 0.017, spread], 0.02, black)
      }
      if (f.valance) {
        box(mid, bottom - 0.126, spread - 0.036, b - a, 0.264, 0.092, cloth, 0, true)
        card(
          mid,
          bottom - 0.126,
          spread + 0.023,
          Math.min(b - a - 0.045, 5.45),
          0.247,
          white,
          f.lit ? 5 : 4,
          site.hemUv,
        )
      }
      const edgeY = bottom - (f.valance ? 0.251 : 0.177)
      const piping = f.lit ? neon : f.hemInk || ink
      if (awning === 'scallop') {
        const count = Math.round((b - a) / 0.335)
        const k = (b - a) / count
        for (let j = 0; j < count; j++) {
          const x = a + k * (j + 0.5)
          const pt = (t) => [x - k * 0.5 * Math.cos(t), edgeY - 0.094 * Math.sin(t), spread + 0.011]
          for (let m = 0; m < 4; m++) {
            const p = pt(m * Math.PI * 0.25),
              q = pt((m + 1) * Math.PI * 0.25)
            quad(
              p,
              q,
              [q[0], edgeY + 0.015, q[2]],
              [p[0], edgeY + 0.015, p[2]],
              j % 2 && f.stripe && !f.valance ? f.stripe : cloth,
            )
            quad(p, q, [q[0], q[1] - 0.014, q[2]], [p[0], p[1] - 0.014, p[2]], piping)
          }
        }
      } else card(mid, edgeY, spread + 0.024, b - a, 0.026, piping, f.lit ? 3 : 0)
    }
  }
  if (site.bladeUv && !joe) {
    const panel = site.shape !== 'tower',
      big = !!f.symbol
    const h = panel
      ? site.shape === 'panel'
        ? 1.35
        : 1.82
      : big
        ? 5.95
        : clamp(1.68 + site.blade.length * 0.455, 3.27, 5.67)
    const a = f.symbol === 'condor' || slot === 96 ? -half + 0.42 : f.symbol === 'roaring' ? 0 : half - 0.451
    const span = big ? 1.97 : panel ? 1.83 : 1.299
    const p = 0.601,
      r = p + span,
      l = top - (panel ? 0.548 : 0.191),
      k = l + h
    const dark = f.case || trim
    for (const j of [l + 0.284, k - 0.284]) {
      box(a, j, 0.326, 0.09, 0.108, 1.14, black, 0, true)
      rod([a, j + 0.062, 0.155], [a, j - 0.295, 0.868], 0.042, black)
    }
    box(a, l + h * 0.5, (p + r) * 0.5, 0.257, h, span, dark, 0, true)
    for (const u of [a - 0.14, a + 0.14]) {
      const left = u < a ? p : r,
        right = u < a ? r : p
      quad(
        [u, l, left],
        [u, l, right],
        [u, k, right],
        [u, k, left],
        white,
        f.lit || big ? 2 : 1,
        site.bladeUv,
      )
    }
    for (const v of [r + 0.019, p - 0.019]) {
      box(a, (k + l) * 0.5, v, 0.069, h - 0.091, 0.035, neon, f.lit ? 3 : 0, true)
    }
    for (const j of [l, k]) box(a, j, (p + r) * 0.5, 0.309, 0.078, span + 0.092, metal, 0, true)
    if (f.symbol === 'roaring') {
      // Twin exposed blue tubes form a racetrack around the red letters.
      for (const s of [-1, 1]) {
        const u = a + s * 0.168,
          mid = (r + p) / 2
        const point = (i, upper) => {
          const t = (i * Math.PI) / 18
          return [
            u,
            (upper ? k - 0.899 : l + 0.899) + (upper ? 1 : -1) * 0.947 * Math.sin(t),
            mid + 0.931 * Math.cos(t),
          ]
        }
        for (const upper of [false, true])
          for (let i = 0; i < 18; i++) rod(point(i, upper), point(i + 1, upper), 0.026, '#5272ff', 3)
        for (const i of [0, 18]) rod(point(i, true), point(i, false), 0.026, '#6986ff', 3)
      }
    }
    if (big || slot === 53 || slot === 120 || slot === 144) {
      for (let i = 0; i < 3; i++)
        box(
          a,
          k + 0.088 + i * 0.096,
          (p + r) * 0.5,
          0.227,
          0.096,
          span * (0.779 - i * 0.19),
          i === 1 ? neon : dark,
          i === 1 ? 3 : 0,
          true,
        )
      rod([a, k + 0.287, (p + r) * 0.5], [a, k + 0.484, (p + r) * 0.5], 0.037, metal)
      rod([a, k + 0.451, (p + r) * 0.5], [a, k + 0.571, (p + r) * 0.5], 0.059, milk, 3, 8, 0.14)
      rod([a, k + 0.571, (p + r) * 0.5], [a, k + 0.687, (p + r) * 0.5], 0.14, milk, 3, 8, 0.013)
    }
  }
  return { columns, door, bay, spread }
}
