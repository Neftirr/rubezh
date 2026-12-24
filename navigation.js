// The player and every pursuer share one reverse flood. Grid cells are 25 cm
// apart. Visibility through a window is separate from movement clearance.
export function navigation(bounds, player) {
  const width = 129,
    height = 177,
    size = width * height
  const tiles = new Int16Array(size).fill(999),
    field = tiles.slice()
  const parent = new Int32Array(size),
    queue = new Int32Array(size)
  const index = (x, z) =>
    Math.round((z + 22) * 4) * width + Math.round((x + 16) * 4)
  const worldX = (i) => (i % width) * 0.25 - 16
  const worldZ = (i) => Math.floor(i / width) * 0.25 - 22
  const obstacles = []
  for (const { min, max } of bounds) {
    const px = Math.max(0, Math.ceil(4 * (16 + min.x - 0.358)))
    const nx = Math.min(width - 1, Math.floor(4 * (16 + max.x + 0.358)))
    const pz = Math.max(0, Math.ceil(4 * (22 + min.z - 0.358)))
    const nz = Math.min(height - 1, Math.floor(4 * (22 + max.z + 0.358)))
    for (let z = pz; z <= nz; z++)
      for (let x = px; x <= nx; x++) tiles[z * width + x] = -1
    obstacles.push({
      x0: min.x - 0.319,
      x1: max.x + 0.319,
      z0: min.z - 0.319,
      z1: max.z + 0.319,
    })
  }
  for (let i = 0; i < width; i++) tiles[i] = tiles[size - i - 1] = -1
  for (let i = 0; i < size; i += width) tiles[i] = tiles[i + width - 1] = -1
  function open(p, x, z) {
    const a = p.x,
      b = p.z,
      u = x - a,
      v = z - b
    const i = 1 / (u || 1e-10),
      j = 1 / (v || 1e-10)
    const l = Math.min(x, a),
      r = Math.max(x, a),
      t = Math.min(b, z),
      h = Math.max(b, z)
    for (const { x0, x1, z0, z1 } of obstacles) {
      if (l > x1 || r < x0 || t > z1 || h < z0) continue
      const entry = Math.max(
        (u < 0 ? x1 - a : x0 - a) * i,
        (v < 0 ? z1 - b : z0 - b) * j,
      )
      const exit = Math.min(
        (u < 0 ? x0 - a : x1 - a) * i,
        (v < 0 ? z0 - b : z1 - b) * j,
      )
      if (entry < exit && entry < 1 && exit > 0) return false
    }
    return true
  }
  function nearest(p, grid) {
    const start = index(p.x, p.z)
    const good = (i) => grid[i] >= 0 && (grid === tiles || grid[i] !== 999)
    if (good(start) && open(p, worldX(start), worldZ(start))) return start
    let best = -1,
      score = Infinity
    for (let r = 1; r <= 6; r++) {
      for (let v = -r; v <= r; v++)
        for (let u = -r; u <= r; u++) {
          if (Math.max(Math.abs(u), Math.abs(v)) !== r) continue
          const i = start + u + v * width
          if (!good(i)) continue
          const x = worldX(i),
            z = worldZ(i)
          const cost = (x - p.x) ** 2 + (z - p.z) ** 2
          if (cost < score && open(p, x, z)) {
            score = cost
            best = i
          }
        }
      if (best !== -1) break
    }
    return best
  }
  let last = -2
  function paths() {
    const target = nearest(player, tiles)
    if (target === last || target === -1) return
    last = target
    field.set(tiles)
    parent[target] = target
    field[target] = 0
    queue[0] = target
    let tail = 1
    for (let head = 0; head < tail; head++) {
      const i = queue[head],
        cost = field[i] + 1
      for (let ux = -1; ux <= 1; ux++)
        for (let vz = -width; vz <= width; vz += width) {
          const j = i + ux + vz
          if (field[j] !== 999) continue
          if (ux && vz && (tiles[i + ux] === -1 || tiles[i + vz] === -1))
            continue
          queue[tail++] = j
          parent[j] = i
          field[j] = cost
        }
    }
  }
  // Look past adjacent cells, but never cut across door jambs. Keep the
  // retreat to the closest free cell when the actor is flush with a wall.
  const waypoint = { x: 0, z: 0 }
  function steer(p) {
    let i = nearest(p, field)
    if (i < 0) {
      waypoint.x = p.x
      waypoint.z = p.z
      return waypoint
    }
    let best = i
    for (let k = 0; k < 15 && i !== last; k++) {
      i = parent[i]
      if (!open(p, worldX(i), worldZ(i))) break
      best = i
    }
    waypoint.x = worldX(best)
    waypoint.z = worldZ(best)
    return waypoint
  }
  return { field, paths, index, steer, open }
}
