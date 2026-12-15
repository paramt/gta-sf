// Exercise the self-contained street build without a dev server or Web APIs
// outside the local browser. Every screenshot here is a live game frame.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const out = process.env.OUT || '/tmp/bay-streets'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1512, height: 925 } })
  const urls = [],
    errors = []
  page.setDefaultTimeout(30000)
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) urls.push(r.url())
  })
  page.on('pageerror', (err) => {
    errors.push(err.message)
    console.error(err.message.slice(0, 220))
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 320))
  })
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('Bayline-Streets.html')).href)
  await page.waitForSelector('#hud', { state: 'visible' })
  assert.equal(await page.getAttribute('#bayfm', 'src'), null)
  const save = async (name) => {
    await page.waitForTimeout(536)
    await page.screenshot({ path: out + '/' + name + '.jpg', quality: 96 })
  }
  const key = (k) => page.keyboard.press(k)
  await key('m')
  const map = page.locator('#bigmap')
  await map.waitFor({ state: 'visible' })
  assert.match(await map.getAttribute('aria-label'), /^Street map/)
  assert.equal(await map.getAttribute('aria-keyshortcuts'), 'P')
  assert.equal(await page.getByText('USDA NAIP 2022').count(), 0)
  await save('city')
  await page.fill('#lookup', '#548')
  await page.locator('#matches div').first().getByText('View', { exact: true }).click()
  await page.waitForFunction(() =>
    document.querySelector('#bigmap').getAttribute('aria-description')?.includes('Salesforce Tower'),
  )
  await save('building-map')
  await key('m')
  await page.waitForSelector('#hud', { state: 'visible' })
  async function address(q) {
    await key('m')
    await page.fill('#lookup', q)
    const row = page.locator('#matches div').first()
    await row.getByText('3D', { exact: true }).click()
    await page.waitForSelector('#editHome')
    await page.waitForFunction((label) => document.querySelector('#photo span')?.textContent === label, q)
  }
  await address('1655 48th Ave')
  await key('h')
  await save('house')
  await key('h')
  await page.click('#editHome')
  await save('editor')
  await page.locator('#door').fill('#ab4725')
  await page.selectOption('#design', 'Mission')
  await page.click('#resetHome')
  await page.click('#editHome')
  await page.click('#walkHere')
  await page.waitForSelector('#hud', { state: 'visible' })
  await save('walking')
  await address('136 Seal Rock Dr')
  await page.click('[aria-label="View from the right"]')
  await key('h')
  await save('hill')
  await key('y')
  await page.waitForTimeout(1500)
  await save('sunset')
  await key('y')
  await page.waitForTimeout(1500)
  await save('night')
  await key('p')
  await address('80 San Pablo Ave')
  await key('y')
  await page.waitForTimeout(1500)
  await page.click('[aria-label="View from the left"]')
  await key('h')
  await save('garden')
  await key('h')
  await page.setViewportSize({ width: 415, height: 850 })
  await page.click('#editHome')
  await page.setInputFiles('#homeFile', 'docs/house.jpg')
  await page.waitForSelector('.handle')
  await save('mobile')
  await page.click('#applyWall')
  await page.waitForSelector('#removeWall')
  await page.click('#resetHome')
  assert.deepEqual(errors, [])
  assert.deepEqual(urls, [])
  console.log(
    'Offline address search, walking, weather lighting, house customisation and local file input passed. Screenshots saved in ' +
      out,
  )
} finally {
  await browser.close()
}
