import * as T from './assets/three.module.min.js'
import { mergeGeometries } from './assets/BufferGeometryUtils.js'
import { paint, tex, halo } from './world.js'
const V = T.Vector3,
  pi = Math.PI
// Surface abrasion is fixed in mesh space, including on animated parts.
const abrasion = paint(
  (ctx, w, h) => {
    let k = 43
    const rand = () => (k = (k * 16807) % 2147483647) / 2147483647
    ctx.fillStyle = '#777'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 5800; i++) {
      const x = rand() * w,
        y = rand() * h,
        r = rand() ** 3 * 29 + 1
      const c = rand() < 0.5 ? '0,0,0' : '255,255,255'
      const fade = ctx.createRadialGradient(x, y, 0, x, y, r)
      fade.addColorStop(0, 'rgba(' + c + ',.159)')
      fade.addColorStop(1, 'rgba(' + c + ',0)')
      ctx.fillStyle = fade
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    for (let i = 0; i < 16400; i++) {
      const x = rand() * w,
        y = rand() * h,
        len = rand() ** 7 * 48 + 1
      ctx.strokeStyle = rand() > 0.42 ? '#fdfcfb77' : '#09070599'
      ctx.lineWidth = 0.21 + rand() * 0.95
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + len, y + (rand() - 0.5) * len * (i % 4 ? 0.33 : 2))
      ctx.stroke()
    }
  },
  1024,
  1024,
)
abrasion.wrapS = abrasion.wrapT = T.RepeatWrapping
abrasion.anisotropy = 4
// Hand-authored first-person meshes. The sights define the origin. Each
// moving assembly is batched separately and has its own animation pivot.
function finish(color, metalness, roughness) {
  const m = new T.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    normalMap: tex('metal_plate_02', true),
    normalScale: new T.Vector2(0.27, 0.27),
  })
  m.onBeforeCompile = (s) => {
    s.uniforms.abrasion = { value: abrasion }
    s.uniforms.streaks = { value: tex('metal_plate_02') }
    s.fragmentShader =
      'uniform sampler2D streaks,abrasion;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
   #include <map_fragment>
   vec3 tint=texture2D(streaks,vNormalMapUv).rgb;
   float lines=texture2D(streaks,vNormalMapUv*vec2(1.9,19.5)).r;
   float finishTone=clamp(.65*tint.g+.35*lines,0.,1.);
   float wear=clamp(length(fwidth(normalize(vNormal)))*.32-.014,0.,.25);
   float rub=texture2D(streaks,vNormalMapUv*3.13+vec2(.31,.1)).g;
   float pits=texture2D(abrasion,2.7*vNormalMapUv).g;
   diffuseColor.rgb*=.25+1.6*pits;
   diffuseColor.rgb+=vec3(.16,.16,.135)*smoothstep(.59,.82,pits);
   diffuseColor.rgb*=.54+1.24*finishTone+.42*rub;
   diffuseColor.rgb+=vec3(.16,.155,.145)*wear*metalness;
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.3*(finishTone-.23)-.26*wear-.55*(pits-.46),.17,.93);
   `,
        )
  }
  return m
}
const dark = finish(0x282c2e, 0.56, 0.52),
  gun = finish(0x55595a, 0.86, 0.37),
  steel = finish(0xb0aead, 0.98, 0.29),
  rubber = finish(0x1d1e20, 0.027, 0.75),
  olive = finish(0x454239, 0.41, 0.58),
  black = new T.MeshStandardMaterial({ color: 0x070709, roughness: 0.88 }),
  phosphor = new T.MeshStandardMaterial({ color: 0xcacdaa, emissive: 0x434832 })
function assembly(parent, name, x = 0, y = 0, z = 0) {
  const group = new T.Group()
  parent.add(group)
  group.name = name
  group.position.set(x * 0.001, y * 0.001, z * 0.001)
  const parts = new Map()
  function add(m, g, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    const { position: p, normal: n, uv } = g.attributes
    for (let i = 0; i < p.count; i++) {
      uv.setXY(
        i,
        (Math.abs(n.getX(i)) > 0.62 ? p.getZ(i) : p.getX(i)) * 0.0047,
        (Math.abs(n.getY(i)) > 0.62 ? p.getZ(i) : p.getY(i)) * 0.0047,
      )
    }
    if (!parts.has(m)) parts.set(m, [])
    parts.get(m).push(g.index ? g.toNonIndexed() : g)
  }
  // Profile on the side of the model, with the rear of the object at positive Z.
  function shape(m, path, w, x = 0, r = 0.6, holes = []) {
    const f = new T.Shape(path.map(([z, y]) => new T.Vector2(-z, y)))
    for (const h of holes)
      f.holes.push(new T.Path(h.map(([z, y]) => new T.Vector2(-z, y))))
    const g = new T.ExtrudeGeometry(f, {
      depth: w,
      bevelSegments: 2,
      bevelSize: r,
      bevelThickness: r,
      curveSegments: 4,
    }).translate(0, 0, -w * 0.5)
    add(m, g, x, 0, 0, 0, pi / 2)
  }
  function slab(m, x, y, z, w, h, d, r = 0.48, angle = 0) {
    const f = new T.Shape()
    const a = w / 2 - r,
      b = h / 2 - r,
      k = Math.min(r, a * 0.6, b * 0.6)
    f.moveTo(-a + k, -b)
    f.lineTo(a - k, -b)
    f.quadraticCurveTo(a, -b, a, -b + k)
    f.lineTo(a, b - k)
    f.quadraticCurveTo(a, b, a - k, b)
    f.lineTo(-a + k, b)
    f.quadraticCurveTo(-a, b, -a, b - k)
    f.lineTo(-a, -b + k)
    f.quadraticCurveTo(-a, -b, -a + k, -b)
    const len = d - 2 * r
    const g = new T.ExtrudeGeometry(f, {
      depth: len,
      bevelSegments: 2,
      bevelSize: r,
      bevelThickness: r,
      curveSegments: 3,
    }).translate(0, 0, -len / 2)
    add(m, g, x, y, z, angle)
  }
  function pin(m, x, y, z, r, d, axis = 'z', segments = 24) {
    add(
      m,
      new T.CylinderGeometry(r, r, d, segments),
      x,
      y,
      z,
      axis === 'z' ? pi * 0.5 : 0,
      0,
      axis === 'x' ? pi * 0.5 : 0,
    )
  }
  function screw(x, y, z, r, axis = 'x') {
    pin(steel, x, y, z, r, r * 0.5, axis, 18)
    pin(black, x, y, z, r * 0.62, r * 0.57, axis, 6)
  }
  function close() {
    for (const [m, gs] of parts) {
      const g = mergeGeometries(gs).scale(0.001, 0.001, 0.001)
      const mesh = new T.Mesh(g, m)
      group.add(mesh)
      for (const geo of gs) geo.dispose()
    }
    parts.clear()
    return group
  }
  return { group, add, shape, slab, pin, screw, close }
}
function stamp(parent, x, y, z, w, h, angle, legend) {
  const map = paint(
    (c, W, H) => {
      c.fillStyle = '#cac6af'
      c.font = 'bold 92px monospace'
      c.textAlign = 'center'
      c.fillText(legend, W * 0.5, H * 0.77, W * 0.95)
    },
    512,
    128,
  )
  const m = new T.MeshBasicMaterial({
    map,
    transparent: true,
    opacity: 0.59,
    depthWrite: false,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(w * 0.001, h * 0.001), m)
  mesh.rotation.y = angle
  mesh.position.set(x * 0.001, y * 0.001, z * 0.001)
  parent.add(mesh)
}
// The short, enclosed iron-sight model.
function sidearm(root) {
  const lower = assembly(root, 'V9')
  const { slab, shape, screw, pin } = lower
  shape(
    dark,
    [
      [45, -30],
      [-124, -30],
      [-121, -41],
      [-79, -43],
      [-63, -46],
      [-58, -68],
      [-47, -72],
      [-13, -72],
      [2, -132],
      [44, -132],
      [24, -65],
      [23, -52],
      [27, -44],
      [45, -39],
    ],
    23,
    0,
    1.5,
    [
      [
        [-49, -47],
        [-23, -46],
        [-15, -54],
        [-14, -65],
        [-43, -65],
        [-49, -60],
      ],
    ],
  )
  shape(
    rubber,
    [
      [-14, -53],
      [-4, -48],
      [18, -47],
      [22, -62],
      [42, -128],
      [3, -128],
    ],
    26,
    0,
    2.1,
  )
  shape(
    black,
    [
      [-31, -44],
      [-24, -44],
      [-31, -56],
      [-31, -60],
      [-27, -64],
      [-34, -62],
      [-36, -56],
    ],
    6,
    0,
    0.7,
  )
  slab(dark, 0, -39, -98, 24, 7, 44, 1)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      slab(black, s * 11.83, -40, -113 + i * 8, 1, 3.8, 4, 0.28)
    for (let i = 0; i < 23; i++)
      slab(
        dark,
        s * 15,
        -59 - 2.85 * i,
        6 + 0.83 * i,
        1.5,
        1.5,
        29,
        0.28,
        -0.04,
      )
    screw(s * 13.9, -39, -17, 2.6)
    pin(gun, s * 14, -42, 7, 3.4, 2.9, 'x')
    slab(gun, s * 14.1, -35, -5, 2.9, 4.7, 23, 0.82)
  }
  pin(steel, 0, -19, -92, 8.65, 103)
  pin(dark, 0, -19, -141, 9, 7)
  pin(black, 0, -19, -145, 6.43, 2)
  slab(steel, 0, -16, -53, 18, 16, 34, 1.4)
  const top = assembly(root, 'carriage')
  top.slab(gun, 0, -19, 4.5, 29, 25, 76, 2.15)
  top.slab(gun, 0, -19, -104, 29, 25, 67, 2.15)
  top.slab(gun, 0, -24, -53, 29, 14, 39, 1)
  top.slab(gun, -11, -14, -52, 7, 15, 43, 1.3)
  top.slab(black, 0, -20, 42.45, 22.9, 20, 1.8, 0.73)
  top.slab(dark, 0, -21, 43.48, 18, 16, 1.9, 0.8)
  for (let i = 0; i < 8; i++)
    top.slab(gun, 0, -26 + i * 1.35, 44.5, 15, 0.63, 0.75, 0.19)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 15; i++) {
      const z = i < 9 ? 2 + i * 4 : -132 + (i - 9) * 4
      top.slab(dark, s * 14.44, -19, z, 1.8, 18, 2, 0.42, 0.297)
    }
    top.slab(black, s * 14.5, -25, -51, 0.6, 3, 121, 0.15)
    top.slab(black, s * 6.86, -3.3, 30, 8.6, 6.5, 14, 0.91)
    top.pin(phosphor, s * 5.7, -2.36, 37.05, 1.19, 0.47)
  }
  top.slab(dark, 0, -6, 30, 23, 2.4, 15, 0.45)
  top.slab(black, 0, -3.14, -128, 3.8, 7.3, 11, 0.6)
  top.pin(phosphor, 0, -1.47, -122.34, 1.1, 0.56)
  top.screw(0, -19, 45, 2.1, 'z')
  stamp(top.group, 0, -14, 44.94, 15, 3.8, 0, 'V 9')
  stamp(top.group, -14.62, -14, -94, 32, 7, -pi / 2, 'V9   ·   07')
  const catchPart = assembly(root, 'catch', 0, -32, 37)
  catchPart.slab(dark, 0, 0, 0, 10, 7, 9, 1.15)
  const magazine = assembly(root, 'mag', 0, -80, 0)
  magazine.slab(gun, 0, -2, 10, 20, 108, 32, 1.3, -0.252)
  magazine.slab(rubber, 0, -56, 23, 35, 8.4, 48, 1.47)
  magazine.slab(dark, 0, -61, 23, 31, 2.5, 43, 0.85)
  for (let i = 0; i < 9; i++)
    magazine.pin(black, 0, 37 - i * 9, 16 - 9.4 + i * 2.35 + 10, 1.63, 2.6)
  const round = assembly(magazine.group, 'follower')
  round.pin(finish(0xaa804a, 0.83, 0.33), 0, 49, -2, 4, 25)
  round.close()
  lower.close()
  return {
    slide: top.close(),
    mag: magazine.close(),
    handle: catchPart.close(),
    round: round.group,
    tip: new V(0, -0.019, -0.146),
  }
}
function reflex(root) {
  const o = assembly(root, 'prism', 0, 0, -94)
  const { pin, slab, screw, add } = o
  function ring(m, r, h, len, z) {
    const f = new T.Shape()
    f.absarc(0, 0, r, 0, 2 * pi, false)
    const cut = new T.Path()
    cut.absarc(0, 0, h, 0, 2 * pi, true)
    f.holes.push(cut)
    add(
      m,
      new T.ExtrudeGeometry(f, {
        depth: len,
        bevelSegments: 2,
        bevelSize: 0.32,
        bevelThickness: 0.33,
        curveSegments: 30,
      }),
      0,
      0,
      z,
    )
  }
  ring(dark, 32, 26.8, 56, -31)
  ring(gun, 33, 27, 9, 24)
  ring(black, 31.8, 26.9, 5, 33.6)
  ring(gun, 31, 27.7, 1.3, 39.1)
  ring(steel, 28, 26.8, 0.78, 38.52)
  ring(black, 27.2, 25, 4, 34)
  ring(gun, 32.66, 26, 6, -36)
  for (let i = 0; i < 3; i++) ring(black, 32.33, 30, 1.4, -21 + i * 4)
  slab(gun, 0, -47, 0, 38, 12, 68, 1.8)
  slab(dark, 0, -35, 0, 27, 18, 42, 2)
  for (let s of [-1, 1]) {
    slab(dark, 19 * s, -49, 0, 5, 14, 66, 0.94)
    for (let i of [-1, 1]) screw(22 * s, -49, 23 * i, 4.35)
    for (let y of [-33, -37]) slab(black, 0, y, 21.2, 21, 2.4, 1, 0.42)
  }
  for (let axis of ['x', 'y']) {
    const side = axis === 'x'
    for (let [r, d, h, m] of [
      [13, 11, 33, dark],
      [14, 2, 38, steel],
      [14, 6, 42, gun],
      [11.3, 1.2, 45, black],
    ]) {
      pin(m, side ? h : 0, side ? 0 : h, -3, r, d, axis, 44)
    }
    for (let j = 0; j < 44; j++) {
      let a = (j * 2 * pi) / 44,
        v = 14 * Math.cos(a)
      pin(
        dark,
        side ? 42 : v,
        side ? v : 42,
        -3 + 14 * Math.sin(a),
        0.69,
        5.63,
        axis,
        6,
      )
    }
  }
  for (let i = 0; i < 72; i++) {
    const a = (pi * i) / 36
    pin(
      i % 6 ? dark : steel,
      29.7 * Math.cos(a),
      29.7 * Math.sin(a),
      40.54,
      i % 6 ? 0.28 : 0.59,
      0.45,
      'z',
      6,
    )
  }
  const glass = new T.Mesh(
    new T.CircleGeometry(0.0258, 64),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 coord;void main(){coord=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 coord;void main(){
    float t=dot(coord,coord),rim=smoothstep(.57,1.,t);
    vec3 glass=mix(vec3(.016,.09,.13),vec3(.048,.22,.21),.34+.44*coord.y);
    glass+=vec3(.12,.046,.006)*smoothstep(.15,.83,coord.x+coord.y);
    gl_FragColor=vec4(glass,.13+.24*rim);
   }`,
    }),
  )
  o.group.add(glass)
  const dot = new T.Mesh(
    new T.CircleGeometry(0.0011, 28),
    new T.MeshBasicMaterial({ color: new T.Color(11, 0.015, 0.001) }),
  )
  dot.position.z = 0.006
  o.group.add(dot)
  const bloom = halo(o.group, 0, 0, 0.007, 0.011, 0xff1a00)
  bloom.material.opacity = 0.93
  bloom.renderOrder = 5
  stamp(o.group, 0, -46, 34.2, 28, 6, 0, 'N4   01')
  o.close()
}
function carbine(root) {
  const r = assembly(root, 'K12')
  const { slab, shape, pin, screw } = r
  // Tapered silhouette, reinforced panels and open vent slots.
  shape(
    olive,
    [
      [91, -64],
      [-140, -64],
      [-146, -115],
      [-128, -138],
      [-39, -132],
      [-32, -119],
      [20, -119],
      [39, -125],
      [82, -103],
    ],
    35,
    0,
    2.6,
  )
  slab(gun, 0, -81, -27, 39, 43, 229, 4.5)
  pin(dark, 0, -86, 68, 21, 62)
  pin(gun, 0, -86, 115, 16, 45)
  pin(black, 0, -86, 134, 18.3, 11)
  for (let i = 0; i < 14; i++) pin(gun, 0, -86, 129 + i * 1.38, 18.72, 0.74)
  for (let i = 0; i < 10; i++) pin(gun, 0, -86, 91 + i * 3.1, 17.2, 1.55)
  shape(
    rubber,
    [
      [123, -84],
      [220, -98],
      [251, -111],
      [254, -176],
      [225, -178],
      [214, -127],
      [137, -110],
    ],
    33,
    0,
    3.8,
  )
  slab(rubber, 0, -95, 190, 38, 34, 120, 3.3, 0.19)
  for (let i = 0; i < 15; i++)
    slab(dark, 0, -79 - i * 1.35, 149 + i * 7, 36, 3.1, 3.6, 0.94, 0.18)
  shape(
    dark,
    [
      [15, -112],
      [42, -112],
      [80, -217],
      [41, -217],
    ],
    28,
    0,
    2,
  )
  shape(
    rubber,
    [
      [-39, -117],
      [-35, -159],
      [20, -159],
      [27, -114],
      [21, -117],
      [14, -152],
      [-29, -152],
      [-31, -118],
    ],
    13,
  )
  shape(
    black,
    [
      [-13, -117],
      [-7, -117],
      [-18, -137],
      [-13, -149],
      [-19, -146],
      [-24, -137],
    ],
    6,
  )
  shape(
    olive,
    [
      [-37, -116],
      [-142, -112],
      [-131, -155],
      [-42, -148],
    ],
    38,
    0,
    1.45,
  )
  pin(black, 0, -89, -294, 13, 306)
  pin(gun, 0, -89, -452, 11.8, 101)
  for (let [z, h, w] of [
    [-447, 17, 14],
    [-458, 15, 4],
    [-478, 12, 17],
    [-498, 19, 14],
    [-529, 17, 49],
  ])
    pin(dark, 0, -89, z, h, w)
  for (let i = 0; i < 6; i++) pin(gun, 0, -89, -508 - 7 * i, 17.5, 2)
  pin(black, 0, -89, -554, 13, 3)
  for (let s of [-1, 1]) {
    const vents = []
    for (let i = 0; i < 7; i++) {
      const z = -167 - 37 * i
      vents.push([
        [z - 12, -95],
        [z - 16, -91],
        [z - 16, -85],
        [z - 13, -82],
        [z + 13, -82],
        [z + 16, -85],
        [z + 16, -91],
        [z + 13, -95],
      ])
    }
    shape(
      olive,
      [
        [-144, -66],
        [-422, -66],
        [-426, -76],
        [-424, -105],
        [-415, -112],
        [-144, -112],
      ],
      3.5,
      s * 18.6,
      0.64,
      vents,
    )
    slab(gun, s * 17, -107, -285, 9, 12, 277, 2)
    for (let i = 0; i < 3; i++) screw(s * 21, -77, -153 - i * 126, 3)
    slab(dark, s * 19.8, -84, -29, 2.6, 14, 97, 0.96)
    for (let i = 0; i < 4; i++) screw(s * 19, -113, 57 - i * 59, 3.2)
    pin(black, s * 20, -116, 13, 6, 4, 'x')
    slab(gun, s * 22, -116, 21, 4, 5.5, 19, 1, 0.17)
    slab(gun, s * 20, -129, -81, 3.7, 10, 69, 0.96, 0.08)
    slab(black, s * 22, -129, -81, 1, 6, 62, 0.42, 0.08)
    slab(gun, s * 17, -94, 77, 8, 12, 31, 1.45)
  }
  slab(gun, 0, -68, -283, 35, 13, 285, 1.8)
  slab(rubber, 0, -111, -285, 27, 10, 270, 1.5)
  for (let i = 0; i < 14; i++) slab(dark, 0, -117, -202 - i * 8, 31, 5, 4, 1)
  slab(dark, 0, -61, -168, 18, 7, 516, 0.9)
  for (let i = 0; i < 49; i++) slab(gun, 0, -56, 78 - i * 10.4, 22, 6, 6, 0.86)
  // Inset panels, moulded comb, adjustable stock and vented butt plate.
  for (let sign of [-1, 1]) {
    shape(
      dark,
      [
        [127, -83],
        [145, -79],
        [230, -96],
        [246, -109],
        [244, -150],
        [232, -144],
        [203, -120],
        [146, -107],
      ],
      2,
      sign * 19,
      0.85,
    )
    shape(
      rubber,
      [
        [152, -87],
        [223, -100],
        [229, -110],
        [177, -106],
        [151, -100],
      ],
      2,
      sign * 20.8,
      0.7,
    )
    for (let i = 0; i < 6; i++)
      slab(gun, sign * 21, -104 - i * 0.96, 159 + i * 9, 2, 13, 3, 0.6, -0.26)
    pin(gun, sign * 21, -112, 222, 10.8, 3, 'x')
    pin(black, sign * 22, -112, 222, 6.8, 3, 'x')
    screw(sign * 21, -97, 143, 3.8)
    screw(sign * 21, -152, 239, 3.9)
    for (let i = 0; i < 7; i++)
      pin(gun, sign * 19.4, -104, -5 - i * 7, 1.7, 2.1, 'x')
    for (let i = 0; i < 14; i++)
      slab(
        rubber,
        sign * 14.9,
        -146 - i * 4.8,
        39 + i * 1.67,
        2.2,
        2.8,
        28,
        0.54,
        -0.05,
      )
    for (let z of [-180, -220, -260, -300, -340, -380]) {
      slab(black, sign * 21, -74, z, 1.38, 4, 22, 0.55)
      slab(rubber, sign * 21, -101, z, 1, 3, 23, 0.4)
    }
  }
  shape(
    gun,
    [
      [152, -109],
      [176, -110],
      [169, -132],
      [162, -147],
      [140, -145],
      [159, -131],
    ],
    19,
  )
  slab(dark, 0, -134, 257, 39, 92, 11, 2.95, -0.041)
  for (let i = 0; i < 19; i++)
    slab(rubber, 0, -94 - i * 4.3, 260 + i * 0.187, 36, 2.97, 6, 0.86)
  // Folded rear leaf with textured hinge.
  slab(dark, 0, -51, 38, 27, 7, 69, 1.22)
  pin(dark, 0, -46, 62, 8, 35, 'x')
  pin(gun, 0, -46, 62, 5.8, 37, 'x')
  for (let s of [-1, 1]) {
    slab(dark, s * 10, -43, 32, 6, 9, 47, 1.26)
    screw(19 * s, -46, 62, 3.4)
  }
  for (let j = 0; j < 9; j++) slab(gun, 0, -44, 17 + j * 4, 15, 6, 2, 0.56)
  const bolt = assembly(root, 'bolt', 0, -84, -33)
  bolt.slab(steel, 20, 0, 0, 3.3, 10, 77, 0.61)
  const latch = assembly(root, 'latch', 0, -69, 87)
  latch.slab(dark, 0, 0, 0, 54, 10, 15, 1.24)
  latch.slab(gun, 0, 1, 7, 28, 9, 3, 0.92)
  for (let s of [-1, 1])
    for (let i = 0; i < 5; i++)
      latch.slab(gun, (17 + i * 2) * s, 0, 7.5, 1.16, 8, 2, 0.43)
  const magazine = assembly(root, 'mag', 0, -111, -83)
  const curve = [
    [-34, -3],
    [34, -3],
    [32, -64],
    [25, -107],
    [15, -156],
    [-52, -151],
    [-41, -104],
    [-34, -59],
  ]
  magazine.shape(dark, curve, 25, 0, 1.54)
  for (let s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = -30 + i * 13
      magazine.shape(
        gun,
        [
          [z, -32],
          [z + 3, -32],
          [z + 1, -72],
          [z - 13, -145],
          [z - 17, -145],
          [z - 3, -72],
        ],
        1,
        13 * s,
        0.34,
      )
    }
  }
  magazine.slab(black, 0, -5, 0, 26, 8, 66, 1.22)
  const top = assembly(magazine.group, 'follower')
  top.pin(finish(0xaa804a, 0.81, 0.38), -4, 0, 1, 5, 51)
  top.pin(gun, -4, 0, -24, 3.99, 13)
  top.close()
  for (let sign of [-1, 1]) {
    for (let j = 0; j < 4; j++)
      magazine.slab(
        gun,
        sign * 13,
        -(32 + j * 31),
        -j * 3,
        2,
        2,
        58,
        0.42,
        -0.038,
      )
    for (let j = 0; j < 4; j++)
      magazine.pin(
        black,
        sign * 13.72,
        -(46 + j * 23),
        23 - j * 3,
        2.27,
        2,
        'x',
      )
  }
  magazine.slab(rubber, 0, -155, -19, 32, 12, 73, 1.9, -0.08)
  stamp(r.group, -21, -106, -83, 51, 10, -pi / 2, 'K12  //  041')
  stamp(r.group, 0, -87, 99.32, 22, 5, 0, '04-87')
  r.close()
  reflex(root)
  return {
    mag: magazine.close(),
    round: top.group,
    slide: bolt.close(),
    handle: latch.close(),
    tip: new V(0, -0.089, -0.555),
  }
}
export function equipmentMesh(frame, pistol) {
  const mount = new T.Group()
  frame.add(mount)
  return pistol ? sidearm(mount) : carbine(mount)
}
