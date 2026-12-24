import { handheld } from './touch.js'
import * as T from './assets/three.module.min.js'
import { GLTFLoader } from './assets/GLTFLoader.js'
import { KTX2Loader } from './assets/KTX2Loader.js'
import { MeshoptDecoder } from './assets/meshopt_decoder.module.js'
export const library = {}
let loadEpoch = 0
export function releaseModels() {
  loadEpoch++
  for (const name of Object.keys(library)) delete library[name]
}
export const infected = [
  'ragged',
  'runner',
  'green_sweater',
  'rotten_suit',
  'brute',
]
export async function loadModels(
  renderer,
  woods,
  hall,
  progress,
  village = false,
  pair = false,
) {
  const basis = new KTX2Loader()
    .setTranscoderPath('assets/')
    .detectSupport(renderer)
  const manager = new T.LoadingManager()
  if (handheld)
    manager.setURLModifier((url) => {
      if (!url.includes('/textures/') || !url.endsWith('.jpg')) return url
      return (
        'assets/mobile/props/' + url.split('/').pop().slice(0, -4) + '.webp'
      )
    })
  const loader = new GLTFLoader(manager)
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
  if (woods !== false)
    files.push(
      ...infected,
      ...(village ? ['tree_stump_01', 'pine_roots'] : woodland),
    )
  if (village || woods === undefined)
    files.push(
      'painted_wooden_shelves',
      'painted_wooden_table',
      'wooden_bucket_02',
      'dry_branches_medium_01',
      'wooden_ladder_02',
      ...(woods === true
        ? [
            'painted_wooden_chair_01',
            'wooden_military_crate',
            'barrel_stove',
            'portable_generator',
          ]
        : []),
    )
  if (pair && woods === true) files.push('soldier', 'rifle-small')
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
  const loaded = {}
  const epoch = ++loadEpoch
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
          // A thumb-sized gauge does not warrant a second opaque scene render.
          // Keep the glazed reflection and allow the dial to show through.
          if (o.material.transmission > 0 && name === 'portable_generator') {
            o.material.transmission = 0
            o.material.transparent = true
            o.material.opacity = 0.29
            o.material.depthWrite = false
            o.material.roughness = 0.12
            o.material.color.set(0xa6c0cd)
            o.material.side = T.FrontSide
            o.castShadow = false
          }
          // Thin cutouts share one opaque, alpha-tested draw per grass mesh.
          if (name === 'grass_medium_01') {
            o.material.transparent = false
            o.material.depthWrite = true
            o.material.alphaTest = 0.41
            o.castShadow = !handheld
            o.userData.decor = true
          }
          if (name === 'painted_wooden_chair_01') {
            o.material.color.set(0x736c5c)
            o.material.roughness = 0.91
          }
          if (o.material.map) o.material.map.anisotropy = 4
        })
        loaded[name] = gltf
        progress?.(++done, files.length)
      }),
    )
    if (epoch === loadEpoch) Object.assign(library, loaded)
  } finally {
    basis.dispose()
  }
}
export function prop(scene, name, x, y, z, w, h, d, angle = 0) {
  const model = library[name].scene.clone()
  model.traverse((o) => {
    if (o.isMesh) o.userData.prop = name
    if (o.isMesh)
      o.userData.surface = [
        'wooden_military_crate',
        'painted_wooden_chair_01',
        'dead_tree_trunk_02',
        'tree_stump_01',
        'painted_wooden_table',
        'painted_wooden_shelves',
        'wooden_ladder_02',
        'wooden_bucket_02',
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
