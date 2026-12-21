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
  return probe.texture
}
export function rig(config, renderer) {
  const inside = config.hall

  renderer.autoClear = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(76, 1, 0.04, 110)
  const mirror = new T.WebGLRenderTarget(640, 360),
    refCam = camera.clone()
  const yard = makeYard(scene, mirror, inside, config)
  const arms = new T.Scene(),
    eye = new T.PerspectiveCamera(65, 1, 0.009, 3),
    weapon = new T.Group()
  arms.environment = reflections(renderer, inside)
  arms.environmentIntensity = 1
  const key = new T.DirectionalLight(0xd7e9ff, 2.4)
  key.position.set(-1, 4, 1)
  arms.add(weapon, new T.HemisphereLight(0xdde8ff, 0xa19a8c, 1.05), key)
  const rimLight = new T.DirectionalLight(0xffedce, 1.35)
  rimLight.position.set(1, 1.35, -1.7)
  arms.add(rimLight)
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
  const screen = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType })
  if (!renderer.extensions.has('EXT_color_buffer_float'))
    screen.texture.type = T.UnsignedByteType
  screen.depthTexture = new T.DepthTexture(1, 1)
  const quad = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  // The world depth is still intact here. Evaluate contact occlusion before
  // drawing the arms with their own near plane.
  const ao = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const occluders = new T.Scene()
  const occlusionUniforms = {
    depth: { value: screen.depthTexture },
    viewScale: { value: new T.Vector2() },
  }
  occluders.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: occlusionUniforms,
        vertexShader:
          'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `
    varying vec2 v;
    uniform sampler2D depth;
    uniform vec2 viewScale;
    vec3 positionAt(vec2 uv){
     float d=4.4/(110.-texture2D(depth,uv).r*109.96);
     return vec3((uv-.5)*viewScale,-1.)*d;
    }
    void main(){
     vec3 center=positionAt(v);
     vec3 n=normalize(cross(dFdx(center),dFdy(center)));
     float total=0.;
     float angle=6.28*fract(52.982*fract(dot(vec2(.06711,.005837),gl_FragCoord.xy)));
     for(int i=0;i<14;i++){
      float k=float(i);
      vec2 uv=v+vec2(cos(angle),sin(angle))*(.044+.0034*k*k)/(-center.z*viewScale);
      vec3 delta=positionAt(uv)-center;
      float d=max(.001,length(delta));
      total+=max(dot(n,delta)/d-.088,0.)*(1.-smoothstep(.05,.81,d));
      angle+=2.39996;
     }
     gl_FragColor=vec4(vec3(clamp(1.-total*.214,.28,1.)),1.);
    }`,
      }),
    ),
  )
  const uniforms = {
    contact: { value: ao.texture },
    aoStep: { value: new T.Vector2() },
    useAO: { value: 0 },
    frame: { value: screen.texture },
    depthView: { value: screen.depthTexture },
    movement: { value: new T.Vector2() },
    exposure: { value: 1 },
    flare: { value: 0 },

    scatter: { value: new T.Vector3() },
    clock: { value: 0 },
    lost: { value: 0 },
    lens: { value: 1 },
    aspect: { value: 1 },
    dotEnabled: { value: 0 },
    reticle: { value: new T.Vector2() },
  }
  quad.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        vertexShader:
          'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `
  varying vec2 v;
  uniform sampler2D frame,depthView,contact;uniform vec2 aoStep;uniform float useAO;
  uniform vec3 scatter;uniform float lost,clock,lens,aspect,dotEnabled;
  uniform vec2 reticle,movement;uniform float exposure,flare;
  float noise(vec2 p){return fract(52.982*fract(dot(vec2(.06711,.005837),p)));}
  void main(){
   vec2 p=v-.5;
   vec2 optical=p*vec2(1.,.76);
   float r=dot(optical,optical);
   float edge=smoothstep(.047,.326,r);
   vec2 q=.5+p*(1.+lens*(r*.54-.187));
   float staticNoise=noise(vec2(floor(q.y*190.),floor(48.*clock)))-.5;
   float glitch=exp(-19.*abs(lost-.71))+smoothstep(1.63,2.1,lost);
   q.x+=glitch*.026*staticNoise;
   vec2 shift=(q-.5)*(edge*.0063*lens+glitch*.021);
   float z=texture2D(depthView,q).x;
   float range=.027/(3.-z*2.991);
   float defocus=1.-smoothstep(.085,.29,range);
   vec2 blur=vec2(1./aspect,1.)*lens*(edge*edge*.0065+defocus*.0035+.00054+.012*glitch);
   vec3 col=vec3(0.);
   for(int i=0;i<7;i++){
    float f=float(i);
    vec2 sampleUV=q+blur*sqrt(f/7.)*vec2(sin(f*2.399),cos(f*2.399))+movement*lens*(f/6.-.5);
    col.r+=texture2D(frame,sampleUV+shift).r;
    col.g+=texture2D(frame,sampleUV).g;
    col.b+=texture2D(frame,sampleUV-shift).b;
   }
   col*=vec3(1.,1.02,1.07)*exposure/7.;
   if(useAO>.5 && z>.99999){
    float visibility=texture2D(contact,q).r*2.;
    visibility+=texture2D(contact,q+aoStep).r+texture2D(contact,q-aoStep).r;
    visibility+=texture2D(contact,q+vec2(aoStep.x,-aoStep.y)).r+texture2D(contact,q+vec2(-aoStep.x,aoStep.y)).r;
    col*=visibility/6.;
   }
   if(useAO>.5 && z<.99999){
     // Soft contact between fingers, the sight and the receiver.
     float shadow=0.;
     for(int i=0;i<8;i++){
       float phi=float(i)*2.39996;
       vec2 tap=q+vec2(cos(phi)/aspect,sin(phi))*(.003+.00135*float(i));
       float dz=range-.027/(3.-texture2D(depthView,tap).x*2.991);
       shadow+=smoothstep(.002,.011,dz)*(1.-smoothstep(.026,.073,dz));
     }
     col*=1.-.058*shadow;
   }
   float bloom=0.;
   for(int i=0;i<6;i++){
    float a=float(i)*1.047;
    vec2 at=q+vec2(cos(a)/aspect,sin(a))*.013;
    bloom+=max(texture2D(frame,at).g-1.15,0.);
   }
   col+=lens*min(.25,bloom*.011);
   col+=vec3(.143,.054,.014)*flare*(.21+exp(-6.*length(q-reticle)));
   // A narrow range of near-sun samples softens bright openings through trees.
   if(scatter.z>.001 && z>.99999){
     vec2 travel=scatter.xy-q;
     float inv=1.-smoothstep(.0,.68,length(travel*vec2(aspect,1.)));
     float air=0.;
     float jitter=noise(gl_FragCoord.xy);
     for(int i=0;i<9;i++){
       vec2 tap=q+travel*(float(i)+jitter)*.047;
       air+=smoothstep(.68,2.6,texture2D(frame,tap).r);
     }
     col+=vec3(1.,.71,.43)*inv*inv*air*scatter.z*.019;
   }
   col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
   float lum=dot(col,vec3(.21,.72,.07));
   col=mix(vec3(lum),col,.78);
   col*=mix(vec3(.81,.939,1.068),vec3(1.035,1.01,.966),smoothstep(.06,.68,lum));
   col+=vec3(.0019,.0026,.0032);
   vec3 rim=smoothstep(vec3(.282,.277,.272),vec3(.346,.341,.336),vec3(r));
   col*=1.-lens*(.27*edge+.73*rim);
   col=mix(col,vec3(lum)*vec3(.59,.67,.72),smoothstep(.17,1.04,lost));
   col=(col+glitch*.12*staticNoise)*(1.-smoothstep(1.75,2.21,lost));
   gl_FragColor=vec4(max(col,vec3(0.)),1.);
   #include <colorspace_fragment>
   gl_FragColor.rgb+=lens*(noise(gl_FragCoord.xy+fract(clock)*237.)-.5)*.042;
   if(dotEnabled>.5 && length((q-reticle)*vec2(aspect,1.))<.0026)gl_FragColor.rgb=vec3(1.);
  }`,
      }),
    ),
  )

  function size() {
    const ratio =
      (Math.min(devicePixelRatio, 1920 / innerWidth, 1080 / innerHeight) *
        config.quality) /
      100
    renderer.setSize(innerWidth, innerHeight, false)
    screen.setSize(
      Math.round(innerWidth * ratio),
      Math.round(innerHeight * ratio),
    )
    ao.setSize(Math.ceil(screen.width * 0.58), Math.ceil(screen.height * 0.58))
    uniforms.aoStep.value.set(1 / ao.width, 1 / ao.height)
    mirror.setSize(
      Math.ceil(screen.width * 0.45),
      Math.ceil(screen.height * 0.45),
    )
    uniforms.aspect.value =
      eye.aspect =
      camera.aspect =
        innerWidth / innerHeight
    eye.updateProjectionMatrix()
    camera.updateProjectionMatrix()
  }
  size()
  window.addEventListener('resize', size)
  let adapted = 1,
    last = 0
  function render(t, aim, reticle, dx, dy, lost = 0) {
    uniforms.lost.value = lost
    const dt = Math.max(0.001, t - last)
    last = t
    uniforms.movement.value.set(dx * 0.073, dy * 0.083)
    const { x, z } = camera.position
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
    adapted = T.MathUtils.damp(
      adapted,
      inside ? 2.15 - day * 0.92 : config.woods ? 1.34 : 1.18,
      3.8,
      dt,
    )
    uniforms.exposure.value = adapted
    uniforms.flare.value = Math.min(1, burst.intensity * 0.078)
    const shaft = uniforms.scatter.value
    shaft.z = 0
    if (config.woods && config.quality >= 80) {
      shaft.set(14, 11, -32).applyQuaternion(camera.quaternion.clone().invert())
      const front = -shaft.z / 36
      shaft.applyMatrix4(camera.projectionMatrix)
      shaft.set(
        shaft.x * 0.5 + 0.5,
        shaft.y * 0.5 + 0.5,
        T.MathUtils.smoothstep(front, 0.76, 0.98),
      )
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
    uniforms.clock.value = t
    uniforms.lens.value = +config.lens
    uniforms.dotEnabled.value = +(config.dot && aim < 0.7 && !lost)
    uniforms.reticle.value.copy(reticle)
    const { ground, rain, reflection } = yard
    reflection.value = !inside && !config.woods && config.quality >= 70 ? 1 : 0
    if (reflection.value) {
      refCam.copy(camera)
      refCam.position.y *= -1
      refCam.rotation.set(
        -camera.rotation.x,
        camera.rotation.y,
        -camera.rotation.z,
        'YXZ',
      )
      ground.visible = rain.visible = false
      renderer.setRenderTarget(mirror)
      renderer.clear()
      renderer.render(scene, refCam)
      ground.visible = rain.visible = true
      renderer.shadowMap.autoUpdate = false
    }
    renderer.setRenderTarget(screen)
    renderer.clear()
    renderer.render(scene, camera)
    renderer.shadowMap.autoUpdate = true
    uniforms.useAO.value = +(config.quality >= 80)
    if (uniforms.useAO.value) {
      const h = 2 * Math.tan((camera.fov * Math.PI) / 360)
      occlusionUniforms.viewScale.value.set(h * camera.aspect, h)
      renderer.setRenderTarget(ao)
      renderer.render(occluders, ortho)
      renderer.setRenderTarget(screen)
    }
    renderer.clearDepth()
    key.castShadow = config.quality >= 80
    renderer.render(arms, eye)
    renderer.setRenderTarget(null)
    renderer.clear()
    renderer.render(quad, ortho)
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
    render,
    canvas: renderer.domElement,
  }
}
