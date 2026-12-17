// node tools/compare-fps.mjs /path/to/pre-optimization-checkout [output-folder]
// Both checkouts must have the neighborhood assets. Keep the GPU tests serial.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { useFrameClock } from './capture-film.mjs'
import { northWalk, shopViews } from '../src/northWalk.js'
import { ctWalk } from '../src/ctWalk.js'
import { shots as northFilm } from './north-film.mjs'
import { shots as chinaFilm } from './chinatown-film.mjs'

if (!process.argv[2]) throw Error('Pass the original game directory as the first argument.')
const before = resolve(process.argv[2])
const current = resolve(import.meta.dirname, '..')
const out = resolve(process.argv[3] || 'docs/performance')
const viewport = { width: 1440, height: 850 }
const deviceScaleFactor = 2
const seed = 124

function street(id, name, hour, wet = false, pose, car) {
  const stop = northWalk.get(name) || ctWalk.get(name)
  return { id, name, hour, wet, pose: pose || stop.pose, car: car || stop.car, foot: stop?.foot }
}
function drive(id, name, shots, cut, road) {
  const { origin, hour = 0, wet = false, speed, dashboard = false } = shots.find((s) => s.name === cut)
  return { id, name, hour, wet, speed, dashboard, car: [...origin, road] }
}
const routes = {
  'north-beach': [
    street('square', 'Washington Square', 0, false, [2635, 26.3, -3950, 2619, 48, -4050, 50], [2690, -3914, 0.85, 'Columbus Ave']),
    street('liguria', 'Liguria Bakery', 0, false, shopViews.get(78), [2700, -4040, -1.45, 'Filbert St']),
    street('fugazi', 'Club Fugazi', 0),
    street('molinari', 'Molinari Delicatessen', 0, false, shopViews.get(23), [2813, -3755, 0.85, 'Columbus Ave']),
    drive('green', 'Columbus at Green', northFilm, 'sunset', 'Columbus Ave'),
    street('sentinel', 'Sentinel Building', 1, false, [3066, 20, -3527, 3076, 24.3, -3508, 80], [2997, -3595, -2.28, 'Columbus Ave']),
    street('boheme', 'Hôtel Bohème', 1),
    street('rose', 'The Stinking Rose', 2),
    street('saloon', 'The Saloon', 2),
    street('tosca', 'Tosca Cafe', 2),
    street('condor', 'Condor Club', 2, false, shopViews.get('3161/9/0'), [2948, -3650, 1.72, 'Broadway']),
    street('columbus', 'Columbus Avenue', 2, false, northWalk.get('North Beach').pose, [2813, -3755, 0.85, 'Columbus Ave']),
    street('marquee', 'Broadway Marquee', 2, true),
    drive('park-drive', 'Columbus by the park', northFilm, 'cockpit', 'Columbus Ave'),
    drive('broadway-drive', 'Approach to Broadway', northFilm, 'last', 'Columbus Ave'),
  ],
  chinatown: [
    drive('california', 'Grant at California', chinaFilm, 'drive', 'Grant Ave'),
    street('sing-fat', 'Sing Fat Building', 0),
    street('sing-chong', 'Sing Chong Building', 0),
    street('cathedral', "Old Saint Mary's Cathedral", 0),
    street('portsmouth', 'Portsmouth Square', 0),
    street('stockton', 'Stockton Street Market', 0),
    street('waverly', 'Waverly Place', 1),
    street('eastern', 'Eastern Bakery', 1),
    street('ross', 'Ross Alley', 1),
    street('cookie', 'Golden Gate Fortune Cookie Factory', 2),
    street('buddha', 'Buddha Lounge', 2),
    street('dragon', 'Dragon Gate', 2, true),
    street('lanterns', 'Grant Avenue lanterns', 2, true, ctWalk.get('Chinatown').pose, ctWalk.get('Chinatown').car),
    drive('clay', 'Grant at Clay', chinaFilm, 'cockpit', 'Grant Ave'),
    drive('jackson', 'Grant toward Jackson', chinaFilm, 'night', 'Grant Ave'),
  ],
}

// In the page, keep gameplay, HUD and simulation active. Photo mode would
// silently switch the new renderer to Quality. Only move the street camera.
async function prepare({ mode, stills }) {
  const { streetSpot } = await import('/src/city.js')
  const { g, camera, renderer, keys } = window.bayline
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const original = g.draw.bind(g)
  let scene, now = performance.now(), pan
  if (mode === 'quality') g.profile.graphics = 2
  g.draw = (...args) => {
    if (!scene?.pose) return original(...args)
    const [x, y, z, a, b, c, fov] = scene.pose
    g.camDir = Math.atan2(x - a, z - c) + pan
    original(...args)
    camera.position.set(x, y, z)
    camera.rotation.set(Math.atan2(b - y, Math.hypot(x - a, z - c)), g.camDir, 0, 'YXZ')
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
  const step = (ms) => window.nextDraw((now += ms))
  const next = () => new Promise(requestAnimationFrame)
  window.runView = async (s) => {
    scene = s
    pan = 0
    keys.up = false
    g.profile.night = s.hour
    g.profile.weather = s.wet ? 2 : 0
    g.view = s.dashboard ? 3 : 0
    const spot = streetSpot(s.name, ...s.car)
    if (s.pose) {
      const [x, , z] = s.pose
      g.walkHere({ p: { x: s.foot?.[0] ?? x, z: s.foot?.[1] ?? z }, spot, yaw: 0, pitch: 0 }, s.name)
      if (!g.walking) throw Error('Failed to enter street view')
    } else g.toSpot(spot)
    // Let lighting changes finish and stream in terrain before sampling.
    for (let i = 0; i < 28; i++) step(100)
    for (let i = 0; i < 5; i++) step(1000 / 60)
    if (stills) {
      if (s.speed) g.p.v = s.speed
      // Let the vehicle crossing the lens on California Street clear the view.
      const framesToCapture = s.id === 'cathedral' ? 90 : 30
      for (let i = 0; i < framesToCapture; i++) {
        keys.up = !!s.speed && g.p.v < 14
        step(1000 / 30)
      }
      return {
        pose: [...camera.position, ...camera.quaternion, camera.fov],
        image: renderer.domElement.toDataURL('image/webp', 0.985).split(',')[1],
      }
    }
    // Drain the warmup draws. All measured frames follow native animation
    // callbacks and real elapsed time. No screenshots or readbacks here.
    gl.finish()
    const warm = performance.now()
    let last = await next()
    do {
      const stamp = await next()
      step(stamp - last)
      last = stamp
    } while (performance.now() - warm < 480)
    if (s.speed) g.p.v = s.speed
    const start = [g.p.x, g.p.z]
    const duration = s.speed ? 4000 : 3000
    const times = [performance.now()], deltas = []
    let calls = 0, triangles = 0, first = 0, peak = 0
    do {
      const stamp = await next()
      if (s.speed) keys.up = g.p.v < 14
      else pan = 0.15 * Math.sin(2 * Math.PI * (stamp - times[0]) / duration)
      step(stamp - last)
      last = stamp
      const end = performance.now()
      const stats = renderer.info.render
      if (g.pause || g.inside || g.photo || !stats.calls) throw Error('Gameplay stopped rendering')
      calls += stats.calls
      triangles += stats.triangles
      deltas.push(end - times.at(-1))
      times.push(end)
      while (times[first] <= end - 1000) first++
      if (end - times[0] >= 1000) peak = Math.max(peak, times.length - first)
    } while (times.at(-1) - times[0] < duration)
    const frames = deltas.length
    const ms = times.at(-1) - times[0]
    deltas.sort((a, b) => a - b)
    return {
      frames, ms: +ms.toFixed(2), fps: +(1000 * frames / ms).toFixed(2), peak,
      p95: +deltas[Math.ceil(frames * 0.95) - 1].toFixed(2),
      draws: Math.round(calls / frames), triangles: Math.round(triangles / frames),
      buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      distance: +Math.hypot(g.p.x - start[0], g.p.z - start[1]).toFixed(2),
    }
  }
  return debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
}

// The offline viewer loads a compact script so it also works on file://.
// Retain the individual runs and export their unaggregated results as CSV.
async function report() {
  const modes = ['before', 'after', 'quality']
  const load = async (mode, district) => JSON.parse(await readFile(resolve(out, mode, district + '.json'), 'utf8'))
  const data = { viewport, deviceScaleFactor, seed, buffer: {}, scenes: [] }
  const csv = [[
    'Neighborhood', 'Scene', 'Camera', 'Time', 'Weather', 'Renderer', 'Width', 'Height',
    'Mean FPS', 'Peak 1s FPS', 'P95 frame ms', 'Mean draws', 'Mean triangles',
    'Frames', 'Elapsed ms', 'Displacement m',
  ]]
  for (const district of Object.keys(routes)) {
    const [runs, poses] = await Promise.all([
      Promise.all(modes.map((mode) => load(mode, district))),
      Promise.all(['before', 'after'].map((mode) => load(mode, district + '-poses'))),
    ])
    data.gpu ??= runs[0].gpu
    data.chrome ??= runs[0].chrome
    for (const [i, run] of runs.entries()) {
      assert.equal(run.chrome, data.chrome)
      assert.equal(run.gpu, data.gpu)
      assert.equal(run.seed, seed)
      assert.deepEqual(run.viewport, viewport)
      assert.equal(run.deviceScaleFactor, deviceScaleFactor)
      assert.equal(run.samples.length, routes[district].length)
      assert.equal(run.mode, modes[i])
      assert.equal(run.district, district)
    }
    for (const [i, view] of routes[district].entries()) {
      const { id, name, hour, wet, speed, dashboard } = view
      const place = {
        district, id, name, camera: dashboard ? 'Cockpit' : speed ? 'Chase' : 'Street',
        time: ['Day', 'Sunset', 'Night'][hour], weather: wet ? 'Rain' : 'Clear',
      }
      const [a, b] = poses.map((p) => p[i])
      assert.equal(a.id, id)
      assert.equal(b.id, id)
      assert.ok(Math.hypot(...a.pose.slice(0, 3).map((x, k) => x - b.pose[k])) < 0.05, id)
      assert.ok(a.pose.slice(3).every((x, k) => Math.abs(x - b.pose[k + 3]) < 0.02), id)
      for (const run of runs) {
        const row = run.samples[i]
        const { mode } = run
        for (const [key, value] of Object.entries(view)) assert.deepEqual(row[key], value)
        assert.ok(row.ms >= (speed ? 4000 : 3000))
        assert.ok(row.frames > 0 && row.draws > 0 && row.triangles > 0)
        data.buffer[mode] ??= row.buffer
        assert.deepEqual(row.buffer, data.buffer[mode])
        const { fps, peak, p95, draws, triangles, frames, ms, distance } = row
        place[mode] = { fps, peak, p95, draws }
        csv.push([
          district === 'north-beach' ? 'North Beach' : 'Chinatown', name,
          place.camera, place.time, place.weather,
          { before: 'Before', after: 'Max FPS', quality: 'Quality' }[mode],
          ...row.buffer, fps, peak, p95, draws, triangles, frames, ms, distance,
        ])
      }
      data.scenes.push(place)
    }
  }
  assert.deepEqual(data.buffer.before, data.buffer.quality)
  assert.ok(data.buffer.after[0] < data.buffer.before[0])
  const escape = (x) => typeof x === 'number' ? x : '"' + x.replaceAll('"', '""') + '"'
  await Promise.all([
    writeFile(resolve(out, 'results.js'), 'window.baylineResults = ' + JSON.stringify(data, null, 2) + '\n'),
    writeFile(resolve(out, 'results.csv'), csv.map((row) => row.map(escape).join(',')).join('\r\n') + '\r\n'),
  ])
  console.log('Verified ' + data.scenes.length + ' comparisons in ' + out)
}

const browser = !process.env.REPORT_ONLY && await chromium.launch({
  channel: 'chrome',
  args: ['--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
})
async function run(district, mode, stills) {
  const root = mode === 'before' ? before : current
  const server = await createServer({
    root, server: { host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error',
  })
  const page = await browser.newPage({ viewport, deviceScaleFactor })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().includes('GL_INVALID')) errors.push(msg.text().slice(0, 400))
  })
  try {
    await server.listen()
    await useFrameClock(page)
    await page.addInitScript((state) => {
      window.AudioContext = undefined
      Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296)
    }, seed)
    await page.goto(server.resolvedUrls.local[0] + '#' + district)
    await page.waitForFunction(() => window.nextDraw && window.bayline, null, { timeout: 90000 })
    const gpu = await page.evaluate(prepare, { mode, stills })
    const folder = resolve(out, mode)
    await mkdir(folder, { recursive: true })
    const samples = []
    for (const scene of routes[district]) {
      const result = await page.evaluate((s) => window.runView(s), scene)
      if (errors.length) throw Error(errors.join(' / '))
      if (stills) {
        await writeFile(resolve(folder, scene.id + '.webp'), Buffer.from(result.image, 'base64'))
        delete result.image
      }
      samples.push({ ...scene, ...result })
      console.log(mode, scene.id, stills ? 'captured' : [result.fps, 'fps', result.peak, 'peak', result.distance, 'm'].join(' '))
    }
    const file = district + (stills ? '-poses' : '') + '.json'
    if (stills) {
      await writeFile(resolve(folder, file), JSON.stringify(samples.map(({ id, pose }) => ({ id, pose }))))
    } else {
      const summary = { gpu, chrome: browser.version(), viewport, deviceScaleFactor, seed, mode, district, samples }
      await writeFile(resolve(folder, file), JSON.stringify(summary, null, 2) + '\n')
    }
  } finally {
    await page.close()
    await server.close()
  }
}
try {
  if (browser && !process.env.TIMINGS_ONLY) {
    for (const district of Object.keys(routes)) {
      for (const mode of ['before', 'after']) await run(district, mode, true)
    }
  }
  if (browser && !process.env.STILLS_ONLY) {
    // Reverse the order for the other neighborhood. Quality is an extra
    // control with the old pixel budget and lighting refresh settings.
    for (const mode of ['before', 'after']) await run('north-beach', mode, false)
    for (const mode of ['after', 'before']) await run('chinatown', mode, false)
    for (const district of Object.keys(routes)) await run(district, 'quality', false)
  }
} finally {
  if (browser) await browser.close()
}
if (!process.env.STILLS_ONLY) await report()
