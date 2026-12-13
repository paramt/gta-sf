// Turn the production build into a self-contained document that also works under file://.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const source = (file) => readFileSync('dist' + file, 'utf8')
const encode = (file) => readFileSync('dist' + file).toString('base64')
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
for (const file of readdirSync('dist/models')) {
  if (!file.endsWith('.glb')) continue
  embeds +=
    '<script id="model-' +
    file.slice(0, -4) +
    '" type="application/octet-stream">' +
    encode('/models/' + file) +
    '</script>'
}
page = page.replace('</body>', () => embeds + '</body>')
writeFileSync('Bayline.html', page)
console.log('Created offline Bayline.html (' + (page.length / 1048576).toFixed(1) + ' MiB)')
