// Branch atlas and folded boughs adapted from the supplied minus-34.html.
// The canopy uses instanced groups; only the physical trunks block movement.
import * as THREE from './assets/three.module.min.js'
export function conifers(scene) {
  let seed = 277390421
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const between = (lo, hi) => lo + (hi - lo) * rand(),
    int = (n) => (rand() * n) | 0
  const tau = Math.PI * 2,
    sin2 = Math.sin,
    cos2 = Math.cos
  function sheet(w2, h2) {
    const canvas = document.createElement('canvas')
    canvas.width = w2
    canvas.height = h2
    return canvas.getContext('2d')
  }
  function ink(q, r, g, b) {
    q.fillStyle = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'
  }
  function oval(q, x, y, w2, h2, ang = 0) {
    q.beginPath()
    q.ellipse(x, y, w2, h2, ang, 0, tau)
    q.fill()
  }
  function stroke(q, x, y, u2, v, r, c) {
    q.strokeStyle = c
    q.lineWidth = r
    q.beginPath()
    q.moveTo(x, y)
    q.lineTo(u2, v)
    q.stroke()
  }
  const needles = sheet(1024, 1024)
  function paintBough(q, variant) {
    const ridge = (u2) =>
      102 + 6 * cos2(u2 * 8 + variant) - 15 * sin2(u2 * Math.PI) + 26 * u2 * u2
    q.save()
    q.beginPath()
    q.rect(5, 5, 502, 246)
    q.clip()
    q.lineCap = 'round'
    const leaf = (x, y, r, d, tint) => {
      const dx = r * cos2(d),
        dy = r * sin2(d)
      stroke(q, x, y, x + dx, y + dy, 1.8, '#302f23')
      let v = between(0.65, 1.32) * tint
      for (let side of [-1, 1]) {
        q.beginPath()
        for (let j = 0; j < 20; j++) {
          const a = j / 20,
            b = d + side * between(0.3, 1.42),
            l = between(4, 17) * (1 - 0.28 * a)
          q.moveTo(x + a * dx, y + a * dy)
          q.lineTo(x + a * dx + cos2(b) * l, y + a * dy + sin2(b) * l)
        }
        ink(q, v * 49, v * 64, v * 51)
        q.strokeStyle = q.fillStyle
        q.lineWidth = between(0.85, 2.1)
        q.stroke()
        v *= 1.14
      }
    }
    for (let i = 0; i < 45; i++) {
      const u2 = i / 45,
        x = u2 * 446 + 5,
        y = ridge(u2)
      stroke(
        q,
        x - 2,
        y,
        x + 13,
        ridge(u2 + 0.022),
        12 * (1 - u2) + 2,
        '#48382e',
      )
    }
    const clumps = []
    for (let i = 0; i < 36; i++) {
      const u2 = i / 38,
        x = u2 * 446 + 4,
        y = ridge(u2)
      const len =
        (0.72 + 0.35 * sin2(Math.PI * u2)) *
        between(45, 133) *
        (1 - 0.59 * u2 * u2)
      const a = between(0.54, 1.72),
        dx = cos2(a) * len,
        dy = sin2(a) * len
      stroke(q, x, y, x + dx, y + dy, 2.5, '#3b3426')
      for (let k = 0; k < 11; k++) {
        const f = k / 11,
          ang = a + ((k % 2) * 2 - 1) * between(0.4, 1.3)
        leaf(
          x + dx * f,
          y + dy * f,
          between(15, 42) * (1 - 0.44 * f),
          ang,
          between(0.7, 1.1),
        )
      }
      leaf(x + dx, y + dy, between(13, 25), a - 0.23, 1.1)
      const amount = variant < 6 ? 1 : 0.6
      if (rand() < 0.77 * amount)
        clumps.push([
          x + dx * 0.42,
          y + dy * 0.42,
          len * 0.21 * amount,
          a - 0.33,
        ])
    }
    for (let i = 0; i < 92; i++) {
      const u2 = i / 92
      leaf(8 + u2 * 454, ridge(u2), between(18, 55), between(-1.6, 0.25), 1.1)
    }
    function snow(x, y, r, angle) {
      const size = r * between(0.89, 1.34)
      const brightness = between(0.9, 1.07)
      for (let j = 0; j < 12; j++) {
        const f = 1 - j / 12,
          g = 1 - f
        const c = brightness * (125 + g * 121 + between(-6, 7))
        ink(q, c * 0.97, c * 0.995, c * 1.04)
        oval(
          q,
          x + between(-3, 3),
          y + (f - 0.5) * size * 0.88,
          Math.max(2, size * (1.12 - 0.4 * g * g) + between(-2, 3)),
          size * between(0.42, 0.64) * (1 - 0.52 * g),
          angle,
        )
      }
    }
    for (const c of clumps) snow(...c)
    const weight = [1, 0.98, 0.62, 0.75, 1.1, 0.86, 0.27, 0.39][variant]
    for (let i = 0; i < 37; i++) {
      const u2 = i / 37,
        x = u2 * 459 + 6
      const r = between(24, 49) * weight * (1 - 0.53 * u2 * u2)
      if (weight > 0.5 || rand() < 0.57)
        snow(
          x,
          ridge(u2) - r * 0.67 + between(-8, 7),
          r,
          between(-0.31, 0.43) + u2 * 0.16,
        )
    }
    for (let j = 0; j < 280; j++) {
      const x = between(20, 467),
        y = ridge(x / 465) + between(-12, 64)
      const b = between(130, 234)
      ink(q, b, b, b + 4)
      oval(q, x, y, between(0.6, 2.6), between(0.5, 1.9))
    }
    q.restore()
  }
  for (let i = 0; i < 8; i++) {
    needles.save()
    needles.translate((i % 2) * 512, (i >> 1) * 256)
    paintBough(needles, i)
    needles.restore()
  }
  function batch() {
    const points = [],
      normals = [],
      uvs = [],
      shades = [],
      indices = []
    return {
      point(x, y, z, nx, ny, nz, u2, v, shade) {
        points.push(x, y, z)
        normals.push(nx, ny, nz)
        uvs.push(u2, v)
        shades.push(shade)
        return shades.length - 1
      },
      quad(a, b, c, d) {
        indices.push(a, b, d, b, c, d)
      },
      get length() {
        return shades.length
      },
      geometry() {
        const g = new THREE.BufferGeometry()
        function attr(name, ar, n) {
          g.setAttribute(name, new THREE.Float32BufferAttribute(ar, n))
        }
        attr('position', points, 3)
        attr('normal', normals, 3)
        attr('uv', uvs, 2)
        attr('shade', shades, 1)
        g.setIndex(indices)
        return g
      },
    }
  }
  function fir(g, base, theta, l, tip, b, shade) {
    const dx = cos2(theta),
      dz = sin2(theta),
      tilt2 = between(0.64, 1.11)
    const bend = between(-0.14, 0.14),
      sliceY = (b >> 1) * 0.25,
      sliceX = (b % 2) * 0.5
    for (const side of [-1, 1]) {
      const start = g.length
      for (const u2 of [0, 0.5, 1]) {
        const mid = l * (u2 * 0.88 + u2 * u2 * 0.12)
        const x = base.x + mid * dx - bend * mid * u2 * dz,
          z = base.z + mid * dz + bend * mid * u2 * dx
        const y =
          base.y + l * (tip * u2 - 0.18 * u2 * u2 + 0.035 * sin2(Math.PI * u2))
        const reach = l * (0.34 + 0.2 * sin2(Math.PI * u2))
        const nx = 0.43 * dx - 0.6 * side * dz,
          nz = 0.43 * dz + 0.6 * side * dx
        for (let v = 0; v <= 1; v++) {
          const cross = (v - 0.3) * reach,
            sideDist = side * cross * sin2(tilt2)
          g.point(
            x - dz * sideDist,
            y - cross * cos2(tilt2),
            z + dx * sideDist,
            nx,
            0.72 - 0.48 * v,
            nz,
            sliceX + 0.5 * u2,
            sliceY + 0.25 * v,
            shade * (u2 < 0.1 ? 0.35 : 1) * (1 - v * 0.44),
          )
        }
      }
      g.quad(start, start + 2, start + 3, start + 1)
      g.quad(start + 2, start + 4, start + 5, start + 3)
    }
  }
  const V2 = (x, y, z) => new THREE.Vector3(x, y, z)

  const foliage = new THREE.CanvasTexture(needles.canvas)
  foliage.colorSpace = THREE.SRGBColorSpace
  foliage.flipY = false
  foliage.anisotropy = 4
  const leaves = new THREE.MeshStandardMaterial({
    map: foliage,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.92,
    vertexColors: true,
  })
  const groups = Array.from({ length: 10 }, (_, i) => ({
    items: [],
    pine: i > 4,
    far: i === 4 || i === 9,
  }))
  function add(x, z, h, lean, near, y = 0) {
    if (h < 5 && !near) return
    const pine = h > 5 && rand() < 0.48
    const type = (pine ? 5 : 0) + (near ? int(4) : 4)
    const yaw = rand() * tau
    const width = between(0.76, 1.26) * Math.min(1, h / 6.54)
    const mat = new THREE.Matrix4()
      .makeRotationY(yaw)
      .scale(new THREE.Vector3(width, h / 14, width))
    mat.elements[4] = lean / 14
    mat.setPosition(x, y, z)
    groups[type].items.push(mat)
  }
  function finish() {
    for (const { items, pine, far } of groups) {
      if (!items.length) continue
      const g = batch()
      const start = pine ? between(4.5, 7.3) : between(1.48, 2.4)
      const span = between(1.68, 2.46)
      let a = rand() * tau
      for (let y = start; y < 14; y += far ? 1.29 : between(0.48, 0.79)) {
        let frac = (14 - y) / (14 - start)
        const length = span * Math.pow(frac, 0.63)
        a += between(0.4, 1.22)
        const count = far ? 4 : 6 + int(3)
        for (let j = 0; j < count; j++) {
          const angle = a + (tau * j) / count + between(-0.27, 0.27)
          const len = length * between(0.7, 1.19)
          const origin = V2(0, y + between(-0.18, 0.18), 0)
          fir(
            g,
            origin,
            angle,
            len,
            between(-0.12, 0.18) + 0.21 * (1 - frac),
            int(8),
            between(0.48, 1),
          )
          if (!far && j % 2 === 0 && frac > 0.36) {
            origin.add(
              V2(
                len * 0.35 * Math.cos(angle),
                0.05,
                len * 0.35 * Math.sin(angle),
              ),
            )
            fir(
              g,
              origin,
              angle + between(-1, 1),
              len * 0.63,
              -0.04,
              6 + int(2),
              0.66,
            )
          }
        }
      }
      const geo = g.geometry()
      const colors = []
      for (const s of geo.attributes.shade.array)
        colors.push(s * 0.88, s * 0.96, s)
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      const mesh = new THREE.InstancedMesh(geo, leaves, items.length)
      items.forEach((v, i) => mesh.setMatrixAt(i, v))
      mesh.castShadow = !far
      mesh.receiveShadow = true
      mesh.userData.decor = true
      scene.add(mesh)
    }
  }
  return { add, finish }
}
