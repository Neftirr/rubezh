import * as T from './assets/three.module.min.js'

// Fire and exhaust occupy the same space as the visible muzzle. Envelope,
// turbulence and rotation are sampled once per shot, not per display frame.
export function flame(parent, pos, pistol) {
  const g = new T.Group()
  parent.add(g)
  g.position.copy(pos)
  const uniforms = { age: { value: 10 }, seed: { value: 1 } }
  const vertexShader = `
 varying vec3 objectPos;varying vec3 eyeDir;varying vec3 norm;
 void main(){
   objectPos=position;
   vec4 p=modelViewMatrix*vec4(position,1.);
   eyeDir=-p.xyz;norm=normalMatrix*normal;
   gl_Position=projectionMatrix*p;
 }`
  const air = `
  uniform float age,seed;
  varying vec3 objectPos,eyeDir,norm;
  float hash(vec3 p){
    p=fract(p*vec3(.1031,.11369,.13787));
    p+=dot(p,p.yzx+19.19);
    return fract((p.x+p.y)*p.z);
  }
  float mist(vec3 v){
    vec3 i=floor(v);vec3 f=fract(v);f=f*f*(3.-2.*f);
    vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
    return mix(mix(mix(hash(i),hash(i+x),f.x),mix(hash(i+y),hash(i+x+y),f.x),f.y),
      mix(mix(hash(i+z),hash(i+x+z),f.x),mix(hash(i+y+z),hash(i+x+y+z),f.x),f.y),f.z);
  }
  void main(){
    float facing=max(0.,dot(normalize(norm),normalize(eyeDir)));
    vec3 p=objectPos*2.7+vec3(seed,-age*3.4,age*4.2);
    float n=.66*mist(p)+.34*mist(p*2.88);
 `
  const gas = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader,
    fragmentShader:
      air +
      `
   float t=clamp(.5-objectPos.z*.5,0.,1.);
   float alpha=smoothstep(.03,.78,facing)*(1.-smoothstep(.007,.036,age));
   float heat=max(0.,(1.-t)+n*.9-.41);
   gl_FragColor=vec4(vec3(6.7,2.4,.51)*vec3(heat,heat*heat,pow(heat,3.8)),alpha);
 }`,
  })
  const soot = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader,
    fragmentShader:
      air +
      `
   float edge=smoothstep(0.,.86,facing);
   float a=smoothstep(.245,.73,n)*edge*(1.-smoothstep(.045,.5,age));
   gl_FragColor=vec4(mix(vec3(.18,.19,.207),vec3(.91,.42,.13),exp(-47.*age)),a*.29);
 }`,
  })
  const shell = new T.SphereGeometry(1, 20, 13)
  const jets = new T.Group()
  g.add(jets)
  for (let i = 0; i < 8; i++) {
    const j = new T.Mesh(shell, gas),
      angle = i * 2.4
    j.rotation.set(
      Math.sin(angle) * (i ? 0.88 : 0),
      Math.cos(angle) * (i ? 0.97 : 0),
      0,
    )
    j.scale.setScalar(i ? 0.011 : 0.035)
    j.scale.z = i ? 0.041 + (i % 3) * 0.008 : 0.11
    j.translateZ(-j.scale.z * 0.85)
    jets.add(j)
  }
  const smoke = Array.from({ length: 4 }, () => {
    const v = new T.Mesh(shell, soot)
    g.add(v)
    return v
  })
  g.visible = false
  return (elapsed) => {
    g.visible = elapsed < 0.5
    if (!g.visible) return
    if (elapsed === 0) {
      uniforms.seed.value = Math.random() * 77
      jets.rotation.z = Math.random() * 6.28
      const f = (pistol ? 0.72 : 1) * (0.67 + Math.random() * 0.55)
      jets.scale.set(f, f, f * (0.52 + Math.random()))
    }
    uniforms.age.value = elapsed
    jets.visible = elapsed < 0.036
    smoke.forEach((v, i) => {
      const t = elapsed,
        phase = uniforms.seed.value + i * 2.57
      v.position.set(
        Math.sin(phase + t * 6) * (0.012 + 0.133 * t),
        t * (0.22 + i * 0.056) + 0.012 * Math.cos(phase),
        -0.065 - t * 0.26 - i * (0.029 + t * 0.16),
      )
      const size = (0.016 + i * 0.006 + 0.197 * t) * (pistol ? 0.82 : 1)
      v.scale.set(size, size * 0.86, size * 1.72)
    })
  }
}
