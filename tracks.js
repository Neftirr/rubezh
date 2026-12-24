import * as T from './assets/three.module.min.js'

// One single-channel world-space height mask. Only foot contacts draw into
// it. Old prints gradually fill with windblown snow, at a constant GPU cost.
export function tracks(small = false) {
  const scale = small ? 0.5 : 1
  const target = new T.WebGLRenderTarget(2048 * scale, 2816 * scale, {
    format: T.RedFormat,
    depthBuffer: false,
  })
  const view = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const scene = new T.Scene()
  const geometry = new T.PlaneGeometry(1, 1)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: T.CustomBlending,
    blendEquation: T.MaxEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    vertexShader: `
    varying vec2 p;
    void main(){
      p=uv*2.-1.;
      vec2 world=(instanceMatrix*vec4(position,1.)).xy;
      gl_Position=vec4(world/vec2(16.,22.),0.,1.);
    }`,
    fragmentShader: `
    varying vec2 p;
    void main(){
      vec2 foot=p;
      foot.x+=.12*foot.y;
      float toe=length((foot-vec2(.0,.314))*vec2(1.34,1.8));
      float heel=length((foot-vec2(.0,-.52))*vec2(1.58,2.77));
      float bridge=length((foot-vec2(.16,-.16))*vec2(2.42,2.31));
      float shape=min(min(toe,heel),bridge);
      float tread=smoothstep(-.23,.56,cos(foot.y*32.+abs(foot.x)*2.12));
      float depth=(1.-smoothstep(.76,1.12,shape))*(.64+.29*tread);
      gl_FragColor=vec4(depth,.0,.0,1.);
    }`,
  })
  material.side = T.DoubleSide
  material.forceSinglePass = true
  const stamps = new T.InstancedMesh(geometry, material, 128)
  stamps.frustumCulled = false
  stamps.count = 0
  stamps.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const fade = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      depthTest: false,
    }),
  )
  fade.scale.set(2, 2, 1)
  fade.position.z = -0.5
  fade.renderOrder = -1
  scene.add(fade, stamps)
  const m = new T.Matrix4(),
    old = new T.Color()
  let fresh = true,
    last = 0
  function print(point, velocity, side, heavy = false) {
    if (stamps.count >= 128) return
    const speed = Math.hypot(velocity.x, velocity.z)
    if (speed < 0.001) return
    const dx = velocity.x / speed,
      dz = velocity.z / speed
    const x = point.x - dz * 0.105 * side + dx * 0.065,
      z = point.z + dx * 0.105 * side + dz * 0.065
    const w = (heavy ? 0.247 : 0.197) * side,
      h = heavy ? 0.437 : 0.363
    m.set(-dz * w, dx * h, 0, x, dx * w, dz * h, 0, z, 0, 0, 1, 0, 0, 0, 0, 1)
    stamps.setMatrixAt(stamps.count++, m)
  }
  function reset(village) {
    fresh = true
    stamps.count = 0
    if (!village) return
    for (let i = 0; i < 32; i++) {
      const z = 20.9 - i * 0.691
      print(
        { x: -0.67 + 0.26 * Math.cos(0.52 * z), z },
        { x: 0.14 * Math.sin(0.52 * z), z: -1 },
        i % 2 ? 1 : -1,
      )
    }
    for (let i = 0; i < 12; i++)
      print(
        { x: 1.75 - i * 0.514, z: 13.12 - 0.14 * i },
        { x: -1, z: -0.28 },
        i % 2 ? 1 : -1,
      )
  }
  function update(renderer, t, weather) {
    fade.visible = !fresh && t > last + 3.1 && weather > 0
    if (!fresh && !stamps.count && !fade.visible) return
    renderer.setRenderTarget(target)
    if (fresh) {
      const alpha = renderer.getClearAlpha()
      renderer.getClearColor(old)
      renderer.setClearColor(0, 0)
      renderer.clear(true, false, false)
      renderer.setClearColor(old, alpha)
      fresh = false
      last = t
    }
    if (fade.visible) {
      last = t
      fade.material.opacity = 0.135 * weather
    }
    stamps.visible = stamps.count > 0
    if (stamps.visible) stamps.instanceMatrix.needsUpdate = true
    if (stamps.visible || fade.visible) renderer.render(scene, view)
    stamps.count = 0
  }
  function dispose() {
    material.dispose()
    geometry.dispose()
    fade.material.dispose()
    stamps.dispose()
    target.dispose()
  }
  return { print, reset, update, dispose, texture: target.texture }
}
