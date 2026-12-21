import { fieldworks } from './earthworks.js'
import { conifers } from './canopy.js'
import * as T from './assets/three.module.min.js'
const V = T.Vector3
export function winter({
  scene,
  road,
  tex,
  inside,
  forest,
  rand,
  glow,
  cfg,
  frost,
}) {
  const snow = tex('snow_02'),
    relief = tex('snow_02', true)
  const base = road.onBeforeCompile
  const amount = { value: 1 }
  road.onBeforeCompile = (s) => {
    base(s)
    Object.assign(s.uniforms, {
      snow: { value: snow },
      relief: { value: relief },
      amount,
    })
    s.fragmentShader =
      'uniform sampler2D snow,relief; uniform float amount;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
   #include <map_fragment>
   vec2 stSnow=vMapUv*.77;
   vec3 ice=texture2D(snow,stSnow).rgb;
   // Broad drifts, compressed crust and fine crystals at independent scales.
   vec3 crust=texture2D(relief,stSnow*.67).rgb-.5;
   vec3 fine=texture2D(relief,stSnow*3.49).rgb-.5;
   vec3 lumps=texture2D(relief,stSnow*.17).rgb-.5;
   float n=lumps.r;
   ice*=.88+.23*crust.g+.26*lumps.g+.13*fine.g;
   float roughIce=texture2D(relief,stSnow).g-.5;
   vec2 w=(vMapUv-9.)*5.333;
   float path=abs(w.x+1.5*sin(w.y*.5));
   float patchy=sin(.61*w.x+sin(.83*w.y)+n*5.)+.63*cos(w.y*1.07+w.x*.56+crust.y)+.4*sin(2.2*w.y+1.6*w.x+4.*lumps.g);
   float trail=1.-smoothstep(.07,.26,abs(path-.74+crust.r*.4));
   patchy-=trail*.79;
   float cover=amount*smoothstep(-.45,.46,patchy*.44+3.1*n+1.4*roughIce+smoothstep(.2,3.,path)*.56+${inside ? '-1.14' : forest ? '-.66' : '-.34'});
   diffuseColor.rgb=mix(diffuseColor.rgb,ice*vec3(.69,.78,.9),cover);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
   #include <normal_fragment_maps>
   vec3 snowN=texture2D(relief,stSnow).xyz*2.-1.;
   snowN.xy+=.32*crust.xy+.19*fine.xy+.32*lumps.xy;
   normal=normalize(mix(normal,tbn*snowN,cover));
   `,
        )
        .replace('wet*(', 'wet*(1.-cover)*(')
  }
  if (forest) {
    const glowLight = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        depthWrite: false,
        transparent: true,
        color: 0xff621c,
        blending: T.AdditiveBlending,
      }),
    )
    glowLight.position.set(1.82, 1.99, 4.98)
    glowLight.scale.setScalar(2.1)
    scene.add(glowLight)
  }
  const pts = new Float32Array((inside ? 850 : 4800) * 3)
  for (let i = 0; i < pts.length; i += 3) {
    pts[i] = rand() * 40 - 20
    pts[i + 1] = rand() * (inside ? 5 : 12)
    pts[i + 2] = rand() * 52 - 26
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pts, 3))
  const rain = new T.Points(
    g,
    new T.PointsMaterial({
      map: glow,
      transparent: true,
      depthWrite: false,
      color: 0xe9f3ff,
      size: inside ? 0.055 : 0.085,
      opacity: inside ? 0.46 : 0.87,
    }),
  )
  scene.add(rain)
  // Low sheets of snow blow across the ground at different speeds.
  const powder = new T.Group()
  if (!inside) scene.add(powder)
  for (let i = 0; i < 62; i++) {
    const plume = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        depthWrite: false,
        transparent: true,
        color: 0xdbebff,
      }),
    )
    plume.scale.set(3 + rand() * 8, 0.31 + rand() * 0.63, 1)
    plume.position.set(rand() * 40 - 20, 0.15, rand() * 44 - 22)
    powder.add(plume)
  }
  const banks = scene.children.filter((m) => m.userData.drift)
  let t = 0
  return {
    rain,
    weather(dt) {
      amount.value = (cfg.snow ?? 100) / 100
      frost.value = amount.value * (inside ? 0.11 : forest ? 0.32 : 0.83)
      for (const b of banks) {
        b.visible = amount.value > 0.01
        b.scale.y = Math.max(0.015, amount.value)
      }
      g.setDrawRange(0, Math.floor((pts.length / 3) * amount.value))
      t += dt
      rain.visible = amount.value > 0
      const gust = 1.1 + Math.sin(t * 0.81) * 0.68 + 0.46 * Math.sin(t * 1.31)
      powder.children.forEach((p, i) => {
        const phase = t * 0.94 + i * 4.77
        p.position.x += dt * gust * (1.9 + (i % 3))
        if (p.position.x > 21) p.position.x -= 42
        p.position.y = 0.12 + 0.09 * Math.sin(phase)
        p.material.opacity =
          amount.value * gust * (0.064 + 0.052 * Math.sin(phase))
      })
      for (let i = 1; i < pts.length; i += 3) {
        pts[i - 1] +=
          dt *
          (gust * (0.43 + 0.06 * (i % 9)) +
            0.33 * Math.sin(pts[i + 1] + t * 2.35)) *
          (inside ? 0.24 : 1)
        if (pts[i - 1] > 20) pts[i - 1] -= 40
        pts[i] -= dt * (0.53 + (i % 17) * 0.055)
        if (pts[i] < 0) pts[i] += inside ? 5 : 12
      }
      g.attributes.position.needsUpdate = true
    },
  }
}
export function grove({
  scene,
  rand,
  bake,
  box,
  bounds,
  surface,
  brick,
  concrete,
  sun,
  fill,
}) {
  scene.remove(fill)
  scene.fog = new T.FogExp2(0xbdb9b2, 0.023)
  scene.backgroundIntensity = 1.65
  scene.environmentIntensity = 0.18
  sun.position.set(-24, 16, -24)
  sun.color.set(0xffdbac)
  sun.intensity = 8.4
  const bark = surface('pine_bark', 0x907e68),
    snow = surface('snow_02', 0xc2d0e0),
    wood = surface('pine_bark', 0x72604b)
  bark.name = wood.name = 'wood'
  function barrier(x, z, w, d, h = 4) {
    bounds.push(
      new T.Box3(
        new V(x - w / 2, 0, z - d / 2),
        new V(x + w / 2, h, z + d / 2),
      ),
    )
  }
  for (let s of [-1, 1]) {
    barrier(16 * s, 0, 1, 46, 0.01)
    barrier(0, 22 * s, 33, 1, 0.01)
  }
  fieldworks({ scene, bake, barrier, rand, surface, wood })
  brick = surface('broken_brick_wall', 0xd3a47e)
  concrete = surface('damaged_plaster', 0x9b8a78)
  function shard(x, y, z, w, h, d, m) {
    const g = new T.BoxGeometry(w, h, d, 3, 2, 3),
      p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getY(i),
        c = p.getZ(i),
        k = Math.sin(53 * a + 14 * b + c * 29 + x + z)
      p.setXYZ(i, a + 0.022 * k, b + 0.026 * k, c + 0.037 * k)
    }
    g.computeVertexNormals()
    bake(g.rotateZ(rand() * 0.12 - 0.06), m, x, y, z, 1.1)
  }
  // Nave with open transepts, stepped remnants and double archivolts.
  for (let s of [-1, 1]) {
    for (let z of [4, -5]) {
      box(2.62 * s, 1.53, z, 2.4, 3.06, 0.92, brick, true, 2.2)
      box(1.84 * s, 1.51, z, 0.88, 3.02, 1.3, concrete, false, 1.6)
      for (let h of [0.22, 2.88, 3.05])
        box(1.87 * s, h, z, 1.07, 0.17, 1.43, concrete)
      for (let row = 0; row < 12; row++)
        for (let j = 0; j < 7; j++) {
          const x = 1.44 + 0.365 * j + (row % 2) * 0.16
          if (
            x > 3.9 ||
            row >
              1 + (3.87 - x) * (s === 1 ? 4 : 2.7) + Math.sin(j * 23 + z) * 1.5
          )
            continue
          shard(
            x * s,
            3.09 + row * 0.165,
            z,
            0.374,
            0.18,
            0.96 + rand() * 0.1,
            brick,
          )
        }
    }
    for (const z of [-3.26, 2.26]) {
      box(3.42 * s, 1.24, z, 0.79, 2.48, 2.6, brick, true, 2)
      for (let j = 0; j < 6; j++) {
        let h = rand() * 1.7 + 0.17
        shard(3.42 * s, 2.46 + h / 2, z - 1.08 + j * 0.43, 0.79, h, 0.43, brick)
      }
    }
    // Timber breastworks, with passageways between them.
    for (let [x, z, len] of [
      [7, 9, 6],
      [11, -8, 5],
      [6, -14, 5],
      [12, 15, 3],
    ]) {
      barrier(x * s, z, len, 0.55, 1.17)
      for (let i = 0; i < 6; i++)
        bake(
          new T.CylinderGeometry(0.113, 0.11, len, 10).rotateZ(Math.PI / 2),
          wood,
          x * s,
          i * 0.197 + 0.09,
          z,
          1.4,
        )
      for (let i of [-1, 1])
        box(
          x * s + i * (len / 2 - 0.28),
          0.62,
          z + 0.17,
          0.16,
          1.32,
          0.19,
          wood,
        )
      for (let j = 0; j < 5; j++) {
        const axis = ((j - 2) * len) / 5
        bake(
          new T.SphereGeometry(1, 10, 6).scale(
            len * 0.141,
            0.06 + 0.036 * Math.cos(j + z),
            0.135,
          ),
          snow,
          x * s + axis,
          1.143,
          z,
          1.87,
        )
      }
    }
  }
  for (let z of [4, -5]) {
    for (let i = 0; i < 27; i++) {
      let a = ((i + 0.5) * Math.PI) / 27
      for (let [r, d, m] of [
        [1.63, 1.15, concrete],
        [2.04, 0.93, brick],
      ]) {
        bake(
          new T.BoxGeometry(0.414, r * 0.115, d).rotateZ(a),
          m,
          r * Math.cos(a),
          3 + r * Math.sin(a),
          z,
          1.6,
        )
      }
    }
  }
  // Broken brick courses on the face of the ruin.
  for (const z of [4, -5])
    for (const side of [-1, 1]) {
      for (let j = 0; j < 20; j++) {
        const y = 0.12 + j * 0.208
        for (let i = 0; i < 4; i++) {
          const x = 2.44 + i * 0.38 + (j % 2) * 0.18
          if (
            x > 3.64 ||
            y > 3.25 + 3.5 - x ||
            Math.sin(i * 37 + j * 4) < -0.45
          )
            continue
          bake(
            new T.BoxGeometry(0.37, 0.2, 0.125).rotateZ(0.024 * Math.cos(j)),
            j % 7 ? brick : concrete,
            x * side,
            y,
            z + 0.44,
            1.9,
          )
        }
      }
      for (const x of [1.71, 2.02]) {
        bake(
          new T.CylinderGeometry(0.124, 0.163, 2.59, 14),
          concrete,
          x * side,
          1.57,
          z + 0.63,
          1.5,
        )
      }
      box(side * 1.86, 3.18, z, 0.99, 0.087, 1.36, snow)
    }
  // A low warning light picks out the side of the arch in the mist.
  const hot = new T.MeshBasicMaterial({ color: new T.Color(5, 0.72, 0.13) })
  const cage = new T.MeshStandardMaterial({ color: 0x252326, metalness: 0.67 })
  const flare = new T.PointLight(0xff6722, 9, 5.6)
  flare.position.set(1.82, 1.97, 5.03)
  scene.add(flare)
  for (const [h, r, y, m] of [
    [0.23, 0.073, 1.99, hot],
    [0.064, 0.095, 1.85, cage],
    [0.045, 0.098, 2.13, cage],
  ]) {
    bake(new T.CylinderGeometry(r, r, h, 12), m, 1.82, y, 4.87)
  }
  const unit = new V(0, 1, 0)
  const twig = new T.MeshStandardMaterial({ color: 0x39352c })
  const rods = []
  function rod(x, y, z, dx, dy, dz, r) {
    const v = new V(dx, dy, dz)
    rods.push(
      new T.Matrix4().compose(
        new V(x + dx / 2, y + dy / 2, z + dz / 2),
        new T.Quaternion().setFromUnitVectors(unit, v.clone().normalize()),
        new V(r, v.length(), r),
      ),
    )
  }
  const crowns = conifers(scene)
  function tree(x, z, near) {
    let r = 0.088 + rand() * 0.156,
      h = rand() < 0.13 ? 1 + rand() * 4 : 10 + rand() * 14
    const g = new T.CylinderGeometry(
      r * 0.39,
      r,
      h,
      near ? 13 : 6,
      near ? 14 : 4,
    )
    const p = g.attributes.position,
      uv = g.attributes.uv
    let lean = (rand() - 0.5) * h * 0.11
    for (let i = 0; i < p.count; i++) {
      let u = uv.getY(i)
      const radius =
        1 +
        0.39 * Math.exp(-u * 32) +
        0.078 * Math.sin(uv.getX(i) * Math.PI * 10 + u * 3)
      p.setX(i, p.getX(i) * radius + u * lean + 0.06 * Math.sin(u * 11))
      p.setZ(i, p.getZ(i) * radius + 0.044 * Math.sin(u * 13))
      uv.setY(i, (u * h) / 2.5)
    }
    g.computeVertexNormals()
    if (Math.sin(x * 11 + z) > 0.25) crowns.add(x, z, h, lean, near)
    bake(g, bark, x, h / 2 - 0.08, z, 0)
    if (near) barrier(x, z, r * 1.65, r * 1.65, h)
    for (let i = 0; i < (near ? 23 : 9); i++) {
      const t = 0.14 + 0.85 * rand(),
        a = rand() * 6.28,
        l = 0.22 + rand() ** 2 * 1.85
      const dx = Math.cos(a) * l,
        dz = Math.sin(a) * l,
        dy = l * (rand() - 0.45),
        xx = x + lean * t,
        y = h * t
      rod(xx, y, z, dx, dy, dz, 0.026 + l * 0.01)
      if (l > 0.8)
        rod(
          xx + dx * 0.6,
          y + dy * 0.6,
          z + dz * 0.6,
          dx * 0.32,
          0.34,
          dz * 0.42,
          0.019,
        )
    }
  }
  for (let i = 0; i < 770; i++) {
    const x = rand() * 96 - 48,
      z = rand() * 96 - 48
    if (Math.abs(x) > 16 || Math.abs(z) > 22) tree(x, z, false)
  }
  for (let x = -14; x <= 14; x += 2)
    for (let z = -20; z <= 20; z += 2) {
      if (
        rand() < 0.53 ||
        Math.abs(x) < 2 ||
        (Math.abs(x) <= 4 && Math.abs(z) < 7) ||
        bounds.some((b) => b.distanceToPoint(new V(x, 0, z)) < 1.6)
      )
        continue
      tree(
        x + Math.sin(z * 30 + x) * 0.44,
        z + Math.cos(x * 7 - z) * 0.44,
        true,
      )
    }
  crowns.finish()
  for (let i = 0; i < 1550; i++) {
    let x = rand() * 35 - 17,
      z = rand() * 46 - 23
    if ((Math.abs(x) < 3 && Math.abs(z) < 5) || (z > 11 && Math.abs(x) < 1.3))
      continue
    let h = 0.08 + rand() * 0.36
    for (let j = 0; j < 4; j++)
      rod(x, 0.01, z, (rand() - 0.5) * h, h * rand(), (rand() - 0.5) * h, 0.008)
  }
  const brush = new T.InstancedMesh(
    new T.CylinderGeometry(0.06, 1, 1, 4),
    twig,
    rods.length,
  )
  rods.forEach((m, i) => brush.setMatrixAt(i, m))
  brush.userData.decor = true
  scene.add(brush)
  for (let i = 0; i < 565; i++) {
    const a = rand() * 6.28,
      r = 3.7 + rand() * 4
    const size = 0.04 + 0.205 * rand() ** 2
    const stone = new T.DodecahedronGeometry(size, i % 5 === 0 ? 1 : 0)
    const p = stone.attributes.position
    for (let k = 0; k < p.count; k++) {
      const n = 1 + 0.22 * Math.sin(31 * p.getX(k) + 26 * p.getZ(k))
      p.setXYZ(k, p.getX(k) * n, p.getY(k) * 0.66, p.getZ(k) * 1.3 * n)
    }
    stone.computeVertexNormals()
    stone.setIndex(Array.from({ length: p.count }, (_, k) => k))
    bake(
      stone.rotateY(a),
      i % 4 ? brick : concrete,
      Math.cos(a) * r,
      0.002,
      Math.sin(a) * r,
      1.5,
    )
  }
}
