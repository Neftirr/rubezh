import * as T from './assets/three.module.min.js'

// Direct shadows already come from the lights. These small ambient contact
// patches follow each boot and the pelvis, including while a body falls.
export function footContacts(scene, actors, ground) {
  const geometry = new T.PlaneGeometry(2, 2)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    vertexShader: `
    varying vec2 st;
    varying float alpha;
    attribute float weight;
    void main(){
      st=position.xy;
      alpha=weight;
      gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec2 st;
    varying float alpha;
    void main(){
      float r=dot(st,st);
      gl_FragColor=vec4(.0005,.0006,.00085,alpha*pow(max(0.,1.-r),2.35));
    }`,
  })
  const joints = actors.map((actor) => {
    const bone = (name) => actor.body.getObjectByName('mixamorig' + name)
    return {
      actor,
      hips: bone('Hips'),
      head: bone('Head'),
      feet: ['Left', 'Right'].map((side) => [
        bone(side + 'Foot'),
        bone(side + 'ToeBase'),
      ]),
    }
  })
  const count = actors.length * 4
  const shadow = new T.InstancedMesh(geometry, material, count)
  const alpha = new T.InstancedBufferAttribute(new Float32Array(count), 1)
  geometry.setAttribute('weight', alpha)
  alpha.setUsage(T.DynamicDrawUsage)
  shadow.instanceMatrix.setUsage(T.DynamicDrawUsage)
  shadow.frustumCulled = false
  shadow.renderOrder = -3
  scene.add(shadow)
  const M = new T.Matrix4(),
    point = new T.Vector3(),
    toe = new T.Vector3()
  function patch(x, z, w, d, angle, opacity) {
    const y = ground(x, z)
    const dx = T.MathUtils.clamp(
      (ground(x + 0.16, z) - ground(x - 0.16, z)) / 0.32,
      -0.78,
      0.78,
    )
    const dz = T.MathUtils.clamp(
      (ground(x, z + 0.16) - ground(x, z - 0.16)) / 0.32,
      -0.78,
      0.78,
    )
    const a = w * Math.cos(angle),
      b = d * Math.sin(angle)
    const c = -w * Math.sin(angle),
      e = d * Math.cos(angle)
    M.set(
      a,
      -b,
      0,
      x,
      a * dx + c * dz,
      -b * dx - e * dz,
      1,
      y + 0.029,
      c,
      -e,
      0,
      z,
      0,
      0,
      0,
      1,
    )
    shadow.setMatrixAt(shadow.count, M)
    alpha.setX(shadow.count++, opacity)
  }
  return (camera) => {
    shadow.count = 0
    for (const { actor, hips, feet, head } of joints) {
      const root = actor.body
      const dist = camera.position.distanceToSquared(root.position)
      if (!root.visible || dist > 650 || !hips) continue
      point.setFromMatrixPosition(hips.matrixWorld)
      const low = point.y - ground(point.x, point.z) < 0.55
      patch(
        point.x,
        point.z,
        low ? 0.84 : 0.68,
        low ? 0.85 : 0.51,
        root.rotation.y,
        low ? 0.69 : 0.44,
      )
      if (dist > 175) continue
      for (const [foot, tip] of feet) {
        if (!foot) continue
        point.setFromMatrixPosition(foot.matrixWorld)
        toe.setFromMatrixPosition((tip || foot).matrixWorld)
        const yaw = Math.atan2(toe.x - point.x, toe.z - point.z)
        point.lerp(toe, 0.42)
        const h = Math.max(0, point.y - ground(point.x, point.z) - 0.087)
        const opacity = 0.82 / (1 + 10 * h)
        patch(point.x, point.z, 0.186 + h * 0.3, 0.325 + h * 0.25, yaw, opacity)
      }
      if (low && head) {
        point.setFromMatrixPosition(head.matrixWorld)
        patch(point.x, point.z, 0.38, 0.42, 0, 0.62)
      }
    }
    shadow.instanceMatrix.needsUpdate = alpha.needsUpdate = true
  }
}
