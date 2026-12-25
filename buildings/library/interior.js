import {ringDistance} from '../../planar.js';
import {createToilets} from '../zhili/toilets.js';
import {createElevators,addElevators} from '../zhili/elevators.js';
import {buildFurniture} from '../zhili/furniture.js';
// 圖資大樓 (library): walkable B1 / 1F compiled from the user's floor plans by scripts/build-library-rooms.py (rooms) and scripts/build-library-interior.py (site).
// The data are world-coordinate prisms (walls, glass, columns, treads, planters…) and flat walk surfaces with
// heights relative to the B1 floor; the B1 floor sits on the building's terrain pad (terrain.platformHeight).
export const LIBRARY_OSM=381963953;
const CLEARANCE=.02,STEP_UP=.45,BODY_LOW=.3,BODY_HIGH=1.7;
const prepared=new WeakMap();
// Room furniture blocks as the rotated footprint of each piece (wall and ceiling pieces do not).
const HUNG=new Set(['board','whiteboard','bulletin','screen','roller','projector','clock','toolboard']);
function furnitureSolids(data){const out=[],T=data.transform;for(const f of data.floors)for(const it of data.furniture?.[f.label]||[]){if(HUNG.has(it.p))continue;const side=it.f[0]==='x',w=(side?it.d:it.w)/2,d=(side?it.w:it.d)/2,r=(it.a||0)*Math.PI/180,c=Math.cos(r),s=Math.sin(r),y=f.level+(it.z||0);
  out.push({p:[[[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>{const X=it.at[0]+u*c-v*s,Y=it.at[1]+u*s+v*c;return[T.a*X-T.b*Y+T.tx,T.b*X+T.a*Y+T.tz];})],y0:y,y1:y+Math.max(.5,it.h)});}return out;}
const frameOf=t=>({toDrawing:(x,z)=>[t.a*(x-t.tx)+t.b*(z-t.tz),-t.b*(x-t.tx)+t.a*(z-t.tz)],toWorld:(x,y)=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz],angle:Math.atan2(-t.b,t.a)});
function bbox(points){let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;for(const[x,z]of points){a=Math.min(a,x);b=Math.min(b,z);c=Math.max(c,x);d=Math.max(d,z);}return[a,b,c,d];}
// Spatial hash on a 4 m grid.
function index(items,boxOf){const cells=new Map();for(const it of items){const[a,b,c,d]=boxOf(it);for(let i=Math.floor(a/4);i<=Math.floor(c/4);i++)for(let j=Math.floor(b/4);j<=Math.floor(d/4);j++){const k=i+','+j;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(it);}}return(x,z,m=0)=>{const out=new Set();for(let i=Math.floor((x-m)/4);i<=Math.floor((x+m)/4);i++)for(let j=Math.floor((z-m)/4);j<=Math.floor((z+m)/4);j++)for(const it of cells.get(i+','+j)||[])out.add(it);return out;};}
function inTri(x,z,t,o){const ax=t[o],az=t[o+1],bx=t[o+2],bz=t[o+3],cx=t[o+4],cz=t[o+5];const d1=(x-bx)*(az-bz)-(ax-bx)*(z-bz),d2=(x-cx)*(bz-cz)-(bx-cx)*(z-cz),d3=(x-ax)*(cz-az)-(cx-ax)*(z-az);const neg=d1<0||d2<0||d3<0,pos=d1>0||d2>0||d3>0;return!(neg&&pos);}
function polyDistance(x,z,p){const outer=ringDistance(x,z,p[0]);if(outer===0){for(const h of p.slice(1)){const d=ringDistance(x,z,h);if(d===0){let e=Infinity;for(let i=0;i<h.length;i++){const a=h[i],b=h[(i+1)%h.length],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));e=Math.min(e,Math.hypot(x-a[0]-dx*u,z-a[1]-dz*u));}return e;}}return 0;}return outer;}
export const createLibrarySurface=(campus,terrain)=>createPrismSurface(campus,terrain,LIBRARY_OSM,campus.libraryInterior);
// The same prism engine carries 科技大樓 (buildings/technology/interior.js); `data` is that building's interior.json.
export function createPrismSurface(campus,terrain,osm,data){
 if(!prepared.has(campus))prepared.set(campus,new Map());const cache=prepared.get(campus);if(cache.has(osm))return cache.get(osm);
 const building=[...campus.places,...campus.buildings].find(b=>b.osm===osm);if(!data||!building)return null;
 const base=terrain.platformHeight(building);
 const floors=data.floors.map(f=>({label:f.label,level:f.level,y:base+f.level+CLEARANCE})),floorOf=y=>floors.findIndex(f=>y>f.y-.3&&y<f.y+2);
 const lifts=Object.entries(data.elevators||{}).map(([id,e])=>({id,frame:frameOf(e.frame),elevators:createElevators(e.specs,floors.map(f=>f.label))}));
 const tris=[];for(const w of data.walks)for(let o=0;o<w.t.length;o+=6)tris.push({t:w.t,o,y:base+w.y+CLEARANCE,yv:w.yv?[w.yv[o/2],w.yv[o/2+1],w.yv[o/2+2]].map(v=>base+v+CLEARANCE):null,box:[Math.min(w.t[o],w.t[o+2],w.t[o+4]),Math.min(w.t[o+1],w.t[o+3],w.t[o+5]),Math.max(w.t[o],w.t[o+2],w.t[o+4]),Math.max(w.t[o+1],w.t[o+3],w.t[o+5])]});
 const triAt=index(tris,t=>t.box);
 const solids=[...data.prisms.filter(p=>p.b),...furnitureSolids(data)].map(p=>({p:p.p,y0:base+p.y0,y1:base+p.y1,box:bbox(p.p[0])}));
 const solidAt=index(solids,s=>s.box);
 const slopeY=(x,z,t)=>{const q=t.t,o=t.o,ax=q[o],az=q[o+1],bx=q[o+2],bz=q[o+3],cx=q[o+4],cz=q[o+5],d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz)||1e-9,u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d;return t.yv[0]*u+t.yv[1]*v+t.yv[2]*(1-u-v);};
 function supportAt(x,z,y){let best=null;for(const t of triAt(x,z)){if(x<t.box[0]||x>t.box[2]||z<t.box[1]||z>t.box[3])continue;const h=t.yv?slopeY(x,z,t):t.y;if(h>y+STEP_UP||(best!==null&&h<=best))continue;if(inTri(x,z,t.t,t.o))best=h;}return best;}
 function blocked(x,z,r,y,riding=false){
  if(riding&&ringDistance(x,z,data.outline)<r)return true;
  for(const l of lifts)if(l.elevators.blocked(l.frame.toDrawing(x,z),r,floorOf(y),riding))return true;
  for(const s of solidAt(x,z,r+.1)){if(s.y1<=y+BODY_LOW||s.y0>=y+BODY_HIGH)continue;if(x<s.box[0]-r||x>s.box[2]+r||z<s.box[1]-r||z>s.box[3]+r)continue;if(polyDistance(x,z,s.p)<r)return true;}
  return false;
 }
 const contains=(x,z)=>ringDistance(x,z,data.outline)===0,result={osm,base,floors,supportAt,blocked,contains,lifts,frame:frameOf(data.transform)};
 // Two lifts in two directions (B in the north block, A turned towards the round hall): one lift view per frame.
 result.liftSurfaces=lifts.map(l=>({osm:l.id?osm+'-'+l.id:osm+'-lifts',base,floors,contains,frame:l.frame,elevators:l.elevators}));
 result.inLift=(x,z)=>lifts.some(l=>l.elevators.carAt(l.frame.toDrawing(x,z)));cache.set(osm,result);return result;
}
const COLORS={outer:0xc9ccc4,trim:0xe1e0d4,inner:0xece6d6,column:0xd9d6cb,ceiling:0xe9e7df,floor:0xd3cfc4,tread:0xc9c5b8,rail:0x8f979c,steel:0x7f898b,wood:0xa87c50,
 paving:0xcfc8b8,planter:0x9a8f80,soil:0x5f8a3e,pebble:0xb9b1a2,water:0x3f7d94,portal:0xe8e6de,paint:0xf2f2ec,roof:0xb7b8b1,frame:0x6f7a7d,glass:0x6f98a3,asphalt:0x4b4e50,road:0x3d4248,lawn:0x8d9c66,white:0xe6e3d9,skirting:0x4a4c4b,clear:0xb9c9c8,rod:0x9aa29f,tactile:0xc9a95c};
// Rooms are unlit with a fixed shade per face direction (as 致理's painted walls): lit, emissive walls clipped to pure white in daylight.
const INDOOR={inner:0xd9d2c3,column:0xdcd7cb,floor:0xffffff,tread:0xe6dfd2,wood:0xa8845f,steel:0x8f9896,white:0xe6e3d9,skirting:0x55585a,rod:0xa3aba8,tactile:0xc9a95c};
export function addLibraryInterior(THREE,parent,campus,terrain,data){campus.libraryInterior=data;return addPrismInterior(THREE,parent,campus,terrain,data,LIBRARY_OSM,'library');}
// name = mesh name prefix; colours / tile = facade colour overrides; furnished floors are built when somebody comes near them.
export function addPrismInterior(THREE,parent,campus,terrain,data,osm,name,{colours={},tile=['#cfd2cb','#b3b7af'],indoorRange=0}={}){
 (campus.planInteriors??={})[osm]=data;const COLOR={...COLORS,...colours};
 const building=[...campus.places,...campus.buildings].find(b=>b.osm===osm),base=terrain.platformHeight(building);
 const group=new THREE.Group();group.name=name+'-interior';parent.add(group);const detail=new THREE.Group();detail.name=name+'-details';group.add(detail);
 // Canvas textures (world-aligned UVs, 2.4 m repeat): floor tiles, T-bar ceiling, pavers, asphalt, facade tiles.
 const tex=(draw,size=256)=>{const c=document.createElement('canvas');c.width=c.height=size;draw(c.getContext('2d'),size);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;t.colorSpace=THREE.SRGBColorSpace;return t;};
 const grid=(bg,line,n,lw,noise=0)=>tex((g,s)=>{g.fillStyle=bg;g.fillRect(0,0,s,s);for(let k=0;k<noise;k++){g.fillStyle=`rgba(90,85,75,${Math.random()*.08})`;g.fillRect(Math.random()*s,Math.random()*s,2,2);}g.fillStyle=line;for(let i=0;i<n;i++){g.fillRect(i*s/n,0,lw,s);g.fillRect(0,i*s/n,s,lw);}});
 const maps={floor:()=>grid('#d6d2c8','#aaa498',4,3,1200),ceiling:()=>tex((g,s)=>{g.fillStyle='#e2e1da';g.fillRect(0,0,s,s);g.fillStyle='#ffffff';g.fillRect(s/4+4,s/4+4,s/2-8,s/4-8);g.fillStyle='#a9aaa5';for(let i=0;i<4;i++){g.fillRect(i*s/4-1,0,3,s);g.fillRect(0,i*s/4-1,s,3);}}),
  paving:()=>grid('#cbc3b2','#a99f8c',6,2,1500),asphalt:()=>grid('#4b4e50','#4b4e50',1,0,3000),road:()=>tex((g,s)=>{const im=g.createImageData(s,s);let r=38197;for(let i=0;i<im.data.length;i+=4){r=(r*1664525+1013904223)>>>0;const v=182+(r%37);im.data[i]=Math.round(v*0x3d/255);im.data[i+1]=Math.round(v*0x42/255);im.data[i+2]=Math.round(v*0x48/255);im.data[i+3]=255;}g.putImageData(im,0,0);},128),outer:()=>grid(...tile,3,2,600),tread:()=>grid('#cdc9bc','#b1ad9f',2,2,800),brick:()=>grid('#a98a80','#927469',8,2,900),roof:()=>grid('#b9bab3','#a3a49c',2,2,1500)};
 const mats={};const mat=k=>{if(!mats[k]){const c=COLOR[k]??0xcccccc,map=maps[k]?.()??null;
   mats[k]=k==='ceiling'?new THREE.MeshBasicMaterial({map,color:0xf4f2ea,side:THREE.DoubleSide}):k==='clear'?new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.24,depthWrite:false,side:THREE.DoubleSide}):INDOOR[k]!==undefined?new THREE.MeshBasicMaterial({color:INDOOR[k],map,vertexColors:true,side:THREE.DoubleSide}):new THREE.MeshStandardMaterial({color:map?0xffffff:c,map,roughness:k==='glass'||k==='water'?.25:k==='road'?1:.88,side:THREE.DoubleSide,...(k==='glass'?{transparent:true,opacity:.4,depthWrite:false}:{}),...(k==='water'?{transparent:true,opacity:.8}:{})});if(k==='glass'){mats[k].userData.nightGlow=true;mats[k].userData.glowStrength=.5;}}return mats[k];};
 // Prisms merged per material: top, bottom and side faces of each polygon (with holes), world-aligned UVs.
 const buffers=new Map();const buf=k=>{if(!buffers.has(k))buffers.set(k,{p:[],u:[]});return buffers.get(k);};
 const V=(x,z)=>new THREE.Vector2(x,z),R=2.4;
 for(const pr of data.prisms){if(!pr.m)continue;const out=buf(pr.m),y0=base+pr.y0,y1=base+pr.y1,rings=pr.p.map(r=>{const v=r.map(([x,z])=>V(x,z));return THREE.ShapeUtils.isClockWise(v)?v:v.reverse();});
  const outer=rings[0],holes=rings.slice(1).map(h=>h.slice().reverse()),all=[...outer,...holes.flat()];
  let faces=[];try{faces=THREE.ShapeUtils.triangulateShape(outer,holes);}catch(e){faces=[];}
  const top=(i,y)=>{out.p.push(all[i].x,y,all[i].y);out.u.push(all[i].x/R,all[i].y/R);};
  for(const f of faces){for(const i of f)top(i,y1);for(const i of f.slice().reverse())top(i,y0);}
  for(const r of [outer,...holes]){let s=0;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],l=Math.hypot(b.x-a.x,b.y-a.y),s1=s+l;
   out.p.push(a.x,y0,a.y,b.x,y0,b.y,b.x,y1,b.y,a.x,y0,a.y,b.x,y1,b.y,a.x,y1,a.y);out.u.push(s/R,y0/R,s1/R,y0/R,s1/R,y1/R,s/R,y0/R,s1/R,y1/R,s/R,y1/R);s=s1;}}}
 for(const sk of data.skirts||[]){const out=buf(sk.m||'trim'),[ax,az]=sk.a,[bx,bz]=sk.b,y0=base+sk.y0,ya=base+sk.ya,yb=base+sk.yb,l=Math.hypot(bx-ax,bz-az);
  out.p.push(ax,y0,az,bx,y0,bz,bx,yb,bz,ax,y0,az,bx,yb,bz,ax,ya,az);out.u.push(0,y0/R,l/R,y0/R,l/R,yb/R,0,y0/R,l/R,yb/R,0,ya/R);}
 for(const w of data.walks){if(!w.m)continue;const out=buf(w.m),y=base+w.y+.004;for(let o=0;o<w.t.length;o+=6)for(let j=0;j<6;j+=2){out.p.push(w.t[o+j],w.yv?base+w.yv[(o+j)/2]+.004:y,w.t[o+j+1]);out.u.push(w.t[o+j]/R,w.t[o+j+1]/R);}
  if(w.th){const under=buf('ceiling');for(let o=0;o<w.t.length;o+=6)for(const j of[4,2,0]){under.p.push(w.t[o+j],base+w.yv[(o+j)/2]-w.th,w.t[o+j+1]);under.u.push(w.t[o+j]/R,w.t[o+j+1]/R);}}}
 // Lawn slopes are long thin triangles; per-face shading reads as stripes, so normals are averaged per shared vertex.
 const smoothNormals=g=>{const p=g.attributes.position.array,n=g.attributes.normal.array,acc=new Map(),key=i=>Math.round(p[i]*50)+','+Math.round(p[i+2]*50);
  for(let i=0;i<p.length;i+=3){const k=key(i),a=acc.get(k)||[0,0,0];a[0]+=n[i];a[1]+=n[i+1];a[2]+=n[i+2];acc.set(k,a);}
  for(let i=0;i<p.length;i+=3){const a=acc.get(key(i)),l=Math.hypot(...a)||1;n[i]=a[0]/l;n[i+1]=a[1]/l;n[i+2]=a[2]/l;}g.attributes.normal.needsUpdate=true;};
 // Round posts, handrails, struts and props.
 {const up=new THREE.Vector3(0,1,0),A=new THREE.Vector3(),B=new THREE.Vector3(),q=new THREE.Quaternion(),v=new THREE.Vector3();
  for(const r of data.rods||[]){const out=buf(r.m);A.set(r.a[0],base+r.a[2],r.a[1]);B.set(r.b[0],base+r.b[2],r.b[1]);q.setFromUnitVectors(up,B.clone().sub(A).normalize());const n=r.r>.08?16:6,at=(P,i)=>v.set(Math.cos(i/n*Math.PI*2)*r.r,0,Math.sin(i/n*Math.PI*2)*r.r).applyQuaternion(q).add(P).toArray();
   for(let i=0;i<n;i++){out.p.push(...at(A,i),...at(B,i),...at(B,i+1),...at(A,i),...at(B,i+1),...at(A,i+1));for(let k=0;k<6;k++)out.u.push(0,0);}}}
 // Shade by face direction: floors and tops full, undersides darkest, walls between by heading.
 const shaded=g=>{const n=g.attributes.normal.array,c=new Float32Array(n.length);for(let i=0;i<n.length;i+=3){const y=n[i+1],s=y>.5?1:y<-.5?.8:.9+.06*Math.abs(n[i])-.02*n[i+2];c[i]=c[i+1]=c[i+2]=s;}g.setAttribute('color',new THREE.BufferAttribute(c,3));};
 const blockers=[];
 for(const[k,arr]of buffers){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(arr.p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(arr.u,2));g.computeVertexNormals();if(k==='lawn')smoothNormals(g);if(INDOOR[k]!==undefined)shaded(g);const m=new THREE.Mesh(g,mat(k));m.name=name+'-'+k;m.receiveShadow=true;m.castShadow=['outer','portal'].includes(k);if(k==='glass'||k==='water')m.renderOrder=2;group.add(m);if(['outer','inner','portal','column','roof','ceiling'].includes(k))blockers.push(m);}
 // Atrium dome (glass) over the pool.
 for(const d of data.domes||[]){const flat=d.s??.35,s=new THREE.Mesh(new THREE.SphereGeometry(d.r,40,10,0,Math.PI*2,0,Math.PI/2),mat('glass'));s.scale.y=flat;s.position.set(d.c[0],base+d.y,d.c[1]);s.name=name+'-dome';group.add(s);
  for(let i=0;i<12;i++){const rib=new THREE.Mesh(new THREE.TorusGeometry(d.r,.05,4,24,Math.PI),mat('frame'));rib.rotation.y=i/12*Math.PI;const holder=new THREE.Group();holder.position.set(d.c[0],base+d.y,d.c[1]);holder.scale.y=flat;holder.add(rib);group.add(holder);}}
 // Room numbers (user: numbers only), small plaques readable indoors.
 const cache=new Map();for(const l of data.labels||[]){if(!cache.has(l.n)){const c=document.createElement('canvas');c.width=128;c.height=64;const x=c.getContext('2d');x.fillStyle='rgba(40,52,60,.85)';x.fillRect(0,0,128,64);x.fillStyle='#f4f1e6';x.font='bold 40px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(l.n,64,34);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;cache.set(l.n,new THREE.SpriteMaterial({map:t,depthTest:true}));}
  const s=new THREE.Sprite(cache.get(l.n));s.scale.set(.7,.35,1);s.position.set(l.at[0],base+l.y,l.at[1]);s.name=name+'-room-'+l.n;detail.add(s);}
 // Toilets share the 致理 model kit: one kit per drawing direction (north block, south wing), drawn only from nearby.
 for(const key of new Set((data.toilets||[]).map(t=>t.frame))){const list=data.toilets.filter(t=>t.frame===key),a=key==='S'?19.47*Math.PI/180:0,T=data.transform,ca=Math.cos(a),sa=Math.sin(a),frame=frameOf(data.frames?.[key]??{a:T.a*ca-T.b*sa,b:T.b*ca+T.a*sa,tx:T.tx,tz:T.tz}),holder=new THREE.Group();holder.name=name+'-toilets-'+key;detail.add(holder);
  const kit=createToilets(THREE,{group,props:holder,frame});for(const t of list)kit.addFloor(t,base+t.level+CLEARANCE);kit.finish();
  const spots=list.map(t=>t.furniture[0]).filter(Boolean).map(f=>frame.toWorld(f.r[0],f.r[1])),inner=group.getObjectByName(name+'-inner'),before=inner.onBeforeRender;
  inner.onBeforeRender=(r,sc,cam)=>{before?.(r,sc,cam);holder.visible=spots.some(p=>Math.hypot(p[0]-cam.position.x,p[1]-cam.position.z)<16);};}
 const surface=createPrismSurface(campus,terrain,osm,data);
 for(const l of surface.liftSurfaces){const view=addElevators(THREE,{group,props:detail,frame:l.frame,floors:l.floors,lifts:l.elevators});(campus.liftViews??={})[l.osm]=view;blockers.push(...view.blockers);}
 // Furniture: one merged mesh per floor, built on the first visit and drawn only near its own height (slower integrated GPUs).
 // Small indoor-only parts (skirting, door leaves, rails…) are likewise left out when the building is far away.
 const watcher=group.getObjectByName(name+'-inner');
 if(data.furniture||indoorRange){const T=surface.frame,rooms=data.floors.filter(f=>data.furniture?.[f.label]?.length).map(f=>{const g=new THREE.Group();g.name=name+'-furniture-'+f.label;g.visible=false;group.add(g);return{f,g,build(){if(!g.children.length)g.add(buildFurniture(THREE,data.furniture[f.label],T,base+f.level+CLEARANCE,name+'-rooms-'+f.label));}};});
  const small=['skirting','clear','steel','wood','tactile','rod','tread'].map(k=>group.getObjectByName(name+'-'+k)).filter(Boolean),before=watcher.onBeforeRender;
  const update=cam=>{const p=cam.position,d=ringDistance(p.x,p.z,data.outline);for(const r of rooms){const dy=p.y-(base+r.f.level),near=d<34&&dy>-data.floorHeight*1.2&&dy<data.floorHeight*2.1;if(near)r.build();r.g.visible=near;}if(indoorRange)for(const m of small)m.visible=d<indoorRange;};
  watcher.onBeforeRender=(r,sc,cam)=>{before?.(r,sc,cam);if(cam.isPerspectiveCamera)update(cam);};group.userData.updateRooms=update;}
 return{group,detail,shell:group,blockers};
}
