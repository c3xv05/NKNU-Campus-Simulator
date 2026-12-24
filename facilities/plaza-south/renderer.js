import {ringDistance} from '../../planar.js';
import {createTreeSpecies} from '../../tree-models.js';
const segmentDistance=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);};
let asphalt=null;
// Same grain and colour as road-renderer.js, so the forecourt reads as one surface with the road.
export function asphaltMaterial(THREE){
 if(asphalt)return asphalt;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d'),image=ctx.createImageData(128,128);let seed=38197;
 for(let i=0;i<image.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;const v=182+(seed%37);image.data[i]=image.data[i+1]=image.data[i+2]=v;image.data[i+3]=255;}
 ctx.putImageData(image,0,0);const map=new THREE.CanvasTexture(canvas);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
 return asphalt=new THREE.MeshStandardMaterial({color:0x3d4248,map,roughness:1,side:THREE.DoubleSide});
}
// Central plaza south opening: retaining wall over Gauss's sunken garden, kerbs, paving pattern, lawn edges,
// shrubs and the round tree planter. Data: scripts/build-plaza-south.py -> campus.courtyard.southAccess.
export function addPlazaSouth(THREE,group,campus,terrain,surface){
 const d=campus.courtyard?.southAccess;if(!d)return null;
 const walk=surface.approaches.find(a=>a.id==='courtyard-s32'),yard=surface.approaches.find(a=>a.id==='courtyard-s32-yard'),lower=surface.lower;
 const gauss=terrain.platformHeight(campus.places.find(a=>a.osm===campus.levelLink.to)),blockers=[];
 const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide,...extra});
 const stone=mat(0xb8bab2),kerbMat=mat(0xc9c6ba),flat={polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2},dark=mat(0xa9aba2,flat);
 function add(positions,material,name){if(!positions.length)return null;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.name=name;m.receiveShadow=true;group.add(m);return m;}
 // The tiles are one plane per 0.75 m cell, so the pattern is laid on the same profile in short pieces.
 const quad=(out,a,b,c,e)=>out.push(...a,...b,...c,...a,...c,...e);
 // A wall of quads along a line: outer/inner side, top; heights sampled every 0.75 m.
 function strip(out,a,b,width,top,bottom){const l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.02)return;const n=Math.max(1,Math.ceil(l/.75)),nx=-(b[1]-a[1])/l*width/2,nz=(b[0]-a[0])/l*width/2,at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  for(let i=0;i<n;i++){const p=at(i/n),q=at((i+1)/n),tp=top(...p),tq=top(...q),bp=bottom(...p),bq=bottom(...q),v=(r,s,y)=>[r[0]+nx*s,y,r[1]+nz*s];
   quad(out,v(p,1,tp),v(q,1,tq),v(q,-1,tq),v(p,-1,tp));for(const s of [-1,1])quad(out,v(p,s,bp),v(q,s,bq),v(q,s,tq),v(p,s,tp));if(!i)quad(out,v(p,-1,bp),v(p,1,bp),v(p,1,tp),v(p,-1,tp));if(i===n-1)quad(out,v(q,-1,bq),v(q,1,bq),v(q,1,tq),v(q,-1,tq));}}
 const wallRing=d.retaining.ring,sides=wallRing.map((p,i)=>[p,wallRing[(i+1)%4]]).sort((a,b)=>Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])-Math.hypot(b[0][0]-b[1][0],b[0][1]-b[1][1])),mid=([p,q])=>[(p[0]+q[0])/2,(p[1]+q[1])/2],wa=mid(sides[0]),wb=mid(sides[1]),thick=Math.hypot(sides[0][0][0]-sides[0][1][0],sides[0][0][1]-sides[0][1][1]);
 const wall=[],cap=[],wallTop=(x,z)=>walk.profile(x,z)+d.retaining.above;
 strip(wall,wa,wb,thick,(x,z)=>wallTop(x,z)-.07,()=>gauss-.3);strip(cap,wa,wb,thick+.08,wallTop,(x,z)=>wallTop(x,z)-.07);
 // Faces that close the plaza slab down to the sunken court beside the stair and the stepped planters.
 const fascia=[];for(const f of d.fascia)strip(fascia,...f.line,.12,(x,z)=>(f.follow?walk.profile(x,z):lower)+f.above,()=>gauss-.3);blockers.push(add(fascia,stone,'plaza-south-fascia'));
 blockers.push(add(wall,stone,'plaza-south-retaining-wall'),add(cap,kerbMat,'plaza-south-retaining-cap'));
 // Low kerbs where paving meets planting (never across the joint, the plaza edge, the building or the road mouth).
 const kerbs=[];
 for(const s of [walk,yard])for(const [a,b]of d.kerbs[s.id])strip(kerbs,a,b,.14,(x,z)=>s.profile(x,z)+.09,(x,z)=>s.profile(x,z)-.12);
 add(kerbs,kerbMat,'plaza-south-kerbs');
 const edges=[];for(const ring of d.lawnEdges)ring.forEach((p,i)=>strip(edges,p,ring[(i+1)%ring.length],.16,()=>lower+.018,()=>lower-.05));add(edges,kerbMat,'plaza-lawn-edges');
 // Paving pattern of the orthophoto: concentric squares on the walk, slatted bands across the plaza.
 const squares=[],bands=[],face=(out,ring,height)=>{const c=ring.reduce((v,p)=>[v[0]+p[0]/ring.length,v[1]+p[1]/ring.length],[0,0]),P=p=>[p[0],height(...p),p[1]];ring.forEach((p,i)=>{const q=ring[(i+1)%ring.length];out.push(...P(c),...P(q),...P(p));});};
 const ringFace=(out,outer,inner,height)=>outer.forEach((p,i)=>{const j=(i+1)%4,P=q=>[q[0],height(...q),q[1]];quad(out,P(p),P(inner[i]),P(inner[j]),P(outer[j]));});
 const onWalk=(x,z)=>walk.profile(x,z)+.012;for(const m of d.motifs){ringFace(squares,m.frame,m.inner,onWalk);face(squares,m.core,onWalk);}
 for(const s of d.slats)face(bands,s,()=>lower+.008);
 add(squares,dark,'plaza-south-paving-squares');add(bands,dark,'plaza-paving-bands');
 // Brick terrace in front of Huanyu, flush in the lawn, with a pale edging.
 if(d.terrace){const t=d.terrace,c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#a58d80';g.fillRect(0,0,128,128);const tones=['#b08274','#a97a6c','#b58a7b','#a57667'];
  for(let r=0;r<8;r++)for(let k=-1;k<4;k++){g.fillStyle=tones[(r*5+k*3+8)%4];g.fillRect(k*32+(r%2)*16+1,r*16+1,30,14);}
  const map=new THREE.CanvasTexture(c);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  const out=[],m=(face(out,t,()=>lower+.012),add(out,mat(0xffffff,{map,...flat}),'plaza-lawn-terrace')),[a,b]=t,l=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l,uv=[];
  for(let i=0;i<out.length;i+=3){const x=out[i]-a[0],z=out[i+2]-a[1];uv.push((x*ux+z*uz)/.96,(-x*uz+z*ux)/.96);}m.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const rim=[];for(const i of [0,1,2])strip(rim,t[i],t[i+1],.14,()=>lower+.024,()=>lower-.05);add(rim,kerbMat,'plaza-lawn-terrace-edge');}
 // Tree planter: round seat wall, soil and one broad-crowned tree.
 const [tx,tz]=d.tree.center,R=d.tree.radius,H=d.tree.height,parts=[[new THREE.CylinderGeometry(R,R,H,32),stone,H/2],[new THREE.CylinderGeometry(R-.38,R-.38,.04,32),mat(0x5f8a3e),H+.01]];
 for(const [g,m,y]of parts){const o=new THREE.Mesh(g,m);o.position.set(tx,lower+y,tz);o.name='plaza-tree-planter';o.receiveShadow=true;group.add(o);}
 const kinds=createTreeSpecies(THREE),species=kinds[0];for(const [g,color,name]of [[species.trunk,0x7a5a3c,'trunk'],[species.crown,0x5b8f45,'crown']]){const o=new THREE.Mesh(g,mat(color));o.position.set(tx,lower+H-.05,tz);o.scale.setScalar(.92);o.castShadow=o.receiveShadow=true;o.name='plaza-tree-'+name;group.add(o);}
 // Smaller trees of the lawn edge, the bed and Gauss's stepped planters; one instanced pair per species.
 const trees=d.trees||[],pose=new THREE.Object3D();
 for(const kind of kinds){const own=trees.filter(t=>t.kind===kind.name);if(!own.length)continue;for(const [g,color,name]of [[kind.trunk,0x7a5a3c,'trunk'],[kind.crown,kind.name==='conifer'?0x4f7d5a:0x6b9150,'crown']]){const o=new THREE.InstancedMesh(g,mat(color),own.length);own.forEach((t,i)=>{pose.position.set(t.at[0],lower+t.top-.12,t.at[1]);pose.rotation.y=i*2.1+t.at[0];pose.scale.setScalar(t.size);pose.updateMatrix();o.setMatrixAt(i,pose.matrix);});o.computeBoundingSphere();o.castShadow=o.receiveShadow=true;o.name='plaza-small-tree-'+name;group.add(o);}}
 // Shrubs stand on the bed soil beside the walk, or on the plaza lawn.
 const inst=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),mat(0xffffff),d.shrubs.length),dummy=new THREE.Object3D(),color=new THREE.Color();inst.name='plaza-south-shrubs';
 const soil=(x,z)=>campus.courtyard.floorRegions.lower.some(([r])=>ringDistance(x,z,r)===0)?lower:walk.profile(x,z)-.03;
 d.shrubs.forEach(([x,z,s,top],i)=>{dummy.position.set(x,(top===undefined?soil(x,z):lower+top-.1)+s*.55,z);dummy.scale.set(s,s*.78,s);dummy.rotation.y=i*1.7;dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);inst.setColorAt(i,color.setHSL(.27+.03*Math.sin(i*2.3),.36,.31+.05*Math.sin(i*5.1)));});
 inst.castShadow=inst.receiveShadow=true;group.add(inst);
 const nearWall=(x,z,r)=>ringDistance(x,z,wallRing)<r;
 return{blockers:blockers.filter(Boolean),blocked(x,z,r,y){
  if(y>lower-1&&y<lower+2.6&&(nearWall(x,z,r)||d.fascia.some(f=>f.above>0&&segmentDistance(x,z,...f.line)<r)||Math.hypot(x-tx,z-tz)<R+r))return true;
  if(y>lower-1&&y<lower+2.6&&trees.some(t=>Math.hypot(x-t.at[0],z-t.at[1])<.2+r))return true;
  return y>lower-1&&y<lower+2.6&&d.shrubs.some(([sx,sz,s])=>Math.hypot(x-sx,z-sz)<s*.75+r);
 }};
}
