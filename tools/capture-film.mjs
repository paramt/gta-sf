// Capture the actual WebGL canvas on a fixed 30 Hz clock. No HUD, frame
// interpolation, audio capture or additional colour grading in the encoder.
// OUT=/tmp/tour WIDTH=1920 node tools/north-beach.mjs --film
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

export async function useFrameClock(page) {
  await page.addInitScript(() => {
    const schedule = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (task) => {
      if (window.bayline && task.name === 'frame') {
        window.nextDraw = task
        return 0
      }
      return schedule(task)
    }
  })
}

export async function record(page, output, proof, errors, { shots, file, district, street, sound }) {
  const encoder =
    !proof &&
    spawn(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        '30',
        '-vcodec',
        'mjpeg',
        '-i',
        'pipe:0',
        '-an',
        '-c:v',
        'libx264',
        '-threads',
        '4',
        '-crf',
        '19',
        '-maxrate',
        '16M',
        '-bufsize',
        '25M',
        '-pix_fmt',
        'yuv420p',
        '-colorspace',
        'bt709',
        '-vf',
        'scale=out_color_matrix=bt709',
        '-movflags',
        '+faststart',
        output + '/' + file + (sound ? '-camera.mp4' : '.mp4'),
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    )
  const done = encoder && once(encoder, 'exit')
  try {
    await page.evaluate(
      async ({ district, street, sound }) => {
        if (!window.nextDraw) throw Error('The dev frame callback was not registered')
        const { streetSpot } = await import('/src/city.js')
        const { g, keys, photos, renderer, camera } = bayline
        const spatial = sound && (await import('/src/northMix.js'))
        if (sound) window.soundFrames = []
        let now = performance.now()
        const draw = (delta) => window.nextDraw((now += delta * 1000))
        window.expose = (shot, i, save) => {
          const {
            origin: [a, b, d],
            from,
            to,
            drive,
            hour,
            wet,
            length,
            speed,
          } = shot
          if (i === 0) {
            if (g.photo) photos.close()
            g.toSpot(streetSpot(district, a, b, d, shot.street || street))
            g.view = shot.dashboard ? 3 : 0
            keys.up = false
            g.profile.night = hour || 0
            g.profile.weather = wet ? 2 : 0
            g.p.v = 0
            draw(0.016)
          }
          if (!drive) {
            const k = i / (length - 1)
            const t = 0.72 * k + 0.28 * k * k * (3 - 2 * k)
            const [x, y, z, u, v, w, fov] = from.map((n, j) => n + (to[j] - n) * t)
            photos.open({
              x,
              y,
              z,
              fov,
              yaw: Math.atan2(x - u, z - w),
              pitch: Math.atan2(v - y, Math.hypot(x - u, z - w)),
            })
          }
          if (i === 0) {
            for (let j = 0; j < 26; j++) draw(0.1)
            if (drive) g.p.v = speed
          }
          if (drive) keys.up = g.p.v < 14
          else for (let step = 0; step < 3; step++) g.tick(1 / 90, keys)
          draw(1 / 30)
          if (sound) {
            const channels = drive
              ? spatial.streetMix(g)
              : spatial.streetMix(g, camera.position, camera.rotation.y)
            window.soundFrames.push({ clock: g.t, channels })
          }
          return save ? renderer.domElement.toDataURL('image/jpeg', 0.97).split(',')[1] : null
        }
      },
      { district, street, sound },
    )
    for (const shot of shots) {
      const start = Date.now()
      const inspect = [0, Math.floor(shot.length / 2), shot.length - 1]
      for (let i = 0; i < shot.length; i++) {
        const save = inspect.includes(i)
        const data = await page.evaluate(
          ([shot, i, save]) => window.expose(shot, i, save),
          [shot, i, save || !proof],
        )
        assert.deepEqual(errors, [])
        if (!data) continue
        const image = Buffer.from(data, 'base64')
        if (save) await writeFile(output + '/' + shot.name + inspect.indexOf(i) + '.jpg', image)
        if (encoder && !encoder.stdin.write(image)) await once(encoder.stdin, 'drain')
      }
      console.log(shot.name, shot.length + ' frames', Date.now() - start + ' ms')
    }
  } finally {
    if (encoder) {
      encoder.stdin.end()
      const [code] = await done
      assert.equal(code, 0, 'Video encoding failed')
    }
  }
  if (sound) await (await import('./street-mix.mjs')).dub(page, output, file, proof)
}
