// Rebuild just the existing nonmusical crowd bed with node tools/sidewalk.mjs.
import { spawnSync } from 'node:child_process'
const rate = 32000
const tau = Math.PI * 2
let state = 404
const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
const noise = () => 2 * random() - 1
const sin = Math.sin,
  exp = Math.exp

function clap(buffer, start, volume) {
  let smoothed = 0
  for (let j = 0; j < rate * 0.29; j++) {
    const t = j / rate
    const hiss = noise()
    smoothed += 0.27 * (hiss - smoothed)
    const bursts = t < 0.027 ? exp(-290 * (t % 0.009)) : exp(-27 * (t - 0.027))
    const release = exp((-Math.max(0, t - 0.18) * 6) / 0.11)
    buffer[(Math.round(start * rate) + j) % buffer.length] +=
      volume * bursts * (0.74 * hiss + 1.46 * smoothed) * release
  }
}

// A murmur of overlapping syllables. Slowly wander among vowel formants
// and vary pitch within each breath. No intelligible words or voice samples.
function sidewalk() {
  const seconds = 22,
    buffer = new Float32Array(rate * seconds)
  const vowels = [
    [670, 1270, 2400],
    [300, 2190, 2950],
    [530, 1720, 2550],
    [378, 990, 2440],
    [780, 1440, 2250],
  ]
  for (let person = 0; person < 66; person++) {
    const base = 119 + random() * 147,
      scale = 0.84 + random() * 0.44
    let t0 = random()
    while (t0 < seconds) {
      const syllables = 3 + Math.floor(random() * 9)
      const contour = 0.94 + 0.14 * random()
      const direction = noise() * 0.24
      for (let k = 0; k < syllables; k++) {
        const duration = 0.062 + random() * 0.122
        const vowel = vowels[Math.floor(random() * vowels.length)]
        const pitch = base * (contour + 0.064 * noise() + direction * (k / syllables - 0.5))
        const tone = 0.024 + 0.071 * random()
        const inflection = noise() * 0.104
        const unvoiced = random() < 0.31
        const harmonics = Array.from({ length: 14 }, (_, i) => {
          const f = (i + 1) * pitch
          return (
            0.31 / (i + 1) +
            vowel.reduce(
              (v, h, n) => v + [0.62, 0.38, 0.18][n] * exp(-(((f - h * scale) / (122 + n * 39)) ** 2)),
              0,
            )
          )
        })
        let phase = 0
        for (let j = 0; j < duration * rate; j++) {
          const u = j / (duration * rate)
          phase += ((tau * pitch) / rate) * (1 + inflection * u + 0.03 * noise())
          let y = noise() * (0.124 + 0.56 * exp(-u * 13) + (unvoiced ? 0.51 : 0))
          const c = 2 * Math.cos(phase)
          let prev = 0,
            cur = sin(phase)
          for (const h of harmonics) {
            y += cur * h * (unvoiced ? 0.08 : 1)
            const next = c * cur - prev
            prev = cur
            cur = next
          }
          buffer[(Math.round(t0 * rate) + j) % buffer.length] += tone * y * sin(u * Math.PI)
        }
        t0 += duration + 0.018 * random()
      }
      t0 += 0.19 + random() * 1.81
    }
  }
  for (let i = 0; i < 46; i++) clap(buffer, random() * seconds, 0.17 + random() * 0.19)
  // Short inharmonic glass and cutlery impacts at neighbouring tables.
  for (let i = 0; i < 20; i++) {
    const start = Math.floor(random() * buffer.length)
    const pitch = 1780 + 1550 * random()
    for (let j = 0; j < rate * 0.3; j++) {
      const t = j / rate,
        w = t * pitch * tau
      buffer[(start + j) % buffer.length] +=
        (sin(w) + 0.44 * sin(1.389 * w) + 0.22 * sin(2.742 * w)) * 0.053 * exp(-22 * t)
    }
  }
  return buffer
}

function mix(data) {
  const room = new Float32Array(data)
  const gain = 0.144
  for (const m of [21, 33, 52, 67, 83, 117, 144, 159, 183, 235, 288, 311]) {
    const d = Math.round(m * 0.001 * rate)
    for (let i = 0; i < data.length; i++) room[(i + d) % room.length] += gain * (1 - m / 370) * data[i]
  }
  let rms = 0
  for (const v of room) rms += v * v
  const trim = 0.277 / Math.sqrt(rms / room.length)
  for (let i = 0; i < room.length; i++) room[i] = 0.86 * Math.tanh(trim * room[i])
  const file = 'src/sounds/sidewalk.mp3'
  const result = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'f32le',
      '-ar',
      String(rate),
      '-ac',
      '1',
      '-i',
      'pipe:0',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '80k',
      '-map_metadata',
      '-1',
      file,
    ],
    { input: room },
  )
  if (result.status !== 0) throw result.error || Error(String(result.stderr))
  console.log(file, (room.length / rate).toFixed(2) + 's')
}

mix(sidewalk())
