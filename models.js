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
export async function loadModels(renderer, woods, hall, progress) {
  const basis = new KTX2Loader()
    .setTranscoderPath('assets/')
    .detectSupport(renderer)
  const loader = new GLTFLoader()
    .setKTX2Loader(basis)
    .setMeshoptDecoder(MeshoptDecoder)
  const woodland = [
    'dead_tree_trunk_02',
    'tree_stump_01',
    'rock_09',
    'bark_debris_01',
    'pine_roots',
  ]
  const industry = [
    'industrial_storage_cart',
    'portable_generator',
    'old_military_compressor',
    'barrel_stove',
    'industrial_caged_sconce',
  ]
  const common = ['left', 'right']
  const fighters = [
    'soldier',
    'rifle-small',
    'barrel_03',
    ...industry.slice(0, 3),
  ]
  const indoor = [
    'painted_wooden_chair_01',
    'metal_toolbox',
    'wooden_military_crate',
    'covered_car',
    'trashbag',
    'grass_medium_01',
    ...industry.slice(3),
  ]
  const outside = [
    'metal_jerrycan_green',
    'modular_chainlink_fence',
    'concrete_road_barrier_02',
  ]
  const files = [...common]
  if (woods !== false) files.push(...infected, ...woodland)
  if (woods !== true) {
    files.push(...fighters)
    if (hall !== false) files.push(...indoor)
    if (hall !== true) files.push(...outside)
  }
  const binary = new Set([
    'left',
    'right',
    'soldier',
    'rifle-small',
    ...infected,
  ])
  let done = 0
  try {
    await Promise.all(
      files.map(async (name) => {
        const gltf = await loader.loadAsync(
          'assets/' + name + (binary.has(name) ? '.glb' : '/scene.gltf'),
        )
        gltf.scene.traverse((o) => {
          if (!o.isMesh) return
          o.castShadow = o.receiveShadow = true
          if (name === 'painted_wooden_chair_01') {
            o.material.color.set(0x736c5c)
            o.material.roughness = 0.91
          }
          if (o.material.map) o.material.map.anisotropy = 4
        })
        library[name] = gltf
        progress?.(++done, files.length)
      }),
    )
  } finally {
    basis.dispose()
  }
}
export function prop(scene, name, x, y, z, w, h, d, angle = 0) {
  const model = library[name].scene.clone()
  model.traverse((o) => {
    if (o.isMesh)
      o.userData.surface = [
        'wooden_military_crate',
        'painted_wooden_chair_01',
        'dead_tree_trunk_02',
        'tree_stump_01',
      ].includes(name)
        ? 'wood'
        : [
              'barrel_03',
              'metal_toolbox',
              'metal_jerrycan_green',
              'industrial_storage_cart',
              'portable_generator',
              'old_military_compressor',
              'barrel_stove',
              'industrial_caged_sconce',
            ].includes(name)
          ? 'metal'
          : 'stone'
  })
  // Fit actual transformed vertices once per asset, including authored offsets.
  const source = library[name]
  const box = (source.bounds ??= new T.Box3().setFromObject(model, true)),
    sz = box.getSize(new T.Vector3())
  const group = new T.Group()
  const pivot = box.getCenter(new T.Vector3())
  pivot.y = box.min.y
  model.position.sub(pivot)
  group.add(model)
  group.scale.set(w / sz.x, h / sz.y, d / sz.z)
  group.rotation.y = angle
  group.position.set(x, y, z)
  scene.add(group)
  return group
}
