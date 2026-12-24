import * as T from './assets/three.module.min.js'
import { mergeGeometries } from './assets/BufferGeometryUtils.js'

// Each rigid attachment can move with one joint. Preserve that pivot while
// combining the straps, rivets and panels that share a material.
export function combineAttachment(group) {
  const batches = new Map()
  for (const o of group.children) {
    if (!o.isMesh || o.isSkinnedMesh || o.children.length) continue
    if (!batches.has(o.material)) batches.set(o.material, [])
    batches.get(o.material).push(o)
  }
  for (const [m, meshes] of batches) {
    if (meshes.length < 2) continue
    const parts = meshes.map((o) => {
      o.updateMatrix()
      return o.geometry.clone().applyMatrix4(o.matrix)
    })
    const geometry = mergeGeometries(parts)
    if (!geometry) continue
    const batch = new T.Mesh(geometry, m)
    batch.castShadow = batch.receiveShadow = true
    group.add(batch)
    for (const o of meshes) o.removeFromParent()
    for (const g of parts) g.dispose()
  }
}

// Cluster nearby vertices on dense photogrammetry props. Use the same
// position on either side of UV seams, but keep the authored UVs and normals.
function distantGeometry(g, coarse = false) {
  if (!g.index || g.index.count < 4200 || g.groups.length > 1) return g
  const p = g.attributes.position
  if (p.isInterleavedBufferAttribute || p.normalized) return g
  if (!g.boundingBox) g.computeBoundingBox()
  const b = g.boundingBox,
    extent = b.getSize(new T.Vector3())
  const inv =
    (coarse
      ? g.index.count > 72000
        ? 19
        : 13
      : g.index.count > 72000
        ? 43
        : 28) / Math.max(extent.x, extent.y, extent.z, 1e-4)
  const grid = new Map(),
    cell = new Int32Array(p.count),
    out = new Float32Array(p.count * 3)
  const sums = new Float32Array(p.count * 4)
  let count = 0
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const key =
      Math.floor((x - b.min.x) * inv) +
      64 * Math.floor((y - b.min.y) * inv) +
      4096 * Math.floor((z - b.min.z) * inv)
    let k = grid.get(key)
    if (k === undefined) {
      k = count++ * 4
      grid.set(key, k)
    }
    cell[i] = k
    sums[k] += x
    sums[k + 1] += y
    sums[k + 2] += z
    sums[k + 3]++
  }
  const indices = [],
    idx = g.index.array
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i],
      b = idx[i + 1],
      c = idx[i + 2]
    if (cell[a] !== cell[b] && cell[b] !== cell[c] && cell[a] !== cell[c])
      indices.push(a, b, c)
  }
  if (indices.length >= idx.length * 0.77 || indices.length < 30) return g
  for (let i = 0; i < p.count; i++) {
    const k = cell[i]
    for (let j = 0; j < 3; j++) out[i * 3 + j] = sums[k + j] / sums[k + 3]
  }
  const geo = new T.BufferGeometry()
  for (const [attr, a] of Object.entries(g.attributes))
    geo.setAttribute(
      attr,
      attr === 'position' ? new T.BufferAttribute(out, 3) : a,
    )
  geo.setIndex(indices)
  geo.boundingBox = b.clone()
  geo.boundingSphere = g.boundingSphere.clone()
  return geo
}
function partition(items) {
  const cells = new Map()
  for (const record of items) {
    const c = record.sphere.center
    const key = Math.floor(c.x / 11) + Math.floor(c.z / 11) * 256
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push(record)
  }
  return Array.from(cells.values())
}
// Called after building the full-detail ray index. Original meshes remain
// available to ray queries; changing detail never moves a collision surface.
export function prepareScenery(scene, compact = false) {
  scene.updateMatrixWorld(true)
  const byMesh = new Map(),
    planes = new Map(),
    cutouts = []
  const streams = []
  scene.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.children.length || !o.visible) return
    const { material: m, geometry: g } = o
    if (Array.isArray(m) || !g.index) return
    if (o.isInstancedMesh && o.userData.decor) {
      cutouts.push(o)
      return
    }
    if (
      m.transparent &&
      g.type === 'PlaneGeometry' &&
      g.index.count === 6 &&
      m.depthWrite === false
    ) {
      if (!planes.has(m)) planes.set(m, [])
      planes.get(m).push(o)
      return
    }
    if (!o.userData.prop || m.transparent) return
    const key = [g.id, m.id, o.castShadow, o.receiveShadow].join('/')
    if (!byMesh.has(key)) byMesh.set(key, [])
    byMesh.get(key).push(o)
  })
  for (const [m, items] of planes) {
    if (items.length < 4) continue
    const batch = new T.InstancedMesh(new T.PlaneGeometry(), m, items.length)
    const scale = new T.Matrix4()
    items.forEach((o, i) => {
      const { width, height } = o.geometry.parameters
      scale.makeScale(width, height, 1).premultiply(o.matrixWorld)
      batch.setMatrixAt(i, scale)
      o.removeFromParent()
    })
    batch.computeBoundingSphere()
    batch.userData.decor = true
    scene.add(batch)
  }
  // Split very large twig batches spatially; a whole distant thicket can be
  // rejected by the camera frustum in one test.
  for (const mesh of cutouts) {
    if (mesh.userData.chips) {
      const entries = []
      const g = mesh.geometry
      if (!g.boundingSphere) g.computeBoundingSphere()
      for (let i = 0; i < mesh.count; i++) {
        const matrix = new T.Matrix4()
        mesh.getMatrixAt(i, matrix)
        entries.push({
          matrix,
          sphere: g.boundingSphere
            .clone()
            .applyMatrix4(matrix)
            .applyMatrix4(mesh.matrixWorld),
        })
      }
      mesh.computeBoundingSphere()
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      streams.push({ near: mesh, far: null, entries, decor: true, chips: true })
      continue
    }
    if (mesh.count < 64) continue
    const pieces = []
    const matrix = new T.Matrix4()
    const g = mesh.geometry
    if (!g.boundingSphere) g.computeBoundingSphere()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      matrix.premultiply(mesh.matrixWorld)
      pieces.push({
        matrix: matrix.clone(),
        sphere: g.boundingSphere.clone().applyMatrix4(matrix),
      })
    }
    mesh.removeFromParent()
    for (const list of partition(pieces)) {
      const batch = new T.InstancedMesh(g, mesh.material, list.length)
      list.forEach((o, i) => batch.setMatrixAt(i, o.matrix))
      batch.castShadow = mesh.castShadow
      batch.receiveShadow = mesh.receiveShadow
      batch.userData.decor = true
      batch.computeBoundingSphere()
      batch.frustumCulled = true
      scene.add(batch)
      if (mesh.count > 2000) streams.push({ brush: batch })
    }
  }
  const distant = new Map(),
    coarse = new Map()
  for (const objects of byMesh.values()) {
    const src = objects[0],
      g = src.geometry
    if (!g.boundingSphere) g.computeBoundingSphere()
    if (!distant.has(g)) distant.set(g, distantGeometry(g))
    if (compact && !coarse.has(g)) coarse.set(g, distantGeometry(g, true))
    const close = compact ? distant.get(g) : g
    const small = compact ? coarse.get(g) : distant.get(g)
    const entries = objects.map((o) => {
      const matrix = o.matrixWorld.clone()
      o.removeFromParent()
      return {
        matrix,
        sphere: g.boundingSphere.clone().applyMatrix4(matrix),
        far: false,
      }
    })
    function batch(geometry) {
      const result = new T.InstancedMesh(geometry, src.material, entries.length)
      result.castShadow = src.castShadow
      result.receiveShadow = src.receiveShadow
      result.userData.decor = true
      result.instanceMatrix.setUsage(T.DynamicDrawUsage)
      result.boundingSphere = new T.Sphere()
      for (const e of entries) result.boundingSphere.union(e.sphere)
      scene.add(result)
      return result
    }
    const near = batch(close),
      far = small.index.count >= close.index.count ? null : batch(small)
    streams.push({ near, far, entries, decor: src.userData.decor })
  }
  const frustum = new T.Frustum(),
    vp = new T.Matrix4(),
    center = new T.Vector3()
  const bounds = new T.Sphere()
  const cast = scene.children.find((o) => o.isDirectionalLight && o.castShadow)
  const shadowDir = cast.position.clone().normalize().negate()
  return function update(camera, q) {
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(vp)
    for (const { brush, near, far, entries, decor, chips } of streams) {
      if (brush) {
        const b = brush.boundingSphere
        brush.visible =
          frustum.intersectsSphere(b) &&
          camera.position.distanceTo(b.center) - b.radius < 26 * q.lod
        continue
      }
      near.count = 0
      if (far) far.count = 0
      for (const e of entries) {
        const { sphere } = e
        const d = camera.position.distanceTo(sphere.center),
          r = sphere.radius
        if (decor && d - r > (chips ? 19 : 32) * q.lod) continue
        if (!frustum.intersectsSphere(sphere)) {
          if (!near.castShadow) continue
          // Keep the entire possible shadow volume even for offscreen props.
          const extension = Math.min(
            12,
            (Math.max(0.5, sphere.center.y) + r) / Math.max(0.24, -shadowDir.y),
          )
          center.copy(sphere.center).addScaledVector(shadowDir, 0.5 * extension)
          bounds.set(center, r + extension * 0.5)
          if (!frustum.intersectsSphere(bounds) && d > r + 6) continue
        }
        const threshold = Math.min(21, 5.6 + r * 6) * q.lod
        e.far = far !== null && d > threshold * (e.far ? 0.91 : 1.04)
        const dest = e.far ? far : near
        dest.setMatrixAt(dest.count++, e.matrix)
      }
      near.visible = near.count > 0
      near.instanceMatrix.needsUpdate = near.visible
      if (far) {
        far.visible = far.count > 0
        far.instanceMatrix.needsUpdate = far.visible
      }
    }
  }
}
