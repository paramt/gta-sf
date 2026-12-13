import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const server = await createServer({ server: { port: 5195, host: '127.0.0.1' }, logLevel: 'warn' })
await server.listen()
const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
})
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.setDefaultTimeout(6000)
  const key = (k) => page.keyboard.press(k)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const start = async (url) => {
    await page.goto(url)
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 25000 })
  }
  await start(server.resolvedUrls.local[0])
  const fps = await page.evaluate(async () => {
    const now = performance.now()
    for (let i = 0; i < 48; i++) await new Promise(requestAnimationFrame)
    return Math.round(48000 / (performance.now() - now))
  })
  console.log('Average initial frame rate at 1280 × 800:', fps)
  await key('f')
  await page.waitForFunction(() => window.bayline.g.walking)
  await key('f')
  await page.waitForFunction(() => !window.bayline.g.walking)
  await key('e')
  await page.waitForFunction(() => window.bayline.g.action)
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.bayline.g.p.v > 15)
  await page.keyboard.up('w')
  await page.keyboard.down('a')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => window.bayline.g.p.skid)
  await page.keyboard.up('Space')
  await page.keyboard.up('a')
  await key('r')
  await key('m')
  await page.waitForSelector('#bigmap')
  await page.click('#jobs button:first-child')
  await page.waitForSelector('#overlay', { state: 'hidden' })
  await key('m')
  await page.click('#bigmap', { position: { x: 80, y: 195 } })
  await page.waitForFunction(() => window.bayline.g.waypoint)
  await key('x')
  await key('g')
  await page.click('[aria-label="Marina blue"]')
  await page.getByText('Buy paint').click()
  await key('Escape')
  await page.reload()
  await page.waitForFunction(() => window.bayline)
  assert.deepEqual(
    await page.evaluate(() => [window.bayline.g.profile.paint, window.bayline.g.profile.cash]),
    [1, 1700],
  )
  console.log('Driving, drifting, walking, map, garage purchase and save reload passed.')
  const jobs = await page.evaluate(async () => {
    const { g, keys } = window.bayline
    const { missions, tapes } = await import('/src/routes.js')
    const { reset } = await import('/src/dynamics.js')
    const tick = () => g.tick(1 / 90, keys)
    for (const m of missions) {
      g.start(m)
      for (let i = 1; i < m.path.length; i++) {
        if (g.onFootJob !== g.walking) {
          if (g.walking) reset(g.p, g.car.x + 2.1, g.car.z, 0)
          g.interact()
        }
        const { x, z } = m.path[i]
        reset(g.p, x, z, 0)
        tick()
        if (g.stage !== i + 1) throw Error(m.name + ' gate ' + i)
      }
      if (m.type === 'Escape' && g.stars) {
        for (let n = 0; g.action && n < 700; n++) {
          g.p.z += 0.45
          tick()
        }
      }
      if (!g.profile.best[m.name]) throw Error('No payout for ' + m.name)
    }
    if (g.walking) g.interact()
    const taxi = g.actors.cars.find((c) => c.model === 'taxi' && c.mode === 'park')
    g.interact()
    reset(g.p, taxi.x + 2, taxi.z, 0)
    g.interact()
    tick()
    if (g.nearby?.type !== 'Taxi fare') throw Error('Missing taxi fare')
    g.start(g.nearby)
    reset(g.p, g.target.x, g.target.z, 0)
    tick()
    if (g.action) throw Error('Taxi fare completion failed')
    for (const { x, z } of tapes) {
      reset(g.p, x, z, 0)
      tick()
    }
    if (g.profile.found.length !== 12) throw Error('Unreachable tape')
    g.travel({ x: 0, z: 0, angle: 0 })
    g.wanted(1)
    const before = g.profile.cash
    for (let i = 0; i < 1500 && g.stars; i++) tick()
    if (g.stars || g.profile.cash !== before - 250) throw Error('Police arrest failed')
    return Object.keys(g.profile.best)
  })
  console.log('Job progression via checkpoint simulation, taxi, collectibles and arrest passed.', jobs)
  if (existsSync('Bayline.html')) {
    await page.context().setOffline(true)
    await start(pathToFileURL('Bayline.html').href)
    await key('m')
    await page.waitForSelector('#bigmap')
    await page.click('#spots button:nth-child(2)')
    await page.waitForFunction(() => document.querySelector('#district').textContent === 'Presidio')
    console.log('Standalone HTML loaded offline, map and fast travel passed.')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
