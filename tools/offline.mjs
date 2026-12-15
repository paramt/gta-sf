// Turn the production build into a self-contained document that also works under file://.
import { gzipSync } from 'node:zlib'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const streets = process.argv.includes('--streets')
const bundle = streets ? 'dist/streets' : 'dist'
const data = streets ? 'public' : 'dist'
const out = streets ? 'Bayline-Streets.html' : 'Bayline.html'
if (streets) {
  const { build } = await import('vite')
  await build({ build: { outDir: bundle, copyPublicDir: false } })
}
function path(file) {
  return (file.startsWith('/assets/') || file === '/index.html' ? bundle : data) + file
}
const source = (file) => readFileSync(path(file), 'utf8')
const encode = (file) => readFileSync(path(file)).toString('base64')
let page = source('/index.html')
page = page.replace(/<script type="module" crossorigin src="(.*?)"><\/script>/, (_, file) => {
  const js = source(file).replaceAll('</script', '<\\/script')
  return '<script type="module">' + js + '</script>'
})
page = page.replace(/<link rel="stylesheet" crossorigin href="(.*?)">/, (_, file) => {
  const styles = source(file).replace(
    /url\((\/assets\/[^)]+\.woff2?)\)/g,
    (_, font) => 'url(data:font/' + font.split('.').at(-1) + ';base64,' + encode(font) + ')',
  )
  return '<style>' + styles + '</style>'
})
page = page.replace('href="/bay.svg"', 'href="data:image/svg+xml;base64,' + encode('/bay.svg') + '"')
let embeds = '<script type="text/plain" id="notices">' + source('/notices.txt') + '</script>'
for (const file of readdirSync(data + '/models')) {
  if (!file.endsWith('.glb') || file === 'architecture-low.glb') continue
  embeds +=
    '<script id="model-' +
    file.slice(0, -4) +
    '" type="application/octet-stream">' +
    gzipSync(readFileSync(data + '/models/' + file), { level: 7 }).toString('base64') +
    '</script>'
}
for (const file of readdirSync(data + '/textures')) {
  if (!file.endsWith('.jpg')) continue
  embeds +=
    '<script id="scan-' +
    file.slice(0, -4) +
    '" type="application/octet-stream">' +
    encode('/textures/' + file) +
    '</script>'
}
for (const file of readdirSync(data + '/roofs')) {
  if (!/\.(webp|jpg)$/.test(file)) continue
  embeds +=
    '<script id="roof-' +
    file.split('.')[0] +
    '" type="application/octet-stream">' +
    encode('/roofs/' + file) +
    '</script>'
}
for (const file of readdirSync(data + '/city')) {
  if (file.endsWith('.bin'))
    embeds +=
      '<script id="tile-' +
      file.slice(0, -4) +
      '" type="application/octet-stream">' +
      encode('/city/' + file) +
      '</script>'
}
page = page.replace('</body>', () => embeds + '</body>')
writeFileSync(out, page)
console.log('Created offline ' + out + ' (' + (page.length / 1048576).toFixed(1) + ' MiB)')
