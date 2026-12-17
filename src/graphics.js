// Only the 3D drawing buffer scales. The HUD stays at the screen resolution.
const fast = { pixels: 1280 * 720, ratio: 1, samples: 0, shadowHz: 30, mirrorHz: 30, probeHz: 48 }
const balanced = { pixels: 1_650_000, ratio: 1.25, samples: 2, shadowHz: 60, mirrorHz: 60, probeHz: 90 }
const quality = { pixels: 2_600_000, ratio: 1.5, samples: 2 }
const modes = [fast, balanced, quality]

export function graphicsFor(g) {
  if (g.photo || g.inside) return quality
  const index = g.profile.graphics
  return Number.isInteger(index) && modes[index] ? modes[index] : fast
}

// Allow for fractional display periods (e.g. 16.6 ms at 60 Hz).
export function refreshDue(now, last, hz) {
  return !hz || now < last || now - last >= 1 / hz - 0.0005
}

export function pixelRatio(mode, width, height, dpr) {
  return Math.min(dpr, mode.ratio, Math.sqrt(mode.pixels / (width * height)))
}
