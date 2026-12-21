import * as T from './assets/three.module.min.js'
import { paint, glow } from './world.js'
import { noise } from './audio.js'
const V = T.Vector3,
  rand = Math.random
// Different fractures for porous surfaces, wood grain and dented sheet metal.
function crater(kind) {
  return paint((c) => {
    c.translate(128, 128)
    const metal = kind === 'metal',
      wood = kind === 'wood'
    const radii = Array.from({ length: 47 }, () => 0.62 + rand() * 0.46)
    const fracture = rand() * Math.PI * 2
    function ring(r, color, y = 0) {
      c.beginPath()
      radii.forEach((v, i) => {
        const a = (2 * Math.PI * i) / radii.length
        const chip =
          !metal && r > 50
            ? 1 + 0.33 * Math.cos(a - fracture) + 0.13 * Math.sin(3 * a)
            : 1
        c.lineTo(
          Math.cos(a) * r * v * chip * (wood ? 0.64 : 1),
          Math.sin(a) * r * v * chip + y,
        )
      })
      c.closePath()
      c.fillStyle = color
      c.fill()
    }
    const shade = c.createRadialGradient(0, 0, 9, 0, 0, 110)
    shade.addColorStop(0, '#100d0ae8')
    shade.addColorStop(0.64, '#211d1933')
    shade.addColorStop(1, '#28222400')
    c.fillStyle = shade
    c.fillRect(-120, -120, 240, 240)
    if (!metal)
      for (let i = 0; i < 11; i++) {
        c.save()
        c.rotate(wood ? (i % 2) * Math.PI + rand() * 0.18 : rand() * 6.28)
        c.strokeStyle = '#171612b0'
        c.lineWidth = 1 + rand() * 2
        c.beginPath()
        c.moveTo(0, 0)
        let x = 0
        for (let j = 1; j < 5; j++)
          c.lineTo(
            (x += (rand() - 0.5) * (wood ? 8 : 27)),
            j * (12 + rand() * 15),
          )
        c.stroke()
        c.restore()
      }
    ring(64, metal ? '#4c4540' : wood ? '#c19871' : '#a69d91c4', 5)
    ring(58, metal ? '#aab0b1' : wood ? '#95603c' : '#736f69', -3)
    for (let i = 0; i < 440; i++) {
      let a = rand() * 6.28,
        r = rand() ** 2 * 88 + 18
      c.fillStyle = rand() < 0.49 ? '#e4d8c477' : '#1c181466'
      c.fillRect(Math.cos(a) * r, Math.sin(a) * r, rand() * 6, rand() * 5)
    }
    ring(47, '#38322d', -3)
    ring(37, '#171510')
    ring(28, '#060605')
  }, 256)
}
// The scenery is static. Reuse local bounds for repeated props and reject
// groups of adjacent triangles before testing the actual visible faces.
function sceneryTrace(meshes) {
  const regions = new Map(),
    large = [],
    small = []
  const a = new V(),
    b = new V(),
    c = new V(),
    hit = new V(),
    local = new T.Ray()
  const caster = new T.Raycaster()
  for (const mesh of meshes) {
    const g = mesh.geometry,
      pos = g.attributes.position
    if (
      !g.index ||
      g.index.count < 2400 ||
      Array.isArray(mesh.material) ||
      mesh.isInstancedMesh ||
      mesh.isSkinnedMesh ||
      g.drawRange.count !== Infinity
    ) {
      small.push(mesh)
      continue
    }
    if (!regions.has(g)) {
      const blocks = []
      if (!g.boundingBox) g.computeBoundingBox()
      for (let start = 0; start < g.index.count; start += 384) {
        const box = new T.Box3(),
          end = Math.min(start + 384, g.index.count)
        for (let i = start; i < end; i++)
          box.expandByPoint(a.fromBufferAttribute(pos, g.index.getX(i)))
        blocks.push({ box, start, end })
      }
      regions.set(g, blocks)
    }
    large.push({
      mesh,
      blocks: regions.get(g),
      inverse: mesh.matrixWorld.clone().invert(),
    })
  }
  return (origin, dir, far = 85) => {
    caster.set(origin, dir)
    caster.far = far
    let nearest = caster.intersectObjects(small, false)[0]
    let best = nearest?.distance ?? far
    for (const { mesh, blocks, inverse } of large) {
      local.copy(caster.ray).applyMatrix4(inverse)
      const g = mesh.geometry
      if (!local.intersectsBox(g.boundingBox)) continue
      const pos = g.attributes.position,
        idx = g.index,
        side = mesh.material.side
      for (const { box, start, end } of blocks) {
        if (!local.intersectsBox(box)) continue
        for (let i = start; i < end; i += 3) {
          a.fromBufferAttribute(pos, idx.getX(i))
          b.fromBufferAttribute(pos, idx.getX(i + 1))
          c.fromBufferAttribute(pos, idx.getX(i + 2))
          const touched =
            side === T.BackSide
              ? local.intersectTriangle(c, b, a, true, hit)
              : local.intersectTriangle(a, b, c, side !== T.DoubleSide, hit)
          if (!touched) continue
          hit.applyMatrix4(mesh.matrixWorld)
          const distance = hit.distanceTo(origin)
          if (distance > best) continue
          best = distance
          nearest = {
            object: mesh,
            point: hit.clone(),
            distance,
            face: { normal: T.Triangle.getNormal(a, b, c, new V()) },
          }
        }
      }
    }
    return nearest
  }
}
export function surfaces(scene) {
  const meshes = []
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    if (o.isMesh && !o.userData.decor && !o.material.transparent) meshes.push(o)
  })
  const trace = sceneryTrace(meshes),
    flat = new T.PlaneGeometry(1, 1)
  const styles = {}
  for (let k of ['stone', 'wood', 'metal']) {
    styles[k] = Array.from(
      { length: 5 },
      () =>
        new T.MeshStandardMaterial({
          map: crater(k),
          color: 0x9b9795,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          roughness: 0.89,
        }),
    )
  }
  const holes = Array.from({ length: 120 }, () => {
    const mesh = new T.Mesh(flat, styles.stone[0])
    mesh.visible = false
    mesh.renderOrder = 5
    scene.add(mesh)
    return mesh
  })
  const clouds = Array.from({ length: 42 }, () => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: glow, transparent: true, depthWrite: false }),
    )
    sprite.visible = false
    scene.add(sprite)
    return { sprite, v: new V(), age: 0 }
  })
  let slot = 0,
    puff = 0
  function impact(info, dir) {
    const { point, face, object } = info
    const n = face.normal.clone().transformDirection(object.matrixWorld)
    if (n.dot(dir) > 0) n.negate()
    const kind = object.userData.surface || 'stone'
    const mark = holes[slot++ % holes.length]
    mark.material = styles[kind][Math.floor(rand() * 5)]
    mark.position.copy(point).addScaledVector(n, 0.001)
    mark.quaternion.setFromUnitVectors(new V(0, 0, 1), n)
    mark.rotateZ(kind === 'wood' ? 0.26 * rand() : rand() * 6.28)
    const size = (kind === 'metal' ? 0.078 : 0.106) * (0.74 + rand() * 0.65)
    mark.scale.set(size, size * (1.33 - 0.33 * Math.abs(n.dot(dir))), 1)
    mark.visible = true
    const metal = kind === 'metal'
    for (let i = 0; i < 7; i++) {
      const q = clouds[puff++ % clouds.length],
        spark = metal && i < 5
      q.sprite.position.copy(point).addScaledVector(n, 0.025)
      q.sprite.visible = true
      q.age = 0
      q.duration = spark ? 0.13 + rand() * 0.16 : 0.38 + rand() * 0.46
      q.spark = spark
      q.sprite.material.blending = spark ? T.AdditiveBlending : T.NormalBlending
      q.sprite.material.color.set(
        spark ? 0xffbc53 : kind === 'wood' ? 0x977659 : 0xb6aea1,
      )
      q.v
        .randomDirection()
        .addScaledVector(n, 1.35)
        .multiplyScalar(spark ? 3 : 0.27 + rand() * 0.45)
    }
    noise(
      metal ? 8100 : kind === 'wood' ? 920 : 3400,
      0.14,
      0.21,
      0.03 + info.distance * 0.002,
    )
    if (metal) noise(4100, 0.35, 0.13, 0.066)
    return n
  }
  function update(dt) {
    for (const q of clouds) {
      if (!q.sprite.visible) continue
      const f = (q.age += dt) / q.duration
      if (f >= 1) {
        q.sprite.visible = false
        continue
      }
      q.v.y += dt * (q.spark ? -8 : 0.24)
      q.sprite.position.addScaledVector(q.v, dt)
      q.sprite.material.opacity = (1 - f) * (q.spark ? 1 : 0.27)
      q.sprite.scale.setScalar(q.spark ? 0.07 : 0.17 + 0.74 * f)
    }
  }
  return {
    trace,
    impact,
    dust(point, direction, infected) {
      for (let i = 0; i < 6; i++) {
        const q = clouds[puff++ % clouds.length]
        q.age = 0
        q.duration = 0.15 + rand() * 0.19
        q.spark = false
        q.v
          .randomDirection()
          .multiplyScalar(0.69 + rand() * 0.52)
          .addScaledVector(direction, -0.6)
        q.sprite.visible = true
        q.sprite.material.color.set(infected ? 0x85705b : 0x9d9587)
        q.sprite.material.blending = T.NormalBlending
        q.sprite.material.opacity = 0.17
        q.sprite.position.copy(point).addScaledVector(direction, -0.056)
        q.sprite.scale.setScalar(0.095)
      }
    },
    update,
    clear() {
      holes.forEach((o) => (o.visible = false))
      clouds.forEach((q) => (q.sprite.visible = false))
    },
  }
}
