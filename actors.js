import { collapse } from './fall.js'
import { optic, flame, fittings, weathering } from './gear.js'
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
  coat = cloth(0x2d2e2c),
  stitch = cloth(0x464441)
coat.map = textile
coat.normalMap = weave
coat.color.set(0x8b7a56)
coat.normalScale.set(1.45, 1.45)
hide.color.set(0x716e61)
panel.color.set(0x484742)
stitch.color.set(0xa19785)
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
function glove(parent, side, at, elbow) {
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
  let last = -1,
    trigger = -1
  g.userData.curl = (open, press) => {
    if (open === last && press === trigger) return
    last = open
    trigger = press
    fingers.forEach((f, i) => {
      const k = 1 - T.MathUtils.smoothstep(open, 0.025 * i, 1) * 0.84
      const index = side === 1 && i === 0
      const a = index ? 0.29 + 0.16 * press : 0.74 + i * 0.052
      curl(f, [
        -a * k,
        -(index ? 1.54 + press * 0.2 : 1.98 + 0.078 * i) * k,
        -(index ? 2.16 : 2.86) * k,
        -2.86 * k,
      ])
    })
    curl(thumb, [
      0.04,
      0.22 - open * 0.3,
      0.47 - open * 0.51,
      0.47 - open * 0.51,
    ])
  }
  // Independent sleeve rings span the moving wrist and the player's elbow.
  const wrist = joint('wrist')
  const seam = stitch.clone()
  seam.color.set(0x8c8173)
  const geom = new T.BufferGeometry(),
    N = 30,
    R = 62,
    verts = new Float32Array((R + 1) * (N + 1) * 3),
    uv = [],
    idx = []
  for (let i = 0; i <= R; i++)
    for (let j = 0; j <= N; j++) {
      uv.push((j / N) * 2, (i / R) * 2.7)
      const k = i * (N + 1) + j
      if (i * j) idx.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1)
    }
  geom.setIndex(idx)
  geom.setAttribute('position', new T.BufferAttribute(verts, 3))
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  for (const [a, b, m] of [
    [0, 3, 0],
    [3, 4, 3],
    [4, 7, 1],
    [7, 10, 0],
    [10, 11, 1],
    [11, R, 2],
  ])
    geom.addGroup(a * N * 6, (b - a) * N * 6, m)
  const sleeve = new T.Mesh(geom, [panel, hide, coat, seam])
  sleeve.frustumCulled = false
  parent.add(sleeve)
  const end = new V(),
    start = new V(),
    forward = new V(),
    right = new V(),
    up = new V(),
    p = new V(),
    pole = new V(0, 1, 0)
  g.userData.bend = () => {
    start.copy(parent.worldToLocal(wrist.getWorldPosition(p)))
    end.set(elbow.x * 1.23, elbow.y - 0.139, 0.034)
    parent.worldToLocal(end)
    forward.subVectors(end, start).normalize()
    right.crossVectors(pole, forward).normalize()
    up.crossVectors(forward, right)
    for (let i = 0; i <= R; i++) {
      const t = i / R
      for (let j = 0; j <= N; j++) {
        const a = (j * 2 * Math.PI) / N
        const fold =
          0.0042 *
            Math.cos(
              82 * t + Math.sin(3 * a + 0.76) + 1.4 * Math.cos(a + t * 16),
            ) +
          0.0028 * Math.sin(141 * t - 3 * a)
        const radius =
          i < 11
            ? 0.035 +
              Math.min(i * 0.001, 0.004) +
              (i === 5 || i === 10 ? 0.002 : 0)
            : 0.042 + 0.028 * t + fold * 1.4
        p.lerpVectors(start, end, t).addScaledVector(forward, -0.017 * (1 - t))
        p.addScaledVector(up, radius * Math.sin(a)).addScaledVector(
          right,
          radius * Math.cos(a) * (i < 10 ? 0.88 : 1),
        )
        p.toArray(verts, (i * (N + 1) + j) * 3)
      }
    }
    geom.attributes.position.needsUpdate = true
    geom.computeVertexNormals()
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
        pistol ? 0.017 : 0.026,
        pistol ? -0.086 : -0.19,
        pistol ? 0.029 : 0.023,
      ),
      new V(0.261, -0.217, 0.39),
    )
    right.rotation.x = pistol ? -0.14 : -0.21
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
        const reach = smooth(t, 0.05, 0.272) - smooth(t, 0.777, 0.977)
        const out = smooth(t, 0.23, 0.389) - smooth(t, 0.426, 0.705)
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
        mag.rotation.y = away * 0.14
        if (t === 0 || t < lastPhase) {
          flight = 0
          dropped.visible = false
        }
        if (lastPhase < 0.234 && t >= 0.234) {
          mag.updateWorldMatrix(true, false)
          mag.matrixWorld.decompose(
            dropped.position,
            dropped.quaternion,
            dropped.scale,
          )
          tumble.copy(dropped.position)
          dropped.visible = true
        }
        flight = Math.max(0, (t - 0.234) * (pistol ? 1.83 : 2.26))
        if (flight > 0.42) dropped.visible = false
        if (dropped.visible) {
          dropped.position.copy(tumble)
          dropped.position.y -= flight * (0.66 + 4.905 * flight)
          dropped.position.x -= flight * 0.33
          dropped.position.z -= flight * 0.15
          dropped.rotation.x += (t - lastPhase) * 3.2
          dropped.rotation.z -= (t - lastPhase) * 6.7
        }
        mag.visible = t < 0.234 || t >= 0.395

        lastPhase = t
        // Follow the moving magazine in the same coordinate system as the hand.
        mag.updateWorldMatrix(true, false)
        const contact = new V(
          pistol ? -0.007 : 0,
          pistol ? -0.073 : -0.122,
          pistol ? -0.042 : 0.033,
        )
        const newMag = frame.worldToLocal(mag.localToWorld(contact))
        newMag.x -= 0.004
        newMag.y -= 0.028 * Math.sin(Math.PI * smooth(t, 0.245, 0.49))
        left.position.copy(rest).lerp(newMag, reach)
        // The support hand leaves the empty magazine clear as it falls.
        const fetch = smooth(t, 0.095, 0.275) - smooth(t, 0.275, 0.427)
        left.position.x -= fetch * 0.106
        left.position.y -= fetch * 0.157
        left.position.z += fetch * 0.042
        left.position.x -= 0.051 * Math.sin(reach * Math.PI) + 0.017 * release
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
        left.userData.bend()
        right.userData.bend()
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
  const flash = halo(body, 0, 1.42, -0.9, 0.65)
  flash.visible = false
  const rifle = zombie ? new T.Group() : library['rifle-small'].scene.clone()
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
    let lastWind = 0,
      hit = 0
    function animate(dt, speed, duck, firing, strafe, rest, wind = 0) {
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
      const phase = mixer.time * (index % 2 ? 4.7 : 3.1) + index
      const spasm =
        Math.sin(phase * 5) * Math.max(0, Math.cos(phase * 0.72)) ** 8
      neck.rotation.z += 0.14 * Math.sin(phase) + 0.24 * spasm
      neck.rotation.y += 0.16 * Math.sin(0.6 * phase) + hit * 0.25
      spine.rotation.x += 0.105 + attack.weight * 0.18 - hit * 0.31
      spine.rotation.z += 0.069 * Math.sin(phase * 0.8) + spasm * 0.063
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
      new T.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, limit),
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
  // Soft webbing and a sectioned pack in the local frame of the upper spine.
  const pack = new T.Group()
  const webbing = coat.clone()
  webbing.color.set(0x756243)
  bone('Spine2').add(pack)
  const pad = (m, x, y, z, w, h, d) => {
    const g = new T.SphereGeometry(1, 20, 16),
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
