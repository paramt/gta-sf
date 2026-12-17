// Turn the production build into a self-contained document that also works under file://.
import { gzipSync } from 'node:zlib'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { soundIds } from '../src/northRecords.js'
const edition = ['dogpatch', 'chinatown', 'north-beach'].find((name) => process.argv.includes('--' + name))
const name = edition === 'dogpatch' ? 'Dogpatch' : edition === 'chinatown' ? 'Chinatown' : 'North Beach'
const streets = edition || process.argv.includes('--streets')
const bundle = edition ? 'dist/' + edition : streets ? 'dist/streets' : 'dist'
const data = streets ? 'public' : 'dist'
const out = edition
  ? 'Bayline-' + name.replaceAll(' ', '-') + '.html'
  : streets
    ? 'Bayline-Streets.html'
    : 'Bayline.html'
if (streets) {
  const { build } = await import('vite')
  await build({ mode: edition || 'production', build: { outDir: bundle, copyPublicDir: false } })
}
function path(file) {
  return (file.startsWith('/assets/') || file === '/index.html' ? bundle : data) + file
}
const source = (file) => readFileSync(path(file), 'utf8')
const encode = (file) => readFileSync(path(file)).toString('base64')
let page = source('/index.html')
if (edition)
  page = page.replace('<title>Bayline — San Francisco</title>', '<title>Bayline — ' + name + '</title>')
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
if (streets) page = page.replace('src="/radio/bay-fm.mp3"', '')
else
  page = page.replace(
    'src="/radio/bay-fm.mp3"',
    'src="data:audio/mpeg;base64,' + encode('/radio/bay-fm.mp3') + '"',
  )
let embeds = '<script type="text/plain" id="notices">' + source('/notices.txt') + '</script>'
for (const id of soundIds) {
  const mp3 = readFileSync('src/sounds/' + id + '.mp3').toString('base64')
  embeds += '<script type="text/plain" id="sound-' + id + '">data:audio/mpeg;base64,' + mp3 + '</script>'
}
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
