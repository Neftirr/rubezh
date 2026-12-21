import * as T from './assets/three.module.min.js'
const V = T.Vector3,
  Q = T.Quaternion

// Fixed-step position based dynamics. The articulated joints inherit the
// current animation pose and settle against floor, walls and cover.
export function collapse(
  bone,
  rifle,
  bounds,
  incoming,
  velocity,
  height = () => 0,
) {
  const joints = [],
    links = [],
    nodes = {}
  function point(name, r, mass = 1) {
    const joint = bone(name),
      pos = joint.getWorldPosition(new V())
    const impulse = incoming
      .clone()
      .multiplyScalar(
        (pos.y > 0.96 ? 1.32 : 0.26) * (0.76 + 0.41 * Math.random()),
      )
    impulse.x += (Math.random() - 0.5) * 0.81
    impulse.y -= 0.12
    const node = {
      joint,
      pos,
      old: pos.clone().addScaledVector(impulse.add(velocity), -1 / 90),
      r,
      inv: 1 / mass,
    }
    joints.push(node)
    nodes[name] = node
  }
  function bind(a, b, k = 1, axis = false) {
    const A = nodes[a],
      B = nodes[b],
      length = A.pos.distanceTo(B.pos)
    links.push({ A, B, length, k })
    if (axis) A.child = B
  }
  function chain(names) {
    for (let i = 1; i < names.length; i++) bind(names[i - 1], names[i], 1, true)
  }
  point('Hips', 0.168, 4)
  point('Spine', 0.162, 2)
  point('Spine1', 0.18, 2)
  point('Spine2', 0.186, 3)
  point('Neck', 0.11)
  point('Head', 0.156, 1.3)
  chain(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'])
  for (let side of ['Left', 'Right']) {
    let arm = side + 'Arm',
      leg = side + 'UpLeg'
    point(arm, 0.105)
    point(side + 'ForeArm', 0.091)
    point(side + 'Hand', 0.068)
    point(leg, 0.106, 2)
    point(side + 'Leg', 0.099, 1.6)
    point(side + 'Foot', 0.083)
    chain([arm, side + 'ForeArm', side + 'Hand'])
    chain([leg, side + 'Leg', side + 'Foot'])
    for (const a of ['Spine1', 'Spine2', 'Neck']) bind(a, arm)
    bind('Hips', leg)
    bind('Spine', leg)
    bind('Spine2', leg, 0.68)
    bind(leg, arm, 0.6)
    bind(side + 'Leg', 'Hips', 0.65)
    bind(leg, side + 'Foot', 0.23)
    bind(arm, side + 'Hand', 0.09)
  }
  bind('LeftLeg', 'RightLeg', 0.048)
  bind('LeftFoot', 'RightFoot', 0.017)
  bind('LeftUpLeg', 'RightUpLeg')
  bind('LeftArm', 'RightArm')
  bind('Hips', 'Spine2', 0.92)
  bind('Spine', 'Neck', 0.98)
  bind('Spine2', 'Head', 0.68)
  bind('LeftUpLeg', 'RightArm', 0.6)
  bind('RightUpLeg', 'LeftArm', 0.6)
  const nearby = bounds.filter((b) => b.distanceToPoint(nodes.Hips.pos) < 3.1)
  let delta = new V(),
    closest = new V(),
    acc = 0,
    age = 0
  const release = rifle.position.clone(),
    spin = Math.random() > 0.5 ? 1 : -1
  function advance() {
    for (const j of joints) {
      const { pos, old, r } = j
      delta
        .subVectors(pos, old)
        .multiplyScalar(pos.y < height(pos.x, pos.z) + r + 0.002 ? 0.69 : 0.991)
      old.copy(pos)
      pos.add(delta)
      pos.y -= 9.81 / 8100
    }
    for (let n = 0; n < 9; n++) {
      for (let { A, B, length, k } of links) {
        delta.subVectors(B.pos, A.pos)
        delta.multiplyScalar(
          ((1 - length / Math.max(0.00001, delta.length())) * k) /
            (A.inv + B.inv),
        )
        A.pos.addScaledVector(delta, A.inv)
        B.pos.addScaledVector(delta, -B.inv)
      }
      for (let { pos, r } of joints) {
        pos.y = Math.max(height(pos.x, pos.z) + r, pos.y)
        for (let b of nearby) {
          b.clampPoint(pos, closest)
          delta.subVectors(pos, closest)
          const len = delta.lengthSq()
          if (len < r * r && len > 0)
            pos.copy(closest).addScaledVector(delta, r / Math.sqrt(len))
        }
      }
    }
  }
  // Restore bone directions in hierarchy order. Keep the original local lengths.
  return (dt) => {
    if (age > 2.65) return
    age += dt
    acc += dt
    while (acc >= 1 / 90) {
      advance()
      acc -= 1 / 90
    }
    const hips = nodes.Hips.joint
    hips.position.copy(hips.parent.worldToLocal(nodes.Hips.pos.clone()))
    for (let j of joints) {
      const { joint, child } = j
      if (!child) continue
      const origin = joint.getWorldPosition(new V())
      const axis = child.joint.getWorldPosition(new V()).sub(origin).normalize()
      const target = child.pos.clone().sub(origin).normalize()
      const q = joint.parent.getWorldQuaternion(new Q())
      joint.quaternion.premultiply(
        q
          .clone()
          .invert()
          .multiply(new Q().setFromUnitVectors(axis, target))
          .multiply(q),
      )
      if (j === nodes.Hips) {
        const l = nodes.LeftUpLeg,
          r = nodes.RightUpLeg
        const base = l.joint
          .getWorldPosition(new V())
          .sub(r.joint.getWorldPosition(new V()))
          .projectOnPlane(target)
          .normalize()
        const spread = l.pos
          .clone()
          .sub(r.pos)
          .projectOnPlane(target)
          .normalize()
        const rot = new Q().setFromUnitVectors(base, spread)
        joint.quaternion.premultiply(
          q.clone().invert().multiply(rot).multiply(q),
        )
      }
    }
    const f = Math.min(1, age / 0.56)
    rifle.position.copy(release)
    rifle.position.x += spin * 0.42 * f
    rifle.position.z -= 0.36 * f
    rifle.position.y =
      Math.max(0.052, release.y - 4.9 * age * age) +
      Math.max(0, Math.sin((age - 0.52) * 21)) *
        0.048 *
        (age > 0.52 && age < 0.67 ? 1 : 0)
    rifle.rotation.set(
      0.24 * Math.sin(f * Math.PI),
      Math.PI + 0.86 * f,
      spin * 1.56 * f,
      'YXZ',
    )
  }
}
