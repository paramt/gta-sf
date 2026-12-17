import { dist, heightAt, point, clamp, spots, venues } from './city.js'
import { missions, tapes, snap } from './routes.js'
import { reset, drive, walk, damping, angleDelta, confine, heading } from './dynamics.js'
import { population } from './actors.js'
import { carNames, chaseClearance, nearestRide } from './fleet.js'
import { boardWaymo, releaseWaymo } from './waymo.js'
import { streetEffects } from './effects.js'
import { garage } from './garage.js'
import { contactVector } from './districts.js'
import { createInteriors } from './interiors.js'
import { assets } from './visuals.js'

const storage = 'bayline.progress.v2'

export class Game {
  constructor(scene, city, audio, arrival) {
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
    this.boom = 1
    this.chase = {}
    this.profile = {
      cash: 2500,
      colors: [0],
      paint: 0,
      found: [],
      best: {},
      mute: false,
      carRadio: true,
      night: arrival && arrival !== 'Dogpatch' ? 2 : 0,
      weather: arrival === 'Chinatown' ? 2 : 0,
    }
    try {
      const saved = localStorage.getItem(storage)
      const legacy = !saved && localStorage.getItem('bayline.progress.v1')
      Object.assign(this.profile, JSON.parse(saved || legacy || '{}'))
      // Older saves stored the portable radio's default "off" on every save.
      delete this.profile.radio
      // Courses now cover real distances. Keep the old records in the original save slot.
      if (legacy) this.profile.best = {}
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
    this.profile.night = Number(this.profile.night) || 0
    this.camDir = this.car.yaw
    this.nearby = missions.find((m) => dist(m, this.p) < 16)
    this.room = createInteriors()
    this.inside = this.entrance = this.ride = this.transit = null
    this.pickup = null
    this.eyeLevel = false
  }
  get onFootJob() {
    return (
      this.action?.type === 'Delivery' && (this.stage === 1 || this.stage === this.action.path.length - 1)
    )
  }
  get target() {
    return this.ride?.trip?.destination ?? (this.action ? this.action.path[this.stage] : this.waypoint)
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
  get inCar() {
    return !this.walking && !this.inside && !this.ride
  }
  get cockpit() {
    return this.inCar && this.view === 3
  }
  requestWaymo(car) {
    if (this.action || this.stars) return this.notify('Waymo unavailable during a job or pursuit')
    if (!car.active || car.ended || !car.edge) return this.notify('This Waymo is out of service')
    this.pickup = car
    this.pause = 'waymo'
  }
  confirmWaymo(trip) {
    const car = this.pickup
    if (!car || !trip || this.pause !== 'waymo') return
    boardWaymo(car, trip)
    this.ride = this.p = car
    this.walking = false
    this.nearby = this.waypoint = this.transit = this.entrance = this.pickup = null
    this.camDir = car.yaw
    this.camSlope = car.pitch
    this.orbit = this.pitch = this.rest = this.until = 0
    this.pause = ''
    this.sound.effect('door')
  }
  disembark() {
    if (!this.ride) return
    const car = this.ride
    this.ride = this.transit = null
    const p = (this.p = this.actors.player)
    this.walking = true
    const drop = car.trip && car.ended
    const step = drop
      ? Math.max(2.41, car.edge.r.width / 2 + 0.9 - car.edge.offset - (car.edge.merge?.to || 0))
      : 2.41
    if (car.waymo) releaseWaymo(car)
    else car.stopped = 1.45
    reset(p, car.x + Math.cos(car.yaw) * step, car.z - Math.sin(car.yaw) * step, car.yaw)
    confine(p, this.city.blocks, 0.39)
    this.camDir = p.yaw
    this.orbit = this.pitch = 0
    this.sound.effect('door')
  }
  use() {
    if (this.ride?.waymo) return this.requestWaymo(this.ride)
    if (this.ride) return this.disembark()
    if (this.transit && this.walking && !this.entrance) {
      if (this.transit.waymo) return this.requestWaymo(this.transit)
      this.p = this.ride = this.transit
      this.transit = null
      this.walking = false
      this.camDir = this.ride.yaw
      this.orbit = this.pitch = 0
      this.sound.effect('door')
      this.notify('On board  /  ' + carNames[this.ride.model], 1.8)
      return
    }
    if (this.inside) return this.room.interact(this)
    if (!this.entrance) return this.start(this.nearby)
    if (this.stars) return this.notify('Lose the patrol to enter')
    if (Math.abs(this.p.v) > 5) return this.notify('Stop to go inside')
    const v = this.entrance
    if (!this.walking) this.interact()
    if (!this.walking) return
    reset(this.p, v.x, v.z, v.angle)
    this.inside = v
    this.sound.effect('door')
    this.room.enter(v.id, this)
  }
  leave() {
    if (!this.inside) return
    this.camDir = this.inside.angle + Math.PI
    this.orbit = this.rest = this.pitch = 0
    this.inside = null
    this.notify('Back outside', 1.3)
    this.sound.effect('door')
  }
  toVenue(v) {
    this.travel({ ...v.parking, name: v.name })
    this.interact()
    reset(this.p, v.x, v.z, v.angle)
    this.camDir = v.angle
    this.entrance = v
  }
  toSpot(spot) {
    this.disembark()
    this.leave()
    this.entrance = null
    if (this.walking) this.enter(this.car)
    reset(this.p, spot.x, spot.z, spot.angle)
    this.camDir = this.p.yaw
    this.orbit = this.pitch = this.rest = 0
    this.camSlope = this.p.pitch
    this.boom = 1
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
  walkHere({ p, spot, yaw, pitch }, name) {
    this.travel({ ...spot, name })
    this.interact()
    reset(this.p, p.x, p.z, yaw)
    this.camDir = yaw
    this.pitch = pitch
    this.eyeLevel = true
  }
  recover() {
    if (this.ride?.waymo) return
    if (this.inside) return this.leave()
    let p = this.p,
      near = snap(p)
    if (this.action) {
      near = this.action.path[this.stage - 1]
      this.time = Math.max(0.1, this.time - 3)
    }
    const facing = this.action
      ? heading(near, this.target || this.action.path.at(-2))
      : near.angle + (near.road.oneway || Math.cos(p.yaw - near.angle) > 0 ? 0 : Math.PI)
    this.toSpot({ ...near, angle: facing })
    this.notify(this.action ? 'Back on course  /  −3 sec' : 'Back on the road')
  }
  enter(car) {
    if (car.waymo) return this.requestWaymo(car)
    this.disembark()
    this.leave()
    if (this.walking && car !== this.car && car.mode === 'traffic') this.wanted(1)
    this.car = this.p = car
    this.walking = false
    car.mode = 'controlled'
    this.camDir = car.yaw
    this.transit = null
    this.nearby = missions.find((m) => dist(car, m) < 16)
    this.orbit = this.rest = this.pitch = 0
    this.sound.effect('door')
  }
  interact() {
    if (this.ride) return this.disembark()
    if (this.inside) return this.leave()
    if (this.walking) {
      const car = this.transit?.waymo ? this.transit : this.actors.closest(this.p)
      if (car) {
        if (car.waymo) return this.requestWaymo(car)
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
    if (this.inside) return this.room.tick(dt, keys, this)
    this.cooldown -= dt
    this.shake = damping(this.shake, 0, 10, dt)
    let p = this.p
    if (this.ride) {
      this.actors.tick(this, dt)
      if (this.ride.ended) {
        const destination = this.ride.trip?.name
        this.disembark()
        this.notify(destination ? 'Arrived at ' + destination : 'End of the line', 3.6)
      }
      return
    }
    if (this.walking) walk(p, keys, dt, this.city.blocks, this.camDir + this.orbit)
    else drive(p, keys, dt, this.city.blocks, (v) => this.crash(v))
    this.actors.tick(this, dt)
    p = this.p
    const m = this.action
    this.transit = this.walking && !m && !this.stars ? nearestRide(this.actors.cars, p) : null
    this.entrance = !m && venues.find((v) => dist(p, v) < (this.walking ? 5.8 : 13))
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
    if (this.inside) return this.room.draw(dt, camera, this)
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
    if (this.cockpit || (foot && this.eyeLevel)) {
      const eye = foot ? 1.61 : 1.22
      const s = Math.sin(p.yaw),
        c = Math.cos(p.yaw)
      camera.position.set(
        p.x + (foot ? 0 : -0.36 * c + 0.15 * s),
        p.y + eye,
        p.z + (foot ? 0 : 0.36 * s + 0.15 * c),
      )
      camera.rotation.set(
        (foot ? -0.055 : p.pitch - 0.044) - this.pitch,
        yaw,
        foot ? 0 : p.roll * 0.86,
        'YXZ',
      )
      camera.fov = 65 + (foot ? 0 : Math.abs(p.v) * 0.095)
      camera.updateProjectionMatrix()
      this.city.cull(p, yaw, this.t, this.profile.night)
      return
    }
    const longVehicle = this.ride?.transit
    const zoom = foot ? 1 : longVehicle ? 1.82 : this.ride ? 1 : [1, 1.38, 0.75][this.view]
    const thin = Math.max(0, 1.32 - camera.aspect)
    let radius = foot ? 4.4 : (7.55 + thin * 2.3) * zoom
    const speed = Math.abs(p.v)
    // Open the view up onto the skyline at city speeds. Ease back to a
    // higher vantage point for fast driving and on the steepest grades.
    const chase = !foot && !this.ride && this.view === 0
    const cruise = chase ? clamp(1 - speed / 51, 0, 1) * clamp(1.4 - 4 * Math.abs(this.camSlope), 0, 1) : 0
    const high = foot ? 2.51 : longVehicle ? 5.87 : 2.85 + 0.82 * zoom + thin * 0.52 - 1.25 * cruise
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw)
    const sample = 1.65
    const slope =
      (heightAt(p.x - sin * sample, p.z - cos * sample, p.y) -
        heightAt(p.x + sin * sample, p.z + cos * sample, p.y)) /
      (2 * sample)
    this.camSlope = damping(this.camSlope, slope, 7.5, dt)
    const tilt = this.pitch
    const drop = foot ? 0 : this.camSlope * radius * 0.39 * clamp(speed / 16, 0, 1)
    const clearance = chaseClearance(this.actors.cars, p, yaw, radius, high - drop + tilt * radius)
    // Pull in immediately, ease back when the queue moves off. Keep the
    // lens above the rear window even at the shortest following distance.
    this.boom = Math.min(damping(this.boom, 1, 5, dt), Math.max(0.15, clearance / radius))
    radius *= this.boom
    const cy = high - drop + tilt * radius + (1 - this.boom) * 0.78
    let fraction = 1
    for (let r = 0.65; r < radius; r += 0.27) {
      const x = p.x + sin * r,
        z = p.z + cos * r
      const boxes = this.city.blocks(x, z)
      if (boxes?.some((b) => b.w > 1 && contactVector(b, x, z, 0.43))) {
        fraction = Math.max(0.14, (r - 0.2) / radius)
        break
      }
    }
    const x = p.x + sin * radius * fraction,
      z = p.z + cos * radius * fraction
    const y = Math.max(heightAt(x, z, p.y) + 0.7, p.y + 1.3 + (cy - 1.3) * fraction)
    camera.position.set(x, y + this.shake * (Math.random() - 0.5), z)
    const desired = foot
      ? this.entrance
        ? 1.91
        : 1.33
      : 1.15 * zoom +
        0.25 +
        0.24 * cruise +
        clamp(-this.camSlope * 2.85, 0, 0.98) * (1 - clamp(speed / 21, 0, 0.64))
    const pitch = -Math.atan2(y - p.y - desired + tilt * 2.6, radius * fraction)
    camera.rotation.set(pitch, yaw, foot ? 0 : clamp(p.drift * 0.038, -0.028, 0.028), 'YXZ')
    const fov = 54 + Math.min(11, 0.23 * speed) + thin * 8 - 5 * cruise
    if (Math.abs(fov - camera.fov) > 0.03) {
      camera.fov = damping(camera.fov, fov, 6, dt)
      camera.updateProjectionMatrix()
    }
    this.city.cull(p, yaw, this.t, this.profile.night)
  }
}
