import * as T from './assets/three.module.min.js'
import { paint, halo } from './world.js'
const metalTexture = paint((c, w, h) => {
  c.fillStyle = '#b8b8b8'
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 47000; i++) {
    const a = Math.random()
    c.fillStyle = a < 0.5 ? '#070a0d39' : '#eaf3ff56'
    c.fillRect(
      Math.random() * w,
      Math.random() * h,
      Math.random() > 0.99 ? 26 : 2,
      Math.random() * 1.7,
    )
  }
}, 512)
const housing = new T.MeshStandardMaterial({
  color: 0x45484b,
  metalness: 0.65,
  roughness: 0.65,
  roughnessMap: metalTexture,
  map: metalTexture,
  bumpMap: metalTexture,
  bumpScale: 0.00012,
})
const rubber = new T.MeshStandardMaterial({ color: 0x111217, roughness: 0.61 })
const steel = new T.MeshStandardMaterial({
  color: 0x76777c,
  roughness: 0.4,
  metalness: 0.84,
  map: metalTexture,
})
export function optic(parent) {
  const root = new T.Group()
  root.position.set(0, 0, -0.076)
  parent.add(root)
  function part(geometry, material, x, y, z) {
    const m = new T.Mesh(geometry, material)
    m.position.set(x, y, z)
    root.add(m)
    return m
  }
  function ring(outside, inside, length, z, m) {
    const a = new T.Shape()
    a.absarc(0, 0, outside, 0, Math.PI * 2, false)
    const hole = new T.Path()
    hole.absarc(0, 0, inside, 0, Math.PI * 2, true)
    a.holes.push(hole)
    return part(
      new T.ExtrudeGeometry(a, {
        depth: length,
        bevelSegments: 3,
        bevelSize: 0.00048,
        bevelThickness: 0.0005,
        curveSegments: 36,
      }),
      m,
      0,
      0,
      z,
    )
  }
  ring(0.032, 0.026, 0.064, -0.032, housing)
  ring(0.0325, 0.0267, 0.012, 0.032, rubber)
  ring(0.029, 0.0255, 0.003, 0.045, steel)
  ring(0.026, 0.0238, 0.005, 0.043, rubber)
  for (let i = 0; i < 4; i++)
    ring(0.0324, 0.031, 0.0014, -0.027 + i * 0.004, steel)
  const glass = part(
    new T.CircleGeometry(0.025, 48),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.09,
      color: 0x54bdce,
      depthWrite: false,
    }),
    0,
    0,
    0.026,
  )
  const red = halo(root, 0, 0, 0.03, 0.019, 0xff1a00)
  red.renderOrder = 5
  part(
    new T.CircleGeometry(0.0011, 24),
    new T.MeshBasicMaterial({ color: 0xff3215 }),
    0,
    0,
    0.032,
  )
  const base = new T.Shape()
  base.moveTo(-0.019, -0.056)
  base.lineTo(0.019, -0.056)
  base.lineTo(0.019, -0.046)
  base.lineTo(0.012, -0.041)
  base.lineTo(0.019, -0.023)
  base.lineTo(-0.019, -0.023)
  base.lineTo(-0.012, -0.041)
  base.lineTo(-0.019, -0.046)
  part(
    new T.ExtrudeGeometry(base, {
      depth: 0.054,
      bevelSegments: 3,
      bevelSize: 0.001,
      bevelThickness: 0.001,
    }),
    housing,
    0,
    0,
    -0.027,
  )
  for (let angle of [0, Math.PI / 2]) {
    const wheel = new T.Group()
    root.add(wheel)
    wheel.rotation.z = angle
    for (let [r, h, y, m] of [
      [0.013, 0.011, 0.033, housing],
      [0.014, 0.006, 0.04, steel],
      [0.013, 0.002, 0.044, rubber],
    ]) {
      const b = new T.Mesh(new T.CylinderGeometry(r, r, h, 40), m)
      wheel.add(b)
      b.position.y = y
    }
    const teeth = new T.InstancedMesh(
      new T.BoxGeometry(0.0015, 0.006, 0.0016),
      housing,
      36,
    )
    wheel.add(teeth)
    for (let i = 0; i < 36; i++) {
      let t = (i * Math.PI) / 18
      let b = new T.Object3D()
      b.position.set(0.014 * Math.sin(t), 0.04, 0.014 * Math.cos(t))
      b.rotation.y = t
      b.updateMatrix()
      teeth.setMatrixAt(i, b.matrix)
    }
  }
  for (let x of [-0.014, 0.014]) {
    part(
      new T.CylinderGeometry(0.0028, 0.0028, 0.004, 12),
      steel,
      x,
      -0.05,
      0.027,
    ).rotation.x = Math.PI / 2
    part(
      new T.BoxGeometry(0.0036, 0.00085, 0.001),
      rubber,
      x,
      -0.05,
      0.029,
    ).rotation.z = x * 53
  }
  return glass
}
// Irregular, tapered luminous cones in barrel space.
export function flame(parent, pos, pistol) {
  const g = new T.Group()
  parent.add(g)
  g.position.copy(pos)
  const geom = new T.ConeGeometry(1, 1, 7, 3)
  geom.translate(0, 0.5, 0).rotateX(-Math.PI / 2)
  const attr = geom.attributes.position,
    colors = []
  for (let i = 0; i < attr.count; i++) {
    const k = 1 + attr.getZ(i)
    colors.push(4 * k, 2.4 * k * k, 0.88 * k * k * k)
  }
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const m = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.38,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  for (let i = 0; i < 10; i++) {
    let jet = new T.Mesh(geom, m)
    g.add(jet)
    const a = i * 2.4,
      d = i === 0 ? 0 : 0.19 + (i % 4) * 0.21
    jet.rotation.set(Math.sin(a) * d, Math.cos(a) * d, 0)
    jet.scale.set(
      i ? 0.012 : 0.03,
      i ? 0.009 : 0.027,
      i ? 0.066 + 0.085 * Math.random() : 0.19,
    )
  }
  g.userData.pulse = () => {
    g.rotation.z = Math.random() * 6.28
    const k = (pistol ? 0.72 : 1) * (0.68 + Math.random() * 0.49)
    g.scale.set(k, k, k * (0.5 + Math.random()))
  }
  return g
}
export function fittings(frame, pistol, mag) {
  function bolt(x, y, z, r, axis = 'z') {
    const part = new T.Mesh(new T.CylinderGeometry(r, r, r * 0.45, 12), steel)
    part.position.set(x, y, z)
    if (axis === 'z') part.rotation.x = Math.PI / 2
    else part.rotation.z = Math.PI / 2
    frame.add(part)
    const inset = new T.Mesh(
      new T.CylinderGeometry(r * 0.55, r * 0.55, r * 0.49, 6),
      rubber,
    )
    inset.position.copy(part.position)
    inset.rotation.copy(part.rotation)
    frame.add(inset)
  }
  if (pistol) {
    for (const x of [-0.007, 0.007]) {
      const o = new T.Mesh(
        new T.SphereGeometry(0.0011, 10, 8),
        new T.MeshStandardMaterial({ color: 0xe9e5cc, emissive: 0x404025 }),
      )
      o.position.set(x, -0.004, 0.036)
      frame.add(o)
    }
    return
  }
  for (const side of [-1, 1]) {
    for (const z of [-0.112, -0.077, -0.032, 0.04])
      bolt(side * 0.019, -0.116, z, 0.0037, 'x')
    for (let j = 0; j < 12; j++) {
      let rib = new T.Mesh(new T.CapsuleGeometry(0.0014, 0.032, 4, 6), rubber)
      mag.add(rib)
      rib.position.set(side * 0.014, -0.112, -0.011 + j * 0.006)
      rib.rotation.x = -0.19
    }
  }
  const dial = new T.Mesh(new T.TorusGeometry(0.016, 0.0018, 9, 36), housing)
  dial.position.set(0, -0.089, 0.094)
  frame.add(dial)
}
// Project wear in mesh space, so the marks stay put when the weapon moves.
metalTexture.wrapS = metalTexture.wrapT = T.RepeatWrapping
export function weathering(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.patina = { value: metalTexture }
    shader.vertexShader =
      'varying vec3 localPos; varying vec3 localNorm;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalPos=position;localNorm=normal;',
      )
    shader.fragmentShader =
      'uniform sampler2D patina; varying vec3 localPos;varying vec3 localNorm;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
  #include <map_fragment>
  vec3 axis=abs(localNorm);
  vec2 texel=axis.y>axis.x && axis.y>axis.z?localPos.xz:(axis.x>axis.z?localPos.zy:localPos.xy);
  float mask=texture2D(patina,texel*2.7).r;
  float wear=smoothstep(.57,.84,mask);
  float ridge=1.-smoothstep(.77,1.,max(max(axis.x,axis.y),axis.z));
  float l=dot(diffuseColor.rgb,vec3(.3,.57,.13));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(l)*vec3(.8,.85,.85),.54)*(.67+.76*mask)/(1.+l*8.)+vec3(.1*wear+.032*ridge);
  `,
      )
  }
}
