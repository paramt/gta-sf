// Engine harmonics, street sounds and an original, sequenced FM station.
export class AudioBus {
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume()
      return
    }
    if (!window.AudioContext) return
    const c = (this.ctx = new AudioContext())
    const output = (this.master = c.createGain())
    output.gain.value = 0
    output.connect(c.destination)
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
    this.beat = 0
    this.next = 0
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
  update(g, keys) {
    if (!this.ctx) return
    const t = this.ctx.currentTime,
      p = g.p
    this.master.gain.setTargetAtTime(g.pause || g.profile.mute || document.hidden ? 0 : 0.48, t, 0.035)
    const speed = Math.abs(p.v)
    const hz = 31 + speed * 1.1 + (speed % 10.74) * 4.2 + (keys.up ? 7 : 0)
    const motor = g.walking ? 0 : keys.up ? 0.15 : 0.078
    const sound = (index, hz, vol) => {
      const [o, gain] = this.bank[index]
      o.frequency.setTargetAtTime(hz, t, 0.066)
      gain.gain.setTargetAtTime(vol, t, 0.04)
    }
    sound(0, hz, motor)
    sound(1, hz * 2.01, motor * 0.22)
    sound(2, 389, keys.horn && !g.walking ? 0.29 : 0)
    sound(3, 659 + 200 * Math.sin(g.t * 6), g.stars ? 0.054 * clampGain(g.chase.nearest) : 0)
    sound(4, 810 + Math.sin(g.t * 39) * 80, p.skid ? 0.038 : 0)
    this.noise.gain.setTargetAtTime(p.skid ? 0.25 : 0.0018 * speed, t, 0.04)
    if (g.profile.radio && !g.pause) {
      this.next = Math.max(t, this.next)
      while (this.next < t + 0.12) {
        const i = this.beat++,
          n = this.next
        const root = [110, 87.31, 130.81, 98][Math.floor(i / 16) % 4]
        if (i % 4 === 0) this.note(137, n, 0.31, 0.26, 'sine', 36)
        if (i % 2 === 0) this.note(root * 0.5, n, 0.27, 0.18, 'triangle')
        if (i % 4 === 2) this.note(7100, n, 0.044, 0.024, 'square', 3700)
        if (i % 8 === 0) for (let a of [1, 1.5, 2]) this.note(root * a, n, 1.15, 0.046, 'triangle')
        if (i % 2) this.note(220 * [2, 3, 3.56, 4, 5.34, 4, 3.56, 3][(i >> 1) % 8], n, 0.26, 0.044)
        this.next += 0.143
      }
    }
  }
}
const clampGain = (d) => Math.max(0, Math.min(1, 1 - (d || 0) / 130))
