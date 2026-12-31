import {ringDistance} from '../../planar.js';
import {createElevators,addElevators} from '../zhili/elevators.js';
// 燕窩 (student dormitory): walkable B1–7F, roofs, garden terrace and north bank compiled from the user's floor plans by
// scripts/build-swallow-dorm-interior.py. The end blocks are turned 30°, so walls are world-coordinate prisms (as in the
// library) instead of drawing-frame rectangles. A group is one storey; 2F–6F share one group drawn at five levels.
export const DORM_OSM=444912221;
const CLEARANCE=.02,STEP_UP=.45,BODY_LOW=.3,BODY_HIGH=1.7,INTERIOR_RANGE=135;
const prepared=new WeakMap();
const frame=t=>({toDrawing:(x,z)=>[t.a*(x-t.tx)+t.b*(z-t.tz),-t.b*(x-t.tx)+t.a*(z-t.tz)],toWorld:(x,y)=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz],angle:Math.atan2(-t.b,t.a)});
// Spatial hash on a 3 m grid; each query point only sees its own cell, so items are filed with a margin.
export function hash(items,margin){const cells=new Map();for(const it of items){const[a,b,c,d]=it.box;for(let i=Math.floor((a-margin)/3);i<=Math.floor((c+margin)/3);i++)for(let j=Math.floor((b-margin)/3);j<=Math.floor((d+margin)/3);j++){const k=i*4096+j,l=cells.get(k);if(l)l.push(it);else cells.set(k,[it]);}}const none=[];return(x,z)=>cells.get(Math.floor(x/3)*4096+Math.floor(z/3))||none;}
export const boxOf=ps=>{let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;for(const[x,z]of ps){if(x<a)a=x;if(z<b)b=z;if(x>c)c=x;if(z>d)d=z;}return[a,b,c,d];};
const edgeDistance=(x,z,h)=>{let e=Infinity;for(let i=0;i<h.length;i++){const a=h[i],b=h[(i+1)%h.length],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));e=Math.min(e,Math.hypot(x-a[0]-dx*u,z-a[1]-dz*u));}return e;};
export function polyDistance(x,z,p){const outer=ringDistance(x,z,p[0]);if(outer>0)return outer;for(let i=1;i<p.length;i++)if(ringDistance(x,z,p[i])===0)return edgeDistance(x,z,p[i]);return 0;}
export function createDormSurface(campus,terrain){
 const cached=prepared.get(campus);if(cached)return cached;
 const data=campus.dormInterior,building=[...campus.places,...campus.buildings].find(b=>b.osm===DORM_OSM);if(!data||!building)return null;
 const base=terrain.platformHeight(building),tris=[],solids=[];
 for(const g of data.groups){
  for(const w of g.walks)if(!w.r)for(let o=0;o<w.t.length;o+=6){const t=w.t.slice(o,o+6),[ax,az,bx,bz,cx,cz]=t,d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(d)<1e-7)continue;
   const v=w.yv?[w.yv[o/2],w.yv[o/2+1],w.yv[o/2+2]]:[w.y,w.y,w.y];
   tris.push({t,d,v,k:w.k,site:g.key==='site'||g.key==='court',levels:g.levels,lo:Math.min(...v),box:[Math.min(ax,bx,cx),Math.min(az,bz,cz),Math.max(ax,bx,cx),Math.max(az,bz,cz)]});}
  for(const p of g.prisms)if(p.b)solids.push({p:p.p,y0:p.y0,y1:p.y1,levels:g.levels,box:boxOf(p.p[0])});
 }
 const triAt=hash(tris,0),solidAt=hash(solids,.9),floors=data.floors.map(f=>({...f,y:base+f.level}));
 const banks=data.lifts.map(l=>{const f=frame(l.transform);return{osm:DORM_OSM+'-'+l.id,base,frame:f,floors:l.labels.map(n=>floors.find(fl=>fl.label===n)),elevators:createElevators(l.elevators,l.labels),contains:(x,z)=>ringDistance(x,z,data.outline)===0};});
 // Bank, forecourts and B1 court for everything that asks for the ground without a height (cars, plants, the map).
 const outdoorAt=(x,z)=>supportAt(x,z,Infinity,true);
 function supportAt(x,z,y,outdoors=false){let best=null;
  for(const q of triAt(x,z)){if(outdoors&&!q.site)continue;const[ax,az,bx,bz,cx,cz]=q.t,u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/q.d,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/q.d,w=1-u-v;if(u<-.006||v<-.006||w<-.006)continue;   // edges are rounded to 1 mm
   const h=base+q.v[0]*u+q.v[1]*v+q.v[2]*w+CLEARANCE;for(const l of q.levels)if(h+l<=y+STEP_UP&&(best===null||h+l>best))best=h+l;}
  return best;}
 function blocked(x,z,r,y,riding=false){
  if(riding&&ringDistance(x,z,data.outline)<r)return true;
  for(const s of solidAt(x,z)){if(x<s.box[0]-r||x>s.box[2]+r||z<s.box[1]-r||z>s.box[3]+r)continue;let hit=false;for(const l of s.levels)if(base+l+s.y1>y+BODY_LOW&&base+l+s.y0<y+BODY_HIGH){hit=true;break;}if(hit&&polyDistance(x,z,s.p)<r)return true;}
  for(const b of banks){const p=b.frame.toDrawing(x,z),c=b.elevators.cars[0].shaft;if(Math.hypot(p[0]-c[0],p[1]-c[1])>8)continue;const fi=b.floors.findIndex(f=>y>f.y-.3&&y<f.y+2);if(fi>=0&&b.elevators.blocked(p,r,fi,riding))return true;}
  return false;
 }
 // Scooters: paving outside counts as tile; the bank behind the building is lawn.
 function groundKind(x,z,y){const h=supportAt(x,z,y);if(h===null)return null;for(const q of triAt(x,z))if(q.k==='bank'&&Math.abs(base+q.lo-h)<3&&ringDistance(x,z,data.outline)>0){const[ax,az,bx,bz,cx,cz]=q.t,u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/q.d,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/q.d;if(u>=0&&v>=0&&u+v<=1)return null;}return'tile';}
 const result={osm:DORM_OSM,base,floors,liftSurfaces:banks,supportAt,outdoorAt,blocked,groundKind,contains:(x,z)=>ringDistance(x,z,data.outline)===0};prepared.set(campus,result);return result;
}
// 莫蘭迪 greys and creams close to the 2023 orthophoto; wall colours are an approximation until the user sends photos.
const COLORS={outer:0xdcd2c4,trim:0xcbc5b8,inner:0xece7da,ceiling:0xe9e6de,column:0xd8d2c5,tread:0xc6c0b4,rail:0x8c958f,steel:0x9aa29d,wood:0xa98c73,paving:0xcdc5b6,planter:0xa99a8a,soil:0x6f8a5c,roof:0xb5b5ad,frame:0x7a827e,glass:0x7f9ba1,floor:0xd8d3c8,grass:0x85bb78,under:0x9aa76c};
export function addDormInterior(THREE,parent,campus,terrain,data){
 campus.dormInterior=data;(campus.planInteriors??={})[DORM_OSM]=data;
 const surface=createDormSurface(campus,terrain),base=surface.base,group=new THREE.Group(),shell=new THREE.Group(),inside=new THREE.Group(),detail=new THREE.Group();
 group.name='swallow-dorm-interior';shell.name='swallow-dorm-shell';inside.name='swallow-dorm-inside';detail.name='swallow-dorm-details';group.add(shell);inside.add(detail);group.add(inside);parent.add(group);
 const grid=(bg,line,n,lw)=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,128,128);g.fillStyle=line;for(let i=0;i<n;i++){g.fillRect(i*128/n,0,lw,128);g.fillRect(0,i*128/n,128,lw);}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;t.colorSpace=THREE.SRGBColorSpace;return t;};
 const maps={floor:['#d9d4c9','#bdb7aa',4,1],paving:['#cfc7b8','#b3aa9a',6,1],roof:['#b9b9b1','#a7a79f',2,1],outer:['#ddd3c5','#d0c5b6',4,1],ceiling:['#ebe8e0','#d6d2c8',4,1]},mats={};
 const INSIDE=new Set(['inner','wood','floor','tread','column']),UNLIT=new Set([...INSIDE,'planter']);
 // Indoor paint, tiles and doors are unlit with a fixed shade per face direction (as Zhili's painted walls): daylight never clips them to white.
 const mat=(k,i)=>{const map=maps[k]?(mats['map'+k]??=grid(...maps[k])):null,color=map?0xffffff:COLORS[k]??0xcccccc,unlit=k==='ceiling'||i&&UNLIT.has(k),id=k+(unlit?'*':'');if(mats[id])return mats[id];
  const m=unlit?new THREE.MeshBasicMaterial({color,map,vertexColors:true,side:THREE.DoubleSide}):new THREE.MeshStandardMaterial({color,map,roughness:k==='glass'?.3:.9,side:THREE.DoubleSide,...(k==='glass'?{transparent:true,opacity:.42,depthWrite:false}:{})});
  if(k==='glass'){m.userData.nightGlow=true;m.userData.glowStrength=.5;}return mats[id]=m;};
 // One merged mesh per material, split in outside (always drawn) and inside (only near the building).
 const buffers=new Map(),R=2.4;const buf=(k,i)=>{const id=(i?'in:':'out:')+k;if(!buffers.has(id))buffers.set(id,{k,i,p:[],u:[]});return buffers.get(id);};
 for(const g of data.groups){
  for(const pr of g.prisms){const rings=pr.p.map(r=>{const v=r.map(([x,z])=>new THREE.Vector2(x,z));return THREE.ShapeUtils.isClockWise(v)?v:v.reverse();}),outer=rings[0],holes=rings.slice(1).map(h=>h.slice().reverse()),all=[...outer,...holes.flat()],faces=pr.f?[]:THREE.ShapeUtils.triangulateShape(outer,holes),out=buf(pr.m,pr.i||(INSIDE.has(pr.m)&&g.key!=='court'&&g.key!=='site'));
   for(const level of g.levels){const y0=base+level+pr.y0,y1=base+level+pr.y1,cap=(i,y)=>{out.p.push(all[i].x,y,all[i].y);out.u.push(all[i].x/R,all[i].y/R);};
    for(const f of faces){for(const i of f)cap(i,y1);for(let j=2;j>=0;j--)cap(f[j],y0);}
    if(pr.f)for(let o=0;o<pr.f.length;o+=6){const t=[0,2,4].map(j=>[pr.f[o+j],pr.f[o+j+1]]);if((t[1][0]-t[0][0])*(t[2][1]-t[0][1])-(t[1][1]-t[0][1])*(t[2][0]-t[0][0])>0)t.reverse();for(const[y,l]of[[y1,t],[y0,t.slice().reverse()]])for(const v of l){out.p.push(v[0],y,v[1]);out.u.push(v[0]/R,v[1]/R);}}
    for(const r of[outer,...holes]){for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],l=Math.hypot(b.x-a.x,b.y-a.y);if(l<1e-6)continue;const ux=Math.round((b.x-a.x)/l*50)/50,uz=Math.round((b.y-a.y)/l*50)/50,s=a.x*ux+a.y*uz,s1=b.x*ux+b.y*uz;   // tiles run on along a wall however it is cut up

     out.p.push(a.x,y0,a.y,b.x,y0,b.y,b.x,y1,b.y,a.x,y0,a.y,b.x,y1,b.y,a.x,y1,a.y);out.u.push(s/R,y0/R,s1/R,y0/R,s1/R,y1/R,s/R,y0/R,s1/R,y1/R,s/R,y1/R);}}}}
  for(const w of g.walks){if(!w.m)continue;const out=buf(w.m,INSIDE.has(w.m)&&g.key!=='court'&&g.key!=='site');for(const level of g.levels)for(let o=0;o<w.t.length;o+=6){
    const q=[0,1,2].map(j=>[w.t[o+2*j],base+level+(w.yv?w.yv[o/2+j]:w.y)+.004,w.t[o+2*j+1]]),e=[0,1,2].map(j=>q[1][j]-q[0][j]),f=[0,1,2].map(j=>q[2][j]-q[0][j]);if(e[2]*f[0]-e[0]*f[2]<0)q.reverse();
    for(const v of q){out.p.push(...v);out.u.push(v[0]/R,v[2]/R);}}}
 }
 // The bank is shaded with averaged normals like the terrain, not per triangle.
 const smooth=(p,n)=>{const sum=new Map(),key=i=>Math.round(p[i]*50)+','+Math.round(p[i+2]*50);for(let i=0;i<p.length;i+=3){const a=sum.get(key(i))||[0,0,0];for(let j=0;j<3;j++)a[j]+=n[i+j];sum.set(key(i),a);}for(let i=0;i<p.length;i+=3){const a=sum.get(key(i)),l=Math.hypot(...a)||1;for(let j=0;j<3;j++)n[i+j]=a[j]/l;}};
 const blockers=[];
 for(const b of buffers.values()){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(b.u,2));g.computeVertexNormals();if(mat(b.k,b.i).vertexColors){const n=g.attributes.normal.array,c=new Float32Array(n.length);for(let i=0;i<n.length;i+=3){const v=Math.abs(n[i+1])>.7?(b.k==='ceiling'?.93:.9):.74+.12*Math.abs(n[i]*.99-n[i+2]*.14);c[i]=c[i+1]=c[i+2]=v;}g.setAttribute('color',new THREE.BufferAttribute(c,3));}if(b.k==='grass')smooth(b.p,g.attributes.normal.array);
  const m=new THREE.Mesh(g,mat(b.k,b.i));m.name='swallow-dorm-'+(b.i?'in-':'')+b.k;m.receiveShadow=true;m.castShadow=!b.i&&['outer','roof','trim'].includes(b.k);if(b.k==='glass'){m.renderOrder=2;m.onBeforeRender=()=>{m.material.opacity=inside.visible?.42:.94;};}(b.i?inside:shell).add(m);if(['outer','inner','ceiling','roof','trim','column'].includes(b.k))blockers.push(m);}
 // Low shrubs in the planters: one instanced mesh.
 const shrub=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:0x7d9a6b,roughness:1,flatShading:true}),data.plants.length),dummy=new THREE.Object3D();shrub.name='swallow-dorm-shrubs';
 data.plants.forEach((p,i)=>{dummy.position.set(p.at[0],base+p.y+p.r*.45,p.at[1]);dummy.rotation.y=i*1.7;dummy.scale.set(p.r,p.r*.8,p.r);dummy.updateMatrix();shrub.setMatrixAt(i,dummy.matrix);});shrub.computeBoundingSphere();shell.add(shrub);
 // Room numbers above the doors' height, one small plaque per room and storey.
 const cache=new Map();for(const l of dormLabels(data)){let m=cache.get(l.n);if(!m){const c=document.createElement('canvas'),long=l.n.length>3;c.width=long?192:128;c.height=64;const x=c.getContext('2d');x.fillStyle='rgba(84,92,88,.88)';x.fillRect(0,0,c.width,64);x.fillStyle='#f4f1e8';x.font='bold '+(long?36:40)+'px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(l.n,c.width/2,34);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;m=new THREE.SpriteMaterial({map:t});m.userData.w=long?1.05:.7;cache.set(l.n,m);}
  const s=new THREE.Sprite(m);s.scale.set(m.userData.w,.35,1);s.position.set(l.at[0],base+l.y,l.at[1]);s.name='swallow-dorm-room-'+l.n;detail.add(s);}
 for(const b of surface.liftSurfaces){const view=addElevators(THREE,{group:inside,props:inside,frame:b.frame,floors:b.floors,lifts:b.elevators});(campus.liftViews??={})[b.osm]=view;blockers.push(...view.blockers);}
 return{group,shell,inside,detail,blockers,range:INTERIOR_RANGE};
}
// Labels with the storey filled in: {n,at,y,floor}; {f} stands for the storey number of the shared 2F–6F group.
export function dormLabels(data){return data.groups.flatMap(g=>g.labels.flatMap(l=>g.levels.map(level=>{const fl=data.floors.find(f=>Math.abs(f.level-level)<.01);return{n:l.n.replace('{f}',fl.label[0]),at:l.at,y:level+l.y,floor:fl};})));}
