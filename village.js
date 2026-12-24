import * as T from './assets/three.module.min.js'
import { furnishings } from './cottages.js'
import { prop } from './models.js'
import { conifers } from './canopy.js'
const V = T.Vector3, {sin,cos,abs,PI}=Math
const smooth=T.MathUtils.smoothstep
// The house footprints also drive sound, footsteps, drifting snow and AI.
// Gables face the lane. Each cottage connects the street and a side alley.
const houses=[
  [-6,12,6,6,1],[9,8,7,6,-1],[-10,1,7,7,1],
  [7,-5,6,7,-1],[-7,-12,7,6,1],[5,-18,8,6,-1]
]
function clearance(x,z){
 let near=100
 for(const [u,v,w,d] of houses)near=Math.min(near,Math.max(abs(x-u)-w*.5,abs(z-v)-d*.5))
 return near
}
// Run for individual flakes; avoid allocating a destructuring iterator per building.
function roomIndex(x,z,padding=0){
  for(let i=0;i<houses.length;i++){
    const a=houses[i]
    if(abs(x-a[0])<a[2]*.5+padding && abs(z-a[1])<a[3]*.5+padding)return i
  }
  return -1
}
export function indoors(x,z,padding=0){return roomIndex(x,z,padding)>=0}
function villageFloor(x,z){
 const edge=clearance(x,z)
 if(edge<=0)return .0925
 const ground=villageHeight(x,z)
 return edge>=.72?ground:T.MathUtils.lerp(.0925,ground,smooth(edge,0,.72))
}
export function villageHeight(x,z){
 const edge=clearance(x,z)
 if(edge<=0)return -.038
 const track=abs(x-.64*sin(z*.56))
 const ground=.095*sin(.51*x+.48*z)+.053*cos(.79*z-.32*x)+.018*sin(z*2.7+x*3.2)
 const shoulder=smooth(track,1.05,3.8)*(.125+.12*sin(x*.73-z*.19))
 const bank=smooth(Math.max(abs(x)-14,abs(z)-20),0,11)
 return T.MathUtils.lerp(-.038,ground*.62+shoulder+bank*(1.9+1.12*cos(x*.45+z*.51)),smooth(edge,0,1.25))
}
export function village({scene,road,tex,rand,bake,box,bounds,surface,sun,fill,pipe,wire,halo,steel,rust,glow}){
 const dark=surface('weathered_plank_siding',0x91857c,.92)
 const light=surface('weathered_plank_siding',0xb7bdbe,.84)
 const wood=surface('rough_wood',0x76644f,.98)
 const trim=surface('rough_wood',0xc0ad8e,.93)
 const oak=surface('jolcham_oak_bark_01',0x897761,.92)
 const bark=surface('knotted_pine_bark',0x908679)
 const boards=surface('old_wooden_floor_02',0xb7a694,.9)
 const roof=surface('corrugated_iron_02',0x6a777f,.89,.16)
 const snow=surface('snow_02',0xe8effa,.9)
 const stone=surface('stacked_stone_wall',0xb7aba3)
 const worn=surface('rough_plaster_brick_02',0xa89882)
 const metal=surface('metal_plate_02',0x737076,.72,.56)
 const glass=new T.MeshStandardMaterial({color:0x273342,metalness:.31,roughness:.19})
 const ice=new T.MeshStandardMaterial({color:0x8cabc8,roughness:.15,metalness:.17})
 const lampBulb=new T.MeshBasicMaterial({color:new T.Color(7.5,8.35,9.3),fog:false})
 const ember=new T.MeshBasicMaterial({color:new T.Color(2.4,.63,.115)})
 const glowPane=new T.MeshBasicMaterial({color:new T.Color(.158,.066,.021)})
 for(const m of [dark,light,wood,trim,oak,bark,boards])m.name='wood'
 roof.name=metal.name='metal'
 scene.remove(fill)
 const hemi=scene.children.find(o=>o.isHemisphereLight)
 hemi.color.set(0xa6c8ff);hemi.groundColor.set(0x5d6576);hemi.intensity=.23
 scene.fog=new T.FogExp2(new T.Color(.026,.046,.078),.033)
 scene.environmentIntensity=.048
 sun.position.set(8,19,-29)
 sun.color.set(0xabcfff)
 sun.intensity=.68
 // Moon behind layers of fractured cloud, using the same HDR sky as the probe.
 const sky=new T.Mesh(new T.SphereGeometry(90,36,20),new T.ShaderMaterial({
  uniforms:{cloud:{value:tex('sky')},moon:{value:sun.position.clone().normalize()}},
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 dir;uniform vec3 moon;uniform sampler2D cloud;
  void main(){vec3 v=normalize(dir);vec2 st=vec2(atan(v.z,v.x)*.1591549+.5,asin(v.y)*.31831+.5);
  float veil=texture2D(cloud,st).g;
  vec3 horizon=mix(vec3(.032,.054,.084),vec3(.008,.015,.037),smoothstep(.0,.96,v.y));
  float d=distance(moon,v);
  gl_FragColor=vec4((horizon+.46*horizon*veil+vec3(.105,.156,.23)*exp(-d*4.65)*(.34+veil))+
  (1.-smoothstep(.012,.017,d))*vec3(2.,2.55,3.1),1.);}`
 }))
 sky.renderOrder=-5;sky.userData.decor=true;sky.frustumCulled=false
 scene.background=new T.Color(.022,.035,.057)
 scene.add(sky)
 road.onBeforeCompile=s=>{
 s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`
 #include <roughnessmap_fragment>
 vec2 street=vMapUv*5.333-48.;
 float rivulet=abs(street.x-.61*sin(.56*street.y)+.21*crust.g);
 float stain=(1.-smoothstep(.16,.67,abs(rivulet-.67)))*(1.-cover);
 roughnessFactor=mix(mix(.61,.095,stain),.86,cover);
 diffuseColor.rgb*=1.-stain*.37;
 `)
 }
 function obstacle(x,z,w,d,h=3,y=0){
  bounds.push(new T.Box3(new V(x-w/2,y-.12,z-d/2),new V(x+w/2,y+h,z+d/2)))
 }
 // Small details have simple profiles. The timber on the player's path has rounded ends.
 function plank(x,y,z,w,h,d,m,rx=0,ry=0,rz=0,tile=1.86){
  const g=new T.BoxGeometry(w,h,d)
  g.rotateX(rx).rotateY(ry).rotateZ(rz)
  bake(g,m,x,y,z,tile)
 }
 function rod(a,b,r,m,tip=r,sides=8){
   const delta=b.clone().sub(a),center=a.clone().lerp(b,.5)
   const g=new T.CylinderGeometry(tip,r,delta.length(),sides)
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),delta.normalize()))
   bake(g,m,center.x,center.y,center.z,1.28)
 }
 function bank(x,z,w,d,h,base=villageHeight(x,z)){
   const g=new T.SphereGeometry(1,13,7,0,PI*2,0,1.79),p=g.attributes.position
   for(let i=0;i<p.count;i++){
    const a=p.getX(i), b=p.getZ(i), n=.12*sin(a*7+b*9+z)+.12*sin(a*3-b*11-x)
    p.setXYZ(i,a*w*(1+n*.64),h*p.getY(i)*(1+n),b*d*(1+n*.69))
   }
   g.computeVertexNormals()
   bake(g,snow,x,base-.065,z,2.4)
 }
 // Swept bark with a fluted base, fork collars, radial fissures and tapered tips.
 // Anchor the heavy limbs first, then grow much finer branches from their joints.
 function oldOak(x,z){
   const base=villageHeight(x,z)
   const local=(u,y,v)=>new V(u+x,y+base,z+v)
   function limb(pts,r0,r1,steps,sides,level){
    const path=new T.CatmullRomCurve3(pts),frames=path.computeFrenetFrames(steps,false)
    const length=path.getLength()
    const phase=rand()*6.28, indexes=[],pos=[],uv=[],P=new V()
    const points=path.getSpacedPoints(steps)
    for(let i=0;i<=steps;i++){
     const t=i/steps
     const radius=r1+(r0-r1)*Math.pow(1-t,.93)
     for(let j=0;j<=sides;j++){
      const a=PI*2*j/sides
      const fold=sin(5*a+phase+t*2.7)*.078+sin(11*a-phase-t*5)*.043+sin(3*a+phase-3*t)*.092
      const scale=radius*(1+fold+.035*sin(t*53+a*2)+Math.exp(-t*18)*.28)
      P.copy(points[i]).addScaledVector(frames.normals[i],cos(a)*scale).addScaledVector(frames.binormals[i],sin(a)*scale)
      pos.push(P.x,P.y,P.z)
      uv.push(j/sides*Math.max(.26,Math.round(r0*4)),t*length/1.76+phase)
      if(i&&j){const k=i*(sides+1)+j;indexes.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1)}
     }
    }
    const geo=new T.BufferGeometry()
    geo.setIndex(indexes)
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.computeVertexNormals()
    const n=geo.attributes.normal
    for(let i=0;i<=steps;i++){
      const k=i*(sides+1)
      P.fromBufferAttribute(n,k).add(new V().fromBufferAttribute(n,k+sides)).normalize()
      n.setXYZ(k,P.x,P.y,P.z);n.setXYZ(k+sides,P.x,P.y,P.z)
    }
    bake(geo,oak,0,0,0,0)
    if(!level)return
    const count=level===3?5:3
    for(let j=0;j<count;j++){
      const t=.32+.68*(j+rand()*.63)/count
      const origin=path.getPointAt(t),axis=path.getTangentAt(t)
      const yaw=phase+j*2.49+rand()
      const aim=new V(cos(yaw),rand()*.94-.09,sin(yaw)).addScaledVector(axis,.45).normalize()
      const d=(.27+rand()*.24)*length
      let p=origin.clone()
      const sub=[origin]
      for(let k=0;k<4;k++){
        const turn=new V(rand()-.5,rand()-.34,rand()-.5)
        aim.addScaledVector(turn,1.1).normalize()
        p=p.clone().addScaledVector(aim,d*.25)
        sub.push(p)
      }
      const root=Math.max(.006,r0*(1-t*.72)*(.32+rand()*.22))
      limb(sub,root,Math.max(.002,root*.09),level===1?4:8,level===1?3:6,level-1)
    }
   }
   function fork(r,pts,sub=3){limb(pts.map(a=>local(...a)),r,r*.085,25,r>.31?16:9,sub)}
   fork(.82,[[0,-.32,0],[.12,.74,.02],[.04,1.73,-.07],[-.16,2.7,0],[.16,3.8,.12],[.03,4.84,0],[-.4,6.03,.12],[-.14,7.26,0],[-.48,8.5,.51],[-.34,9.43,.2]],0)
   fork(.51,[[.09,2.34,0],[-.59,3.45,.04],[-1.42,3.96,-.01],[-2.08,4.78,.27],[-3.13,5.04,.04],[-3.97,4.88,.18],[-4.97,5.42,.82],[-6.3,5.63,.65]])
   fork(.36,[[.1,3.34,.04],[.92,4.1,.07],[1.37,5.14,0],[2.25,5.35,.27],[3.32,5.68,.7],[3.88,6.69,.67],[5.49,7.43,.86]])
   fork(.31,[[0,4.61,.12],[-.7,5.39,.38],[-1.24,5.82,.85],[-1.33,6.95,1.2],[-2.09,7.66,1.5],[-2.77,8.75,1.4]])
   fork(.29,[[-.04,5.44,0],[.12,6.35,-.61],[1.41,7.12,-.83],[2.29,7.5,-1.34],[3.25,8.64,-1.73],[4,9.62,-1.61]])
   fork(.23,[[-.15,3.09,-.13],[-.58,4.4,-1.31],[-.09,5.48,-2.16],[-1.37,6.22,-3.69],[-2.84,6.17,-4.71]])
   fork(.18,[[.04,4.33,.12],[.73,5.05,1.45],[1.31,5.36,2.28],[2.1,5.13,2.51],[2.8,5.85,3.31]])
   fork(.15,[[-.26,7.27,.1],[-.87,8.12,.22],[-1.21,8.8,.2],[-1.9,9.67,.35],[-2.31,10.43,.17]],2)
   for(let j=0;j<10;j++){
    const a=2.39*j,dir=new V(cos(a),0,sin(a))
    const p=(u,y)=>local(dir.x*u,y,dir.z*u+.11*sin(5*u))
    limb([p(.44,.8+rand()),p(.78,.28),p(1.09,.1),p(1.62,.043),p(1.9+rand(),-.14)],.31,.021,12,8,0)
   }
   obstacle(x,z,1.54,1.43,4)
   prop(scene,'pine_roots',x,base-.17,z,3.26,.78,3.33,-.77)
   bank(x-.34,z-.75,1.7,.97,.37)
 }
 oldOak(.6,2.25)
 const lanterns=[],creaks=[]
 const walls=[dark,light,dark,worn,light,dark]
 function cottage([x,z,w,d,front],id){
  const skin=walls[id], eave=2.94+(id%3)*.17, half=d*.5,
  pitch=.58+(id%2)*.14, angle=Math.atan(pitch), ridge=eave+half*pitch
  const side=x+front*w*.5
  const panel=(X,Y,Z,W,H,D,m=skin,solid=false,tile=2.6)=>box(x+X,Y,z+Z,W,H,D,m,solid,tile)
  const trimBoard=(X,Y,Z,W,H,D,m=wood,rx=0)=>plank(x+X,Y,z+Z,W,H,D,m,rx)
  panel(0,.01,0,w,.165,d,boards,false,2.38)
  panel(0,eave-.07,0,w,.16,d,wood,false,2.1)
  creaks.push(new V(side,1.3,z))
  for(let i=0;i<5;i++)trimBoard(0,eave-.23,(i-2)*(d-.32)/4,w-.12,.18,.15)
  for(const s of [-1,1]){
    const face=s*w*.5
    // Gable walls with narrow raised stiles and a lintel above each front door.
    const facing=s===front
    if(facing){
      for(const a of [-1,1])panel(face,eave*.5,a*(half+.89)*.5,.23,eave,half-.89,skin,true)
      panel(face,(eave+2.35)/2,0,.23,eave-2.35,1.78)
      for(const a of [-1,1]){
        trimBoard(face,1.18,a*.855,.32,2.36,.137,trim)
        trimBoard(face+s*.18,1.22,a*.885,.087,2.44,.176,wood)
      }
      trimBoard(face,2.345,0,.43,.157,1.99,trim)
      trimBoard(face+s*.12,2.464,0,.35,.103,2.21)
      // Door leaf secured against the wall, with cross braces and forged straps.
      const hinge=half>3?1:-1
      trimBoard(face+s*.18,1.185,hinge*1.76,.085,2.176,1.43,dark)
      for(const yy of [.37,1.91]){
        trimBoard(face+s*.237,yy,hinge*1.76,.048,.125,1.37)
        trimBoard(face+s*.27,yy,hinge*1.39,.027,.063,.76,metal)
      }
      trimBoard(face+s*.24,1.15,hinge*1.76,.055,.107,1.92,trim,-hinge*.83)
      pipe(side+s*.27,1.12,z+hinge*2.26,.051,.098,metal,'x')
      for(let j=0;j<3;j++)
        panel(face+s*(.23+.257*j),.045-.03*j,0,.256,.11,2.27,wood)
    }else{
      panel(face,eave*.5,0,.23,eave,d,skin,true)
      for(let j=0;j<4;j++)trimBoard(face+s*.13,eave*.5,(j-1.5)*(d-.52)/3,.085,eave,.13)
    }
    const tri=new T.BufferGeometry()
    const vertices=[0,0,-half,0,0,half,0,half*pitch,0]
    tri.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    tri.setAttribute('uv',new T.Float32BufferAttribute([0,0,d/2.5,0,d/5,half*pitch/2.5],2))
    tri.setIndex(s===1?[0,2,1]:[0,1,2])
    tri.computeVertexNormals()
    bake(tri,skin,x+face,eave,z,0)
    trimBoard(face,eave,0,.32,.19,d+.36)
    for(let j=-2;j<=2;j++){
      const length=(half-abs(j*.86))*pitch
      trimBoard(face+s*.041,eave+length*.5,j*.86,.13,length,.092)
    }
    const roofD=half+.52, roofLen=roofD/Math.cos(angle)
    trimBoard(0,ridge-roofD*pitch*.5,s*roofD*.5,w+1,.18,roofLen,roof,s*angle)
    // Slabs of settling snow with broken edges, independent from the corrugation.
    const cap=new T.BoxGeometry(w+1.09,.162,roofLen+.12,22,1,14), p=cap.attributes.position
    for(let j=0;j<p.count;j++){
      const u=p.getX(j),v=p.getZ(j)
      p.setY(j,p.getY(j)+.026*sin(3.21*u+v)+.018*cos(4.39*v-2*u)+.03*sin(5*u+6*v))
      p.setZ(j,v+.039*sin(9.78*u)+.014*cos(21*u))
    }
    cap.computeVertexNormals()
    bake(cap.rotateX(s*angle),snow,x,ridge-roofD*pitch*.5+.214,z+s*(roofD*.5+.07),2.3)
    const edge=ridge-roofD*pitch
    trimBoard(0,edge-.025,s*roofD,w+1.07,.23,.112)
    trimBoard(0,edge-.168,s*roofD,w+1.1,.084,.144,metal)
    for(let a of [-1,1]){
      trimBoard(a*(w*.5+.46),ridge-roofD*pitch*.5-.122,s*roofD*.5,.135,.235,roofLen+.17,wood,s*angle)
      trimBoard(a*(w*.5+.46),ridge-roofD*pitch*.5+.035,s*roofD*.5,.15,.076,roofLen+.22,trim,s*angle)
    }
    for(let j=0;j<11;j++)trimBoard((j-5)*(w+.51)/10,edge-.05,s*(half+.22),.109,.141,.87,wood,s*angle)
    for(let j=0;j<23;j++){
      const X=x+(rand()-.5)*(w+.98),Z=z+s*(roofD+.035)
      const length=.05+rand()**3*.49
      rod(new V(X,edge-.16,Z),new V(X+.008,edge-.16-length,Z+.009),.014+length*.048,ice,.001,5)
    }
    for(const a of [-1,1]){
       trimBoard(a*(w*.5-.071),eave*.5,s*half,.249,eave,.344)
       trimBoard(a*(w*.5-.071),.18,s*half,.31,.29,.385,stone)
    }
    // A second exit opens to the lane behind the house. The other bay is a deep window.
    const exit=s===(id%2===0?-1:1)
    if(exit){
      for(const a of [-1,1]){
       panel(a*(w*.5+.92)*.5,eave*.5,s*half,w*.5-.92,eave,.21,skin,true)
       trimBoard(a*.89,1.16,s*half,.136,2.32,.33,trim)
      }
      panel(0,(eave+2.31)/2,s*half,1.84,eave-2.31,.21)
      trimBoard(0,2.31,s*half,2.04,.156,.39)
      trimBoard(0,.065,s*(half+.23),2.04,.13,.51,wood)
    }else{
      const sill=1.03,head=2.29,slot=.88
      for(const a of [-1,1]){
        const mid=a*w*.244
        panel(mid,sill*.5,s*half,slot*2,sill,.212,skin,true)
        panel(mid,(eave+head)*.5,s*half,slot*2,eave-head,.212)
        for(const b of [-1,1]){
         trimBoard(mid+b*slot,1.67,s*half,.117,1.48,.33,trim)
         trimBoard(mid+b*.31,1.67,s*half,.046,1.24,.099)
        }
        trimBoard(mid,1.71,s*half,slot*2,.056,.1)
        trimBoard(mid,sill,s*half,2.02,.087,.43)
        trimBoard(mid,head,s*half,2.02,.126,.42)
        trimBoard(mid,sill+.05,s*(half+.142),1.85,.042,.148,snow)
        if(a*front<0){
          trimBoard(mid,1.668,s*half,1.76,1.26,.027,id%3===0?glowPane:glass)
          for(let j of [-1,1])plank(x+mid,1.61+j*.27,z+s*(half+.179),1.97,.145,.082,wood,0,0,.17*j-.18)
        }
      }
      const center=w*.244-slot
      panel(0,eave*.5,s*half,center*2,eave,.215,skin,true)
      for(let a of [-1,1]){
        const len=w*.5-(w*.244+slot)
        panel(a*(w-len)*.5,eave*.5,s*half,len,eave,.214,skin,true)
      }
    }
    for(let j=0;j<3;j++)bank(x+front*(j-1)*2.1,z+s*(half+.48),1.41,.46,exit&&j===1?.089:.22+rand()*.31,-.014)
  }
  trimBoard(0,ridge+.14,0,w+1.32,.25,.25,snow)
  const flueX=x-front*(w*.5-1.02), flueZ=z+1.34
  box(flueX,ridge+.11,flueZ,.47,2.50,.52,worn,false,.97)
  box(flueX,ridge+1.34,flueZ,.62,.18,.64,stone)
  box(flueX,ridge+1.47,flueZ,.63,.091,.65,snow)
  const stoveY=.093
  prop(scene,'barrel_stove',flueX,stoveY,flueZ,.78,1.52,.79,front*PI*.5)
  obstacle(flueX,flueZ,.81,.82,1.7)
  pipe(flueX,(1.47+eave)/2,flueZ,.097,eave-1.43,metal)
  const tableX=x-front*(w*.5-.91)
  prop(scene,'painted_wooden_table',tableX,.093,z-1.26,.93,.81,1.56,PI)
  obstacle(tableX,z-1.26,.92,1.56,.95)
  prop(scene,'painted_wooden_chair_01',tableX+front*.77,.093,z-1.52,.48,.89,.54,front*1.7+rand()*.82)
  prop(scene,'wooden_bucket_02',tableX+front*.12,.91,z-1.756,.29,.298,.29)
  if(id%2===0)prop(scene,'painted_wooden_shelves',x+front*(w*.5-.47),.094,z+1.95,.47,1.96,1.43,front*PI*.5)
  else prop(scene,'wooden_military_crate',x+front*(w*.5-.8),.093,z-2.1,.84,.59,1.1,rand()*.48)
  const shelfZ=z+(id%2===0?1.95:-2.1)
  obstacle(x+front*(w*.5-.59),shelfZ,.87,1.19,id%2===0?1.97:.68)
  // Low kerosene wick and a warm pool of light under the ceiling.
  const lx=tableX+front*.18,lz=z-.94
  pipe(lx,1.012,lz,.073,.19,metal)
  pipe(lx,1.192,lz,.052,.17,ember)
  pipe(lx,1.295,lz,.084,.04,metal)
  halo(scene,lx,1.2,lz,1.12,0xff963f).material.opacity=.32
  lanterns.push({p:new V(lx,1.27,lz),color:0xffac62,power:4.7,range:4.85,room:id})
  const outside=x-front*(w*.5+.34)
  const ladder=prop(scene,'wooden_ladder_02',outside,.072,z-.2,.59,3.8,.145,front*PI*.5)
  ladder.rotation.order='ZXY';ladder.rotation.z=-front*.127
  ladder.position.x-=front*.38
 }
 houses.forEach(cottage)
 // Sagging service lines and caged luminaires. The iron loop is attached to
 // the arm, while the power cable runs between the pole insulators.
 let prev
 function streetlamp(x,z,sign,y=3.48){
   const u=x+sign*1.41,base=villageHeight(x,z)
   const top=y+1.14
   rod(new V(x,base-.29,z),new V(x,top+.51,z),.142,wood,.11,11)
   obstacle(x,z,.29,.29,top)
   bank(x,z,.74,.57,.29)
   plank(x,y+1.04,z,1.56,.117,.148,wood)
   for(let j of [-1,1]){
    pipe(x+j*.66,top+.07,z,.043,.23,metal)
    for(let i=0;i<3;i++)pipe(x+j*.66,top+.065+i*.042,z,.074,.032,glass)
    if(prev)wire(prev[0]+j*.66,prev[1]+.135,prev[2],x+j*.66,top+.135,z,1.38)
   }
   prev=[x,top,z]
   plank(x+.755*sign,y+.826,z,1.725,.093,.13,wood)
   rod(new V(x,y+.13,z),new V(x+sign*.94,y+.82,z),.044,metal)
   for(let j=0;j<7;j++){
    const ring=new T.TorusGeometry(.026,.006,5,8)
    ring.scale(1,1.47,1).rotateY(j%2*PI*.5)
    bake(ring,metal,u,y+.79-j*.063,z)
   }
   const at=(topR,baseR,Y,h,m)=>bake(new T.CylinderGeometry(topR,baseR,h,12),m,u,y+Y,z,.45)
   at(.071,.207,.285,.18,metal)
   at(.21,.21,.19,.037,metal)
   at(.18,.162,-.209,.067,metal)
   at(.078,.08,0,.346,lampBulb)
   for(let j=0;j<6;j++){
     const a=j*PI/3
     pipe(u+.143*cos(a),y,z+.143*sin(a),.011,.396,metal)
   }
   halo(scene,u,y,z,1.74,0xc0ddff).material.opacity=.21
   lanterns.push({p:new V(u,y-.26,z),color:0xe1ecff,power:17.2,range:8.6,room:-1})
   creaks.push(new V(u,y,z))
 }
 streetlamp(3.21,15.32,-1,3.36)
 streetlamp(2.94,5.7,-1,3.32)
 streetlamp(2.62,-9.6,-1,3.72)
 streetlamp(-3.87,-18.68,1,3.18)
 prev=null
 streetlamp(-3.23,5.06,1,3.12)
 streetlamp(-4.42,-5.24,1,3.24)
 streetlamp(-13,-12.1,1,3.46)
 wire(-3.23,4.59,5.06,2.94,4.73,5.7,1.46)
 wire(3.21,4.45,15.32,-4.18,3.31,15.1,.69)
 // Only the closest light pools overlap the player. Keep a fixed light count
 // and fade on distance rather than recompiling PBR programs at every corner.
 const locals=Array.from({length:4},()=>new T.PointLight(0xe4efff,0,9))
 const cone=new T.SpotLight(0xeaf0ff,0,10,1.04,.74,2)
 cone.castShadow=true;cone.shadow.mapSize.set(512,512)
 cone.shadow.normalBias=.018;cone.shadow.bias=-.0002;cone.shadow.camera.near=.21
 scene.add(...locals,cone,cone.target)
 let oldCone=null
 function lighting(pos,clock,rank){
   sky.position.copy(pos)
   const room=roomIndex(pos.x,pos.z)
   for(const src of lanterns){
     const d=pos.distanceTo(src.p)
     src.weight=src.power/(2+d*d)*(.27+.73*smooth(20-d,0,12))
     if(room>=0&&src.room===room)src.weight*=4
   }
   lanterns.sort((a,b)=>b.weight-a.weight)
   const closest=lanterns.find(a=>a.room===-1)
   const lvl=smooth(12-pos.distanceTo(closest.p),0,6)
   if(closest!==oldCone){cone.shadow.needsUpdate=true;oldCone=closest}
   cone.position.copy(closest.p);cone.target.position.copy(closest.p);cone.target.position.y=-1
   cone.intensity=rank>=2?17*lvl:0
   cone.castShadow=rank>=2
   for(let i=0;i<locals.length;i++){
    const a=lanterns[i],lamp=locals[i],candle=a.room!==-1
    const flicker=candle?1+.07*sin(8.92*clock+a.p.z)+.043*sin(17.2*clock+a.p.x):1
    lamp.position.copy(a.p);lamp.color.set(a.color)
    lamp.distance=a.range
    lamp.intensity=a.power*flicker*(a===closest&&rank>=2?.46:1)*smooth(17-pos.distanceTo(a.p),0,9)
   }
 }
 // Scattered boards and a rubber cable break up the centre of the trail.
 const planks=[]
 for(let i=-21;i<36;i++){
   const Z=i*.43+.12,X=.57*sin(.56*Z)+.16*cos(1.7*Z)
   if((Z>-.1&&Z<4)||rand()<.23||indoors(X,Z,.61))continue
   const span=.68+rand()*.63
   const dx=villageHeight(X+span*.5,Z)-villageHeight(X-span*.5,Z)
   const dz=villageHeight(X,Z+.12)-villageHeight(X,Z-.12)
   const y=villageHeight(X,Z)-.011+rand()*.037
   plank(X,y,Z,span,.06,.154+rand()*.103,rand()<.8?wood:trim,-dz/.24,(rand()-.5)*.24,dx/span)
   planks.push([X,Z,span*.5])
 }
 const cableMat=new T.MeshStandardMaterial({color:0x682516,roughness:.48})
 const line=[]
 for(let i=0;i<=70;i++){
   const t=i/70,z=21.4-6.1*t,x=-.71-.58*sin(5*t)-1.96*t*t+.117*cos(27*t)
   line.push(new V(x,villageHeight(x,z)+.029,z))
 }
 bake(new T.TubeGeometry(new T.CatmullRomCurve3(line),98,.016,7),cableMat,0,0,0)
 prop(scene,'portable_generator',-3.85,.13,15.64,1,.78,.72,.24)
 obstacle(-3.85,15.64,.92,.75,.86)
 // Stacked logs, mossed masonry and split rail enclosures at lane edges.
 function pile(x,z,n){
   const y=villageHeight(x,z)
   for(let j=0;j<n;j++){
    const r=.125+rand()*.034,len=2.2+rand()*.24
    for(let i=0;i<3-(j===n-1?1:0);i++){
      const X=x+(i-(j===n-1?.5:1))*.269,Y=y+.102+j*.243
      rod(new V(X,Y,z-len*.5),new V(X+.033,Y+.09,z+len*.5),r,bark,r*.85,10)
      pipe(X+.033,Y+.09,z+len*.5+.002,r*.74,.012,trim,'z')
    }
   }
   bank(x,z,.4,1.31,.148,y+n*.244+.024)
   for(const side of [-1,1])for(const end of [-1,1])pipe(x+side*.441,y+n*.117,z+end*.88,.04,n*.272+.17,wood)
   obstacle(x,z,.9,2.54,y+n*.244)
 }
 pile(-1.61,16.86,3)
 pile(4.29,8.52,5)
 pile(-5.65,1.35,4)
 pile(2.83,-5.8,4)
 function fence(x,z,width,rotate,rock=false){
  const n=Math.ceil(width/1.94)
  for(let i=0;i<=n;i++){
    const t=-width*.5+width*i/n
    const X=x+(rotate?0:t),Z=z+(rotate?t:0)
    const y=villageHeight(X,Z)
    if(!rock)rod(new V(X,y-.16,Z),new V(X+.05*rand(),y+1.11+rand()*.2,Z+.06),.078,wood,.069)
    if(i===n)continue
    const d=width/n
    const u=X+(rotate?0:d*.5),v=Z+(rotate?d*.5:0),a=rotate?PI*.5:0
    if(rock){
      box(u,y+.275,v,rotate?.52:d,.82,rotate?d:.52,stone,false,1.87)
      bank(u,v,rotate?.282:d*.63,rotate?d*.63:.282,.21,y+.69)
    }else{
      for(let j=0;j<2;j++)plank(u,y+.48+j*.45,v,d+.08,.126,.069,wood,0,a,.021*(rand()-.5))
      for(let j=0;j<9;j++){
       if(rand()>.74)continue
       const q=d*((j+.5)/9-.5)
       plank(u+(rotate?-.066:q),y+.52,v+(rotate?q:.066),.166,.89+rand()*.56,.038,dark,0,a,(rand()-.5)*.22)
      }
    }
  }
  const thick=rock?.51:.15
  obstacle(x,z,rotate?thick:width,rotate?width:thick,rock?.76:1.26)
 }
 fence(-1.98,10.38,4,true,true)
 fence(5.47,13.63,4.46,false)
 fence(11.13,15.55,5.1,true)
 fence(-11.4,6.6,5.3,false)
 fence(-3.14,-1.62,4.4,true)
 fence(11.9,-1.98,4,false,true)
 fence(-10.21,-6.34,6.1,false)
 fence(6.7,-10.63,5.91,false,true)
 fence(-3.66,-17.32,3.5,true)
 for(const s of [-1,1]){
  fence(16.05*s,0,44,true)
  fence(0,22*s,32,false)
 }
 // The old well marks the junction, visible from every entrance on the north side.
 const wx=-.82,wz=-8.67
 for(let row=0;row<5;row++){
  for(let j=0;j<15;j++){
   const a=PI*2*(j+row*.5)/15
   plank(wx+.87*cos(a),row*.168+.077,wz+.87*sin(a),.28,.182,.359,stone,.01,-a)
  }
 }
 for(const s of [-1,1]){
  pipe(wx+s*.93,1.21,wz,.092,2.52,wood)
  plank(wx,2.44,wz+s*.54,2.56,.116,1.34,dark,s*.56)
  plank(wx,2.517,wz+s*.54,2.59,.094,1.35,snow,s*.56)
 }
 pipe(wx,1.61,wz,.132,2.3,wood,'x')
 for(let j=0;j<12;j++)pipe(wx+j*.019,1.61,wz,.151,.018,trim,'x')
 pipe(wx,.82,wz+.14,.018,1.57,trim)
 pipe(wx,.01,wz,.812,.062,glass)
 obstacle(wx,wz,2.11,2.08,.88)
 prop(scene,'wooden_bucket_02',wx-.29,.85,wz+.77,.39,.38,.372,1.24)
 const trees=conifers(scene)
 function pine(x,z,h,near){
   const y=villageHeight(x,z)
   const lean=(rand()*1.34-.72)*Math.min(1,h/6), radius=h*(.008+rand()*.006)
   rod(new V(x,y-.47,z),new V(x+lean,h+y,z),radius,bark,.026,near?10:6)
   trees.add(x,z,h,lean,near,y)
   if(near){
     if(abs(x)<16&&abs(z)<22)obstacle(x,z,radius*2,radius*2,4.23)
     for(let j=0;j<9;j++){
       const a=j*2.39,l=(.2+rand()*.71)*Math.min(1,h/4.7),k=(.57+rand()*2.9)*Math.min(1,h/4.9)
       rod(new V(x+k*lean/h,y+k,z),new V(x+cos(a)*l+k*lean/h,y+k+rand()*Math.min(.45,h*.09),z+sin(a)*l),Math.min(.032,h*.007),bark,.009,5)
     }
     bank(x,z,.64,.68,.28)
   }
 }
 for(const [x,z,h] of [[3.31,16.9,14.4],[4.62,16.03,7.83],[-3.4,18.42,12.4],[-8,17.41,14.67],[12.72,12.3,12.1],[-13.73,15.77,16.52],[-5.48,6.81,10.26],[4.75,2.58,18],[-13.23,-4.76,13.71],[12.54,-8.07,10.17],[-12.56,-15,14.96],[-2.41,-13.7,13.2],[-7,-18,11],[10.49,-14,18.31],[-12,8.34,14.9],[13.62,1.71,12.52],[13.66,18.41,16.85],[8.65,14.96,9.5]])pine(x,z,h,true)
 for(let i=0;i<364;i++){
   const a=i*2.39996,u=cos(a),v=sin(a),dist=(1+rand()**1.5*1.41)/Math.max(abs(u)/17,abs(v)/23.3)
   pine(u*dist,v*dist,9+rand()*17,false)
 }
 // Fir saplings use the near canopy with a tighter spread.
 for(const [x,z,h] of [[2.03,16.16,1.36],[3.58,12.47,2.76],[-2.52,14.83,1.26],[-11.46,13.16,2.54],[11.3,-4.27,3.8],[-1.45,-1.56,1.96],[-4.43,-8.49,1.89],[6.68,-12.1,2.38],[5.3,-.56,2.04],[-5.32,-16.5,2.63]])pine(x,z,h,true)
 trees.finish()
 for(let j=0;j<47;j++){
   const a=j*2.39,x=(13+rand()*3)*cos(a),z=(19+rand()*3)*sin(a)
   if(indoors(x,z,.92))continue
   bank(x,z,.69+rand()*.96,.94+rand(),.27+rand()*.54)
 }
 for(const [i,[x,z]] of [[2.82,17.83],[-3.31,17.5],[4.72,12.33],[-5.46,7.38],[5.25,.25],[-7.85,-5.18],[-1.31,-4.35],[-2.46,1.15],[-9.26,-18.54],[11.11,-9.6],[11.4,2.68],[10.92,-18.6]].entries()){
   const y=villageHeight(x,z),s=.73+rand()*.95
   const sprig=prop(scene,'dry_branches_medium_01',x,y-.09,z,s,.43+rand()*.52,s*.82,rand()*6.28)
   sprig.traverse(o=>{if(o.isMesh)o.userData.decor=true})
   if(i%2===0)prop(scene,'tree_stump_01',x+.31,y-.16,z,.71,.78,.62,rand()*6.28)
   bank(x+.34,z,.54,.67,.26)
 }
 // Distant eaves, shafts and silhouettes visible above the garden gates.
 for(let j=0;j<14;j++){
  const along=j<8,side=j%2===0?1:-1
  const X=along?side*(21.9+rand()*6):Math.floor((j-8)/2)*11-11
  const Z=along?Math.floor(j/2)*13-20:side*(27.3+rand()*5)
  const h=4.4+rand()*1.63
  plank(X,h*.5,Z,7,h,7.5,dark)
  for(const s of [-1,1])plank(X,h+.83,Z+s*1.97,7.97,.25,4.72,snow,s*.58)
  plank(X+2,h+1.06,Z,.57,4.2,.51,stone)
  if(j%3)plank(X-side*3.53,h-1.6,Z,.04,1.06,.94,glowPane)
 }
 furnishings(houses,{bake,plank,rod,pipe,wood,trim,dark,metal,bark})
 return {lighting,height:villageFloor,lanterns,creaks,roomIndex,room:(x,z)=>indoors(x,z),surfaceAt(x,z,amount){
   if(indoors(x,z,.17)||planks.some(([u,v,r])=>abs(z-v)<.123&&abs(x-u)<r))return 'wood'
   if(amount>.43)return 'snow'
   return 'mud'
 }}
}
