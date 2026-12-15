// Rebuild the three game-ready upper hemispheres with Node, curl and FFmpeg.
// CC0 Pure Sky captures via https://polyhaven.com/license. Day and sunset by
// Sergej Majboroda and Jarod Guest. Moonrise by Greg Zaal and Jarod Guest.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const output = fileURLToPath(new URL('../public/textures/', import.meta.url))
const cache = process.env.BAYLINE_DATA || join(tmpdir(), 'bayline-sky')
mkdirSync(output, { recursive: true })
mkdirSync(cache, { recursive: true })

const skies = [
  {
    name: 'day',
    source: 'sunflowers_puresky',
    md5: '7ca3349587930ac40b2eb7720e093839',
    exposure: 1.964,
    white: [0.756, 0.926, 1.236],
    saturation: 1.149,
    gamma: 1.049,
  },
  {
    name: 'dusk',
    source: 'industrial_sunset_puresky',
    md5: '45dde2afb42e42fa7b2f3a3b36bf6a95',
    exposure: 0.486,
    white: [1.22, 0.757, 0.682],
    saturation: 1.161,
    gamma: 1,
  },
  {
    name: 'night',
    source: 'qwantani_moonrise_puresky',
    md5: '47d0df8c2e0d3c411ceb4dd222bdd1a1',
    exposure: 0.066,
    white: [0.48, 0.745, 1.22],
    saturation: 1.11,
    gamma: 1,
  },
]

function load(source, md5) {
  const file = source + '_4k.hdr'
  const path = join(cache, file)
  const verified = () =>
    existsSync(path) && createHash('md5').update(readFileSync(path)).digest('hex') === md5
  if (!verified()) {
    const url = 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/' + file
    execFileSync('curl', ['-fsSL', '--retry', '3', '--output', path, url])
    if (!verified()) throw new Error('Unexpected source checksum for ' + file)
  }
  return path
}

const width = 4096,
  height = 1024,
  count = width * height
for (const { name, source, md5, exposure, white, saturation, gamma } of skies) {
  const path = load(source, md5)
  // Radiance RGBE is decoded to linear floating-point planes, retaining the
  // full highlight range through white balance and the exposure adjustment.
  const raw = execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-i',
      path,
      '-vf',
      'crop=iw:ih/2:0:0',
      '-pix_fmt',
      'gbrpf32le',
      '-f',
      'rawvideo',
      'pipe:1',
    ],
    { maxBuffer: count * 12 + 4096 },
  )
  if (raw.length !== count * 12) throw new Error('Unexpected dimensions for ' + source)
  const p = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
  const frame = Buffer.alloc(count * 3)
  for (let i = 0; i < count; i++) {
    const r = white[0] * p[2 * count + i],
      g = white[1] * p[i],
      b = white[2] * p[i + count]
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
    for (let c = 0; c < 3; c++) {
      const channel = c === 0 ? r : c === 1 ? g : b
      const x = Math.max(0, (luma + (channel - luma) * saturation) * exposure)
      const film = (x * (1.663 * x + 0.198)) / (x * (1.65 * x + 1.043) + 0.315)
      frame[i * 3 + c] = Math.min(255, Math.round(255 * Math.pow(film, gamma / 2.2)))
    }
  }
  const jpg = join(output, 'sky-' + name + '.jpg')
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-s',
      width + 'x' + height,
      '-pix_fmt',
      'rgb24',
      '-i',
      'pipe:0',
      '-frames:v',
      '1',
      '-q:v',
      '2',
      '-pix_fmt',
      'yuvj444p',
      jpg,
    ],
    { input: frame },
  )
  console.log(jpg)
}
