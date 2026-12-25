import {addCampusCorridors} from './facilities/campus-corridors/renderer.js';
import {addBiologyLink} from './facilities/biology-link/renderer.js';
import {addZhiliCurbCuts} from './facilities/zhili-curbcuts/renderer.js';
import {addPlazaNook} from './facilities/plaza-nook/renderer.js';
import {addPlazaUpper} from './facilities/plaza-upper/renderer.js';
import {addTeachingCourtyard} from './facilities/teaching-courtyard/renderer.js';
import {accessStairs,stairBands,stairRing,supportOnStair,stairSurface,stairWidth} from './stair-layout.js';
import {connectionRing} from './building-layout.js';
import {subtract} from './road-ground.js';
import {ringDistance} from './terrain.js';
import {projectOnLine,platformHeightAt} from './site-physics.js';
import {corridorSupportAt} from './facilities/campus-corridors/surface.js';
export function stairHeightAt(x,z,currentY,campus,terrain,network){const platform=campus.zhiliPlatformSupport?.(x,z,currentY);if(platform!=null)return platform;for(const stairs of accessStairs(campus,terrain,network)){const height=supportOnStair(x,z,currentY,stairs);if(height!==null)return height;}return null;}
export function addConnections(THREE,group,campus,terrain,network,tileMaterial){
 const concrete=new THREE.MeshStandardMaterial({color:0xb9b7a9,roughness:.95}),brick=new THREE.MeshStandardMaterial({color:0xa66b58,roughness:.95});const blockers=[];
 function box(w,h,d,x,y,z,mat,angle=0,name=''){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.rotation.y=angle;m.name=name;m.receiveShadow=true;group.add(m);return m;}
 function prism(ring,top,bottom,mat,name){const shape=new THREE.Shape();ring.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();const g=new THREE.ExtrudeGeometry(shape,{depth:top-bottom,bevelEnabled:false});g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,mat);m.position.y=bottom;m.name=name;m.receiveShadow=true;group.add(m);return m;}
 function ramp(line,width,start,end,name){const [a,b]=line,l=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])/l*width/2,nz=(b[0]-a[0])/l*width/2,points=[[a[0]+nx,start,a[1]+nz],[a[0]-nx,start,a[1]-nz],[b[0]+nx,end,b[1]+nz],[b[0]-nx,end,b[1]-nz]],g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([...points[0],...points[2],...points[1],...points[1],...points[2],...points[3]],3));g.computeVertexNormals();const tiled=name==='courtyard-access-ramp';if(tiled){const positions=g.attributes.position,coords=[];for(let i=0;i<positions.count;i++)coords.push(positions.getX(i)/2.4,positions.getZ(i)/2.4);g.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));g.setAttribute('sidewalkEdgeDistance',new THREE.Float32BufferAttribute(Array(positions.count).fill(1),1));}const m=new THREE.Mesh(g,tiled?tileMaterial:new THREE.MeshStandardMaterial({color:0xc7c3b4,side:THREE.DoubleSide,roughness:1}));m.name=name;group.add(m);}
 const link=campus.levelLink,from=campus.places.find(a=>a.osm===link.from),to=campus.places.find(a=>a.osm===link.to),bridgeLevel=terrain.platformHeight(from),courtyardLevel=bridgeLevel+3.6,linkRing=connectionRing(link),foundation=terrain.platformHeight(to)-4;
 const teaching=(link.stairs||[]),cutPieces=(ring,cuts)=>cuts.reduce((pieces,cut)=>pieces.flatMap(p=>subtract(p.map(([x,z])=>[x,0,z]),cut).map(q=>q.map(([x,,z])=>[x,z]))),[ring]);
 // With Gauss's drawing-based interior the former Zhili–Gauss bridge sits inside Gauss: no stand-in foundation.
 for(const [i,piece] of (link.insideGauss?[]:cutPieces(linkRing,teaching.map(s=>stairRing(s)))).entries())prism(piece,bridgeLevel-.25,foundation,brick,i?'zhili-gauss-solid-foundation-'+i:'zhili-gauss-solid-foundation');
 if(campus.teachingAccess){const landing=campus.teachingAccess.lowerLanding,base=Math.min(...landing.map(([x,z])=>terrain.height(x,z)-1));for(const [i,piece]of cutPieces(landing,[linkRing,...teaching.map(s=>stairRing(s))]).entries()){// Over Zhili's B1 rooms the base stops inside the slab: it used to run down through B02 / B03 as a brick wall (black at night, user 2026-12-24).
   const b1=campus.zhiliInterior?.floors.find(q=>q.key==='B')?.outline,T=campus.zhiliInterior?.transform,over=b1&&piece.every(([x,z])=>ringDistance(T.a*(x-T.tx)+T.b*(z-T.tz),-T.b*(x-T.tx)+T.a*(z-T.tz),b1)<.5);
   blockers.push(prism(piece,bridgeLevel-.12,over?bridgeLevel-.18:base,brick,'compact-teaching-landing-foundation-'+i));}}
 campus.plazaTileMaterial=tileMaterial;// shared with the plan interiors: Gauss's exposed roofs at plaza level are drawn with the plaza tiles (user 2026-11-23)
 const plaza=addTeachingCourtyard(THREE,group,campus,terrain,tileMaterial);blockers.push(...plaza.blockers);
 const corridors=addCampusCorridors(THREE,group,campus,terrain,network,tileMaterial);blockers.push(...corridors.blockers);
 const curbCuts=addZhiliCurbCuts(THREE,group,campus,terrain,network,tileMaterial);if(curbCuts){blockers.push(...curbCuts.blockers);campus.zhiliCurbCutSupport=curbCuts.supportAt;campus.zhiliPlatformSupport=curbCuts.platformSupportAt;}
 const plazaUpper=curbCuts&&addPlazaUpper(THREE,group,bridgeLevel+3.6);if(plazaUpper)blockers.push(...plazaUpper.blockers);
 const plazaNook=plazaUpper&&addPlazaNook(THREE,group,bridgeLevel);if(plazaNook)blockers.push(...plazaNook.blockers);
 if(campus.courtyard&&!campus.courtyard.exteriorAccess)ramp(campus.courtyard.ramp,campus.courtyard.width,network.walkHeight(...campus.courtyard.ramp[0],terrain.height(...campus.courtyard.ramp[0])),campus.courtyard.rampTargetFloor===1?bridgeLevel:courtyardLevel,'courtyard-access-ramp');
 const bio=campus.bioConnection,bioLevel=terrain.platformHeight(campus.places.find(a=>a.osm===bio.from))+(bio.corridor?.floorHeight||3.6),bioRing=connectionRing(bio),stairs=bio.stairs,bioStairRing=stairRing(stairs),bottom=network.walkHeight(...stairs.line[1],terrain.height(...stairs.line[1]));
 const pieces=subtract(bioRing.map(([x,z])=>[x,0,z]),bioStairRing).map(p=>p.map(([x,,z])=>[x,z]));
 const bottomFoundation=Math.min(bottom-1,...bioRing.map(([x,z])=>terrain.height(x,z)-2));
 if(!bio.corridor)for(const [i,piece] of pieces.entries())prism(piece,bioLevel,bottomFoundation,concrete,'biology-solid-basement-'+i);
 if(bio.ramp&&!bio.corridor)ramp(bio.ramp,bio.accessWidth,terrain.height(...bio.ramp[0]),bioLevel,'biology-access-ramp');
 const stairDefinitions=accessStairs(campus,terrain,network),planters=[],stairMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide}),treadColor=new THREE.Color(0xc5c2b6),riserColor=new THREE.Color(0x888b80);
 // Batch the solid treads and flat intermediate landings into one mesh per staircase.
 for(const def of stairDefinitions){const positions=[],colors=[],base=/^zhili-ji/.test(def.id)?def.bottom-.25:Math.min(def.bottom-1,...stairRing(def).map(([x,z])=>terrain.height(x,z)-1));   // 己梯 stands on the lower plaza deck: its solid stops at the deck underside, never hanging into B1 (user 2026-11-23)
  
  const triangle=(a,b,c,color)=>{for(const p of [a,b,c]){positions.push(...p);colors.push(...color.toArray());}},quad=(a,b,c,d,color)=>{triangle(a,b,c,color);triangle(a,c,d,color);};
  const bands=def.ramp?[[0,def.flat[0]],[def.flat[0],def.flat[1]],[def.flat[1],1]].map(([start,end])=>({start,end})):stairBands(def);
  const riser=/^zhili-ji/.test(def.id)?new THREE.Color(0xc4bdb8):riserColor;for(const band of bands){const full=stairRing(def,band.start,band.end),lerp=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u),slices=def.bottomStations?def.bottomStations.slice(1).map((p,i)=>{const lo=(def.bottomStations[i].across+def.width/2)/def.width,hi=(p.across+def.width/2)/def.width;return[lerp(full[3],full[0],hi),lerp(full[2],full[1],hi),lerp(full[2],full[1],lo),lerp(full[3],full[0],lo)];}):[full];for(const [sliceIndex,ring] of slices.entries()){const at=(p,y)=>[p[0],y,p[1]],top=p=>def.ramp?stairSurface(def,projectOnLine(p[0],p[1],...def.line).t):stairSurface(def,band.start,p[0],p[1]);
   // The pale riser lip is part of the solid mesh, never a coplanar overlay.
   quad(...ring.map(p=>at(p,top(p))),treadColor);quad(...[...ring].reverse().map(p=>at(p,base)),riser);
   for(let i=0;i<ring.length;i++){if((i===0&&sliceIndex<slices.length-1)||(i===2&&sliceIndex>0))continue;const a=ring[i],b=ring[(i+1)%ring.length];quad(at(a,base),at(b,base),at(b,top(b)-.04),at(a,top(a)-.04),riser);quad(at(a,top(a)-.04),at(b,top(b)-.04),at(b,top(b)),at(a,top(a)),treadColor);}}}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();const mesh=new THREE.Mesh(geometry,stairMaterial);mesh.name=def.id==='biology'?'biology-east-staircase':def.id+(def.ramp?'-ramp':'-staircase');mesh.receiveShadow=true;mesh.userData={steps:def.steps,flights:def.flights,landings:(def.flights||1)-1};group.add(mesh);
  const [a,b]=def.line,dx=b[0]-a[0],dz=b[1]-a[1],run=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz),normal=[-dz/run,dx/run];
  // 便利商店前主階梯 side walls (user 2026-11-24: players stepped off the open sides and dropped 1-2 m): concrete cheek walls wherever the
  // ground beside the stair is lower than the tread by > 0.9 m and no plaza deck continues beside it. solidBlocked() mirrors them.
  // 便利商店前主階梯 (zhili-lower, user 2026-11-30): smooth sloped solid brick cheek walls with concrete coping cap along both sides (flush against column at x=16.50).
  if(def.id==='zhili-lower'){
   const lf=def.landingFraction||0,r1=(1-lf)/2,r2=r1+lf,mid=(def.top+def.bottom)/2,stations=[0,r1,r2,1];
   const addSlopedPrism=(p0,p1,bot0,top0,bot1,top1,hw,mat,name)=>{
    const sdx=p1[0]-p0[0],sdz=p1[1]-p0[1],sL=Math.hypot(sdx,sdz);if(sL<1e-4)return;const snx=-sdz/sL*hw,snz=sdx/sL*hw;
    const aLB=[p0[0]-snx,bot0,p0[1]-snz],aRB=[p0[0]+snx,bot0,p0[1]+snz],aLT=[p0[0]-snx,top0,p0[1]-snz],aRT=[p0[0]+snx,top0,p0[1]+snz];
    const bLB=[p1[0]-snx,bot1,p1[1]-snz],bRB=[p1[0]+snx,bot1,p1[1]+snz],bLT=[p1[0]-snx,top1,p1[1]-snz],bRT=[p1[0]+snx,top1,p1[1]+snz];
    const pos=[],q=(q0,q1,q2,q3)=>{pos.push(...q0,...q1,...q2,...q0,...q2,...q3);};
    q(aLT,aRT,bRT,bLT);q(aLB,bLB,bRB,aRB);q(aLB,aLT,bLT,bLB);q(aRB,bRB,bRT,aRT);q(aLB,aRB,aRT,aLT);q(bLB,bLT,bRT,bRB);
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
    const m=new THREE.Mesh(g,mat);m.name=name;m.receiveShadow=true;group.add(m);
   };
   for(const side of [-1,1]){
    const pts=stations.map(t=>{const w=stairWidth(def,t),px=a[0]+dx*t+normal[0]*side*(w/2+.15),pz=a[1]+dz*t+normal[1]*side*(w/2+.15);
     const h=t===0?def.top:t===1?(def.bottomAt?def.bottomAt(px,pz):def.bottom):mid;
     const g=network.walkHeight(px,pz,terrain.height(px,pz));return{p:[px,pz],h,g};});
    const bot=Math.min(...pts.map(s=>Math.min(s.h-.25,s.g-.15)));
    for(let i=0;i<pts.length-1;i++){const s0=pts[i],s1=pts[i+1];
     addSlopedPrism(s0.p,s1.p,bot,s0.h+.85,bot,s1.h+.85,.15,brick,'zhili-lower-cheek-wall');
     addSlopedPrism(s0.p,s1.p,s0.h+.85,s0.h+.91,s1.h+.85,s1.h+.91,.165,concrete,'zhili-lower-cheek-cap');}
   }}
  // Sloped steel handrails on both sides of 己梯 (zhili-ji-*, user 2026-11-29).
  if(/^zhili-ji/.test(def.id)&&!def.ramp){
   const rMat=new THREE.MeshStandardMaterial({color:0x8f979c,metalness:.5,roughness:.35}),rGeoms=[];
   const seg=(p0,p1,rad)=>{const v0=new THREE.Vector3(...p0),v1=new THREE.Vector3(...p1),dv=v1.clone().sub(v0),L=dv.length();if(L<.02)return;const g=new THREE.CylinderGeometry(rad,rad,L,8);g.translate(0,L/2,0);g.rotateX(Math.PI/2);const m=new THREE.Matrix4().lookAt(v1,v0,new THREE.Vector3(0,1,0));g.applyMatrix4(m);g.translate(v0.x,v0.y,v0.z);rGeoms.push(g);};
   const rN=Math.max(4,Math.round(run/1.05));
   for(const side of [-1,1]){
    const pts=[];
    for(let k=0;k<=rN;k++){const t=k/rN,w=stairWidth(def,t),px=a[0]+dx*t+normal[0]*side*(w/2-.06),pz=a[1]+dz*t+normal[1]*side*(w/2-.06),py=stairSurface(def,t,px,pz);pts.push([px,py,pz]);const pg=new THREE.CylinderGeometry(.024,.024,.94,8);pg.translate(px,py+.47,pz);rGeoms.push(pg);}
    for(let k=0;k<rN;k++){seg([pts[k][0],pts[k][1]+.94,pts[k][2]],[pts[k+1][0],pts[k+1][1]+.94,pts[k+1][2]],.028);seg([pts[k][0],pts[k][1]+.48,pts[k][2]],[pts[k+1][0],pts[k+1][1]+.48,pts[k+1][2]],.018);}
   }
   const rPos=[];for(const g of rGeoms){const ng=g.toNonIndexed(),p=ng.attributes.position;for(let i=0;i<p.count;i++)rPos.push(p.getX(i),p.getY(i),p.getZ(i));}
   const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(rPos,3));rg.computeVertexNormals();const rm=new THREE.Mesh(rg,rMat);rm.name=def.id+'-handrails';group.add(rm);
  }
  // Low stepped cheek walls border each flight; the central walking line stays open.
  for(const band of stairBands(def).filter(b=>b.landing)){const t=(band.start+band.end)/2,h=stairSurface(def,t),w=stairWidth(def,t);if(def.landingSidewalls!==false)for(const side of [-1,1])box(.45,.85,run*(band.end-band.start),a[0]+dx*t+normal[0]*side*(w/2+.25),h+.425,a[1]+dz*t+normal[1]*side*(w/2+.25),concrete,yaw,def.id+'-landing-sidewall');
   if(def.photoPlanters){const side=planters.length%2?1:-1,x=a[0]+dx*t+normal[0]*side*w*.23,z=a[1]+dz*t+normal[1]*side*w*.23,planterHeight=stairSurface(def,t,x,z);box(1.5,1,1.5,x,planterHeight+.5,z,concrete,0,'biology-stair-planter');box(1.2,.12,1.2,x,planterHeight+1.04,z,new THREE.MeshStandardMaterial({color:0x617b46,roughness:1}));planters.push({x,z,y:planterHeight,radius:1.05});}}
 }
 // Drawing-based Bio link (2026-11-23): glazed hall, deck rails, closed sewage room, flower plaza, terraced planters.
 const bioLink=stairs.kind==='terraces'?addBiologyLink(THREE,group,campus,terrain,network,tileMaterial):null;if(bioLink)blockers.push(...bioLink.blockers);
 // Wide entrance lintel and recessed lobby between the two biology wings, facing S01 (superseded map-sketch layout only).
 if(!bioLink){const [sa,sb]=stairs.line,run=Math.hypot(sb[0]-sa[0],sb[1]-sa[1]),normal=[-(sb[1]-sa[1])/run,(sb[0]-sa[0])/run],yaw=Math.atan2(sb[0]-sa[0],sb[1]-sa[1]);
 const entranceLevel=stairs.topLevel==='biology-lower'?bioLevel-3.6:bioLevel;
 box(stairs.topWidth+1,.25,1,sa[0]-.2,entranceLevel+3.475,sa[1],concrete,yaw,'biology-central-entrance');
 for(const side of [-1,1])box(.65,3.1,.65,sa[0]+normal[0]*side*(stairs.topWidth/2+.2)-1.2,entranceLevel+1.55,sa[1]+normal[1]*side*(stairs.topWidth/2+.2),concrete);
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=128;const ctx=canvas.getContext('2d');ctx.fillStyle='#b9b7a9';ctx.fillRect(0,0,768,128);ctx.fillStyle='#c9ad62';ctx.font='bold 70px serif';ctx.textAlign='center';ctx.fillText('生 科 大 樓',384,90);const sign=new THREE.Mesh(new THREE.PlaneGeometry(8,.85),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),side:THREE.DoubleSide}));sign.position.set(sa[0]+.05,entranceLevel+2.8,sa[1]);sign.rotation.y=yaw;sign.name='biology-central-lintel-sign';group.add(sign);}
 return{blockers,bridgeLevel,courtyardLevel,bioLevel,corridorGroundAt:corridors.groundHeightAt,stairsBottom:bottom,solidBlocked(x,z,r,currentY=Infinity){
  if(plaza.blocked(x,z,r,currentY)||corridors.blocked(x,z,r,currentY)||curbCuts?.blocked(x,z,r,currentY)||plazaUpper?.blocked(x,z,r,currentY)||plazaNook?.blocked(x,z,r,currentY))return true;
  if(!campus.courtyard.exteriorAccess&&campus.courtyard.accessRampRing&&ringDistance(x,z,campus.courtyard.accessRampRing)===0&&platformHeightAt(x,z,currentY,campus,terrain,network)===null)return true;
  if(planters.some(p=>Math.hypot(x-p.x,z-p.z)<p.radius+r&&Math.abs(currentY-p.y)<2))return true;
  if(bioLink?.blocked(x,z,r,currentY))return true;
  // 己梯 stands on the lower plaza deck with its solid stopping at the deck underside, so the basement beneath it stays open (user 2026-11-24); other stairs keep a full-height solid.
  for(const s of stairDefinitions){if(s.id!=='zhili-lower')continue;const p=projectOnLine(x,z,...s.line),half=stairWidth(s,Math.max(0,Math.min(1,p.t)))/2;
   if(p.t>=-.01&&p.t<=1.01&&p.distance>half+.1&&p.distance<half+.6&&currentY-network.walkHeight(x,z,terrain.height(x,z))>.9&&stairHeightAt(x,z,currentY,campus,terrain,network)===null&&corridorSupportAt(x,z,currentY,campus,terrain,network)===null)return true;}
  if(stairDefinitions.some(s=>ringDistance(x,z,stairRing(s))===0&&!(/^zhili-ji/.test(s.id)&&currentY<s.bottom-.8))&&stairHeightAt(x,z,currentY,campus,terrain,network)===null)return true;
  if(!bio.corridor&&ringDistance(x,z,bioRing)===0&&currentY<bioLevel-.6&&stairHeightAt(x,z,currentY,campus,terrain,network)===null)return true;
  if(campus.teachingAccess&&ringDistance(x,z,campus.teachingAccess.lowerLanding)===0&&currentY<bridgeLevel-.5&&stairHeightAt(x,z,currentY,campus,terrain,network)===null)return true;
  if(!link.insideGauss&&ringDistance(x,z,linkRing)===0&&currentY<bridgeLevel-.5&&stairHeightAt(x,z,currentY,campus,terrain,network)===null)return true;
  return false;
 }};
}
