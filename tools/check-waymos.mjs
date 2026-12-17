// Verify the real traffic batches, then pose two actors in the game's photo mode.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const out = process.env.OUT || '/tmp/bay-waymos'
await mkdir(out, { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5198, hmr: false, watch: null },
  logLevel: 'error',
  plugins: [
    {
      name: 'silent-traffic-test',
      transformIndexHtml: (html) => html.replace(' src="/radio/bay-fm.mp3"', ''),
    },
  ],
})
await server.listen()
const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
})
try {
  const width = Number(process.env.WIDTH || 1296)
  const page = await browser.newPage({ viewport: { width, height: Math.round(width * 0.5625) } })
  const errors = []
  const report = (msg) => {
    errors.push(msg)
    console.error(msg.slice(0, 500))
  }
  page.on('pageerror', (e) => report(e.stack))
  page.on('console', (msg) => {
    if (msg.type() === 'error') report(msg.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.bayline && document.querySelector('#loading').hidden)
  const mix = await page.evaluate(() => {
    const { g, scene } = window.bayline
    const count = (group, active) => {
      const cars = g.actors.cars.filter((c) => c.group === group && (!active || c.active))
      return [cars.length, ...['ipace', 'ojai'].map((name) => cars.filter((c) => c.model === name).length)]
    }
    const batch = scene.getObjectByName('Motor traffic')
    return {
      moving: count('moving', false),
      parked: count('park', false),
      activeMoving: count('moving', true),
      activeParked: count('park', true),
      freeIndices: batch.unusedIndexCount,
      freeVertices: batch.unusedVertexCount,
    }
  })
  console.log(mix)
  assert.deepEqual(mix.moving, [72, 7, 7])
  assert.deepEqual(mix.parked, [113, 11, 12])
  const snap = (name) => page.screenshot({ path: out + '/' + name + '.jpg', quality: 96 })
  const enter = async (model, parked) => {
    await page.evaluate(
      async ({ model, parked }) => {
        const { g, keys } = window.bayline
        const { reset } = await import('/src/dynamics.js')
        const { venues, dist, spots } = await import('/src/city.js')
        g.travel(spots[0])
        g.tick(1 / 60, keys)
        g.interact()
        const car = g.actors.cars
          .filter(
            (c) =>
              c.active &&
              c.model === model &&
              !c.ended &&
              c.mode === (parked ? 'park' : 'traffic') &&
              !venues.some((v) => dist(v, c) < 9),
          )
          .sort((a, b) => dist(a, g.p) - dist(b, g.p))[0]
        if (!car) throw Error('No nearby ' + model)
        car.v = 0
        car.stopped = 6
        reset(g.p, car.x + 1.96 * Math.cos(car.yaw), car.z - 1.96 * Math.sin(car.yaw), car.yaw)
        g.camDir = car.yaw
      },
      { model, parked },
    )
    await page.waitForFunction((id) => window.bayline.g.transit?.model === id, model)
    await page.keyboard.press(parked ? 'f' : 'e')
    await page.waitForSelector('#waymoDialog[open]')
    assert.equal(await page.evaluate(() => window.bayline.g.car.model), 'hero')
    assert.equal(await page.evaluate(() => window.bayline.g.pickup.model), model)
  }
  async function choose(name) {
    await page.fill('#waymoSearch', name)
    await page.locator('#wmResults button').first().click()
    await page.waitForSelector('#wmMap')
  }
  for (const model of ['ipace', 'ojai']) {
    const mobile = model === 'ojai'
    if (mobile) await page.setViewportSize({ width: 390, height: 844 })
    await enter(model, false)
    await snap(model + '-search')
    await page.fill('#waymoSearch', 'xyzqmissing')
    assert.ok(await page.isVisible('#wmMessage'))
    await choose('710 Steiner St')
    await snap(model + '-review')
    await page.click('#wmStart')
    await page.waitForSelector('#waymoTrip')
    assert.equal(await page.textContent('#wmRate span'), '1×')
    await page.click('#wmRate')
    await page.waitForFunction(() => window.bayline.g.ride?.trip.rate === 4)
    await page.keyboard.press('m')
    await page.waitForSelector('#bigmap')
    await page.keyboard.press('m')
    await page.waitForSelector('#waymoTrip')
    await page.click('#wmChange')
    await choose('Ferry Building')
    await page.click('#wmStart')
    await page.waitForSelector('#waymoTrip')
    assert.equal(await page.textContent('#wmTarget'), 'Ferry Building')
    assert.equal(await page.textContent('#wmRate span'), '4×')
    await page.click('#wmRate')
    await page.waitForFunction(() => window.bayline.g.ride?.trip.rate === 8)
    await page.click('#wmRate')
    await page.waitForFunction(() => window.bayline.g.ride?.trip.rate === 1)
    await page.waitForTimeout(630)
    await snap(model + '-riding')
    await page.keyboard.press('f')
    await page.waitForFunction(() => window.bayline.g.walking && !window.bayline.g.ride)
    await enter(model, true)
    await choose('Coit Tower')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#waymoSearch')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !window.bayline.g.pause && window.bayline.g.walking)
    await page.keyboard.press('f')
    await page.waitForSelector('#waymoDialog[open]')
    await page.fill('#waymoSearch', mobile ? 'Coit Tower' : '710 Steiner Street')
    await page.keyboard.press('Enter')
    await page.waitForSelector('#wmMap')
    await page.keyboard.press('Enter')
    await page.waitForSelector('#waymoTrip')
    const result = await page.evaluate(() => {
      const { g, keys } = window.bayline,
        car = g.ride,
        trip = car.trip
      let maxJump = 0
      for (let i = 0; i < 30 * (trip.seconds * 2 + 300) && g.ride; i++) {
        const x = car.x,
          z = car.z
        g.tick(1 / 30, { ...keys, up: true, left: true })
        maxJump = Math.max(maxJump, Math.hypot(car.x - x, car.z - z))
        if (car.mode === 'controlled' || g.car === car) throw Error('Passenger received driving controls')
      }
      return {
        name: trip.name,
        ride: car.model,
        remaining: trip.remaining,
        walking: g.walking,
        maxJump,
        away: Math.hypot(g.p.x - trip.destination.x, g.p.z - trip.destination.z),
        notice: g.message,
      }
    })
    console.log(result)
    assert.ok(result.walking && result.remaining === 0)
    assert.ok(result.away < 14 && result.maxJump < 1.5)
    assert.match(result.notice, /^Arrived at /)
  }
  await page.setViewportSize({ width, height: Math.round(width * 0.5625) })
  await page.evaluate(async () => {
    const { g } = window.bayline
    const { spots } = await import('/src/city.js')
    g.toSpot(spots[0])
  })
  const capture = async (name, model, dx, dy, dz, fov, night = 0, spot = 5, turn = 0, offset = 0) => {
    await page.evaluate(
      async ({ model, dx, dy, dz, fov, night, spot, turn, offset }) => {
        const { g, photos } = window.bayline
        const { reset } = await import('/src/dynamics.js')
        const { spots } = await import('/src/city.js')
        const { x: x0, z: z0, angle: road } = spots[spot]
        const angle = road + (spot === 1 ? Math.PI : 0)
        const right = Math.cos(angle),
          s = Math.sin(angle)
        const x = x0 + s * offset,
          z = z0 + right * offset
        const at = (across, along) => [x + right * across + s * along, z + right * along - s * across]
        reset(g.p, x, z, angle)
        for (const car of [...g.actors.cars, ...g.actors.crowd]) car.active = false
        const place = (id, across, along) => {
          const actor = g.actors.cars.find((c) => c.model === id)
          reset(actor, ...at(across, along), angle - Math.sign(across) * turn)
          actor.active = true
          actor.mode = 'traffic'
          actor.suspension = 0
          actor.indicator = 0
        }
        if (model === 'both') {
          place('ipace', -1.86, turn ? -0.24 : 0.56)
          place('ojai', 1.86, turn ? 0.24 : -0.56)
        } else place(model, 0, 0)
        g.profile.night = night
        const [cx, cz] = at(dx, dz),
          cy = g.p.y + dy
        photos.open({
          x: cx,
          y: cy,
          z: cz,
          yaw: Math.atan2(cx - x, cz - z),
          pitch: Math.atan2(g.p.y + 1.01 - cy, Math.hypot(dx, dz)),
          fov,
        })
        photos.action('KeyH')
      },
      { model, dx, dy, dz, fov, night, spot, turn, offset },
    )
    await page.waitForTimeout(night ? 1600 : 620)
    await page.screenshot({ path: out + '/' + name + '.jpg', quality: 96 })
  }
  await capture('waymos', 'both', 0.09, 1.58, -10.92, 27, 0, 1, 0.384, 132)
  await capture('embarcadero', 'both', -4.9, 2.08, -9.42, 27)
  for (const id of ['ipace', 'ojai']) {
    await capture(id, id, -4.6, 1.78, -5.47, 29)
    await capture(id + '-rear', id, 4.7, 1.92, 5.2, 29)
    await capture(id + '-side', id, -7, 1.32, 0, 26)
  }
  await capture('night', 'both', 3.91, 1.78, 9.32, 28, 2, 9)
  // Photo mode measures vehicle detail from the camera, independently of the player.
  for (const [offset, level] of [
    [81, 2],
    [-81, 1],
  ]) {
    await page.evaluate((dx) => {
      const { camera, photos } = window.bayline
      camera.position.x += dx
      photos.open()
    }, offset)
    await page.waitForFunction((level) => {
      const cars = window.bayline.g.actors.cars.filter((c) => c.active && c.waymo)
      return cars.length === 2 && cars.every((c) => c.lod === level && c.casts === (level === 1))
    }, level)
  }
  assert.deepEqual(errors, [])
  console.log('Captured', out)
} finally {
  await browser.close()
  await server.close()
}
