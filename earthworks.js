import { trenchX, elevation, ruinX } from './valley.js'
import * as T from './assets/three.module.min.js'
import { prop } from './models.js'

export function fieldworks({
  scene,
  bake: place,
  barrier: bound,
  rand,
  surface,
  wood,
}) {
  const bake = (g, m, x, ...args) => place(g, m, trenchX + x, ...args)
  const barrier = (x, ...args) => bound(trenchX + x, ...args)
  const soil = surface('brown_mud_rocks_01', 0xc6b7a3, 0.89),
    plank = surface('rough_wood', 0x9e8f74),
    canvas = surface('denim_fabric_04', 0xc4ad83),
    cord = new T.MeshStandardMaterial({ color: 0x322d27 })
  plank.name = 'wood'
  const turn = Math.PI / 2
  // Distort a rounded sack at its stitched ends and where the fill sags.
  function bag(x, y, z, angle) {
    const g = new T.SphereGeometry(1, 16, 10),
      p = g.attributes.position
    const sq = (t) => Math.sign(t) * Math.pow(Math.abs(t), 0.51)
    for (let i = 0; i < p.count; i++) {
      const u = sq(p.getX(i)),
        v = sq(p.getY(i)),
        w = sq(p.getZ(i))
      const crease =
        Math.cos(15 * u + 3 * w) * 0.029 + 0.017 * Math.sin(20 * w + u)
      p.setXYZ(
        i,
        0.42 * u * (1 + crease),
        0.134 * v * (1 - 0.46 * u ** 8 + crease) - 0.025 * u * u,
        0.235 * w * (1 + crease + 0.064 * Math.cos(4 * v)),
      )
    }
    g.computeVertexNormals()
    bake(
      g.rotateZ(rand() * 0.15 - 0.07).rotateY(angle + 0.18 * rand() - 0.09),
      canvas,
      x,
      y,
      z,
      0.58,
    )
  }
  function log(length, k) {
    const g = new T.CylinderGeometry(0.122, 0.128, length, 15, 16)
    const p = g.attributes.position,
      uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const v = p.getY(i),
        r =
          1 +
          0.05 * Math.sin(13 * uv.getX(i) + 3 * v) +
          0.043 * Math.cos(4 * v + k * 17)
      p.setXYZ(i, r * p.getX(i) + 0.026 * Math.cos(v * 2 + k), v, p.getZ(i) * r)
      uv.setXY(i, uv.getX(i) * 0.67, uv.getY(i) * length * 0.72 + k * 0.27)
    }
    g.computeVertexNormals()
    return g.rotateX(turn).rotateY(0.02 * rand())
  }
  for (const s of [-1, 1]) {
    const bank = new T.PlaneGeometry(1, 1, 26, 82),
      p = bank.attributes.position,
      uv = bank.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const t = uv.getX(i),
        v = uv.getY(i),
        z = 22 - 10.9 * v,
        u = s > 0 ? t : 1 - t,
        x = 1.16 + u * 3.65 + 0.07 * Math.sin(2 * z) + rand() * 0.1,
        profile = Math.min(1, u * 7, (1 - u) * 1.75, v * 11, (1 - v) * 6),
        h =
          profile *
            (1.9 +
              0.23 * Math.sin(z * 1.72 + s) +
              0.21 * Math.sin(z * 3 + u * 6) +
              rand() * 0.24) -
          0.19
      p.setXYZ(i, s * x, h, z)
      uv.setXY(i, x * 0.42 + h * 0.25, z * 0.42)
    }
    bank.computeVertexNormals()
    bake(bank, soil, 0, 0, 0, 0)
    barrier(s * 2.88, 16.9, 3.18, 9.85, 1.53)
    for (let j = 0; j < 3; j++) {
      const z = 13.42 + j * 3.03
      for (let k = 0; k < (j === 1 ? 7 : 5); k++)
        bake(
          log(3.12, k),
          wood,
          s * (1.33 + rand() * 0.06),
          0.1 + k * 0.23,
          z,
          0,
        )
      for (let k = 0; k < 2; k++) {
        const h = 1.22 + rand() * 0.65
        bake(
          new T.CylinderGeometry(0.087, 0.113, h, 12).rotateZ(
            s * (rand() - 0.4) * 0.11,
          ),
          plank,
          s * 1.15,
          h * 0.48,
          z - 1.42 + 1.53 * k,
          1.28,
        )
      }
      if (j !== 1)
        for (let k = 0; k < 3; k++)
          for (let row = 0; row < 3 - k; row++)
            bag(
              s * (1.42 + 0.04 * rand()),
              1.24 + 0.215 * k,
              z - 0.9 + row * 0.79 + 0.39 * k,
              turn,
            )
    }
    for (let z of [14.93, 17.92]) {
      bake(
        new T.BoxGeometry(0.195, 2.7, 0.21).rotateZ(0.025 * s),
        plank,
        s * 1.036,
        1.31,
        z,
        0.94,
      )
      if (s === 1)
        bake(
          new T.BoxGeometry(3.84, 0.22, 0.28).rotateZ(0.022),
          plank,
          0,
          2.53,
          z,
          1.32,
        )
    }
    for (let z of [12, 16, 19]) {
      const path = new T.CatmullRomCurve3([
        new T.Vector3(s * 1, 1.46, z),
        new T.Vector3(s * 0.97, 1.07, z + 1.5),
        new T.Vector3(s * 1.04, 1.56, z + 3.16),
      ])
      bake(new T.TubeGeometry(path, 13, 0.018, 5), cord, 0, 0, 0)
    }
    for (const [x, z, r] of [
      [4.83, 10.56, 0.84],
      [13, 3, 1.14],
      [3, -11, 1],
      [9, -16, 0.69],
      [2.25, 8, 1.09],
    ]) {
      const size = r * (0.84 + rand() * 0.24)
      if (s > 0 && z === 8) continue
      const y = elevation(s * x, z)
      if (r > 1)
        prop(
          scene,
          'tree_stump_01',
          s * x,
          y - 0.062,
          z,
          1.47 * size,
          0.68 * size,
          1.58 * size,
          rand() * 6,
        )
      else
        prop(
          scene,
          'rock_09',
          s * x,
          y - 0.098,
          z,
          size,
          0.55 * size,
          1.64 * size,
          rand() * 6,
        )
      bound(s * x, z, 0.94 * size, 0.92 * size, 0.5 * size)
    }
    const lz = s > 0 ? -9 : 9.33,
      lx = s > 0 ? 10.4 : -7.2
    prop(
      scene,
      'dead_tree_trunk_02',
      lx,
      elevation(lx, lz) - 0.18,
      lz,
      4.68,
      1.06,
      1.08,
      s * 0.13,
    )
    bound(lx, lz, 4.2, 0.7, 0.74)
    for (let i = 0; i < 4; i++)
      bag(ruinX - trenchX + s * (3 + 0.78 * i), 0.105, 5.69, 0.06)
    for (let i = 0; i < 3; i++)
      bag(ruinX - trenchX + s * (3.46 + 0.78 * i), 0.322, 5.69, 0.06)
    bound(ruinX + 4.14 * s, 5.69, 3.18, 0.44, 0.46)
    for (let i = 0; i < 2; i++)
      bake(
        new T.BoxGeometry(0.13, 0.05, 5),
        plank,
        s * 0.32,
        0.017,
        13.7 + 5 * i,
        1.56,
      )
  }
  for (let i = 0; i < 44; i++) {
    const z = 11.42 + i * 0.224
    bake(
      new T.BoxGeometry(1.07 + 0.15 * rand(), 0.073, 0.176 + 0.037 * rand())
        .rotateY(0.09 * rand() - 0.045)
        .rotateZ(0.025 * rand() - 0.013),
      plank,
      0.062 * Math.sin(z * 1.51),
      0.064 + 0.008 * rand(),
      z,
      1.24,
    )
  }
  for (let i = 0; i < 380; i++) {
    const g = new T.IcosahedronGeometry(0.026 + rand() ** 3 * 0.139)
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_, k) => k))
    bake(
      g.scale(1, 0.75, 1.4).rotateY(rand() * 6),
      soil,
      (i % 2 ? 1 : -1) * (0.59 + rand() * 0.75),
      0.01,
      11.67 + 10 * rand(),
      1.42,
    )
  }
}
