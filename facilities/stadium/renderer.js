import {coverAt} from '../../landcover.js';
import {createStadiumSurface} from './surface.js';
// Morandi reading of the orthophoto colours: red track, pink / teal aprons, cream seats.
const COLORS={turf:0x7fa06c,dust:0x94655c,track:0xa9625c,track2:0xb3716a,pink:0xd2a79e,teal:0x7fb0a4,green:0x9cc099,sand:0xd3c4a0,seat:0xe2dac5,tread:0xa89777,riser:0xcfc5ae,step:0xd6d0c0,concrete:0xcbc6ba,court:0x8f8f87,
 asphalt:0x5d6465,line:0xf3efe6,roof:0xe9e7e0,soffit:0xd9d6cc,trim:0xd8d5cb,white:0xe6e2d8,glass:0x7f9ba1,goal:0xf4f2ec,metal:0x7b8884,parapet:0xdcd7ca,verge:0x829a62,lamp:0xf6efd8};
const GRAINED=new Set(['turf','dust','track','track2','pink','teal','green','sand','court','concrete','asphalt','tread']);
export function addStadium(THREE,scene,campus,terrain){
 const surface=createStadiumSurface(campus,terrain);if(!surface)return null;
 const data=campus.stadium,base=surface.base,group=new THREE.Group(),blockers=[];group.name='stadium';scene.add(group);
 // Weathered paint: soft large patches plus grain, shared by all paving (12 m repeat).
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const g=canvas.getContext('2d');g.fillStyle='#f4f4f4';g.fillRect(0,0,512,512);let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
 for(let i=0;i<70;i++){const r=14+rnd()*46,x=rnd()*512,y=rnd()*512,dark=rnd()<.5;for(const ox of[-512,0,512])for(const oy of[-512,0,512]){if(x+ox<-r||x+ox>512+r||y+oy<-r||y+oy>512+r)continue;const f=g.createRadialGradient(x+ox,y+oy,0,x+ox,y+oy,r);f.addColorStop(0,dark?'rgba(150,150,150,.2)':'rgba(255,255,255,.3)');f.addColorStop(1,'rgba(200,200,200,0)');g.fillStyle=f;g.fillRect(x+ox-r,y+oy-r,2*r,2*r);}}
 for(let i=0;i<9000;i++){g.fillStyle=rnd()<.5?'rgba(90,90,90,.09)':'rgba(255,255,255,.13)';g.fillRect(rnd()*512,rnd()*512,2,2);}
 const grain=new THREE.CanvasTexture(canvas);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.colorSpace=THREE.SRGBColorSpace;grain.anisotropy=8;
 const mats={},mat=k=>mats[k]??=(()=>{const m=new THREE.MeshStandardMaterial({color:COLORS[k]??0xcccccc,roughness:k==='glass'?.35:.92,side:THREE.DoubleSide,map:GRAINED.has(k)?grain:null});
  if(k==='soffit')m.emissive.setHex(0x46443d);   // the lawn's green bounce light would tint the underside
  if(k==='line')Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  if(k==='glass'||k==='lamp'){m.userData.nightGlow=true;m.userData.glowStrength=k==='lamp'?1:.5;}return m;})();
 const mesh=(k,p,name,extra={})=>{const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));if(GRAINED.has(k)){const uv=new Float32Array(p.length/3*2);for(let i=0;i<p.length/3;i++){uv[2*i]=p[3*i]/12;uv[2*i+1]=p[3*i+2]/12;}geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));}
  geo.computeVertexNormals();const m=new THREE.Mesh(geo,mat(k));m.name=name;m.receiveShadow=true;m.castShadow=!!extra.cast;group.add(m);if(extra.block)blockers.push(m);return m;};
 const lift=(v,up)=>{const p=new Array(v.length);for(let o=0;o<v.length;o+=9){const t=[0,3,6].map(k=>[v[o+k],v[o+k+1]+base,v[o+k+2]]);if(up&&(t[1][2]-t[0][2])*(t[2][0]-t[0][0])-(t[1][0]-t[0][0])*(t[2][2]-t[0][2])<0)t.reverse();for(let i=0;i<9;i++)p[o+i]=t[i/3|0][i%3];}return p;};
 for(const[k,v]of Object.entries(data.surfaces)){
  if(k!=='grass'){mesh(k,lift(v,true),'stadium-'+k);continue;}
  // The banks continue the terrain's ground cover colours and are shaded with averaged normals like it.
  const p=lift(v,true),geo=new THREE.BufferGeometry(),colors=[],color=new THREE.Color();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.computeVertexNormals();
  const n=geo.attributes.normal.array,sum=new Map(),key=i=>Math.round(p[i]*50)+','+Math.round(p[i+2]*50);
  for(let i=0;i<p.length;i+=3){const k2=key(i),a=sum.get(k2)||[0,0,0];for(let j=0;j<3;j++)a[j]+=n[i+j];sum.set(k2,a);}
  for(let i=0;i<p.length;i+=3){const a=sum.get(key(i)),l=Math.hypot(...a)||1;for(let j=0;j<3;j++)n[i+j]=a[j]/l;const x=p[i],z=p[i+2];color.setHex({forest:0x65815a,flowers:0x9d9270,weeds:0x8d9c66}[coverAt(x,z)]||0x85bb78).multiplyScalar(1+Math.sin(x*.31+z*.19)*.025);colors.push(color.r,color.g,color.b);}
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,vertexColors:true,side:THREE.DoubleSide}));m.name='stadium-grass';m.receiveShadow=true;group.add(m);blockers.push(m);
 }
 for(const[k,v]of Object.entries(data.faces))mesh(k,lift(v,k==='line'||k==='roof'||k==='verge'),'stadium-face-'+k,{cast:['roof','concrete'].includes(k),block:['roof','riser','concrete'].includes(k)});
 // Prisms, rails and flood lights: one merged mesh per colour.
 const buffers={},push=(k,...pts)=>{const b=buffers[k]??=[];for(const q of pts)b.push(q[0],q[1],q[2]);};
 const hexa=(k,lo,hi)=>{const n=lo.length;for(let i=0;i<n;i++){const j=(i+1)%n;push(k,lo[i],lo[j],hi[j],lo[i],hi[j],hi[i]);}for(let i=1;i<n-1;i++){push(k,hi[0],hi[i],hi[i+1]);push(k,lo[0],lo[i+1],lo[i]);}};
 for(const b of data.boxes)hexa(b.m,b.p.map(([x,z])=>[x,base+b.y0,z]),b.p.map(([x,z])=>[x,base+b.y1,z]));
 const beam=(k,a,b,ha,hb,w,y0,y1)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=(b[1]-a[1])/l*w/2,nz=-(b[0]-a[0])/l*w/2,ring=[[a[0]+nx,a[1]+nz,ha],[b[0]+nx,b[1]+nz,hb],[b[0]-nx,b[1]-nz,hb],[a[0]-nx,a[1]-nz,ha]];hexa(k,ring.map(([x,z,h])=>[x,base+h+y0,z]),ring.map(([x,z,h])=>[x,base+h+y1,z]));};
 for(const r of data.rails){const l=Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]);
  if(r.k==='parapet'){beam('parapet',r.a,r.b,r.h[0],r.h[1],.14,-.05,.95);continue;}
  for(const y of[.5,1])beam('metal',r.a,r.b,r.h[0],r.h[1],.05,y-.03,y+.02);
  for(let k=0,n=Math.max(1,Math.round(l/1.8));k<n;k++){const u=k/n,x=r.a[0]+(r.b[0]-r.a[0])*u,z=r.a[1]+(r.b[1]-r.a[1])*u,h=r.h[0]+(r.h[1]-r.h[0])*u;beam('metal',[x-.025,z],[x+.025,z],h,h,.05,-.05,1);}}
 const centre=data.arrival;for(const[x,z,h]of data.lamps){const dx=centre[0]+20-x,dz=centre[1]-z,l=Math.hypot(dx,dz),ux=dx/l,uz=dz/l;beam('metal',[x-.14,z],[x+.14,z],h,h,.28,-.6,15.4);
  for(const s of[-1,1]){beam('metal',[x-uz*1.7,z+ux*1.7],[x+uz*1.7,z-ux*1.7],h,h,.1,14.1+s*.5,14.2+s*.5);for(const o of[-1.3,0,1.3]){const cx=x+ux*.3-uz*o,cz=z+uz*.3+ux*o;beam('lamp',[cx-uz*.35,cz+ux*.35],[cx+uz*.35,cz-ux*.35],h,h,.3,13.9+s*.5,14.5+s*.5);}}}
 for(const[k,p]of Object.entries(buffers))mesh(k,p,'stadium-part-'+k,{cast:k!=='metal'&&k!=='glass',block:k==='white'});
 return{group,surface,blockers};
}
