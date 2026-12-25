import {createJiyuanSurface,JIYUAN_OSM} from './surface.js';
import {ringDistance} from '../../planar.js';
// Author detail dimensions in the original metres, then scale the whole model in XYZ.
// Inverse-transform compiled world vertices so the parent transform does not scale them twice.
export function unscaledRenderSurface(world,scale,pivot,ground){
 const point=([x,z])=>[pivot[0]+(x-pivot[0])/scale,pivot[1]+(z-pivot[1])/scale];
 const ring=r=>r.map(point),regions=r=>r.map(region=>region.map(ring));
 return{base:ground+(world.base-ground)/scale,floors:world.floors.map(f=>({...f,height:f.height/scale,level:ground+(f.level-ground)/scale,
  regions:regions(f.regions),slabEdges:(f.slabEdges||[]).map(ring),slabTriangles:(f.slabTriangles||f.floorTriangles).map(ring),platforms:(f.platforms||[]).map(p=>({...p,height:p.height/scale,ring:ring(p.ring),...(p.riser?{riser:ring(p.riser),riserTop:p.riserTop/scale}:{}),triangles:p.triangles.map(ring)})),columns:(f.columns||[]).map(ring),shafts:(f.shafts||[]).map(ring),closedDoors:(f.closedDoors||[]).map(d=>({...d,line:ring(d.line)})),floorTriangles:f.floorTriangles.map(ring),roofTriangles:f.roofTriangles.map(ring),walls:f.walls.map(ring),windows:f.windows.map(ring),innerWindows:(f.innerWindows||[]).map(ring),alcoveWalls:(f.alcoveWalls||[]).map(ring),lintels:(f.lintels||[]).map(ring),furniture:(f.furniture||[]).map(v=>({...v,ring:ring(v.ring),...(v.center?{center:point(v.center)}:{}),...(v.triangles?{triangles:v.triangles.map(ring)}:{}),...(v.panels?{panels:v.panels.map(ring)}:{})})),entrances:f.entrances.map(ring),
  doors:f.doors.map(d=>({...d,line:ring(d.line)})),partitions:(f.partitions||[]).map(ring),shaftWalls:(f.shaftWalls||[]).map(ring),planters:(f.planters||[]).map(ring),cabinets:(f.cabinets||[]).map(c=>({...c,center:point(c.center)})),vents:(f.vents||[]).map(ring),spaces:f.spaces.map(s=>({...s,center:point(s.center),ring:ring(s.ring),triangles:s.triangles.map(ring),...(s.door?{door:ring(s.door)}:{}),...(s.fixtures?{fixtures:s.fixtures.map(v=>({...v,center:point(v.center)}))}:{})})),
  stairs:f.stairs.map(s=>({...s,route:ring(s.route),solidDrop:(s.solidDrop||0)/scale,bounds:ring(s.bounds),treads:s.treads.map(t=>({...t,height:t.height/scale,ring:ring(t.ring),...(t.triangles?{triangles:t.triangles.map(ring),edge:ring(t.edge)}:{})}))}))}))};
}
// The compiled plan drives both meshes and walking. No terrain/road source is changed here.
export function addJiyuanInterior(THREE,parent,campus,terrain,data){
 campus.jiyuanInterior=data;const worldSurface=createJiyuanSurface(campus,terrain),scale=data.modelScale||1,pivot=data.scalePivot||[0,0],ground=terrain.platformHeight(campus.places.find(b=>b.osm===JIYUAN_OSM)),surface=unscaledRenderSurface(worldSurface,scale,pivot,ground),base=surface.base,lift=(data.baseLift||0)/scale;
 const group=new THREE.Group();group.name='jiyuan-interior';group.scale.setScalar(scale);group.position.set((1-scale)*pivot[0],(1-scale)*ground,(1-scale)*pivot[1]);parent.add(group);const blockers=[],props=new THREE.Group();props.name='jiyuan-interior-details';group.add(props);
 const cube=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D(),batches=new Map(),materials={};
 for(const[k,color]of Object.entries({wall:0xb87d62,inner:0xebe5d5,frame:0xb7b8ae,floor:0xd6d1c5,bath:0xc4d9d4,wood:0x8b6446,white:0xf5f2e8,steel:0x858f91,dark:0x29484e,water:0x78b0b1,glass:0x719eaa,landing:0xd5d2c6,partition:0xa9c3c4,cabinet:0xd9d4c4,planter:0xb9b2a4,soil:0x5b4634,shrub:0x4f7d3c,door:0x6f7f7c,exit:0x3f7d62,desk:0xb79f83,wardrobe:0xc9bca9,locker:0xa7b0b1,bedwood:0xd0ac7c,bedsteel:0x7f929f,bedpale:0xe0cfae,rubber:0x33312f,chrome:0xc3c7c6,mattress:0xe6e0d4,quilt:0x9fb0b3,sofa:0x9aa595}))materials[k]=new THREE.MeshStandardMaterial({color,roughness:.85,side:THREE.DoubleSide});
 materials.chrome.roughness=.35;materials.chrome.metalness=.15;
 // Slab undersides face the hemisphere ground colour; an unlit ceiling keeps eye-level views neutral.
 materials.ceiling=new THREE.MeshBasicMaterial({color:0xd9d4c8,side:THREE.DoubleSide});
 function ceiling(triangles,y,name){const positions=[];for(const tri of triangles)for(const[x,z]of [...tri].reverse())positions.push(x,y-.004,z);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();const m=new THREE.Mesh(g,materials.ceiling);m.name=name;props.add(m);}
 function box(w,h,d,x,y,z,key='inner',angle=0,level=0){const k=key+':'+level;if(!batches.has(k))batches.set(k,[]);batches.get(k).push({w,h,d,x,y,z,angle});}
 function segment(a,b,y,h,key='inner',width=.15,level=0){const dx=b[0]-a[0],dz=b[1]-a[1];box(Math.hypot(dx,dz),h,width,(a[0]+b[0])/2,y+h/2,(a[1]+b[1])/2,key,Math.atan2(-dz,dx),level);}
 function meshTriangles(triangles,y,bottom,key,name,owner=group){const positions=[];for(const tri of triangles){for(const[x,z]of tri)positions.push(x,y,z);if(bottom!==null)for(const[x,z]of [...tri].reverse())positions.push(x,bottom,z);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();const m=new THREE.Mesh(g,materials[key]);m.name=name;m.receiveShadow=true;owner.add(m);blockers.push(m);return m;}
 function rail(a,b,y1,y2,level){const dx=b[0]-a[0],dz=b[1]-a[1],dy=y2-y1,length=Math.hypot(dx,dz,dy),key='steel:'+level;if(!batches.has(key))batches.set(key,[]);const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),new THREE.Vector3(dx,dy,dz).normalize());batches.get(key).push({w:length,h:.06,d:.06,x:(a[0]+b[0])/2,y:(y1+y2)/2,z:(a[1]+b[1])/2,quaternion:q});}
 function label(text,x,y,z,angle=0,width=1.05){const canvas=document.createElement('canvas');canvas.width=256;canvas.height=96;const c=canvas.getContext('2d');c.fillStyle='#23434b';c.fillRect(0,0,256,96);c.fillStyle='#fff1cc';c.font='bold 46px sans-serif';c.textAlign='center';c.fillText(text,128,64);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(width,width*.375),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));m.position.set(x,y,z);m.rotation.y=angle;props.add(m);return m;}
 // Columns and closed pipe shafts: one merged mesh per floor.
 function prisms(rings,y1,y2,key,name,owner=group){if(!rings.length)return;const positions=[];for(const ring of rings){const area=ring.reduce((a,p,i)=>{const q=ring[(i+1)%ring.length];return a+p[0]*q[1]-q[0]*p[1];},0),r=area>0?[...ring].reverse():ring;for(let i=0;i<r.length;i++){const[a,b]=[r[i],r[(i+1)%r.length]];positions.push(a[0],y1,a[1],b[0],y1,b[1],b[0],y2,b[1],a[0],y1,a[1],b[0],y2,b[1],a[0],y2,a[1]);}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();const m=new THREE.Mesh(g,materials[key]);m.name=name;m.receiveShadow=true;owner.add(m);blockers.push(m);}
 // Room and reception furniture; local +z is the back (wall side), like the bathroom fixtures.
 // Wooden bunk parts shared by every bed (origin on the floor at the bed centre, ladder at one end of the front):
 // the upper front board that steps down in a curve towards the ladder, and the bent stainless ladder. Built for both ladder ends.
 const bedGeometry={};
 function bedParts(){if(bedGeometry[1])return bedGeometry;const w=1.96,d=.96,front=-d/2,merge=list=>{const g=new THREE.BufferGeometry();for(const n of['position','normal']){const parts=list.map(q=>(q.index?q.toNonIndexed():q).attributes[n].array),all=new Float32Array(parts.reduce((t,p)=>t+p.length,0));let o=0;for(const p of parts){all.set(p,o);o+=p.length;}g.setAttribute(n,new THREE.BufferAttribute(all,3));}return g;};
  const s=new THREE.Shape(),x1=-w/2+.26,x2=w/2;s.moveTo(x1,1.33);s.lineTo(x2,1.33);s.lineTo(x2,1.57);s.lineTo(.62,1.57);s.bezierCurveTo(.44,1.57,.46,1.8,.28,1.8);s.lineTo(x1,1.8);s.closePath();
  const board=new THREE.ExtrudeGeometry(s,{depth:.026,bevelEnabled:false,curveSegments:8});board.translate(0,0,front);
  const V=(x,y,z)=>new THREE.Vector3(x,y,z),rails=[w/2-.05,w/2-.47],lean=y=>front-.12+.08*y/1.15;
  // The inner rail bends in under the board; the outer one runs on up as a hooped handrail beside the upper bunk.
  const foot=x=>[V(x,.03,lean(.03)),V(x,.6,lean(.6)),V(x,1.15,lean(1.15))],[outer,inner]=rails;
  const tubes=[new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...foot(inner),V(inner,1.29,front-.015),V(inner,1.36,front+.07)]),12,.019,6),
   new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...foot(outer),V(outer,1.35,front-.025),V(outer,1.75,front-.025),V(outer,2.12,front-.025),V(outer,2.22,front+.005),V(outer,2.25,front+.05),V(outer,2.22,front+.095),V(outer,2.12,front+.125),V(outer,1.72,front+.125)]),30,.019,6)];
  for(let k=0;k<5;k++){const y=.24+k*.225,r=new THREE.CylinderGeometry(.012,.012,.42,6);r.rotateZ(Math.PI/2);r.translate(w/2-.26,y,lean(y));tubes.push(r);}
  const feet=rails.map(x=>{const g=new THREE.CylinderGeometry(.024,.032,.05,8);g.translate(x,.025,front-.12);return g;});
  // Mirrored copy for a ladder at the other end: x and the normals flip, and so does the winding.
  const mirror=g=>{const m=g.clone();for(const n of['position','normal']){const q=m.attributes[n].array;for(let i=0;i<q.length;i+=9)for(let k=0;k<3;k++){q[i+k*3]=-q[i+k*3];if(k===2)for(let c=0;c<3;c++)[q[i+3+c],q[i+6+c]]=[q[i+6+c],q[i+3+c]];}m.attributes[n].needsUpdate=true;}return m;};
  // Pale front board of the 1.82 m steel bunk: full height at the head, one curve down, rounded end at the ladder.
  const t=new THREE.Shape();t.moveTo(-.855,1.42);t.lineTo(.26,1.42);t.lineTo(.26,1.56);t.quadraticCurveTo(.26,1.61,.2,1.61);t.lineTo(-.02,1.61);t.bezierCurveTo(-.17,1.61,-.15,1.8,-.3,1.8);t.lineTo(-.855,1.8);t.closePath();
  const pale=new THREE.ExtrudeGeometry(t,{depth:.02,bevelEnabled:false,curveSegments:8});pale.translate(0,0,front-.004);
  const flip=set=>Object.fromEntries(Object.entries(set).map(([k,g])=>[k,mirror(g)])),wood={bedwood:merge([board]),chrome:merge(tubes),rubber:merge(feet)},steel={bedpale:merge([pale])};
  bedGeometry[1]={wood,steel};bedGeometry[-1]={wood:flip(wood),steel:flip(steel)};return bedGeometry;}
 function furnish(f){const desks=[],beds=[],level=f.floor+':far'; // batched apart so the whole furniture hides with the interior details when far away
  for(const[i,v]of f.furniture.entries()){const name='jiyuan-furniture-'+f.floor+'-'+i,[x,z]=v.center||[0,0],a=v.angle||0,put=(w,h,d,dx,y,dz,key)=>{const u=dx*Math.cos(a)+dz*Math.sin(a),q=-dx*Math.sin(a)+dz*Math.cos(a);box(w,h,d,x+u,f.level+y,z+q,key,a,level);};
   if(v.type==='desk'){desks.push(v);
    if(v.panels){for(const[p,q]of v.panels)box(.03,.71,Math.hypot(q[0]-p[0],q[1]-p[1])*.84,(p[0]+q[0])/2,f.level+.355,(p[1]+q[1])/2,'desk',Math.atan2(q[0]-p[0],q[1]-p[1]),level);continue;}
    // End panels and dividers between the four seats stand along the desk depth.
    const c=Math.cos(a),n=Math.sin(a),along=v.ring.map(([px,pz])=>px*c-pz*n),deep=v.ring.map(([px,pz])=>px*n+pz*c),lo=Math.min(...along)+.35,hi=Math.max(...along)-.35,front=Math.min(...deep),back=Math.max(...deep);
    for(let k=0;k<=4;k++){const u=lo+(hi-lo)*k/4,w=(front+back)/2;box(.03,.71,(back-front)*.8,u*c+w*n,f.level+.355,-u*n+w*c,'desk',a,level);}}
   if(v.type==='sofa'){meshTriangles(v.triangles,f.level+.42,null,'sofa',name,props);prisms([v.ring],f.level,f.level+.42,'sofa',name+'-edge');}
   if(v.type==='roundTable'){for(let k=0;k<6;k++)box(v.radius*2*Math.cos(Math.PI/12),.04,v.radius*2*Math.sin(Math.PI/12),x,f.level+.7,z,'desk',k*Math.PI/6,level);put(.09,.7,.09,0,.35,0,'steel');put(.5,.03,.5,0,.015,0,'steel');}
   if(v.type==='table'){const[w,d]=v.size;put(w,.05,d,0,.425,0,'desk');for(const sx of[-1,1])for(const sz of[-1,1])put(.06,.4,.06,sx*(w/2-.06),.2,sz*(d/2-.06),'desk');}
   // Five-tier wooden cabinet, open towards the room.
   if(v.type==='shelf'){const[w,d]=v.size;for(const s of[-1,1])put(.025,1.8,d,s*(w/2-.0125),.9,0,'desk');put(w-.05,1.8,.02,0,.9,d/2-.01,'desk');for(let k=0;k<=5;k++)put(w-.05,.025,d-.02,0,.0125+k*.355,-.01,'desk');}
   if(v.type==='officeDesk'){const[w,d]=v.size;put(w,.04,d,0,.73,0,'desk');put(.03,.71,d-.04,-w/2+.03,.355,0,'desk');put(.36,.69,d-.06,w/2-.2,.365,.01,'wardrobe');for(const y of[.15,.38,.6]){put(.33,.2,.02,w/2-.2,y,-d/2+.035,'mattress');put(.12,.02,.02,w/2-.2,y+.03,-d/2+.018,'steel');}}
   if(v.type==='chair'){put(.42,.04,.4,0,.45,0,'desk');put(.4,.34,.03,0,.72,-.19,'desk');for(const sx of[-1,1])for(const sz of[-1,1])put(.03,sz<0?.86:.44,.03,sx*.18,sz<0?.43:.22,sz*.18,'steel');}
   if(v.type==='wardrobe'){const[w,d]=v.size;put(w,1.76,d-.03,0,.92,.015,'wardrobe');put(w-.04,.08,d-.08,0,.04,.02,'dark');
    for(const s of[-1,1]){put(w/2-.012,1.72,.022,s*w/4,.93,-d/2+.012,'mattress');put(.018,.2,.025,s*.045,.98,-d/2-.01,'steel');}}
   // Steel cabinet: two metal doors with louvres at the top and bottom.
   if(v.type==='locker'){const[w,d]=v.size;put(w,1.74,d-.03,0,.93,.015,'locker');put(w-.04,.06,d-.08,0,.03,.02,'dark');
    for(const s of[-1,1]){put(w/2-.01,1.7,.02,s*w/4,.93,-d/2+.012,'locker');for(const y of[.3,.35,.4,1.5,1.55,1.6])put(w/2-.14,.014,.012,s*w/4,y,-d/2-.002,'steel');put(.016,.14,.025,s*.04,1,-d/2-.01,'dark');}put(.008,1.7,.024,0,.93,-d/2+.012,'dark');}
   if(v.type==='bunk'){
    // School-length beds are wooden with a stainless ladder (user photo of 206, 2026-12-24); the short ones (202, 206 window side, 211 and their mirrors) are steel.
    const[w,d]=v.size,e=v.ladder||1;
    for(const y of[.36,1.46]){put(w-.06,.1,d-.06,0,y+.09,0,'mattress');put(.32,.09,d-.35,-e*(w/2-.27),y+.18,0,'mattress');put(w*.52,.05,d-.12,e*w*.17,y+.16,0,'quilt');}
    if(v.frame==='steel'){const F=-d/2;
     // Blue-grey slotted steel bunk with pale boards (user photo of the window-side bed of 206).
     for(const sx of[-1,1])for(const sz of[-1,1]){const pw=sx===e&&sz<0?.075:.05;put(pw,1.9,.045,sx*(w/2-pw/2),.95,sz*(d/2-.0225),'bedsteel');put(pw+.006,.03,.05,sx*(w/2-pw/2),1.915,sz*(d/2-.0225),'rubber');if(sz<0)for(let k=0;k<7;k++)put(.012,.012,.006,sx*(w/2-pw/2),.2+k*.25,F-.001,'rubber');}
     for(const y of[.36,1.46]){for(const z of[-1,1])put(w-.1,.07,.03,0,y,z*(d/2-.02),'bedsteel');for(const x of[-1,1])put(.03,.07,d-.09,x*(w/2-.02),y,0,'bedsteel');put(w-.06,.02,d-.07,0,y+.03,0,'bedpale');put(w-.1,.24,.018,0,y+.16,d/2-.05,'bedpale');}
     // End boards: head end below, both ends above.
     put(.018,.3,d-.1,-e*(w/2-.055),.55,0,'bedpale');for(const x of[-1,1])put(.018,.3,d-.1,x*(w/2-.055),1.65,0,'bedpale');
     // Ladder hung between the two front rails.
     for(const x of[.3,.7])put(.045,1.24,.025,e*x,.9,F-.014,'bedsteel');for(let k=0;k<4;k++)put(.36,.028,.028,e*.5,.45+k*.28,F-.014,'bedsteel');
     beds.push({x,z,a,e,kind:'steel'});
    }else{const head=-e*(w/2-.13);
     // Closed base with a front board and two drawers; upper bunk slab.
     put(w-.02,.34,d-.05,0,.17,.02,'bedwood');put(w-.26,.13,.026,e*.13,.395,-d/2+.013,'bedwood');
     for(const x of[-.2,.2]){put(.38,.24,.02,-e*x,.17,-d/2+.012,'bedwood');put(.39,.006,.024,-e*x,.294,-d/2+.012,'rubber');put(.006,.24,.024,-e*(x+.195),.17,-d/2+.012,'rubber');put(.03,.035,.03,-e*x,.2,-d/2-.008,'rubber');}
     put(w-.03,.1,d-.03,0,1.45,.01,'bedwood');
     // Guard board across the foot of the upper bunk (user: nobody may roll out there) and a low one along the wall.
     put(.026,.42,d-.03,e*(w/2-.013),1.59,.013,'bedwood');put(w-.28,.24,.02,e*.13,1.55,d/2-.012,'bedwood');
     // Head end: tall front and wall-side uprights with a shelf above each bunk; the foot rests on a wall-side post.
     for(const z of[-1,1])put(.26,2.3,.025,head,1.15,z*(d/2-.0125),'bedwood');for(const y of[1.19,2.1])put(.25,.025,d-.05,head,y,0,'bedwood');
     // Cream back panel closing the head end behind the shelves (user: never see-through), set in so no window sill pokes through.
     put(.018,1.76,d-.05,-e*(w/2-.09),1.22,0,'mattress');
     put(.08,1.42,.025,e*(w/2-.04),.71,d/2-.0125,'bedwood');beds.push({x,z,a,e,kind:'wood'});
    }
   }
  }
  for(const e of[1,-1])for(const kind of['wood','steel']){const set=beds.filter(b=>b.e===e&&b.kind===kind);if(set.length)for(const[key,g]of Object.entries(bedParts()[e][kind])){const m=new THREE.InstancedMesh(g,materials[key],set.length);m.name='jiyuan-beds-'+kind+'-'+key+'-'+e+'-'+f.floor;
   set.forEach((b,i)=>{dummy.position.set(b.x,f.level,b.z);dummy.rotation.set(0,b.a,0);dummy.scale.set(1,1,1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);});m.computeBoundingSphere();m.receiveShadow=true;props.add(m);}}
  if(desks.length){const name='jiyuan-desks-'+f.floor;meshTriangles(desks.flatMap(v=>v.triangles),f.level+.75,f.level+.71,'desk',name,props);prisms(desks.map(v=>v.ring),f.level+.71,f.level+.75,'desk',name+'-edge',props);}
 }
 // The foundation follows the actual shell; no concrete plinth is added outside it.
 let foundation=null;
 for(const region of surface.floors[0].regions){const s=new THREE.Shape();region[0].forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth:1,bevelEnabled:false});g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,materials.wall);m.name='jiyuan-plan-foundation';m.position.y=base-lift-1.16;group.add(m);blockers.push(m);foundation??=m;}
 // Ground-floor planters (user: about 1m high) fill the drawing's outer outline beyond the upper-floor rooms.
 for(const ring of surface.floors[0].planters){const s=new THREE.Shape();ring.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();
  for(const[key,bottom,top]of[['planter',base-lift-1.16,base+1],['soil',base+1,base+1.005]]){const g=new THREE.ExtrudeGeometry(s,{depth:top-bottom,bevelEnabled:false});g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,materials[key]);m.name='jiyuan-planter';m.position.y=bottom;m.receiveShadow=true;group.add(m);blockers.push(m);}
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);for(let x=Math.min(...xs)+.45;x<Math.max(...xs);x+=.8)for(let z=Math.min(...zs)+.45;z<Math.max(...zs);z+=.8)if(ringDistance(x,z,ring)===0&&ring.every((a,i)=>{const b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)>.32;}))box(.62,.42,.62,x,base+1.2,z,'shrub',((x*7+z*3)%1.6),0);}
 for(const f of surface.floors){
  meshTriangles(f.slabTriangles,f.level,f.level-.16,'floor','jiyuan-floor-'+f.floor);
  // Lobby 30 cm below the 1F hall, reached by one intermediate step; the riser faces are closed.
  const wallBottom=f.floor===1?.16+lift:.16,innerDrop=f.floor===1?lift:0;
  for(const[i,p]of f.platforms.entries()){meshTriangles(p.triangles,f.level+p.height,f.level+p.height-.16,'floor','jiyuan-platform-'+i);
   if(p.riser)segment(...p.riser,f.level+p.height-.02,p.riserTop-p.height+.015,'landing',.03,f.floor);}
  prisms(f.columns,f.level-innerDrop,f.level+2.84,'inner','jiyuan-columns-'+f.floor);prisms(f.shafts,f.level,f.level+2.84,'inner','jiyuan-shafts-'+f.floor);
  for(const[a,b]of f.slabEdges)segment(a,b,f.level-.165,.16,'landing',.02,f.floor);
  if(f.floor>1)ceiling(f.slabTriangles,f.level-.16,'jiyuan-ceiling-'+f.floor);
  // Exterior walls run from the slab underside through the storey (covering slab and roof edges, overhangs included) and overlap at joints, so no
  // horizontal band shows between floors and curved/angled facades have no slits.
  const grow=(a,b,e)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return[[a[0]-dx/l*e,a[1]-dz/l*e],[b[0]+dx/l*e,b[1]+dz/l*e]];};
  // Laundry quarter-circle walls: grid (curtain) windows - sill, glazing with mullions/transoms, head band.
  // Near-duplicate arc segments (footprint vs room boundary) are drawn once.
  const grid=f.gridWindowIndices||[],drawn=[],near=(p,[a,b])=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);};
  for(const i of [...grid].sort((x,y)=>Math.hypot(f.walls[y][1][0]-f.walls[y][0][0],f.walls[y][1][1]-f.walls[y][0][1])-Math.hypot(f.walls[x][1][0]-f.walls[x][0][0],f.walls[x][1][1]-f.walls[x][0][1]))){const[a,b]=f.walls[i],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(drawn.some(w=>near(m,w)<.08))continue;drawn.push([a,b]);const[p,q]=grow(a,b,.075),top=f.floor===5?3.16:3;
   segment(p,q,f.level-wallBottom,.9+wallBottom,'wall',.15,f.floor);segment(p,q,f.level+2.55,top-2.55,'wall',.15,f.floor);segment(a,b,f.level+.9,1.65,'glass',.04,f.floor);
   for(const y of[.9,1.72,2.55])segment(p,q,f.level+y-.025,.05,'frame',.17,f.floor);for(const e of[a,b])box(.045,1.65,.17,e[0],f.level+1.725,e[1],'frame',Math.atan2(a[1]-b[1],b[0]-a[0]),f.floor);}
  for(const [i,[a,b]]of f.walls.entries()){if(grid.includes(i))continue;const outside=f.exteriorWallIndices.includes(i),low=f.lowWallIndices.includes(i);if(outside&&!low){const[p,q]=grow(a,b,.075);segment(p,q,f.level-wallBottom,(f.floor===5?3.16:2.84)+wallBottom,'wall',.15,f.floor);}else if(low){const[p,q]=grow(a,b,.075);segment(p,q,f.level-.16,1.21,'wall',.15,f.floor);}else segment(a,b,f.level-innerDrop,2.84+innerDrop,outside?'wall':'inner',.15,f.floor);}
  // Ceiling/wall cap band ties each partition to the next slab without closing door openings.
  for(const d of f.doors){if(d.kind==='opening')continue;const[a,b]=d.line,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),ang=Math.atan2(-dz,dx),nx=-dz/l,nz=dx/l;
   // Bedroom hall doors carry a fixed glass transom (user 2026-12-23: glazed, cannot be opened); other doors keep a solid head.
   if(d.kind==='room'){segment(a,b,f.level+2.24,.06,'frame',.18,f.floor);segment(a,b,f.level+2.78,.06,'frame',.18,f.floor);segment(a,b,f.level+2.3,.48,'glass',.03,f.floor);for(const p of[a,b])box(.055,.6,.18,p[0],f.level+2.54,p[1],'frame',ang,f.floor);}
   else segment(a,b,f.level+2.24,.60,'frame',.18,f.floor);
   for(const p of[a,b])box(.055,2.24,.21,p[0],f.level+1.12,p[1],'wood',ang,f.floor);
   const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
   if(d.kind==='room'){const o=f.spaces.find(s=>s.id===d.from).center,e=(m[0]-o[0])*nx+(m[1]-o[1])*nz>0?1:-1;label(d.name,m[0]+nx*.13*e,f.level+2.35,m[1]+nz*.13*e,e>0?ang:ang+Math.PI,.56);}
  }
  for(const [a,b]of f.entrances){segment(a,b,f.level+2.24-lift,.6+lift,'frame',.22,f.floor);for(const p of[a,b])box(.10,2.24,.24,p[0],f.level+1.12-lift,p[1],'wood',Math.atan2(a[1]-b[1],b[0]-a[0]),f.floor);}
  // Drawn window bands: sill wall, glazing split into the drawn panes, head wall (up to the roof edge on 5F).
  for(const[i,[a,b]]of f.windows.entries()){const spec=f.windowSpecs[i],sill=spec.sill??1,head=spec.head??2.15,panes=spec.panes||1,ang=Math.atan2(a[1]-b[1],b[0]-a[0]),top=f.floor===5?3.16:2.84;
   segment(a,b,f.level-wallBottom,sill+wallBottom,'wall',.15,f.floor);segment(a,b,f.level+head,top-head,'wall',.15,f.floor);segment(a,b,f.level+sill,head-sill,'glass',.05,f.floor);
   for(let k=0;k<=panes;k++)box(.055,head-sill,.17,a[0]+(b[0]-a[0])*k/panes,f.level+(sill+head)/2,a[1]+(b[1]-a[1])*k/panes,'frame',ang,f.floor);
   for(const y of[sill,head-.03])segment(a,b,f.level+y,.055,'frame',.21,f.floor);}
  // Corridor-side windows of rooms, lounge and study centre (drawn bands; heights are an approximation).
  for(const[i,[a,b]]of f.innerWindows.entries()){const{sill,head,panes}=f.innerWindowSpecs[i],ang=Math.atan2(a[1]-b[1],b[0]-a[0]);
   segment(a,b,f.level,sill,'inner',.15,f.floor);segment(a,b,f.level+head,2.84-head,'inner',.15,f.floor);segment(a,b,f.level+sill,head-sill,'glass',.03,f.floor);
   for(let k=0;k<=panes;k++)box(.045,head-sill,.17,a[0]+(b[0]-a[0])*k/panes,f.level+(sill+head)/2,a[1]+(b[1]-a[1])*k/panes,'frame',ang,f.floor);
   for(const y of[sill,head-.03])segment(a,b,f.level+y,.045,'frame',.19,f.floor);}
  // Recessed safety doors: walls up to the half landing, facade above it.
  for(const[a,b]of f.alcoveWalls){const[p,q]=grow(a,b,.075);segment(p,q,f.level-wallBottom-.1,1.94+wallBottom+.1,'wall',.15,f.floor);}
  for(const[a,b]of f.lintels){const[p,q]=grow(a,b,.075);segment(p,q,f.level+1.93,.91,'wall',.15,f.floor);}
  furnish(f);
  // Permanently closed steel doors (user 2026-12-23): the wall behind them stays solid and keeps blocking.
  for(const d of f.closedDoors){const[a,b]=d.line,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),ang=Math.atan2(-dz,dx),bottom=f.level-lift-.05,at=t=>[a[0]+dx*t,a[1]+dz*t];
   segment(a,b,bottom,2.1,'door',.19,f.floor);for(const p of[a,b])box(.07,2.17,.24,p[0],bottom+1.085,p[1],'frame',ang,f.floor);segment(a,b,bottom+2.1,.07,'frame',.24,f.floor);
   segment(at(.12),at(.88),bottom+1,.06,'steel',.27,f.floor);
   for(const side of[-1,1])label(d.name,(a[0]+b[0])/2-dz/l*.125*side,bottom+1.75,(a[1]+b[1])/2+dx/l*.125*side,side>0?ang:ang+Math.PI,.55);}
  // Shared-bath stalls: 1.9m panels lifted 0.12m with open doorways (no leaves yet), closed exhaust vent, 2x2 open cabinets (no doors) above urinals; pipe shafts are closed full-height boxes.
  for(const[a,b]of f.partitions)segment(a,b,f.level+.12,1.9,'partition',.04,f.floor);
  for(const[a,b]of f.shaftWalls)segment(a,b,f.level,2.84,'inner',.15,f.floor);
  for(const[a,b]of f.vents){segment(a,b,f.level+1.86,.42,'glass',.19,f.floor);for(const y of[1.84,2.3])segment(a,b,f.level+y,.04,'frame',.21,f.floor);for(const p of[a,b])box(.05,.5,.21,p[0],f.level+2.07,p[1],'frame',Math.atan2(a[1]-b[1],b[0]-a[0]),f.floor);}
  for(const c of f.cabinets){const[x,z]=c.center,a=c.angle,put=(w,h,d,dx,y,dz,key)=>{const u=dx*Math.cos(a)+dz*Math.sin(a),v=-dx*Math.sin(a)+dz*Math.cos(a);box(w,h,d,x+u,f.level+y,z+v,key,a,f.floor);};
   // Open 2x2 cubbies: back, outer frame, middle shelf and divider; front left open.
   put(.62,.62,.02,0,1.72,.13,'cabinet');for(const y of[1.42,1.72,2.02])put(.62,.02,.28,0,y,0,'cabinet');for(const x of[-.3,0,.3])put(.02,.62,.28,x,1.72,0,'cabinet');}
  for(const s of f.spaces){
   if(s.kind==='bathroom'){
    meshTriangles(s.triangles,f.level+.008,null,'bath','jiyuan-bath-floor-'+f.floor+'-'+s.id,props);
    for(const fx of s.fixtures){const[x,z]=fx.center,a=fx.angle,put=(w,h,d,dx,y,dz,key)=>{const u=dx*Math.cos(a)+dz*Math.sin(a),v=-dx*Math.sin(a)+dz*Math.cos(a);box(w,h,d,x+u,f.level+y,z+v,key,a,f.floor);};
     if(fx.kind==='squat'){put(.48,.05,.65,0,.025,0,'white');put(.23,.055,.4,0,.055,0,'dark');for(const side of[-1,1])put(.105,.02,.47,side*.18,.06,0,'steel');}
     if(fx.kind==='seat'){put(.36,.4,.46,0,.2,-.04,'white');put(.4,.05,.52,0,.425,-.06,'white');put(.26,.02,.32,0,.452,-.08,'water');put(.42,.4,.18,0,.68,.22,'white');put(.08,.02,.04,.12,.89,.22,'steel');}
     if(fx.kind==='showerhead'){put(.03,1.1,.03,0,1.45,.04,'steel');put(.17,.03,.17,0,2.0,-.05,'steel');put(.16,.1,.06,0,1.1,.03,'steel');put(.14,.01,.14,0,.012,-.32,'dark');}
     if(fx.kind==='urinal'){put(.38,.62,.32,0,.66,0,'white');put(.23,.38,.06,0,.65,-.17,'dark');put(.045,.36,.05,0,1.14,.06,'steel');}
     if(fx.kind==='sink'){put(.54,.13,.44,0,.83,0,'white');put(.34,.025,.25,0,.91,0,'water');put(.045,.2,.045,0,1.02,.13,'steel');put(.08,.75,.08,0,.4,0,'steel');}
     if(fx.kind==='shower'){put(.68,.025,.68,0,.018,0,'white');put(.035,1.8,.035,.22,1.06,.22,'steel');put(.25,.04,.15,.12,1.96,.22,'steel');put(.12,.06,.06,.22,1.1,.22,'steel');}
    }
   }else if(s.kind==='laundry'){
    const[x,z]=s.center;for(const side of[-1,1]){box(.62,.85,.62,x+side*.38,f.level+.425,z,'white',0,f.floor);box(.43,.025,.43,x+side*.38,f.level+.865,z,'steel',0,f.floor);}
   }
  }
  for(const stairs of f.stairs){
   for(const t of stairs.treads){if(t.triangles){const top=f.level+t.height;meshTriangles(t.triangles,top,top-.16,'landing','jiyuan-stair-rest-'+f.floor+'-'+stairs.id);segment(...t.edge,top-.17,.165,'landing',.03,f.floor);continue;}const a=t.ring[0],b=t.ring[1],c=t.ring[3],w=Math.hypot(b[0]-a[0],b[1]-a[1]),d=Math.hypot(c[0]-a[0],c[1]-a[1]),x=(a[0]+t.ring[2][0])/2,z=(a[1]+t.ring[2][1])/2;{const h=stairs.solidDrop&&t.flight===0?t.height+stairs.solidDrop:.1875;box(w,h,d,x,f.level+t.height-h/2,z,'landing',Math.atan2(a[1]-b[1],b[0]-a[0]),f.floor);}}
   // Derive rail direction and height from the actual flight, including ground returns.
   for(const flight of [0,1]){const steps=stairs.treads.filter(t=>t.flight===flight);if(!steps.length)continue;const first=steps[0],last=steps.at(-1),rise=first.height-(flight===0?0:stairs.treads.find(t=>t.flight<0).height);
    for(const side of [0,1]){const forward=(last.ring[0][0]+last.ring[3][0]-first.ring[0][0]-first.ring[3][0])*(first.ring[0][0]-first.ring[3][0])+(last.ring[0][1]+last.ring[3][1]-first.ring[0][1]-first.ring[3][1])*(first.ring[0][1]-first.ring[3][1])>0,a=first.ring[forward?3-side:side],b=last.ring[forward?side:3-side],h1=first.height-rise,h2=last.height;for(let i=0;i<=8;i++){const u=i/8;box(.045,.92,.045,a[0]+(b[0]-a[0])*u,f.level+h1+(h2-h1)*u+.46,a[1]+(b[1]-a[1])*u,'steel',0,f.floor);}rail(a,b,f.level+h1+1,f.level+h2+1,f.floor);}
   }
   const[p,q]=stairs.route;label(f.floor+'F ↑ '+(f.floor+1)+'F',p[0],f.level+2.45,p[1],Math.atan2(p[0]-q[0],p[1]-q[1]),1.1);
  }
 }
 // Roof closes the uppermost rooms; lower ceilings are the underside of real slabs.
 meshTriangles(surface.floors[4].roofTriangles,base+15,base+14.82,'frame','jiyuan-roof');
 ceiling(surface.floors[4].roofTriangles,base+14.82,'jiyuan-ceiling-roof');
 for(const[key,items]of batches){const [mat,level,far]=key.split(':'),m=new THREE.InstancedMesh(cube,materials[mat],items.length);m.name='jiyuan-'+mat+'-'+level+(far?'-furniture':'');for(let i=0;i<items.length;i++){const b=items[i];dummy.position.set(b.x,b.y,b.z);if(b.quaternion)dummy.quaternion.copy(b.quaternion);else dummy.rotation.set(0,b.angle||0,0);dummy.scale.set(b.w,b.h,b.d);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);}m.computeBoundingSphere();m.receiveShadow=true;(far?props:group).add(m);if(['inner','frame','landing'].includes(mat))blockers.push(m);}
 const[a,b]=surface.floors[0].entrances[0];label('霽遠樓',(a[0]+b[0])/2,base+2.6-lift,(a[1]+b[1])/2,Math.atan2(a[1]-b[1],b[0]-a[0]),2.5);
 return{group,detail:props,shell:foundation,blockers,surface:worldSurface};
}
