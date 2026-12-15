import { chromium } from 'playwright'
const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 850 } })
  p.on('pageerror', (e) => console.log(e))
  p.on('console', (e) => {
    if (e.type() !== 'debug') console.log(e.text().slice(0, 900))
  })
  await p.goto('http://localhost:5183/')
  await p.waitForFunction(() => window.bayline)
  const sample = async () => {
    console.log(
      await p.evaluate(async () => {
        const { g, renderer: r } = window.bayline
        const samples = [],
          begin = performance.now()
        let last = begin
        for (let i = 0; i < 95; i++) {
          await new Promise(requestAnimationFrame)
          const now = performance.now()
          if (i > 12) samples.push(now - last)
          last = now
        }
        samples.sort((a, b) => a - b)
        return {
          ms: [samples[0], samples[41], samples[76], samples.at(-1)],
          fps: (samples.length * 1000) / samples.reduce((a, b) => a + b, 0),
          render: r.info.render,
          memory: performance.memory.usedJSHeapSize / 1e6,
          geoms: r.info.memory,
        }
      }),
    )
  }
  await sample()
  if (process.argv.includes('--trace')) {
    // Compare the most expensive batches in a complete frame, including
    // the shadow map and any faces of the local reflection capture.
    console.log(
      await p.evaluate(async () => {
        const { renderer: r, camera } = window.bayline
        const original = r.renderBufferDirect,
          counts = {}
        r.renderBufferDirect = function (cam, scene, geom, mat, obj, group) {
          const before = r.info.render.triangles
          const value = original.call(r, cam, scene, geom, mat, obj, group)
          const key =
            (cam === camera ? 'game' : cam.isOrthographicCamera ? 'shadow' : 'capture') +
            ' • ' +
            (obj.name || obj.parent?.name || mat.name || mat.type)
          counts[key] = (counts[key] || 0) + r.info.render.triangles - before
          return value
        }
        for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
        r.renderBufferDirect = original
        return Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 33)
      }),
    )
    await p.keyboard.down('w')
    await sample()
    await p.keyboard.up('w')
    await p.screenshot({ path: '/tmp/baydrive.jpg', quality: 93 })
    await p.evaluate(() => window.bayline.g.toSpot({ x: 1792.97, z: -4140.46, angle: -0.17 }))
    await p.waitForTimeout(800)
  }
  await p.keyboard.press('Escape')
  await p.getByText('Sunset', { exact: true }).click()
  await p.keyboard.press('Escape')
  await p.waitForTimeout(2200)
  await p.screenshot({ path: '/tmp/baysunset.jpg', quality: 93 })
  await p.keyboard.press('Escape')
  await p.getByText('Night', { exact: true }).click()
  await p.keyboard.press('Escape')
  await p.waitForTimeout(2200)
  await p.screenshot({ path: '/tmp/baynight.jpg', quality: 93 })
} finally {
  await browser.close()
}
