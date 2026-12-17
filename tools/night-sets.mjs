// Optional re-encode from the complete CC BY masters. Normal builds use
// the checked-in MP3s. See docs/north-beach/README.md for the artist pages.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { records, jazz, license } from '../src/northRecords.js'

// Each trim is measured on the mono sum, before the in-game spatial EQ.
// Verify the exact release, especially where multiple remixes exist.
const masters = {
  'cool-side': [0.3, 'f53739850ae3fcc434d4586e00d6d775da73b90fb0e95bf794f5d2faa4e2c18b'],
  'just-as-soon': [6.2, '12018b3314e61df5df9f078f9b5415f55b7d553520641eaaa202ee6ae98ba5f6'],
  osaka: [2.7, '34e001a11996c2125ce02b548bdba13b7b9987e453b6d888389503ecd0f035ad'],
  'cut-and-run': [-5, 'ddfa5637036e97a313a2e7a01d37d00f85226469cf4df896c83da07f7f2c353e'],
  ethernight: [0.5, '40c13873da38bff6da4e1e8d7e2907e05d4c308d25707aa707f3032bffe74064'],
  'i-insist': [-7.5, '2708408220b9fc4c0570d84924fa2c79541d67346eff988274007e1ca9f36681'],
  'in-tune': [-8.6, 'b2826ab822b4dec03f775d10f76773359d38a218f9abe8e762a3e4f8b302bf4d'],
}
const dir = process.argv[2]
for (const song of records) {
  const { id, title, artist, url } = song
  const name = id + '.mp3'
  if (!dir) {
    console.log(name, title, url)
    continue
  }
  const file = join(dir, name)
  const [trim, digest] = masters[id]
  if (createHash('sha256').update(readFileSync(file)).digest('hex') !== digest)
    throw Error('Unexpected master for ' + title + '. Check ' + url)
  // Each emitter is a point source. Downmix once so stereo panning never
  // moves a vocal or instrument to the opposite side of the street.
  const filter = [
    'aformat=sample_fmts=fltp:channel_layouts=mono',
    'aresample=32000',
    'volume=' + trim + 'dB',
    'alimiter=limit=0.82:attack=5:release=65:level=0:latency=1',
  ]
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    file,
    '-vn',
    '-map_metadata',
    '-1',
    '-af',
    filter.join(','),
    '-c:a',
    'libmp3lame',
    '-b:a',
    jazz.includes(song) ? '96k' : '80k',
    '-metadata',
    'title=' + title,
    '-metadata',
    'artist=' + artist,
    '-metadata',
    'copyright=CC BY 4.0 ' + license,
    '-metadata',
    'comment=Mono, level adjusted. ' + url,
    join('src/sounds', name),
  ])
  console.log('Encoded', name)
}
