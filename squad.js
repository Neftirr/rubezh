import * as T from './assets/three.module.min.js'
import { soldier } from './actors.js'
import { bang, footstep, growl, effect } from './audio.js'

const V = T.Vector3,
  $ = (id) => document.getElementById(id)
const { clamp, damp } = T.MathUtils
const numbers = (a, n) =>
  Array.isArray(a) && a.length === n && a.every(Number.isFinite)
const turn = (start, finish, t) =>
  start + Math.atan2(Math.sin(finish - start), Math.cos(finish - start)) * t
const q = (x) => Math.round(x * 1000) / 1000
const distText = (meters) => Math.round(meters) + ' м'
const stepSpeed = (vx, vz, r) => Math.min(1, Math.hypot(vx, vz) / r)

// Only state and game events cross the data channel. Transforms are sampled
// at 20 Hz. Simulation, hit testing, health, waves and scores live on host.
export function teammate(link, scene, yard, camera, underfoot, cfg) {
  const avatar = soldier(scene, 2, false, 0, true)
  const { body } = avatar
  const lamp = new T.SpotLight(0xffefd5, 0, 29, 0.405, 0.78, 1.3)
  const flash = new T.PointLight(0xff9f65, 0, 3.8)
  scene.add(lamp, lamp.target, flash)
  const position = new V(),
    eye = new V(),
    velocity = new V()
  const tmp = new V(),
    fwd = new V(),
    last = new V()
  const facing = new T.Euler(0, 0, 0, 'YXZ')
  const ally = {
    position,
    eye,
    velocity,
    hp: 100,
    crouch: 0,
    speed: 0,
    reload: 0,
    aid: 0,
  }
  let yaw = 0,
    pitch = 0,
    torch = false,
    pistol = false,
    cool = 0,
    fall = null,
    steps = 0,
    excess = 0,
    stale = 0,
    sent = 0
  function reset() {
    yaw = pitch = steps = cool = stale = excess = sent = 0
    position.set(link.host ? 0.66 : -0.87, 0, link.host ? 16.33 : 19)
    position.y = yard.height(position.x, position.z)
    eye.copy(position)
    eye.y += 1.54
    body.position.copy(position)
    body.rotation.set(0, 0, 0, 'YXZ')
    last.copy(position)
    velocity.setScalar(0)
    avatar.reset()
    body.visible = true
    Object.assign(ally, {
      hp: 100,
      crouch: 0,
      reload: 0,
      aid: 0,
      speed: 0,
      dry: false,
    })
    torch = pistol = false
    flash.intensity = lamp.intensity = 0
    fall = null
    $('assist').hidden = true
  }
  function pose(player, yaw, pitch, crouch, velocity, torch, pistol, reload) {
    return [
      q(player.x),
      q(player.z),
      q(yaw % (Math.PI * 2)),
      q(pitch),
      q(crouch),
      q(velocity.x),
      q(velocity.z),
      +torch,
      +pistol,
      q(reload),
    ]
  }
  function receive(p) {
    if (
      !numbers(p, 10) ||
      Math.abs(p[0]) > 16 ||
      Math.abs(p[1]) > 22 ||
      Math.abs(p[2]) > 7 ||
      Math.abs(p[3]) > 1.5
    )
      return false
    if (ally.hp <= 0) return false
    position.set(p[0], yard.height(p[0], p[1]), p[1])
    velocity.set(p[5], 0, p[6]).clampLength(0, 5.5)
    ally.speed = velocity.length()
    yaw = p[2]
    pitch = p[3]
    ally.crouch = clamp(p[4], 0, 1)
    eye.copy(position)
    eye.y += 1.54 - 0.59 * ally.crouch
    torch = !!p[7]
    pistol = !!p[8]
    if (p[9] > 1.7 && ally.reload < 0.2) effect('clack', 0.45, eye)
    ally.reload = clamp(p[9], 0, 2.5)
    stale = 0
    return true
  }
  function reportShot(pos, short) {
    cool = 0.066
    bang(0.92, 0, short, pos)
  }
  function update(dt, player) {
    const f = 1 - Math.exp(-dt * 26)
    stale += dt
    if (ally.hp <= 0) {
      if (!fall) {
        body.visible = true
        body.position.copy(position)
        fall = avatar.falling(yard.bounds, fwd, velocity, yard.height)
      }
      fall(dt)
      lamp.intensity = flash.intensity = 0
      avatar.flash.visible = false
      return
    }
    if (fall) {
      fall = null
      avatar.reset()
    }
    // The simulation uses the last confirmed position. A short render-only
    // extrapolation keeps the mesh smooth between packets.
    const predicted = tmp
      .copy(position)
      .addScaledVector(velocity, Math.min(0.044, stale))
    body.position.lerp(predicted, f)
    body.position.y = yard.height(body.position.x, body.position.z)
    body.rotation.y = turn(body.rotation.y, yaw, f)
    facing.x = damp(facing.x, pitch, 19, dt)
    facing.y = body.rotation.y
    fwd.set(0, 0, -1).applyEuler(facing)
    const speed = stale < 0.22 ? ally.speed : 0
    const walk = body.position.distanceTo(last)
    steps += Math.min(0.5, walk)
    last.copy(body.position)
    if (steps > 0.699) {
      steps %= 0.699
      excess = 1 - excess
      const surface = underfoot(body.position)
      footstep(
        surface,
        0.86 + stepSpeed(velocity.x, velocity.z, 5.4) * 0.31,
        body.position,
      )
      if (surface === 'mud' || surface === 'snow')
        yard.prints?.print(body.position, velocity, excess ? 1 : -1)
    }
    const strafe =
      (velocity.z * Math.sin(yaw) - velocity.x * Math.cos(yaw)) /
      Math.max(0.5, speed)
    avatar.flash.visible = cool > 0
    const rest = ally.reload > 0 ? 1 : speed > 3.5 ? 0.7 : 0
    avatar.animate(
      dt,
      speed,
      ally.crouch,
      cool > 0,
      clamp(strafe, -1, 1),
      rest,
      0,
      facing.x,
      pistol,
    )
    flash.position.copy(eye).addScaledVector(fwd, 0.62)
    flash.intensity = cool > 0 ? 9 : 0
    cool -= dt
    lamp.position.copy(eye).addScaledVector(fwd, 0.29)
    lamp.target.position.copy(lamp.position).add(fwd)
    lamp.intensity = torch ? 156 : 0
    body.visible = player.distanceTo(position) > 0.39
  }
  function hud(player, hp, status) {
    const distance = player.distanceTo(position)
    const otherDown = ally.hp <= 0,
      down = hp <= 0
    const marker = $('marker'),
      assist = $('assist')
    const info = $('teammate').lastElementChild
    info.textContent =
      (otherDown ? 'ПОМОЩЬ' : Math.ceil(ally.hp) + ' HP') +
      (status ? '  ·  ' + link.latency + ' мс' : '')
    tmp.copy(body.position)
    tmp.y += otherDown ? 0.81 : 2.13 - 0.45 * ally.crouch
    tmp.project(camera)
    const behind = tmp.z > 1 || tmp.z < -1
    const outside = behind || Math.abs(tmp.x) > 1.03 || Math.abs(tmp.y) > 1.03
    marker.hidden = (!otherDown && outside) || distance < 0.47 || !!down
    if (!marker.hidden) {
      const x = tmp.x * 0.5,
        y = tmp.y * 0.5
      let k = 1
      // Approximate inverse of the lens warp for the DOM marker.
      if (cfg.lens)
        for (let i = 0; i < 4; i++)
          k = 1 / (0.813 + 0.54 * k * k * (x * x + y * y * 0.5776))
      const side = behind ? Math.sign(-x) * 0.41 : x * k
      marker.style.left = clamp(0.5 + side, 0.08, 0.92) * 100 + '%'
      marker.style.top =
        clamp(behind ? 0.71 : 0.5 - y * k, 0.14, 0.8) * 100 + '%'
      marker.lastElementChild.textContent =
        otherDown || status ? distText(distance) : ''
      marker.classList.toggle('downed', otherDown)
    }
    assist.hidden = !(down || otherDown) || (down && otherDown)
    if (!assist.hidden) {
      assist.firstElementChild.textContent =
        ally.aid > 0
          ? down
            ? 'ТЕБЕ ПОМОГАЮТ'
            : 'ПОМОЩЬ НАПАРНИКУ'
          : down
            ? 'ЖДИ ПОМОЩИ  ·  ' + distText(distance)
            : 'ПОДОЙДИ К НАПАРНИКУ'
      assist.lastElementChild.value = ally.aid
      assist.lastElementChild.hidden = ally.aid <= 0
    }
  }
  function due(dt) {
    sent -= dt
    if (sent > 0) return false
    sent = Math.max(0, sent + (link.server ? 0.08 : 0.05))
    return true
  }
  return Object.assign(ally, {
    avatar,
    reset,
    pose,
    receive,
    reportShot,
    update,
    hud,
    due,
  })
}

export const snapshot = (bots) =>
  bots.map((b) => [
    q(b.body.position.x),
    q(b.body.position.z),
    q(b.body.rotation.y),
    Math.max(0, b.life),
    q(b.duck),
    q(b.rest),
    q(b.wind),
    q(b.velocity.x),
    q(b.velocity.z),
  ])
export const validBots = (rows, count) =>
  Array.isArray(rows) &&
  rows.length === count &&
  rows.every(
    (a) =>
      numbers(a, 9) &&
      Math.abs(a[0]) <= 16.5 &&
      Math.abs(a[1]) <= 22.5 &&
      a[3] >= 0 &&
      a[3] <= 500 &&
      a.every((x) => Math.abs(x) <= 1000),
  )

// The guest never runs a second AI. Network positions drive the same clips,
// local spatial audio and snow prints as the host.
export function replica(bots, yard, underfoot, zombie) {
  const target = bots.map(() => ({ p: new V(), yaw: 0, age: 0 }))
  const temp = new V(),
    last = new V()
  function receive(rows, initial) {
    rows.forEach(([x, z, yaw, life, duck, rest, wind, vx, vz], i) => {
      const b = bots[i],
        t = target[i]
      t.p.set(x, yard.height(x, z), z)
      t.yaw = yaw
      t.age = 0
      if (initial) {
        b.body.position.copy(t.p)
        b.body.rotation.y = yaw
      }
      b.velocity.set(vx, 0, vz).clampLength(0, 6)
      if (b.life > 0 && !life)
        b.collapse = b.falling(
          yard.bounds,
          b.impactDir || new V(0, 0, -1),
          b.velocity,
          yard.height,
        )
      if (b.wind === 0 && wind > 0.27)
        effect('cloth', 0.74, b.body.position, 0, 1.71)
      b.life = life
      b.rest = clamp(rest, 0, 1)
      b.wind = clamp(wind, 0, 0.5)
      b.duck = clamp(duck, 0, 1)
    })
  }
  function shot(i) {
    const bot = bots[i]
    if (!bot) return
    bot.flashTime = 0.068
    const at = bot.body.position.clone()
    at.y += 1.42
    bang(0.93, 0, false, at)
  }
  function step(dt, player) {
    const f = 1 - Math.exp(-dt * 29)
    bots.forEach((b, i) => {
      const t = target[i],
        p = b.body.position
      b.flash.visible = b.flashTime > 0 && b.life > 0
      b.flashTime -= dt
      if (b.life <= 0) {
        b.collapse?.(dt)
        return
      }
      t.age += dt
      last.copy(p)
      p.lerp(
        temp.copy(t.p).addScaledVector(b.velocity, Math.min(t.age, 0.05)),
        f,
      )
      p.y = yard.height(p.x, p.z)
      b.body.rotation.y = turn(b.body.rotation.y, t.yaw, f)
      const travelled = Math.min(0.38, last.distanceTo(p)),
        gait = Math.floor(b.walk / Math.PI)
      b.walk += travelled * 5.35
      if (gait !== Math.floor(b.walk / Math.PI) && player.distanceTo(p) < 13) {
        const terrain = underfoot(p)
        footstep(terrain, b.heavy ? 1.31 : 0.87, p)
        if (terrain === 'snow' || terrain === 'mud')
          yard.prints?.print(p, b.velocity, gait % 2 ? 1 : -1, b.heavy)
      }
      b.voice -= dt
      if (zombie && b.voice < 0 && player.distanceTo(p) < 17) {
        temp.copy(p)
        temp.y += 1.39
        growl(b.heavy ? 0.54 : 0.38, temp)
        b.voice = 3.6 + Math.random() * 5
      }
      const speed = b.velocity.length()
      const strafe =
        (b.velocity.z * Math.sin(t.yaw) - b.velocity.x * Math.cos(t.yaw)) /
        Math.max(0.45, speed)
      b.animate(
        dt,
        speed,
        b.duck,
        b.flash.visible,
        clamp(strafe, -1, 1),
        b.rest,
        b.wind,
      )
    })
  }
  return { receive, shot, step }
}
export const vector = (a) =>
  numbers(a, 3) && a.every((x) => Math.abs(x) <= 100) ? new V(...a) : null
