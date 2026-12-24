import { combineAttachment } from './visibility.js'
import { protection, sleeve } from './gloves.js'
import { collapse } from './fall.js'
import { flame } from './gear.js'
import { equipmentMesh } from './armory.js'
import * as T from './assets/three.module.min.js'
import { clone } from './assets/SkeletonUtils.js'
import { library, infected } from './models.js'
import { halo, tex, paint } from './world.js'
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
  coat = cloth(0x2d2e2c)
coat.map = textile
coat.normalMap = weave
coat.color.set(0x655341)
coat.normalScale.set(1.45, 1.45)
hide.color.set(0x545754)
panel.color.set(0x484742)
// A shared woven shell cover with faded dye, stitching and a worn lower hem.
const helmetCloth = paint(
  (ctx, w, h) => {
    ctx.fillStyle = '#867e67'
    ctx.fillRect(0, 0, w, h)
    let seed = 592
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const tones = ['#494b40', '#636653', '#353731', '#978f78', '#716554']
    for (let i = 0; i < 660; i++) {
      const x = rnd() * w,
        y = rnd() * h,
        r = 4 + 24 * rnd()
      ctx.fillStyle = tones[i % 5]
      for (let n = 0; n < 11; n++) {
        ctx.beginPath()
        ctx.ellipse(
          x + r * rnd(),
          y + r * rnd(),
          r * (0.36 + rnd()),
          r * (0.12 + 0.46 * rnd()),
          rnd() - 0.5,
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }
    }
    for (let i = 0; i < 36000; i++) {
      ctx.fillStyle = rnd() > 0.5 ? '#16171640' : '#fff9de44'
      ctx.fillRect(rnd() * w, rnd() * h, 2.1, 1.3)
    }
    for (let x = 0; x < w; x += w / 6) {
      ctx.fillStyle = '#121311a0'
      ctx.fillRect(x, 0, 6, h)
      ctx.fillStyle = '#dad1b6ab'
      for (let y = 0; y < h; y += 10) ctx.fillRect(x + 1, y, 2, 6)
    }
  },
  768,
  384,
)
// WebXR hands use independent joints in armature space. Propagate each
// segment's rest vector through its parent's curl without scaling the fingers.
function glove(parent, side, at, elbow, pistol) {
  const g = new T.Group(),
    hand = clone(library[side === 1 ? 'right' : 'left'].scene)
  parent.add(g)
  g.position.copy(at)
  g.add(hand)
  hand.rotation.x = Math.PI / 2
  hand.position.set(-side * 0.03, 0.011, 0.016)
  hand.scale.set(1.04, 1, 1.01)
  let mesh
  hand.traverse((o) => {
    if (o.isSkinnedMesh) {
      mesh = o
      o.material = hide
      o.frustumCulled = false
    }
  })
  protection(g, side, mesh)
  const joint = (name) => mesh.skeleton.bones.find((b) => b.name === name)
  const fingers = ['index', 'middle', 'ring', 'pinky'].map((name) =>
    ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(
      (key) => joint(name + '-finger-' + key),
    ),
  )
  const thumb = ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'].map(
    (key) => joint('thumb-' + key),
  )
  const originals = new Map(
    mesh.skeleton.bones.map((b) => [
      b,
      { p: b.position.clone(), q: b.quaternion.clone() },
    ]),
  )
  const rot = new Q(),
    axis = new V(0, 0, 1)
  function curl(chain, angles) {
    for (let i = 0; i < chain.length; i++) {
      const bone = chain[i],
        orig = originals.get(bone)
      if (i)
        bone.position
          .copy(orig.p)
          .sub(originals.get(chain[i - 1]).p)
          .applyQuaternion(rot)
          .add(chain[i - 1].position)
      rot.setFromAxisAngle(axis, side * angles[i])
      bone.quaternion.copy(rot).multiply(orig.q)
    }
  }
  // Aim the thumb around the grip, preserving the length of each phalanx.
  const thumbVectors = (
    side > 0
      ? [
          [-26, -12, -6],
          [-4, -30, 4],
          [1, -14, 2],
        ]
      : pistol
        ? [
            [-3, -27, -6],
            [5, -32, -4],
            [4, -13, 0],
          ]
        : [
            [3, -25, -14],
            [4, -31, -13],
            [3, -14, 1],
          ]
  ).map((v) => new V(...v).normalize())
  const direction = new V(),
    offset = new V(),
    turn = new Q()
  function wrapThumb(openness) {
    for (let i = 0; i < 3; i++) {
      const a = thumb[i],
        b = thumb[i + 1]
      offset.subVectors(originals.get(b).p, originals.get(a).p)
      const len = offset.length()
      offset.normalize()
      direction
        .copy(thumbVectors[i])
        .lerp(offset, openness * 0.54)
        .normalize()
      turn.setFromUnitVectors(offset, direction)
      b.position.copy(a.position).addScaledVector(direction, len)
      a.quaternion.copy(turn).multiply(originals.get(a).q)
      if (i === 2) b.quaternion.copy(turn).multiply(originals.get(b).q)
    }
  }
  let last = -1,
    trigger = -1
  g.userData.curl = (open, press) => {
    if (open === last && press === trigger) return
    last = open
    trigger = press
    fingers.forEach((f, i) => {
      const k = 1 - T.MathUtils.smoothstep(open, 0.025 * i, 1) * 0.84
      f[0].position.copy(originals.get(f[0]).p)
      const index = side === 1 && i === 0
      const a = index
        ? 0.105 + 0.132 * press
        : side === 1
          ? pistol
            ? 1.034 - 0.058 * i
            : [0, 1.337, 1.23, 0.94][i]
          : 0.75 + i * 0.045
      curl(f, [
        -a * k,
        -(index
          ? 1.68 + press * 0.24
          : side === 1
            ? 2.66 + 0.066 * i
            : 1.99 + 0.078 * i) * k,
        -(index ? 2.54 : side === 1 ? 3.44 : 2.86) * k,
        -2.86 * k,
      ])
    })
    if (side > 0 && !pistol) for (const j of fingers[0]) j.position.z -= 0.011
    wrapThumb(open)
  }
  g.userData.bend = sleeve(parent, joint('wrist'), elbow, side, coat)
  return g
}
export function equipment(root) {
  const kits = []
  for (let pistol of [false, true]) {
    const frame = new T.Group()
    root.add(frame)
    const { mag, slide, handle, round, tip } = equipmentMesh(frame, pistol)
    const flash = halo(
      frame,
      tip.x,
      tip.y,
      tip.z,
      pistol ? 0.064 : 0.106,
      0xffdbad,
    )
    const star = flame(frame, flash.position, pistol)
    const muzzle = new T.PointLight(0xff9944, 0, 0.8)
    frame.add(muzzle)
    muzzle.position.copy(flash.position)
    const left = glove(
      frame,
      -1,
      pistol ? new V(-0.032, -0.102, -0.002) : new V(-0.037, -0.138, -0.257),
      new V(-0.235, -0.25, 0.44),
      pistol,
    )
    const right = glove(
      frame,
      1,
      new V(
        pistol ? 0.017 : 0.022,
        pistol ? -0.081 : -0.167,
        pistol ? 0.021 : 0.056,
      ),
      new V(0.261, -0.217, 0.39),
      pistol,
    )
    right.rotation.x = pistol ? -0.046 : -0.235
    const rest = left.position.clone(),
      magRest = mag.position.clone(),
      boltRest = slide.position.clone()
    const seated = magRest
    const baseRotation = mag.quaternion.clone()
    const magazinePose = new Q(),
      path = new V(),
      pad = new V()
    const contact = pistol
      ? new V(-0.031, -0.054, 0.022)
      : new V(-0.026, -0.086, 0.002)
    const latch = new V(-0.032, -0.072, 0.081)
    const move = new T.Euler()
    const handleRest = handle.position.clone()
    const smooth = T.MathUtils.smoothstep
    kits.push({
      frame,
      flash,
      animate(t, elapsed, firing, empty) {
        muzzle.intensity = firing
          ? (pistol ? 0.39 : 0.89) * Math.exp(-elapsed * 48)
          : 0
        flash.visible = firing
        flash.material.opacity = 0.56 * Math.exp(-elapsed * 51)
        star(elapsed)
        const reach = smooth(t, 0.032, 0.201) - smooth(t, 0.755, 0.961)
        const palmRelease =
          Math.sin(Math.PI * smooth(t, 0.018, 0.194)) +
          0.87 * Math.sin(Math.PI * smooth(t, 0.738, 0.953))
        const seat = Math.sin(Math.PI * smooth(t, 0.683, 0.755))
        const tap =
          empty && !pistol
            ? smooth(t, 0.745, 0.818) - smooth(t, 0.864, 0.943)
            : 0
        // Travel straight along the socket until the feed end clears it.
        const extract = smooth(t, 0.235, 0.355) - smooth(t, 0.598, 0.695)
        const take = smooth(t, 0.326, 0.455) - smooth(t, 0.511, 0.627)
        const turn = Math.sin(Math.PI * smooth(t, 0.355, 0.603))
        const handOver = smooth(t, 0.438, 0.52)
        path.copy(seated)
        path.y -=
          extract * (pistol ? 0.111 : 0.138) + take * 0.49 - 0.004 * seat
        path.x -= take * (0.085 + 0.059 * handOver)
        path.z += extract * (pistol ? 0.028 : -0.009) + 0.045 * take
        move.set(-0.17 * take, 0.33 * take - 0.62 * turn, 0.14 * take)
        magazinePose.setFromEuler(move)
        mag.position.copy(path)
        mag.quaternion.copy(magazinePose).multiply(baseRotation)
        if (round) round.visible = !empty || t > 0.48
        // Approach from the side. The palm is fixed to a local grip pad while carrying.
        pad.copy(contact).applyQuaternion(magazinePose).add(path)
        left.position.copy(rest).lerp(pad, reach)
        left.position.x -= 0.056 * Math.sin(reach * Math.PI)
        left.position.y -= (pistol ? 0.046 : 0.075) * Math.sin(reach * Math.PI)
        left.position.z += 0.021 * Math.sin(reach * Math.PI)
        left.userData.curl(palmRelease, 0)
        right.userData.curl(0, t ? 0 : 1 - smooth(elapsed, 0.018, 0.12))
        left.rotation.set(
          -0.14 * reach,
          0.03 * reach + (pistol ? -0.13 : 0.02) * (1 - reach),
          0.1 * reach + (pistol ? 0.19 : 0.39) * (1 - reach),
        )
        left.quaternion.premultiply(magazinePose)
        if (tap > 0) {
          latch.z = 0.081 + 0.05 * smooth(t, 0.81, 0.864)
          left.position.lerp(latch, tap)
          left.position.x -= 0.08 * Math.sin(tap * Math.PI)
          left.rotation.z -= 0.62 * tap
          left.rotation.x += 0.32 * tap
        }
        left.userData.bend()
        right.userData.bend()
        const back = 1 - smooth(elapsed, 0.018, 0.097)
        const cycle = Math.max(
          empty ? 1 - smooth(t, 0.838, 0.872) : 0,
          back,
          pistol ? 0 : tap,
        )
        slide.position.copy(boltRest)
        if (pistol) {
          slide.position.z += cycle * 0.034
          handle.rotation.x = back * -0.41
        } else {
          slide.position.z += cycle * 0.046
          handle.position.z =
            handleRest.z +
            0.05 * (smooth(t, 0.81, 0.864) - smooth(t, 0.865, 0.909))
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
function soleConstraint(skin, body) {
  const samples = [],
    point = new V()
  let calibrated = false
  return () => {
    body.updateMatrixWorld(true)
    if (!calibrated) {
      skin.traverse((m) => {
        if (!m.isSkinnedMesh) return
        const candidates = new Map()
        // Keep the lowest vertex in each cell of a boot sole, in actor space.
        const local = body.matrixWorld.clone().invert().multiply(m.matrixWorld)
        for (let i = 0; i < m.geometry.attributes.position.count; i++) {
          m.getVertexPosition(i, point).applyMatrix4(local)
          if (point.y > 0.19) continue
          const key = Math.floor(point.z * 20) * 100 + Math.floor(point.x * 20)
          if (!candidates.has(key) || point.y < candidates.get(key).y)
            candidates.set(key, { y: point.y, i })
        }
        if (candidates.size)
          samples.push([m, Array.from(candidates.values(), (x) => x.i)])
      })
      calibrated = true
    }
    let low = Infinity
    for (const [mesh, idx] of samples)
      for (const i of idx) {
        mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
        low = Math.min(low, point.y)
      }
    if (!Number.isFinite(low)) return
    const err = body.position.y + 0.002 - low
    skin.position.y = T.MathUtils.clamp(skin.position.y + err, -0.23, 0.12)
    skin.updateMatrixWorld(true)
  }
}
export function soldier(scene, index, zombie, ordinal = index, friendly=false) {
  const body = new T.Group(),
    asset = library[zombie ? infected[index] : 'soldier'],
    skin = clone(asset.scene)
  skin.scale.multiplyScalar(
    zombie ? [1.06, 1.04, 1.065, 1.074, 1][index] : 1.055,
  )
  body.add(skin)
  scene.add(body)
  skin.traverse((o) => {
    if (o.isMesh) {
      o.material = o.material.clone()
      if (zombie) {
        o.castShadow = o.receiveShadow = true
        o.frustumCulled = false
        o.material.metalness = 0
        o.material.roughness = 0.91
        o.material.roughnessMap = null
        o.material.color.set(0xc0ad98)
        o.material.onBeforeCompile = (s) => {
          s.uniforms.decay = { value: tex('concrete_debris') }
          s.uniforms.blotch = { value: tex('rusty_painted_metal') }
          s.uniforms.decayN = { value: tex('concrete_debris', true) }
          s.fragmentShader =
            'uniform sampler2D decay,decayN,blotch;\n' +
            s.fragmentShader
              .replace(
                '#include <normal_fragment_maps>',
                '#include <normal_fragment_maps>\nnormal=normalize(normal+.24*(texture2D(decayN,vMapUv*5.2).rgb-vec3(.5,.5,1.)));',
              )
              .replace(
                '#include <map_fragment>',
                `
          #include <map_fragment>
          float ash=dot(diffuseColor.rgb,vec3(.27,.57,.16));
          vec3 stain=texture2D(decay,vMapUv*5.2).rgb;
          vec3 blot=texture2D(blotch,vMapUv*3.1).rgb;
          float scar=max(smoothstep(.058,.17,blot.r-blot.g),1.-smoothstep(.022,.14,stain.g));
          float fissure=1.-smoothstep(.0,.012,abs(blot.g-.18));
          vec3 cold=mix(diffuseColor.rgb,vec3(ash)*vec3(.83,.92,.78),.72);
          diffuseColor.rgb=cold*mix(vec3(.72+stain.g*.88),vec3(.39,.21,.16),scar)*(1.-fissure*.6);
          diffuseColor.rgb+=smoothstep(.31,.47,ash)*vec3(.044,.045,.033);
          `,
              )
        }
        return
      }
      o.material.roughness = 0.91
      o.material.onBeforeCompile = (shader) => {
        shader.uniforms.folds = { value: tex('rough_wood') }
        shader.uniforms.canvasMap = { value: weave }
        shader.fragmentShader =
          'uniform sampler2D folds,canvasMap;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `
          #include <map_fragment>
          vec3 worn=texture2D(folds,vMapUv*5.7).rgb;
          float d=texture2D(canvasMap,vMapUv*19.).g;
          float wear=smoothstep(.04,.3,worn.r);
          diffuseColor.rgb*=mix(vec3(.32,.39,.45),vec3(1.48,1.52,1.29),wear)*(.58+d);
        `,
          )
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
  // Track representative heel and toe vertices after skinning. The stock
  // clips have different sole thicknesses, especially on the heavy rig.
  const groundFeet = soleConstraint(skin, body)
  const reaction = impactPose(bone, zombie, index)
  const flash = halo(body, 0, 1.42, -0.9, 0.65)
  flash.visible = false
  const longGun = zombie ? new T.Group() : library['rifle-small'].scene.clone()
  const rifle = friendly?new T.Group():longGun
  let shortGun=null
  if(friendly)rifle.add(longGun)
  if (zombie) {
    skin.rotation.y = Math.PI
    bone('Head').scale.multiply(new V(0.605, 0.714, 0.66))
    for (const side of ['Left', 'Right']) {
      bone(side + 'Hand').scale.multiplyScalar(0.617)
      bone(side + 'Foot').scale.multiplyScalar(0.84)
    }
    const idle = action('Zombie Idle'),
      walk = action(index % 2 ? 'Zombie Shamble' : 'Zombie Drag'),
      reach = action('Zombie Reach'),
      attack = action('Zombie Attack')
    const hips = bone('Hips'),
      spine = bone('Spine2')
    const pose = spine.quaternion.clone(),
      neck = bone('Neck'),
      restNeck = neck.quaternion.clone()
    let lastWind = 0
    function animate(dt, speed, duck, firing, strafe, rest, wind = 0) {
      reaction.restore()
      spine.quaternion.copy(pose)
      neck.quaternion.copy(restNeck)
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
      restNeck.copy(neck.quaternion)
      const phase = mixer.time * (index % 2 ? 4.7 : 3.1) + ordinal
      const spasm =
        Math.sin(phase * 5) * Math.max(0, Math.cos(phase * 0.72)) ** 8
      neck.rotation.z += 0.14 * Math.sin(phase) + 0.24 * spasm
      neck.rotation.y += 0.16 * Math.sin(0.6 * phase)
      spine.rotation.x += 0.105 + attack.weight * 0.18
      spine.rotation.z += 0.069 * Math.sin(phase * 0.8) + spasm * 0.063
      reaction.apply(dt)
      groundFeet()
    }
    function reset() {
      reaction.reset()
      lastWind = 0
      walk.weight = reach.weight = 0
      idle.weight = 1
      attack.stop()
      attack.weight = 0
      mixer.setTime(ordinal * 0.34)
      animate(0.016, 0)
    }
    return {
      body,
      flash,
      animate,
      reset,
      hit: reaction.start,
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
  helmet.scale.set(0.72, 0.74, 0.72)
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
      new T.SphereGeometry(1, w<3?10:22, w<3?6:12, 0, Math.PI * 2, 0, limit),
      m,
    )
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    o.castShadow = true
    helmet.add(o)
    return o
  }
  shell.map = helmetCloth
  shell.color.multiplyScalar(2.4)
  shell.normalMap = weave
  shell.normalScale.set(0.76, 0.76)
  cap(shell, 0, 0, 0, 15.7, 11.6, 17.4, 1.76)
  const mount = new T.Mesh(new T.BoxGeometry(6.6, 5.1, 1.9), panel)
  mount.position.set(0, 2.1, 16.9)
  mount.rotation.x = 0.25
  helmet.add(mount)
  for (const x of [-1, 1]) {
    cap(hide, x * 2, 2, 18, 0.59, 0.63, 0.36)
    cap(shell, x * 14.2, 1.4, 3.6, 1.84, 1.64, 7.83)
  }
  cap(panel, 0, -1.2, 1.8, 15.8, 1.68, 18.3)
  const band = new T.Mesh(
    new T.CylinderGeometry(15.6, 15.87, 2.56, 36, 1, true),
    panel,
  )
  band.position.y = 0.69
  band.scale.z = 1.117
  helmet.add(band)
  for (const x of [-1, 1]) {
    for (let k = 0; k < 4; k++)
      cap(panel, x * (13.9 - 0.83 * k), 4.3, -4 - 2 * k, 0.82, 0.62, 1.36)
    cap(hide, x * 15, -4, 1.45, 0.84, 3.54, 2.63)
  }
  cap(panel, 0, -5, 12.76, 11.86, 3.8, 3.97)
  cap(visor, 0, -5, 14.4, 11.64, 2.95, 2.56)
  for (const x of [-1, 1]) {
    cap(panel, x * 13.4, -5, 0, 2.19, 4.15, 3.8)
    cap(shell, x * 14.3, -5, 0, 1.62, 3.74, 3.48)
    for (let i = 0; i < 5; i++)
      cap(panel, x * 15.54, 1.25, 8 - i * 2.15, 0.42, 0.76, 0.56)
    const line = new T.CatmullRomCurve3([
      new V(x * 13, -5, 0),
      new V(x * 10, -12, 6),
      new V(x * 6, -15, 11),
    ])
    helmet.add(new T.Mesh(new T.TubeGeometry(line, 12, 0.76, 6), hide))
  }
  rifle.traverse((o) => {
    if (o.isMesh) {
      o.material = o.material.clone()
      o.material.color.multiplyScalar(0.26)
    }
  })
  if(friendly){
    shortGun=new T.Group()
    shortGun.rotation.y=Math.PI
    shortGun.position.set(0,.044,.032)
    equipmentMesh(shortGun,true)
    shortGun.visible=false
    rifle.add(shortGun)
  }
  // Soft webbing and a sectioned pack in the local frame of the upper spine.
  const pack = new T.Group()
  const webbing = coat.clone()
  webbing.color.set(0x756243)
  bone('Spine2').add(pack)
  const pad = (m, x, y, z, w, h, d) => {
    const g = new T.SphereGeometry(1, 14, 10),
      p = g.attributes.position
    const f = (t) => Math.sign(t) * Math.pow(Math.abs(t), 0.32)
    for (let i = 0; i < p.count; i++) {
      const a = f(p.getX(i)),
        b = f(p.getY(i)),
        c = f(p.getZ(i))
      p.setXYZ(i, a * w, b * h, c * d * (1 + 0.04 * Math.sin(9 * b + 4 * a)))
    }
    g.computeVertexNormals()
    const o = new T.Mesh(g, m)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    pack.add(o)
  }
  pad(webbing, 0, 1, -15, 14.4, 17, 6)
  pad(panel, 0, 4, -22, 13, 13, 3)
  pad(webbing, 0, 4, -23, 12.7, 12.6, 2.5)
  for (let i = 0; i < 4; i++)
    pad(hide, 0, -5 + 4.4 * i, -25.34, 11.9, 1.24, 0.39)
  for (let side of [-1, 1]) {
    pad(panel, side * 9, 2, -25.51, 1.51, 13.55, 0.47)
    pad(hide, side * 16, -4, -17, 3.64, 9.1, 4.87)
    pad(panel, side * 16, 2, -17, 4.11, 2.5, 5)
  }
  pad(hide, 0, -13, -20, 13, 4.56, 5.13)
  const aerial = new T.Mesh(new T.CylinderGeometry(0.18, 0.42, 24, 7), panel)
  aerial.position.set(15, 15, -17)
  aerial.rotation.z = -0.064
  pack.add(aerial)
  pad(panel, 15, 7, -17, 2.34, 5.23, 2.47)
  if(friendly){
    const patch=new T.MeshStandardMaterial({color:0x50c9e6,roughness:.65,emissive:0x0c3941,emissiveIntensity:.39})
    webbing.color.set(0x405e69)
    band.material=patch
    pad(patch,0,9.24,-25.97,7.36,1.22,.6)
    for(const side of ['Left','Right']){
      const strip=new T.Mesh(new T.CylinderGeometry(5.62,5.48,4.2,22,1,true),patch)
      strip.position.y=10.4
      bone(side+'Arm').add(strip)
    }
  }
  combineAttachment(helmet)
  combineAttachment(pack)
  const arms = ['Left', 'Right'].map((side, i) => ({
    s: i * 2 - 1,
    upper: bone(side + 'Arm'),
    fore: bone(side + 'ForeArm'),
    hand: bone(side + 'Hand'),
    fingers: bone(side + 'HandMiddle1'),
  }))
  for (let { hand } of arms) hand.scale.multiplyScalar(0.76)
  // Restore the animation pose before applying the next procedural offsets.
  const legs = ['Left', 'Right'].map((side, i) => ({
    side: i ? 1 : -1,
    thigh: bone(side + 'UpLeg'),
    shin: bone(side + 'Leg'),
    ankle: bone(side + 'Foot'),
    toe: bone(side + 'ToeBase'),
  }))
  function stand(weight, duck) {
    if (weight < 0.003) return
    for (const { side, thigh, shin, ankle, toe } of legs) {
      const hip = body.worldToLocal(thigh.getWorldPosition(new V()))
      const target = new V(
        side * (0.157 + 0.038 * duck),
        0.14,
        side * (0.138 + 0.034 * duck),
      )
      const dir = target.clone().sub(hip)
      const l1 = shin.position.length() * 0.01055,
        l2 = ankle.position.length() * 0.01055
      const d = Math.min(dir.length(), l1 + l2 - 0.001)
      dir.normalize()
      const pole = new V(side * 0.34, 0, -1).projectOnPlane(dir).normalize()
      const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
      const knee = hip
        .addScaledVector(dir, along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - along * along)))
      const before = [thigh, shin, ankle].map((o) => o.quaternion.clone())
      aimBone(thigh, shin, body.localToWorld(knee))
      aimBone(shin, ankle, body.localToWorld(target.clone()))
      const tip = target.add(new V(side * 0.048, -0.124, -0.162))
      aimBone(ankle, toe, body.localToWorld(tip))
      ;[thigh, shin, ankle].forEach((j, i) =>
        j.quaternion.slerp(before[i], 1 - weight),
      )
    }
  }
  const adjusted = [
    'Head',
    'Spine',
    'Spine1',
    'RightFoot',
    'LeftFoot',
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
    recover = 0
  const bindPos = hips.position.clone(),
    bindRot = hips.quaternion.clone()
  const reset = () => {
    hips.position.copy(bindPos)
    hips.quaternion.copy(bindRot)
    skin.rotation.y = 0
    rifle.rotation.set(0, Math.PI, 0)
    reaction.reset()
    pivot = recover = 0
    idle.weight = 1
    run.weight = walk.weight = 0
    mixer.setTime(Math.random())
    animate(0.016, 0, 0, false)
  }
  function animate(dt, speed, duck, firing, strafe = 0, resting = 0, wind = 0, pitch=0, short=false) {
    if(friendly){
      longGun.visible=!short
      shortGun.visible=short
      pitch=T.MathUtils.clamp(pitch,-.68,.78)
    }
    const moving = speed > 0.08
    run.weight = T.MathUtils.damp(run.weight, speed > 2 ? 0.96 : 0, 8, dt)
    walk.weight = Math.min(
      1 - run.weight,
      T.MathUtils.damp(walk.weight, moving && speed <= 2 ? 1 : 0, 11, dt),
    )
    walk.timeScale = Math.max(0.19, speed / 1.49)
    run.timeScale = 0.75
    idle.weight = 1 - walk.weight - run.weight
    reaction.restore()
    recover = T.MathUtils.damp(recover, firing ? 0.075 : 0, 24, dt)
    adjusted.forEach((j, i) => j.quaternion.copy(pose[i]))
    mixer.update(dt)
    adjusted.forEach((j, i) => pose[i].copy(j.quaternion))
    pivot = T.MathUtils.damp(pivot, moving ? strafe * 0.76 : 0, 9, dt)
    skin.rotation.y = pivot
    bone('Spine').rotation.x -= duck * 0.27
    skin.position.y = -duck * 0.154 - 0.03 * idle.weight
    for (const side of ['Left', 'Right']) {
      bone(side + 'UpLeg').rotation.x += duck * 0.43
      bone(side + 'Leg').rotation.x -= duck * 0.81
    }
    bone('Spine').rotation.y -= pivot * 0.49
    bone('Spine1').rotation.y -= pivot * 0.51
    const response = reaction.apply(dt)
    stand(T.MathUtils.smoothstep(idle.weight, 0.22, 0.98), duck)
    groundFeet()
    const y =
      body.worldToLocal(bone('Neck').getWorldPosition(new V())).y - 0.165
    rifle.position.set(
      0.105 + response.roll * 0.118,
      y + 0.028 - resting * 0.136 - response.dip * 0.119,
      (short?-.469:-.302) + recover * 0.67,
    )
    rifle.position.y+=pitch*.196
    rifle.rotation.x = recover - response.dip * 0.58 - resting * 0.44+pitch
    rifle.rotation.z = resting * 0.32 + response.roll * 0.61
    flash.position
      .copy(rifle.position)
      .add(new V(0,short?.025:.058,short?.2:.58).applyQuaternion(rifle.quaternion))
    for (let { s, upper, fore, hand, fingers } of arms) {
      // Analytic two-link arm IK with an outward pole for the elbow.
      const grip = (
        short?new V(-s*.041,-.052,.007-s*.016):
        s === 1 ? new V(-0.048, -0.054, -0.088) : new V(0.048, -0.021, 0.109)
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
        short?new V(-s*.014,-.044,.074):
        s === 1 ? new V(-0.016, -0.029, 0.004) : new V(0.008, 0.026, 0.197)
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
    hit: reaction.start,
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
  ].map(([a, b, r, damage]) => ({
    a: bone(a),
    b: bone(b),
    r,
    damage,
    joint: a,
  }))
  function intersect(ray, limit) {
    let result = null
    const start = new V(),
      end = new V(),
      near = new V()
    for (const { a, b, r, damage, joint } of targets) {
      a.getWorldPosition(start)
      b.getWorldPosition(end)
      if (a === b) end.y += 0.14
      const d2 = ray.distanceSqToSegment(start, end, near)
      if (d2 >= r * r) continue
      const distance = ray.origin.distanceTo(near) - Math.sqrt(r * r - d2)
      if (distance > 0 && distance < limit) {
        result = { distance, damage, joint }
        limit = distance
      }
    }
    return result
  }
  return {
    intersect,
    falling: (bounds, dir, v, height) =>
      collapse(bone, rifle, bounds, dir, v, height),
  }
}

// A hit is an additive layer above locomotion. Restore the authored pose
// before evaluating the next clip so repeated impacts cannot twist a rig.
function impactPose(bone, zombie, index) {
  const joints = [
    'Spine',
    'Spine1',
    'Spine2',
    'Neck',
    'Head',
    'LeftArm',
    'RightArm',
    'LeftUpLeg',
    'RightUpLeg',
    'LeftLeg',
    'RightLeg',
  ].map(bone)
  const base = joints.map(() => new Q())
  const state = { roll: 0, dip: 0 }
  let applied = false,
    age = 1,
    side = 1,
    part = 'body',
    gain = 1
  function restore() {
    if (applied) joints.forEach((j, i) => j.quaternion.copy(base[i]))
    applied = false
  }
  function start(name = 'Neck', direction = 1) {
    part =
      name === 'Head'
        ? 'head'
        : name.includes('Leg')
          ? 'leg'
          : name.includes('Arm')
            ? 'arm'
            : name === 'near'
              ? 'near'
              : 'body'
    side = name.startsWith('Left')
      ? -1
      : name.startsWith('Right')
        ? 1
        : direction
    age = 0
    gain =
      (zombie ? (index === 4 ? 0.65 : 1.13) : 1) * (part === 'near' ? 0.48 : 1)
  }
  function apply(dt) {
    age += dt
    const t = age / (zombie ? 0.62 : 0.5)
    state.dip = state.roll = 0
    if (t >= 1) return state
    joints.forEach((j, i) => base[i].copy(j.quaternion))
    applied = true
    const S = T.MathUtils.smoothstep
    const shock = (S(t, 0, 0.137) - S(t, 0.137, 0.61)) * gain
    const rebound = (S(t, 0.13, 0.42) - S(t, 0.42, 1)) * gain
    const head = part === 'head',
      arm = part === 'arm',
      leg = part === 'leg',
      near = part === 'near'
    const twist = side * (shock * (arm ? 0.49 : 0.23) - rebound * 0.107)
    const bend =
      (near ? 0.41 : leg ? 0.26 : head ? -0.19 : -0.34) * shock + rebound * 0.26
    const tilt = side * ((leg ? 0.34 : 0.24) * shock - 0.11 * rebound)
    for (let i = 0; i < 3; i++) {
      joints[i].rotation.x += bend / 3
      joints[i].rotation.y += twist / 3
      joints[i].rotation.z += tilt / 3
    }
    joints[3].rotation.x +=
      (head ? -0.45 : near ? 0.32 : 0.08) * shock + 0.14 * rebound
    joints[4].rotation.y += side * (head ? 0.54 : 0.27) * shock
    joints[4].rotation.z -= tilt * (head ? 1.23 : 0.44)
    const k = side > 0 ? 1 : 0
    if (zombie) {
      joints[5 + k].rotation.z += side * shock * (arm ? 0.85 : 0.33)
      joints[6 - k].rotation.x -= 0.33 * rebound
    }
    if (leg) {
      joints[7 + k].rotation.x += shock * 0.53
      joints[9 + k].rotation.x -= shock * 0.81
    }
    state.roll = twist * 1.24
    state.dip = (arm ? 0.74 : near ? 0.33 : 0.38) * shock + 0.15 * rebound
    return state
  }
  return {
    start,
    apply,
    restore,
    reset() {
      restore()
      age = 1
    },
  }
}
