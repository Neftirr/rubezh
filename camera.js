import { adaptiveResolution, qualityFor } from './quality.js'
import { optics, reflectiveMaterials } from './optics.js'
import * as T from './assets/three.module.min.js'
import { makeYard } from './world.js'
import { equipment } from './actors.js'

// A small HDR reflection probe, with window panels for the interior and a
// broken skylight for the exterior. Only first-person materials use it.
function reflections(renderer, inside) {
  const room = new T.Scene()
  room.background = new T.Color(0.039, 0.042, 0.049)
  function card(x, y, z, w, h, v) {
    const o = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ color: new T.Color(...v), toneMapped: false }),
    )
    o.position.set(x, y, z)
    o.lookAt(0, 0, 0)
    room.add(o)
  }
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 2; j++)
      card(-3, 1.53 + j * 1.6, -3.3 + 1.6 * i, 1.32, 1.27, [2.8, 3.05, 3.42])
  card(3, 2.1, -2, 2.6, 3, [1.6, 1.34, 0.97])
  card(0, -3, 0, 7, 6, [0.119, 0.101, 0.091])
  card(
    0,
    5,
    0,
    inside ? 3 : 12,
    7,
    inside ? [0.72, 0.81, 0.94] : [1.05, 1.25, 1.52],
  )
  const generator = new T.PMREMGenerator(renderer)
  const probe = generator.fromScene(room, 0.012, 0.1, 30)
  generator.dispose()
  for (const o of room.children) {
    o.geometry.dispose()
    o.material.dispose()
  }
  return probe
}
export function rig(config, renderer) {
  const inside = config.hall

  renderer.autoClear = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(76, 1, 0.04, 110)
  const yard = makeYard(scene, inside, config)
  reflectiveMaterials(scene)
  const arms = new T.Scene(),
    eye = new T.PerspectiveCamera(65, 1, 0.009, 3),
    weapon = new T.Group()
  const probe = reflections(renderer, inside)
  arms.environment = probe.texture
  arms.environmentIntensity = 1
  const key = new T.DirectionalLight(0xd7e9ff, 2.4)
  key.position.set(-1, 4, 1)
  arms.add(weapon, new T.HemisphereLight(0xdde8ff, 0xa19a8c, 1.05), key)
  const rimLight = new T.DirectionalLight(0xffedce, 1.35)
  rimLight.position.set(1, 1.35, -1.7)
  arms.add(rimLight)
  // The gloves live in eye space. Mirror the nearest real fixtures here so
  // a fixed light slides across sleeves and metal when the player turns.
  const spill = config.village ? [new T.PointLight(), new T.PointLight()] : []
  if (spill.length) arms.add(...spill)
  const guns = equipment(weapon)
  key.castShadow = true
  Object.assign(key.shadow.camera, {
    left: -0.87,
    right: 0.87,
    bottom: -0.87,
    top: 0.87,
    near: 0.25,
    far: 7,
  })
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.normalBias = 0.00075
  key.shadow.bias = -0.00015
  weapon.traverse((o) => {
    if (o.isMesh && !o.material.transparent)
      o.receiveShadow = o.castShadow = true
  })
  const burst = new T.PointLight(0xff9b54, 0, 4)
  const lamp = new T.SpotLight(0xfff6df, 0, 32, 0.39, 0.78, 1.3)
  scene.add(burst, lamp, lamp.target)
  const pipeline = optics(renderer, config, scene, camera, yard)
  const adaptive = adaptiveResolution()
  let scale = 1,
    quality
  const bounce = arms.children.find((o) => o.isHemisphereLight)
  function shadowSize(light, px) {
    if (light.shadow.mapSize.x === px) return
    light.shadow.map?.dispose()
    light.shadow.map = null
    light.shadow.mapSize.set(px, px)
    light.shadow.needsUpdate = true
  }
  function resize() {
    const ratio =
      Math.min(
        devicePixelRatio,
        (quality.cap * 16) / 9 / Math.max(innerWidth, innerHeight),
        quality.cap / Math.min(innerWidth, innerHeight),
      ) *
      (config.quality ?? 100) *
      0.01 *
      scale
    pipeline.size(
      Math.max(2, Math.round(innerWidth * ratio)),
      Math.max(2, Math.round(innerHeight * ratio)),
      quality,
    )
  }
  function size() {
    adaptive.reset()
    scale = 1
    quality = qualityFor(config)
    shadowSize(
      yard.sun,
      Math.min(renderer.capabilities.maxTextureSize, quality.shadow),
    )
    shadowSize(key, quality.rank > 1 ? 1024 : 512)
    key.castShadow = quality.rank > 0
    shadowSize(lamp, quality.rank >= 3 ? 1024 : 512)
    lamp.castShadow = quality.rank >= 2
    lamp.shadow.normalBias = 0.018
    lamp.shadow.bias = -0.0002
    lamp.shadow.camera.near = 0.16
    renderer.setPixelRatio(
      Math.min(config.touch && quality.rank < 2 ? 1.15 : 1.5, devicePixelRatio),
    )
    renderer.setSize(innerWidth, innerHeight, false)
    eye.aspect = camera.aspect = innerWidth / innerHeight
    eye.fov = 65 + Math.max(0, 1 - camera.aspect) * 37
    eye.updateProjectionMatrix()
    camera.updateProjectionMatrix()
    resize()
  }
  size()
  window.addEventListener('resize', size)
  function render(t, aim, reticle, dx, dy, lost = 0) {
    const factor = adaptive.sample(performance.now(), !!config.dynamic)
    if (scale !== factor) {
      scale = factor
      resize()
    }
    const { x, z } = camera.position
    yard.lighting?.(camera.position, t, quality.rank)
    yard.visibility?.(camera, quality)
    // The handheld light only needs a new depth map while it is on.
    lamp.shadow.autoUpdate = false
    lamp.shadow.needsUpdate = lamp.intensity > 0 || !lamp.shadow.map
    let day = inside ? 0 : 1
    if (inside) {
      for (const [u, v] of [
        [-4, 16],
        [-4, 8],
        [4, 0],
        [-12, -12],
        [4, -20],
        [12, 4],
      ]) {
        day = Math.max(
          day,
          (1 - T.MathUtils.smoothstep(Math.abs(x - u - 1.8), 3.7, 4.4)) *
            (1 - T.MathUtils.smoothstep(Math.abs(z - v + 2.2), 1.7, 2.4)),
        )
      }
    }
    key.intensity = inside ? 0.52 + day * 2.91 : config.woods ? 0.81 : 1.55
    arms.environmentIntensity = inside ? 0.34 + day * 0.47 : 0.55
    arms.environmentRotation.y = -camera.rotation.y
    rimLight.color.set(config.woods ? 0xffd5ab : 0xffedce)
    const keyAngle = camera.rotation.y - 0.6
    key.position.set(Math.sin(keyAngle) * 2, 2, Math.cos(keyAngle) * 2)
    rimLight.position.set(-Math.sin(keyAngle), 1, -Math.cos(keyAngle))
    rimLight.intensity =
      (inside ? 1.3 + day * 2.17 : config.woods ? 2.36 : 1.63) +
      burst.intensity * 0.116
    if (config.village) {
      const room = yard.roomIndex(x, z)
      let n = 0
      for (const src of yard.lanterns) {
        if (src.room !== room) continue
        const local = spill[n++]
        local.position.copy(src.p).applyMatrix4(camera.matrixWorldInverse)
        local.distance = src.range
        local.color.set(src.color)
        const flicker =
          room < 0
            ? 1
            : 1 +
              0.07 * Math.sin(8.92 * t + src.p.z) +
              0.043 * Math.sin(17.2 * t + src.p.x)
        local.intensity = src.power * 0.64 * flicker
        if (n === spill.length) break
      }
      while (n < spill.length) spill[n++].intensity = 0
      key.intensity = room < 0 ? 0.21 : 0.082
      arms.environmentIntensity =
        (room < 0 ? 0.105 : 0.043) + 0.00037 * lamp.intensity
      rimLight.color.set(0xa6c8ff)
      rimLight.intensity = (room < 0 ? 0.52 : 0.16) + burst.intensity * 0.116
      bounce.intensity = room < 0 ? 0.17 : 0.09
    }
    yard.prints?.update(renderer, t, (config.snow ?? 100) / 100)
    pipeline.world(t)
    renderer.render(arms, eye)
    pipeline.develop(t, aim, reticle, dx, dy, lost, burst)
  }
  function dispose() {
    window.removeEventListener('resize', size)
    const resources = new Set()
    for (const root of [scene, arms]) {
      root.traverse((o) => {
        if (o.geometry) resources.add(o.geometry)
        if (o.isInstancedMesh) resources.add(o)
        if (o.isSkinnedMesh) resources.add(o.skeleton)
        if (o.isLight && o.shadow) resources.add(o.shadow)
        if (!o.material) return
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          resources.add(m)
          for (const value of Object.values(m))
            if (value?.isTexture) resources.add(value)
        }
      })
    }
    for (const r of resources) r.dispose()
    yard.prints?.dispose()
    probe.dispose()
    pipeline.dispose()
    renderer.renderLists.dispose()
    scene.clear()
    arms.clear()
  }
  return {
    scene,
    camera,
    eye,
    weapon,
    guns,
    burst,
    lamp,
    yard,
    size,
    dispose,
    render,
    canvas: renderer.domElement,
  }
}
