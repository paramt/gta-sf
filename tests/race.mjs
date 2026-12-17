import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

const server = await createServer({
  server: { port: 5196, host: '127.0.0.1', hmr: false, watch: null },
  logLevel: 'warn',
})
await server.listen()
const browser = await chromium.launch({
  headless: true,
  channel: process.env.BROWSER || 'chrome',
  args: ['--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 660 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.bayline)
  const results = await page.evaluate(async () => {
    const { g } = window.bayline
    const { missions } = await import('/src/routes.js')
    const { dist, clamp, onSpan } = await import('/src/city.js')
    const { heading, angleDelta } = await import('/src/dynamics.js')

    function race(job) {
      // Use the GPS path as a reference line. Aim down the road and brake
      // before turns. There are no pose resets, checkpoint skips or time bonuses.
      const line = []
      for (const p of job.legs.flat()) if (!line.length || dist(line.at(-1), p) > 2.5) line.push(p)
      const len = [0]
      for (let i = 1; i < line.length; i++) len.push(len.at(-1) + dist(line[i - 1], line[i]))
      const total = len.at(-1)
      function at(distance) {
        const d = clamp(distance, 0, total)
        let a = 0,
          b = len.length - 1
        while (b - a > 1) {
          const m = (a + b) >> 1
          if (len[m] > d) b = m
          else a = m
        }
        const p = line[a],
          q = line[b],
          t = (d - len[a]) / (len[b] - len[a])
        return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }
      }
      // Calculate a speed profile and propagate braking distances back from corners.
      const limits = new Float32Array(Math.ceil(total) + 1)
      limits.fill(43)
      for (let i = limits.length - 2; i >= 0; i--) {
        const a = at(i - 10),
          b = at(i),
          c = at(i + 10)
        const bend = Math.abs(angleDelta(heading(a, b), heading(b, c)))
        const top = clamp(14.5 / Math.max(0.01, bend), 7.8, 43)
        limits[i] = Math.min(top, Math.sqrt(limits[i + 1] ** 2 + 30))
      }

      g.start(job)
      let d = 0,
        stuck = 0,
        peakError = 0
      const spans = new Set()
      for (let n = 0; n < job.time * 90 && g.action; n++) {
        const p = g.p
        let best = dist(p, at(d))
        for (let i = d + 0.22, stop = Math.min(total, d + 13); i <= stop; i += 0.22) {
          const gap = dist(p, at(i))
          if (gap < best) {
            best = gap
            d = i
          }
        }
        peakError = Math.max(peakError, best)
        const speed = limits[Math.min(limits.length - 1, Math.floor(d + 4))]
        const target = at(d + Math.max(7.6, p.v * 0.51))
        const delta = angleDelta(p.yaw, heading(p, target)) - p.steer * 0.19
        g.tick(1 / 90, {
          up: p.v < speed,
          down: p.v > speed + 0.58,
          left: delta > 0.012,
          right: delta < -0.012,
          space: false,
          shift: false,
        })
        const span = onSpan(p.x, p.z)
        if (span && Math.abs(p.y - span.s.deck) < 1.25) spans.add(span.s.name)
        stuck = p.v < 0.8 ? stuck + 1 : 0
        if (stuck > 360 || best > 33) break
      }
      const result = {
        name: job.name,
        distance: Math.round(d),
        finishDistance: dist(g.p, job.path.at(-1)),
        total: Math.round(total),
        time: g.profile.best[job.name],
        limit: job.time,
        stage: g.stage,
        gates: job.path.length - 1,
        peakError: Math.round(peakError * 10) / 10,
        spans: [...spans],
      }
      if (!result.time) {
        result.failure = {
          x: g.p.x,
          z: g.p.z,
          elapsed: job.time - g.time,
          target: g.target,
          aim: at(d + 7.6),
        }
        g.finish(false)
      }
      return result
    }
    // Isolate navigation, suspension, steering and world collisions from
    // randomly arriving vehicles. The companion play test leaves traffic on.
    const actors = g.actors.tick
    g.actors.tick = () => {}
    try {
      return missions.filter((m) => m.type === 'Time trial').map(race)
    } finally {
      g.actors.tick = actors
    }
  })
  console.log(results)
  assert.deepEqual(errors, [])
  assert.equal(results.length, 6)
  for (const result of results) {
    assert.ok(result.time > 0 && result.time < result.limit, result.name + ' failed')
    assert.equal(result.stage, result.gates + 1)
    // A tight bend can put the car inside the finish before the GPS line turns.
    assert.ok(result.finishDistance < 13.5, result.name + ' missed the finish')
  }
  const spans = results.flatMap((r) => r.spans)
  assert.ok(spans.includes('Golden Gate Bridge') && spans.includes('Bay Bridge'))
} finally {
  await browser.close()
  await server.close()
}
