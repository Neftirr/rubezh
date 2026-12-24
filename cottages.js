import * as T from './assets/three.module.min.js'

// Painted signs and the old survey in the keeper's house use the actual
// street plan. Each side of the road has its own house number sequence.
export function furnishings(
  houses,
  { bake, plank, rod, pipe, wood, trim, dark, metal, bark },
) {
  const V = T.Vector3,
    PI = Math.PI
  const paper = new T.MeshStandardMaterial({ color: 0xbdb39a, roughness: 0.88 })
  const bottle = new T.MeshStandardMaterial({
    color: 0x364839,
    roughness: 0.21,
    metalness: 0.08,
  })
  const enamel = new T.MeshStandardMaterial({
    color: 0x968673,
    metalness: 0.11,
    roughness: 0.38,
  })
  const cable = new T.MeshStandardMaterial({ color: 0x302a27, roughness: 0.72 })
  const cover = new T.MeshStandardMaterial({ color: 0x663425, roughness: 0.73 })
  const led = new T.MeshBasicMaterial({ color: new T.Color(0.81, 0.125, 0.02) })
  let seed = 501
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function painted(w, h, draw) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const c = canvas.getContext('2d')
    draw(c, w, h)
    for (let i = 0; i < (w * h) / 7; i++) {
      c.fillStyle = rnd() > 0.38 ? '#34271036' : '#efe7dc47'
      c.fillRect(rnd() * w, rnd() * h, rnd() * 4, rnd() * 2.5)
    }
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    return new T.MeshStandardMaterial({ map, roughness: 0.75 })
  }
  const numbers = painted(256, 768, (c, w, h) => {
    c.fillStyle = '#213944'
    c.fillRect(0, 0, w, h)
    c.lineWidth = 5
    c.fillStyle = c.strokeStyle = '#e2dbc8'
    c.textAlign = 'center'
    c.font = 'bold 92px Georgia,serif'
    for (let i = 0; i < 6; i++) {
      c.strokeRect(7, 128 * i + 7, 242, 114)
      c.fillText(String(i + 11), 128, 128 * i + 96)
      for (let x of [22, 234]) c.fillRect(x - 4, 128 * i + 61, 9, 9)
    }
  })
  const map = painted(512, 640, (c, w, h) => {
    c.fillStyle = '#c9be9d'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 24; i++) {
      c.strokeStyle = '#7965494a'
      c.lineWidth = 1.2
      c.beginPath()
      c.moveTo(0, i * 32)
      c.lineTo(w, i * 32)
      c.moveTo(i * 32, 0)
      c.lineTo(i * 32, h)
      c.stroke()
    }
    c.strokeStyle = '#6b6045'
    c.lineWidth = 3
    c.strokeRect(19, 19, w - 38, h - 38)
    c.font = 'bold 20px Georgia,serif'
    c.fillStyle = '#3d3a2a'
    c.fillText('УЧАСТОК   04', 41, 52)
    c.font = '15px Arial'
    c.fillText('М 1 : 500', 389, 51)
    for (let k = 0; k < 2; k++) {
      c.beginPath()
      for (let i = 0; i < 60; i++) {
        const z = i - 32
        c.lineTo(235 + k * 34 + 12 * Math.sin(z * 0.56), 355 + z * 9.72)
      }
      c.stroke()
    }
    for (const [x, z, a, b] of houses) {
      c.fillStyle = '#65583f'
      c.fillRect(
        256 + 12 * (x - a * 0.5),
        355 + z * 9.72 - 4.85 * b,
        12 * a,
        9.7 * b,
      )
      c.strokeStyle = '#393627'
      c.strokeRect(
        251 + 12 * (x - a * 0.5),
        350 + z * 9.72 - 4.85 * b,
        12 * a + 10,
        9.7 * b + 10,
      )
    }
    c.strokeStyle = '#8c3026'
    c.lineWidth = 4
    c.beginPath()
    c.ellipse(246, 269, 29, 25, 0.61, 0, PI * 2)
    c.stroke()
    for (let i of [1, 2, 3]) {
      c.fillStyle = '#473e3238'
      c.fillRect((i * w) / 4 - 2, 0, 2, h)
      c.fillRect(0, (i * h) / 4 - 2, w, 2)
    }
  })
  function label(x, y, z, w, h, sign, m, at = 0, count = 1) {
    const g = new T.PlaneGeometry(w, h)
    g.rotateY((sign * PI) / 2)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++)
      uv.setY(i, (count - 1 - at + uv.getY(i)) / count)
    bake(g, m, x, y, z, 0)
  }
  function jar(x, y, z, h, mat) {
    const line = [
      [0, 0],
      [0.21, 0.002],
      [0.236, 0.05],
      [0.241, 0.6],
      [0.225, 0.693],
      [0.1, 0.81],
      [0.09, 0.92],
      [0.12, 0.96],
      [0.12, 1],
      [0, 1],
    ]
    const geom = new T.LatheGeometry(
      line.map(([u, v]) => new T.Vector2(h * u, h * v)),
      12,
    )
    bake(geom, mat, x, y, z, 0)
    pipe(x, y + h * 0.995, z, h * 0.116, h * 0.054, metal)
  }
  function enamelCup(x, y, z, front) {
    const line = [
      [0.001, 0],
      [0.053, 0],
      [0.057, 0.012],
      [0.057, 0.1],
      [0.061, 0.103],
      [0.061, 0.109],
      [0.054, 0.109],
      [0.053, 0.02],
      [0.001, 0.018],
    ]
    const geom = new T.LatheGeometry(
      line.map((p) => new T.Vector2(...p)),
      16,
    )
    bake(geom, enamel, x, y, z, 0)
    bake(
      new T.TorusGeometry(0.031, 0.006, 6, 12),
      metal,
      x + 0.053 * front,
      y + 0.061,
      z,
      0,
    )
    bake(
      new T.TorusGeometry(0.058, 0.0034, 6, 18).rotateX(PI / 2),
      cable,
      x,
      y + 0.108,
      z,
      0,
    )
  }
  for (let id = 0; id < houses.length; id++) {
    const [x, z, w, d, front] = houses[id]
    const side = x + front * w * 0.5,
      back = x - front * w * 0.5,
      wall = back + 0.143 * front
    const tx = x - front * (w * 0.5 - 0.91)
    const plaqueZ = z + (d > 6 ? -1.31 : 1.31)
    plank(side + 0.136 * front, 1.88, plaqueZ, 0.037, 0.24, 0.48, metal)
    label(
      side + 0.156 * front,
      1.88,
      plaqueZ,
      0.46,
      0.23,
      front,
      numbers,
      id,
      6,
    )
    // Fuse box leads and porcelain cable guides disappear under the joists.
    const wireZ = z + 0.23
    plank(wall, 1.76, wireZ, 0.12, 0.343, 0.215, metal)
    plank(wall + front * 0.067, 1.76, wireZ, 0.034, 0.298, 0.196, dark)
    for (let i = 0; i < 3; i++) {
      const Z = wireZ + (i - 1) * 0.056
      pipe(wall, 2.4, Z, 0.008, 1.08, cable)
      for (let j = 0; j < 3; j++)
        pipe(wall, 2.03 + j * 0.25, Z, 0.016, 0.026, enamel)
      plank(wall + front * 0.09, 1.83, Z, 0.044, 0.067, 0.034, metal)
    }
    // Kindling beside the flue.
    for (let k = 0; k < 4; k++) {
      for (let j = 0; j < 5 - k; j++) {
        const cx = back + front * (0.36 + 0.161 * j + 0.08 * k)
        const cz = z + 2.32 + 0.08 * rnd(),
          y = 0.168 + k * 0.14
        rod(
          new V(cx, y, cz - 0.32),
          new V(cx + 0.013, y + 0.015, cz + 0.38),
          0.072,
          bark,
          0.079,
          10,
        )
        pipe(cx, y, cz - 0.324, 0.062, 0.015, trim, 'z')
      }
    }
    if (id === 0 || id === 4) {
      plank(wall + 0.018 * front, 1.86, z - 1.42, 0.066, 1.17, 0.992, wood)
      label(wall + 0.054 * front, 1.86, z - 1.42, 0.88, 1.1, front, map)
      for (const s of [-1, 1])
        for (const a of [-1, 1])
          pipe(
            wall + 0.061 * front,
            1.86 + s * 0.497,
            z - 1.42 + a * 0.401,
            0.017,
            0.017,
            metal,
            'x',
          )
    } else {
      // Pantry shelves and metal braces with unequal spacings and bottle heights.
      for (let j = 0; j < (id % 3 ? 2 : 1); j++) {
        const y = 1.52 + j * 0.57
        plank(back + 0.27 * front, y, z - 1.45, 0.318, 0.044, 1.81, trim)
        for (const s of [-1, 1])
          rod(
            new V(wall, y - 0.246, z - 1.45 + s * 0.698),
            new V(wall + 0.236 * front, y - 0.031, z - 1.45 + s * 0.698),
            0.019,
            metal,
          )
        for (let i = 0; i < 7; i++) {
          if (rnd() < 0.42) continue
          jar(
            back + front * (0.22 + 0.1 * rnd()),
            y + 0.022,
            z - 1.45 + (i - 3) * 0.233,
            0.19 + rnd() * 0.182,
            rnd() < 0.65 ? bottle : enamel,
          )
        }
      }
    }
    if (id % 3 === 0) {
      // Table radio, ribbed grille, dial, knobs and a telescoping aerial.
      const RX = tx - 0.254 * front,
        RZ = z - 1.55
      plank(RX, 1.047, RZ, 0.181, 0.262, 0.44, wood)
      plank(RX + 0.099 * front, 1.058, RZ, 0.021, 0.217, 0.396, cable)
      for (let i = 0; i < 12; i++)
        plank(
          RX + 0.112 * front,
          1.052,
          RZ - 0.172 + i * 0.018,
          0.01,
          0.183,
          0.007,
          metal,
        )
      for (let s of [-1, 1])
        pipe(
          RX + 0.117 * front,
          1.005,
          RZ + 0.101 + s * 0.039,
          0.029,
          0.031,
          enamel,
          'x',
        )
      plank(RX + 0.112 * front, 1.113, RZ + 0.102, 0.011, 0.029, 0.124, led)
      rod(
        new V(RX, 1.174, RZ + 0.11),
        new V(RX, 1.73, RZ + 0.39),
        0.006,
        metal,
        0.003,
        6,
      )
    } else {
      const x0 = tx - 0.253 * front,
        z0 = z - 0.79
      for (let i = 0; i < 3; i++) {
        const a = i * 0.31 - 0.19
        plank(
          x0,
          0.926 + i * 0.052,
          z0,
          0.226,
          0.046,
          0.31,
          i === 1 ? paper : cover,
          0,
          a,
        )
        plank(
          x0 + 0.004 * front,
          0.926 + i * 0.052,
          z0,
          0.23,
          0.033,
          0.305,
          i === 1 ? dark : paper,
          0,
          a,
        )
      }
    }
    enamelCup(tx + 0.265 * front, 0.91, z - 1.36, front)
    // A small rug at the foot of the table, double woven border.
    if (id === 1 || id === 3 || id === 4) {
      const U = tx + front * 1.69
      plank(U, 0.097, z - 0.85, 1.11, 0.009, 1.86, cover)
      for (const k of [-1, 1]) {
        plank(U + 0.47 * k, 0.103, z - 0.85, 0.031, 0.004, 1.74, trim)
        plank(U, 0.103, z - 0.85 + 0.85 * k, 0.96, 0.004, 0.031, trim)
      }
    }
  }
}
