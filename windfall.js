import * as T from './assets/three.module.min.js'
import {elevation} from './valley.js'
const V=T.Vector3,tau=Math.PI*2
// A separate source of variation keeps landscape detail independent of
// the shared positions of solid trunks and the navigation grid.
export function windfall(scene,surface,compact){
 let seed=17641
 const rnd=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296)
 const bark=surface('pine_bark',0xb6a086,.81)
 const p=[],uv=[],colors=[],idx=[]
 const unit=new V(0,1,0),east=new V(1,0,0)
 const at=(x,z,h)=>new V(x,elevation(x,z)+h,z)
 // Sweep tapered sections between the knots. The texture follows the
 // length of the wood, including the split-off ends of fallen trees.
 function limb(points,r0,r1,sides=5,shade=1,split=false){
   const axis=points.at(-1).clone().sub(points[0]).normalize()
   const left=new V().crossVectors(axis,Math.abs(axis.y)>.96?east:unit).normalize()
   const up=new V().crossVectors(axis,left)
   const start=rnd(),hue=rnd()*.29+.71,phase=rnd()*tau
   let length=0
   for(let j=0;j<points.length;j++){
    const q=points[j],a=j/(points.length-1)
    if(j)length+=q.distanceTo(points[j-1])
    const r=T.MathUtils.lerp(r0,r1,a)
    const center=p.length/3
    for(let i=0;i<=sides;i++){
      const angle=i*tau/sides
      const k=r*(1+.11*Math.sin(5*angle+.48*j+phase)+.065*Math.cos(3*angle-phase))
      const A=Math.cos(angle)*k,B=Math.sin(angle)*k
      const cut=split&&a===1?r0*(1.8*Math.max(0,Math.sin(7*angle+phase))**3-.28):0
      p.push(q.x+left.x*A+up.x*B+axis.x*cut,q.y+left.y*A+up.y*B+axis.y*cut,q.z+left.z*A+up.z*B+axis.z*cut)
      const c=hue*shade*(.75+.25*Math.abs(Math.sin(angle*4+phase)))
      colors.push(c,c*.96,c*.92)
      uv.push(start+i/sides*Math.min(1,Math.max(.14,r0*4)),start+(length+cut)*.69)
      if(i<sides&&j){
        const x=center+i-sides-1,y=center+i
        idx.push(x,x+1,y,y,x+1,y+1)
      }
    }
    if(split&&a===1){
      for(let i=1;i<sides-1;i++)idx.push(center,center+i,center+i+1)
    }
   }
 }
 function fork(base,angle,len,r,slope){
   const dx=Math.cos(angle)*len,dz=Math.sin(angle)*len
   const middle=base.clone().add(new V(dx*.49-dz*.086,slope*.59+len*.12,dz*.49+dx*.086))
   const end=base.clone().add(new V(dx,slope,dz))
   limb([base,middle,end],r,.003,len>.62?5:3,.79)
   if(len<.57)return
   for(let s of [-1,1]){
    const stem=middle.clone().lerp(end,rnd()*.59)
    const v=new V(dx*.34+dz*s*.23,len*(rnd()-.55)*.76,dz*.34-dx*s*.23)
    limb([stem,stem.clone().add(v)],r*.32,.0016,3,.65)
   }
 }
 function standing(x,z,r,h,lean,leanZ){
   const bottom=elevation(x,z)-.14
   for(let j=0;j<(h<4?3:7);j++){
     const y=.53+(Math.min(h,8)-.65)*rnd(),t=y/h
     const root=new V(x+lean*t+.06*Math.sin(t*11),bottom+y,z+leanZ*t+.044*Math.sin(t*13))
     const length=r+.19+rnd()**1.8*1.72
     fork(root,rnd()*tau,length,.018+rnd()*.041,length*(rnd()-.62)*.81)
   }
   for(let j=0;j<5;j++){
     const a=(j+rnd()*.7)*tau/5, d=.29+rnd()**2*.83
     const dx=Math.cos(a)*d,dz=Math.sin(a)*d
     const t0=at(x,z,r*1.96)
     const t1=at(x+dx*.34,z+dz*.34,.10)
     const t2=at(x+dx*.76+dz*.135,z+dz*.76-dx*.135,.031)
     const t3=at(x+dx,z+dz,-.028)
     limb([t0,t1,t2,t3],r*.72,.012,5,.75)
   }
 }
 function fallen(x,z,endX,endZ,r){
   const len=Math.hypot(endX-x,endZ-z)
   const n=Math.max(Math.ceil(len/.58),5),points=[]
   for(let i=0;i<=n;i++){
     const k=i/n
     points.push(at(x+(endX-x)*k+.045*Math.sin(k*8),z+(endZ-z)*k+.025*Math.cos(k*10),r*(.73-.26*k)))
   }
   limb(points,r,r*.65,10,1.08,true)
   const angle=Math.atan2(endZ-z,endX-x)
   for(let j=1;j<n;j++){
     const sign=j%2?1:-1
     const branch=angle+sign*(.39+rnd()*1.35)
     fork(points[j],branch,.17+rnd()**1.4*.94,r*(.14+.27*rnd()),rnd()**2*.49)
   }
 }
 function litter(){
   // Individual curved stems with a faded tip. Group into radial tussocks
   // so the spaces between patches and the muddy track remain legible.
   const v=[],c=[],i=[],tint=new T.Color()
   for(let j=0;j<(compact?260:460);j++){
     const x=rnd()*31-15.5,z=rnd()*43-21.5
     if((x>2.65&&x<10.75&&Math.abs(z)<5.7)||(x>5&&z>11))continue
     if(Math.abs(x)<.79+Math.sin(z*1.14)*.36&&rnd()<.86)continue
     const m=.12+rnd()**2*.31,direction=rnd()*tau
     tint.set([0x8c7953,0x6a5939,0x867659,0x988264,0x655b46][j%5])
     for(let k=0;k<19;k++){
       const a=rnd()*tau,dx=Math.sin(a),dz=Math.cos(a)
       const ax=x+dx*rnd()*.29,az=z+dz*rnd()*.28
       const foot=elevation(ax,az)-.036
       const w=.004+.012*rnd(),height=m*(.32+rnd()*.83)
       const bend=.3+rnd()*.87, q=v.length/3
       v.push(ax+dz*w,foot,az-dx*w, ax-dz*w,foot,az+dx*w)
       const tx=ax+dx*height*bend*.31,tz=az+dz*height*bend*.31
       v.push(tx+dz*w*.67,foot+height*.64,tz-dx*w*.67,tx-dz*w*.67,foot+height*.64,tz+dx*w*.67)
       v.push(ax+dx*height*bend+.09*Math.sin(direction),foot+height,az+dz*height*bend+.07*Math.cos(direction))
       i.push(q,q+1,q+2,q+2,q+1,q+3,q+2,q+3,q+4)
       for(const light of [.26,.24,.63,.61,1.28])c.push(light*tint.r,light*tint.g,light*tint.b)
     }
   }
   const g=new T.BufferGeometry()
   g.setIndex(i);g.setAttribute('position',new T.Float32BufferAttribute(v,3))
   g.setAttribute('color',new T.Float32BufferAttribute(c,3))
   g.computeVertexNormals()
   const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
   const mesh=new T.Mesh(g,mat)
   mesh.receiveShadow=true;mesh.userData.decor=true
   scene.add(mesh)
 }
 function finish(){
   for (const log of [
     [-4.16,15.77,-.94,15.11,.17],[1.26,14.4,4.52,12.05,.126],[-1.53,16.51,-3.3,18.48,.112],
     [-1.4,8,-4.7,6.1,.138],[1.18,7.23,1.78,10.03,.095],[2.12,16.38,4.41,16.11,.135],
     [-8.52,-10.07,-5.1,-13.02,.16],[-13.65,7.1,-9.6,6.42,.145],[11,-13,13.3,-17.2,.117],
     [5.26,-9.3,.8,-7.2,.162],[-5.74,-1.45,-6.29,-4.76,.132],[-13.61,18.7,-9.24,16.55,.137]
   ])fallen(...log)
   for(let k=0;k<97;k++){
     const x=rnd()*33-16,z=rnd()*46-23
     if(x>2&&z>-6)continue
     const a=rnd()*tau,l=.5+1.23*rnd()
     fork(at(x,z,.024),a,l,.021+rnd()*.036,.069*rnd())
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(p,3))
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   g.setIndex(idx);g.computeVertexNormals()
   bark.vertexColors=true
   const wood=new T.Mesh(g,bark)
   wood.castShadow=wood.receiveShadow=true
   wood.userData.surface='wood'
   scene.add(wood)
   litter()
 }
 return {standing,finish}
}
