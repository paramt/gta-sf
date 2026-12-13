import { chromium } from 'playwright'
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
})
try {
  const page = await b.newPage({ viewport: { width: +process.env.W || 1350, height: +process.env.H || 790 } })
  page.on('pageerror', (e) => console.log(e))
  page.on('console', (msg) => console.log(msg.text().slice(0, 1000)))
  await page.goto('http://localhost:5183/')
  await page.waitForFunction(() => window.bayline)
  const pause = (t) => page.waitForTimeout(t)
  const capture = async (n) => {
    await pause(440)
    console.log(
      n,
      await page.evaluate(() => {
        const { renderer: r, g, camera, scene } = window.bayline,
          gl = r.getContext()
        return [
          r.info.render.calls,
          r.info.render.triangles,
          g.t.toFixed(1),
          g.p.x.toFixed(2),
          g.p.z.toFixed(2),
          g.p.v.toFixed(1),
          camera.rotation.x.toFixed(3),
          gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
        ]
      }),
    )
    await page.screenshot({ path: '/tmp/' + n + '.jpg', quality: 92 })
  }
  const key = (k) => page.keyboard.press(k)
  const jump = async (x, z, angle = 0) =>
    page.evaluate((args) => window.bayline.g.toSpot(args), { x, z, angle })
  for (const op of process.argv.slice(2)) {
    if (op.startsWith(':')) await capture(op.slice(1))
    else if (op.startsWith('@')) await jump(...op.slice(1).split(',').map(Number))
    else if (op.startsWith('+')) await page.keyboard.down(op.slice(1))
    else if (op.startsWith('-')) await page.keyboard.up(op.slice(1))
    else if (op.startsWith('#')) await page.click(op.slice(1))
    else if (!isNaN(Number(op))) await pause(+op)
    else await key(op)
  }
} finally {
  await b.close()
}
