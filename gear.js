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
export function flashCard(parent, pos) {
  const map = paint((c, w, h) => {
    c.translate(w * 0.5, h * 0.5)
    for (let i = 0; i < 56; i++) {
      c.rotate(Math.random() * 6.28)
      let len = 5 + Math.random() ** 3 * 117
      const g = c.createLinearGradient(0, 0, len, 0)
      g.addColorStop(0, '#ffffee')
      g.addColorStop(0.21, '#ffd883bc')
      g.addColorStop(1, '#ff630000')
      c.fillStyle = g
      c.beginPath()
      c.moveTo(0, -6)
      c.lineTo(len, -2)
      c.lineTo(len * 0.52, 6)
      c.lineTo(0, 9)
      c.fill()
    }
  })
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  )
  parent.add(s)
  s.position.copy(pos)
  s.scale.setScalar(0.32)
  return s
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
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(l)*vec3(.8,.85,.85),.54)*(.67+.76*mask)+vec3(.1*wear+.032*ridge);
  `,
      )
  }
}
