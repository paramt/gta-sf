// Resolve a perspective transform from a unit elevation to four points in
// image space. Pin order is clockwise from the top left. Reject a flipped,
// folded or vanishingly narrow selection before sampling its pixels.
export function projection(points) {
  for (let i = 0; i < 4; i++) {
    const [x, y] = points[i],
      [u, v] = points[(i + 1) % 4],
      [r, s] = points[(i + 2) % 4]
    if ((u - x) * (s - y) - (v - y) * (r - x) < 0.001) return null
  }
  const [[a, b], [c, d], [e, f], [g, h]] = points
  const du = c - e,
    dv = g - e,
    s = a - c + e - g,
    dt = d - f,
    dw = h - f,
    t = b - d + f - h
  const determinant = du * dw - dv * dt
  const p = (s * dw - dv * t) / determinant,
    q = (du * t - s * dt) / determinant
  return [c - a + c * p, g - a + g * q, a, d - b + d * p, h - b + h * q, b, p, q]
}

// The only image retained is the rectangular wall texture. Re-encoding
// discards original file metadata and everything outside the chosen polygon.
export async function rectify(bitmap, points, aspect) {
  const matrix = projection(points)
  if (!matrix) throw new Error('Keep the four corners in clockwise order.')
  const [a, b, c, d, e, f, g, h] = matrix
  const source = document.createElement('canvas')
  const scale = Math.min(1, 3072 / Math.max(bitmap.width, bitmap.height))
  const w = (source.width = Math.max(2, Math.round(bitmap.width * scale))),
    v = (source.height = Math.max(2, Math.round(bitmap.height * scale)))
  const reader = source.getContext('2d', { willReadFrequently: true, alpha: false })
  reader.drawImage(bitmap, 0, 0, w, v)
  const data = reader.getImageData(0, 0, w, v).data
  const out = document.createElement('canvas')
  const width = (out.width = Math.round(1536 * Math.min(1, aspect))),
    height = (out.height = Math.round(width / aspect))
  const writer = out.getContext('2d', { alpha: false }),
    image = writer.createImageData(width, height)
  let k = 0
  for (let j = 0; j < height; j++) {
    const y = (j + 0.5) / height
    for (let i = 0; i < width; i++) {
      const x = (i + 0.5) / width,
        div = 1 / (g * x + h * y + 1)
      const u = (a * x + b * y + c) * div * (w - 1),
        r = (d * x + e * y + f) * div * (v - 1)
      const ix = Math.min(w - 2, Math.max(0, Math.floor(u))),
        iy = Math.min(v - 2, Math.max(0, Math.floor(r)))
      const dx = u - ix,
        dy = r - iy
      for (let ch = 0; ch < 3; ch++) {
        const m = (iy * w + ix) * 4 + ch,
          n = m + 4 * w
        image.data[k++] =
          (1 - dy) * ((1 - dx) * data[m] + dx * data[m + 4]) + dy * ((1 - dx) * data[n] + dx * data[n + 4])
      }
      image.data[k++] = 255
    }
  }
  writer.putImageData(image, 0, 0)
  return new Promise((resolve, reject) =>
    out.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not save the crop.'))),
      'image/jpeg',
      0.95,
    ),
  )
}
