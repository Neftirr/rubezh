import { windfall } from './windfall.js'
import {tracks} from './tracks.js'
import { valley, ruinX, elevation, trenchX } from './valley.js'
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
  frost,indoors,
}) {
  const layer=cfg.village?'snow_03':'snow_02'
  const snow = tex(layer),
    relief = tex(layer, true)
  const prints=inside?null:tracks(cfg.touch)
  const base = road.onBeforeCompile
  const amount = { value: 1 }
  road.onBeforeCompile = (s) => {
    base(s)
    Object.assign(s.uniforms, {
      snow: { value: snow },
      relief: { value: relief },
      amount,
    })
    if(prints)s.uniforms.boots={value:prints.texture}
    if(cfg.village)s.uniforms.powderMap={value:tex('snow_02')}
    s.fragmentShader = (cfg.village?'uniform sampler2D powderMap;\n':'')+(prints?'uniform sampler2D boots;\n':'')+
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
   float cover=amount*smoothstep(-.45,.46,patchy*.44+3.1*n+1.4*roughIce+smoothstep(.2,3.,path)*.56+${inside ? '-1.14' : forest ? '-1.24' : cfg.village ? '.16' : '-.72'});
   ${cfg.village?`
    vec3 powderColor=texture2D(powderMap,stSnow*1.63).rgb;
    float compressed=1.-smoothstep(.17,2.14,path);
    ice=mix(powderColor*(.79+.26*crust.g+.29*lumps.g),ice,.19+.39*compressed);
    cover=amount*mix(.96,cover/max(.001,amount),.43+.51*compressed);
   `:''}
   ${prints?`
   vec2 trackUv=.5+vec2(w.x,-w.y)/vec2(32.,44.);
   float wear=texture2D(boots,trackUv).r;
   cover*=1.-wear*.29;
   `:''}
   diffuseColor.rgb=mix(diffuseColor.rgb,ice*vec3(.69,.78,.9),cover);
   ${prints?'diffuseColor.rgb*=1.-wear*(.19+.23*cover);':''}
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
   #include <normal_fragment_maps>
   vec3 snowN=texture2D(relief,stSnow).xyz*2.-1.;
   snowN.xy+=.32*crust.xy+.19*fine.xy+.32*lumps.xy;
   ${cfg.village?'snowN.xy*=.47;':''}
   normal=normalize(mix(normal,tbn*snowN,cover));
   ${prints?`
    vec2 toe=1./vec2(textureSize(boots,0));
    vec2 depression=vec2(texture2D(boots,trackUv+vec2(toe.x,0.)).r-texture2D(boots,trackUv-vec2(toe.x,0.)).r,
                       texture2D(boots,trackUv+vec2(0.,toe.y)).r-texture2D(boots,trackUv-vec2(0.,toe.y)).r);
    normal=normalize(normal+tbn*vec3(depression.x,-depression.y,0.)*.47);
    roughnessFactor=mix(roughnessFactor,.41,wear*.52);
   `:''}
   `,
        )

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
    glowLight.position.set(ruinX + 1.82, 1.99, 4.98)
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
      color: cfg.village?0x788ead:0xe9f3ff,
      size: inside ? 0.055 : 0.085,
      opacity: inside ? 0.46 : cfg.village?.59:0.87,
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
    prints,rain,
    weather(dt) {
      amount.value = (cfg.snow ?? 100) / 100
      frost.value = amount.value * (inside ? 0.025 : forest ? 0.12 : 0.54)
      for (const b of banks) {
        b.visible = amount.value > 0.01
        b.scale.y = Math.max(
          0.015,
          amount.value * (forest ? 0.14 : inside ? 0.17 : 0.45),
        )
      }
      g.setDrawRange(
        0,
        Math.floor((pts.length / 3) * amount.value * (forest ? 0.32 : 1)),
      )
      t += dt
      rain.visible = amount.value > 0
      const gust = 1.1 + Math.sin(t * 0.81) * 0.68 + 0.46 * Math.sin(t * 1.31)
      powder.children.forEach((p, i) => {
        const phase = t * 0.94 + i * 4.77
        p.position.x += dt * gust * (1.9 + (i % 3))
        if (p.position.x > 21) p.position.x -= 42
        p.position.y = 0.12 + 0.09 * Math.sin(phase)
        p.visible=!cfg.village||!indoors(p.position.x,p.position.z,1.8)
        p.material.opacity =
          amount.value *
          gust *
          (forest ? 0.26 : cfg.village?.12:0.59) *
          (0.064 + 0.052 * Math.sin(phase))
      })
      for (let i = 1; i < g.drawRange.count*3; i += 3) {
        pts[i - 1] +=
          dt *
          (gust * (0.43 + 0.06 * (i % 9)) +
            0.33 * Math.sin(pts[i + 1] + t * 2.35)) *
          (inside ? 0.24 : 1)
        if (pts[i - 1] > 20) pts[i - 1] -= 40
        pts[i] -= dt * (0.53 + (i % 17) * 0.055)
        if(cfg.village&&pts[i]<4.88&&indoors(pts[i-1],pts[i+1],.22))pts[i]=11.9
        else if (pts[i] < 0) pts[i] += inside ? 5 : 12
      }
      g.attributes.position.needsUpdate = true
    },
  }
}
export function grove({
  compact,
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
  scene.fog = new T.FogExp2(0xd0c7ca, 0.0142)
  scene.children.find((o) => o.isHemisphereLight).intensity = 0.72
  scene.backgroundIntensity = 4.2
  scene.environmentIntensity = 0.125
  sun.position.set(18, 12, -32)
  sun.color.set(0xffcc92)
  sun.intensity = 9.9
  const bark = surface('knotted_pine_bark', 0x907d6f),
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
  valley({ scene, bake, box, rand, surface, barrier })
  const put = bake,
    build = box
  const masonry = (g, m, x, ...args) => put(g, m, x + ruinX, ...args)
  const stoneBlock = (x, ...args) => build(x + ruinX, ...args)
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
    masonry(g.rotateZ(rand() * 0.12 - 0.06), m, x, y, z, 1.1)
  }
  // Nave with open transepts, stepped remnants and double archivolts.
  for (let s of [-1, 1]) {
    for (let z of [4, -5]) {
      stoneBlock(2.62 * s, 1.53, z, 2.4, 3.06, 0.92, brick, true, 2.2)
      stoneBlock(1.84 * s, 1.51, z, 0.88, 3.02, 1.3, concrete, false, 1.6)
      for (let h of [0.22, 2.88, 3.05])
        stoneBlock(1.87 * s, h, z, 1.07, 0.17, 1.43, concrete)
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
      stoneBlock(3.42 * s, 1.24, z, 0.79, 2.48, 2.6, brick, true, 2)
      for (let j = 0; j < 6; j++) {
        let h = rand() * 1.7 + 0.17
        shard(3.42 * s, 2.46 + h / 2, z - 1.08 + j * 0.43, 0.79, h, 0.43, brick)
      }
    }
    // Timber breastworks, with passageways between them.
    for (let [x, z, len] of [
      [11, -8, 5],
      [6, -14, 5],
    ]) {
      if (s > 0 && z === -8) continue
      barrier(x * s, z, len, 0.55, 1.17)
      for (let i = -1; i < 6; i++)
        bake(
          new T.CylinderGeometry(0.113, 0.11, len, 10).rotateZ(Math.PI / 2),
          wood,
          x * s,
          i * 0.197 + 0.09,
          z,
          1.4,
        )
      for (let i of [-1, 1])
        box(x * s + i * (len / 2 - 0.28), 0.53, z + 0.17, 0.16, 1.5, 0.19, wood)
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
  // Cornice fragments, damaged springers and individual radial stones.
  for (const z of [4, -5]) {
    for (const side of [-1, 1]) {
      for (let j = 0; j < 4; j++)
        stoneBlock(
          side * 2.69,
          3.04 + j * 0.092,
          z,
          2.44 + 0.046 * j,
          0.085,
          1.08 + 0.053 * j,
          concrete,
          false,
          1.34,
        )
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI
        masonry(
          new T.CylinderGeometry(0.067, 0.098, 2.47, 11),
          concrete,
          side * (1.85 + 0.334 * Math.cos(a)),
          1.54,
          z - 0.62 - 0.07 * Math.sin(a),
          1.25,
        )
      }
    }
    for (let i = 0; i < 29; i++) {
      const a = ((i + 0.5) * Math.PI) / 29
      if (i > 10 && i < 14) continue
      masonry(
        new T.BoxGeometry(0.196, 0.222, 0.15).rotateZ(a),
        brick,
        1.863 * Math.cos(a),
        3 + 1.863 * Math.sin(a),
        z + 0.484,
        1.18,
      )
    }
  }
  for (let z of [4, -5]) {
    for (let i = 0; i < 27; i++) {
      let a = ((i + 0.5) * Math.PI) / 27
      for (let [r, d, m] of [
        [1.63, 1.15, concrete],
        [2.04, 0.93, brick],
      ]) {
        masonry(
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
          masonry(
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
        masonry(
          new T.CylinderGeometry(0.124, 0.163, 2.59, 14),
          concrete,
          x * side,
          1.57,
          z + 0.63,
          1.5,
        )
      }
      stoneBlock(side * 1.86, 3.18, z, 0.99, 0.087, 1.36, snow)
    }
  // Remnants of lime render, with stepped losses exposing the courses beneath.
  const lime = surface('worn_cracked_plaster', 0xd1b995)
  for (const z of [4, -5]) {
    for (const side of [-1, 1]) {
      const face = new T.PlaneGeometry(1.47, 2.88, 24, 46)
      const p = face.attributes.position,
        indices = []
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i),
          b = p.getY(i)
        const flake =
          Math.sin(23 * a + 7 * b + z) + Math.cos(14 * b - a * 12 + side)
        p.setXYZ(
          i,
          a + 0.014 * flake,
          b + 0.012 * Math.sin(33 * a + 12 * b),
          0.012 * flake,
        )
      }
      const triangles = face.index.array
      for (let i = 0; i < triangles.length; i += 3) {
        const j = triangles[i],
          a = p.getX(j),
          b = p.getY(j)
        if (
          0.62 * Math.cos(4 * a + z) +
            Math.sin(4 * b + side) +
            0.3 * Math.sin(14 * a - 8 * b) +
            0.2 * Math.sin(29 * b + 10 * a) +
            b * 0.62 >
          0
        )
          indices.push(j, triangles[i + 1], triangles[i + 2])
      }
      face.setIndex(indices)
      face.computeVertexNormals()
      masonry(face, lime, side * 3.04, 1.56, z + 0.536, 1.8)
      for (let i = 0; i < 3; i++)
        stoneBlock(
          side * 3.62,
          0.21 + i * 0.11,
          z,
          0.58 - i * 0.07,
          0.117,
          1.4 - i * 0.08,
          concrete,
        )
      // A broken stringcourse partly stands proud of the arch.
      for (let i = 0; i < 7; i++) {
        const a = (i + 0.5) * 0.49
        const base = 3.35 + Math.sqrt(Math.max(0, 4.85 - a * a)) * 0.85
        const n = Math.floor(2.4 + 1.8 * Math.sin(a * 1.35 + side + z))
        for (let j = 0; j < n; j++)
          masonry(
            new T.BoxGeometry(0.498, 0.167, 0.93).rotateZ(
              0.024 * Math.sin(i + z),
            ),
            j === n - 1 && n > 2 ? lime : brick,
            a * side,
            base + 0.159 * j,
            z,
            1.24,
          )
      }
    }
  }
  // A low warning light picks out the side of the arch in the mist.
  const hot = new T.MeshBasicMaterial({ color: new T.Color(5, 0.72, 0.13) })
  const cage = new T.MeshStandardMaterial({ color: 0x252326, metalness: 0.67 })
  const flare = new T.PointLight(0xff6722, 9, 5.6)
  flare.position.set(ruinX + 1.82, 1.97, 5.03)
  scene.add(flare)
  for (const [h, r, y, m] of [
    [0.23, 0.073, 1.99, hot],
    [0.064, 0.095, 1.85, cage],
    [0.045, 0.098, 2.13, cage],
  ]) {
    masonry(new T.CylinderGeometry(r, r, h, 12), m, 1.82, y, 4.87)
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
  const broken=windfall(scene,surface,compact)
  const crowns = conifers(scene)
  function tree(x, z, near) {
    // Leave the opening and the path from the trench clear.
    if (near && z > 6 && z < 14 && x > 4 && x < 8.4) x = 12.8 + (x - 6) * 0.6
    let r = 0.061 + rand() * 0.124,
      h = rand() < 0.13 ? 1 + rand() * 4 : 14 + rand() * 17
    r*=near?1.13:1.13+.47*Math.sin(z*12+x*9)**4
    const g = new T.CylinderGeometry(
      r * 0.39,
      r,
      h,
      near ? 13 : 6,
      near ? 14 : 4,
    )
    const p = g.attributes.position,
      uv = g.attributes.uv
    const lean = (rand() - 0.5) * h * (near?.126:.185)
    const leanZ = Math.sin(z*21.57+x*3.1)*h*(near?.021:.045)
    for (let i = 0; i < p.count; i++) {
      const u=T.MathUtils.clamp(p.getY(i)/h+.5,0,1)
      const radius =
        1 +
        0.65 * Math.exp(-u * 32) +
        0.078 * Math.sin(uv.getX(i) * Math.PI * 10 + u * 3)
      p.setX(i, p.getX(i) * radius + u * lean + 0.06 * Math.sin(u * 11))
      p.setZ(i, p.getZ(i) * radius + u*leanZ+0.044 * Math.sin(u * 13))
      if(h<6&&u>.87){
        const angle=Math.atan2(p.getZ(i)-u*leanZ,p.getX(i)-u*lean)
        p.setY(i,p.getY(i)+.51*Math.sin(7*angle+x)**6-.15*Math.sin(4*angle+z))
      }
      uv.setY(i, (u * h) / 2.5)
    }
    g.computeVertexNormals()
    if (Math.sin(x * 11 + z) > 0.92 && Math.abs(z) > 19)
      crowns.add(x, z, h, lean, near)
    bake(g, bark, x, elevation(x, z) + h / 2 - 0.14, z, 0)
    if (near){
      barrier(x,z,r*1.65,r*1.65,h)
      broken.standing(x,z,r,h,lean,leanZ)
    }
    for (let i = 0; i < (near ? 23 : 9); i++) {
      const t = 0.082 + 0.91 * rand(),
        a = rand() * 6.28,
        l = 0.15 + rand() ** 2.3 * 1.45
      const dx = Math.cos(a) * l,
        dz = Math.sin(a) * l,
        dy = l * (rand() - 0.45),
        xx=x+lean*t+.06*Math.sin(t*11),
        zz=z+leanZ*t+.044*Math.sin(t*13),
        y=elevation(x,z)+h*t-.14
      rod(xx,y,zz,dx,dy,dz,.017+l*.015)
      if (l > 0.8)
        rod(
          xx + dx * 0.6,
          y + dy * 0.6,
          zz + dz * 0.6,
          dx * 0.32,
          0.34,
          dz * 0.42,
          0.019,
        )
    }
  }
  for (let i = 0; i < 1490; i++) {
    const x = rand() * 96 - 48,
      z = rand() * 96 - 48
    if (x < -15.75 && x > -23.6 && z < 7) continue
    if (Math.abs(x) > 16 || Math.abs(z) > 22) tree(x, z, false)
  }
  for (let x = -14; x <= 14; x += 2)
    for (let z = -20; z <= 20; z += 2) {
      if (
        rand() < 0.43 ||
        Math.abs(x) < 2 ||
        (z > 6 &&
          x > 0 &&
          x < 6 &&
          x / (19.1 - z) > 0.22 &&
          x / (19.1 - z) < 0.88) ||
        (z > 12 && Math.abs(x) < 4) ||
        (Math.abs(x - ruinX) <= 4.6 && Math.abs(z) < 7) ||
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
  broken.finish()
  for (let i = 0; i < 1550; i++) {
    let x = rand() * 35 - 17,
      z = rand() * 46 - 23
    if (
      (Math.abs(x - ruinX) < 3 && Math.abs(z) < 5) ||
      (z > 11 && Math.abs(x - trenchX) < 1.3)
    )
      continue
    let h = 0.08 + rand() * 0.36
    for (let j = 0; j < 4; j++)
      rod(
        x,
        elevation(x, z) + 0.01,
        z,
        (rand() - 0.5) * h,
        h * rand(),
        (rand() - 0.5) * h,
        0.008,
      )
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
      ruinX + Math.cos(a) * r,
      elevation(ruinX + Math.cos(a) * r, Math.sin(a) * r) + 0.002,
      Math.sin(a) * r,
      1.5,
    )
  }
}
