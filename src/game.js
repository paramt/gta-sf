import { dist, heightAt, point, clamp, spots } from './city.js'
import { missions, tapes, snap } from './routes.js'
import { reset, drive, walk, damping, angleDelta, confine, heading } from './dynamics.js'
import { population, carNames } from './actors.js'
import { streetEffects } from './effects.js'
import { garage } from './garage.js'
import { assets } from './visuals.js'

const storage = 'bayline.progress.v1'
const start = missions[0]
export class Game {
  constructor(scene, city, audio) {
    this.city = city
    this.sound = audio
    this.actors = population(scene, city.blocks)
    this.car = this.p = this.actors.hero
    this.walking = false
    this.t =
      this.stars =
      this.shake =
      this.cooldown =
      this.view =
      this.camDir =
      this.orbit =
      this.pitch =
      this.rest =
        0
    this.camSlope = this.car.pitch
    this.chase = {}
    this.profile = {
      cash: 2500,
      colors: [0],
      paint: 0,
      found: [],
      best: {},
      mute: false,
      radio: false,
      night: false,
    }
    try {
      Object.assign(this.profile, JSON.parse(localStorage.getItem(storage) || '{}'))
    } catch {}
    this.tapes = tapes.map(({ x, z }, i) => {
      const obj = assets.tape.clone()
      obj.position.set(x, heightAt(x, z) + 0.5, z)
      obj.visible = !this.profile.found.includes(i)
      scene.add(obj)
      return obj
    })
    this.garage = garage(this)
    this.effects = streetEffects(scene)
    this.message = ''
    this.until = 0
    this.pause = ''
    this.action = null
    this.nearby = start
  }
  get onFootJob() {
    return (
      this.action?.type === 'Delivery' && (this.stage === 1 || this.stage === this.action.path.length - 1)
    )
  }
  get target() {
    return this.action ? this.action.path[this.stage] : this.waypoint
  }
  save() {
    try {
      localStorage.setItem(storage, JSON.stringify(this.profile))
    } catch {}
  }
  notify(text, time = 2.5) {
    this.message = text
    this.until = this.t + time
  }
  crash(speed) {
    if (this.cooldown > 0) return
    this.cooldown = 0.38
    this.shake = Math.min(0.18, speed * 0.009)
    this.sound.effect('bump')
  }
  wanted(increase) {
    if (!this.stars) this.notify('Police pursuit  /  Lose the patrol', 3)
    this.stars = clamp(this.stars + increase, 0, 5)
  }
  endChase(busted) {
    if (busted) {
      const fine = Math.min(this.profile.cash, 250)
      this.profile.cash -= fine
      this.save()
      this.finish(false)
      this.toSpot(spots[0])
      this.notify('Busted  /  −$' + fine)
    } else {
      this.notify('Patrol evaded')
      this.sound.effect('up')
    }
    this.stars = 0
    this.chase = {}
  }
  toSpot(spot) {
    if (this.walking) this.enter(this.car)
    reset(this.p, spot.x, spot.z, spot.angle)
    this.camDir = this.p.yaw
    this.orbit = this.pitch = this.rest = 0
    this.camSlope = this.p.pitch
    this.nearby = missions.find((m) => dist(this.p, m) < 16)
    this.actors.clearChase()
  }
  travel(spot) {
    if (this.action) this.finish(false)
    this.stars = 0
    this.chase = {}
    this.waypoint = null
    this.toSpot(spot)
    this.pause = ''
    this.notify(spot.name)
  }
  recover() {
    let p = this.p,
      near = snap(p)
    if (this.action) {
      near = this.action.path[this.stage - 1]
      this.time = Math.max(0.1, this.time - 3)
    }
    const facing = this.action
      ? heading(near, this.target || this.action.path.at(-2))
      : (Math.round(p.yaw / (Math.PI / 2)) * Math.PI) / 2
    this.toSpot({ ...near, angle: facing })
    this.notify(this.action ? 'Back on course  /  −3 sec' : 'Back on the road')
  }
  enter(car) {
    if (this.walking && car !== this.car && car.mode === 'traffic') this.wanted(1)
    this.car = this.p = car
    this.walking = false
    car.mode = 'controlled'
    this.camDir = car.yaw
    this.nearby = missions.find((m) => dist(car, m) < 16)
    this.orbit = this.rest = this.pitch = 0
    this.sound.effect('door')
  }
  interact() {
    if (this.walking) {
      const car = this.actors.closest(this.p)
      if (car) {
        this.enter(car)
        this.notify(carNames[car.model])
      } else this.notify('Move closer to a car')
    } else {
      if (Math.abs(this.p.v) > 5 || this.p.air > 0.2) {
        this.notify('Slow down to exit')
        return
      }
      const car = this.p
      car.mode = 'park'
      car.v = car.steer = 0
      car.siren = car.brake = false
      this.walking = true
      this.nearby = null
      const p = (this.p = this.actors.player)
      reset(p, car.x - 2.1 * Math.cos(car.yaw), car.z + 2.1 * Math.sin(car.yaw), car.yaw)
      confine(p, this.city.blocks, 0.39)
      this.camDir = car.yaw
      this.orbit = this.pitch = 0
      this.sound.effect('door')
    }
  }
  start(m) {
    if (!m || this.action) return
    if (m.type === 'Taxi fare') {
      m.path[0] = point(this.p.x, this.p.z)
      this.fare = null
    } else this.toSpot(m)
    this.waypoint = null
    this.action = m
    this.stage = 1
    this.time = m.time
    this.pause = ''
    this.notify(m.intro, 3.3)
    if (m.type === 'Escape') this.stars = 2
    else this.stars = 0
    this.sound.effect('up')
  }
  finish(win) {
    if (!this.action) return
    const m = this.action
    this.action = null
    if (win) {
      const elapsed = m.time - this.time
      if (m.type !== 'Taxi fare')
        this.profile.best[m.name] = Math.min(elapsed, this.profile.best[m.name] || Infinity)
      this.profile.cash += m.pay
      this.save()
      this.notify(
        'Mission complete  /  +$' + m.pay.toLocaleString('en-US') + '  /  ' + elapsed.toFixed(1) + 's',
        5,
      )
    } else this.notify('Mission ended  /  Open map to retry', 3)
    this.sound.effect(win ? 'win' : 'fail')
  }
  tick(dt, keys) {
    this.t += dt
    this.cooldown -= dt
    this.shake = damping(this.shake, 0, 10, dt)
    let p = this.p
    if (this.walking) walk(p, keys, dt, this.city.blocks, this.camDir + this.orbit)
    else drive(p, keys, dt, this.city.blocks, (v) => this.crash(v))
    this.actors.tick(this, dt)
    p = this.p
    const m = this.action
    this.nearby = this.walking || m ? null : missions.find((q) => dist(p, q) < 16)
    if (!this.nearby && !this.walking && !m && this.p.model === 'taxi') {
      if (!this.fare || dist(this.fare.path[0], p) > 125) {
        const stops = spots.slice(0, 5).filter((s) => dist(p, s) > 255)
        const end = stops[Math.floor(Math.random() * stops.length)]
        this.fare = {
          x: p.x,
          z: p.z,
          angle: p.yaw,
          type: 'Taxi fare',
          name: end.name,
          pay: Math.round(3 * dist(p, end)),
          time: Math.ceil(35 + dist(p, end) / 12),
          path: [point(p.x, p.z), end],
          intro: 'Drop off the passenger at ' + end.name,
        }
      }
      this.nearby = this.fare
    }
    if (m) {
      this.time -= dt
      if (this.time <= 0) {
        this.finish(false)
      } else {
        if (this.onFootJob && dist(p, this.target) < 30 && !this.walking && this.until <= this.t) {
          this.notify(
            this.stage === 1 ? 'Exit with F and walk to the pickup' : 'Exit with F and walk to the delivery',
            2.1,
          )
        }
        if (
          this.target &&
          (this.onFootJob
            ? this.walking && dist(p, this.target) < 3.4
            : !this.walking && dist(p, this.target) < 13.5)
        ) {
          if (this.onFootJob && this.stage === 1) this.notify('Parcel collected  /  Get back in your car')

          this.stage++
          this.sound.effect('up')
          if (!this.target && this.stars && m.type === 'Escape') this.notify('Lose the patrol to finish')
        }
        if (!this.target && (!this.stars || m.type !== 'Escape')) this.finish(true)
      }
    } else if (this.waypoint && dist(p, this.waypoint) < 9) {
      this.waypoint = null
      this.notify('Waypoint reached')
      this.sound.effect('up')
    }
    this.tapes.forEach((o, i) => {
      if (o.visible && dist(o.position, p) < 4.1) {
        o.visible = false
        this.profile.cash += 200
        const n = this.profile.found.push(i)
        this.save()
        this.notify('Mixtape ' + n + ' / ' + tapes.length + '   +$200')
        this.sound.effect('win')
      }
    })
  }
  draw(dt, camera, keys) {
    this.actors.draw(this, dt, this.t)
    this.effects(this, dt)
    for (const o of this.tapes) {
      if (!o.visible) continue
      o.rotation.y = this.t * 1.6
      o.position.y = heightAt(o.position.x, o.position.z) + 0.58 + Math.sin(this.t * 2) * 0.21
    }
    const p = this.p,
      foot = this.walking
    this.rest -= dt
    if (!foot) {
      this.camDir += angleDelta(this.camDir, p.yaw - p.drift * 0.62) * (1 - Math.exp(-dt * 7.8))
      if (this.rest < 0) {
        this.orbit = damping(this.orbit, 0, 4, dt)
        this.pitch = damping(this.pitch, 0, 4, dt)
      }
    }
    const yaw = this.camDir + this.orbit + (keys.rear ? Math.PI : 0)
    this.viewYaw = yaw
    const zoom = foot ? 1 : [1, 1.38, 0.75][this.view]
    const thin = Math.max(0, 1.32 - camera.aspect)
    const radius = foot ? 4.4 : (7.55 + thin * 2.3) * zoom
    const high = foot ? 2.51 : 2.85 + 0.82 * zoom + thin * 0.52
    const speed = Math.abs(p.v)
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw)
    const sample = 1.65
    const slope =
      (heightAt(p.x - sin * sample, p.z - cos * sample) - heightAt(p.x + sin * sample, p.z + cos * sample)) /
      (2 * sample)
    this.camSlope = damping(this.camSlope, slope, 7.5, dt)
    const tilt = this.pitch
    let drop = foot ? 0 : this.camSlope * radius * 0.39 * clamp(speed / 16, 0, 1)
    const cy = high - drop + tilt * radius
    let fraction = 1
    for (let r = 0.65; r < radius; r += 0.27) {
      const x = p.x + sin * r,
        z = p.z + cos * r
      const boxes = this.city.blocks(x, z)
      if (boxes?.some((b) => b.w > 1 && Math.abs(x - b.x) < b.w + 0.78 && Math.abs(z - b.z) < b.d + 0.78)) {
        fraction = Math.max(0.14, (r - 0.2) / radius)
        break
      }
    }
    const x = p.x + sin * radius * fraction,
      z = p.z + cos * radius * fraction
    const y = Math.max(heightAt(x, z) + 0.7, p.y + 1.3 + (cy - 1.3) * fraction)
    camera.position.set(x, y + this.shake * (Math.random() - 0.5), z)
    const desired = foot
      ? 1.33
      : 1.15 * zoom + 0.25 + clamp(-this.camSlope * 2.85, 0, 0.98) * (1 - clamp(speed / 21, 0, 0.64))
    const pitch = -Math.atan2(y - p.y - desired + tilt * 2.6, radius * fraction)
    camera.rotation.set(pitch, yaw, foot ? 0 : clamp(p.drift * 0.038, -0.028, 0.028), 'YXZ')
    const fov = 54 + Math.min(11, 0.23 * speed) + thin * 8
    if (Math.abs(fov - camera.fov) > 0.03) {
      camera.fov = damping(camera.fov, fov, 6, dt)
      camera.updateProjectionMatrix()
    }
    this.city.cull(p, yaw, this.t)
  }
}
