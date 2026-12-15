// Capture the portable build with the network disabled. All navigation uses the visible HUD.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  headless: true,
  channel: process.env.BROWSER || 'chrome',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const context = await browser.newContext({ offline: true, viewport: { width: 1600, height: 930 } })
  const page = await context.newPage(),
    errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text().slice(0, 640))
      errors.push(m.text())
    }
  })
  await page.goto(pathToFileURL('Bayline.html').href)
  await page.waitForSelector('#loading', { state: 'hidden' })
  const key = (k) => page.keyboard.press(k)
  const click = async (label) => page.getByRole('button', { name: label, exact: true }).click()
  const save = async (name, pause = 400) => {
    await page.waitForTimeout(pause)
    await page.screenshot({ path: 'docs/' + name + '.jpg', quality: 93 })
    console.log(name)
  }
  const display = async (time, weather) => {
    await key('Escape')
    await click(time)
    await click(weather)
    await key('Escape')
    await page.waitForTimeout(1800)
  }
  await save('russian-hill', 1000)
  // Verify camera focus and capture a native-resolution in-engine frame.
  await key('p')
  await key('y')
  await key('y')
  await key('b')
  await key('b')
  await page.mouse.click(800, 651)
  await page.waitForSelector('#photo i:not([hidden])')
  await page.waitForTimeout(2400)
  const download = page.waitForEvent('download')
  await key('Enter')
  const shot = await download
  await shot.saveAs('docs/neon.jpg')
  console.log('neon')
  await key('y')
  await key('b')
  await key('p')
  await page.waitForTimeout(420)
  await key('m')
  await page.waitForSelector('#bigmap')
  await save('city')
  await page.click('#showSpots')
  await click('Golden Gate')
  await display('Sunset', 'Clear')
  await save('golden-gate', 1400)
  await key('m')
  await page.fill('#lookup', 'Powell and Market')
  await page.click('#matches button:last-child')
  await key('c')
  await key('c')
  await key('c')
  await display('Night', 'Rain')
  await save('windshield', 1500)
  await key('m')
  await page.click('#showVenues')
  await page.locator('#venues button').filter({ hasText: 'Pixel Pier' }).click()
  await page.waitForSelector('#interaction')
  await key('e')
  await page.waitForSelector('#hud.indoors')
  await save('arcade', 4400)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
