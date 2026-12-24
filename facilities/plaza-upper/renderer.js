// Central plaza upper level (Zhili 2F = Huanyu 2F): stone edge railings, hedges, tree beds and the shade sail.
// Data: scripts/build-plaza-upper.py -> data/plaza-upper.js; sources and approximations: README.md.
import {plazaUpper as d} from '../../data/plaza-upper.js';
import {ringDistance} from '../../planar.js';
import {createTreeSpecies} from '../../tree-models.js';
const segmentDistance=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);};
export function railingBlocked(x,z,r){return d.rails.some(l=>l.some((p,i)=>i&&segmentDistance(x,z,l[i-1],p)<d.railing.thickness/2+r));}
let tiles=null;
function smallTiles(THREE){
 if(tiles)return tiles;const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#cfd0cb';g.fillRect(0,0,64,64);
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){const v=236+((i*7+j*11)%5)*4;g.fillStyle=`rgb(${v},${v},${v-5})`;g.fillRect(i*16+1,j*16+1,14,14);}
 tiles=new THREE.CanvasTexture(c);tiles.wrapS=tiles.wrapT=THREE.RepeatWrapping;tiles.colorSpace=THREE.SRGBColorSpace;tiles.anisotropy=4;return tiles;
}
export function addPlazaUpper(THREE,group,level){
 const blockers=[],mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide,...extra});
 const stone=mat(0xb4b5af),light=mat(0xd3d0c5),soil=mat(0x7a6650),leaf=mat(0x5a8246);
 const add=(pos,material,name,uv=null)=>{if(!pos.length)return null;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.name=name;m.castShadow=m.receiveShadow=true;group.add(m);return m;};
 const quad=(o,a,b,c,e)=>o.push(...a,...b,...c,...a,...c,...e);
 // --- Railing (user photo 2026-12-24): tiled low base with a thin cap, stone posts, bevelled stone top beam, one iron bar per opening.
 const R=d.railing,half=R.thickness/2,H=R.height,body=[],base=[],baseUv=[],bars=[];
 // Closed cross-section [across, height] swept from s0 to s1 along a straight run.
 const sweep=(out,f,s0,s1,section,uv)=>{const n=section.length;for(let i=0;i<n;i++){const p=section[i],q=section[(i+1)%n];quad(out,f(s0,...p),f(s1,...p),f(s1,...q),f(s0,...q));
   if(uv){const k=1/.4,a=p[1]*k+p[0]*k,b=q[1]*k+q[0]*k;uv.push(s0*k,a,s1*k,a,s1*k,b,s0*k,a,s1*k,b,s0*k,b);}}
  for(const s of [s0,s1])for(let i=1;i<n-1;i++){out.push(...f(s,...section[0]),...f(s,...section[i]),...f(s,...section[i+1]));if(uv)for(const p of [section[0],section[i],section[i+1]])uv.push(p[0]/.4,p[1]/.4);}};
 const rect=(w,y0,y1)=>[[-w,y0],[w,y0],[w,y1],[-w,y1]];
 for(const line of d.rails)for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l,f=(s,o,y)=>[a[0]+ux*s-uz*o,level+y,a[1]+uz*s+ux*o];
  // The first run of a line and every later one reach past the corner by half the thickness, so corners are closed.
  const s0=-half+(i-1)*.002,s1=l+half-.002*i,w=half-.012*(i%2),e=.001*(i%3);
  sweep(base,f,s0,s1,rect(w-.02,-R.skirt,R.base),baseUv);
  sweep(body,f,s0,s1,rect(w,R.base,R.base+.05+e));
  const y0=H-R.beam;sweep(body,f,s0,s1,[[-w*.55,y0],[w*.55,y0],[w,y0+.1],[w,H-e],[-w,H-e],[-w,y0+.1]]);
  const n=Math.max(1,Math.round(l/R.pitch)),p=R.post/2;
  for(let k=0;k<=n;k++){if(!k&&i>1)continue;const s=l*k/n;sweep(body,f,s-p,s+p,rect(w-.02,R.base+.04,y0+.06));}
  const c=R.barRadius,oct=Array.from({length:6},(_,k)=>[Math.cos(k*Math.PI/3)*c,R.bar+Math.sin(k*Math.PI/3)*c]);sweep(bars,f,0,l,oct);
 }
 blockers.push(add(body,stone,'plaza-upper-railing'),add(base,mat(0xffffff,{map:smallTiles(THREE)}),'plaza-upper-railing-base',baseUv),add(bars,mat(0x4a4d4e,{metalness:.5,roughness:.5}),'plaza-upper-railing-bars'));
 // --- Planting beds: merged prisms (walls between an outer and an inner ring, soil, clipped hedge).
 const rims=[],earth=[],hedge=[],solids=[];
 const wall=(out,ring,y0,y1)=>ring.forEach((p,i)=>{const q=ring[(i+1)%ring.length];quad(out,[p[0],level+y0,p[1]],[q[0],level+y0,q[1]],[q[0],level+y1,q[1]],[p[0],level+y1,p[1]]);});
 const cap=(out,ring,y,hole)=>{const v=r=>r.map(p=>new THREE.Vector2(p[0],p[1])),pts=[...ring,...(hole||[])];for(const t of THREE.ShapeUtils.triangulateShape(v(ring),hole?[v(hole)]:[])){const [a,b,c]=t.map(k=>pts[k]),up=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1])>0;for(const p of up?[a,b,c]:[a,c,b])out.push(p[0],level+y,p[1]);}};
 const bed=(ring,inner,h)=>{wall(rims,ring,0,h);wall(rims,inner,h-.1,h);cap(rims,ring,h,inner);cap(earth,inner,h-.06);solids.push({ring,top:level+h});};
 const E=d.edgeBed;bed(E.ring,E.inner,E.height);
 wall(rims,d.edgeBench.ring,0,d.edgeBench.height);cap(rims,d.edgeBench.ring,d.edgeBench.height);solids.push({ring:d.edgeBench.ring,top:level+d.edgeBench.height});
 for(const b of d.treeBeds)bed(b.ring,b.inner,d.treeBed.height);
 blockers.push(add(rims,light,'plaza-upper-bed-stone'),add(earth,soil,'plaza-upper-bed-soil'));
 // Hedges: a clipped core plus instanced tufts, so the edge is not a hard box.
 const tufts=[],hedgeOn=(ring,y0,y1)=>{wall(hedge,ring,y0,y1);cap(hedge,ring,y1);
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);ring.forEach((p,i)=>{const q=ring[(i+1)%ring.length],l=Math.hypot(q[0]-p[0],q[1]-p[1]);if(l<.7)return;const n=Math.round(l/.8);for(let k=0;k<n;k++){const t=(k+.5)/n,x=p[0]+(q[0]-p[0])*t,z=p[1]+(q[1]-p[1])*t,nx=-(q[1]-p[1])/l,nz=(q[0]-p[0])/l,s=ringDistance(x+nx*.1,z+nz*.1,ring)===0?1:-1;tufts.push([x+nx*s*.1,y1-.03,z+nz*s*.1]);}});};
 for(const r of d.hedges)hedgeOn(r,d.hedge.planterTop-.02,d.hedge.planterTop+d.hedge.above);
 hedgeOn(E.inner,E.height-.08,E.height+.34);
 add(hedge,leaf,'plaza-upper-hedges');
 const dummy=new THREE.Object3D(),color=new THREE.Color(),instance=(geometry,material,list,name,place)=>{const m=new THREE.InstancedMesh(geometry,material,list.length);m.name=name;list.forEach((v,i)=>{place(v,i);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);m.setColorAt(i,color.setHSL(.27+.02*Math.sin(i*2.3),.32,.33+.05*Math.sin(i*5.1)));});m.castShadow=m.receiveShadow=true;group.add(m);return m;};
 instance(new THREE.SphereGeometry(1,6,4),mat(0xffffff),tufts,'plaza-upper-hedge-tufts',([x,y,z],i)=>{const s=.19+.03*Math.sin(i*3.7);dummy.position.set(x,level+y,z);dummy.scale.set(s*1.9,s*.6,s*1.3);dummy.rotation.set(0,i*1.3,0);}).castShadow=false;
 // Trees: positions from the drawing's A-D tree pits; species is an approximation.
 const species=createTreeSpecies(THREE)[0],placeTree=([x,z,s],i)=>{dummy.position.set(x,level+d.treeBed.height-.08,z);dummy.scale.setScalar(s);dummy.rotation.set(0,i*2.1,0);};
 instance(species.crown,mat(0xffffff),d.trees,'plaza-upper-tree-crowns',placeTree);
 const trunks=new THREE.InstancedMesh(species.trunk,mat(0x7a5a3c),d.trees.length);d.trees.forEach((t,i)=>{placeTree(t,i);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);});trunks.name='plaza-upper-tree-trunks';trunks.castShadow=true;group.add(trunks);
 // --- Shade sail: plan outline from the orthophoto; heights, posts and stays are model approximations.
 const C=d.canopy,V=p=>new THREE.Vector3(p[0],p[2],p[1]),north=new THREE.CatmullRomCurve3(C.north.map(V),false,'centripetal'),south=new THREE.CatmullRomCurve3(C.south.map(V),false,'centripetal'),NU=28,NV=6,at=(u,v)=>{const p=north.getPointAt(u).lerp(south.getPointAt(u),v);p.y+=level-.35*Math.sin(Math.PI*v);return p;};
 const sail=[];for(let i=0;i<NU;i++)for(let j=0;j<NV;j++)quad(sail,...[[i,j],[i+1,j],[i+1,j+1],[i,j+1]].map(([a,b])=>at(a/NU,b/NV).toArray()));
 const cloth=add(sail,mat(0x646e73,{emissive:0x23282a,transparent:true,opacity:.74,depthWrite:false}),'plaza-upper-sail');cloth.castShadow=true;
 const steel=[],tube=(a,b,r)=>{const v=b.clone().sub(a),l=v.length();if(l<.01)return;const g=new THREE.CylinderGeometry(r,r,l,8).toNonIndexed();g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize()));g.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);steel.push(...g.attributes.position.array);g.dispose();};
 for(const v of [0,1])for(let i=0;i<NU;i++)tube(at(i/NU,v),at((i+1)/NU,v),.045);
 for(const u of [0,1])tube(at(u,0),at(u,1),.045);
 const posts=[];for(const [i,[u,v]]of C.poles.entries()){const p=at(u,v),foot=C.feet[i];posts.push(foot);tube(new THREE.Vector3(foot[0],level,foot[1]),p.clone().setY(p.y+.12),.075);}
 {const [x,z]=C.mast.foot,k=C.north[C.mast.peak],top=new THREE.Vector3(x,level+k[2]+.5,z);posts.push([x,z]);tube(new THREE.Vector3(x,level,z),top,.09);tube(top,V(k).setY(level+k[2]),.03);}
 add(steel,mat(0xe6e6e0,{roughness:.6}),'plaza-upper-sail-frame');
 return{blockers:blockers.filter(Boolean),posts,blocked(x,z,r,y){
  // The open side of 己梯's upper flight has a handrail (connections.js): it also stops people stepping off. The L's lower flight stays open.
  if(y>level-2.95&&y<level+.4&&segmentDistance(x,z,...d.stairSide)<r)return true;
  if(y<level-.6||y>level+3)return false;
  if(y<level+H-.1&&railingBlocked(x,z,r))return true;
  if(solids.some(s=>y<s.top-.1&&ringDistance(x,z,s.ring)<r))return true;
  return posts.some(p=>Math.hypot(x-p[0],z-p[1])<.09+r)||d.trees.some(t=>Math.hypot(x-t[0],z-t[1])<.2+r);
 }};
}
