import { surfaces } from './impacts.js'
import * as T from './assets/three.module.min.js'
import { rig } from './camera.js'
import { soldier } from './actors.js'
import { noise, bang, growl } from './audio.js'
const V = T.Vector3,
  clamp = T.MathUtils.clamp,
  damp = T.MathUtils.damp,
  $ = (id) => document.getElementById(id)
const random = () => Math.random() - 0.5
const pad = (x) => String(Math.floor(x)).padStart(2, '0')
export function game(cfg, end, renderer) {
  const {
    scene,
    camera,
    eye,
    weapon,
    guns,
    burst,
    lamp,
    yard,
    size,
    render,
    canvas,
  } = rig(cfg, renderer)
  const keys = new Set(),
    velocity = new V(),
    player = new V(),
    ray = new T.Ray(),
    scratch = new V(),
    reticle = new T.Vector2()
  let pistol = false,
    draw = 0,
    gun = guns[0],
    stock,
    lockedShot = false,
    roll = 0,
    low = 0
  function equip(index) {
    stock[+pistol] = [ammo, reserve]
    pistol = !!index
    ;[ammo, reserve] = stock[index]
    gun = guns[index]
    guns.forEach((g, i) => {
      g.frame.visible = i === index
      g.animate(0, 5, false, false)
    })
    reload = 0
    draw = 0.43
    trigger = lockedShot = false
    queued = 0
    since = 5
  }
  let yaw,
    pitch,
    lagX,
    lagY,
    lean,
    crouch,
    aim,
    run,
    stride,
    step,
    kick,
    bump,
    drift,
    ammo,
    reserve,
    reload,
    delay,
    flash,
    damage,
    hp,
    time,
    points,
    trigger,
    focus,
    torch,
    ending
  const hits = surfaces(scene)
  const zombie = !!cfg.woods,
    total = zombie ? 15 : 5
  let wave = 1,
    intermission = 0
  const bots = Array.from({ length: 5 }, (_, i) => soldier(scene, i, zombie))
  const spawn = zombie
    ? [
        [0, 5],
        [9, 1],
        [-9, -5],
        [1, -10],
        [8, -19],
      ]
    : cfg.hall
      ? [
          [0.2, 6],
          [12, 4],
          [-11, -6],
          [0, -12],
          [9, -19],
        ]
      : [
          [-2, 5],
          [11, 2],
          [-12, -5],
          [1, -10],
          [8, -19],
        ]
  let kickV = 0,
    slideV = 0,
    twist = 0,
    twistV = 0,
    since = 5,
    queued = 0,
    swap = -1
  const charge = () => (pistol ? 2.02 : 2.41)
  function springs(dt) {
    // Substep for stable recovery even during a long browser frame.
    for (let n = Math.ceil(dt * 165), i = 0; i < n; i++) {
      const h = dt / n
      kickV -= (kick * 159 + kickV * 20) * h
      kick += kickV * h
      slideV -= (bump * 1140 + slideV * 42) * h
      bump += slideV * h
      twistV -= (twist * 290 + twistV * 24) * h
      twist += twistV * h
    }
  }
  const brass = new T.MeshStandardMaterial({
    color: 0xd9a652,
    metalness: 0.61,
    roughness: 0.27,
  })
  const chip = new T.MeshBasicMaterial({ color: 0xd4c7b5 })
  const casing = new T.LatheGeometry(
      [
        [0, -0.013],
        [0.0047, -0.013],
        [0.0053, -0.0125],
        [0.0053, -0.0114],
        [0.0043, -0.0111],
        [0.0051, -0.01],
        [0.0049, 0.012],
        [0.0047, 0.013],
        [0.0042, 0.013],
        [0.0042, -0.01],
        [0, -0.01],
      ].map(([x, y]) => new T.Vector2(x, y)),
      18,
    ),
    debris = new T.TetrahedronGeometry(0.021)
  const fragments = Array.from({ length: 80 }, () => {
    const obj = new T.Mesh(casing, brass)
    scene.add(obj)
    return { obj, v: new V(), age: 0 }
  })
  let next = 0
  function eject(pos, velocity, shell) {
    const f = fragments[next++ % fragments.length]
    f.obj.geometry = shell ? casing : debris
    f.obj.material = shell ? brass : chip
    f.age = shell ? 3 : 0.27
    f.obj.scale.y = shell ? (pistol ? 0.72 : 1.26) : 1
    f.v.copy(velocity)
    f.obj.rotation.set(random(), random() * 3, random() * 2)
    f.obj.position.copy(pos)
    f.obj.visible = true
  }
  function particles(dt) {
    for (let f of fragments) {
      if (f.age <= 0) continue
      f.age -= dt
      f.obj.visible = f.age > 0
      let p = f.obj.position
      if (f.v.lengthSq() < 0.1024 && p.y < yard.height(p.x, p.z) + 0.014)
        continue
      f.v.y -= 9.81 * dt
      p.addScaledVector(f.v, dt)
      f.obj.rotation.z += dt * 18
      f.obj.rotation.x += dt * 11
      const floor = yard.height(p.x, p.z) + 0.013
      if (p.y < floor) {
        if (f.v.y < -3 && f.obj.geometry === casing)
          noise(7900, 0.094, 0.1, 0, 0.55)
        p.y = floor
        f.v.y *= -0.42
        f.v.x *= 0.57
        f.v.z *= 0.57
      }
    }
  }
  function clear() {
    keys.clear()
    trigger = focus = lockedShot = false
  }
  const fallDuration = 2.28
  let fallSide = 1
  function loseSignal() {
    if (ending) return
    ending = fallDuration
    fallSide = random() < 0 ? -1 : 1
    clear()
    velocity.setScalar(0)
    noise(104, 0.9, 0.72)
    noise(240, 0.46, 1.05, 0.68)
    noise(1840, 0.15, 0.46, 0.7)
    noise(3600, 0.16, 0.28, 1.79)
  }
  function reset() {
    weapon.visible = true
    clear()
    player.set(0, 0, 19)
    velocity.setScalar(0)
    yaw =
      lagX =
      lagY =
      lean =
      crouch =
      aim =
      run =
      stride =
      step =
      kick =
      bump =
      drift =
      reload =
      delay =
      flash =
      damage =
      time =
      points =
      ending =
        0
    pitch = -0.033
    hp = 100
    ammo = 30
    reserve = 150
    stock = [
      [30, 150],
      [15, 60],
    ]
    pistol = false
    equip(cfg.hall ? 1 : 0)
    roll = low = 0
    lockedShot = false
    torch = false
    hits.clear()
    kickV = slideV = twist = twistV = queued = 0
    since = 5
    swap = -1
    for (let f of fragments) {
      f.obj.visible = false
      f.age = 0
    }
    wave = 1
    intermission = 0
    deploy()
  }
  function deploy() {
    const choices = []
    if (zombie) {
      paths()
      for (let x = -14; x <= 14; x++)
        for (let z = -20; z <= 20; z++) {
          const cost = field[index(x, z)]
          if (
            cost > 13 &&
            cost < 999 &&
            Math.hypot(x - player.x, z - player.z) > 11
          )
            choices.push([x, z])
        }
    }
    bots.forEach((b, i) => {
      let [x, z] = spawn[i]
      if (
        zombie &&
        (wave > 1 || field[index(x, z)] < 0 || field[index(x, z)] === 999)
      ) {
        for (let j = 0; j < 80 && choices.length; j++) {
          ;[x, z] = choices[Math.floor(Math.random() * choices.length)]
          if (
            !bots
              .slice(0, i)
              .some(
                (other) => other.body.position.distanceTo(new V(x, 0, z)) < 5,
              )
          )
            break
        }
      }
      b.body.position.set(x, yard.height(x, z), z)
      b.body.rotation.set(0, Math.PI, 0, 'YXZ')
      b.reset()
      Object.assign(b, {
        life: zombie ? 155 + wave * 35 + (i === 4 ? 65 : 0) : 145,
        heavy: zombie && i === 4,
        rush: i % 2 === 1,
        wind: 0,
        dodge: 0,
        stuck: 0,
        reroute: 0,
        voice: i * 0.83 + 1,
        wait: 3.2 + i * 0.36,
        alert: 0,
        walk: 0,
        flashTime: 0,
        collapse: null,
        velocity: new V(),
        rest: 1,
        duck: 0,
        stagger: 0,
        shy: 0,
        hobble: 0,
        rounds: 9 + i,
        rearm: 0,
        side: i % 2 ? 1 : -1,
      })
    })
  }
  function key(code, on) {
    if (!on) {
      keys.delete(code)
      return
    }
    if (ending || keys.has(code)) return
    keys.add(code)
    if (
      (code === 'Digit1' || code === 'Digit2') &&
      !reload &&
      !draw &&
      swap < 0
    ) {
      const choice = code === 'Digit1' ? 0 : 1
      if (choice !== +pistol) {
        swap = choice
        draw = 0.21
      }
    }
    if (
      code === 'KeyR' &&
      ammo < (pistol ? 15 : 30) &&
      reserve &&
      !reload &&
      !draw
    ) {
      reload = charge()
      noise(2800, 0.21, 0.25)
    }
    if (code === 'KeyF') {
      torch = !torch
      noise(4500, 0.09, 0.13)
    }
  }
  function look(dx, dy) {
    if (ending) return
    let s = cfg.sens * 0.000022 * (1 - aim * 0.46)
    yaw -= dx * s
    pitch = clamp(pitch - dy * s, -1.34, 1.34)
    lagX = clamp(lagX + dx * s, -0.22, 0.22)
    lagY = clamp(lagY + dy * s, -0.18, 0.18)
  }
  // Resolve each horizontal axis independently to slide along cover.
  function move(pos, dx, dz, r) {
    for (let axis of ['x', 'z']) {
      let other = axis === 'x' ? 'z' : 'x'
      pos[axis] += axis === 'x' ? dx : dz
      for (let { min, max } of yard.bounds) {
        if (
          pos[other] <= min[other] - r ||
          pos[other] >= max[other] + r ||
          pos[axis] <= min[axis] - r ||
          pos[axis] >= max[axis] + r
        )
          continue
        pos[axis] =
          pos[axis] < (min[axis] + max[axis]) / 2
            ? min[axis] - r
            : max[axis] + r
      }
    }
  }
  function wall(origin, dir) {
    ray.set(origin, dir)
    let d = 100
    for (let b of yard.bounds)
      if (ray.intersectBox(b, scratch))
        d = Math.min(d, scratch.distanceTo(origin))
    if (dir.y < 0) {
      // Check the near ground for lowering the weapon, and the deck for
      // sight lines that cross the stairs lengthwise.
      if (cfg.hall || cfg.woods) {
        const far = Math.min(d, cfg.hall ? 40 : 2)
        for (let t = 0.1; t < far; t += t < 2 ? 0.1 : 0.32) {
          if (
            origin.y + t * dir.y <=
            yard.height(origin.x + t * dir.x, origin.z + t * dir.z)
          )
            return t
        }
      }
      if (!cfg.woods) d = Math.min(d, -origin.y / dir.y)
    }
    return d
  }

  function shoot() {
    delay = (pistol ? 0.16 : 0.099) + Math.max(-0.02, Math.min(0, delay))
    since = 0
    queued = 0
    lockedShot = pistol && trigger
    ammo--
    flash = 0.033
    bang(1, 0, pistol)
    let dir = new V((reticle.x - 0.5) * 2, (reticle.y - 0.5) * 2, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize()
    let spread =
      (0.008 -
        0.0068 * aim +
        velocity.length() * 0.0025 +
        Math.abs(kick) * 0.096) *
      (1 - crouch * 0.2)
    dir
      .add(new V(random(), random(), random()).multiplyScalar(spread))
      .normalize()
    const info = hits.trace(camera.position, dir)
    let d = info?.distance ?? 85,
      victim,
      damageValue,
      zone
    ray.set(camera.position, dir)
    for (const b of bots) {
      if (b.life <= 0) continue
      const result = b.intersect(ray, d)
      if (result) {
        victim = b
        d = result.distance
        damageValue = result.damage
        zone = result.joint
      }
    }
    const hit = ray.at(d, new V())
    eject(
      camera.localToWorld(
        weapon.localToWorld(
          pistol ? new V(0.025, -0.012, -0.051) : new V(0.029, -0.076, -0.084),
        ),
      ),
      new V(1.7 + random(), 1.15 + random(), random()).applyQuaternion(
        camera.quaternion,
      ),
      true,
    )
    if (victim) {
      victim.life -= damageValue
      const local = victim.body.worldToLocal(hit.clone())
      const side = local.x < 0 ? -1 : 1
      victim.hit(zone, side)
      victim.shy = 0.52
      victim.velocity.addScaledVector(
        new V(dir.x, 0, dir.z),
        victim.heavy ? 0.58 : 1.8,
      )
      if (zone.includes('Leg')) victim.hobble = victim.heavy ? 0.81 : 1.46
      hits.dust(hit, dir, zombie)
      if (zombie) growl(0.28, 0)
      victim.stagger = victim.heavy ? 0.15 : zone.includes('Leg') ? 0.41 : 0.29
      victim.alert = 8
      victim.dodge = 1.35
      victim.side *= -1
      victim.wind = 0
      victim.wait = Math.max(0.21, victim.wait + 0.21)
      noise(380, 0.14, 0.8, 0.046)
      if (victim.life <= 0) {
        victim.collapse = victim.falling(
          yard.bounds,
          dir,
          victim.velocity,
          yard.height,
        )
        points++
        if (points === total) ending = 1.64
        else if (zombie && points % 5 === 0) intermission = 4
      }
    } else if (info) {
      const normal = hits.impact(info, dir)
      for (let j = 0; j < 6; j++)
        eject(
          hit,
          new V(random(), random(), random()).addScaledVector(
            normal,
            1 + Math.random(),
          ),
          false,
        )
    }
    const control = 1 - 0.27 * aim - 0.1 * crouch
    kickV += (pistol ? 1.05 : 0.68) * control
    slideV += (pistol ? 6.8 : 3.47) * control
    bump += (pistol ? 0.068 : 0.035) * control
    twistV += (random() * 2 - 0.41) * control
    drift += random() * 0.021
    for (const b of bots) {
      if (b.life <= 0 || b === victim) continue
      const center = b.body.position.clone()
      if (center.distanceTo(player) < 23) b.alert = 8
      center.y += 1.3
      const closest = ray.closestPointToPoint(center, new V())
      const gap = closest.distanceTo(center)
      if (
        b.shy > 0 ||
        gap > 1.17 ||
        closest.distanceTo(camera.position) >= d - 0.04
      )
        continue
      const side =
        Math.sign(
          (center.x - closest.x) * dir.z - (center.z - closest.z) * dir.x,
        ) || 1
      b.hit('near', side)
      b.shy = 0.71
      b.alert = 8
      if (!zombie) {
        b.dodge = 0.84
        b.side = side
        b.wait = Math.max(0.27, b.wait)
      }
    }
  }
  // A shared breadth-first distance field guides patrols around containers.
  const dirs = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ],
    index = (x, z) => x + 16 + (z + 22) * 33
  const tiles = new Int16Array(33 * 45).fill(-1),
    field = tiles.slice()
  for (let x = -15; x <= 15; x++)
    for (let z = -21; z <= 21; z++) {
      let p = new V(x, 0, z)
      move(p, 0, 0, 0.37)
      if (p.x === x && p.z === z) tiles[index(x, z)] = 999
    }
  function paths() {
    field.set(tiles)
    let queue = [[Math.round(player.x), Math.round(player.z)]]
    field[index(...queue[0])] = 0
    for (let [x, z] of queue)
      for (let [a, c] of dirs) {
        let id = index(x + a, z + c)
        if (field[id] === 999) {
          field[id] = field[index(x, z)] + 1
          queue.push([x + a, z + c])
        }
      }
  }
  function enemies(dt) {
    if (intermission > 0 && !ending) {
      intermission = Math.max(0, intermission - dt)
      if (!intermission) {
        wave++
        hp = Math.min(100, hp + 28)
        reserve += pistol ? 15 : 45
        stock[+!pistol][1] += pistol ? 45 : 15
        deploy()
        noise(113, 0.79, 0.51)
      }
    }
    if (Math.floor(time * 5) !== Math.floor((time - dt) * 5) || time <= dt)
      paths()
    for (let b of bots) {
      let p = b.body.position
      b.flashTime -= dt
      b.flash.visible = b.flashTime > 0 && b.life > 0
      if (b.life <= 0) {
        b.collapse(dt)
        continue
      }
      let eyePos = p.clone().setY(p.y + 1.39),
        dir = camera.position.clone().sub(eyePos),
        dist = dir.length()
      dir.normalize()
      let seen = dist < (zombie ? 55 : 32) && wall(eyePos, dir) > dist
      b.reroute = Math.max(0, b.reroute - dt)
      if (zombie) {
        b.voice -= dt
        if (b.voice < 0 && dist < 17) {
          growl(
            (1 - dist / 18) * 0.28,
            dir.z * Math.sin(yaw) - dir.x * Math.cos(yaw),
          )
          b.voice = 3.6 + Math.random() * 5
        }
        if (b.reroute && dist > 2) seen = false
      }
      b.shy = Math.max(0, b.shy - dt)
      b.hobble = Math.max(0, b.hobble - dt)
      b.wait -= dt
      b.stagger = Math.max(0, b.stagger - dt)
      b.rearm = Math.max(0, b.rearm - dt)
      b.rest = damp(b.rest, !seen || b.rearm > 0 ? 1 : 0, 10, dt)
      b.duck = damp(b.duck, b.stagger || b.rearm || b.shy > 0.39 ? 1 : 0, 9, dt)
      b.alert -= dt
      b.dodge = Math.max(0, b.dodge - dt)
      if (seen) {
        b.alert = 7
        if (!zombie)
          for (const peer of bots)
            if (peer.body.position.distanceTo(p) < 11)
              peer.alert = Math.max(peer.alert, 3)
      }
      let dx = 0,
        dz = 0
      if (!seen && (zombie || b.alert > 0 || time > 16)) {
        let x = Math.round(p.x),
          z = Math.round(p.z),
          best = 999
        for (let [a, c] of dirs) {
          let cost = field[index(x + a, z + c)]
          if (cost >= 0 && cost < best) {
            best = cost
            dx = x + a - p.x
            dz = z + c - p.z
          }
        }
      } else if (seen) {
        let turn = Math.atan2(-dir.x, -dir.z) - b.body.rotation.y
        b.body.rotation.y += clamp(
          Math.atan2(Math.sin(turn), Math.cos(turn)),
          -dt * 5.4,
          dt * 5.4,
        )
        if (zombie) {
          if (dist > 1.36) {
            dx = dir.x
            dz = dir.z
          }
          if (b.wind > 0) {
            b.wind = Math.max(0, b.wind - dt)
            if (!b.wind && dist < 1.96 && !ending) {
              hp -= (b.heavy ? 25 : 16) + wave * 2
              damage = 1
              drift += random() * 0.13
              noise(200, 0.32, 0.94)
              if (hp <= 0) loseSignal()
            }
          } else if (
            dist < 1.76 &&
            b.wait <= 0 &&
            !b.stagger &&
            !ending &&
            Math.cos(turn) > 0.7
          ) {
            b.wind = 0.44
            b.wait = 1.58
            noise(130, 0.4, 0.58)
          }
        } else if (b.rearm || b.dodge > 0) {
          // Choose a reachable retreat that breaks line of sight.
          let best = -Infinity
          for (let [a, c] of dirs) {
            const q = p.clone()
            move(q, a * 2, c * 2, 0.34)
            const away = q.distanceTo(player)
            q.y = yard.height(q.x, q.z) + 1.2
            const back = camera.position.clone().sub(q)
            const score =
              (wall(q, back.normalize()) < away - 0.4 ? 5 : 0) +
              away -
              dist +
              (a * dir.z - c * dir.x) * b.side
            if (score > best) {
              best = score
              dx = q.x - p.x
              dz = q.z - p.z
            }
          }
        } else if (dist > (b.rush ? 7 : 15)) {
          dx = dir.x
          dz = dir.z
        } else if (dist > 4 && Math.sin(time * 1.76 + b.side) > 0.05) {
          dx = dir.z * b.side
          dz = -dir.x * b.side
        }
        if (
          !zombie &&
          b.wait <= 0 &&
          !ending &&
          Math.cos(turn) > 0.96 &&
          b.rest < 0.12 &&
          !b.stagger &&
          !b.rearm
        ) {
          b.wait = 0.64 + Math.random() * 0.54
          if (!--b.rounds) {
            b.rounds = 11
            b.rearm = 2.2
          }
          b.flashTime = 0.06
          b.flash.visible = true
          let pan = dir.z * Math.sin(yaw) - dir.x * Math.cos(yaw)
          bang(Math.min(0.64, 5 / dist), pan)
          if (
            Math.random() <
            clamp(
              0.74 - dist * 0.023 - velocity.length() * 0.057 - crouch * 0.08,
              0.1,
              0.76,
            )
          ) {
            hp -= 27
            damage = 1
            noise(260, 0.31, 1)
            drift += random() * 0.065
            if (hp <= 0) loseSignal()
          } else {
            const miss = dir
              .clone()
              .add(
                new V(random(), random(), random()).multiplyScalar(1.7 / dist),
              )
              .normalize()
            const info = hits.trace(eyePos, miss)
            if (info && info.point.distanceTo(camera.position) < 15)
              hits.impact(info, miss)
          }
        }
      } else {
        b.wind = 0
        b.wait = Math.max(zombie ? 0 : 0.72, b.wait)
      }
      const pace = b.stagger
        ? 0.09
        : zombie
          ? 1.42 +
            wave * 0.43 +
            (b.heavy
              ? -0.32
              : b.rush
                ? 0.54 + 0.47 * Math.max(0, Math.sin(time * 3.2 + b.side))
                : 0)
          : b.rearm || b.dodge > 0
            ? 1.68
            : seen
              ? 1.14
              : b.alert > 0
                ? 2.45
                : 1.55
      for (const other of bots) {
        if (other === b || other.life <= 0) continue
        const delta = p.clone().sub(other.body.position)
        const gap = delta.length()
        if (gap < 1.34) {
          dx += delta.x * (1.34 - gap) * 1.8
          dz += delta.z * (1.34 - gap) * 1.8
        }
      }
      b.velocity.lerp(
        new V(dx, 0, dz)
          .normalize()
          .multiplyScalar(
            pace * (b.hobble ? 0.53 + 0.19 * Math.sin(b.hobble * 14) : 1),
          ),
        1 - Math.exp(-dt * 9),
      )
      let speed = 0
      if (b.velocity.lengthSq() > 0.002) {
        let delta = b.velocity.clone().multiplyScalar(dt)
        let old = p.clone()
        move(p, delta.x, delta.z, 0.32)
        if (
          p.distanceTo(player) < 0.82 ||
          bots.some(
            (o) =>
              o !== b && o.life > 0 && p.distanceTo(o.body.position) < 0.68,
          )
        )
          p.copy(old)
        if (old.distanceTo(p) < dt * 0.3) {
          b.stuck += dt
          if (b.stuck > 0.34) {
            b.side *= -1
            b.stuck = 0
            b.reroute = 1.48
          }
        } else b.stuck = 0
        speed = p.distanceTo(old) / dt
        if (!seen) {
          const deltaYaw = Math.atan2(-delta.x, -delta.z) - b.body.rotation.y
          b.body.rotation.y += clamp(
            Math.atan2(Math.sin(deltaYaw), Math.cos(deltaYaw)),
            -dt * 6,
            dt * 6,
          )
        }
        const gait = Math.floor(b.walk / Math.PI)
        b.walk += old.distanceTo(p) * 5.35
        if (gait !== Math.floor(b.walk / Math.PI) && dist < 13) {
          const pan = dir.z * Math.sin(yaw) - dir.x * Math.cos(yaw)
          const gain = (1 - dist / 13) * (seen ? 0.53 : 0.27)
          noise(310, 0.22, gain, 0, pan)
          noise(2230, 0.19, gain * 0.16, 0.02, pan)
        }
      }
      p.y = yard.height(p.x, p.z)
      b.animate(
        dt,
        speed,
        b.duck,
        b.flash.visible,
        speed > 0.08 && seen
          ? clamp(
              (b.velocity.z * Math.sin(b.body.rotation.y) -
                b.velocity.x * Math.cos(b.body.rotation.y)) /
                Math.max(0.45, speed),
              -1,
              1,
            )
          : 0,
        b.rest,
        b.wind,
      )
    }
  }
  function update(dt) {
    time += dt
    yard.weather(dt)
    particles(dt)
    hits.update(dt)
    since += dt
    queued = Math.max(0, queued - dt)
    const held = (k) => +keys.has(k),
      motion = cfg.motion / 100
    let x = held('KeyD') - held('KeyA'),
      z = held('KeyS') - held('KeyW')
    crouch = damp(crouch, held('KeyC') || held('ControlLeft'), 12, dt)
    run = damp(
      run,
      held('ShiftLeft') &&
        z < 0 &&
        !focus &&
        !trigger &&
        crouch < 0.1 &&
        !reload
        ? 1
        : 0,
      9,
      dt,
    )
    draw = Math.max(0, draw - dt)
    if (swap >= 0 && !draw) {
      equip(swap)
      swap = -1
    }
    aim = damp(aim, focus && !reload && !draw ? 1 : 0, 12, dt)
    lean = damp(lean, (held('KeyE') - held('KeyQ')) * (1 - run), 11, dt)
    let speed = (2.47 + run * 2.95) * (1 - 0.45 * crouch) * (1 - 0.46 * aim)
    let direction = new V(x, 0, z)
      .normalize()
      .applyAxisAngle(new V(0, 1, 0), yaw)
    velocity.lerp(direction.multiplyScalar(speed), 1 - Math.exp(-dt * 12))
    let before = player.clone()
    move(player, velocity.x * dt, velocity.z * dt, 0.34)
    player.y = yard.height(player.x, player.z)
    if (
      bots.some((b) => b.life > 0 && b.body.position.distanceTo(player) < 0.65)
    )
      player.copy(before)
    let travel = before.distanceTo(player)
    stride += travel * (4.38 - run * 0.87)
    if (Math.floor(stride / Math.PI) > step) {
      step++
      noise(260 + random() * 60, 0.23, 0.74 + run * 0.45)
      noise(3300, 0.17, 0.115, 0.014)
    }
    const bob = motion * Math.min(1, travel / dt / 3) * (1 - 0.72 * aim)
    let side = 0.32 * lean + 0.049 * bob * Math.sin(stride)
    camera.position.copy(player)
    move(camera.position, side * Math.cos(yaw), -side * Math.sin(yaw), 0.13)
    camera.position.y =
      player.y +
      1.54 -
      0.59 * crouch +
      0.046 * bob * Math.sin(stride * 2) +
      0.012 * bob * Math.sin(stride * 4 - 0.91) +
      0.007 * Math.sin(time * 2) * motion
    springs(dt)
    drift = damp(drift, 0, 6, dt)

    lagX = damp(lagX, 0, 9.2 + aim * 4, dt)
    lagY = damp(lagY, 0, 9.2 + aim * 4, dt)
    roll = damp(
      roll,
      -lean * 0.41 +
        motion *
          (lagX * 0.39 -
            x * 0.049 +
            bob * 0.045 * Math.sin(stride) +
            0.008 * Math.sin(time * 1.8)),
      12,
      dt,
    )
    camera.rotation.set(
      pitch +
        kick +
        bump * 0.11 +
        bob * 0.014 * Math.cos(stride * 2) -
        lagY * 0.18 * motion,
      yaw + drift + lagX * 0.18 * motion,
      roll + twist * 0.18,
      'YXZ',
    )
    camera.fov = 78 - aim * 18 + run * 6
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    flash -= dt
    delay -= dt
    if (reload > 0) {
      let prev = reload
      reload = Math.max(0, reload - dt)
      for (const [phase, hz, vol] of [
        [0.205, 3400, 0.33],
        [0.24, 1020, 0.39],
        [0.44, 380, 0.21],
        [0.7, 890, 0.58],
        [0.72, 2750, 0.37],
        [0.818, 4800, 0.36],
        [0.87, 1750, 0.51],
      ]) {
        const left = charge() * (1 - phase)
        if ((phase < 0.8 || !ammo) && prev > left && reload <= left)
          noise(hz, 0.14, vol)
      }
      if (!reload) {
        let n = Math.min((pistol ? 15 : 30) - ammo, reserve)
        ammo += n
        reserve -= n
      }
    }
    const t = reload ? 1 - reload / charge() : 0,
      S = T.MathUtils.smoothstep
    const cycle = S(t, 0, 0.205) - S(t, 0.8, 1),
      seat = Math.sin(Math.PI * S(t, 0.7, 0.785)),
      tilt = S(t, 0.07, 0.29) - S(t, 0.665, 0.945),
      rest = 1 - aim
    const dip = Math.sin(Math.PI * S(t, 0.22, 0.71))
    const pull = ammo ? 0 : Math.sin(Math.PI * S(t, 0.769, 0.919))
    const lower = S(t, 0.322, 0.48) - S(t, 0.52, 0.67)
    const gaze = (S(t, 0, 0.24) - S(t, 0.71, 0.99)) * motion
    camera.rotation.x -= 0.105 * gaze
    camera.rotation.z += 0.032 * gaze
    camera.updateMatrixWorld()
    const nearby = wall(camera.position, camera.getWorldDirection(new V()))
    low = damp(
      low,
      Math.max(
        swap >= 0 ? 1 - draw / 0.21 : draw / 0.43,
        run,
        1 - T.MathUtils.smoothstep(nearby, 0.32, pistol ? 0.67 : 0.96),
      ),
      16,
      dt,
    )
    const sx = lagX * (0.24 - 0.21 * aim),
      sy = lagY * (0.22 - 0.19 * aim)
    const breathe =
      motion * (0.0028 * Math.sin(time * 2.1) + 0.00085 * Math.sin(time * 3.1))
    const carry = bob * rest * (1 - cycle)
    weapon.position.set(
      rest * (pistol ? 0.028 : 0.067) -
        sx +
        bob * 0.026 * Math.sin(stride - 0.47) +
        cycle * (pistol ? 0.142 : 0.106) -
        tilt * 0.025 +
        dip * 0.013 -
        pull * 0.012,
      -0.0011 -
        carry * 0.078 -
        rest * (pistol ? 0.066 : 0.092) -
        sy +
        bob * 0.017 * Math.cos(stride * 2 - 0.65) -
        low * 0.14 -
        (-cycle * (pistol ? 0.094 : 0.136) - seat * 0.009) -
        lower * 0.069 +
        breathe -
        dip * 0.018 +
        pull * 0.009,
      (pistol ? -0.393 : -0.374) -
        rest * 0.008 +
        bump * 0.34 +
        low * 0.064 +
        cycle * (pistol ? -0.021 : -0.104),
    )
    weapon.rotation.set(
      0.037 * rest -
        carry * 0.093 -
        lagY * 0.225 +
        bump +
        cycle * 0.164 -
        dip * 0.072 +
        pull * 0.04 +
        seat * 0.062 -
        low * 0.51,
      (pistol ? 0.032 : 0.081) * rest -
        lagX * 0.265 +
        low * 0.56 +
        tilt * (pistol ? 0.35 : 0.295) +
        0.028 * dip,
      -0.138 * rest -
        0.26 * lean -
        lagX * 0.52 +
        -cycle * (pistol ? 0.61 : 0.39) -
        dip * 0.092 +
        twist +
        low * 0.43 +
        bob * 0.055 * Math.sin(stride),
      'YXZ',
    )
    // Point the model at the same distant target used by the shot ray.
    const blend = rest * (1 - cycle) * (1 - low)
    const ax = (lagX * 0.104 + 0.17 * twist) * eye.aspect * 1.274
    const ay = (lagY * 0.125 + 0.26 * bump + breathe) * 1.274
    weapon.rotation.y += blend * (-ax + 0.013)
    weapon.rotation.x += blend * (ay - 0.009)
    weapon.updateMatrixWorld()
    eye.updateMatrixWorld()
    const dot = weapon
      .localToWorld(new V(0, 0, pistol ? -0.123 : -0.088))
      .project(eye)
    reticle.set(
      0.5 + 0.5 * dot.x * aim + rest * (lagX * 0.104 + 0.17 * twist),
      0.5 + 0.5 * dot.y * aim + rest * (lagY * 0.125 + 0.26 * bump + breathe),
    )
    if (
      (trigger || queued > 0) &&
      !draw &&
      !lockedShot &&
      !reload &&
      delay <= 0 &&
      ammo &&
      low < 0.48 &&
      !ending
    )
      shoot()
    gun.animate(t, since, flash > 0, !ammo)
    gun.flash.material.rotation = Math.random() * 6
    camera.getWorldDirection(scratch)
    burst.position
      .copy(gun.flash.getWorldPosition(new V()))
      .applyQuaternion(camera.quaternion)
      .add(camera.position)
    burst.intensity = flash > 0 ? (pistol ? 11 : 20) * Math.exp(-since * 55) : 0
    lamp.position.copy(camera.position)
    lamp.target.position.copy(camera.position).add(scratch)
    lamp.intensity = torch ? 210 : 0
    enemies(dt)
    damage = Math.max(0, damage - dt * 1.45)
    $('damage').style.opacity =
      hp <= 0 ? 0.19 : Math.min(1, damage + (100 - hp) * 0.003)
    $('hud').classList.toggle(
      'status',
      keys.has('Tab') || (zombie && (time < 3 || intermission > 0)),
    )
    $('time').textContent = pad(time / 60) + ':' + pad(time % 60)
    $('ammo').textContent = pad(ammo) + ' / ' + reserve
    $('health').textContent = Math.max(0, hp) + ' HP'
    $('count').textContent = zombie
      ? 'ВОЛНА ' + wave + '/3  ·  ' + points + '/15'
      : 'ЦЕЛИ  ' + points + ' / 5'
    $('info').textContent = ending
      ? hp <= 0
        ? 'СИГНАЛ ПОТЕРЯН'
        : points === total
          ? 'СЕКТОР ЧИСТ'
          : 'НЕТ ПАТРОНОВ'
      : intermission
        ? 'ВОЛНА ' + (wave + 1) + ' · ' + Math.ceil(intermission)
        : reload
          ? 'ПЕРЕЗАРЯДКА'
          : !ammo
            ? reserve
              ? '[R] ПЕРЕЗАРЯДКА'
              : 'НЕТ ПАТРОНОВ'
            : ''
    const lost = hp <= 0 ? fallDuration - ending : 0
    if (hp <= 0) {
      const fall = S(lost, 0.14, 0.72),
        bounce = Math.max(0, lost - 0.69)
      const impact = Math.exp(-bounce * 9) * Math.sin(24 * bounce)
      camera.position.y = Math.max(
        0.195 + yard.height(camera.position.x, camera.position.z),
        camera.position.y * (1 - fall) +
          (0.21 + yard.height(camera.position.x, camera.position.z)) * fall +
          0.13 * impact,
      )
      camera.rotation.z +=
        fallSide *
        (1.38 * fall - 0.16 * impact + 0.09 * S(lost, 0.72, 1.38)) *
        (0.36 + 0.64 * Math.min(1, motion))
      camera.rotation.x =
        T.MathUtils.lerp(camera.rotation.x, -0.075, fall) -
        Math.sin(fall * Math.PI) * 0.38 +
        0.12 * impact
      weapon.position.y -= 0.91 * S(lost, 0.01, 0.58)
      weapon.rotation.z -= fallSide * fall
      weapon.visible = lost < 0.59
      lamp.intensity *= 1 - S(lost, 0.38, 0.76)
      camera.updateMatrixWorld()
    }
    render(time, aim, reticle, lagX * motion, (lagY + bump) * motion, lost)
    if (!ammo && !reserve && !ending) {
      if (stock[+!pistol].some(Boolean)) equip(+!pistol)
      else ending = 1
    }
    if (ending && (ending -= dt) <= 0)
      end(points === total, points, $('time').textContent)
  }
  return {
    canvas,
    reset,
    update,
    look,
    key,
    size,
    clear,
    button: (n, on) => {
      if (ending) return
      if (n === 0) {
        if (on && !reload && !draw) queued = 0.147
        trigger = on
        if (!on) lockedShot = false
      }
      if (n === 2) focus = on
    },
  }
}
