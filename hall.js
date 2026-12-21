import { gantry } from './foundry.js'
import * as T from './assets/three.module.min.js'
import { prop } from './models.js'
import { paint, glow } from './world.js'
const V = T.Vector3
export function hall({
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
}) {
  const plaster = surface('damaged_plaster', 0xbbb9b3),
    painted = surface('rough_plaster_brick_02', 0xe4ddca)
  const scrap = surface('rusty_painted_metal', 0x726857, 0.62, 0.22)
  scrap.name = 'scrap'
  const slabs = surface('concrete_debris', 0xb7af9c)
  // The wall texture repeats at brick scale. A second, much larger layer
  // follows the room, with damp staining at sills and along the roofline.
  for (const mat of [plaster, painted]) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.stain = { value: slabs.map }
      shader.uniforms.exposed = { value: brick.map }
      shader.vertexShader =
        'varying vec3 yardPos; varying vec3 yardNorm;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nyardPos=position;yardNorm=normal;',
        )
      shader.fragmentShader =
        'varying vec3 yardPos;varying vec3 yardNorm;uniform sampler2D stain,exposed;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
     #include <map_fragment>
     float u=abs(yardNorm.x)>.7?yardPos.z:yardPos.x;
     float y=yardPos.y;
     float gr=texture2D(stain,vec2(u,y)*.15).r;
     float run=texture2D(stain,vec2(u*.55,y*.016)).r;
     float leak=1.-smoothstep(.2,1.3,4.4-y-2.8*run+.31*gr);
     float foot=1.-smoothstep(.12,1.1,y-.75*gr);
     float grime=clamp(foot*.61+leak*.52+(.24-gr)*1.32,0.,.85);
     vec2 wallUV=vec2(u,y);
     float flakes=texture2D(stain,wallUV*.94).g;
     float erosion=(.27-gr)*1.23+(.28-flakes)*.65+foot*.12+leak*.13;
     vec3 masonry=texture2D(exposed,wallUV*.54).rgb;
     diffuseColor.rgb=mix(diffuseColor.rgb,masonry*.72,smoothstep(.35,.394,erosion));
     diffuseColor.rgb*=mix(vec3(1.),vec3(.18,.16,.13),grime);
     `,
        )
    }
  }
  const dark = new T.MeshStandardMaterial({ color: 0x28251e })
  const block = (x, z, w, h, d) =>
    bounds.push(
      new T.Box3(
        new V(x - w / 2, 0, z - d / 2),
        new V(x + w / 2, h, z + d / 2),
      ),
    )
  function wall(x, z, w, d, m = plaster, h = 4.8) {
    box(x, h / 2, z, w, h, d, m, true, 3.8)
    box(x, 0.082, z, w + 0.036, 0.165, d + 0.036, concrete)
    if (h > 4) box(x, 4.49, z, w + 0.14, 0.51, d + 0.14, concrete)
  }
  function cross(z, doors, m) {
    let start = -16
    for (let x of doors) {
      wall((start + x - 1.11) / 2, z, x - 1.11 - start, 0.54, m)
      for (let s of [-1, 1]) {
        box(x + 1.09 * s, 1.42, z, 0.136, 2.84, 0.646, scrap)
        for (let i = 0; i < 3; i++)
          pipe(x + 1.048 * s, 0.35 + i * 1.04, z + 0.29, 0.037, 0.14, rust)
      }
      box(x, 3.8, z, 2.24, 2, 0.54, m)
      box(x, 2.81, z, 2.31, 0.13, 0.644, scrap)
      box(x, 0.029, z, 2.23, 0.058, 0.626, steel)
      start = x + 1.11
    }
    wall((start + 16) / 2, z, 16 - start, 0.54, m)
  }
  for (let [x, z, r] of [
    [-2, 16, 14],
    [-1, 8, 11],
    [4, 0, 10],
    [-12, -12, 9],
    [4, -20, 11],
    [12, 4, 8],
  ]) {
    const bounce = new T.PointLight(0xe6efff, r * 1.35, 9, 1.66)
    bounce.position.set(x, 3.5, z)
    scene.add(bounce)
  }
  // Loose cable tails, old fasteners and chips around the door jambs.
  for (const [x, z] of [
    [-10, 14],
    [9, 14],
    [-2, -2],
    [6, -2],
    [1, -15],
  ]) {
    const path = new T.CatmullRomCurve3([
      new V(x - 1.42, 4.7, z + 0.34),
      new V(x - 0.75, 3.54, z + 0.34),
      new V(x + 0.85, 3.23, z + 0.37),
      new V(x + 1.53, 3.5, z + 0.33),
      new V(x + 1.67, 1.52, z + 0.39),
      new V(x + 1.26, 0.08, z + 0.45),
      new V(x + 1.82, 0.031, z + 1.06),
      new V(x + 2.55, 0.024, z + 1.26),
    ])
    bake(new T.TubeGeometry(path, 64, 0.018, 7), dark, 0, 0, 0)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 7; j++)
        pipe(
          x + side * 1.103,
          0.22 + j * 0.392,
          z + 0.338,
          0.023,
          0.042,
          steel,
          'z',
        )
      for (let i = 0; i < 36; i++) {
        const a = i * 1.731
        const chunk = new T.DodecahedronGeometry(
          0.025 + 0.05 * (1 + Math.cos(i * 13.4)) * 0.5,
        )
        chunk.scale(1.47, 0.56, 0.85).rotateY(a)
        chunk.setIndex(
          Array.from({ length: chunk.attributes.position.count }, (_, k) => k),
        )
        bake(
          chunk,
          i % 3 ? slabs : brick,
          x + side * (1.46 + 0.47 * Math.sin(a)),
          0.013,
          z + 0.27 + 0.83 * Math.sin(i * 2.7) ** 4,
          1.2,
        )
      }
    }
  }
  // Daylight through stripped clerestories
  for (let side of [-1, 1]) {
    let x = side * 16
    wall(0, side * 22, 33, 0.52, painted)
    wall(x, 0, 0.53, 44, brick, 1.1)
    box(x, 4.27, 0, 0.57, 1.09, 44, concrete)
    for (let i = -22; i <= 22; i += 4) {
      wall(x, i, 0.76, 0.76, plaster)
      for (let k = 1; k < 4; k++) box(x, 2.41, i + k, 0.09, 2.62, 0.052, rust)
      box(x, 2.89, i + 2, 0.06, 0.058, 4, rust)
      box(x, 1.12, i + 2, 0.83, 0.11, 4, concrete)
    }
    for (let i = -21; i <= 21; i += 7) {
      box(x * 1.63, 3.4, i, 3, 7, 6.99, brick)
      for (let k = -2; k <= 2; k++)
        box(x * 1.63 - side * 1.55, 3.5, i + k, 0.13, 2, 0.84, steel)
    }
  }
  // The missing partition exposes the gantry from both ends.
  wall(-13.55, 14, 4.9, 0.54, painted)
  wall(-6.86, 14, 4.06, 0.54, painted)
  wall(4.81, 14, 6.12, 0.54, painted)
  wall(13.04, 14, 5.92, 0.54, painted)
  for (const x of [-10, 9]) box(x, 3.8, 14, 2.24, 2, 0.54, plaster)
  gantry({ scene, bake, box, block, surface, rand, rust, steel, pipe, slabs })
  for (const [x, z] of [
    [1.75, 14],
    [-4.82, 14],
    [-0.89, -2],
    [2.12, -15],
  ]) {
    const s = x === -4.82 ? -1 : 1
    for (let i = 0; i < 34; i++) {
      const length =
        0.11 + 0.27 * (0.5 + 0.5 * Math.cos(i * 13.8)) + 0.09 * rand()
      const g = new T.BoxGeometry(length, 0.139, 0.55, 2, 2, 1),
        p = g.attributes.position
      for (let j = 0; j < p.count; j++)
        p.setY(
          j,
          p.getY(j) + 0.014 * Math.sin(17 * p.getX(j) + 33 * p.getZ(j) + i),
        )
      g.computeVertexNormals()
      bake(
        g.rotateZ(0.09 * rand()),
        i % 4 ? brick : concrete,
        x - s * length * 0.31,
        0.07 + i * 0.14,
        z,
        1.31,
      )
    }
    for (let j = 0; j < 4; j++)
      pipe(x - 0.12 * s, 0.46 + j * 0.96, z, 0.011, 0.59, rust, 'x')
  }
  cross(-2, [-11, -2, 6, 12], plaster)
  cross(-15, [-9, 1, 9], painted)
  for (let [x, z, len] of [
    [-5, 18, 8],
    [6, 17, 6],
    [-8, 8, 7],
    [4, 9, 10],
    [9, 1, 6],
    [-6, -8, 8],
    [3, -11, 8],
    [6, -19, 6],
  ]) {
    wall(x, z, 0.49, len, rand() > 0.5 ? painted : plaster)
    pipe(x - 0.37, 2.34, z + len / 2 - 0.2, 0.071, 4.68)
  }
  for (let y of [2.28, 2.39]) {
    pipe(4.42, y, 14.355, 0.032, 5.01, rust, 'x')
    for (let x of [2.31, 5.21]) pipe(x, y, 14.355, 0.045, 0.086, steel, 'x')
  }
  // Alternating roof slabs and broken skylights
  for (let z = -20; z <= 20; z += 4) {
    box(0, 4.47, z, 32, 0.52, 0.33, concrete)
    for (let x of [-12, -4, 4, 12]) {
      if (
        (z === 12 && (x === 4 || x === -4)) ||
        (z === 16 && x === -4) ||
        (z === 8 && x === -4) ||
        (z === 0 && x === 4) ||
        (z === -12 && x === -12) ||
        (z === -20 && x === 4) ||
        (z === 4 && x === 12)
      ) {
        for (let i = -3; i <= 3; i++)
          box(x + i, 4.82, z + 0.01, 0.06, 0.13, 4, steel)
        box(x, 4.85, z + 0.73, 8, 0.08, 0.063, steel)
        continue
      }
      box(x, 4.9, z, 8, 0.22, 4, plaster)
    }
  }
  for (let x of [-13, -5, 3, 11]) {
    for (let z of [11, 3, -6, -12]) {
      wall(x, z, 0.62, 0.62, concrete)
      box(x, 4.1, z, 0.9, 0.42, 0.9, concrete)
      pipe(x + 0.41, 2.18, z, 0.048, 4.36, rust)
    }
    for (let a of [0, 0.28]) pipe(x + a, 3.96, 0, 0.095, 44, rust, 'z')
    wire(x, 4, 14, x + 1.22, 4, -2, 1.33 + rand() * 2.2)
  }
  for (let z of [-17, -10, -4, 1, 6, 19]) {
    wire(-16, 4.15, z, 16, 4.3, z + 2, 1.2 + rand() * 2.7)
    wire(-16, 4.15, z, 16, 4.3, z + 2, 1.8 + rand() * 2.7)
  }
  // Broken tracks below the gallery
  for (let x of [10.33, 12.57]) {
    box(x, 0.012, 6, 0.067, 0.039, 15, rust)
    for (let i = 0; i < 20; i++)
      box(x, 0.017, i * 0.75 - 0.96, 0.33, 0.041, 0.134, scrap)
  }
  function stacked(x, z, count, angle) {
    for (let i = 0; i < count; i++)
      prop(
        scene,
        'wooden_military_crate',
        x,
        0.46 * i,
        z,
        1.32,
        0.46,
        0.66,
        angle + rand() * 0.1,
      )
    block(x, z, 1.32, count * 0.46, 0.7)
  }
  prop(scene, 'old_military_compressor', -8.52, 0, 15.2, 0.81, 1.53, 2.18, 1.53)
  block(-8.52, 15.2, 2.16, 1.53, 0.89)
  prop(scene, 'barrel_stove', -4.39, 0, 16.42, 0.62, 0.97, 0.62, 0.44)
  block(-4.39, 16.42, 0.58, 0.97, 0.58)
  for (const [px, pz] of [
    [2.24, 14.36],
    [-0.52, -1.64],
    [2.39, -14.64],
  ])
    prop(scene, 'industrial_caged_sconce', px, 2.59, pz, 0.28, 0.52, 0.28)
  for (const [x, z] of [
    [-5.91, 5],
    [0, -9],
  ]) {
    prop(scene, 'industrial_storage_cart', x, 0, z, 1.72, 1.48, 1.18, 0.21)
    block(x, z, 1.79, 1.46, 1.19)
    prop(
      scene,
      'portable_generator',
      x - 0.49,
      0,
      z + 1.06,
      1.04,
      0.74,
      0.72,
      -0.3,
    )
    block(x - 0.49, z + 1.06, 1.06, 0.74, 0.74)
  }
  stacked(2.6, 6, 2, -0.22)
  stacked(-7, -5, 3, 0.1)
  stacked(8, -11, 2, 0.14)
  for (let [x, z] of [
    [-12, 7],
    [8, -6],
    [-4, -19],
  ]) {
    prop(scene, 'covered_car', x, 0, z, 2.02, 1.47, 4.4, 0.032)
    block(x, z, 2.02, 1.47, 4.4)
  }
  for (let [x, z] of [
    [-10, -11],
    [13, 10],

    [11, -17],
  ]) {
    for (let i = 0; i < 2; i++)
      prop(
        scene,
        'barrel_03',
        x + i * 0.73,
        0,
        z + i * 0.24,
        0.66,
        0.97,
        0.66,
        rand() * 6,
      )
    block(x + 0.36, z + 0.12, 1.4, 0.97, 0.92)
  }
  for (let [x, z] of [
    [-6.4, 16.3],
    [5.3, 17],
    [-5, 7],
    [7, 6],
    [-8, 0],
    [4, -6],
    [10, -12],
  ]) {
    for (let i = 0; i < 3; i++)
      prop(
        scene,
        'trashbag',
        x + rand(),
        0,
        z + rand(),
        0.5,
        0.51,
        0.5,
        rand() * 6,
      )
  }
  for (let [x, z] of [
    [-4, 9],
    [7, 8],
    [6, -10],
    [-8, -12],
  ])
    prop(scene, 'grass_medium_01', x, 0, z, 2.7, 0.45, 1.4, rand() * 6)
  // Spray-painted wall graphics, faded numbers and mineral runs
  const marks = ['04', 'БЛОК  /  2', '←', '12', 'ЦЕХ', '06']
  function stencil(x, z, w, n, tag) {
    let map = paint(
      (c, W, H) => {
        c.font = '900 184px Arial'
        c.textAlign = 'center'
        if (tag) {
          c.transform(1, -0.12, -0.23, 1, 46, 16)
          c.lineJoin = 'round'
          for (let [width, color] of [
            [27, '#edebe2'],
            [20, '#131413'],
            [7, '#c85726'],
          ]) {
            c.lineWidth = width
            c.strokeStyle = color
            c.strokeText('ЗАРЯ', 250, 201, 446)
          }
          c.fillStyle = '#be4c1e'
          c.fillText('ЗАРЯ', 250, 201, 446)
        } else {
          c.fillStyle = n % 2 ? '#211e1a' : '#962e18'
          c.fillText(marks[n], 256, 194, 449)
        }
        c.globalCompositeOperation = 'destination-out'
        for (let i = 0; i < 18000; i++) {
          c.fillStyle = 'rgba(0,0,0,' + rand() + ')'
          c.fillRect(rand() * W, rand() * H, rand() * 5, rand() * 4)
        }
      },
      512,
      256,
    )
    let m = new T.MeshStandardMaterial({
      map,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
    let o = new T.Mesh(new T.PlaneGeometry(w, w / 2), m)
    o.position.set(x, 1.85, z + 0.279)
    scene.add(o)
  }
  stencil(3.79, 14, 2.37, 0)
  stencil(-6.81, 14, 3.1, 0, true)
  stencil(1.65, -2, 4.9, 1, false)
  stencil(-5.4, -2, 2.42, 2)
  stencil(-3, -15, 3.45, 4)
  stencil(11, -15, 2.4, 3)
  for (let i = 0; i < 1700; i++) {
    const z = rand() * 42 - 21,
      x = rand() * 30 - 15,
      r = 0.017 + rand() ** 5 * 0.158
    const g = new T.OctahedronGeometry(r)
      .scale(1, 0.26 + rand() * 0.42, rand() + 0.48)
      .rotateY(rand() * 6)
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    bake(g, i % 3 ? slabs : brick, x, -r * 0.076, z)
  }
  for (let i = 0; i < 85; i++) {
    let g = new T.BoxGeometry(
      0.036 + rand() * 0.096,
      0.025,
      rand() * 0.74 + 0.15,
    )
    bake(
      g.rotateY(rand() * 6),
      i % 2 ? rust : scrap,
      rand() * 30 - 15,
      0.023,
      rand() * 42 - 21,
    )
  }
  for (let i = 0; i < 970; i++) {
    const z = [14, -2, -15][i % 3] + (rand() - 0.5) * 2.34,
      x = rand() * 31 - 15.5,
      r = 0.04 + rand() ** 3 * 0.205
    if (Math.abs(x) < 1.12 || (z > 10 && x < 0 && x > -4.3)) continue
    let g = new T.DodecahedronGeometry(r * 1.14)
      .scale(0.7, 0.47, 1.04)
      .rotateY(rand() * 6)
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    bake(g, i % 4 ? concrete : brick, x, 0.008, z)
  }
  // Broad contact darkening around structural edges
  let shade = new T.MeshBasicMaterial({
    map: glow,
    transparent: true,
    color: 0x080604,
    opacity: 0.59,
    depthWrite: false,
  })
  for (let b of bounds) {
    const center = b.getCenter(new V()),
      sz = b.getSize(new V())
    const o = new T.Mesh(
      new T.PlaneGeometry(sz.x * 1.8 + 2, sz.z * 1.8 + 2),
      shade,
    )
    o.position.set(center.x, 0.006, center.z)
    o.rotation.x = -Math.PI / 2
    scene.add(o)
  }
}
