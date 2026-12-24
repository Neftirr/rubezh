import * as T from './assets/three.module.min.js'
import { library, prop } from './models.js'
const V = T.Vector3,
  up = new V(0, 1, 0)
const line = (bake, mat, a, b, r) => {
  const v = b.clone().sub(a),
    c = a.clone().lerp(b, 0.5)
  bake(
    new T.CylinderGeometry(r, r, v.length(), 9).applyQuaternion(
      new T.Quaternion().setFromUnitVectors(up, v.normalize()),
    ),
    mat,
    c.x,
    c.y,
    c.z,
    1.44,
  )
}
// The two flights have the same continuous ramp for movement and individual
// treads for the visible surface. Side plates close the volume underneath.
export function hallHeight(x, z) {
  return Math.abs(x + 3.03) > 0.97
    ? 0
    : T.MathUtils.clamp((5.5 - Math.abs(z - 13)) * 0.6, 0, 2.4)
}
export function gantry({
  scene,
  bake,
  box,
  block,
  surface,
  rand,
  rust,
  steel,
  pipe,
  slabs,
}) {
  const deck = surface('concrete_wall_004', 0x97918b),
    panels = surface('rusty_painted_metal', 0x695a4c, 0.78, 0.18)
  const timber = surface('rough_wood', 0x867563)
  panels.name = 'scrap'
  timber.name = 'wood'
  const x = -3.03
  box(x, 1.2, 13, 1.94, 2.4, 3, panels, false, 2.2)
  box(x, 2.33, 13, 2.07, 0.14, 3.07, deck)
  for (const s of [-1, 1]) {
    const z = 13 + 5.5 * s
    for (let i = 0; i < 14; i++) {
      const u = (i + 0.5) / 14,
        h = ((i + 1) * 2.4) / 14,
        zz = z - 4 * u * s
      box(x, h * 0.5 - 0.045, zz, 1.88, h - 0.09, 0.288, deck, false, 1.56)
      box(x, h - 0.046, zz, 2.01, 0.092, 0.304, slabs, false, 1.52)
      box(x, h - 0.024, zz + 0.145 * s, 1.96, 0.038, 0.019, rust)
    }
    const a = x + s * 0.97
    // Collision follows the side stringer. The rail itself remains open.
    for (let j = 0; j < 22; j++) {
      const zz = 7.75 + j * 0.5
      block(a, zz, 0.074, hallHeight(x, zz) + 0.08, 0.503)
    }
    for (let j = 0; j < 2; j++) {
      const k = x + (j ? -0.97 : 0.97)
      for (let h of [0.49, 1]) {
        line(
          bake,
          rust,
          new V(k, h + 0.08, z),
          new V(k, h + 2.42, 13 + s * 1.5),
          0.03,
        )
        if (s === 1) pipe(k, h + 2.42, 13, 0.03, 3, rust, 'z')
      }
      for (let i = 0; i < 15; i++) {
        const zz = z - (i * 4 * s) / 14
        pipe(
          k,
          hallHeight(x, zz) + 0.51,
          zz,
          i % 7 === 0 ? 0.033 : 0.014,
          1.08,
          rust,
        )
      }
    }
    for (let i = -4; i <= 4; i++)
      pipe(a, 2.92, 13 + i * 0.31, 0.018, 1.04, rust)
  }
  for (let z of [8.36, 17.65]) {
    box(1.44, 4.2, z, 7.44, 0.22, 0.21, panels)
    for (let h of [4.08, 4.31]) box(1.44, h, z, 7.44, 0.051, 0.37, rust)
  }
  // Abandoned work benches with slatted shelves, braces and loose planks.
  for (const [x, z] of [
    [2.97, 15.17],
    [-12.6, 12.41],
    [6.58, -5.8],
    [-1.85, -13.1],
    [12.15, -13.26],
  ]) {
    for (let a of [-1, 1])
      for (let b of [-1, 1]) {
        pipe(x + a * 0.946, 0.462, z + b * 0.351, 0.027, 0.93, steel)
        pipe(x + a * 0.946, 0.04, z + b * 0.351, 0.055, 0.077, rust)
      }
    for (let h of [0.24, 0.883]) {
      for (let s of [-1, 1]) {
        box(x + s * 0.94, h, z, 0.052, 0.09, 0.75, rust)
        box(x, h, z + s * 0.348, 1.9, 0.09, 0.05, panels)
      }
      for (let i = 0; i < 5; i++)
        box(
          x,
          h + 0.064,
          z - 0.326 + i * 0.163,
          2.06,
          0.049,
          0.156,
          timber,
          false,
          1.1,
        )
    }
    for (let s of [-1, 1])
      line(
        bake,
        rust,
        new V(x + s * 0.94, 0.22, z - 0.35),
        new V(x - s * 0.94, 0.86, z - 0.35),
        0.014,
      )
    for (let i = 0; i < 7; i++)
      bake(
        new T.BoxGeometry(0.4 + rand() * 0.7, 0.026, 0.067).rotateY(
          rand() * 0.23,
        ),
        timber,
        x + 0.105,
        0.984 + i * 0.026,
        z - 0.175,
        1,
      )
    block(x, z, 2.01, 0.98, 0.79)
    prop(
      scene,
      'painted_wooden_chair_01',
      x - 0.49,
      0,
      z + 0.86,
      0.436,
      0.953,
      0.54,
      Math.PI + 0.3,
    )
    block(x - 0.49, z + 0.86, 0.456, 0.95, 0.46)
  }
  for (const z of [12, 4, -7, -19]) {
    for (let i = 0; i < 12; i++) {
      const x = 15.36
      box(x, 0.52, z + i * 0.084, 0.159, 0.59, 0.056, panels)
      if (!i)
        for (let y of [0.29, 0.74]) pipe(x, y, z + 0.45, 0.044, 1.47, rust, 'z')
    }
  }
}
export function railYard({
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
}) {
  const wood = surface('rough_wood', 0x997d5c)
  wood.name = 'wood'
  const tarp = surface('denim_fabric_04', 0x687654)
  const metal = surface('rusty_painted_metal', 0x9a8d7f, 0.63, 0.36)
  metal.name = 'scrap'
  const fence = library.modular_chainlink_fence.scene
  function part(n, x, z) {
    const m = fence.getObjectByName('modular_chainlink_' + n).clone()
    m.position.set(x, 0, z)
    m.traverse((o) => {
      if (o.isMesh) {
        o.userData.prop = 'fence'
        o.userData.surface = 'metal'
        if (o.material.name === 'modular_chainlink_fence_wire') {
          o.userData.decor = true
          o.material.transparent = false
          o.material.alphaTest = 0.42
          o.material.depthWrite = true
        }
      }
    })
    scene.add(m)
  }
  for (const [x, z, count] of [
    [-2.37, 13.32, 3],
    [7.25, 12.2, 2],
    [9.75, -1.7, 2],
    [-7.63, -11, 3],
    [13.2, -17.5, 2],
  ]) {
    for (let i = 0; i <= count; i++) {
      const xx = x - i * 2
      part('fence_post', xx, z)
      if (i < count) {
        part('fence_double', xx, z)
        for (let h of [0.13, 2.39]) pipe(xx - 1, h, z, 0.031, 2, steel, 'x')
        if (i !== 0 || x > 0) {
          const g = new T.PlaneGeometry(1.92, 1.72, 26, 18)
          const p = g.attributes.position
          for (let k = 0; k < p.count; k++) {
            let u = p.getX(k),
              v = p.getY(k)
            p.setXYZ(
              k,
              u,
              v - 0.17 * (1 - u * u) + 0.033 * Math.sin(16 * u),
              0.068 +
                0.038 * Math.cos(21 * u + v) +
                0.15 * (1 - u * u) * (0.9 - v),
            )
          }
          g.computeVertexNormals()
          tarp.side = T.DoubleSide
          bake(g, tarp, xx - 1, 1.41, z, 1.83)
          bounds.push(
            new T.Box3(
              new V(xx - 2, 0.35, z - 0.075),
              new V(xx, 2.29, z + 0.075),
            ),
          )
        }
      }
    }
    // The chain link lets shots through. Only the fabric blocks sight.
    bounds.push(
      new T.Box3(
        new V(x - count * 2 - 0.08, 0, z - 0.075),
        new V(x + 0.08, 0.28, z + 0.075),
      ),
    )
  }
  for (let [x, z] of [
    [-5.3, 11.93],
    [5.87, 8.29],
    [-9, -4.62],
    [8.16, -12.1],
  ]) {
    for (let s of [-1, 1]) {
      for (let i of [-1, 1]) {
        pipe(x + s * 1.85, 2.24, z + i * 0.85, 0.052, 4.48, metal)
        pipe(x + s * 1.85, 0.068, z + i * 0.85, 0.116, 0.135, rust)
        for (let j = 1; j < 5; j++)
          pipe(x + s * 1.85, j * 0.85, z + i * 0.85, 0.074, 0.09, rust)
      }
      for (let h of [0.22, 2.8, 3.26, 4])
        pipe(x, h, z + s * 0.85, 0.041, 3.81, metal, 'x')
      line(
        bake,
        rust,
        new V(x + s * 1.85, 0.07, z - 0.86),
        new V(x - s * 1.85, 2.76, z - 0.86),
        0.033,
      )
      for (let h of [0.22, 2.8, 4])
        pipe(x + s * 1.85, h, z, 0.043, 1.85, rust, 'z')
    }
    for (let i = 0; i < 7; i++)
      box(x, 2.88, z - 0.735 + 0.244 * i, 4.16, 0.065, 0.222, wood, false, 1.56)
    for (let y = 0.32; y < 2.8; y += 0.31)
      pipe(x - 1.833, y, z, 0.027, 1.7, metal, 'z')
    wire(x - 1.83, 4, z + 0.81, x + 1.86, 3.85, z + 0.81, 1.39)
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const xx = x + a * 1.85,
          zz = z + b * 0.85
        bounds.push(
          new T.Box3(
            new V(xx - 0.09, 0, zz - 0.09),
            new V(xx + 0.09, 4.3, zz + 0.09),
          ),
        )
      }
  }
  // Discarded timber pallets lying flat in the yard.
  for (const [x, z] of [
    [-1.77, 16.2],
    [3.58, 4.2],
    [-6.3, 5.58],
    [-4.7, -12.27],
    [11.3, -4.48],
  ]) {
    for (let i = -1; i < 2; i++)
      box(x + 0.55 * i, 0.05, z, 0.089, 0.092, 1.12, wood, false, 1.12)
    for (let i = 0; i < 8; i++) {
      if (i === 2 && x > 0) continue
      bake(
        new T.BoxGeometry(1.33, 0.047, 0.107).rotateY(0.021 * rand()),
        wood,
        x,
        0.113,
        z - 0.52 + 0.145 * i,
        1.1,
      )
    }
  }
}
