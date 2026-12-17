import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  server: { host: '127.0.0.1', port: 5191, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 810 } })
  page.setDefaultTimeout(13000)
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      console.log(msg.text().slice(0, 680))
      errors.push(msg.text())
    }
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.bayline)
  const key = (k) => page.keyboard.press(k)
  const save = async (id) => {
    await page.waitForTimeout(350)
    await page.screenshot({ path: '/tmp/tour-' + id + '.jpg', quality: 95 })
  }
  await save('street')
  const start = await page.evaluate(() => [bayline.g.p.x, bayline.g.p.z])
  for (const [query, shot, details] of [
    ['#548', 'tower', true],
    ['Painted Ladies', 'painted', false],
    ['#13919', 'residential', true],
    ['Transamerica Pyramid', 'skyline', false],
  ]) {
    await key('m')
    await page.waitForSelector('#bigmap')
    await page.fill('#lookup', query)
    const row = page.locator('#matches div').first()
    if (details) {
      await row.getByText('View', { exact: true }).click()
      await page.waitForFunction(() =>
        document.querySelector('#bigmap')?.getAttribute('aria-description')?.includes('footprint'),
      )
      await save('map-' + shot)
      await key('p')
    } else {
      await row.getByText('3D', { exact: true }).click()
    }
    await page.waitForFunction(() => bayline.g.photo && !bayline.g.pause)
    await key('h')
    await page.waitForTimeout(295)
    await save(shot)
    await key('p')
    await page.waitForFunction(() => !bayline.g.photo && !bayline.g.pause)
    assert.deepEqual(await page.evaluate(() => [bayline.g.p.x, bayline.g.p.z]), start)
  }
  await key('p')
  await page.mouse.click(683, 547)
  await page.waitForFunction(() => window.bayline.g.lens.aperture === 1)
  await key('f')
  await page.waitForFunction(() => window.bayline.g.lens.aperture === 2)
  await save('portrait')
  await key('p')
  // Hyde Street has a cable car stop near the Russian Hill travel point.
  await key('m')
  await page.click('#showSpots')
  await page.locator('#spots').getByText('Russian Hill', { exact: true }).click()
  await page.waitForFunction(() => bayline.g.actors.cars.some((c) => c.active && c.model === 'streetcar'))
  await key('f')
  await key('c')
  await save('walking')
  await key('c')
  await page.evaluate(() => {
    const { g } = window.bayline
    const ride = g.actors.cars.find((c) => c.active && c.transit && c.model === 'streetcar')
    g.p.x = ride.x + 2.2
    g.p.z = ride.z
    g.p.y = ride.y
  })
  await page.waitForFunction(() => window.bayline.g.transit)
  await key('e')
  await page.waitForFunction(() => window.bayline.g.ride)
  await save('rail')
  await key('f')
  await page.waitForFunction(() => !window.bayline.g.ride && window.bayline.g.walking)
  await key('m')
  await page.fill('#lookup', 'Powell & Market')
  await page.waitForSelector('#matches button')
  await save('search')
  await page.click('#matches button:last-child')
  await page.waitForFunction(() => !window.bayline.g.walking && !window.bayline.g.pause)
  await save('market')
  await key('p')
  await page.keyboard.down('Shift')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => window.bayline.camera.position.y > 300)
  await page.keyboard.up('Space')
  await page.keyboard.up('Shift')
  await page.mouse.move(830, 190)
  await page.mouse.down()
  await page.mouse.move(997, 330)
  await page.mouse.up()
  await save('air')
  await key('y')
  await page.waitForTimeout(1180)
  const saveEvent = page.waitForEvent('download')
  await key('Enter')
  const capture = await saveEvent
  await capture.saveAs('/tmp/tour-sunset.jpg')
  await page.waitForFunction(() => window.bayline.renderer.domElement.width === 1360)
  await key('p')
  await key('m')
  await page.fill('#lookup', 'Coit Tower')
  await page.click('#matches button:first-of-type')
  await page.waitForFunction(() => window.bayline.g.waypoint)
  await key('x')
  await key('c')
  await key('c')
  await key('c')
  await save('driver')
  await key('b')
  await key('b')
  await page.waitForTimeout(1600)
  await save('driver-rain')
  assert.equal(errors.length, 0)
  console.log('Walk, transit, search, travel, aerial photo export and GPS passed.')
} finally {
  await browser.close()
  await server.close()
}
