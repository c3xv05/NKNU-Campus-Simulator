// Walkable 綜合館（特教大樓＋愛閱館）and 活動中心 of the Heping campus (user 2026-12-31). Data: scripts/build-heping-rooms.py →
// campuses/heping/buildings/<osm>/interior.json, prisms and walking surfaces in campus coordinates like 燕窩, because these buildings
// have curved walls, raked seats and storeys at split levels. The measured lettering, columns and window hoods still come from building.json.
import {ringDistance} from './planar.js';
import {hash,boxOf,polyDistance} from './buildings/swallow-dorm/interior.js';
import {furnitureLod} from './buildings/zhili/furniture.js';
import {createElevators,addElevators} from './buildings/zhili/elevators.js';
const CLEARANCE=.02,STEP_UP=.45,BODY_LOW=.3,BODY_HIGH=1.7,RANGE=95;
const frame=t=>({toDrawing:(x,z)=>[t.a*(x-t.tx)+t.b*(z-t.tz),-t.b*(x-t.tx)+t.a*(z-t.tz)],toWorld:(x,y)=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz],angle:Math.atan2(-t.b,t.a)});
const inZone=(x,z,p)=>ringDistance(x,z,p[0])===0&&!p.slice(1).some(h=>ringDistance(x,z,h)===0);
export function createRoomsSurface(data){
 const tris=[],solids=[];
 for(const g of data.groups){
  for(const w of g.walks)for(let o=0;o<w.t.length;o+=6){const t=w.t.slice(o,o+6),[ax,az,bx,bz,cx,cz]=t,d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(d)<1e-7)continue;
   tris.push({t,d,y:w.y+CLEARANCE,box:[Math.min(ax,bx,cx),Math.min(az,bz,cz),Math.max(ax,bx,cx),Math.max(az,bz,cz)]});}
  for(const p of g.prisms)if(p.b)solids.push({p:p.p,y0:p.y0,y1:p.y1,box:boxOf(p.p[0])});
 }
 const triAt=hash(tris,0),solidAt=hash(solids,.9),floors=data.floors.map(f=>({...f,y:f.level,boxes:f.zones.map(z=>boxOf(z.p[0]))}));
 const banks=(data.lifts||[]).map(l=>{const f=frame(l.transform);return{osm:data.osm+'-'+l.id,base:0,frame:f,floors:l.labels.map(n=>floors.find(fl=>fl.label===n)),elevators:createElevators(l.elevators,l.labels),contains:(x,z)=>inside(x,z)};});
 function supportAt(x,z,y){let best=null;
  for(const q of triAt(x,z)){if(q.y>y+STEP_UP||(best!==null&&q.y<=best))continue;const[ax,az,bx,bz,cx,cz]=q.t,u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/q.d,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/q.d;if(u<-.006||v<-.006||1-u-v<-.006)continue;best=q.y;}
  return best;}
 function blocked(x,z,r,y,riding=false){
  if(riding&&inside(x,z)&&y>-.5)return true;   // scooters and cars stay outside
  for(const s of solidAt(x,z)){if(s.y1<=y+BODY_LOW||s.y0>=y+BODY_HIGH||x<s.box[0]-r||x>s.box[2]+r||z<s.box[1]-r||z>s.box[3]+r)continue;if(polyDistance(x,z,s.p)<r)return true;}
  for(const b of banks){const p=b.frame.toDrawing(x,z),c=b.elevators.cars[0].shaft;if(Math.hypot(p[0]-c[0],p[1]-c[1])>8)continue;const fi=b.floors.findIndex(f=>y>f.y-.3&&y<f.y+2);if(fi>=0&&b.elevators.blocked(p,r,fi,riding))return true;}
  return false;}
 const inside=(x,z)=>data.outline.some(o=>ringDistance(x,z,o)===0);
 // The room somebody is in: storey label and building (two buildings can share one set of sheets); null on terraces and outside.
 function floorAt(x,z,y){let best=null,err=1.9;
  for(const f of floors)f.zones.forEach((zone,i)=>{const b=f.boxes[i],e=y-zone.l;if(x<b[0]||x>b[2]||z<b[1]||z>b[3]||e<-.6||Math.abs(e)>=err)return;if(inZone(x,z,zone.p)){best={label:f.label,osm:zone.o??f.osm};err=Math.abs(e);}});
  return best;}
 // Developer floor cut: just below the lowest ceiling over each storey (活動中心 B1 has ceilings well below the 1F floor), soffit panels included.
 const lids=data.groups.flatMap(g=>g.prisms).filter(p=>p.m==='ceiling').map(p=>p.y0);
 for(const f of floors)f.cut=Math.min(...lids.filter(y=>y>f.level+2.15))-.12;
 return{osm:data.osm,osms:data.osms,omit:data.omit||[],floors,liftSurfaces:banks,supportAt,blocked,floorAt,contains:inside,rooms:data.rooms,groundKind:(x,z,y)=>{const h=supportAt(x,z,y);return h!==null&&h>.1&&Math.abs(h-y)<1?'tile':null;},
  wallAt:(x,z,h)=>blocked(x,z,.05,h+.9,false),inLift:(x,z)=>banks.some(b=>b.elevators.carAt(b.frame.toDrawing(x,z)))};
}
const COLORS={inner:0xece7da,ceiling:0xe9e6de,column:0xd8d2c5,tread:0xc6c0b4,rail:0x8c958f,steel:0x9aa29d,wood:0xa98c73,stone:0xc9c4b8,frame:0x7a827e,glass:0x56656c,white:0xf0eee8,khaki:0xc8bfae,pale:0xcbc3b4,light:0xcfc6c4,deep:0x98a0a8,drum:0xaab0b5,seat:0x8a6f66,stage:0xb08d6a,roof:0xb5b5ad,dark:0x5c6462,soil:0x7d9a6b,soffit:0xd9d4ca,lawn:0x97b887};
const TILES={floor:['#d9d4c9','#bdb7aa',4],paving:['#cfc7b8','#b3aa9a',6],deck:['#cbc7bd','#b1ada3',4],hallfloor:['#c5a883','#ad9170',8]};
export function addRooms(THREE,parent,data,liftViews={}){
 const surface=createRoomsSurface(data),group=new THREE.Group(),shell=new THREE.Group(),inside=new THREE.Group(),blockers=[],mats={};let glass=null;const buffers=new Map(),R=2.4;
 group.name='heping-rooms-'+data.osm;group.add(shell,inside);parent.add(group);
 const tile=([bg,line,n])=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,128,128);g.fillStyle=line;for(let i=0;i<n;i++){g.fillRect(i*128/n,0,1,128);g.fillRect(0,i*128/n,128,1);}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;t.colorSpace=THREE.SRGBColorSpace;return t;};
 // Indoor paint is unlit with a fixed shade per face direction, as in the other buildings: daylight never clips it to white.
 const INSIDE=new Set(['inner','floor','hallfloor','ceiling','tread','column','wood','white','seat','stage']);
 const mat=k=>mats[k]??=(()=>{const map=TILES[k]?tile(TILES[k]):null,color=map?0xffffff:COLORS[k]??0xcccccc;
  if(INSIDE.has(k))return new THREE.MeshBasicMaterial({color,map,vertexColors:true,side:THREE.DoubleSide});
  const m=new THREE.MeshStandardMaterial({color,map,roughness:k==='glass'?.3:.9,side:THREE.DoubleSide,...(k==='glass'?{transparent:true,opacity:.42,depthWrite:false,emissiveIntensity:0}:{})});if(k==='soffit'){m.emissive.setHex(COLORS.soffit);m.emissiveIntensity=.5;}   // the sky light never reaches an underside
  if(k==='glass')Object.assign(m.userData,{nightGlow:true,glowStrength:.5});return m;})();
 const buf=(k,i)=>{const id=(i?'in:':'out:')+k;if(!buffers.has(id))buffers.set(id,{k,i,p:[],u:[]});return buffers.get(id);};
 for(const g of data.groups){
  for(const pr of g.prisms){if(pr.h)continue;
   const rings=pr.p.map((r,j)=>{const v=r.map(([x,z])=>new THREE.Vector2(x,z));return THREE.ShapeUtils.isClockWise(v)===(j===0)?v:v.reverse();}),out=buf(pr.m,pr.i||INSIDE.has(pr.m)),{y0,y1}=pr;
   const caps=pr.f?Array.from({length:pr.f.length/6},(_,o)=>[0,2,4].map(j=>[pr.f[o*6+j],pr.f[o*6+j+1]])):THREE.ShapeUtils.triangulateShape(rings[0],[]).map(f=>f.map(i=>[rings[0][i].x,rings[0][i].y]));
   for(const t of caps){if((t[1][0]-t[0][0])*(t[2][1]-t[0][1])-(t[1][1]-t[0][1])*(t[2][0]-t[0][0])>0)t.reverse();for(const[y,l]of[[y1,t],[y0,t.slice().reverse()]])for(const v of l){out.p.push(v[0],y,v[1]);out.u.push(v[0]/R,v[1]/R);}}
   for(const r of rings)for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],l=Math.hypot(b.x-a.x,b.y-a.y);if(l<1e-6)continue;out.p.push(a.x,y0,a.y,b.x,y0,b.y,b.x,y1,b.y,a.x,y0,a.y,b.x,y1,b.y,a.x,y1,a.y);out.u.push(0,y0/R,l/R,y0/R,l/R,y1/R,0,y0/R,l/R,y1/R,0,y1/R);}}
  // Sloping handrails: thin boxes between two points.
  if(g.bars?.length){const out=buf('rail',false),v=[...Array(8)].map(()=>[0,0,0]),F=[[0,1,2,3],[7,6,5,4],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
   for(const[x0,y0,z0,x1,y1,z1]of g.bars){const l=Math.hypot(x1-x0,z1-z0)||1,nx=(z1-z0)/l*.025,nz=-(x1-x0)/l*.025;
    [[x0,y0,z0],[x1,y1,z1]].forEach(([x,y,z],e)=>[[1,1],[-1,1],[-1,-1],[1,-1]].forEach(([s,t],i)=>{v[e*4+i]=[x+nx*s,y+t*.025,z+nz*s];}));
    for(const q of F)for(const i of[0,1,2,0,2,3]){out.p.push(...v[q[i]]);out.u.push(0,0);}}}
  for(const w of g.walks){if(!w.m)continue;const out=buf(w.m,INSIDE.has(w.m));for(let o=0;o<w.t.length;o+=6){
   const q=[0,1,2].map(j=>[w.t[o+2*j],w.y+.004,w.t[o+2*j+1]]);if((q[1][2]-q[0][2])*(q[2][0]-q[0][0])-(q[1][0]-q[0][0])*(q[2][2]-q[0][2])<0)q.reverse();
   for(const v of q){out.p.push(...v);out.u.push(v[0]/R,v[2]/R);}}}
 }
 for(const b of buffers.values()){const g=new THREE.BufferGeometry(),m=mat(b.k);g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(b.u,2));g.computeVertexNormals();
  if(m.vertexColors){const n=g.attributes.normal.array,c=new Float32Array(n.length);for(let i=0;i<n.length;i+=3){const v=Math.abs(n[i+1])>.7?.92:.74+.12*Math.abs(n[i]*.94-n[i+2]*.34);c[i]=c[i+1]=c[i+2]=v;}g.setAttribute('color',new THREE.BufferAttribute(c,3));}
  const mesh=new THREE.Mesh(g,m);mesh.name='heping-rooms-'+(b.i?'in-':'')+b.k;if(b.k==='glass'){mesh.renderOrder=2;glass=m;}(b.i?inside:shell).add(mesh);
  if(!['glass','frame','rail','wood'].includes(b.k))blockers.push(mesh);}
 for(const b of surface.liftSurfaces){const view=addElevators(THREE,{group:inside,props:inside,frame:b.frame,floors:b.floors,lifts:b.elevators});liftViews[b.osm]=view;blockers.push(...view.blockers);}
 // Loose furniture and theatre seats (estimates): full models only near the camera on its own floor, a few boxes elsewhere (THREE.LOD updates itself).
 const FACE=['y1','x1','y0','x0'];
 if(data.furniture){const f=frame(data.furniture.transform);for(const s of data.furniture.sets){const m=furnitureLod(THREE,s.items.map(([p,u,v,k,w,d,h,z,a])=>({p,at:[u,v],f:FACE[k],w,d,h,z,a})),f,s.y,'heping-furniture-'+data.osm+'-'+s.f);inside.add(m);}}
 // The inside is drawn only near the building (light for the user's Intel laptop).
 const box=boxOf(data.outline.flat()),update=(x,y,z)=>{const d=Math.hypot(Math.max(box[0]-x,0,x-box[2]),Math.max(box[1]-z,0,z-box[3]));inside.visible=d<RANGE;if(glass)glass.opacity=!inside.visible?.96:surface.contains(x,z)?.3:.8;};
 return{group,shell,inside,blockers,surface,update};
}
