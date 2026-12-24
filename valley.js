import * as T from './assets/three.module.min.js'
import { library } from './models.js'

const V = T.Vector3,
  step = T.MathUtils.smoothstep
export const ruinX = 6.7,
  trenchX = 10
// Keep the level footprint of the masonry and trench, break up the rest of the valley.
export function elevation(x, z) {
  const edge = step(Math.max(Math.abs(x) - 15, Math.abs(z) - 21), 0, 15)
  const clear =
    step(Math.max(Math.abs(x - ruinX) - 4, Math.abs(z) - 6), 0, 2.4) *
    step(Math.max(Math.abs(x - trenchX) - 4.5, 11 - z), 0, 1.8)
  const ridge =
    0.052 * Math.sin(1.07 * x + 0.43 * z) +
    0.039 * Math.cos(1.91 * z - 0.75 * x) +
    0.028 * Math.cos(3.43 * x + 1.5 * z)
  return (
    clear *
      (ridge +
        0.13 * Math.sin(0.28 * z + 0.32 * x) * Math.cos(0.47 * x) +
        0.018 * Math.cos(5.4 * x + z)) +
    edge *
      (1.85 + 1.47 * Math.sin(0.17 * z - 0.14 * x) + 0.65 * Math.cos(0.53 * x))
  )
}
export function floorHeight(x, z) {
  if (Math.abs(x - trenchX) < 0.53 && z > 11.26 && z < 21.22) return 0.1
  return elevation(x, z)
}

export function valley({ scene, bake, box, rand, surface, barrier }) {
  const plate = surface('rusty_painted_metal', 0x604e40, 0.79, 0.24)
  const pier = surface('concrete_wall_004', 0x665f50)
  const bark = surface('knotted_pine_bark', 0x75624b)
  const mud = surface('brown_mud_rocks_01', 0x8e7c68)
  bark.name = 'wood'
  plate.name = 'scrap'
  const axis = new V(0, 1, 0)
  const beam = (a, b, w, thick = w) => {
    const dir = b.clone().sub(a),
      center = a.clone().lerp(b, 0.5)
    bake(
      new T.BoxGeometry(w, dir.length() + 0.045, thick).applyQuaternion(
        new T.Quaternion().setFromUnitVectors(axis, dir.normalize()),
      ),
      plate,
      center.x,
      center.y,
      center.z,
      2.4,
    )
  }
  // Two steel lattice spans above the abandoned embankment.
  for (let span = 0; span < 2; span++) {
    const z = -10 - 30 * span
    const high = (i) =>
      2.45 + 7.7 * Math.pow(Math.sin((Math.PI * i) / 10), 0.69)
    const top = (s, i) => new V(-20 + s * 2.35, high(i), z + i * 3 - 15)
    const foot = (s, i) => new V(-20 + s * 2.35, 1.98, z + i * 3 - 15)
    for (let s of [-1, 1]) {
      box(-20 + s * 2.35, 1.77, z, 0.43, 0.68, 30, plate)
      for (let i = 0; i < 10; i++) {
        const t = top(s, i),
          b = foot(s, i)
        beam(t, top(s, i + 1), 0.29, 0.29)
        beam(t, b, 0.165, 0.19)
        beam(b, foot(-s, i), 0.18)
        if (i !== 0 && i !== 9)
          beam(i < 5 ? t : b, i < 5 ? foot(s, i + 1) : top(s, i + 1), 0.117)
        if (i >= 2 && i <= 8) beam(t, top(-s, i), 0.16)
        if (i >= 2 && i < 8) beam(t, top(-s, i + 1), 0.083)
        box(t.x, t.y, t.z, 0.39, 0.39, 0.39, plate)
      }
    }
    for (let i = 0; i < 61; i++)
      box(-20, 1.56, z - 15 + 0.5 * i, 4.95, 0.18, 0.29, bark)
    for (const p of [z + 15, z - 15]) box(-20, -1.47, p, 6, 6.1, 2.1, pier)
  }
  // Tall, storm-broken trunks with split crowns and ray-like exposed roots.
  function snag(x, z, r, h, lean) {
    const geom = new T.CylinderGeometry(r * 0.66, r, h, 17, 14)
    const p = geom.attributes.position,
      uv = geom.attributes.uv
    const y = elevation(x, z)
    for (let i = 0; i < p.count; i++) {
      const v = p.getY(i) / h + 0.5,
        a = Math.atan2(p.getZ(i), p.getX(i))
      const k = 1 + 0.56 * Math.exp(-v * 12) + 0.085 * Math.sin(6 * a + v * 5)
      const split = Math.pow(Math.max(0, Math.sin(17 * a + z)), 5)
      p.setXYZ(
        i,
        p.getX(i) * k + v * lean,
        p.getY(i) + v ** 9 * (0.44 * split + 0.093 * Math.sin(8 * a)),
        p.getZ(i) * k,
      )
      uv.setY(i, (v * h) / 1.82)
    }
    geom.computeVertexNormals()
    bake(geom, bark, x, y + h * 0.5 - 0.13, z, 0)
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785 + z
      const root = new T.CylinderGeometry(0.008, 0.11, 0.95, 6)
        .rotateZ(-1.88)
        .translate(0.46, 0, 0)
        .rotateY(a)
      bake(root, bark, x, y + 0.062, z, 1.25)
    }
    barrier(x, z, r * 1.86, r * 1.86, h)
  }
  for (const values of [
    [-3.36, 12, 0.208, 5.77, -0.32],
    [-5.4, 8.5, 0.161, 3.98, -0.21],
    [3.74, 11.1, 0.145, 1.28, -0.04],
    [-9.6, 4, 0.212, 6.8, -0.25],
    [3, -12, 0.27, 2.16, -0.06],
    [13, -7, 0.16, 3.6, 0.1],
    [-6.3, -8, 0.14, 4.3, 0.16],
  ])
    snag(...values)
  const count = 24
  const chips = library.bark_debris_01.scene.children.filter((c) => c.isMesh)
  for (const piece of chips) {
    const o = new T.InstancedMesh(piece.geometry, piece.material, count)
    o.userData.chips=true
    const dummy = new T.Object3D()
    for (let i = 0; i < count; i++) {
      let x = rand() * 29 - 14.5,
        z = rand() * 40 - 20
      if (x > 5 && z > 11) x -= 10
      dummy.position.set(x, elevation(x, z) + 0.008, z)
      const d = 0.06
      dummy.rotation.set(
        Math.atan((elevation(x, z - d) - elevation(x, z + d)) / (2 * d)),
        rand() * 6.28,
        Math.atan((elevation(x + d, z) - elevation(x - d, z)) / (2 * d)),
        'ZXY',
      )
      dummy.scale.setScalar(0.52 + rand() ** 3 * 1.45)
      dummy.updateMatrix()
      o.setMatrixAt(i, dummy.matrix)
    }
    o.receiveShadow = true
    o.userData.decor = true
    scene.add(o)
  }
  for (let i = 0; i < 850; i++) {
    let x = rand() * 36 - 18,
      z = rand() * 46 - 23
    if (z > 11 && x > 5) continue
    const y = elevation(x, z)
    if (i % 3 === 0) {
      const size = 0.017 + rand() ** 3 * 0.149
      const g = new T.IcosahedronGeometry(size)
      g.setIndex(
        Array.from({ length: g.attributes.position.count }, (_, i) => i),
      )
      bake(g.scale(1, 0.59, 1.21).rotateY(rand() * 6), mud, x, y, z, 1.61)
    } else {
      const r = 0.009 + 0.025 * rand() ** 2
      const g = new T.CylinderGeometry(
        r,
        r * 0.62,
        0.21 + rand() ** 3 * 1.97,
        5,
      )
        .rotateX(1.58)
        .rotateY(rand() * 6.28)
      bake(g, bark, x, y + 0.016, z, 1.5)
    }
  }
}
