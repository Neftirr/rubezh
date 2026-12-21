import * as T from './assets/three.module.min.js'
const V = T.Vector3
export function winter({ scene, road, tex, inside, forest, rand, glow, cfg }) {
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
   float n=texture2D(relief,stSnow*.17).r-.5;
   float roughIce=texture2D(relief,stSnow).g-.5;
   vec2 w=(vMapUv-9.)*5.333;
   float path=abs(w.x+1.5*sin(w.y*.5));
   float patchy=sin(w.x*1.41+sin(w.y*1.31))+cos(w.y*1.67+w.x*.56)+.6*sin(3.2*w.y+2.*w.x);
   float cover=amount*smoothstep(-.45,.46,patchy*.44+3.1*n+1.4*roughIce+smoothstep(.2,3.,path)*.56+${inside ? '-1.14' : forest ? '-.35' : '-.38'});
   diffuseColor.rgb=mix(diffuseColor.rgb,ice*vec3(.69,.78,.9),cover);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
   #include <normal_fragment_maps>
   vec3 snowN=texture2D(relief,stSnow).xyz*2.-1.;
   normal=normalize(mix(normal,tbn*snowN,cover));
   `,
        )
        .replace('wet*(', 'wet*(1.-cover)*(')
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
  let t = 0
  return {
    rain,
    weather(dt) {
      amount.value = (cfg.snow ?? 100) / 100
      g.setDrawRange(0, Math.floor((pts.length / 3) * amount.value))
      t += dt
      rain.position.x = Math.sin(t * 0.66) * 1.25
      for (let i = 1; i < pts.length; i += 3) {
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
  scene.fog = new T.FogExp2(0xc3cdd5, 0.027)
  scene.backgroundIntensity = 2.3
  scene.environmentIntensity = 0.22
  sun.position.set(-18, 17, -29)
  sun.color.set(0xffdbac)
  sun.intensity = 5.1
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
  // Nave with open transepts, stepped remnants and double archivolts.
  for (let s of [-1, 1]) {
    for (let z of [4, -5]) {
      box(2.62 * s, 1.53, z, 2.4, 3.06, 0.92, brick, true, 2.2)
      box(1.84 * s, 1.51, z, 0.88, 3.02, 1.3, concrete, false, 1.6)
      for (let h of [0.22, 2.88, 3.05])
        box(1.87 * s, h, z, 1.07, 0.17, 1.43, concrete)
      for (let j = 0; j < 5; j++) {
        const x = (1.68 + j * 0.47) * s,
          h = 1.42 - j * 0.28 + rand() * 1.04
        box(x, 3 + h / 2, z, 0.49, h, 0.95, brick, false, 2)
        box(x, 3 + h, z, 0.53, 0.105, 1, snow)
      }
    }
    for (const z of [-3.26, 2.26]) {
      box(3.42 * s, 1.24, z, 0.79, 2.48, 2.6, brick, true, 2)
      for (let j = 0; j < 6; j++) {
        let h = rand() * 1.7 + 0.17
        box(3.42 * s, 2.46 + h / 2, z - 1.08 + j * 0.43, 0.79, h, 0.43, brick)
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
      box(x * s, 1.22, z, len, 0.08, 0.23, snow)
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
            j % 4 ? brick : concrete,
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
  function tree(x, z, near) {
    let r = 0.12 + rand() * 0.21,
      h = rand() < 0.13 ? 1 + rand() * 4 : 10 + rand() * 14
    const g = new T.CylinderGeometry(r * 0.39, r, h, near ? 10 : 6, 4)
    const p = g.attributes.position,
      uv = g.attributes.uv
    let lean = (rand() - 0.5) * h * 0.11
    for (let i = 0; i < p.count; i++) {
      let u = uv.getY(i)
      p.setX(i, p.getX(i) + u * lean)
      uv.setY(i, (u * h) / 2.5)
    }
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
      tree(x, z, true)
    }
  for (let i = 0; i < 1550; i++) {
    let x = rand() * 35 - 17,
      z = rand() * 46 - 23
    if (Math.abs(x) < 3 && Math.abs(z) < 5) continue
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
  for (let i = 0; i < 330; i++) {
    const a = rand() * 6.28,
      r = 3.7 + rand() * 4
    bake(
      new T.BoxGeometry(0.13 + rand() * 0.31, 0.11 + rand() * 0.25, 0.24)
        .rotateX(rand())
        .rotateY(a),
      i % 3 ? brick : concrete,
      Math.cos(a) * r,
      0.015,
      Math.sin(a) * r,
    )
  }
}
