import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({
  server: { host: '127.0.0.1', port: 5197, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1420, height: 864 } })
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 750))
  })
  const remote = []
  page.on('request', (req) => {
    if (
      req.method() !== 'GET' ||
      (/^https?:/.test(req.url()) && !req.url().startsWith(server.resolvedUrls.local[0]))
    )
      remote.push(req.method() + ' ' + req.url().slice(0, 66))
  })
  async function start() {
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForFunction(() => window.bayline)
    await page.evaluate(() => {
      bayline.g.profile.carRadio = false
      bayline.g.profile.mute = true
      bayline.g.profile.night = 0
    })
  }
  const save = async (name) => {
    await page.waitForTimeout(490)
    await page.screenshot({ path: '/tmp/bh-' + name + '.jpg', quality: 96 })
  }
  async function visit() {
    await page.keyboard.press('m')
    await page.fill('#lookup', '136 Seal Rock Drive')
    const row = page.locator('#matches div').first()
    await row.getByText('3D', { exact: true }).click()
    await page.waitForSelector('#editHome')
    await page.click('#editHome')
    await page.waitForSelector('#design')
  }
  await start()
  const pos = await page.evaluate(() => [bayline.g.p.x, bayline.g.p.z])
  await visit()
  const inferred = await page.inputValue('#design')
  console.log('Address opened')
  await save('before')
  await page.locator('#wall').fill('#558679')
  await page.selectOption('#homeGarage', 'left')
  await page.selectOption('#design', 'Victorian')
  await page.waitForFunction(() => document.querySelector('#house output')?.textContent === 'Saved locally')
  await save('edited')
  await page.click('[aria-label="View from the right"]')
  await save('side')
  await page.setInputFiles('#homeFile', 'docs/house.jpg')
  await page.waitForSelector('.handle')
  const bounds = await page.locator('#register').boundingBox()
  const corners = [
    [0.356, 0.193],
    [0.68, 0.21],
    [0.684, 0.852],
    [0.356, 0.84],
  ]
  for (const [i, [x, y]] of corners.entries()) {
    const handle = page.locator('.handle').nth(i)
    const box = await handle.boundingBox()
    await page.mouse.move(box.x + 10, box.y + 10)
    await page.mouse.down()
    await page.mouse.move(bounds.x + x * bounds.width, bounds.y + y * bounds.height, { steps: 3 })
    await page.mouse.up()
    assert.ok(Math.abs((await handle.boundingBox()).x + 11 - bounds.x - x * bounds.width) < 3)
  }
  await save('pins')
  await page.click('#applyWall')
  await page.waitForFunction(() => bayline.scene.getObjectByName('Local house photo'))
  await page.selectOption('#profile', 'Right')
  await page.click('[title="Return to front view"]')
  await save('registered')
  console.log('Projected local crop')
  await page.click('[data-photo="KeyP"]')
  await page.waitForFunction(() => !bayline.g.photo)
  assert.deepEqual(await page.evaluate(() => [bayline.g.p.x, bayline.g.p.z]), pos)
  await page.waitForFunction(() => !bayline.scene.getObjectByName('Local house photo'))
  await start()
  await page.keyboard.press('m')
  await page.fill('#lookup', '136 Seal Rock Drive')
  await page.locator('#matches div').first().getByText('Travel', { exact: true }).click()
  await page.waitForFunction(
    () => !bayline.g.photo && !bayline.g.pause && bayline.scene.getObjectByName('Local house photo'),
  )
  await save('drive')
  await page.keyboard.press('f')
  await page.waitForFunction(() => bayline.g.walking)
  await page.keyboard.press('c')
  await save('walk')
  await page.keyboard.press('m')
  await page.fill('#lookup', '136 Seal Rock Drive')
  await page.locator('#matches div').first().getByText('3D', { exact: true }).click()
  await page.click('#editHome')
  await page.waitForFunction(() => bayline.scene.getObjectByName('Local house photo'))
  assert.equal(await page.inputValue('#profile'), 'Right')
  await page.click('#removeWall')
  await page.waitForFunction(() => !bayline.scene.getObjectByName('Local house photo'))
  assert.equal(await page.inputValue('#wall'), '#558679')
  assert.equal(await page.inputValue('#design'), 'Victorian')
  await page.click('#resetHome')
  await page.waitForFunction(() => document.querySelector('#resetHome').disabled)
  assert.equal(await page.inputValue('#design'), inferred)
  await page.click('#walkHere')
  await page.waitForFunction(() => !bayline.g.photo && bayline.g.walking && bayline.g.eyeLevel)
  await save('walk-here')
  await visit()
  await page.keyboard.press('Escape')
  await page.waitForSelector('#homeDetails', { state: 'hidden' })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !bayline.g.photo)
  await page.keyboard.press('m')
  await page.fill('#lookup', '684 48th Ave')
  await page.locator('#matches div').first().getByText('3D', { exact: true }).click()
  await page.click('#editHome')
  await page.waitForSelector('#addWall')
  assert.equal(await page.isVisible('#design'), false)
  await save('apartment')
  await page.setInputFiles('#homeFile', 'docs/house.jpg')
  await page.click('#applyWall')
  await page.waitForFunction(() => bayline.scene.getObjectByName('Local house photo'))
  await page.click('#resetHome')
  await page.waitForFunction(() => !bayline.scene.getObjectByName('Local house photo'))
  assert.deepEqual(remote, [])
  assert.deepEqual(errors, [])
  console.log('Local edits, reset, culling, reload and camera passed')
} finally {
  await browser.close()
  await server.close()
}
