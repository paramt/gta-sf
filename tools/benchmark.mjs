// Measure render throughput independently of the display refresh rate.
// Only the test browser runs without vsync. Count complete game frames,
// including all shadow, reflection, postprocessing and HUD work.
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  server: { host: '127.0.0.1', hmr: false, watch: null },
  logLevel: 'error',
})
const viewport = { width: 1440, height: 850 }
const deviceScaleFactor = Number(process.env.DPR || 2)
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.BROWSER || 'chrome',
    args: ['--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
  })
  for (const start of ['', 'north-beach', 'chinatown']) {
    const page = await browser.newPage({ viewport, deviceScaleFactor })
    const errors = []
    page.on('pageerror', (error) => errors.push(error))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    await page.addInitScript(() => {
      let seed = 124
      Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
    })
    await page.goto(server.resolvedUrls.local[0] + '#' + start)
    await page.waitForFunction(() => window.bayline, null, { timeout: 60000 })
    const results = await page.evaluate(async () => {
      const { g, renderer, keys } = window.bayline
      const gl = renderer.getContext()
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      const frame = () => new Promise(requestAnimationFrame)
      const warmup = performance.now()
      while (performance.now() - warmup < 2000) await frame()
      async function measure(driving) {
        keys.up = driving
        const begin = performance.now()
        const times = [begin], durations = []
        let first = 0, peak = 0, calls = 0, triangles = 0
        while (times.at(-1) - begin < 3000) {
          await frame()
          const now = performance.now()
          const stats = renderer.info.render
          if (g.pause || !stats.calls) throw Error('Game stopped rendering')
          calls += stats.calls
          triangles += stats.triangles
          durations.push(now - times.at(-1))
          times.push(now)
          while (times[first] <= now - 1000) first++
          if (now - begin >= 1000) peak = Math.max(peak, times.length - first)
        }
        keys.up = false
        const n = durations.length
        durations.sort((a, b) => a - b)
        return {
          fps: Math.round((1000 * n) / (times.at(-1) - begin)),
          peak1s: peak,
          p95ms: Number(durations[Math.floor(n * 0.95)].toFixed(1)),
          draws: Math.round(calls / n),
          triangles: Math.round(triangles / n),
        }
      }
      return {
        gpu: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
        buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        idle: await measure(false),
        drive: await measure(true),
      }
    })
    if (errors.length) throw new AggregateError(errors, 'Browser errors')
    console.log(start || 'russian-hill', { viewport, deviceScaleFactor, ...results })
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
