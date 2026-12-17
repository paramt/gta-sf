// Run the street mixer on a sample clock against the exact listener and
// emitter positions from the camera pass. No tab, microphone or radio input.
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { records, license } from '../src/northRecords.js'

export async function dub(page, output, file, proof) {
  const { samples, tracks } = await page.evaluate(async () => {
    const [{ decodeSet }, { mixer }] = await Promise.all([
      import('/src/northSound.js'),
      import('/src/northMix.js'),
    ])
    const seconds = window.soundFrames.length / 30
    const context = new OfflineAudioContext(2, Math.round(seconds * 48000), 48000)
    const output = context.createGain()
    output.gain.setValueAtTime(0, 0)
    output.gain.linearRampToValueAtTime(0.93, 0.22)
    output.gain.setValueAtTime(0.93, seconds - 0.5)
    output.gain.linearRampToValueAtTime(0, seconds)
    output.connect(context.destination)
    const tracks = [...new Set(window.soundFrames.flatMap((f) => f.channels.map((c) => c.track)))]
    const decoder = new OfflineAudioContext(1, 1, 32000)
    const buffers = []
    await Promise.all(
      tracks.map(async (i) => {
        buffers[i] = await decodeSet(decoder, i)
      }),
    )
    const bus = mixer(context, output, buffers)
    for (const [i, { channels, clock }] of window.soundFrames.entries()) bus.place(channels, i / 30, clock)
    const pcm = await context.startRendering()
    const left = pcm.getChannelData(0),
      right = pcm.getChannelData(1)
    const data = new Int16Array(left.length * 2)
    let sum = 0
    for (let i = 0; i < left.length; i++) {
      data[2 * i] = Math.max(-32767, Math.min(32767, left[i] * 32767))
      data[2 * i + 1] = Math.max(-32767, Math.min(32767, right[i] * 32767))
      sum += left[i] ** 2 + right[i] ** 2
    }
    if (sum / left.length < 0.0001) throw Error('Empty street mix')
    const bytes = new Uint8Array(data.buffer)
    let encoded = ''
    for (let i = 0; i < bytes.length; i += 16384)
      encoded += String.fromCharCode(...bytes.subarray(i, i + 16384))
    return { samples: btoa(encoded), tracks }
  })
  const credits = [
    'North Beach street music · CC BY 4.0 · ' + license,
    ...tracks
      .map((i) => records[i])
      .filter(Boolean)
      .map((r) => r.title + ' · ' + r.artist + ' · ' + r.url),
    'Excerpts mixed to mono, level adjusted, spatially filtered and synchronized with gameplay. Car stereos boost the bass.',
  ].join('\n')
  writeFileSync(output + '/' + file + '-credits.txt', credits + '\n')
  const pcm = ['-f', 's16le', '-ar', '48000', '-ac', '2', '-i', 'pipe:0']
  const video = proof ? [] : ['-i', output + '/' + file + '-camera.mp4']
  const r = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      ...video,
      ...pcm,
      ...(proof ? [] : ['-c:v', 'copy']),
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-metadata',
      'comment=' + credits,
      '-movflags',
      '+faststart',
      output + '/' + file + (proof ? '.m4a' : '.mp4'),
    ],
    { input: Buffer.from(samples, 'base64') },
  )
  assert.equal(r.status, 0, r.stderr.toString())
}
