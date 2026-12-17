import program from './radio.json'
import { nightSound } from './northSound.js'

// Engine harmonics, street sounds and 98.3 Bay FM.
export class AudioBus {
  hasStation = document.getElementById('bayfm')?.hasAttribute('src')
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume()
      return
    }
    if (!window.AudioContext) return
    const c = (this.ctx = new AudioContext())
    this.master = c.createGain()
    this.master.gain.value = 0
    this.master.connect(c.destination)
    const output = (this.street = c.createGain())
    output.connect(this.master)
    this.nightlife = nightSound(c, output)
    // Stream the mix to avoid decoding the entire broadcast at startup.
    this.radio = document.getElementById('bayfm')
    // Pick a time within the whole broadcast, including mid-conversation.
    const tuneIn = () => {
      this.radio.currentTime = Math.random() * this.radio.duration
    }
    if (this.radio.readyState) tuneIn()
    else this.radio.addEventListener('loadedmetadata', tuneIn, { once: true })
    this.meter = c.createAnalyser()
    this.meter.fftSize = 512
    this.meter.minDecibels = -72
    this.meter.maxDecibels = -13
    this.meter.smoothingTimeConstant = 0.6
    this.spectrum = new Uint8Array(this.meter.frequencyBinCount)
    c.createMediaElementSource(this.radio).connect(this.meter).connect(this.master)
    this.bank = []
    for (const type of ['triangle', 'sawtooth', 'sine', 'sine', 'sine']) {
      const o = c.createOscillator(),
        g = c.createGain()
      o.type = type
      g.gain.value = 0
      o.connect(g)
      g.connect(output)
      o.start()
      this.bank.push([o, g])
    }
    const buffer = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter()
    source.buffer = buffer
    source.loop = true
    this.noise = c.createGain()
    this.noise.gain.value = 0
    filter.type = 'bandpass'
    filter.frequency.value = 1100
    source.connect(filter)
    filter.connect(this.noise)
    this.noise.connect(output)
    source.start()
    this.voices = Array.from({ length: 3 }, () => {
      const tone = c.createOscillator(),
        gain = c.createGain(),
        pan = c.createStereoPanner()
      tone.type = 'triangle'
      tone.frequency.value = 66
      gain.gain.value = 0
      tone.connect(gain).connect(pan).connect(output)
      tone.start()
      return { tone, gain, pan }
    })
    function bed(type, hz) {
      const g = c.createGain(),
        f = c.createBiquadFilter()
      f.type = type
      f.frequency.value = hz
      g.gain.value = 0
      source.connect(f).connect(g).connect(output)
      return g
    }
    this.hiss = bed('bandpass', 3130)
    this.surf = bed('lowpass', 362)
    this.nextFoot = this.nextBird = this.nextBell = 0
  }
  get segment() {
    if (!this.radio?.readyState) return null
    const now = this.radio.currentTime
    return program.findLast((entry) => entry.start <= now)
  }
  nextSegment() {
    const current = this.segment
    if (!current) return
    const i = program.indexOf(current)
    this.radio.currentTime = program[(i + 1) % program.length].start
  }
  syncRadio(g) {
    if (!this.hasStation || !this.radio) return
    const playing =
      g.inCar && g.profile.carRadio && !g.profile.mute && !g.pause && !g.photo && !document.hidden
    if (playing === this.tuned) return
    this.tuned = playing
    this.street.gain.setTargetAtTime(playing ? 0.68 : 1, this.ctx.currentTime, 0.08)
    if (!playing) {
      this.radio.pause()
      this.tunedOutAt = g.t
      return
    }
    // Let the broadcast advance while away without streaming it in the background.
    // The game clock stops in menus and photo mode.
    if (this.tunedOutAt < g.t && Number.isFinite(this.radio.duration)) {
      this.radio.currentTime = (this.radio.currentTime + g.t - this.tunedOutAt) % this.radio.duration
    }
    this.radio.play().catch((error) => {
      // A quick toggle can cancel a play request before the MP3 is ready.
      if (error.name === 'AbortError') return
      g.profile.carRadio = false
      g.notify('Bay FM unavailable')
    })
  }
  radioLevels() {
    if (!this.tuned) return null
    this.meter.getByteFrequencyData(this.spectrum)
    return this.spectrum
  }
  note(hz, t, duration, vol, type = 'sine', end = hz) {
    const c = this.ctx,
      o = c.createOscillator(),
      g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(hz, t)
    if (end !== hz) o.frequency.exponentialRampToValueAtTime(end, t + duration)
    o.connect(g)
    g.connect(this.master)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    o.start(t)
    o.stop(t + duration + 0.01)
  }
  effect(key) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    if (key === 'door' || key === 'bump') {
      this.note(145, t, 0.22, 0.46, 'triangle', 29)
      this.note(100, t, 0.16, key === 'bump' ? 0.18 : 0.045, 'sawtooth', 24)
    } else {
      const seq = key === 'win' ? [440, 554, 659, 880, 1108] : key === 'fail' ? [294, 233, 165] : [660, 990]
      seq.forEach((f, i) => this.note(f, t + 0.095 * i, 0.32, 0.085))
    }
  }
  soundscape(g, t) {
    const p = g.p
    // Three moving voices share the noise bed and pan according to the camera.
    const cars = []
    let nearestBell = 52
    if (!g.inside)
      for (const a of g.actors.cars) {
        if (!a.active || a.mode !== 'traffic') continue
        const dx = a.x - p.x,
          dz = a.z - p.z
        if (Math.abs(dx) > 57 || Math.abs(dz) > 57) continue
        const d = Math.hypot(dx, dz)
        if (a.model === 'streetcar') nearestBell = Math.min(nearestBell, d)
        if (Math.abs(a.v) > 1.1 && d < 44) cars.push({ a, dx, dz, d })
      }
    cars.sort((a, b) => a.d - b.d)
    for (let i = 0; i < this.voices.length; i++) {
      const o = this.voices[i],
        car = cars[i]
      if (!car) {
        o.gain.gain.setTargetAtTime(0, t, 0.14)
        continue
      }
      const { a, d, dx, dz } = car
      const toward = (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / (d || 1)
      const base = a.model === 'bus' ? 47 : a.model === 'streetcar' ? 74 : 64
      const hz = (base + a.v * 2.17) * (1 + (toward * a.v) / 355)
      const pan = (dx * Math.cos(g.viewYaw || 0) - dz * Math.sin(g.viewYaw || 0)) / (d || 1)
      o.pan.pan.setTargetAtTime(Math.min(0.87, Math.max(-0.87, pan)), t, 0.075)
      o.tone.frequency.setTargetAtTime(hz, t, 0.1)
      const volume = Math.min(0.065, 0.8 / (13 + d * d * 0.23))
      o.gain.gain.setTargetAtTime(volume * (g.cockpit ? 0.65 : 1), t, 0.08)
    }
    if (nearestBell < 43 && t > this.nextBell && !g.pause) {
      this.nextBell = t + 7.7
      const strike = 0.084 * (1 - nearestBell / 54)
      for (const offset of [0, 0.17])
        for (const [d, f, v] of [
          [1.16, 816, 1],
          [0.72, 1376, 0.54],
          [0.48, 2303, 0.32],
        ])
          this.note(f, t + offset, d, strike * v)
    }
    if (g.walking && p.v > 1.55 && !p.air && !g.inside && t > this.nextFoot) {
      this.note(130, t, 0.102, 0.079, 'triangle', 47)
      this.note(470, t, 0.053, 0.014, 'sawtooth', 90)
      this.nextFoot = t + (p.v > 5.6 ? 0.245 : 0.361)
    }
    const waterfront = !g.inside && (p.y < 6 || p.z < -5060)
    if (waterfront && t > this.nextBird && !g.pause) {
      this.nextBird = t + 6.5 + Math.random() * 6
      for (const offset of [0, 0.4]) this.note(1030, t + offset, 0.44, 0.019, 'sine', 643)
    }
    const rain = g.profile.weather === 2
    this.hiss.gain.setTargetAtTime(rain ? (g.inside ? 0.016 : g.cockpit ? 0.079 : 0.142) : 0, t, 0.24)
    this.surf.gain.setTargetAtTime(waterfront ? 0.087 + 0.033 * Math.cos(g.t * 1.28) : 0.018, t, 0.34)
  }
  update(g, keys) {
    if (!this.ctx) return
    const t = this.ctx.currentTime,
      p = g.p
    this.master.gain.setTargetAtTime(
      g.pause || g.photo || g.profile.mute || document.hidden ? 0 : 0.48,
      t,
      0.035,
    )
    this.soundscape(g, t)
    this.nightlife.update(g, t)
    const speed = g.inside ? 0 : Math.abs(p.v)
    const hz = 31 + speed * 1.1 + (speed % 10.74) * 4.2 + (keys.up ? 7 : 0)
    const motor = g.walking || g.ride ? 0 : keys.up ? 0.15 : 0.078
    const sound = (index, hz, vol) => {
      const [o, gain] = this.bank[index]
      o.frequency.setTargetAtTime(hz, t, 0.066)
      gain.gain.setTargetAtTime(vol, t, 0.04)
    }
    sound(0, hz, motor)
    sound(1, hz * 2.01, motor * 0.22)
    sound(2, 389, keys.horn && !g.walking && !g.ride ? 0.29 : 0)
    sound(3, 659 + 200 * Math.sin(g.t * 6), g.stars ? 0.054 * clampGain(g.chase.nearest) : 0)
    sound(4, 810 + Math.sin(g.t * 39) * 80, p.skid ? 0.038 : 0)
    this.noise.gain.setTargetAtTime(p.skid ? 0.25 : 0.0018 * speed, t, 0.04)
    this.syncRadio(g)
  }
}
const clampGain = (d) => Math.max(0, Math.min(1, 1 - (d || 0) / 130))
