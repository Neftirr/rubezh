import * as T from './assets/three.module.min.js'
import { library, prop } from './models.js'
import { elevation } from './valley.js'
const V = T.Vector3
function seed(n) {
  return () => (n = (n * 16807) % 2147483647) / 2147483647
}
// Split, layered aggregate around the damaged masonry, with loose pieces
// spilling past the main heap. Keep the centre of every passage open.
function rubble(bake, surface, indoor) {
  const rnd = seed(907),
    stone = surface('rubble', 0xc7c4c0),
    plaster = surface('rough_plaster_brick_02', 0xb6b8ae)
  const sites = indoor
    ? [
        [1.81, 14.4, 0.74],
        [-1.88, 15.92, 0.47],
        [3.77, 12.42, 1.31],
        [-4.67, 13.43, 0.66],
        [-2.9, -1.62, 0.63],
        [5, -2.36, 0.71],
        [-5.47, 6.1, 0.86],
        [-8, 2.4, 0.94],
        [1.99, -14.53, 0.61],
        [9.36, -4.8, 1.28],
        [2.65, -9, 0.9],
      ]
    : [
        [-3.85, 13.25, 0.78],
        [4, 12.26, 0.55],
        [-1.64, 6.3, 0.51],
        [-7, 6.77, 1.08],
        [4.32, -5.34, 0.83],
        [9.57, -1.5, 0.87],
        [-12.68, -11, 1.07],
        [-5, -16, 0.71],
      ]
  for (const [x, z, r] of sites) {
    const geom = new T.SphereGeometry(
      1,
      21,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.56,
    )
    const p = geom.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getZ(i),
        h = p.getY(i)
      const k =
        1 + 0.14 * Math.sin(10 * a + 9 * b) + 0.11 * Math.sin(6 * b - 9 * a)
      p.setXYZ(
        i,
        a * r * k * 0.76,
        r * (0.273 * h ** 3 + 0.044 * Math.sin(a * 17 + b * 9)),
        b * r * k * 0.68,
      )
    }
    geom.computeVertexNormals()
    bake(geom, stone, x, -0.016, z, 1.45)
    for (let i = 0; i < 64; i++) {
      const radius = 0.025 + r * rnd() ** 3 * 0.17,
        a = rnd() * Math.PI * 2,
        d = (0.16 + rnd() ** 2 * 1.52) * r
      const g = new T.IcosahedronGeometry(radius, i % 4 === 0 ? 1 : 0)
      const points = g.attributes.position
      for (let j = 0; j < points.count; j++) {
        const u = points.getX(j),
          v = points.getZ(j)
        points.setXYZ(
          j,
          u * 1.19,
          points.getY(j) * 0.42,
          v * (0.8 + 0.28 * Math.sin(u * 19)),
        )
      }
      g.setIndex(Array.from({ length: points.count }, (_, i) => i))
      g.rotateZ(0.69 * (rnd() - 0.5)).rotateY(rnd() * Math.PI)
      g.computeVertexNormals()
      const y =
        0.23 * r * Math.max(0, 1 - (d / r) ** 2 * 2.15) ** 1.5 + 0.11 * radius
      bake(
        g,
        i % 4 ? stone : plaster,
        x + Math.sin(a) * d,
        y,
        z + Math.cos(a) * d,
        1.02,
      )
    }
  }
}
function hose(bake, material, points, radius = 0.014) {
  const path = new T.CatmullRomCurve3(points.map((p) => new V(...p)))
  bake(
    new T.TubeGeometry(path, points.length * 8, radius, 7),
    material,
    0,
    0,
    0,
    1.2,
  )
}
export function industrialDetail({
  scene,
  bake,
  surface,
  inside,
  box,
  pipe,
  rust,
  bounds,
}) {
  rubble(bake, surface, inside)
  const rubber = surface('fabric_leather_01', 0x2b2a25)
  const rnd = seed(71)
  const old = surface('rusty_painted_metal', 0x92877a, 0.54, 0.46)
  old.name = 'scrap'
  if (inside) {
    for (const [x, z] of [
      [2.97, 15.17],
      [-12.6, 12.41],
      [6.58, -5.8],
      [-1.85, -13.1],
      [12.15, -13.26],
    ]) {
      prop(
        scene,
        'metal_toolbox',
        x - 0.665,
        0.972,
        z + 0.087,
        0.54,
        0.28,
        0.272,
        0.24,
      )
      for (let j = 0; j < 3; j++) {
        const a = x + 0.52 + j * 0.159
        pipe(a, 1.06, z + 0.128, 0.056, 0.18, old)
        pipe(a, 1.155, z + 0.128, 0.058, 0.013, rust)
      }
    }
    hose(bake, rubber, [
      [2.2, 0.027, 15.66],
      [1.49, 0.018, 16.76],
      [-0.44, 0.02, 16.53],
      [-1.27, 0.022, 15.34],
      [-1.48, 0.018, 12.77],
      [-0.95, 0.018, 11.31],
      [0.82, 0.017, 10.8],
      [2.26, 0.021, 10.3],
    ])
    // Old junction boxes with two loose drops on the partition.
    for (const [x, z] of [
      [4.7, 14.31],
      [-6.58, 14.31],
      [4.01, -1.69],
      [-6.2, -14.69],
    ]) {
      box(x, 1.69, z, 0.42, 0.66, 0.23, old, false, 0.93)
      box(x, 1.67, z + 0.13, 0.391, 0.61, 0.039, rust, false, 1)
      for (let j = 0; j < 6; j++)
        box(x, 1.59 + j * 0.036, z + 0.159, 0.27, 0.01, 0.024, rubber)
      for (let s of [-1, 1]) {
        pipe(x + s * 0.11, 3.124, z, 0.023, 2.24, old)
        hose(bake, rubber, [
          [x + 0.11 * s, 1.44, z],
          [x + 0.09 * s, 0.77, z + 0.07],
          [x + 0.2 * s, 0.24, z + 0.02],
          [x + s * 0.4, 0.04, z + 0.1],
          [x + s * 0.82, 0.023, z + 0.42],
        ])
      }
    }
    return
  }
  for (const [x, z] of [
    [-2.27, 15.82],
    [3.47, 4.35],
    [-6.67, 5.38],
    [-4.83, -12.25],
    [11.28, -4.3],
  ]) {
    prop(
      scene,
      'metal_jerrycan_green',
      x,
      0.138,
      z,
      0.341,
      0.482,
      0.175,
      0.1 + rnd() * 0.55,
    )
    prop(
      scene,
      'metal_jerrycan_green',
      x + 0.31,
      0.138,
      z + 0.17,
      0.341,
      0.482,
      0.175,
      1.38,
    )
  }
  // Abandoned tyre stacks. Raised tread, sidewall beads and sunken rims.
  for (const [x, z, n] of [
    [3.32, 12.98, 2],
    [-4.45, 14.11, 3],
    [10.78, 11.88, 3],
    [-8.23, -3.15, 2],
    [5.3, -13.1, 3],
  ]) {
    bounds.push(
      new T.Box3(
        new V(x - 0.29, 0, z - 0.31),
        new V(x + 0.35, n * 0.2, z + 0.32),
      ),
    )
    for (let i = 0; i < n; i++) {
      const a = x + 0.071 * i,
        b = z - 0.053 * i,
        y = 0.107 + i * 0.203
      const profile = [
        [0.18, 0.083],
        [0.197, 0.099],
        [0.257, 0.101],
        [0.284, 0.087],
        [0.295, 0.062],
        [0.295, -0.062],
        [0.284, -0.087],
        [0.249, -0.101],
        [0.195, -0.099],
        [0.18, -0.083],
        [0.18, 0.083],
      ].map(([r, v]) => new T.Vector2(r, v))
      bake(new T.LatheGeometry(profile, 40), rubber, a, y, b, 1)
      for (let j = 0; j < 50; j++) {
        const theta = (Math.PI * j) / 25
        bake(
          new T.BoxGeometry(0.022, 0.137, 0.018).rotateZ(0.204).rotateY(theta),
          rubber,
          a + 0.292 * Math.sin(theta),
          y,
          b + 0.292 * Math.cos(theta),
          1,
        )
      }
    }
  }
  hose(
    bake,
    rubber,
    [
      [2.8, 0.076, 12.76],
      [2.2, 0.024, 13.1],
      [0.3, 0.028, 13.9],
      [-0.54, 0.023, 15.11],
      [-1.35, 0.025, 15.32],
      [-3.13, 0.02, 14.7],
      [-4.23, 0.018, 15.91],
    ],
    0.021,
  )
}
// Reuse each scan near the closest trees. Drape its lower surface over
// the same terrain function used by feet and the collision solver.
export function roots(scene) {
  const models = library.pine_roots.scene.children.filter((c) => c.isMesh)
  for (const [i, [x, z]] of [
    [-3.36, 12],
    [-5.4, 8.5],
    [3.74, 11.1],
    [-9.6, 4],
    [3, -12],
    [13, -7],
    [-6.3, -8],
  ].entries()) {
    const source = models[i % models.length]
    const geom = source.geometry.clone()
    geom.rotateY(i * 1.43 + 0.75).scale(1.33, 0.96, 1.13)
    const p = geom.attributes.position
    for (let j = 0; j < p.count; j++)
      p.setY(j, p.getY(j) + elevation(x + p.getX(j), z + p.getZ(j)) - 0.009)
    const item = new T.Mesh(geom, source.material)
    item.position.set(x, 0, z)
    item.receiveShadow = true
    item.userData.prop="roots"
    item.userData.decor = true
    scene.add(item)
  }
}
