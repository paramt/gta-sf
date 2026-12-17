import { rush } from './northTraffic.js'
import { clamp } from './city.js'
import { carTrack, crowdTrack, jazz } from './northRecords.js'

const stereoKey = (car) => car.group + '-' + car.id

// Work in world metres and camera yaw. Return just the audible sources, so
// the frame capture can drive the same spatial mix as the live audio graph.
export function streetMix(g, ear = g.p, yaw = g.viewYaw || 0) {
  const { nightlife } = g.city
  const rushHour = rush(ear, g.profile.night)
  if (!rushHour || g.inside) return []
  const mix = []
  let hubbub = 0,
    sum = 0,
    peak = 0
  const right = Math.cos(yaw),
    south = -Math.sin(yaw)
  const cab = g.cockpit
  const hour = g.profile.night === 2 ? 1 : 0.86
  function channel(source, role, track, key, phase = 0) {
    const dx = source.x - ear.x,
      dz = source.z - ear.z
    const dy = source.y != null && ear.y != null ? source.y - ear.y : 0
    const d = Math.sqrt(dx * dx + dz * dz + dy * dy)
    const car = role === 'car',
      door = role === 'door'
    const reach = car ? 68 : door ? 36 : 43
    if (d > reach) return
    const live = role === 'stage'
    const pan = clamp((dx * right + dz * south) / (d + 1), -0.88, 0.88)
    const behind = live && dx * source.nx + dz * source.nz > 1.2
    const radius = car ? 10.5 : live ? 7.5 : 8.6
    const gain =
      ((hour * (car ? 1.62 : live ? 1.3 : 0.95) * (1 - d / reach) ** 1.15) / (1 + (d / radius) ** 2)) *
      (behind ? 0.29 : 1) *
      (cab ? 0.64 : 1)
    if (gain < 0.008) return
    // Voices carry through an open window up close. Farther down the
    // street the lows carry through the bodywork long after the treble.
    const hz = car ? 12700 : live ? 14900 : 2400
    const rolloff = car ? 1 + (d / 9) ** 3 : 1 + (d / (live ? 14 : 7)) ** 2
    const cutoff = 125 + (hz / rolloff) * (cab ? 0.23 : behind ? 0.14 : 1)
    peak = Math.max(peak, gain)
    mix.push({ role, key, track, pan, gain, cutoff, phase })
  }
  for (const s of nightlife.stages) {
    if (!s.active) continue
    // Arrive partway through the performance, offset by whole measures.
    const beats = s.track === 1 ? 6 : 4
    const bars = 10 + (Math.floor(Math.abs(s.x)) % 5)
    channel(s, 'stage', s.track, s.name, (bars * beats * 60) / jazz[s.track].bpm)
  }
  for (const club of nightlife.clubs)
    if (club.active) channel(club, 'door', club.track, 'door-' + club.name, 25 + Math.abs(club.z % 38))
  for (const a of g.actors.cars) {
    if (
      a.active &&
      a.stereo &&
      a !== g.car &&
      (a.mode === 'park' || a.mode === 'traffic') &&
      rush(a, g.profile.night)
    ) {
      // Both releases have a full kick and vocal here. Stagger drivers
      // so passing two stereos does not double the same downbeat.
      const offset = 90 + (a.paintIndex % 13) * 2.75
      channel(a, 'car', carTrack(a.stereo), stereoKey(a), offset)
    }
  }
  // Make room for the loudest voice without snapping between sources on a
  // threshold. At the kerb there is still bass and a little top-end bleed.
  mix.sort((a, b) => b.gain - a.gain)
  mix.length = Math.min(mix.length, 4)
  for (const c of mix) {
    const weight = c.gain / peak
    c.gain *= c.role === 'car' ? 0.32 + 0.68 * weight : 0.16 + 0.84 * weight ** 2
    if (c.role !== 'stage') c.cutoff *= 0.3 + 0.7 * weight
    sum += c.gain
  }
  if (sum > 1.26) for (const c of mix) c.gain *= 1.26 / sum
  for (const group of nightlife.groups) {
    if (!group.active) continue
    const d2 = (group.x - ear.x) ** 2 + (group.z - ear.z) ** 2
    if (d2 < 55 ** 2) hubbub += Math.min(2.5, group.guests.length / 7) / (1 + d2 / 96)
  }
  for (const a of g.actors.crowd) {
    if (!a.active || a.bike) continue
    const d2 = (a.x - ear.x) ** 2 + (a.z - ear.z) ** 2
    if (d2 < 32 ** 2) hubbub += 0.064 / (1 + d2 / 150)
  }
  if (hubbub > 0.01)
    mix.push({
      role: 'crowd',
      key: 'sidewalk',
      track: crowdTrack,
      pan: 0,
      phase: 0,
      gain: hour * 0.147 * (1 - Math.exp(-hubbub)) * (cab ? 0.53 : 1),
      cutoff: cab ? 1070 : 4720,
    })
  return mix
}

// Muted channels retire after a short fade. Start a returning band at the
// corresponding point on the simulation clock, including after a pause.
export function mixer(context, output, buffers) {
  const voices = new Map()
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -8
  limiter.knee.value = 10
  limiter.ratio.value = 9
  limiter.attack.value = 0.003
  limiter.release.value = 0.19
  limiter.connect(output)
  function open(c, t, clock) {
    const player = context.createBufferSource()
    player.buffer = buffers[c.track]
    player.loop = true
    const gain = context.createGain(),
      filter = context.createBiquadFilter(),
      pan = context.createStereoPanner()
    gain.gain.value = 0
    pan.pan.value = c.pan
    filter.type = 'lowpass'
    filter.Q.value = -3
    filter.frequency.value = c.cutoff
    let meter
    if (c.role === 'car') {
      const sub = context.createBiquadFilter()
      sub.type = 'lowshelf'
      sub.frequency.value = 120
      sub.gain.value = 9
      // Read the boosted signal at the cones, before distance attenuation.
      meter = context.createAnalyser()
      meter.fftSize = 2048
      meter.smoothingTimeConstant = 0.38
      player.connect(sub).connect(meter).connect(filter)
    } else player.connect(filter)
    filter.connect(gain).connect(pan).connect(limiter)
    player.start(t, (clock + c.phase) % player.buffer.duration)
    const node = { player, filter, gain, pan, meter, start: t - clock, track: c.track }
    voices.set(c.key, node)
    return node
  }
  function fade(key, v, t) {
    v.gain.gain.setTargetAtTime(0, t, 0.034)
    v.player.stop(t + 0.2)
    voices.delete(key)
  }
  function place(channels, t, clock) {
    for (const [key, v] of voices)
      if (!channels.some((c) => c.key === key && v.track === c.track) || Math.abs(t - clock - v.start) > 0.23)
        fade(key, v, t)
    for (const c of channels) {
      if (!buffers[c.track]) continue
      const v = voices.get(c.key) || open(c, t, clock)
      v.gain.gain.setTargetAtTime(c.gain, t, 0.066)
      v.pan.pan.setTargetAtTime(c.pan, t, 0.048)
      v.filter.frequency.setTargetAtTime(c.cutoff, t, 0.06)
    }
  }
  // Only read the lowest FFT bins. Returning zero for a silent or distant
  // vehicle keeps its speakers at rest, even with the headlights on.
  const bins = new Float32Array(Math.ceil((125 * 2048) / context.sampleRate))
  function bass(car) {
    const meter = voices.get(stereoKey(car))?.meter
    if (!meter) return 0
    meter.getFloatFrequencyData(bins)
    let peak = -60
    for (let i = 1; i < bins.length; i++) peak = Math.max(peak, bins[i])
    return clamp((peak + 39) / 28, 0, 1) ** 2
  }
  return { place, voices, bass }
}
