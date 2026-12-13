import { chromium } from 'playwright'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
  ],
})
try {
  const page = await browser.newPage({
    viewport: { width: +process.env.W || 1440, height: +process.env.H || 900 },
  })
  page.on('pageerror', (e) => console.log(e))
  page.on('console', (msg) => console.log(msg.text().slice(0, 1600)))
  await page.goto(process.env.URL || 'http://localhost:5183/')
  await page.waitForTimeout(+process.env.D || 2000)
  await page.screenshot({
    path: '/tmp/' + (process.argv[2] || 'testsf') + '.jpg',
    quality: 93,
    timeout: 18000,
  })
} finally {
  await browser.close()
}
