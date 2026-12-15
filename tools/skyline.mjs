// Reproducible camera studies of the real-time world, using the in-game lens.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const compositions = {
  waterfront: [2550, 260, -3870, 3670, 98, -2660, 47],
  north: [3470, 241, -4110, 3460, 95, -2805, 43],
  western: [2100, 295, -3100, 3480, 101, -2750, 39],
  market: [3130, 352, -1570, 3670, 113, -2970, 40],
  shingle: [570, 91, -1224, 639, 83, -1240, 29],
  cathedral: [2452, 140, -2923, 2334, 120, -2980, 39],
  embarcadero: [4487, 248, -3710, 3490, 103, -2720, 46],
  mission: [1872, 196, 252, 1885, 0, -430, 51],
  sunrise: [2660, 344, -3985, 3489, 62, -2615, 38, 1],
  downtown: [2750, 260, -3750, 3460, 105, -2610, 39],
  terminal: [4680, 140, -3122, 3570, 114, -2670, 39],
  roof: [943, 180, -1262, 965, 50, -1460, 48],
  steiner: [575, 80, -1230, 633, 70, -1247, 32],
  skyline: [2750, 262, -3750, 3370, 133, -3040, 37],
  salesforce: [4640, 305, -2377, 3730, 135, -2710, 35],
  street: [1793, 85, -4140, 1822, 61, -4310, 57],
}
const selected = process.argv.slice(2)
const output = process.env.OUT || '/tmp/bay-images'
await mkdir(output, { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5199, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const width = Number(process.env.WIDTH || 1536)
  const page = await browser.newPage({ viewport: { width, height: Math.round((width * 9) / 16) } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 500))
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.bayline && document.querySelector('#loading').hidden)
  for (const name of selected.length ? selected : Object.keys(compositions)) {
    const pose = compositions[name] ?? name.split(',').map(Number)
    const info = await page.evaluate(async ([x, y, z, tx, ty, tz, fov, night = 0]) => {
      const { g, photos } = window.bayline
      g.profile.night = night
      const { ground } = await import('/src/city.js')
      photos.open({
        x,
        y,
        z,
        yaw: Math.atan2(x - tx, z - tz),
        pitch: Math.atan2(ty - y, Math.hypot(x - tx, z - tz)),
        fov,
      })
      photos.action('KeyH')
      return [Math.round(ground(x, z)), Math.round(ground(tx, tz))]
    }, pose)
    await page.waitForFunction(
      ([x, z]) => bayline.camera.position.x === x && bayline.camera.position.z === z,
      [pose[0], pose[2]],
    )
    await page.waitForTimeout(pose[7] ? 1450 : 805)
    const tri = await page.evaluate(() => bayline.renderer.info.render.triangles)
    console.log(name, info, tri)
    await page.screenshot({ path: output + '/' + name + '.jpg', quality: 96 })
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
