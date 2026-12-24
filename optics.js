import * as T from './assets/three.module.min.js'

// Opaque materials store a reflection weight in the unused alpha of the
// linear scene buffer. The weight follows the sampled PBR roughness and
// Fresnel angle. Transparent FX keep their normal alpha compositing.
export function reflectiveMaterials(scene) {
  const seen = new Set()
  scene.traverse((o) => {
    const m = o.material
    if (!m?.isMeshStandardMaterial || m.transparent || seen.has(m)) return
    seen.add(m)
    const build = m.onBeforeCompile,
      key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-wet'
    m.onBeforeCompile = function (shader, renderer) {
      build.call(this, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        #include <opaque_fragment>
        float angleR=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float specMask=(1.-smoothstep(.15,.55,material.roughness))*(.082+.62*angleR*angleR+.24*metalnessFactor);
        gl_FragColor.a=1.-clamp(specMask,0.,.77);
      `,
      )
    }
  })
}
const vertexShader = `
varying vec2 v;
void main(){
 v=uv;
 gl_Position=vec4(position.xy,0.,1.);
}`
const coordinates = `
uniform sampler2D depth;
uniform vec2 viewSize;
float distanceAt(vec2 uv){
 float k=texture2D(depth,uv).r;
 return 4.4/(110.-k*109.96);
}
vec3 viewPoint(vec2 uv){
 return vec3((uv-.5)*viewSize,-1.)*distanceAt(uv);
}
float noise(vec2 p){return fract(52.982*fract(dot(vec2(.06711056,.00583715),p)));}
`
// One depth reconstruction feeds ambient visibility, local reflections
// and a shadow-tested single scattering integral.
const lighting = `
#include <packing>
${coordinates}
uniform sampler2D frame,shadowDepth;
uniform mat4 lightSpace;
uniform mat3 toWorld;
uniform vec3 origin,lightDir,sunColor,fogColor;
uniform vec4 lights[4];
uniform vec2 texel;
uniform float density,night;
float visibility(vec3 p,vec3 n,float phase){
 #if AO > 0
 float occlusion=0.;
 for(int i=0;i<AO;i++){
   float r=(float(i)+.5)/float(AO);
   vec2 offset=vec2(cos(phase),sin(phase))*(.055+.765*r*r)/(-p.z*viewSize);
   vec3 delta=viewPoint(v+offset)-p;
   float d=max(.001,length(delta));
   occlusion+=max(dot(n,delta)/d-.082,0.)*(1.-smoothstep(.05,.81,d));
   phase+=2.39996323;
 }
 return clamp(1.-occlusion*3.23/float(AO),.27,1.);
 #else
 return 1.;
 #endif
}
vec4 reflection(vec3 start,vec3 n,float jitter){
 #if SSR > 0
 float weight=1.-texture2D(frame,v).a;
 if(weight<.019||start.z< -34.||dot(n,normalize(-start))<=.0)return vec4(0.);
 vec3 dir=reflect(normalize(start),n);
 float stepLen=.102+min(.21,-start.z*.017);
 vec3 prev=start+n*.036;
 vec3 pt=prev+dir*(.08+jitter*stepLen);
 vec2 hit=vec2(.5);
 float strength=0.;
 for(int i=0;i<SSR;i++){
   pt+=dir*stepLen;
   if(pt.z>-.07) break;
   hit=.5-pt.xy/(viewSize*pt.z);
   if(any(lessThan(hit,vec2(.002)))||any(greaterThan(hit,vec2(.998))))break;
   float error=-pt.z-distanceAt(hit);
   if(error>.0&&error<.142+stepLen*1.12){
     for(int j=0;j<4;j++){
       vec3 mid=.5*(pt+prev);
       vec2 uv=.5-mid.xy/(viewSize*mid.z);
       if(-mid.z>distanceAt(uv))pt=mid;
       else prev=mid;
     }
     hit=.5-pt.xy/(viewSize*pt.z);
     vec2 edge=min(hit,1.-hit);
     strength=smoothstep(.0,.091,min(edge.x,edge.y))*
          smoothstep(.003,.026,length(v-hit))*(1.-smoothstep(8.,24.,distance(start,pt)));
     break;
   }
   prev=pt;
   stepLen*=1.+3.51/float(SSR);
 }
 return vec4(min(vec3(3.8),texture2D(frame,hit).rgb),strength*weight);
 #else
 return vec4(0.);
 #endif
}
vec3 integrate(vec3 view,float jitter){
 #if VOLUME > 0
 vec3 ray=toWorld*view;
 float width=min(length(ray),52.);
 ray=normalize(ray);
 float angle=max(0.,dot(ray,lightDir));
 float phase=.11+.52*pow(angle,6.)+2.5*pow(angle,46.);
 vec3 sum=vec3(0.);
 float stepLength=width/float(VOLUME);
 for(int i=0;i<VOLUME;i++){
   float travel=(float(i)+jitter)*stepLength;
   vec3 pos=origin+ray*travel;
   vec3 uvw=(lightSpace*vec4(pos,1.)).xyz;
   vec3 edge=min(uvw,1.-uvw);
   float vis=step(uvw.z-.0004,unpackRGBAToDepth(texture2D(shadowDepth,uvw.xy)));
   vis*=smoothstep(.0,.02,min(min(edge.x,edge.y),edge.z));
   float height=.27+.73*exp(-max(pos.y,.0)*.24);
   vec3 scatter=sunColor*(vis*phase*height);
   if(night>.5){
     for(int j=0;j<4;j++){
       vec3 offset=pos-lights[j].xyz;
       float d2=dot(offset,offset);
       float cone=1.-smoothstep(-2.,1.4,offset.y);
       vec3 tint=lights[j].w<0.?vec3(1.,.43,.14):vec3(.69,.85,1.);
       scatter+=tint*abs(lights[j].w)*(.13+.87*cone)*(1.-smoothstep(.4,16.,d2))/(.26+d2);
     }
   }
   sum+=scatter*exp(-density*travel);
 }
 return sum*(density*stepLength)+fogColor*(1.-exp(-density*width*.26));
 #else
 return vec3(0.);
 #endif
}
void main(){
 vec3 p=viewPoint(v);
 vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(.0,.0,1e-8));
 float angle=noise(gl_FragCoord.xy);
 float shadow=p.z < -48.?1.:visibility(p,n,6.283*angle);
 vec4 spec=reflection(p,n,angle);
 vec3 air=integrate(p,angle);
 gl_FragColor=vec4(air+spec.rgb*spec.a,shadow*(1.-spec.a));
}`
const resolve = `
${coordinates}
uniform sampler2D frame,lighting;
uniform vec2 pixel;
void main(){
 vec3 base=texture2D(frame,v).rgb;
 float ref=distanceAt(v);
 vec4 shade=texture2D(lighting,v)*1.5;
 float sum=1.5;
 for(int i=0;i<4;i++){
   vec2 d=vec2(i==0||i==1?1.:-1.,i==0||i==3?1.:-1.);
   vec2 uv=v+d*pixel*.72;
   float weight=1./(1.+86.*abs(ref-distanceAt(uv))/max(ref,.21));
   shade+=texture2D(lighting,uv)*weight;
   sum+=weight;
 }
 shade/=sum;
 gl_FragColor=vec4(base*shade.a+shade.rgb,1.);
}`
// Measure a centre-weighted log average before rendering the hands. History
// stays on the GPU, so the render loop never waits for a readPixels result.
const meter = `
uniform sampler2D frame,history;
uniform float key,base,dt,reset;
void main(){
 float logSum=.0,weights=.0,peaks=.0;
 for(int y=0;y<8;y++)for(int x=0;x<12;x++){
   vec2 st=(vec2(float(x),float(y))+.5)/vec2(12.,8.);
   vec3 rgb=texture2D(frame,st).rgb;
   float l=clamp(dot(rgb,vec3(.2126,.7152,.0722)),.00046,4.);
   float w=1.36-smoothstep(.07,.68,length(st-.5));
   logSum+=log2(l)*w;
   peaks+=smoothstep(.54,3.,l)*w;
   weights+=w;
 }
 float mean=exp2(logSum/weights);
 float target=clamp(base*pow(key/mean,.423),base*.48,base*2.35);
 target/=1.+.39*peaks/weights;
 float past=texture2D(history,vec2(.5)).r*8.;
 float response=1.-exp(-dt*(target<past?5.7:1.75));
 float ev=mix(past,target,max(response,reset));
 gl_FragColor=vec4(ev/8.,peaks/weights,mean,1.);
}`
const bloomDown = `
uniform sampler2D frame,exposure;
uniform vec2 pixel;
uniform float threshold;
void main(){
 vec3 a=texture2D(frame,v+pixel*vec2(-.5,-.5)).rgb;
 vec3 b=texture2D(frame,v+pixel*vec2(.5,.5)).rgb;
 vec3 c=texture2D(frame,v+pixel*vec2(-.5,.5)).rgb;
 vec3 d=texture2D(frame,v+pixel*vec2(.5,-.5)).rgb;
 vec3 f=(a+b+c+d)*.25;
 if(threshold>.5){
   f*=texture2D(exposure,vec2(.5)).r*8.;
   float l=max(f.r,max(f.g,f.b));
   float knee=clamp(l-.37,0.,.91);
   float lift=max(knee*knee*.55,l-.82);
   f=min(f*(lift/max(.001,l)),vec3(7.5));
 }
 gl_FragColor=vec4(f,1.);
}`
const bloomUp = `
uniform sampler2D frame;
uniform vec2 pixel;
void main(){
 vec3 sum=texture2D(frame,v).rgb*4.;
 for(int i=0;i<4;i++){
   vec2 axis=vec2(i==0?1.:i==2?-1.:0.,i==1?1.:i==3?-1.:0.);
   sum+=2.*texture2D(frame,v+axis*pixel).rgb;
   sum+=texture2D(frame,v+(axis+vec2(-axis.y,axis.x))*pixel).rgb;
 }
 gl_FragColor=vec4(sum*.048,1.);
}`
const lens = `
uniform sampler2D film,depthView,exposure,glow;
uniform vec2 reticle,movement;
uniform float flare,lost,clock,lens,aspect,dotEnabled,night;
float noise(vec2 p){return fract(52.982*fract(dot(vec2(.06711056,.00583715),p)));}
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
 vec2 blur=vec2(1./aspect,1.)*lens*(edge*edge*.0065+defocus*.0035+.00039+.012*glitch);
 vec3 col=vec3(0.);
 for(int i=0;i<TAPS;i++){
  float f=float(i);
  vec2 at=q+blur*sqrt(f/float(TAPS))*vec2(sin(f*2.399),cos(f*2.399))+movement*lens*(f/(float(TAPS)-1.)-.5);
  col.r+=texture2D(film,at+shift).r;
  col.g+=texture2D(film,at).g;
  col.b+=texture2D(film,at-shift).b;
 }
 vec2 photometer=texture2D(exposure,vec2(.5)).rg;
 col*=vec3(1.,1.02,1.055)*photometer.r*8./float(TAPS);
 #if TAPS > 4
 if(z<.99999){
   float shadow=0.;
   for(int i=0;i<8;i++){
     float phi=float(i)*2.39996;
     vec2 tap=q+vec2(cos(phi)/aspect,sin(phi))*(.003+.00135*float(i));
     float dz=range-.027/(3.-texture2D(depthView,tap).x*2.991);
     shadow+=smoothstep(.002,.011,dz)*(1.-smoothstep(.026,.073,dz));
   }
   col*=1.-.058*shadow;
 }
 #endif
 vec3 light=texture2D(glow,q).rgb;
 vec3 veil=texture2D(glow,.5-(q-.5)*.51).rgb;
 col+=light*mix(.039,.112,night)*(.57+.43*lens);
 col+=lens*min(veil,.35)*vec3(.014,.021,.022)*edge;
 col+=vec3(.143,.054,.014)*flare*(.21+exp(-6.*length(q-reticle)));
 col+=photometer.g*lens*vec3(.013,.014,.017);
 col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
 float lum=dot(col,vec3(.21,.72,.07));
 col=mix(vec3(lum),col,.79);
 col*=mix(vec3(.84,.95,1.057),vec3(1.035,1.01,.966),smoothstep(.06,.68,lum));
 col+=vec3(.00125,.00162,.00211);
 vec3 rim=smoothstep(vec3(.282,.277,.272),vec3(.346,.341,.336),vec3(r));
 col*=1.-lens*(.27*edge+.73*rim);
 col=mix(col,vec3(lum)*vec3(.59,.67,.72),smoothstep(.17,1.04,lost));
 col=(col+glitch*.12*staticNoise)*(1.-smoothstep(1.75,2.21,lost));
 gl_FragColor=vec4(max(col,vec3(0.)),1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=lens*(noise(gl_FragCoord.xy+fract(clock)*237.)-.5)*.035;
 if(dotEnabled>.5 && length((q-reticle)*vec2(aspect,1.))<.0026)gl_FragColor.rgb=vec3(1.);
}`
export function optics(renderer, cfg, scene, camera, yard) {
  const night = !!cfg.village
  const float = renderer.extensions.has('EXT_color_buffer_float')
  const type = float ? T.HalfFloatType : T.UnsignedByteType
  function target(depth = false) {
    const rt = new T.WebGLRenderTarget(1, 1, { depthBuffer: depth, type })
    if (depth) rt.depthTexture = new T.DepthTexture(1, 1)
    return rt
  }
  const raw = target(true),
    indirect = target(),
    film = target(true)
  const history = [target(), target()],
    bloom = Array.from({ length: 5 }, () => target())
  const tri = new T.BufferGeometry()
  tri.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  )
  tri.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new T.Mesh(tri, null)
  quad.frustumCulled = false
  const scene2d = new T.Scene()
  scene2d.add(quad)
  function pass(src, values, additive = false) {
    return new T.ShaderMaterial({
      vertexShader,
      fragmentShader: 'varying vec2 v;\n' + src,
      uniforms: Object.fromEntries(
        Object.entries(values).map(([k, value]) => [k, { value }]),
      ),
      depthTest: false,
      depthWrite: false,
      transparent: additive,
      blending: additive ? T.AdditiveBlending : T.NoBlending,
    })
  }
  function draw(mat, out) {
    quad.material = mat
    renderer.setRenderTarget(out)
    renderer.render(scene2d, ortho)
  }
  const { sun } = yard
  const viewSize = new T.Vector2(),
    pixel = new T.Vector2()
  const lights = Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0))
  const common = { depth: raw.depthTexture, frame: raw.texture, viewSize }
  const air = pass(lighting, {
    ...common,
    origin: camera.position,
    toWorld: new T.Matrix3(),
    shadowDepth: null,
    lightSpace: sun.shadow.matrix,
    lightDir: sun.position.clone().normalize(),
    sunColor: sun.color
      .clone()
      .multiplyScalar(
        night ? 0.088 : cfg.hall ? 0.41 : cfg.woods ? 0.334 : 0.275,
      ),
    density: night ? 0.032 : cfg.hall ? 0.009 : cfg.woods ? 0.0105 : 0.008,
    night: +night,
    lights,
    fogColor: scene.fog.color.clone().multiplyScalar(night ? 0.45 : 0.29),
  })
  const compose = pass(resolve, {
    ...common,
    lighting: indirect.texture,
    pixel,
  })
  const timing = pass(meter, {
    history: null,
    frame: null,
    base: night ? 1.27 : cfg.hall ? 1.94 : cfg.woods ? 1.27 : 1.13,
    key: night ? 0.014 : cfg.hall ? 0.058 : cfg.woods ? 0.113 : 0.145,
    dt: 0,
    reset: 1,
  })
  const down = pass(bloomDown, {
    frame: null,
    exposure: null,
    pixel: new T.Vector2(),
    threshold: 1,
  })
  const up = pass(bloomUp, { frame: null, pixel: new T.Vector2() }, true)
  const final = pass(lens, {
    film: film.texture,
    depthView: film.depthTexture,
    exposure: null,
    glow: bloom[0].texture,
    movement: new T.Vector2(),
    reticle: new T.Vector2(),
    clock: 0,
    aspect: 1,
    lost: 0,
    lens: 1,
    flare: 0,
    dotEnabled: 0,
    night: +night,
  })
  let prev = 0,
    last = -1,
    quality
  function size(w, h, q) {
    if (q !== quality) {
      air.defines = { AO: q.ao, SSR: q.steps, VOLUME: q.rays }
      final.defines = { TAPS: [3, 5, 7, 9][q.rank] }
      air.needsUpdate = final.needsUpdate = true
      quality = q
    }
    if (q.rank > 0) {
      raw.setSize(w, h)
      indirect.setSize(Math.ceil(w * q.scale), Math.ceil(h * q.scale))
      pixel.set(1 / indirect.width, 1 / indirect.height)
    } else {
      raw.setSize(1, 1)
      indirect.setSize(1, 1)
    }
    film.setSize(w, h)
    for (let i = 0; i < bloom.length; i++) {
      const divisor = 2 ** (i + 1)
      if (i < q.bloom)
        bloom[i].setSize(
          Math.max(1, Math.ceil(w / divisor)),
          Math.max(1, Math.ceil(h / divisor)),
        )
      else bloom[i].setSize(1, 1)
    }
  }
  function world(t) {
    renderer.setRenderTarget(quality.rank ? raw : film)
    renderer.clear()
    renderer.render(scene, camera)
    if (quality.rank) {
      air.uniforms.shadowDepth.value = sun.shadow.map.texture
      air.uniforms.toWorld.value.setFromMatrix4(camera.matrixWorld)
      const h = 2 * Math.tan((camera.fov * Math.PI) / 360)
      viewSize.set(h * camera.aspect, h)
      if (night)
        lights.forEach((v, i) => {
          const a = yard.lanterns[i],
            color = a.room >= 0 ? -0.029 : 0.114
          v.set(a.p.x, a.p.y, a.p.z, color)
        })
      draw(air, indirect)
      draw(compose, film)
    }
    timing.uniforms.reset.value = +(t < last || last < 0)
    timing.uniforms.history.value = history[prev].texture
    timing.uniforms.frame.value = film.texture
    timing.uniforms.dt.value = Math.min(0.12, Math.max(0, t - last))
    last = t
    prev = 1 - prev
    draw(timing, history[prev])
    renderer.setRenderTarget(film)
    renderer.clearDepth()
  }
  function develop(t, aim, reticle, dx, dy, lost, burst) {
    down.uniforms.exposure.value = history[prev].texture
    let src = film
    for (let i = 0; i < quality.bloom; i++) {
      down.uniforms.frame.value = src.texture
      down.uniforms.pixel.value.set(1 / src.width, 1 / src.height)
      down.uniforms.threshold.value = +(i === 0)
      draw(down, bloom[i])
      src = bloom[i]
    }
    for (let i = quality.bloom - 2; i >= 0; i--) {
      up.uniforms.frame.value = src.texture
      up.uniforms.pixel.value.set(1.17 / src.width, 1.17 / src.height)
      draw(up, bloom[i])
      src = bloom[i]
    }
    const u = final.uniforms
    u.exposure.value = history[prev].texture
    u.clock.value = t
    u.lens.value = +(cfg.lens !== false)
    u.lost.value = lost
    u.aspect.value = camera.aspect
    u.movement.value.set(dx * 0.073, dy * 0.083)
    u.dotEnabled.value = +(cfg.dot && aim < 0.7 && !lost)
    u.reticle.value.copy(reticle)
    u.flare.value = Math.min(1, burst.intensity * 0.078)
    draw(final, null)
  }
  function dispose() {
    for (const rt of [raw, indirect, film, ...history, ...bloom]) rt.dispose()
    for (const m of [air, compose, timing, down, up, final]) m.dispose()
    tri.dispose()
  }
  return { world, develop, size, dispose }
}
