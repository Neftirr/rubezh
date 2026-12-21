import * as T from './assets/three.module.min.js'
import { GLTFLoader } from './assets/GLTFLoader.js'
import { KTX2Loader } from './assets/KTX2Loader.js'
import { MeshoptDecoder } from './assets/meshopt_decoder.module.js'
export const library = {}
export const infected = [
  'ragged',
  'runner',
  'green_sweater',
  'rotten_suit',
  'brute',
]
export async function loadModels(renderer, woods) {
  const basis = new KTX2Loader()
    .setTranscoderPath('assets/')
    .detectSupport(renderer)
  const loader = new GLTFLoader()
    .setKTX2Loader(basis)
    .setMeshoptDecoder(MeshoptDecoder)
  const models = [
    'soldier',
    'rifle',
    'rifle-small',
    'service_pistol',
    'wooden_military_crate',
    'covered_car',
    'barrel_03',
    'concrete_road_barrier_02',
    'trashbag',
    'grass_medium_01',
  ]
  await Promise.all(
    (woods === true
      ? ['rifle', 'service_pistol', ...infected]
      : woods === false
        ? models
        : models.concat(infected)
    ).map(async (name) => {
      const gltf = await loader.loadAsync(
        'assets/' +
          name +
          (models.slice(0, 3).includes(name) || infected.includes(name)
            ? '.glb'
            : '/scene.gltf'),
      )
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return
        o.castShadow = o.receiveShadow = true
        if (o.material.map) o.material.map.anisotropy = 4
      })
      library[name] = gltf
    }),
  )
  basis.dispose()
}
export function prop(scene, name, x, y, z, w, h, d, angle = 0) {
  const model = library[name].scene.clone()
  model.traverse((o) => {
    if (o.isMesh)
      o.userData.surface =
        name === 'wooden_military_crate'
          ? 'wood'
          : name === 'barrel_03'
            ? 'metal'
            : 'stone'
  })
  const box = new T.Box3().setFromObject(model),
    sz = box.getSize(new T.Vector3())
  const group = new T.Group()
  box.getCenter(model.position).negate()
  model.position.y = -box.min.y
  group.add(model)
  group.scale.set(w / sz.x, h / sz.y, d / sz.z)
  group.rotation.y = angle
  group.position.set(x, y, z)
  scene.add(group)
  return group
}
