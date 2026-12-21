import { collapse } from './fall.js'
import { optic, flame, fittings, weathering } from './gear.js'
import * as T from './assets/three.module.min.js'
import { clone } from './assets/SkeletonUtils.js'
import { library, infected } from './models.js'
import { halo, tex } from './world.js'
const V = T.Vector3,
  Q = T.Quaternion
const textile = tex('denim_fabric_04'),
  weave = tex('denim_fabric_04', true),
  leather = tex('fabric_leather_01')
const grain = tex('fabric_leather_01', true)
grain.repeat.set(1, 1)
function cloth(color, roughness = 0.76) {
  return new T.MeshStandardMaterial({
    color,
    map: leather,
    normalMap: grain,
    normalScale: new T.Vector2(0.85, 0.85),
    roughness,
  })
}
const hide = cloth(0x242422, 0.56),
  panel = cloth(0x19191b),
  coat = cloth(0x2d2e2c),
  stitch = cloth(0x464441)
coat.map = textile
coat.normalMap = weave
coat.color.set(0x6a624d)
coat.normalScale.set(1.45, 1.45)
hide.color.set(0x444440)
panel.color.set(0x373636)
stitch.color.set(0xa19785)
function seam(parent, path, r, m = stitch) {
  let curve = new T.CatmullRomCurve3(path.map((v) => new V(...v)))
  parent.add(new T.Mesh(new T.TubeGeometry(curve, 22, r, 10), m))
  if (r > 0.005) {
    const cap = new T.SphereGeometry(r, 14, 9)
    for (const v of [path[0], path[path.length - 1]]) {
      const o = new T.Mesh(cap, m)
      o.position.set(...v)
      parent.add(o)
    }
  }
}
// A shaped, tapered cuff and palm with stitch paths sewn to its surface.
function glove(parent, side, at, elbow) {
  const g = new T.Group()
  parent.add(g)
  g.position.copy(at)
  const wrist = new V(side * 0.008, -0.024, 0.08)
  const guide = new T.CatmullRomCurve3([
    new V(0, 0.01, -0.028),
    new V(0, 0, 0.012),
    wrist,
    elbow.clone().multiplyScalar(0.52),
    elbow,
  ])
  function point(t, a, raise = 0) {
    const center = guide.getPoint(t),
      axis = guide.getTangent(t)
    const right = new V().crossVectors(new V(0, 1, 0), axis).normalize(),
      up = new V().crossVectors(axis, right)
    const fold =
      t > 0.55
        ? Math.sin(77 * t + 2 * Math.sin(a)) * 0.0048 +
          Math.cos(129 * t + 3 * a) * 0.0028
        : Math.cos(a * 4 + t * 60) * 0.00065
    const w =
      t < 0.5
        ? 0.026 + 0.008 * Math.sin(6.28 * t)
        : 0.0335 + 0.031 * (t - 0.5) * 2
    const cuff = t > 0.55 && t < 0.62 ? 0.006 : t >= 0.62 ? 0.002 : 0
    const radius = (w + fold + cuff + raise) * Math.min(1, 0.1 + t * 10)
    return center
      .addScaledVector(right, Math.cos(a) * radius * 0.91)
      .addScaledVector(up, Math.sin(a) * radius * (t < 0.42 ? 1.18 : 1))
  }
  function strip(t0, t1, a0, a1, raise, m) {
    const geom = new T.BufferGeometry(),
      pts = [],
      uv = [],
      idx = []
    let rows = Math.ceil((t1 - t0) * 100),
      cols = 28
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        let t = T.MathUtils.lerp(t0, t1, i / rows),
          a = T.MathUtils.lerp(a0, a1, j / cols)
        pts.push(...point(t, a, raise).toArray())
        uv.push(a / 6.283, t)
        let k = i * (cols + 1) + j
        if (i * j)
          idx.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1)
      }
    geom.setIndex(idx)
    geom.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geom.computeVertexNormals()
    g.add(new T.Mesh(geom, m))
  }
  strip(0, 0.58, 0, Math.PI * 2, 0, hide)
  strip(0.58, 1, 0, Math.PI * 2, 0, coat)
  strip(0.56, 0.625, 0, Math.PI * 2, 0.002, panel)
  strip(0.25, 0.5, 0.5, 2.64, 0.001, panel)
  for (let i = 0; i < 7; i++) {
    const t = 0.326 + i * 0.021
    strip(t, t + 0.013, 0.8 + i * 0.036, 2.34 - i * 0.034, 0.0016, hide)
  }
  for (let t of [0.248, 0.505, 0.552, 0.624]) {
    seam(
      g,
      Array.from({ length: 20 }, (_, i) =>
        point(t, (i * Math.PI * 2) / 19, 0.0018).toArray(),
      ),
      0.00044,
      t > 0.53 ? panel : stitch,
    )
  }
  for (let a of [0.5, 2.64])
    seam(
      g,
      Array.from({ length: 12 }, (_, i) =>
        point(0.25 + (0.25 * i) / 11, a, 0.0016).toArray(),
      ),
      0.00049,
    )
  // The supporting hand uncurls while travelling between the grip and magazine.
  const digits = []
  for (let i = 0; i < 4; i++) {
    const digit = new T.Group()
    digit.position.set(0, 0.023 - 0.0182 * i, 0.005 + i * 0.002)
    g.add(digit)
    const length = [0.96, 1, 0.95, 0.8][i],
      r = [0.0091, 0.0096, 0.0092, 0.0081][i]
    const path = [
      [0, 0, 0],
      [-side * 0.009, 0, -0.024],
      [-side * 0.032, 0, -0.046 * length],
      [-side * 0.055 * length, 0.001, -0.034],
      [-side * 0.057 * length, 0.003, -0.012],
    ]
    seam(digit, path, r, hide)
    // Rubber ribs stop short of each flex crease.
    for (let j = 0; j < 3; j++) {
      const pad = new T.Mesh(new T.SphereGeometry(1, 12, 8), panel)
      pad.position.set(...path[j + 1])
      pad.position.z -= 0.003
      pad.scale.set(0.011 * length, r * 0.95, r * 0.81)
      pad.rotation.y = (j - 1) * side * 0.85
      digit.add(pad)
    }
    digits.push(digit)
  }
  const thumb = new T.Group()
  g.add(thumb)
  thumb.position.set(side * 0.003, 0.006, 0.034)
  seam(
    thumb,
    [
      [0, 0, 0],
      [-side * 0.003, 0.023, -0.017],
      [-side * 0.012, 0.029, -0.046],
      [-side * 0.018, 0.028, -0.076],
    ],
    0.0112,
    hide,
  )
  g.userData.curl = (open, press) => {
    digits.forEach((finger, i) => {
      finger.rotation.y =
        side * (-open * (0.71 + 0.075 * i) + (i === 0 ? press * 0.17 : 0))
      finger.rotation.x = open * (0.11 - 0.08 * i)
    })
    thumb.rotation.z = side * open * 0.42
    thumb.rotation.x = open * 0.27
  }
  // Back-of-hand reinforcement with a bound edge and twin sleeve seams.
  for (let a of [1.32, 1.41, 2.21]) {
    seam(
      g,
      Array.from({ length: 18 }, (_, j) =>
        point(0.624 + (0.36 * j) / 17, a, 0.0009).toArray(),
      ),
      0.00063,
      stitch,
    )
  }
  strip(0.515, 0.561, 0, Math.PI * 2, 0.0023, panel)
  for (let i = 0; i < 4; i++) {
    const pad = new T.Mesh(new T.SphereGeometry(1, 16, 10), panel)
    g.add(pad)
    pad.scale.set(0.008, 0.01, 0.015)
    pad.position.set(
      side * (0.026 + 0.003 * Math.sin(i)),
      0.023 - i * 0.016,
      -0.001 + i * 0.002,
    )
    pad.rotation.y = side * 0.39
  }
  // Bend the sleeve from the wrist to a camera-space elbow. The grip stays rigid.
  const attrs = g.children
    .filter((o) => o.isMesh)
    .map((o) => {
      const p = o.geometry.attributes.position
      const base = p.array.slice()
      const weights = new Float32Array(p.count)
      for (let i = 0; i < p.count; i++) {
        const local = new V().fromBufferAttribute(p, i).applyMatrix4(o.matrix)
        const w = T.MathUtils.smoothstep(local.z, 0.062, elbow.z)
        weights[i] = w
      }
      return { p, base, weights, geometry: o.geometry }
    })
  g.userData.bend = (strength) => {
    const goal = g
      .worldToLocal(new V(side * 0.27, -0.32, 0.035))
      .sub(elbow)
      .multiplyScalar(strength)
    for (const { p, base, weights, geometry } of attrs) {
      for (let i = 0; i < p.count; i++) {
        const w = weights[i]
        if (w)
          p.setXYZ(
            i,
            base[3 * i] + w * goal.x,
            base[3 * i + 1] + w * goal.y,
            base[3 * i + 2] + w * goal.z,
          )
      }
      p.needsUpdate = true
      if (p.count > 360) geometry.computeVertexNormals()
    }
  }
  return g
}
export function equipment(root) {
  const kits = []
  for (let pistol of [false, true]) {
    const frame = new T.Group(),
      model = library[pistol ? 'service_pistol' : 'rifle'].scene.clone()
    root.add(frame)
    frame.add(model)
    model.rotation.y = pistol ? Math.PI / 2 : Math.PI
    if (pistol) {
      for (const o of model.children)
        o.visible =
          !o.name.endsWith('_b') &&
          !o.name.endsWith('_empty') &&
          !o.name.endsWith('_bullet')
    } else optic(frame)
    model.position.y = pistol ? -0.08 : -0.147
    model.traverse((o) => {
      if (o.isMesh) {
        o.material = o.material.clone()
        o.material.color.multiplyScalar(pistol ? 0.89 : 0.32)
        o.material.roughness = Math.max(0.56, o.material.roughness)
        o.material.envMapIntensity = 1.36
        if (!pistol) weathering(o.material)
      }
    })
    const mag = model.getObjectByName(
        pistol ? 'service_pistol_magazine_loaded' : 'magazine',
      ),
      slide = model.getObjectByName(pistol ? 'service_pistol_slide_a' : 'bolt')
    fittings(frame, pistol, mag)
    const flash = halo(
      frame,
      0,
      pistol ? -0.019 : -0.089,
      pistol ? -0.175 : -0.553,
      pistol ? 0.084 : 0.124,
      0xffca80,
    )
    const star = flame(frame, flash.position, pistol)
    const muzzle = new T.PointLight(0xff9944, 0, 0.8)
    frame.add(muzzle)
    muzzle.position.copy(flash.position)
    const left = glove(
      frame,
      -1,
      pistol ? new V(-0.027, -0.086, -0.012) : new V(-0.031, -0.131, -0.257),
      new V(-0.235, -0.25, 0.44),
    )
    const right = glove(
      frame,
      1,
      new V(
        pistol ? 0.022 : 0.033,
        pistol ? -0.086 : -0.19,
        pistol ? 0.038 : 0.029,
      ),
      new V(0.261, -0.217, 0.39),
    )
    if (!pistol) right.rotation.x = -0.26
    const rest = left.position.clone(),
      magRest = mag.position.clone(),
      boltRest = slide.position.clone()
    if (pistol) magRest.x = 0
    // Detach the spent magazine in view space before bringing the spare up.
    const emptyClip = pistol
      ? model.getObjectByName('service_pistol_magazine_empty')
      : mag
    const dropped = emptyClip.clone()
    dropped.visible = false
    root.parent.add(dropped)
    let lastPhase = 0,
      flight = 0
    const tumble = new V()
    const handle = pistol
      ? model.getObjectByName('service_pistol_hammer_a')
      : model.getObjectByName('charging_handle')
    const handleRest = handle.position.clone()
    const smooth = T.MathUtils.smoothstep
    kits.push({
      frame,
      flash,
      animate(t, elapsed, firing, empty) {
        muzzle.intensity = firing ? 0.84 : 0
        flash.visible = star.visible = firing
        if (firing) star.userData.pulse()
        const reach = smooth(t, 0.069, 0.218) - smooth(t, 0.79, 0.981)
        const out = smooth(t, 0.205, 0.393) - smooth(t, 0.457, 0.714)
        const release =
          Math.sin(Math.PI * smooth(t, 0.048, 0.208)) +
          0.75 * Math.sin(Math.PI * smooth(t, 0.723, 0.963))
        left.userData.curl(release, 0)
        right.userData.curl(0, 1 - smooth(elapsed, 0.018, 0.12))
        right.rotation.y = 0.07 * reach
        const seat = Math.sin(Math.PI * smooth(t, 0.705, 0.78))
        const tap = empty ? smooth(t, 0.75, 0.806) - smooth(t, 0.84, 0.915) : 0
        const away = Math.sin(Math.PI * smooth(t, 0.21, 0.705))
        const off = (pistol ? 0.33 : 0.311) * out
        mag.position.copy(magRest)
        mag.position.y += 0.006 * seat - off
        if (pistol) {
          mag.position.z = -away * 0.026
          mag.position.x -= out * 0.051
        } else {
          mag.position.x += away * 0.08
          mag.position.z -= out * 0.033
        }
        mag.rotation.z = pistol ? -0.13 * away : 0.21 * away
        mag.rotation.y = away * 0.26
        if (t === 0 || t < lastPhase) {
          flight = 0
          dropped.visible = false
        }
        if (lastPhase < 0.242 && t >= 0.242) {
          mag.updateWorldMatrix(true, false)
          mag.matrixWorld.decompose(
            dropped.position,
            dropped.quaternion,
            dropped.scale,
          )
          tumble.copy(dropped.position)
          dropped.visible = true
        }
        flight = Math.max(0, (t - 0.242) * (pistol ? 1.83 : 2.26))
        if (flight > 0.42) dropped.visible = false
        if (dropped.visible) {
          dropped.position.copy(tumble)
          dropped.position.y -= flight * (0.66 + 4.905 * flight)
          dropped.position.x -= flight * 0.33
          dropped.position.z -= flight * 0.15
          dropped.rotation.x += (t - lastPhase) * 3.2
          dropped.rotation.z -= (t - lastPhase) * 6.7
        }
        mag.visible = t < 0.242 || t >= 0.407
        const bending = t || lastPhase
        lastPhase = t
        // Follow the moving magazine in the same coordinate system as the hand.
        mag.updateWorldMatrix(true, false)
        const contact = new V(
          pistol ? -0.007 : 0,
          pistol ? -0.047 : -0.122,
          pistol ? -0.033 : 0.033,
        )
        const newMag = frame.worldToLocal(mag.localToWorld(contact))
        newMag.x -= 0.004
        newMag.y -= 0.028 * Math.sin(Math.PI * smooth(t, 0.245, 0.49))
        left.position.copy(rest).lerp(newMag, reach)
        left.position.x -= 0.046 * Math.sin(reach * Math.PI) + 0.038 * release
        left.position.y -= 0.043 * Math.sin(reach * Math.PI) + 0.025 * release
        left.position.lerp(
          new V(-0.043, pistol ? -0.029 : -0.082, 0.022 + tap * 0.057),
          pistol ? tap * 0.19 : tap,
        )
        left.rotation.set(
          -0.18 * reach + 0.27 * tap,
          -0.32 * away,
          0.25 * reach - 0.27 * tap,
        )
        if (bending) {
          const strength = smooth(t, 0, 0.19) - smooth(t, 0.79, 1)
          left.userData.bend(strength)
          right.userData.bend(0.72 * strength)
        }
        const back = Math.max(0, 1 - smooth(elapsed, 0.018, 0.097))
        const cycle = Math.max(
          empty && (!t || t < 0.83) ? 1 : 0,
          back,
          pistol ? 0 : tap,
        )
        slide.position.copy(boltRest)
        if (pistol) {
          slide.position.x -= cycle * 0.034
          handle.rotation.z = back * -0.41
        } else {
          slide.position.z -= cycle * 0.046
          handle.position.z = handleRest.z - tap * 0.05
        }
      },
    })
  }
  return kits
}
function aimBone(from, to, target) {
  const origin = from.getWorldPosition(new V()),
    q = from.parent.getWorldQuaternion(new Q())
  const a = to.getWorldPosition(new V()).sub(origin).normalize()
  const b = target.sub(origin).normalize()
  const turn = new Q().setFromUnitVectors(a, b)
  from.quaternion.premultiply(q.clone().invert().multiply(turn).multiply(q))
}
export function soldier(scene, index, zombie) {
  const body = new T.Group(),
    asset = library[zombie ? infected[index] : 'soldier'],
    skin = clone(asset.scene)
  skin.scale.multiplyScalar(zombie ? 1 : 1.055)
  body.add(skin)
  scene.add(body)
  skin.traverse((o) => {
    if (o.isMesh) {
      o.material = o.material.clone()
      if (zombie) {
        o.castShadow = o.receiveShadow = true
        o.frustumCulled = false
        o.material.metalness = 0
        o.material.color.set(0x958d83)
        o.material.onBeforeCompile = (s) => {
          s.fragmentShader = s.fragmentShader.replace(
            '#include <map_fragment>',
            `
          #include <map_fragment>
          float ash=dot(diffuseColor.rgb,vec3(.27,.57,.16));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(ash)*vec3(.85,.91,.86),.51);
          `,
          )
        }
        return
      }
      o.material.color.multiply(
        new T.Color([0x605e58, 0x44484d, 0x626658, 0x514d43, 0x505150][index]),
      )
      o.frustumCulled = false
    }
  })
  const mixer = new T.AnimationMixer(skin)
  const action = (name) =>
    mixer.clipAction(T.AnimationClip.findByName(asset.animations, name)).play()
  const bone = (name) => skin.getObjectByName('mixamorig' + name)
  const flash = halo(body, 0, 1.42, -0.9, 0.65)
  flash.visible = false
  const rifle = zombie ? new T.Group() : library['rifle-small'].scene.clone()
  if (zombie) {
    skin.rotation.y = Math.PI
    bone('Head').scale.multiplyScalar(0.69)
    for (const side of ['Left', 'Right']) {
      bone(side + 'Hand').scale.multiplyScalar(0.72)
      bone(side + 'Foot').scale.multiplyScalar(0.84)
    }
    const idle = action('Zombie Idle'),
      walk = action(index % 2 ? 'Zombie Shamble' : 'Zombie Drag'),
      reach = action('Zombie Reach'),
      attack = action('Zombie Attack')
    const hips = bone('Hips'),
      spine = bone('Spine2')
    const pose = spine.quaternion.clone()
    let lastWind = 0,
      hit = 0
    function animate(dt, speed, duck, firing, strafe, rest, wind = 0) {
      spine.quaternion.copy(pose)
      if (wind > 0 && !lastWind) attack.reset().setLoop(T.LoopOnce, 1).play()
      lastWind = wind
      attack.timeScale = 1.87
      attack.weight = T.MathUtils.damp(attack.weight, wind ? 1 : 0, 14, dt)
      walk.timeScale = Math.min(2.1, 0.69 + speed * 0.43)
      const motion = Math.min(1, speed * 1.6) * (1 - attack.weight)
      reach.weight = motion * (index % 2 ? 0.54 : 0.23)
      walk.weight = motion - reach.weight
      idle.weight = Math.max(0, 1 - motion - attack.weight)
      mixer.update(dt)
      hips.position.x = hips.position.z = 0
      pose.copy(spine.quaternion)
      spine.rotation.x -= hit * 0.31
      spine.rotation.z += hit * 0.16
      hit *= Math.exp(-dt * 9)
    }
    function reset() {
      lastWind = hit = 0
      attack.stop()
      attack.weight = 0
      mixer.setTime(index * 0.34)
      animate(0.016, 0)
    }
    return {
      body,
      flash,
      animate,
      reset,
      hit() {
        hit = 1
      },
      ...damageModel(bone, rifle),
    }
  }
  const idle = action('Idle'),
    walk = action('Walk'),
    run = action('Run')
  run.weight = 0
  walk.weight = 0
  walk.time = Math.random()
  rifle.rotation.y = Math.PI
  body.add(rifle)
  // The head joint uses centimetres and positive local Z points forward.
  const head = bone('Head'),
    helmet = new T.Group()
  helmet.position.set(0, 17.4, 1)
  helmet.scale.set(0.73, 0.76, 0.76)
  helmet.rotation.x = -0.19
  head.add(helmet)
  const shell = new T.MeshStandardMaterial({
    color: [0x343936, 0x23282d, 0x45473c, 0x3b3429, 0x2d3034][index],
    roughness: 0.71,
    normalMap: grain,
  })
  const visor = new T.MeshStandardMaterial({
    color: 0x171d1d,
    metalness: 0.63,
    roughness: 0.18,
  })
  function cap(m, x, y, z, w, h, d, limit = Math.PI) {
    const o = new T.Mesh(
      new T.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, limit),
      m,
    )
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    o.castShadow = true
    helmet.add(o)
    return o
  }
  shell.color.multiplyScalar(0.47)
  cap(shell, 0, 0, 0, 15.7, 10.2, 17.4, 1.76)
  const mount = new T.Mesh(new T.BoxGeometry(6.6, 5.1, 1.9), panel)
  mount.position.set(0, 2.1, 16.9)
  mount.rotation.x = 0.25
  helmet.add(mount)
  for (const x of [-1, 1]) {
    cap(hide, x * 2, 2, 18, 0.59, 0.63, 0.36)
    cap(shell, x * 13, 1.4, 6.6, 3.8, 2.65, 7.83)
  }
  cap(panel, 0, -1.2, 1.8, 15.8, 1.68, 18.3)
  cap(hide, 0, -5, 13, 12.72, 4.6, 5.1)
  for (const x of [-1, 1]) {
    cap(visor, x * 5.45, -4.8, 16, 5.53, 2.89, 2.67).rotation.y = x * 0.29
    cap(panel, x * 14, -5, 0, 2.62, 5.57, 4.93)
    cap(shell, x * 15, -5, 0, 1.64, 4.67, 4.3)
  }
  const arms = ['Left', 'Right'].map((side, i) => ({
    s: i * 2 - 1,
    upper: bone(side + 'Arm'),
    fore: bone(side + 'ForeArm'),
    hand: bone(side + 'Hand'),
    fingers: bone(side + 'HandMiddle1'),
  }))
  for (let { hand } of arms) hand.scale.multiplyScalar(0.76)
  // Restore the animation pose before applying the next procedural offsets.
  const adjusted = [
    'Head',
    'Spine',
    'Spine1',
    'RightUpLeg',
    'RightLeg',
    'LeftUpLeg',
    'LeftLeg',
    'LeftArm',
    'LeftForeArm',
    'RightArm',
    'RightForeArm',
    'LeftHand',
    'RightHand',
  ].map((name) => bone(name))
  const pose = adjusted.map((j) => j.quaternion.clone())
  const hips = bone('Hips')
  let pivot = 0,
    flinch = 0,
    recover = 0
  const bindPos = hips.position.clone(),
    bindRot = hips.quaternion.clone()
  const reset = () => {
    hips.position.copy(bindPos)
    hips.quaternion.copy(bindRot)
    skin.rotation.y = 0
    rifle.rotation.set(0, Math.PI, 0)
    pivot = flinch = recover = 0
    mixer.setTime(Math.random())
    animate(0.016, 0, 0, false)
  }
  function animate(dt, speed, duck, firing, strafe = 0, resting = 0, wind = 0) {
    const moving = speed > 0.08
    run.weight = T.MathUtils.damp(run.weight, speed > 2 ? 0.96 : 0, 8, dt)
    walk.weight = Math.min(
      1 - run.weight,
      T.MathUtils.damp(walk.weight, moving && speed <= 2 ? 1 : 0, 11, dt),
    )
    walk.timeScale = Math.max(0.43, speed / 1.49)
    run.timeScale = 0.75
    idle.weight = 1 - walk.weight - run.weight
    flinch *= Math.exp(-dt * 9)
    recover = T.MathUtils.damp(recover, firing ? 0.075 : 0, 24, dt)
    adjusted.forEach((j, i) => j.quaternion.copy(pose[i]))
    mixer.update(dt)
    adjusted.forEach((j, i) => pose[i].copy(j.quaternion))
    pivot = T.MathUtils.damp(pivot, moving ? strafe * 0.87 : 0, 9, dt)
    skin.rotation.y = pivot
    bone('Spine').rotation.x += flinch * 0.25 - duck * 0.27
    bone('Spine').rotation.z += flinch * 0.15
    skin.position.y = -duck * 0.104
    for (const side of ['Left', 'Right']) {
      bone(side + 'UpLeg').rotation.x += duck * 0.43
      bone(side + 'Leg').rotation.x -= duck * 0.81
    }
    bone('Spine').rotation.y -= pivot * 0.49
    bone('Spine1').rotation.y -= pivot * 0.51
    const y =
      body.worldToLocal(bone('Neck').getWorldPosition(new V())).y - 0.165
    rifle.position.set(
      0.105,
      y + 0.028 - resting * 0.136,
      -0.302 + recover * 0.67,
    )
    rifle.rotation.x = recover + flinch * 0.2 - resting * 0.44
    rifle.rotation.z = resting * 0.32
    flash.position
      .copy(rifle.position)
      .add(new V(0, 0.058, -0.58).applyQuaternion(rifle.quaternion))
    for (let { s, upper, fore, hand, fingers } of arms) {
      // Analytic two-link arm IK with an outward pole for the elbow.
      const grip = (
        s === 1 ? new V(0.057, -0.054, 0.077) : new V(-0.069, -0.021, -0.11)
      )
        .applyQuaternion(rifle.quaternion)
        .add(rifle.position)
      const shoulder = body.worldToLocal(upper.getWorldPosition(new V()))
      const forward = grip.clone().sub(shoulder).normalize()
      const a = fore.position.length() * 0.01055,
        b = hand.position.length() * 0.01055
      const d = T.MathUtils.clamp(
        grip.distanceTo(shoulder),
        Math.abs(a - b) + 0.004,
        a + b - 0.004,
      )
      const offset = (a * a - b * b + d * d) / (2 * d)
      const pole = new V(s * 0.68, -1, 0.11).projectOnPlane(forward).normalize()
      const elbow = shoulder
        .clone()
        .addScaledVector(forward, offset)
        .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - offset * offset)))
      aimBone(upper, fore, body.localToWorld(elbow))
      aimBone(fore, hand, body.localToWorld(grip))
      const palm = (
        s === 1 ? new V(0.016, -0.029, -0.014) : new V(-0.008, 0.026, -0.197)
      )
        .applyQuaternion(rifle.quaternion)
        .add(rifle.position)
      aimBone(hand, fingers, body.localToWorld(palm))
    }
  }
  return {
    body,
    flash,
    animate,
    reset,
    hit() {
      flinch = 1
    },
    ...damageModel(bone, rifle),
  }
}
function damageModel(bone, rifle) {
  const targets = [
    ['Head', 'Head', 0.156, 110],
    ['Neck', 'Hips', 0.202, 53],
    ...['Left', 'Right'].flatMap((s) => [
      [s + 'Arm', s + 'ForeArm', 0.091, 34],
      [s + 'ForeArm', s + 'Hand', 0.078, 34],
      [s + 'UpLeg', s + 'Leg', 0.112, 34],
      [s + 'Leg', s + 'Foot', 0.091, 34],
    ]),
  ].map(([a, b, r, damage]) => ({ a: bone(a), b: bone(b), r, damage }))
  function intersect(ray, limit) {
    let result = null
    const start = new V(),
      end = new V(),
      near = new V()
    for (const { a, b, r, damage } of targets) {
      a.getWorldPosition(start)
      b.getWorldPosition(end)
      if (a === b) end.y += 0.14
      const d2 = ray.distanceSqToSegment(start, end, near)
      if (d2 >= r * r) continue
      const distance = ray.origin.distanceTo(near) - Math.sqrt(r * r - d2)
      if (distance > 0 && distance < limit) {
        result = { distance, damage }
        limit = distance
      }
    }
    return result
  }
  return {
    intersect,
    falling: (bounds, dir, v) => collapse(bone, rifle, bounds, dir, v),
  }
}
