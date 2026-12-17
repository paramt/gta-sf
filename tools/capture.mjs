// Shared live camera, performance, and offline checks for the neighborhood editions.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'

export async function capture({ district, file, folder, places, start, reverse, views, shots }) {
  const selected = process.argv.slice(2)
  const film = selected.includes('--film') || selected.includes('--proof')
  const reel = film && (await import('./capture-film.mjs'))
  const offline = selected.includes('--offline')
  const output = process.env.OUT || '/tmp/' + folder
  await mkdir(output, { recursive: true })
  const width = Number(process.env.WIDTH || 1280)
  const server = offline
    ? null
    : await createServer({
        server: { host: '127.0.0.1', port: Number(process.env.PORT || 5214), hmr: false, watch: null },
        logLevel: 'error',
      })
  await server?.listen()
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
  try {
    const page = await browser.newPage({ viewport: { width, height: Math.round((width * 9) / 16) } })
    const errors = []
    if (process.env.LDR)
      await page.addInitScript(() => {
        const get = WebGL2RenderingContext.prototype.getExtension
        WebGL2RenderingContext.prototype.getExtension = function (name) {
          return name === 'EXT_color_buffer_float' ? null : get.call(this, name)
        }
      })
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text())
        console.error(m.text().slice(0, 1600))
      }
      if (m.text().includes('GL_INVALID')) {
        errors.push(m.text())
        console.log(m.text().slice(0, 180))
      }
    })
    if (offline) {
      const network = []
      if (folder === 'north-beach')
        await page.addInitScript(() => {
          const decode = BaseAudioContext.prototype.decodeAudioData
          window.streetDecodes = []
          BaseAudioContext.prototype.decodeAudioData = function (...args) {
            const result = decode.apply(this, args)
            result.then((audio) => {
              window.streetDecodes.push(audio.duration)
            })
            return result
          }
        })
      page.on('request', (req) => {
        if (/^https?:/.test(req.url())) network.push(req.url())
      })
      await page.context().setOffline(true)
      await page.goto(pathToFileURL('Bayline-' + file + '.html').href, { timeout: 60000 })
      await page.locator('#loading').waitFor({ state: 'hidden', timeout: 60000 })
      await page.getByText(district, { exact: true }).first().waitFor({ state: 'visible' })
      assert.equal(await page.locator('#bayfm').getAttribute('src'), null)
      await page.waitForTimeout(1900)
      await page.screenshot({ path: output + '/opening.jpg', quality: 95 })
      const tour = folder === 'chinatown' || folder === 'dogpatch'
      const caption = (name) =>
        page.waitForFunction((name) => document.querySelector('#photo span').textContent === name, name)
      if (folder === 'dogpatch') {
        await page.keyboard.press('p')
        await page.locator('#startTour').click()
        await caption(places[0])
        await page.keyboard.press('[')
        await caption(places.at(-1))
        await page.keyboard.press(']')
        await caption(places[0])
        await page.keyboard.press('p')
      } else if (tour) {
        await page.keyboard.press('p')
        await page.locator('#startTour').click()
        await caption('Dragon Gate')
        await page.keyboard.press('[')
        await caption('Stockton Street Market')
        await page.locator('#chinaTour [data-photo="BracketRight"]').click()
        await caption('Dragon Gate')
        await page.keyboard.press(']')
        await caption('Sing Fat Building')
        await page.keyboard.press('p')
      } else if (folder === 'north-beach') {
        await page.keyboard.press('Shift')
        await page.waitForFunction(
          () =>
            window.streetDecodes.some((s) => s > 100 && s < 110) &&
            window.streetDecodes.some((s) => s > 270) &&
            window.streetDecodes.some((s) => s > 21 && s < 23),
        )
        await page.keyboard.press('Escape')
        await page.locator('#openSettings').click()
        await page.locator('#streetCredits summary').click()
        assert.equal(await page.locator('#streetCredits a:visible').count(), 8)
        await page.locator('#streetCredits p').last().scrollIntoViewIfNeeded()
        await page.screenshot({ path: output + '/music-credits.jpg', quality: 94 })
        await page.locator('#resume').click()
        await page.keyboard.press('p')
        await page.locator('#startTour').click()
        for (const venue of [
          'The Stinking Rose',
          'Hôtel Bohème',
          'Club Fugazi',
          'Broadway Marquee',
          'Tosca Cafe',
          'The Saloon',
          'North Beach',
        ]) {
          await caption(venue)
          assert.ok(await page.locator('#chinaTour .onFoot').isVisible(), venue + ' landing blocked')
          await page.keyboard.press(']')
        }
        await caption('The Stinking Rose')
        await page.keyboard.press('p')
        console.log('Street sound decoded offline and all seven nightlife stops passed')
      }
      await page.keyboard.down('w')
      await page.waitForFunction(() => parseInt(document.getElementById('num').textContent) > 12)
      await page.keyboard.up('w')
      for (let i = 0; i < 3; i++) await page.keyboard.press('c')
      await page.waitForTimeout(670)
      await page.screenshot({ path: output + '/cockpit.jpg', quality: 95 })
      for (const name of places) {
        await page.keyboard.press('m')
        await page.locator('#lookup').fill(name)
        const labels = await page
          .locator('#matches strong')
          .evaluateAll((rows) => rows.map((row) => row.firstChild.textContent))
        assert.equal(labels[0], name)
        assert.equal(labels.filter((label) => label === name).length, 1)
        await page.locator('#matches > div').first().getByText('3D', { exact: true }).click()
        await page.locator('#photo').waitFor()
        await caption(name)
        if (tour) {
          assert.ok(await page.locator('#chinaTour .onFoot').isVisible(), name + ' landing blocked')
          assert.ok(await page.evaluate(() => document.getElementById('photo').scrollWidth <= innerWidth))
        }
        if (name === district) {
          await page.keyboard.press('y')
          await page.keyboard.press('b')
        }
        await page.waitForTimeout(1000)
        await page.screenshot({ path: output + '/' + name + '.jpg', quality: 95 })
        if (tour) {
          await page.locator('#chinaTour .onFoot').click()
          await page.locator('#hud').waitFor()
          await page.locator('#speed').waitFor({ state: 'hidden' })
          await page.keyboard.down('w')
          await page.waitForTimeout(360)
          await page.keyboard.up('w')
          await page.waitForTimeout(450)
          await page.screenshot({ path: output + '/Walk ' + name + '.jpg', quality: 93 })
        } else await page.keyboard.press('p')
        await page.locator('#hud').waitFor()
      }
      if (folder === 'chinatown') {
        await page.keyboard.press('m')
        await page.locator('#lookup').fill('龍門牌坊')
        await page.locator('#matches > div').first().getByText('Travel', { exact: true }).click()
        await page.keyboard.press('c')
        await page.locator('#speed').waitFor()
        await page.waitForTimeout(650)
        await page.screenshot({ path: output + '/approach.jpg', quality: 95 })
        await page.keyboard.down('w')
        await page.waitForFunction(() => +document.getElementById('num').textContent > 39)
        await page.keyboard.up('w')
        await page.screenshot({ path: output + '/through.jpg', quality: 95 })
        console.log('Photo tour navigation, ' + places.length + ' walks and Dragon Gate drive passed')
      } else if (!tour) await page.keyboard.press('c')
      else console.log('Photo tour navigation and ' + places.length + ' walks passed')
      for (const destination of ['Russian Hill', district]) {
        await page.keyboard.press('m')
        await page.locator('#showSpots').click()
        await page.locator('#spots').getByText(destination, { exact: true }).click()
        await page.waitForFunction(
          (name) => document.getElementById('district').textContent === name,
          destination,
        )
        await page.waitForTimeout(550)
        await page.screenshot({ path: output + '/' + destination + ' drive.jpg', quality: 95 })
      }
      assert.deepEqual(network, [])
      console.log('Offline startup, driving, cockpit, search, 3D and weather passed')
      if (selected.includes('--compare')) {
        await page.goto(pathToFileURL('docs/' + folder + '/index.html').href)
        for (const [width, height] of [
          [1440, 900],
          [390, 844],
        ]) {
          await page.setViewportSize({ width, height })
          for (const tab of await page.locator('nav button').all()) {
            await tab.click()
            await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())))
            assert.equal(await tab.getAttribute('aria-pressed'), 'true')
          }
          await page.locator('nav button').first().click()
          await page.locator('#center').click()
          await page.locator('#slider').press('ArrowRight')
          assert.equal(await page.locator('#slider').inputValue(), '51')
          assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
          await page.screenshot({ path: output + '/viewer-' + width + '.jpg', quality: 91, fullPage: true })
        }
        console.log('Desktop and mobile comparison controls passed')
      }
    } else {
      if (film) await reel.useFrameClock(page)
      await page.route('**/radio/**', (route) => route.fulfill({ status: 204 }))
      const check = selected.includes('--nightlife')
      await page.goto(server.resolvedUrls.local[0] + (check ? '#north-beach' : ''))
      await page.waitForFunction(() => window.bayline && document.querySelector('#loading').hidden)
      console.log(
        await page.evaluate(() => {
          const gl = bayline.renderer.getContext(),
            ext = gl.getExtension('WEBGL_debug_renderer_info')
          bayline.g.profile.mute = true
          return [
            ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
            gl.drawingBufferWidth,
            gl.drawingBufferHeight,
          ]
        }),
      )
      if (check) {
        const { checkEvening } = await import('./check-evening.mjs')
        await checkEvening(page, output)
      } else if (film)
        await reel.record(page, output, selected.includes('--proof'), errors, {
          sound: selected.includes('--nights'),
          shots,
          file,
          district,
          street: start[3],
        })
      else
        for (const name of selected.length ? selected : Object.keys(views)) {
          const pose = Object.hasOwn(views, name) ? views[name] : name.split(',').map(Number)
          const data = await page.evaluate(
            async ({ pose, count, wet, name, startAt, district }) => {
              const { g, photos, renderer, keys } = bayline
              if (g.photo) photos.action('KeyP')
              const { streetSpot } = await import('/src/city.js')
              g.profile.night = pose?.[7] ?? (wet || name === 'nightdrive' ? 2 : name === 'golden' ? 1 : 0)
              g.profile.weather = pose?.[8] ?? (wet ? 2 : 0)
              g.toSpot(streetSpot(district, ...startAt))
              if (pose) g.tick(1 / 60, keys)
              if (pose) {
                const [x, y, z, u, v, w, fov] = pose
                photos.open({
                  x,
                  y,
                  z,
                  yaw: Math.atan2(x - u, z - w),
                  pitch: Math.atan2(v - y, Math.hypot(x - u, z - w)),
                  fov,
                })
                photos.action('KeyH')
              }
              const frame = () => new Promise(requestAnimationFrame)
              const start = await frame()
              for (let i = 0; i < 120; i++) if ((await frame()) - start > 1800 && i > 11) break
              const samples = []
              if (!pose && count > 0) {
                keys.up = true
                let last = await frame()
                for (let i = 0; i < count; i++) {
                  const now = await frame()
                  samples.push(now - last)
                  last = now
                }
                keys.up = false
              }
              const { calls, triangles } = renderer.info.render
              const mean = samples.reduce((a, b) => a + b, 0) / samples.length
              samples.sort((a, b) => a - b)
              return {
                calls,
                triangles,
                ...(samples.length
                  ? {
                      frames: samples.length,
                      fps: Math.round(10000 / mean) / 10,
                      medianMs: samples[Math.floor(samples.length * 0.5)],
                      p95Ms: samples[Math.floor(samples.length * 0.95)],
                    }
                  : {}),
              }
            },
            {
              pose,
              name,
              district,
              startAt: name === 'downhill' ? reverse : start,
              wet: ['wetdrive', 'arrival', 'downhill'].includes(name),
              count: name.includes('drive') ? Number(process.env.FRAMES || 100) : 0,
            },
          )
          console.log(name, data)
          if (process.env.PROFILE) {
            console.table(
              await page.evaluate(async () => {
                const { renderer } = bayline
                const draw = renderer.renderBufferDirect
                const stats = {}
                renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
                  const pass = camera.isOrthographicCamera
                    ? 'shadow'
                    : camera.layers.isEnabled(2)
                      ? camera.layers.isEnabled(3)
                        ? 'primary'
                        : 'probe'
                      : 'reflection'
                  const key = object.name || material.name || material.type
                  const stat = (stats[key] ??= { primary: 0, shadow: 0, probe: 0, reflection: 0, total: 0 })
                  const before = this.info.render.triangles
                  draw.call(this, camera, scene, geometry, material, object, group)
                  const n = this.info.render.triangles - before
                  stat[pass] += n
                  stat.total += n
                }
                await new Promise(requestAnimationFrame)
                renderer.renderBufferDirect = draw
                return Object.fromEntries(
                  Object.entries(stats)
                    .sort((a, b) => b[1].total - a[1].total)
                    .slice(0, 21),
                )
              }),
            )
          }
          await page.screenshot({ path: output + '/' + name + '.jpg', quality: 95 })
          assert.deepEqual(errors, [])
        }
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
    await server?.close()
  }
}
