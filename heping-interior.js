// Walkable interiors of the Heping roundabout buildings (行政大樓, 教育大樓, 圖書館), generated from the official floor
// plans by scripts/build-heping-interiors.py into campuses/heping/buildings/<id>/interior.json.
// Data is in building-local metres (u, v) with one rigid transform per building (frame: cx, cz, deg).
// This module has no THREE dependency for walking (tests import it in Node); rendering takes THREE as an argument.
import {ringDistance} from './planar.js';

const inRect=(p,r,m=0)=>p[0]>=r[0]-m&&p[0]<=r[2]+m&&p[1]>=r[1]-m&&p[1]<=r[3]+m;
const rectDistance=(p,r)=>Math.hypot(Math.max(r[0]-p[0],0,p[0]-r[2]),Math.max(r[1]-p[1],0,p[1]-r[3]));
export const CLEAR=.02;   // walking height above a surface

function grid(rects){
 const cells=new Map(),S=4;
 for(const r of rects)for(let i=Math.floor(r[0]/S);i<=Math.floor(r[2]/S);i++)for(let j=Math.floor(r[1]/S);j<=Math.floor(r[3]/S);j++){const k=i+','+j;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(r);}
 return(p,m)=>{const out=new Set();for(let i=Math.floor((p[0]-m)/S);i<=Math.floor((p[0]+m)/S);i++)for(let j=Math.floor((p[1]-m)/S);j<=Math.floor((p[1]+m)/S);j++)for(const r of cells.get(i+','+j)||[])out.add(r);return out;};
}

export function frameOf(fr){
 const a=fr.deg*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
 return{toLocal:(x,z)=>[(x-fr.cx)*ca+(z-fr.cz)*sa,-(x-fr.cx)*sa+(z-fr.cz)*ca],toWorld:(u,v)=>[fr.cx+u*ca-v*sa,fr.cz+u*sa+v*ca],yaw:-a,ca,sa};
}

// One building: surfaces, collision and floor lookup.
export function createInteriorSurface(data){
 const f=frameOf(data.frame),H=data.floorHeight,WH=data.wallHeight||H-.2,foot=data.footprint[0];
 const xs=foot.map(p=>p[0]),ys=foot.map(p=>p[1]),bbox=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
 const floors=data.floors.map(fl=>{
  const blocking=[...fl.walls,...fl.windows];
  return{...fl,near:grid(blocking),lowNear:grid(fl.low||[]),label:fl.floor==='R'?'屋頂':fl.floor};
 }).sort((a,b)=>a.y-b.y);
 const flights=data.stairs.flatMap(s=>s.flights.map(t=>({...t,stair:s.name}))),landings=data.stairs.flatMap(s=>s.landings);
 // Even-odd ray test with a cached bounding box per ring (support runs for every movement substep).
 const boxOf=new WeakMap(),inPoly=(p,ring)=>{let b=boxOf.get(ring);if(!b){const xs=ring.map(q=>q[0]),ys=ring.map(q=>q[1]);b=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];boxOf.set(ring,b);}
  if(!inRect(p,b))return false;let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],d=ring[j];if((a[1]>p[1])!==(d[1]>p[1])&&p[0]<(d[0]-a[0])*(p[1]-a[1])/(d[1]-a[1])+a[0])c=!c;}return c;};
 const onSlab=(p,fl)=>(fl.slab.some(r=>inPoly(p,r))&&!fl.holes.some(h=>inRect(p,h)))||(fl.extraSlabs||[]).some(r=>inRect(p,r));
 const flightHeight=(t,p)=>{const ax=t.axis==='u'?0:1,k=Math.max(0,Math.min(1,(p[ax]-t.from)/(t.to-t.from)));return t.y0+(t.y1-t.y0)*k;};
 // Highest walkable surface at or below y+step (stairs, landings, slabs, roofs, the open ground of 1F passages).
 // Callers decide how far a walker may drop (the world refuses steps that would fall into a stair well).
 const groundFloor=floors.find(g=>Math.abs(g.y)<.01);
 function supportLocal(p,y,step=.6){
  if(!inRect(p,bbox,.5))return null;
  let best=null;const lim=y+step,take=h=>{if(h<=lim&&(best===null||h>best))best=h;};
  for(const t of flights)if(inRect(p,t.rect))take(flightHeight(t,p));
  for(const l of landings)if(inRect(p,l.rect))take(l.y);
  for(const fl of floors){
   if(onSlab(p,fl))take(fl.y);
   const ry=fl.y+H;if(fl.roof.some(r=>inPoly(p,r))&&!(floors.find(g=>Math.abs(g.y-ry)<.01)?.holes||[]).some(h=>inRect(p,h)))take(ry);
  }
  // 1F open-air passages (pilotis drawn without a floor slab) stand on the campus ground.
  if(groundFloor&&inPoly(p,foot)&&!groundFloor.holes.some(h=>inRect(p,h)))take(0);
  return best===null?null:best+CLEAR;
 }
 const inside=(x,z)=>{const p=f.toLocal(x,z);return inRect(p,bbox)&&inPoly(p,foot);};
 const storeyAt=y=>{let s=null;for(const fl of floors)if(fl.y<=y+.45)s=fl;return s;};
 function blocked(x,z,r,y,riding=false){
  const p=f.toLocal(x,z);if(!inRect(p,bbox,r+.6))return false;
  const d=ringDistance(p[0],p[1],foot);
  // Scooters stay outside (the plans show no ramps); walking enters through the drawn door openings.
  if(riding)return d<r+.05;
  const fl=storeyAt(y);
  if(fl&&y<fl.y+H){
   for(const w of fl.near(p,r+.1))if(rectDistance(p,w)<r)return true;
   for(const w of fl.lowNear(p,r+.1))if(rectDistance(p,w)<r)return true;
  }
  return false;
 }
 function floorAt(x,z,y){if(!inside(x,z))return null;const fl=storeyAt(y);return fl?fl.label:null;}
 // A clear standing spot on a floor (teleports / floor search): nearest supported cell to the first stair's start.
 function spotOn(label){
  const fl=floors.find(g=>g.label===label);if(!fl)return null;
  const st=data.stairs[0],a=st.area,ax=st.axis==='u'?0:1,c=[(a[0]+a[2])/2,(a[1]+a[3])/2];
  const start=data.stairs[0].flights[0].from,dir=Math.sign(start-c[ax]);
  for(let d=.9;d<6;d+=.3){const p=[...c];p[ax]=start+dir*d;
   for(const off of [0,.8,-.8,1.6,-1.6]){const q=[...p];q[1-ax]+=off;if(onSlab(q,fl)){const [wx,wz]=f.toWorld(...q);if(!blocked(wx,wz,.35,fl.y+CLEAR)){const [sx,sz]=f.toWorld(...c);return{x:wx,y:fl.y+CLEAR,z:wz,yaw:Math.atan2(-(wx-sx),-(wz-sz))};}}}}
  return null;
 }
 return{data,key:data.key,name:data.name,id:data.building,frame:f,floors,inside,blocked,floorAt,spotOn,
  supportAt:(x,z,y)=>supportLocal(f.toLocal(x,z),y),
  footprintWorld:foot.map(p=>f.toWorld(...p))};
}

export function createInteriors(list){
 const items=list.map(createInteriorSurface);
 return{items,
  byId:id=>items.find(s=>s.id===id),
  at:(x,z)=>items.find(s=>s.inside(x,z))||null,
  blocked:(x,z,r,y,riding)=>items.some(s=>s.blocked(x,z,r,y,riding)),
  // null outside every footprint (the open ground handles it); otherwise the interior surface (may be null = no floor).
  support:(x,z,y)=>{for(const s of items)if(s.inside(x,z))return{h:s.supportAt(x,z,y)};return null;}};
}

// ---- rendering ----
function boxes(){const pos=[],nor=[];return{pos,nor,add(x0,y0,z0,x1,y1,z1){if(x1-x0<1e-4||y1-y0<1e-4||z1-z0<1e-4)return;
 const F=[[[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1],[1,0,0]],[[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[x0,y0,z0],[-1,0,0]],[[x0,y1,z0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[0,1,0]],[[x0,y0,z1],[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[0,-1,0]],[[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1]],[[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[0,0,-1]]];
 for(const[a,b,c,d,n]of F){pos.push(...a,...b,...c,...a,...c,...d);for(let i=0;i<6;i++)nor.push(...n);}}};}

export function addInteriorMeshes(THREE,parent,surface,{facadeColor='#d7c6b0'}={}){
 const data=surface.data,H=data.floorHeight,WH=data.wallHeight||H-.2,SL=data.slab||.2,f=surface.frame;
 const root=new THREE.Group();root.name=`heping-int-${data.key}`;root.position.set(data.frame.cx,0,data.frame.cz);root.rotation.y=f.yaw;parent.add(root);
 const mat=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.88,side:THREE.DoubleSide,...o});
 const M={paving:mat(0xd9d1c1),inner:mat(0xece6d6),facade:mat(facadeColor),floor:mat(0xd3cfc4,{emissive:0xc9c2b4,emissiveIntensity:.2}),tread:mat(0xc4beb0),rail:mat(0x7f898b),roof:mat(0xb9b4a8,{emissive:0xc9c2b4,emissiveIntensity:.25}),
  glass:mat(0x6f98a3,{transparent:true,opacity:.45,roughness:.3,depthWrite:false})};
 M.glass.userData.nightGlow=true;M.glass.userData.glowStrength=.5;
 const foot=data.footprint[0],edge=p=>{let d=Infinity;for(let i=0;i<foot.length;i++){const a=foot[i],b=foot[(i+1)%foot.length],dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l)):0;d=Math.min(d,Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t));}return d;};
 const shapeOf=(ring,holes=[])=>{const s=new THREE.Shape();ring.forEach(([u,v],i)=>i?s.lineTo(u,-v):s.moveTo(u,-v));s.closePath();
  for(const h of holes){const p=new THREE.Path();if(h.length===4&&!Array.isArray(h[0])){p.moveTo(h[0],-h[1]);p.lineTo(h[0],-h[3]);p.lineTo(h[2],-h[3]);p.lineTo(h[2],-h[1]);}else h.forEach(([u,v],i)=>i?p.lineTo(u,-v):p.moveTo(u,-v));p.closePath();s.holes.push(p);}return s;};
 const slabMesh=(ring,holes,y,m,name)=>{const g=new THREE.ExtrudeGeometry(shapeOf(ring,holes),{depth:SL,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,y-SL,0);const mesh=new THREE.Mesh(g,m);mesh.name=name;return mesh;};
 const groups=[];
 for(const fl of surface.floors){
  const g=new THREE.Group();g.name=`heping-int-${data.key}-${fl.floor}`;g.userData={floor:fl.floor,y:fl.y,label:fl.label};root.add(g);groups.push(g);
  const y=fl.y,top=y+WH;
  // 1F: the whole footprint gets an outdoor paving pad just below the floor (open passages under the upper storeys).
  if(Math.abs(y)<.01)g.add(slabMesh(foot,fl.holes,-.03,M.paving,`${g.name}-paving`));
  for(const ring of fl.slab){
   const holes=fl.holes.filter(h=>ringDistance((h[0]+h[2])/2,(h[1]+h[3])/2,ring)===0);
   g.add(slabMesh(ring,holes,y+.001,M.floor,`${g.name}-slab`));
  }
  for(const r of fl.extraSlabs||[])g.add(slabMesh([[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]],[],y+.001,M.floor,`${g.name}-bridge`));
  const upper=surface.floors.find(o=>Math.abs(o.y-(y+H))<.01);
  for(const ring of fl.roof)g.add(slabMesh(ring,(upper?.holes||[]).filter(h=>ringDistance((h[0]+h[2])/2,(h[1]+h[3])/2,ring)===0),y+H+.001,M.roof,`${g.name}-roof`));
  const inner=boxes(),facade=boxes(),glass=boxes(),rail=boxes();
  for(const r of fl.walls){const c=[(r[0]+r[2])/2,(r[1]+r[3])/2];(edge(c)<.55?facade:inner).add(r[0],y,r[1],r[2],top,r[3]);}
  for(const r of fl.windows){const c=[(r[0]+r[2])/2,(r[1]+r[3])/2],w=edge(c)<.55?facade:inner,thin=r[2]-r[0]<r[3]-r[1];
   w.add(r[0],y,r[1],r[2],y+.9,r[3]);w.add(r[0],y+2.6,r[1],r[2],top,r[3]);
   const m=thin?[(r[0]+r[2])/2-.02,r[1],(r[0]+r[2])/2+.02,r[3]]:[r[0],(r[1]+r[3])/2-.02,r[2],(r[1]+r[3])/2+.02];glass.add(m[0],y+.9,m[1],m[2],y+2.6,m[3]);}
  for(const r of fl.low||[])rail.add(r[0],y,r[1],r[2],y+1.1,r[3]);
  for(const[b,m,n]of [[inner,M.inner,'walls'],[facade,M.facade,'facade'],[glass,M.glass,'glass'],[rail,M.rail,'rails']]){if(!b.pos.length)continue;const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(b.pos,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(b.nor,3));const mesh=new THREE.Mesh(geo,m);mesh.name=`${g.name}-${n}`;if(n==='glass')mesh.renderOrder=3;g.add(mesh);}
 }
 // Stairs: treads and landings. Each storey's flights go into the lower floor's group (so a floor cut hides them).
 const groupAt=y=>{let best=groups[0];for(const g of groups)if(g.userData.y<=y+.01)best=g;return best;};
 const stepsBy=new Map(),stepsFor=y=>{const g=groupAt(y);if(!stepsBy.has(g))stepsBy.set(g,boxes());return stepsBy.get(g);};
 for(const st of data.stairs){
  for(const t of st.flights){const steps=stepsFor(t.y0);const ax=t.axis==='u'?0:1,n=12,rise=(t.y1-t.y0)/n,run=(t.to-t.from)/n,r=t.rect;
   for(let k=0;k<n;k++){const a=t.from+run*k,b=t.from+run*(k+1),lo=Math.min(a,b),hi=Math.max(a,b),top=t.y0+rise*(k+1),bot=top-.35;
    ax===0?steps.add(lo,bot,r[1],hi,top,r[3]):steps.add(r[0],bot,lo,r[2],top,hi);}}
  for(const l of st.landings){const r=l.rect;stepsFor(l.y-1).add(r[0],l.y-.2,r[1],r[2],l.y,r[3]);}
 }
 for(const[g,steps]of stepsBy){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(steps.pos,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(steps.nor,3));const m=new THREE.Mesh(geo,M.tread);m.name=`${g.name}-stairs`;g.add(m);}
 return{root,groups,meshes:(()=>{const a=[];root.traverse(o=>{if(o.isMesh&&!o.name.endsWith('-glass'))a.push(o);});return a;})()};
}
