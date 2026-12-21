import * as T from './assets/three.module.min.js'
import { paint, tex } from './world.js'
const V = T.Vector3
const grain = tex('fabric_leather_02', true)
const shell = new T.MeshStandardMaterial({
  color: 0x383531,
  map: tex('fabric_leather_01'),
  roughness: 0.71,
  normalMap: grain,
  normalScale: new T.Vector2(0.75, 0.75),
})
const cord = new T.MeshStandardMaterial({ color: 0x474846, roughness: 0.84 })
const skin = new T.MeshStandardMaterial({
  color: 0x37332d,
  map: tex('fabric_leather_02'),
  roughness: 0.61,
  normalMap: grain,
  normalScale: new T.Vector2(1.34, 1.34),
})
const thread = paint(
  (c, w, h) => {
    c.fillStyle = '#212424'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 256; i++) {
      c.fillStyle = i % 2 ? '#101316' : '#414443'
      c.fillRect(i * 4, 0, 2, h)
    }
    for (let y of [6, h - 9]) {
      c.fillStyle = '#080b0f'
      c.fillRect(0, y - 3, w, 8)
      c.fillStyle = '#766e5a'
      for (let x = 0; x < w; x += 14) c.fillRect(x, y, 10, 2.4)
    }
    c.fillStyle = '#121519'
    c.fillRect(112, 16, 185, 96)
    c.fillStyle = '#656456'
    c.font = 'bold 54px monospace'
    c.translate(202, 64)
    c.rotate(Math.PI)
    c.fillText('S / 4', -79, 17)
  },
  1024,
  128,
)
const strap = new T.MeshStandardMaterial({
  map: thread,
  normalMap: tex('denim_fabric_04', true),
  roughness: 0.81,
})
// The dorsal patches follow the metacarpals. They never flex like the
// moving finger segments underneath them.
export function protection(hand, side, mesh) {
  mesh.material = skin
  const panel = new T.Group()
  hand.add(panel)
  function pad(x, y, z, a, b, c, material) {
    const o = new T.Mesh(new T.SphereGeometry(1, 18, 12), material)
    o.position.set(side * x, y, z)
    o.scale.set(a, b, c)
    panel.add(o)
    return o
  }
  pad(0.021, -0.005, 0.047, 0.015, 0.037, 0.044, shell).rotation.y =
    -side * 0.19
  for (let i = 0; i < 4; i++) {
    const y = 0.0205 - i * 0.018
    pad(
      0.024 + i * 0.001,
      y,
      0.0005 + 0.001 * i * i,
      0.012,
      0.0108,
      0.018,
      shell,
    )
    pad(0.032, y, 0.001 + 0.001 * i * i, 0.005, 0.008, 0.013, skin)
  }
  for (let s of [-1, 1]) {
    const v = [
      new V(side * 0.026, 0.026 * s, 0.009),
      new V(side * 0.033, 0.022 * s, 0.039),
      new V(side * 0.034, 0.016 * s, 0.061),
      new V(side * 0.025, 0.011 * s, 0.076),
    ]
    const seam = new T.Mesh(
      new T.TubeGeometry(new T.CatmullRomCurve3(v), 18, 0.00079, 5),
      cord,
    )
    panel.add(seam)
  }
}
// A soft cuff with two rows of stitching. Its length stays constant while
// the forearm reaches down for a magazine.
export function sleeve(parent, wrist, elbow, side, coat) {
  const geo = new T.BufferGeometry(),
    N = 40,
    R = 72,
    uv = [],
    indices = []
  const verts = new Float32Array((R + 1) * (N + 1) * 3)
  const colors = [],
    rings = []
  for (let i = 0; i <= R; i++) {
    const band = i >= 6 && i <= 13
    const t = i / R
    for (let j = 0; j <= N; j++) {
      const a = (j * 2 * Math.PI) / N
      const fold =
        0.0033 *
          Math.cos(
            82 * t +
              1.6 * Math.sin(a * 7 + t * 23) +
              Math.sin(3 * a + 0.76) +
              1.4 * Math.cos(a + t * 16),
          ) +
        0.0023 * Math.sin(148 * t - 3 * a + 1.21 * Math.sin(a * 5 + t * 27)) +
        0.0023 * Math.sin(7 * a - 4 * t)
      const size =
        [
          0.023, 0.026, 0.027, 0.028, 0.027, 0.027, 0.03, 0.031, 0.031, 0.031,
          0.031, 0.031, 0.031, 0.031, 0.029, 0.03, 0.042, 0.044, 0.043, 0.039,
        ][i] ?? 0.039 + 0.031 * t + fold * 1.25
      const shade =
        i < 2
          ? 0.53
          : i === 5 || i === 14 || i === 15
            ? 0.35
            : i >= 16
              ? 0.83 + fold * 23
              : 1
      colors.push(shade, shade, shade)
      rings.push([
        size * Math.sin(a) * (i < 16 ? 1.08 : 1),
        size * Math.cos(a) * (i < 16 ? 0.85 : 1),
      ])
      uv.push(
        band ? j / N + (side === 1 ? 0.06 : -0.04) : (j / N) * 2,
        band ? (i - 6) / 7 : t * 2.7,
      )
      const k = i * (N + 1) + j
      if (i * j) indices.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1)
    }
  }
  geo.setIndex(indices)
  geo.setAttribute(
    'position',
    new T.BufferAttribute(verts, 3).setUsage(T.DynamicDrawUsage),
  )
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  for (const [a, b, m] of [
    [0, 6, 0],
    [6, 13, 1],
    [13, 16, 0],
    [16, R, 2],
  ])
    geo.addGroup(a * N * 6, (b - a) * N * 6, m)
  const materials = [shell, strap, coat].map((m) => {
    const mat = m.clone()
    mat.vertexColors = true
    return mat
  })
  const o = new T.Mesh(geo, materials)
  o.frustumCulled = false
  parent.add(o)
  const end = new V(),
    start = new V(),
    forward = new V(),
    right = new V(),
    up = new V(),
    p = new V(),
    pole = new V(0, 1, 0)
  return () => {
    start.copy(parent.worldToLocal(wrist.getWorldPosition(p)))
    end.set(elbow.x * 0.96, elbow.y - 0.105, 0.04)
    parent.worldToLocal(end)
    forward.subVectors(end, start)
    const length = forward.length()
    forward.normalize()
    if (Math.abs(forward.y) > 0.97) pole.set(0, 0, 1)
    else pole.set(0, 1, 0)
    right.crossVectors(pole, forward).normalize()
    up.crossVectors(forward, right)
    for (let i = 0; i <= R; i++) {
      const u =
        i < 16
          ? (i * 3.35 - 19) * 0.001
          : 0.0346 + ((length - 0.0346) * (i - 16)) / (R - 16)
      const curve = 0.014 * Math.sin((Math.PI * u) / length)
      for (let j = 0; j <= N; j++) {
        const k = i * (N + 1) + j,
          [dy, dx] = rings[k]
        p.copy(start)
          .addScaledVector(forward, u)
          .addScaledVector(up, dy - curve)
          .addScaledVector(right, dx - side * curve * 0.58)
        p.toArray(verts, k * 3)
      }
    }
    geo.attributes.position.needsUpdate = true
    geo.computeVertexNormals()
  }
}
