import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const server = await createServer({
  server: { port: 5195, host: '127.0.0.1', hmr: false, watch: null },
  logLevel: 'warn',
})
await server.listen()
const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
})

function standaloneIsCurrent() {
  if (!existsSync('Bayline.html')) return false
  const built = statSync('Bayline.html').mtimeMs
  const inputs = [
    'index.html',
    'tools/offline.mjs',
    'package-lock.json',
    'tools/geo/aerial-stats.json',
    'tools/geo/assessor-stats.json',
  ]
  for (const root of ['src', 'public']) {
    for (const path of readdirSync(root, { recursive: true })) inputs.push(root + '/' + path)
  }
  return inputs.every((path) => statSync(path).mtimeMs <= built)
}

const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.setDefaultTimeout(15000)
  const key = (k) => page.keyboard.press(k)
  const wait = (f) => page.waitForFunction(f)
  const click = (selector) => page.click(selector)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const start = async (url) => {
    await page.goto(url)
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 45000 })
    await page.waitForSelector('#hud')
  }
  await start(server.resolvedUrls.local[0])
  const startup = await page.evaluate(async () => {
    const { g } = window.bayline
    const { searchAddresses } = await import('/src/addresses.js')
    const { dist, nearest } = await import('/src/city.js')
    const [address] = searchAddresses('800 Indiana St', g.p)
    const t = performance.now()
    for (let i = 0; i < 36; i++) await new Promise(requestAnimationFrame)
    return {
      fps: Math.round(36000 / (performance.now() - t)),
      cars: g.actors.cars.filter((c) => c.active).length,
      street: nearest(g.p.x, g.p.z).road.name,
      fromAddress: dist(g.p, address.location),
      removedCars: g.actors.cars.filter((c) => ['taxi', 'police'].includes(c.model)).length,
      people: g.actors.crowd.filter((c) => c.active).length,
    }
  })
  console.log('Initial scene at 1280 × 800', startup)
  assert.ok(startup.cars > 10 && startup.people > 5)
  assert.equal(startup.street, 'Indiana St')
  assert.ok(startup.fromAddress < 3)
  assert.equal(startup.removedCars, 0)
  assert.equal(await page.locator('#stars, #chase').count(), 0)
  const player = page.locator('#bayfm')
  const paused = () => wait(() => document.getElementById('bayfm').paused)
  const playing = () =>
    wait(() => {
      const radio = document.getElementById('bayfm')
      return !radio.paused && radio.currentTime > 0 && radio.readyState >= 2
    })
  const joinStation = async (fraction) => {
    // Control only the random draw at tune-in, leaving street simulation alone.
    await player.evaluate((audio, offset) => {
      audio.addEventListener(
        'loadedmetadata',
        () => {
          const random = Math.random
          Math.random = () => offset
          setTimeout(() => (Math.random = random), 0)
        },
        { once: true },
      )
    }, fraction)
    await key('q')
    await playing()
    const drift = await player.evaluate(
      (audio, offset) => audio.currentTime - audio.duration * offset,
      fraction,
    )
    assert.ok(Math.abs(drift) < 1, 'Bay FM should join partway through the broadcast')
  }
  await joinStation(0.02)
  await wait(() => window.bayline.g.sound.radioLevels()?.some((level) => level > 40))
  await key('n')
  await page.getByText('Mission Traffic').waitFor()
  await click('#toast [data-tap="KeyN"]')
  await page.getByText(/Instinct.*Noah Shinn/).waitFor()
  await key('v')
  await paused()
  const position = await player.evaluate((audio) => audio.currentTime)
  await key('v')
  await playing()
  assert.ok((await player.evaluate((audio) => audio.currentTime)) >= position)
  await key('Escape')
  await paused()
  await click('#options button:has-text("Next radio segment")')
  await playing()
  await page.getByText('Normal Dad').waitFor()
  await key('p')
  await paused()
  await key('p')
  await playing()
  await key('f')
  await wait(() => window.bayline.g.walking)
  await paused()
  const exit = await page.evaluate(() => {
    const { t, sound } = window.bayline.g
    return { t, position: sound.radio.currentTime }
  })
  await page.waitForFunction((t) => window.bayline.g.t - t > 0.6, exit.t)
  await key('f')
  await wait(() => !window.bayline.g.walking)
  await playing()
  const elapsed = (await player.evaluate((audio) => audio.currentTime)) - exit.position
  assert.ok(elapsed > 0.5 && elapsed < 2, 'The station should keep time while on foot')
  await key('t')
  await paused()
  console.log('Bay FM random start, live re-entry, segment controls, mute, pause and photo mode passed.')
  await key('m')
  await click('#jobs button:has-text("Golden Gate Run")')
  await wait(() => window.bayline.g.action)
  await wait(() => window.bayline.g.actors.cars.some((c) => c.active && c.model === 'streetcar'))
  await page.keyboard.down('w')
  await wait(() => window.bayline.g.p.v > 15)
  await page.keyboard.up('w')
  await page.keyboard.down('a')
  await page.keyboard.down('Space')
  await wait(() => window.bayline.g.p.skid)
  await page.keyboard.up('Space')
  await page.keyboard.up('a')
  await key('r')
  await key('m')
  await page.waitForSelector('#bigmap')
  assert.equal(await page.locator('#jobs button').count(), 8)
  await click('#jobs button.selected')
  await page.waitForSelector('#overlay', { state: 'hidden' })
  await key('m')
  await page.waitForSelector('#bigmap')
  await page.locator('#bigmap').focus()
  await key('=')
  await key('ArrowDown')
  await key('0')
  await page.click('#bigmap', { position: { x: 80, y: 195 } })
  await wait(() => window.bayline.g.waypoint)
  await key('x')
  await wait(() => !window.bayline.g.waypoint)
  await key('g')
  await click('[aria-label="Marina blue"]')
  await page.getByText('Buy paint').click()
  await key('Escape')
  await page.waitForSelector('#overlay', { state: 'hidden' })
  await key('b')
  await wait(() => window.bayline.g.profile.weather === 1)
  await key('Escape')
  await page.getByRole('button', { name: 'Night', exact: true }).click()
  await page.getByRole('button', { name: 'Rain', exact: true }).click()
  await key('Escape')
  await page.waitForSelector('#overlay', { state: 'hidden' })
  await page.reload()
  await wait(() => window.bayline)
  assert.deepEqual(
    await page.evaluate(() => {
      const { paint, cash, night, weather, carRadio } = window.bayline.g.profile
      return [paint, cash, night, weather, carRadio]
    }),
    [1, 1700, 2, 2, false],
  )
  console.log(
    'Driving, drifting, walking, GPS, garage purchase, weather, time of day and save reload passed.',
  )

  const venues = await page.evaluate(async () => (await import('/src/city.js')).venues.map((v) => v.id))
  assert.equal(venues.length, 6)
  for (const [i, id] of venues.entries()) {
    await key('m')
    await click('#showVenues')
    await page.locator('#venues button').nth(i).click()
    await page.waitForSelector('#interaction')
    await key('e')
    await page.waitForSelector('#hud.indoors')
    assert.equal(await page.evaluate(() => window.bayline.g.inside.id), id)
    await key('f')
    await page.waitForSelector('#hud:not(.indoors)')
  }
  console.log('Map travel, entrance, interior rendering and exit passed.', venues)
  const jobs = await page.evaluate(async () => {
    const { g, keys } = window.bayline
    const { missions, tapes } = await import('/src/routes.js')
    const { reset } = await import('/src/dynamics.js')
    const tick = () => g.tick(1 / 90, keys)
    for (const m of missions) {
      const before = g.profile.cash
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
      if (g.action) throw Error(m.name + ' did not finish at its final checkpoint')
      if (!g.profile.best[m.name] || g.profile.cash < before + m.pay)
        throw Error('No payout for ' + m.name + ' / ' + g.message)
    }
    if (g.walking) g.interact()
    for (const { x, z } of tapes) {
      reset(g.p, x, z, 0)
      tick()
    }
    if (new Set(g.profile.found).size !== tapes.length) throw Error('Unreachable tape')
    return Object.keys(g.profile.best)
  })
  assert.equal(jobs.length, 8)
  console.log('Checkpoint simulation with live traffic and collectibles passed.', jobs)
  if (standaloneIsCurrent()) {
    await page.context().setOffline(true)
    await page.addInitScript(() => {
      localStorage.setItem('bayline.progress.v2', JSON.stringify({ radio: false }))
    })
    await start(pathToFileURL('Bayline.html').href)
    await joinStation(0.5)
    await page.getByText('Here Comes Another Bubble').waitFor()
    await key('n')
    await page.getByText('Stay', { exact: false }).waitFor()
    await player.evaluate((audio) => (audio.currentTime = audio.duration - 2))
    await page.getByText('Good Night, SF').waitFor()
    await page.getByText('The Young and the Vesting').waitFor()
    await key('t')
    await paused()
    await key('m')
    await click('#showSpots')
    await page
      .locator('#spots button')
      .filter({ hasText: /^Golden Gate$/ })
      .click()
    await wait(() => document.querySelector('#district').textContent === 'Golden Gate Bridge')
    await key('m')
    await page.waitForSelector('#bigmap')
    await wait(() => document.querySelector('#bigmap').getAttribute('aria-label')?.startsWith('Street'))
    await page.fill('#lookup', '#548')
    await page.locator('#matches div').first().getByText('View', { exact: true }).click()
    await wait(() =>
      document.querySelector('#bigmap').getAttribute('aria-description')?.includes('Salesforce Tower'),
    )
    await key('p')
    await page.waitForSelector('#photo:not([hidden])')
    await wait(() => document.querySelector('#photo span').textContent === 'Salesforce Tower')
    await page.waitForTimeout(350)
    await key('p')
    await page.waitForSelector('#hud:not([hidden])')
    assert.equal(await page.locator('#district').textContent(), 'Golden Gate Bridge')
    console.log(
      'Standalone HTML loaded offline. Radio, street map, search, fast travel and 3D preview passed.',
    )
  } else {
    console.log('Skipping offline test. Bayline.html is absent or older than its source files.')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
