import * as T from './assets/three.module.min.js'
import { elevation } from './valley.js'
const V = T.Vector3,
  tau = Math.PI * 2
// A separate source of variation keeps landscape detail independent of
// the shared positions of solid trunks and the navigation grid.
export function windfall(scene, surface, compact) {
  let seed = 17641
  const rnd = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  const bark = surface('pine_bark', 0xb6a086, 0.81)
  const p = [],
    uv = [],
    colors = [],
    idx = []
  const unit = new V(0, 1, 0),
    east = new V(1, 0, 0)
  const at = (x, z, h) => new V(x, elevation(x, z) + h, z)
  // Sweep tapered sections between the knots. The texture follows the
  // length of the wood, including the split-off ends of fallen trees.
  function limb(points, r0, r1, sides = 5, shade = 1, split = false) {
    const axis = points.at(-1).clone().sub(points[0]).normalize()
    const left = new V()
      .crossVectors(axis, Math.abs(axis.y) > 0.96 ? east : unit)
      .normalize()
    const up = new V().crossVectors(axis, left)
    const start = rnd(),
      hue = rnd() * 0.29 + 0.71,
      phase = rnd() * tau
    let length = 0
    for (let j = 0; j < points.length; j++) {
      const q = points[j],
        a = j / (points.length - 1)
      if (j) length += q.distanceTo(points[j - 1])
      const r = T.MathUtils.lerp(r0, r1, a)
      const center = p.length / 3
      for (let i = 0; i <= sides; i++) {
        const angle = (i * tau) / sides
        const k =
          r *
          (1 +
            0.11 * Math.sin(5 * angle + 0.48 * j + phase) +
            0.065 * Math.cos(3 * angle - phase))
        const A = Math.cos(angle) * k,
          B = Math.sin(angle) * k
        const cut =
          split && a === 1
            ? r0 * (1.8 * Math.max(0, Math.sin(7 * angle + phase)) ** 3 - 0.28)
            : 0
        p.push(
          q.x + left.x * A + up.x * B + axis.x * cut,
          q.y + left.y * A + up.y * B + axis.y * cut,
          q.z + left.z * A + up.z * B + axis.z * cut,
        )
        const c =
          hue * shade * (0.75 + 0.25 * Math.abs(Math.sin(angle * 4 + phase)))
        colors.push(c, c * 0.96, c * 0.92)
        uv.push(
          start + (i / sides) * Math.min(1, Math.max(0.14, r0 * 4)),
          start + (length + cut) * 0.69,
        )
        if (i < sides && j) {
          const x = center + i - sides - 1,
            y = center + i
          idx.push(x, x + 1, y, y, x + 1, y + 1)
        }
      }
      if (split && a === 1) {
        for (let i = 1; i < sides - 1; i++)
          idx.push(center, center + i, center + i + 1)
      }
    }
  }
  function fork(base, angle, len, r, slope) {
    const dx = Math.cos(angle) * len,
      dz = Math.sin(angle) * len
    const middle = base
      .clone()
      .add(
        new V(
          dx * 0.49 - dz * 0.086,
          slope * 0.59 + len * 0.12,
          dz * 0.49 + dx * 0.086,
        ),
      )
    const end = base.clone().add(new V(dx, slope, dz))
    limb([base, middle, end], r, 0.003, len > 0.62 ? 5 : 3, 0.79)
    if (len < 0.57) return
    for (let s of [-1, 1]) {
      const stem = middle.clone().lerp(end, rnd() * 0.59)
      const v = new V(
        dx * 0.34 + dz * s * 0.23,
        len * (rnd() - 0.55) * 0.76,
        dz * 0.34 - dx * s * 0.23,
      )
      limb([stem, stem.clone().add(v)], r * 0.32, 0.0016, 3, 0.65)
    }
  }
  function standing(x, z, r, h, lean, leanZ) {
    const bottom = elevation(x, z) - 0.14
    for (let j = 0; j < (h < 4 ? 3 : 7); j++) {
      const y = 0.53 + (Math.min(h, 8) - 0.65) * rnd(),
        t = y / h
      const root = new V(
        x + lean * t + 0.06 * Math.sin(t * 11),
        bottom + y,
        z + leanZ * t + 0.044 * Math.sin(t * 13),
      )
      const length = r + 0.19 + rnd() ** 1.8 * 1.72
      fork(
        root,
        rnd() * tau,
        length,
        0.018 + rnd() * 0.041,
        length * (rnd() - 0.62) * 0.81,
      )
    }
    for (let j = 0; j < 5; j++) {
      const a = ((j + rnd() * 0.7) * tau) / 5,
        d = 0.29 + rnd() ** 2 * 0.83
      const dx = Math.cos(a) * d,
        dz = Math.sin(a) * d
      const t0 = at(x, z, r * 1.96)
      const t1 = at(x + dx * 0.34, z + dz * 0.34, 0.1)
      const t2 = at(
        x + dx * 0.76 + dz * 0.135,
        z + dz * 0.76 - dx * 0.135,
        0.031,
      )
      const t3 = at(x + dx, z + dz, -0.028)
      limb([t0, t1, t2, t3], r * 0.72, 0.012, 5, 0.75)
    }
  }
  function fallen(x, z, endX, endZ, r) {
    const len = Math.hypot(endX - x, endZ - z)
    const n = Math.max(Math.ceil(len / 0.58), 5),
      points = []
    for (let i = 0; i <= n; i++) {
      const k = i / n
      points.push(
        at(
          x + (endX - x) * k + 0.045 * Math.sin(k * 8),
          z + (endZ - z) * k + 0.025 * Math.cos(k * 10),
          r * (0.73 - 0.26 * k),
        ),
      )
    }
    limb(points, r, r * 0.65, 10, 1.08, true)
    const angle = Math.atan2(endZ - z, endX - x)
    for (let j = 1; j < n; j++) {
      const sign = j % 2 ? 1 : -1
      const branch = angle + sign * (0.39 + rnd() * 1.35)
      fork(
        points[j],
        branch,
        0.17 + rnd() ** 1.4 * 0.94,
        r * (0.14 + 0.27 * rnd()),
        rnd() ** 2 * 0.49,
      )
    }
  }
  function litter() {
    // Individual curved stems with a faded tip. Group into radial tussocks
    // so the spaces between patches and the muddy track remain legible.
    const v = [],
      c = [],
      i = [],
      tint = new T.Color()
    for (let j = 0; j < (compact ? 260 : 460); j++) {
      const x = rnd() * 31 - 15.5,
        z = rnd() * 43 - 21.5
      if ((x > 2.65 && x < 10.75 && Math.abs(z) < 5.7) || (x > 5 && z > 11))
        continue
      if (Math.abs(x) < 0.79 + Math.sin(z * 1.14) * 0.36 && rnd() < 0.86)
        continue
      const m = 0.12 + rnd() ** 2 * 0.31,
        direction = rnd() * tau
      tint.set([0x8c7953, 0x6a5939, 0x867659, 0x988264, 0x655b46][j % 5])
      for (let k = 0; k < 19; k++) {
        const a = rnd() * tau,
          dx = Math.sin(a),
          dz = Math.cos(a)
        const ax = x + dx * rnd() * 0.29,
          az = z + dz * rnd() * 0.28
        const foot = elevation(ax, az) - 0.036
        const w = 0.004 + 0.012 * rnd(),
          height = m * (0.32 + rnd() * 0.83)
        const bend = 0.3 + rnd() * 0.87,
          q = v.length / 3
        v.push(ax + dz * w, foot, az - dx * w, ax - dz * w, foot, az + dx * w)
        const tx = ax + dx * height * bend * 0.31,
          tz = az + dz * height * bend * 0.31
        v.push(
          tx + dz * w * 0.67,
          foot + height * 0.64,
          tz - dx * w * 0.67,
          tx - dz * w * 0.67,
          foot + height * 0.64,
          tz + dx * w * 0.67,
        )
        v.push(
          ax + dx * height * bend + 0.09 * Math.sin(direction),
          foot + height,
          az + dz * height * bend + 0.07 * Math.cos(direction),
        )
        i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3, q + 2, q + 3, q + 4)
        for (const light of [0.26, 0.24, 0.63, 0.61, 1.28])
          c.push(light * tint.r, light * tint.g, light * tint.b)
      }
    }
    const g = new T.BufferGeometry()
    g.setIndex(i)
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3))
    g.computeVertexNormals()
    const mat = new T.MeshLambertMaterial({
      side: T.DoubleSide,
      vertexColors: true,
    })
    const mesh = new T.Mesh(g, mat)
    mesh.receiveShadow = true
    mesh.userData.decor = true
    scene.add(mesh)
  }
  function finish() {
    for (const log of [
      [-4.16, 15.77, -0.94, 15.11, 0.17],
      [1.26, 14.4, 4.52, 12.05, 0.126],
      [-1.53, 16.51, -3.3, 18.48, 0.112],
      [-1.4, 8, -4.7, 6.1, 0.138],
      [1.18, 7.23, 1.78, 10.03, 0.095],
      [2.12, 16.38, 4.41, 16.11, 0.135],
      [-8.52, -10.07, -5.1, -13.02, 0.16],
      [-13.65, 7.1, -9.6, 6.42, 0.145],
      [11, -13, 13.3, -17.2, 0.117],
      [5.26, -9.3, 0.8, -7.2, 0.162],
      [-5.74, -1.45, -6.29, -4.76, 0.132],
      [-13.61, 18.7, -9.24, 16.55, 0.137],
    ])
      fallen(...log)
    for (let k = 0; k < 97; k++) {
      const x = rnd() * 33 - 16,
        z = rnd() * 46 - 23
      if (x > 2 && z > -6) continue
      const a = rnd() * tau,
        l = 0.5 + 1.23 * rnd()
      fork(at(x, z, 0.024), a, l, 0.021 + rnd() * 0.036, 0.069 * rnd())
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    bark.vertexColors = true
    const wood = new T.Mesh(g, bark)
    wood.castShadow = wood.receiveShadow = true
    wood.userData.surface = 'wood'
    scene.add(wood)
    litter()
  }
  return { standing, finish }
}
