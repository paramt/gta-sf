import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({ server: { port: 5196, host: '127.0.0.1' }, logLevel: 'warn' })
await server.listen()
const b = await chromium.launch({
  headless: true,
  channel: process.env.BROWSER || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await b.newPage()
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.bayline)
  const summary = await page.evaluate(async () => {
    const { g } = window.bayline
    const { missions } = await import('/src/routes.js')
    const { coast, dist } = await import('/src/city.js')
    const { heading, angleDelta } = await import('/src/dynamics.js')
    // Drive a continuous center line with the same controls and collision code used in play.
    const line = [{ x: 2, z: -97.5 }, { x: 2, z: -338 }, { x: -422, z: -338 }, ...coast]
    const len = [0]
    for (let i = 1; i < line.length; i++) len.push(len.at(-1) + dist(line[i], line[i - 1]))
    function at(d) {
      let i = 0
      while (i < line.length - 2 && len[i + 1] < d) i++
      const t = (d - len[i]) / (len[i + 1] - len[i])
      const p = line[i],
        q = line[i + 1]
      return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }
    }
    g.start(missions[0])
    let d = 0,
      last = 0,
      changes = [],
      stuck = 0
    for (let n = 0; n < 95 * 90 && g.action; n++) {
      const p = g.p
      for (let i = d + 0.25, lastD = d + 12; i <= lastD; i += 0.25) if (dist(p, at(i)) < dist(p, at(d))) d = i
      let speed = 34
      for (const v of [240.5, 664.5])
        if (v > d - 5) speed = Math.min(speed, Math.sqrt(100 + 31 * Math.max(0, v - d - 10)))
      if ((d > 683 && d < 851) || d > 1460) speed = Math.min(speed, 19)
      const target = at(d + Math.max(9, p.v * 0.58))
      const delta = angleDelta(p.yaw, heading(p, target)) - p.steer * 0.24
      const keys = {
        up: p.v < speed,
        down: p.v > speed + 0.6,
        left: delta > 0.012,
        right: delta < -0.012,
        space: false,
      }
      g.tick(1 / 90, keys)
      if (last !== g.stage || n % 900 === 0)
        changes.push([
          g.stage,
          Math.round(95 - g.time),
          Math.round(d),
          Math.round(p.x),
          Math.round(p.z),
          Math.round(p.v),
        ])
      last = g.stage
      stuck = p.v < 0.8 ? stuck + 1 : 0
      if (stuck > 360) {
        changes.push([d, p.x, p.z, p.yaw, dist(p, at(d)), target])
        break
      }
    }
    return { changes, time: g.profile.best[missions[0].name], message: g.message }
  })
  console.log(summary)
  assert.ok(summary.time > 0 && summary.time < 95)
} finally {
  await b.close()
  await server.close()
}
