import { handheld } from './touch.js'
import { village, villageHeight, indoors } from './village.js'
import { roots, industrialDetail } from './setpieces.js'
import { hallHeight, railYard } from './foundry.js'
import { floorHeight, elevation } from './valley.js'
import { winter, grove } from './winter.js'
import { hall } from './hall.js'
import { prop } from './models.js'
import * as T from './assets/three.module.min.js'
const V = T.Vector3,
  tracker = new T.LoadingManager(),
  loader = new T.TextureLoader(tracker)
let loading = false
const waiters = []
tracker.onStart = () => {
  loading = true
}
tracker.onLoad = () => {
  loading = false
  for (const done of waiters.splice(0)) done()
}
export function waitForTextures() {
  return loading
    ? new Promise((resolve) => waiters.push(resolve))
    : Promise.resolve()
}
const textures = new Map()
let high = false
function mapPath(file) {
  if (file === 'sky') return 'assets/sky.webp'
  const dir = high
    ? file.endsWith('_arm')
      ? ''
      : 'hd/'
    : handheld
      ? 'mobile/'
      : ''
  return 'assets/' + dir + file + '.webp'
}
export function detail(value) {
  if (high === value) return
  high = value
  for (const [name, t] of textures) {
    if (name === 'sky' || (!handheld && name.endsWith('_arm'))) continue
    loader.load(mapPath(name), (other) => {
      if (value === high) {
        t.image = other.image
        t.needsUpdate = true
      }
    })
  }
}
export function tex(name, normal = false) {
  const file = name + (normal ? '_n' : '')
  if (textures.has(file)) return textures.get(file)
  const t = loader.load(mapPath(file))
  textures.set(file, t)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = handheld ? 4 : 8
  if (!normal && !file.endsWith('_arm')) t.colorSpace = T.SRGBColorSpace
  return t
}
export function paint(draw, w = 256, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  return t
}
export const glow = paint((c) => {
  let g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
  for (let [r, a] of [
    [0, 1],
    [0.09, 0.73],
    [0.3, 0.24],
    [0.65, 0.06],
    [1, 0],
  ])
    g.addColorStop(r, 'rgba(255,255,255,' + a + ')')
  c.fillStyle = g
  c.fillRect(0, 0, 256, 256)
})
export function halo(parent, x, y, z, size, color = 0xff8024) {
  let s = new T.Sprite(
    new T.SpriteMaterial({
      map: glow,
      color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  )
  s.position.set(x, y, z)
  s.scale.setScalar(size)
  parent.add(s)
  return s
}
export function makeYard(scene, inside, cfg) {
  const night = !!cfg.village,
    forest = cfg.woods && !night
  let district = {}
  let seed = 812
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  scene.fog = new T.FogExp2(0xb0b6bf, 0.019)
  const sky = tex('sky')
  sky.mapping = T.EquirectangularReflectionMapping
  scene.background = sky
  scene.backgroundIntensity = 1.35
  scene.environment = sky
  scene.environmentIntensity = 0.38
  scene.add(new T.HemisphereLight(0xcde3ff, 0x89796d, 1.22))
  let sun = new T.DirectionalLight(0xffdeba, 4.65)
  sun.position.set(-23, 32, -21)
  sun.castShadow = true
  const fill = new T.DirectionalLight(0xb8d6ff, 0.43)
  fill.position.set(1, 2, 4)
  scene.add(fill)
  Object.assign(sun.shadow.camera, {
    left: -29,
    right: 29,
    bottom: -29,
    top: 29,
    near: 1,
    far: 90,
  })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.026
  sun.shadow.bias = -0.00015
  scene.add(sun)
  // Linear red occlusion, green roughness, blue metalness. The source
  // color is sRGB. Pitted oxidation is largely dielectric.
  const packed = new Set(
    'snow_02 snow_03 old_wooden_floor_02 stacked_stone_wall jolcham_oak_bark_01 weathered_plank_siding rough_wood metal_plate_02 rusty_metal_02 corrugated_iron_02 damaged_plaster concrete_wall_004 concrete_floor_damaged_01 rough_plaster_brick_02 brick_wall_04 muddy_tracks brown_mud_leaves_01'.split(
      ' ',
    ),
  )
  function surface(name, color, roughness = 0.85, metalness = 0) {
    const material = new T.MeshStandardMaterial({
      map: tex(name),
      normalMap: tex(name, true),
      color,
      roughness,
      metalness,
    })
    if (packed.has(name)) {
      const arm = tex(name + '_arm')
      material.aoMap = material.roughnessMap = arm
      material.aoMapIntensity = name.startsWith('snow') ? 0.28 : 0.72
      material.roughness = Math.min(1, roughness * 1.22)
      if (name === 'metal_plate_02' || name === 'corrugated_iron_02') {
        material.metalnessMap = arm
        material.metalness = 0.93
      }
    }
    return material
  }
  const concrete = night ? null : surface('concrete_wall_004', 0xd1cdc0),
    brick = night ? null : surface('brick_wall_04', 0xa48e89),
    rust = night ? null : surface('rusty_metal_02', 0xa77b5e, 0.6, 0.35),
    iron = surface('corrugated_iron_02', 0xb9c2c8, 0.58, 0.12)
  const red = surface('corrugated_iron_02', 0xff7048, 0.6, 0.16),
    blue = surface('corrugated_iron_02', 0x4884a6, 0.6, 0.16)
  const solid = (color, metalness = 0.1, roughness = 0.68) =>
    new T.MeshStandardMaterial({ color, roughness, metalness })
  const steel = solid(0x303437, 0.55),
    black = solid(0x111519),
    yellow = solid(0xc17a1d),
    glass = solid(0x263645, 0.45, 0.17)
  const light = new T.MeshBasicMaterial({ color: 0xffe6af }),
    litWindow = new T.MeshBasicMaterial({ color: 0xc38c57 })
  const road = night
    ? surface('muddy_tracks', 0x948e83, 0.57)
    : forest
      ? surface('brown_mud_leaves_01', 0xb7ae9e, 0.64)
      : inside
        ? surface('concrete_floor_damaged_01', 0xd8d7ce, 0.86)
        : surface('muddy_tracks', 0xa4a3a1, 0.72)
  const compact = cfg.touch && !cfg.hd
  const grid = forest
    ? compact
      ? 246
      : 384
    : night
      ? compact
        ? 152
        : 288
      : 1
  const plane = new T.PlaneGeometry(96, 96, grid, grid)
  if (forest || night) {
    const p = plane.attributes.position
    for (let i = 0; i < p.count; i++)
      p.setZ(i, (night ? villageHeight : elevation)(p.getX(i), -p.getY(i)))
    plane.computeVertexNormals()
  }
  const ground = new T.Mesh(plane, road)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)
  for (let m of [road.map, road.normalMap, road.roughnessMap])
    m?.repeat.set(18, 18)
  if (forest)
    road.onBeforeCompile = (s) => {
      s.uniforms.loam = { value: tex('forest_ground_05') }
      s.uniforms.silt = { value: tex('mud_forest') }
      s.uniforms.siltNorm = { value: tex('mud_forest', true) }
      s.fragmentShader =
        'uniform sampler2D loam,silt,siltNorm;\n' +
        s.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
      #include <map_fragment>
      vec3 duff=texture2D(loam,vMapUv*1.76).rgb;
      float trench=texture2D(map,vMapUv*.21).r;
      float wetMud=1.-smoothstep(.044,.144,trench+.044*duff.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,duff*vec3(.69,.58,.46),.42);
      vec2 bankUv=mat2(.91,-.41,.41,.91)*vMapUv*1.17;
      vec3 soaked=texture2D(silt,bankUv).rgb;
      float mudMix=.18+.49*wetMud;
      diffuseColor.rgb=mix(diffuseColor.rgb,soaked*.82,mudMix)*(1.12-.63*wetMud);
    `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            '#include <normal_fragment_maps>\n vec3 mudN=texture2D(siltNorm,bankUv).xyz*2.-1.;mudN.xy=mat2(.91,.41,-.41,.91)*mudN.xy;normal=normalize(mix(normal,tbn*mudN,mudMix*(1.-cover)));',
          )
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n roughnessFactor=mix(.89,.18,wetMud*(1.-cover));',
          )
    }
  if (inside)
    road.onBeforeCompile = (s) => {
      s.uniforms.shale = { value: tex('rubble') }
      s.fragmentShader =
        'uniform sampler2D shale;\n' +
        s.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
      #include <map_fragment>
      vec3 patchColor=texture2D(map,vMapUv*.41+vec2(.303,.143)).rgb;
      float dust=smoothstep(.03,.31,patchColor.r);
      vec3 pieces=texture2D(shale,vMapUv*2.35).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,pieces*.72,smoothstep(.15,.43,patchColor.g)*.55);
      diffuseColor.rgb*=mix(vec3(.38,.35,.32),vec3(1.13),dust);
    `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          float moisture=(1.-cover)*(1.-smoothstep(.041,.149,patchColor.g));
          roughnessFactor=mix(roughnessFactor,.157,moisture);
          diffuseColor.rgb*=1.-.24*moisture;
        `,
          )
    }
  // The greasy hollows are distinct from dry aggregate. The SSR pass
  // reads the resulting material response, including the snow mask.
  if (!inside && !forest && !night)
    road.onBeforeCompile = (s) => {
      s.uniforms.crushed = { value: tex('rubble') }
      s.fragmentShader =
        'uniform sampler2D crushed;\n' +
        s.fragmentShader
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        float scree=smoothstep(.13,.41,texture2D(map,vMapUv*.219).g);
        diffuseColor.rgb*=mix(vec3(1.),.66+texture2D(crushed,vMapUv*2.67).rgb,scree*.72*(1.-cover));
        float mask=texture2D(map,vMapUv*.41).r;
        float puddle=(1.-smoothstep(.032,.122,mask+.068*(texture2D(normalMap,vMapUv).g-.5)))*(1.-cover);
        roughnessFactor=mix(roughnessFactor,.064,puddle);
        diffuseColor.rgb*=1.-puddle*.38;
      `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
        #include <normal_fragment_maps>
        normal=normalize(mix(normal,normalize(vNormal),.87*puddle));
      `,
          )
    }
  const bounds = [],
    batches = new Map()
  // Bake static props together, with metre-scaled UVs and darker lower edges.
  function bake(g, m, x, y, z, scale = 3) {
    g.translate(x, y, z)
    g.computeBoundingBox()
    let b = batches.get(m)
    if (!b) {
      b = { p: [], n: [], uv: [], c: [], idx: [] }
      batches.set(m, b)
    }
    const base = b.p.length / 3,
      { position: p, normal: n, uv } = g.attributes,
      lo = g.boundingBox.min.y,
      hi = g.boundingBox.max.y
    let tint = 0.83 + rand() * 0.17
    for (let i = 0; i < p.count; i++) {
      let X = p.getX(i),
        Y = p.getY(i),
        Z = p.getZ(i),
        nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i)
      b.p.push(X, Y, Z)
      b.n.push(nx, ny, nz)
      if (!scale) b.uv.push(uv.getX(i), uv.getY(i))
      else
        b.uv.push(
          (Math.abs(nx) > 0.7 ? Z : X) / scale,
          (Math.abs(ny) > 0.7 ? Z : Y) / scale,
        )
      let a =
        tint * (lo < 0.1 && hi > 0.15 ? 0.38 + 0.62 * Math.min(1, Y / 1.3) : 1)
      if (m.map && scale && m.metalness < 0.18) {
        const grain =
          0.045 * Math.sin(X * 11 + Z * 6 + Y * 43) +
          0.052 * Math.cos(X * 2 + Z * 3 + Y * 0.6)
        a *= 0.95 + grain
      }
      b.c.push(a, a, a)
    }
    for (let i of g.index.array) b.idx.push(base + i)
    g.dispose()
  }
  function box(x, y, z, w, h, d, m, collide = false, tile = 3) {
    const radius = Math.min(0.045, w * 0.12, d * 0.12, h * 0.12)
    if (
      radius > 0.006 &&
      (collide || (m.map && tile && Math.max(w, h, d) > 0.32))
    ) {
      const g = new T.BoxGeometry(w, h, d, 4, 4, 4)
      const p = g.attributes.position,
        n = g.attributes.normal
      const half = new V(w / 2, h / 2, d / 2)
      const a = new V(),
        b = new V(),
        inner = half.clone().addScalar(-radius)
      const lower = inner.clone().negate()
      for (let i = 0; i < p.count; i++) {
        a.fromBufferAttribute(p, i)
        for (let k of ['x', 'y', 'z'])
          if (Math.abs(a[k]) > 0 && Math.abs(a[k]) < half[k] * 0.99)
            a[k] = Math.sign(a[k]) * inner[k]
        b.copy(a).clamp(lower, inner)
        a.sub(b).normalize()
        n.setXYZ(i, a.x, a.y, a.z)
        const chip = Math.sin((b.x + x) * 47 + (b.y + y) * 19 + (b.z + z) * 73)
        b.addScaledVector(
          a,
          radius * (m.metalness > 0.1 ? 1 : 0.92 + 0.08 * chip),
        )
        p.setXYZ(i, b.x, b.y, b.z)
      }
      bake(g, m, x, y, z, tile)
    } else bake(new T.BoxGeometry(w, h, d), m, x, y, z, tile)
    if (collide)
      bounds.push(
        new T.Box3(
          new V(x - w / 2, y - h / 2, z - d / 2),
          new V(x + w / 2, y + h / 2, z + d / 2),
        ),
      )
  }
  function pipe(x, y, z, r, h, m = rust, axis = 'y') {
    let g = new T.CylinderGeometry(r, r, h, 12)
    if (axis === 'x') g.rotateZ(Math.PI / 2)
    if (axis === 'z') g.rotateX(Math.PI / 2)
    bake(g, m, x, y, z)
  }
  function wire(x1, y1, z1, x2, y2, z2, sag) {
    let curve = new T.QuadraticBezierCurve3(
      new V(x1, y1, z1),
      new V((x1 + x2) / 2, (y1 + y2) / 2 - sag, (z1 + z2) / 2),
      new V(x2, y2, z2),
    )
    bake(new T.TubeGeometry(curve, 20, 0.022, 5), black, 0, 0, 0)
  }
  function sign(x, y, z, title, w, h) {
    const map = paint(
      (c, W, H) => {
        c.fillStyle = '#252a2a'
        c.fillRect(0, 0, W, H)
        c.fillStyle = '#e2daca'
        c.font = 'bold 175px Arial'
        c.textAlign = 'center'
        c.fillText(title, W / 2, 189, W * 0.9)
        for (let i = 0; i < 13000; i++) {
          c.fillStyle = 'rgba(20,18,16,' + rand() * 0.65 + ')'
          c.fillRect(rand() * W, rand() * H, rand() * 5, rand() * 3)
        }
      },
      512,
      256,
    )
    box(x, y, z, w, h, 0.03, new T.MeshStandardMaterial({ map }), false, 0)
  }
  function lamp(x, y, z, real = false) {
    box(x, y + 0.12, z, 1.05, 0.16, 0.45, black)
    box(x, y, z, 0.9, 0.09, 0.26, light)
    halo(scene, x, y - 0.08, z + 0.13, 3.8)
    if (real) {
      let p = new T.PointLight(0xff782e, 17, 6)
      p.position.set(x, y - 0.32, z + 0.33)
      scene.add(p)
    }
  }
  if (night)
    district = village({
      scene,
      road,
      tex,
      rand,
      bake,
      box,
      bounds,
      surface,
      sun,
      fill,
      pipe,
      wire,
      halo,
      steel,
      rust,
      glow,
    })
  else if (forest)
    grove({
      scene,
      compact,
      rand,
      bake,
      box,
      bounds,
      surface,
      brick,
      concrete,
      sun,
      fill,
    })
  else if (inside) {
    scene.remove(fill)
    scene.fog = new T.FogExp2(0x9b9b93, 0.013)
    scene.backgroundIntensity = 4.5
    scene.environmentIntensity = 0.217
    scene.children.find((o) => o.isHemisphereLight).intensity = 0.91
    sun.position.set(-12, 28, 12)
    sun.intensity = 9.2
    hall({
      scene,
      bounds,
      box,
      bake,
      pipe,
      wire,
      surface,
      rand,
      brick,
      concrete,
      steel,
      rust,
    })
  } else {
    // Perimeter factories, window bands and loading bays
    for (let side of [-1, 1]) {
      let x = side * 16
      box(x + side, 5, 0, 2, 10, 46, brick, true)
      box(x, 1, 0, 0.22, 2, 46, concrete)
      box(x, 10, 0, 0.7, 0.25, 47, steel)
      for (let z = -21; z <= 21; z += 6) {
        box(x, 5, z, 0.65, 10, 0.5, concrete)
        for (let y of [4, 7.6]) {
          box(x - side * 0.15, y, z + 3, 0.12, 2.32, 5, steel)
          for (let i = 0; i < 5; i++)
            for (let j of [-1, 1])
              box(
                x - side * 0.24,
                y + 0.56 * j,
                z + 1 + i,
                0.08,
                1.04,
                0.91,
                rand() < 0.06 ? litWindow : rand() < 0.35 ? black : glass,
              )
        }
        pipe(x - side * 0.41, 4.7, z, 0.093, 9.4)
      }
      for (let h of [2.26, 2.61])
        pipe(x - side * 0.4, h, 0, 0.145, 46, rust, 'z')
      let z = side * 23
      box(0, 5, z, 34, 10, 2, concrete, true)
      for (let i = -14; i <= 14; i += 7) {
        box(i, 6.9, z - side, 6.65, 5.4, 0.15, iron)
        box(i - 3.4, 5, z - side, 0.26, 10, 0.45, steel)
        box(i, 2.11, z - side * 1.1, 5.7, 4.22, 0.19, black)
        box(i, 2, z - side * 1.22, 5.32, 4, 0.09, iron)
        if (side < 0) {
          sign(i, 5.62, z + 1.15, '0' + (i / 7 + 3), 2.7, 1.5)
          lamp(i, 4.38, z + 1.6, i === 0)
        }
      }
      box(0, 9.8, z - side, 34, 0.24, 0.8, steel)
    }
    for (let x of [-12, -9, 7, 12]) {
      let h = 19 + rand() * 11
      pipe(x, h / 2, -27, 1, h, brick)
      for (let y = 10; y < h; y += 2) pipe(x, y, -27, 1.08, 0.14, steel)
      pipe(x, h, -27, 1.15, 0.42, black)
      halo(scene, x, h + 0.25, -27, 0.95, 0xff2300)
    }
    for (let z of [-14, 3, 17]) {
      for (let j = 0; j < 4; j++)
        wire(-16, 9, z + j * 0.35, 16, 8, z + j * 0.6, 3 + rand() * 4)
    }
    for (let z of [-12, 11]) {
      for (let x of [-12, 12]) {
        box(x, 3, z, 0.44, 6, 0.44, steel, true)
        box(x, 0.62, z, 0.62, 1.24, 0.62, yellow)
      }
      for (let i = 0; i < 3; i++) pipe(0, 6, z + i * 0.53, 0.23, 33, rust, 'x')
      for (let i = -15; i <= 15; i += 3)
        box(i, 5.7, z + 0.5, 0.14, 0.18, 1.8, steel)
      for (let y of [5.5, 6.73]) box(0, y, z, 33, 0.13, 0.14, steel)
      for (let x = -15; x <= 15; x += 2) box(x, 6.1, z, 0.1, 1.25, 0.1, steel)
      lamp(-3, 5.24, z, true)
    }
    function container(x, z, rot, m, level = 0) {
      let w = rot ? 6 : 2.55,
        d = rot ? 2.55 : 6,
        y = level * 2.7
      box(x, y + 1.34, z, w, 2.66, d, m, true, 2.7)
      for (let a of [-1, 1]) {
        for (let b of [-1, 1])
          box(
            x + (a * w) / 2,
            y + 1.35,
            z + (b * d) / 2,
            0.12,
            2.7,
            0.12,
            steel,
          )
        for (let h of [0.11, 2.59]) {
          box(x, y + h, z + (a * d) / 2, w, 0.16, 0.09, steel)
          box(x + (a * w) / 2, y + h, z, 0.09, 0.16, d, steel)
        }
        for (let i of [-0.9, -0.22, 0.22, 0.9]) {
          let X = x + (rot ? a * (w / 2 + 0.06) : i),
            Z = z + (rot ? i : a * (d / 2 + 0.06))
          pipe(X, y + 1.34, Z, 0.035, 2.42, steel)
          box(X, y + 1.05, Z, rot ? 0.1 : 0.3, 0.08, rot ? 0.3 : 0.1, steel)
        }
      }
      // Extruded ribs and corner castings read against grazing winter light.
      for (let side of [-1, 1]) {
        for (let k = -2.83; k < 2.87; k += 0.235) {
          if (rot && side === 1) continue
          box(
            x + (rot ? k : side * (w * 0.5 + 0.013)),
            y + 1.33,
            z + (rot ? side * (d * 0.5 + 0.013) : k),
            rot ? 0.086 : 0.056,
            2.38,
            rot ? 0.056 : 0.086,
            m,
          )
        }
        for (const edge of [-1, 1])
          for (const h of [0.11, 2.59]) {
            const xx = x + side * w * 0.5,
              zz = z + edge * d * 0.5
            box(xx, y + h, zz, 0.19, 0.19, 0.19, rust)
            pipe(xx, y + h, zz + 0.091, 0.047, 0.018, black, 'z')
          }
      }
      if (rot) {
        sign(
          x + 2,
          y + 1.8,
          z + d / 2 + 0.065,
          'ВК–0' + (level + 3),
          1.25,
          0.53,
        )
        for (let k = -2.85; k < 2.9; k += 0.23)
          box(x + k, y + 1.33, z + d / 2 + 0.019, 0.049, 2.38, 0.047, m)
      }
    }
    railYard({
      scene,
      bake,
      box,
      bounds,
      pipe,
      steel,
      rust,
      rand,
      surface,
      wire,
    })
    container(-9, 8, true, iron)
    lamp(-8.3, 2.62, 9.42, true)
    container(8.95, 5, false, red)
    container(11, 14, true, blue)
    container(-10, 0, false, red)
    container(-4, -6, false, iron)
    container(9, -9, true, blue)
    container(9, -9, true, red, 1)
    container(-9, -16, true, blue)
    container(2, -16, false, red)
    function barrier(x, z, w, h = 1.12) {
      const n = Math.ceil(w / 2)
      for (let i = 0; i < n; i++)
        prop(
          scene,
          'concrete_road_barrier_02',
          x - w / 2 + (w / n) * (i + 0.5),
          0,
          z,
          w / n,
          h,
          0.78,
        )
      bounds.push(
        new T.Box3(
          new V(x - w / 2, 0, z - 0.39),
          new V(x + w / 2, h, z + 0.39),
        ),
      )
    }
    for (const [x, z] of [
      [-3.85, 16],
      [0.73, -7],
      [9.69, 6],
    ]) {
      prop(scene, 'old_military_compressor', x, 0, z, 0.82, 1.58, 2.26, 1.73)
      bounds.push(
        new T.Box3(
          new V(x - 1.11, 0, z - 0.53),
          new V(x + 1.11, 1.56, z + 0.53),
        ),
      )
    }
    prop(scene, 'portable_generator', 2.62, 0, 12.34, 1.22, 0.85, 0.82, -0.33)
    bounds.push(new T.Box3(new V(1.97, 0, 11.88), new V(3.24, 0.85, 12.86)))
    prop(
      scene,
      'industrial_storage_cart',
      4.24,
      0,
      16.3,
      1.87,
      1.59,
      1.29,
      -0.65,
    )
    bounds.push(new T.Box3(new V(3.37, 0, 15.44), new V(5.14, 1.59, 17.13)))
    barrier(1.43, 9.95, 4)
    barrier(-11, 16, 4)
    barrier(-4, 3, 4)
    barrier(3, -3, 4, 1.75)
    barrier(12, 1, 5)
    barrier(-12, -9, 3)
    barrier(-2, -12, 4)
    barrier(9, -16, 3)
    for (let [x, z] of [
      [-13, 6],

      [-8, -5],
      [6, -13],
    ]) {
      for (let j = 0; j < 3; j++) {
        let X = x + j * 0.69
        prop(scene, 'barrel_03', X, 0, z, 0.66, 1, 0.66, rand() * 6)
      }
      bounds.push(
        new T.Box3(new V(x - 0.34, 0, z - 0.34), new V(x + 1.73, 1, z + 0.34)),
      )
    }
    for (let i = 0; i < 440; i++) {
      let r = 0.015 + rand() ** 3 * 0.17
      bake(
        new T.BoxGeometry(r, 0.4 * r, r * 1.8).rotateY(rand() * 6),
        steel,
        rand() * 31 - 15.5,
        r * 0.185,
        rand() * 43 - 21,
      )
    }
  }
  if (forest) roots(scene)
  else if (!night)
    industrialDetail({ scene, bake, surface, inside, box, pipe, rust, bounds })
  // Small wind drifts collect at the foot of obstacles, with eroded edges.
  const frost = { value: 0 }
  const bank = surface('snow_02', 0xb9c9dd)
  function drift(x, z, rx, rz, h) {
    const shape = new T.SphereGeometry(1, 13, 7, 0, Math.PI * 2, 0, 1.7)
    const p = shape.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getZ(i),
        k = p.getY(i)
      const wave =
        Math.sin(x + a * 4.3 + b * 7) * 0.09 +
        Math.cos(b * 4.1 - z + a * 2) * 0.13
      p.setXYZ(
        i,
        a * rx * (1 + wave),
        h * k * (0.87 + wave),
        b * rz * (1 + wave),
      )
    }
    shape.computeVertexNormals()
    bake(shape, bank, x, -0.021, z, 2.17)
  }
  for (const b of bounds) {
    if (forest || inside || night) continue
    const h = b.max.y,
      w = b.max.x - b.min.x,
      d = b.max.z - b.min.z
    if (h < 0.2 || w > 19 || d > 23) continue
    const x = (b.min.x + b.max.x) / 2,
      z = (b.min.z + b.max.z) / 2
    if (inside && Math.abs(x) > 14) continue
    if (inside && rand() > 0.24) continue
    const depth = inside ? 0.088 : 0.13 + rand() * 0.21
    drift(
      x,
      z,
      w * 0.51 + 0.22 + rand() * 0.37,
      d * 0.51 + 0.23 + rand() * 0.34,
      depth,
    )
    if (!inside && w > 1.3) drift(b.min.x, z + 0.21, 0.82, 0.62, depth * 0.84)
  }
  for (let [m, b] of batches) {
    let g = new T.BufferGeometry()
    for (let [attr, a, n] of [
      ['position', b.p, 3],
      ['normal', b.n, 3],
      ['uv', b.uv, 2],
      ['color', b.c, 3],
    ])
      g.setAttribute(attr, new T.Float32BufferAttribute(a, n))
    g.setIndex(b.idx)
    m.vertexColors = true
    let mesh = new T.Mesh(g, m)
    if (
      [red, blue, steel, iron, rust, yellow].includes(m) ||
      m.name === 'scrap'
    )
      mesh.userData.surface = 'metal'
    if (
      !night &&
      (m === brick || m === concrete || [red, blue, iron, steel].includes(m))
    ) {
      const steelwork = [red, blue, iron, steel].includes(m)
      m.customProgramCacheKey = () => 'winter-coat-' + steelwork
      m.onBeforeCompile = (shader) => {
        shader.uniforms.frostMap = { value: bank.map }
        shader.uniforms.pitting = { value: rust.map }
        shader.uniforms.coverage = frost
        shader.vertexShader =
          'varying vec3 surfacePos,surfaceNormal;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
        #include <begin_vertex>
        surfacePos=position;surfaceNormal=normal;`,
          )
        shader.fragmentShader =
          'varying vec3 surfacePos,surfaceNormal; uniform sampler2D frostMap,pitting;uniform float coverage;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        vec2 faceUV=vec2(surfacePos.x+surfacePos.z,surfacePos.y);
        float oxide=texture2D(pitting,faceUV*vec2(.57,.118)).r;
        vec3 chips=texture2D(pitting,faceUV*.63).rgb;
        float ageMask=smoothstep(.22,.51,oxide+.39*chips.r);
        diffuseColor.rgb=mix(diffuseColor.rgb, chips*vec3(.68,.56,.4),ageMask*${steelwork ? '.68' : '.29'});
        vec3 iceCap=texture2D(frostMap,surfacePos.xz*.54).rgb;
        float deposit=smoothstep(.37,.84,surfaceNormal.y+chips.g*.4);
        diffuseColor.rgb=mix(diffuseColor.rgb,iceCap*vec3(.68,.77,.94),deposit*coverage);
        `,
          )
      }
    }
    if (m === bank) {
      mesh.userData.drift = true
      mesh.userData.decor = true
    }
    if (m.name === 'metal') mesh.userData.surface = 'metal'
    if (m.name === 'scatter') mesh.userData.decor = true
    if (m.name === 'wood') mesh.userData.surface = 'wood'
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }
  // Soft contact shadows
  const shade = paint((c) => {
    const grad = c.createRadialGradient(128, 128, 12, 128, 128, 128)
    grad.addColorStop(0, '#000b')
    grad.addColorStop(0.64, '#0007')
    grad.addColorStop(1, '#0000')
    c.fillStyle = grad
    c.fillRect(0, 0, 256, 256)
  })
  const sm = new T.MeshBasicMaterial({
    map: shade,
    transparent: true,
    depthWrite: false,
  })
  for (let b of bounds) {
    if (forest || night || (inside && b.max.x - b.min.x < 0.11)) continue
    const o = new T.Mesh(
      new T.PlaneGeometry(
        (b.max.x - b.min.x) * 1.24 + 0.55,
        (b.max.z - b.min.z) * 1.24 + 0.55,
      ),
      sm,
    )
    b.getCenter(o.position)
    o.position.y = 0.009
    o.rotation.x = -Math.PI / 2
    scene.add(o)
  }
  return {
    bounds,
    sun,
    height: night
      ? villageHeight
      : forest
        ? floorHeight
        : inside
          ? hallHeight
          : () => 0,
    ground,

    ...winter({
      scene,
      road,
      tex,
      inside,
      forest,
      rand,
      glow,
      cfg,
      frost,
      indoors,
    }),
    ...district,
  }
}
