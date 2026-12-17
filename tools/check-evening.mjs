// Run using node tools/north-beach.mjs --nightlife. No radio playback.
import assert from 'node:assert/strict'
import { crowdTrack } from '../src/northRecords.js'
export async function checkEvening(page, output) {
  const snap = async (name) => page.screenshot({ path: output + '/' + name + '.jpg', quality: 95 })
  await page.evaluate(async () => {
    const { g, keys } = bayline
    g.profile.carRadio = false
    g.profile.mute = false
    window.advance = (seconds) => {
      for (let i = 0; i < Math.round(60 * seconds); i++) g.tick(1 / 60, keys)
    }
    window.census = () => {
      const { cars, crowd } = g.actors,
        life = g.city.nightlife
      const within = (a, r = 85) => a.active && Math.hypot(a.x - g.p.x, a.z - g.p.z) < r
      const traffic = cars.filter((a) => within(a) && a.mode === 'traffic')
      const moving = traffic.filter((a) => a.v > 1)
      const walkers = crowd.filter((a) => within(a) && !a.bike)
      const curb = life.guests.filter((a) => within(a))
      const queue = walkers.filter((a, i) =>
        walkers.slice(i + 1).some((b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.4),
      )
      const nearStage = life.stages.filter((a) => within(a, 30))
      return {
        t: +g.t.toFixed(1),
        walkers: walkers.length,
        curb: curb.length,
        overlaps: queue.length,
        stages: nearStage.length,
        parked: cars.filter((a) => within(a) && a.mode === 'park').length,
        traffic: traffic.length,
        moving: moving.length,
        hydraulics: cars.filter((a) => a.active && a.lowrider).length,
        parkedLifts: cars.filter((a) => a.active && a.lowrider && a.mode === 'park').length,
        stereos: cars.filter((a) => within(a) && a.stereo).length,
        voices: [...(g.sound.nightlife?.voices.keys() || [])].join(' '),
      }
    }
  })
  await page.keyboard.press('Shift')
  await page.waitForFunction(
    () => bayline.g.sound.nightlife?.voices.has('sidewalk') && bayline.g.sound.nightlife.voices.size >= 2,
    null,
    { timeout: 10000 },
  )
  const record = async () => {
    const result = await page.evaluate(() => window.census())
    assert.ok(result.hydraulics <= 1)
    assert.equal(result.parkedLifts, 0)
    return result
  }
  const start = await record()
  console.log('North Beach within 85 m', start)
  assert.ok(start.traffic > 9 && start.walkers > 45 && start.curb > 24 && start.stereos > 0)
  assert.ok(start.voices.includes('sidewalk'))
  await snap('start')
  if (process.env.FRAMES) {
    const metrics = await page.evaluate(async (count) => {
      const frame = () => new Promise(requestAnimationFrame)
      const samples = []
      let prior = await frame()
      for (let i = 0; i < count; i++) {
        const now = await frame()
        samples.push(now - prior)
        prior = now
      }
      samples.sort((a, b) => a - b)
      return {
        frames: count,
        fps: Math.round((10000 * count) / samples.reduce((s, n) => s + n, 0)) / 10,
        p95: Math.round(samples[Math.floor(count * 0.95)] * 10) / 10,
      }
    }, Number(process.env.FRAMES))
    console.log('Night opening with sound', metrics)
  }
  const decoded = await page.evaluate(async (last) => {
    const [{ decodeSet }, { mixer }, { carTrack }] = await Promise.all([
      import('/src/northSound.js'),
      import('/src/northMix.js'),
      import('/src/northRecords.js'),
    ])
    const results = []
    const decoder = new OfflineAudioContext(1, 1, 32000)
    for (let i = 0; i <= last; i++) {
      const b = await decodeSet(decoder, i)
      const pcm = b.getChannelData(0)
      let peak = 0,
        sq = 0
      for (const x of pcm) {
        peak = Math.max(peak, Math.abs(x))
        sq += x * x
      }
      const row = [b.duration, Math.sqrt(sq / pcm.length), peak]
      if (i >= carTrack(1) && i < last) {
        // Compare the same passage through the two playback paths. At
        // low input gain the limiter should leave the shelf measurable.
        async function energy(role) {
          const ctx = new OfflineAudioContext(2, 3 * 32000, 32000)
          const sub = ctx.createBiquadFilter()
          sub.frequency.value = 85
          sub.connect(ctx.destination)
          const bus = mixer(ctx, sub, [b])
          bus.place([{ key: 'test', role, track: 0, pan: 0, gain: 0.08, cutoff: 12000, phase: 112 }], 0, 0)
          const signal = (await ctx.startRendering()).getChannelData(0)
          return signal.reduce((sum, x) => sum + x * x, 0)
        }
        const [car, stage] = await Promise.all([energy('car'), energy('stage')])
        row.push(10 * Math.log10(car / stage))
      }
      results.push(row.map((v) => +v.toFixed(3)))
    }
    return results
  }, crowdTrack)
  console.log('Decoded duration, RMS, peak, car bass boost (dB)', decoded)
  for (const [i, [seconds, rms, peak, boost]] of decoded.entries()) {
    assert.ok(seconds > (i === crowdTrack ? 20 : 100) && rms > 0.04 && peak < 1)
    if (boost !== undefined) assert.ok(boost > 6 && boost < 9.5)
  }
  await page.keyboard.press('v')
  await page.waitForFunction(() => bayline.g.sound.nightlife.voices.size === 0)
  await page.keyboard.press('v')
  await page.waitForFunction(() => bayline.g.sound.nightlife.voices.size > 0)
  await page.keyboard.press('p')
  await page.waitForFunction(() => bayline.g.sound.nightlife.voices.size === 0)
  await page.keyboard.press('p')
  for (const seconds of [12, 24, 42]) {
    await page.evaluate((n) => window.advance(n), seconds)
    await page.waitForTimeout(220)
    console.log(await record())
    await snap('street' + seconds)
  }
  if (process.env.OBSTRUCTIONS)
    console.log(
      await page.evaluate(() => {
        const { g } = bayline
        const cars = g.actors.cars.filter((a) => a.active)
        return cars
          .filter((a) => a.mode === 'traffic' && a.v < 0.3 && Math.hypot(a.x - g.p.x, a.z - g.p.z) < 126)
          .map((a) => {
            const dx = -Math.sin(a.yaw),
              dz = -Math.cos(a.yaw)
            const leads = cars
              .filter((b) => b !== a && Math.hypot(b.x - a.x, b.z - a.z) < 14)
              .map((b) => {
                const along = (b.x - a.x) * dx + (b.z - a.z) * dz
                const side = (b.x - a.x) * dz - (b.z - a.z) * dx
                if (along < 0 || Math.abs(side) > 2.8) return ''
                return (b.group || 'player') + b.id + ' ' + along.toFixed(2) + ',' + side.toFixed(2)
              })
              .filter(Boolean)
            return [
              a.group + a.id,
              a.model,
              a.edge.r.name,
              a.edge.r.id + ' ' + a.edge.dir,
              Math.round(a.edge.r.len - a.travel) + 'm',
              a.x.toFixed(2),
              a.z.toFixed(2),
              a.yaw.toFixed(2),
              Math.round(a.blocked) + 's',
              a.atLight ? 'red' : a.stopped ? 'stop' : '',
              ...leads,
            ].join(' ')
          })
          .join('\n')
      }),
    )
  await page.keyboard.press('p')
  await page.locator('#startTour').click()
  await page.locator('#chinaTour .onFoot').click()
  await page.waitForTimeout(550)
  assert.ok(await page.evaluate(() => bayline.g.walking))
  await snap('on-foot')
  console.log('At the band', await record())
  await page.evaluate(() => {
    bayline.g.profile.night = 0
  })
  await page.waitForTimeout(1250)
  const day = await record()
  console.log('Day', day)
  assert.equal(day.curb + day.stages, 0)
  assert.equal(day.voices, '')
  await page.evaluate(() => {
    bayline.g.profile.night = 1
  })
  await page.waitForTimeout(1450)
  console.log('Sunset', await record())
  await snap('sunset')
}
