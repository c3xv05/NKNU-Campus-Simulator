import {wencuiLot,wencuiCanopy,wencuiStair} from './data/wencui-site.js';
import {observedRegionAt,flowerPalette,observedLandscape} from './observed-landscape.js';
import {r04RegionAt,r04Vegetation} from './r04-vegetation.js';
import {perimeterWallRings} from './facilities/s24-sidegate/west-wall.js';
import {sidegateWalls} from './facilities/s24-sidegate/renderer.js';
import {sidewalkSides,SIDEWALK_WIDTH} from './sidewalk-layout.js';
import {roadsidePlanters,roadsideSetback} from './facilities/roadside-planters/layout.js';
import {inSidewalkGap} from './data/sidewalk-gaps.js';
import {offsetRing} from './building-layout.js';
import {gateWallDistance} from './gate-model.js';
import {gateBedRing,gatePlanting} from './gate-bed.js';
import {gateGrove,gateGroveAt} from './gate-grove.js';
import {outsideTrees} from './gate-outside.js';
import {ringDistance} from './terrain.js';
import {createRoadNetwork} from './roads.js';
import {coverAt} from './landcover.js';
import {s32Forest} from './data/s32-forest.js';
import {landscapeSeedAreas} from './data/landscape-seed-areas.js';
import {biyinShoreForest,inBiyinShoreForest} from './biyin-shore-forest.js';
import {yanchaoOutsideForest,inYanchaoOutsideForest} from './yanchao-outside-forest.js';
import {createTreeSpecies,treeSpeciesIndex,treeCrownPalette} from './tree-models.js';
function bezier(a,b,c,d,t){const u=1-t;return[u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*d[0],u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*d[1]];}
export const entranceBed=()=>gateBedRing();
// The former teardrop: the SEEDED plant sequence still excludes it, so reshaping the bed moves no other plant.
function seedEntranceBed(){
 const x=-267.5,tip=[x,519],left=[x-9,492],right=[x+9,492],ring=[];
 const curves=[[tip,[x-4,510],[x-9,500],left],[left,[x-9,478],[x+9,478],right],[right,[x+9,500],[x+4,510],tip]];
 for(const curve of curves)for(let i=0;i<16;i++)ring.push(bezier(...curve,i/16));
 return ring;
}
// The seeded plant sequence is generated with a FROZEN copy of the exclusion areas (data/landscape-seed-areas.js, taken
// before the 2026-11 relocations of Jiyuan / 歸燕食巢 / 飛燕 / 詠絮樓) so that moving buildings or paths cannot shift the
// random draws of every later tree. Plants that conflict with the CURRENT areas are removed afterwards. Do not overwrite the snapshot.
export function landscapeAreas(campus){return [...(campus.campusTransitions||[]).flatMap(a=>a.regions.map(([ring])=>({ring}))),...(campus.bioConnection.corridor?.regions||[]).map(([ring])=>({ring})),...(campus.gaussStop?[campus.gaussStop]:[]),...(campus.grassParking?[campus.grassParking]:[]),{ring:wencuiLot},{ring:wencuiCanopy},{ring:wencuiStair.ring},...(campus.courtParking?.entrance?[campus.courtParking.entrance]:[]),...(campus.yongxuLandscape?[campus.yongxuLandscape.lawn]:[]),...(campus.huanyuAccess?[campus.huanyuAccess,campus.huanyuAccess.ramp]:[]),campus.bioConnection.stairs,...(campus.bioConnection.sewageRoom?[{ring:campus.bioConnection.sewageRoom.undercroft}]:[]),...(campus.bioConnection.sideStairs||[]).flatMap(s=>[{ring:s.well},...s.pieces.map(p=>({ring:p.ring}))]),...(campus.bioConnection.corridor?.deckRing?[{ring:campus.bioConnection.corridor.deckRing}]:[]),...(campus.bioConnection.eastLanding?.sidePlanters||[]).map(ring=>({ring})),...(campus.levelLink.stairs||[]),...(campus.courtyard.stairs||[]),...campus.places,...campus.buildings,...campus.water,...campus.courts,...(campus.sportsAccess?.surfaces||[]).flatMap(a=>a.regions.map(([ring])=>({ring}))),...(campus.sportsGardens||[]),...(campus.pavedAreas||[]),...(campus.junctionFillets||[]),...(campus.sidewalkFrontages||[]),...(campus.pedestrianAreas||[]),...(campus.pedestrianLinks||[]),...perimeterWallRings(campus.perimeterWalls).map(ring=>({ring})),...(campus.sideGate?sidegateWalls(campus.sideGate).map(ring=>({ring})):[]),...(campus.courtyard?[campus.courtyard]:[]),...(campus.levelLink?.ring?[campus.levelLink]:[]),...(campus.welcomeBoard?[campus.welcomeBoard]:[])].map(a=>{const xs=a.ring.map(p=>p[0]),zs=a.ring.map(p=>p[1]);return{...a,west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs)};});}
// The gate lanes (reshaped 2026-12-31) keep their former lines in the SEEDED sequence too.
function gateSeedRoads(campus){
 if(!campus.roads.some(r=>r.beforeGateRealign))return null;
 return{covers:(x,z)=>x>-345&&x<-100&&z>400&&z<600,network:createRoadNetwork(campus.roads.map(r=>r.beforeGateRealign?{...r,widthTransition:undefined,...r.beforeGateRealign}:r),()=>0,{},{observedGrade:false})};
}
function realignedSeedRoads(campus){
 const moved=campus.roads.filter(r=>r.beforeApproachRealign);if(!moved.length)return null;
 const own=moved.filter(r=>!r.levelCrossfall),points=own.flatMap(r=>[...r.line,...r.beforeApproachRealign.line]),pad=30,xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),west=Math.min(...xs)-pad,east=Math.max(...xs)+pad,north=Math.min(...zs)-pad,south=Math.max(...zs)+pad;
 const near=campus.roads.filter(r=>r.line.some((p,i)=>{const q=r.line[i+1]||p;return Math.max(p[0],q[0])>west-pad&&Math.min(p[0],q[0])<east+pad&&Math.max(p[1],q[1])>north-pad&&Math.min(p[1],q[1])<south+pad;})).map(r=>r.beforeApproachRealign?{...r,...r.beforeApproachRealign}:r);
 return{covers:(x,z)=>x>west&&x<east&&z>north&&z<south,network:createRoadNetwork(near,()=>0,{},{observedGrade:false})};
}
export function createLandscapeLayout(campus,network,height){const steps=landscapeLayoutSteps(campus,network,height);for(;;){const step=steps.next();if(step.done)return step.value;}}
// The same work in small steps: yields how far it is (0..1), so the loading page can repaint in between.
export function* landscapeLayoutSteps(campus,network,height){
 let seed=170491;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const bed=entranceBed(),areas=landscapeSeedAreas,currentAreas=landscapeAreas(campus),removedPaths=(campus.removeFootpaths||[]).map(r=>r.line);
 // Realigned roads (S26 / S27 / S28 / S32, 2026-12-23) keep their former lines in the SEEDED sequence only, like removed footpaths.
 const seedRoads=realignedSeedRoads(campus),seedGate=gateSeedRoads(campus),seedBed=seedEntranceBed();
 const planterRoadMap=new Map(roadsidePlanters.map(p=>[p.road,p]));
 const planterSegs=new Map(),pCell=24;
 for(const s of network.segments){
  const cfg=planterRoadMap.get(s.route.osm);if(!cfg)continue;
  const pad=s.width/2+SIDEWALK_WIDTH+cfg.width+4;
  for(let cz=Math.floor((Math.min(s.a.z,s.b.z)-pad)/pCell);cz<=Math.floor((Math.max(s.a.z,s.b.z)+pad)/pCell);cz++)
   for(let cx=Math.floor((Math.min(s.a.x,s.b.x)-pad)/pCell);cx<=Math.floor((Math.max(s.a.x,s.b.x)+pad)/pCell);cx++){
    const k=cx+','+cz;if(!planterSegs.has(k))planterSegs.set(k,[]);planterSegs.get(k).push({s,cfg});
   }
 }
 function inRoadsideCorridor(x,z,margin){
  for(const {s,cfg} of planterSegs.get(Math.floor(x/pCell)+','+Math.floor(z/pCell))||[]){
   const q=s.dx*s.dx+s.dz*s.dz;if(q<1e-6)continue;
   const u=Math.max(0,Math.min(1,((x-s.a.x)*s.dx+(z-s.a.z)*s.dz)/q));
   const dist=s.distance+u*s.length;
   if(cfg.from!==undefined&&(dist<cfg.from||dist>cfg.to))continue;
   const d=Math.hypot(x-s.a.x-s.dx*u,z-s.a.z-s.dz*u);
   const side=Math.sign((x-s.a.x)*(-s.dz)+(z-s.a.z)*s.dx);
   if(cfg.sides.includes(side)&&!inSidewalkGap(s.route.osm,side,dist)&&d<s.width/2+SIDEWALK_WIDTH+cfg.width+margin)return true;
  }
  return false;
 }
 function eligible(x,z,margin=0,list=areas){
  if(ringDistance(x,z,campus.boundary)!==0)return false;
  // Footpaths removed later (campus.removeFootpaths) still take part in the SEEDED sequence as the nearest 'road' (width 2, no sidewalk),
  // so removing a path never shifts every later random plant; the final filter below uses the current network only.
  let road=(list===areas?[seedGate,seedRoads].find(o=>o?.covers(x,z))?.network||network:network).nearest(x,z);
  if(list===areas&&removedPaths.length&&!(road&&!road.segment.route.style.path&&road.d<=road.width/2+1e-6)){   // same ranking as roads.js nearest(): distance to the pavement edge, 24 m buckets (+13 m margin)
   const cell=24,cx=Math.floor(x/cell),cz=Math.floor(z/cell),own=road?Math.max(0,road.d-road.width/2)+road.d*.001:Infinity;let best=null;
   for(const l of removedPaths)for(let i=0;i<l.length-1;i++){const a=l[i],b=l[i+1];
    if(Math.floor((Math.min(a[0],b[0])-13)/cell)>cx||Math.floor((Math.max(a[0],b[0])+13)/cell)<cx||Math.floor((Math.min(a[1],b[1])-13)/cell)>cz||Math.floor((Math.max(a[1],b[1])+13)/cell)<cz)continue;
    const dx=b[0]-a[0],dz=b[1]-a[1],q=dx*dx+dz*dz;if(q<1e-6)continue;const u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/q)),d=Math.hypot(x-a[0]-dx*u,z-a[1]-dz*u),score=Math.max(0,d-1)+d*.001;if(!best||score<best.score)best={d,score};}
   if(best&&best.score<own){if(best.d<1+margin)return false;road=null;}   // a removed footpath was the nearest 'road': width 2, no sidewalk
  }
  if(road){const s=road.segment,side=Math.sign((x-s.a.x)*(-s.dz)+(z-s.a.z)*s.dx),hasWalk=(campus.sidewalkRoadIds||[]).includes(s.route.osm)&&sidewalkSides(campus,s.route.osm).includes(side)&&!inSidewalkGap(s.route.osm,side,s.distance+road.t*s.length),setback=list===areas||!hasWalk?0:roadsideSetback(s.route.osm,side,s.distance+road.t*s.length)[0],walk=hasWalk?SIDEWALK_WIDTH+setback:0;if(road.d<road.width/2+walk+margin)return false;}
  if(list!==areas&&inRoadsideCorridor(x,z,margin))return false;
  if(ringDistance(x,z,list===areas?seedBed:bed)<1+margin)return false;
  return !list.some(a=>x>=a.west-margin&&x<=a.east+margin&&z>=a.north-margin&&z<=a.south+margin&&ringDistance(x,z,a.ring)<margin+.01);
 }
 const trees=[],flowers=[],weeds=[];
 for(let z=-545;z<535;z+=9){yield .2*(z+545)/1080;for(let x=-410;x<425;x+=9){
  const px=x+(random()-.5)*7,pz=z+(random()-.5)*7;
  if(coverAt(px,pz,true)==='forest'&&r04RegionAt(px,pz,true)?.category!=='forest'&&observedRegionAt(px,pz)!=='R09'&&eligible(px,pz,3))trees.push({x:px,z:pz,y:height(px,pz),size:.85+random()*.65,tint:random()});
 }}
 for(let z=-305;z<530;z+=r04Vegetation.forestSpacing){yield .2+.2*(z+305)/835;for(let x=-420;x< -25;x+=r04Vegetation.forestSpacing){const px=x+(random()-.5)*4,pz=z+(random()-.5)*4;if(r04RegionAt(px,pz,true)?.category==='forest'&&eligible(px,pz,3))trees.push({x:px,z:pz,y:height(px,pz),size:1+random()*.6,tint:random()});}}
 for(let z=-520;z< -9;z+=observedLandscape.r09.spacing){yield .4+.1*(z+520)/511;for(let x=-350;x<20;x+=observedLandscape.r09.spacing){const px=x+(random()-.5)*4,pz=z+(random()-.5)*4;if(observedRegionAt(px,pz)==='R09'&&eligible(px,pz,3))trees.push({x:px,z:pz,y:height(px,pz),size:1+random()*.6,tint:random()});}}
 yield .5;
 let flowerSeed=observedLandscape.r02.seed;const flowerRandom=()=>{flowerSeed=(Math.imul(flowerSeed,1664525)+1013904223)>>>0;return flowerSeed/4294967296;};const flowerCells=new Map(),flowerCell=observedLandscape.r02.minimumSpacing;for(let attempt=0,planted=0;attempt<90000&&planted<observedLandscape.r02.count;attempt++){const px=-306+flowerRandom()*293,pz=87+flowerRandom()*391;if(observedRegionAt(px,pz)!=='R02'||!eligible(px,pz,.65))continue;const ix=Math.floor(px/flowerCell),iz=Math.floor(pz/flowerCell);let near=false;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const f of flowerCells.get((ix+a)+','+(iz+b))||[])if(Math.hypot(px-f.x,pz-f.z)<flowerCell)near=true;if(near)continue;const f={x:px,z:pz,y:height(px,pz),size:.55+flowerRandom()*.85,tint:Math.floor(flowerRandom()*flowerPalette.length),angle:flowerRandom()*Math.PI*2};flowers.push(f);const key=ix+','+iz;if(!flowerCells.has(key))flowerCells.set(key,[]);flowerCells.get(key).push(f);planted++;}
 for(let z=-480;z<500;z+=5){yield .6+.2*(z+480)/980;for(let x=-400;x<425;x+=5){
  const px=x+(random()-.5)*4,pz=z+(random()-.5)*4;
  if(coverAt(px,pz,true)==='weeds'&&eligible(px,pz,.5))weeds.push({x:px,z:pz,y:height(px,pz),size:.6+random()*.9,tint:random()});
 }}
 for(let row=481,i=0;row<506;row+=1.45)for(let col=-276;col< -263;col+=1.45,i++){const x=col+Math.sin(i*12.9898)*.55,z=row+Math.sin(i*78.233)*.55;if(gatePlanting.some(r=>ringDistance(x,z,r)===0))flowers.push({shrub:true,x,z,y:height(x,z)+.2,size:.65+Math.abs(Math.sin(i*3.7))*.45,tint:i%3});}
 // 碧茵湖 lakeside forest (user 2026-12-05): its own random sequence, appended after the seeded plants so nothing else moves.
 {let s=biyinShoreForest.seed;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};const F=biyinShoreForest,step=F.spacing;
  for(let z=F.z0;z<F.z0+F.rows*F.cell;z+=step)for(let x=F.x0;x<F.x0+F.cols*F.cell;x+=step){const px=x+(rnd()-.5)*4,pz=z+(rnd()-.5)*4,size=1+rnd()*.6,tint=rnd();
   if(inBiyinShoreForest(px,pz)&&eligible(px,pz,3,currentAreas))trees.push({x:px,z:pz,y:height(px,pz),size,tint});}}
 const wall=[]; // Retaining walls removed at the user’s request.
 // Preserve the seeded campus layout: remove only plants crossing the new Jiyuan shell.
 // Filtering after generation avoids shifting every later random tree/flower in the campus.
 // Outdoor pits of plan buildings (Swallow sunken loading yard and ramp, 2026-12: campus.plantCuts) are cleared the same way.
 const interiorRings=[...(campus.jiyuanInterior?.floors[0].regions||[]).map(r=>r[0]),...(campus.plantCuts||[])].map(ring=>({ring,west:Math.min(...ring.map(p=>p[0])),east:Math.max(...ring.map(p=>p[0])),north:Math.min(...ring.map(p=>p[1])),south:Math.max(...ring.map(p=>p[1]))}));
 if(interiorRings.length)for(const [items,margin]of [[trees,t=>3.6*t.size],[flowers,()=>.35],[weeds,()=>.35]])for(let i=items.length-1;i>=0;i--){const {x,z}=items[i],m=margin(items[i]);if(interiorRings.some(r=>x>r.west-m&&x<r.east+m&&z>r.north-m&&z<r.south+m&&ringDistance(x,z,r.ring)<m))items.splice(i,1);}
 yield .85;
 // Remove seeded plants that conflict with the current (relocated) buildings, walkways, roadside planters and cover.
 for(let i=trees.length-1;i>=0;i--)if(coverAt(trees[i].x,trees[i].z)!=='forest'||!eligible(trees[i].x,trees[i].z,3,currentAreas))trees.splice(i,1);
 yield .88;
 for(let i=weeds.length-1;i>=0;i--)if(coverAt(weeds[i].x,weeds[i].z)!=='weeds'||!eligible(weeds[i].x,weeds[i].z,.5,currentAreas))weeds.splice(i,1);
 yield .9;
 for(let i=flowers.length-1;i>=0;i--)if(ringDistance(flowers[i].x,flowers[i].z,bed)>0&&!eligible(flowers[i].x,flowers[i].z,.65,currentAreas))flowers.splice(i,1);
 // Outside the campus boundary (user 2026-12-06): its own random sequence, added after every filter so nothing inside moves.
 // Trees round the 操場 (scripts/build-stadium.py, orthophoto 2023); outside the seeded sequence.
 for(const [x,z,size,tint] of campus.stadium?.trees||[])trees.push({x,z,y:height(x,z),size,tint});
 {const F=s32Forest;let s=F.seed;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;},xs=F.ring.map(p=>p[0]),zs=F.ring.map(p=>p[1]);
  for(let z=Math.min(...zs);z<Math.max(...zs);z+=F.spacing)for(let x=Math.min(...xs);x<Math.max(...xs);x+=F.spacing){const px=x+(rnd()-.5)*3,pz=z+(rnd()-.5)*3,size=.85+rnd()*.5,tint=rnd();
   if(ringDistance(px,pz,F.ring)===0&&eligible(px,pz,3,currentAreas)&&!trees.some(t=>Math.hypot(t.x-px,t.z-pz)<F.minimumSpacing))trees.push({x:px,z:pz,y:height(px,pz),size,tint});}}
 {const O=yanchaoOutsideForest;let s=O.seed;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};const e=O.extent;
  for(let z=e.north;z<=e.south;z+=O.spacing){yield .95;for(let x=e.west;x<=e.east;x+=O.spacing){const px=x+(rnd()-.5)*5,pz=z+(rnd()-.5)*5,size=.95+rnd()*.65,tint=rnd();
   if(!inYanchaoOutsideForest(px,pz)||ringDistance(px,pz,campus.boundary)<O.boundaryClearance)continue;
   const road=network.nearest(px,pz);if(road&&road.d<road.width/2+O.roadClearance)continue;
   if(currentAreas.some(a=>px>=a.west-O.areaClearance&&px<=a.east+O.areaClearance&&pz>=a.north-O.areaClearance&&pz<=a.south+O.areaClearance&&ringDistance(px,pz,a.ring)<O.areaClearance))continue;
   trees.push({x:px,z:pz,y:height(px,pz),size,tint,outside:true});}}}
 // The grove southeast of the gate circle and the forest along 校區聯絡道 (2026-12-31): own sequences, nothing else moves.
 {const G=gateGrove;let s=G.seed;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  for(let z=G.north;z<G.south;z+=G.spacing)for(let x=G.west;x<G.east;x+=G.spacing){const px=x+(rnd()-.5)*4,pz=z+(rnd()-.5)*4,size=.85+rnd()*.6,tint=rnd();
   if(gateGroveAt(px,pz)==='forest'&&eligible(px,pz,3,currentAreas)&&ringDistance(px,pz,campus.entranceApron.ring)>1.2+1.6*size&&!network.onMotorRoad(px,pz))trees.push({x:px,z:pz,y:height(px,pz),size,tint});}
  for(const t of outsideTrees(height))trees.push(t);}
 const treeCells=new Map();for(const tree of trees){const key=`${Math.floor(tree.x/15)},${Math.floor(tree.z/15)}`;if(!treeCells.has(key))treeCells.set(key,[]);treeCells.get(key).push(tree);}
 function blocked(x,z,radius=.5){
  if(ringDistance(x,z,bed)<radius)return true;
  const cx=Math.floor(x/15),cz=Math.floor(z/15);
  for(let iz=cz-1;iz<=cz+1;iz++)for(let ix=cx-1;ix<=cx+1;ix++)if((treeCells.get(`${ix},${iz}`)||[]).some(t=>Math.hypot(x-t.x,z-t.z)<radius+.25*t.size))return true;
  return wall.some(({a,b})=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a.x-dx*t,z-a.z-dz*t)<radius+.3;});
 }
 // nothing grows on the gate paving (entranceApron), whatever the seeded sequence put there
 if(campus.entranceApron?.ring)for(const items of [trees,flowers,weeds])for(let i=items.length-1;i>=0;i--){const p=items[i];if(!p.shrub&&p.z>455&&p.z<550&&p.x>-295&&p.x< -240&&ringDistance(p.x,p.z,campus.entranceApron.ring)<.5)items.splice(i,1);}
 // no tree may stand through the gate's name walls and planters (gate-model.js)
 if(campus.gatehouse)for(let i=trees.length-1;i>=0;i--)if(gateWallDistance(trees[i].x,trees[i].z,campus.gatehouse.center)<1.8*trees[i].size)trees.splice(i,1);
 return{trees,flowers,weeds,wall,bed,blocked};
}
const TREE_BLOCK=220;
export function addLandscape(THREE,scene,layout,height){
 const group=new THREE.Group();group.name='campus-landscape';scene.add(group);const dummy=new THREE.Object3D();
 const material=(color)=>new THREE.MeshStandardMaterial({color,roughness:1});
 function instances(name,geometry,mat,items,transform,color){
  if(!items.length)return;
  const mesh=new THREE.InstancedMesh(geometry,mat,items.length);mesh.name=name;
  items.forEach((item,i)=>{dummy.position.set(0,0,0);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);transform(dummy,item,i);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);if(color)mesh.setColorAt(i,new THREE.Color(color(item)));});
  mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=name==='tree-trunks';group.add(mesh);return mesh;
 }
 // Soft rounded forest: several species, each with instanced trunks and faceted crowns.
 const species=createTreeSpecies(THREE),bySpecies=species.map(()=>[]);for(const t of layout.trees)bySpecies[treeSpeciesIndex(t,species)].push(t);
 const trunkMaterial=new THREE.MeshStandardMaterial({color:0x7a5c42,roughness:1});
 const crownMaterial=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9});crownMaterial.alphaHash=true;
 crownMaterial.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float instanceFade; varying float vCanopyFade;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCanopyFade=instanceFade;');
  shader.fragmentShader='varying float vCanopyFade;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphahash_fragment>','if(vCanopyFade<0.01)discard;\ndiffuseColor.a *= vCanopyFade;\n#include <alphahash_fragment>');
 };
 crownMaterial.customProgramCacheKey=()=> 'canopy-view-fade-v2';
 const canopies=[];
 species.forEach((sp,k)=>{
  // Trees outside the campus (2026-12-06) cast no shadows: thousands of background trees would double the shadow pass.
  for(const outside of [false,true]){
  // One mesh per 220 m block (2026-12-24): whole blocks behind the camera or outside the sun's shadow box are skipped by the GPU.
  const blocks=new Map();for(const t of bySpecies[k]){if(!!t.outside!==outside)continue;const key=Math.floor(t.x/TREE_BLOCK)+','+Math.floor(t.z/TREE_BLOCK);if(!blocks.has(key))blocks.set(key,[]);blocks.get(key).push(t);}
  for(const items of blocks.values()){const place=(d,t)=>{d.position.set(t.x,t.y-.05,t.z);d.rotation.y=t.tint*Math.PI*2;d.scale.setScalar(t.size);};
  const suffix=outside?'-outside':'',trunks=instances('tree-trunks-'+sp.name+suffix,sp.trunk,trunkMaterial,items,place);trunks.castShadow=!outside;
  const [h,s,l]=treeCrownPalette[k%treeCrownPalette.length];
  const mesh=instances('forest-canopies-'+sp.name+suffix,sp.crown.clone(),crownMaterial,items,(d,t)=>{place(d,t);d.scale.set(t.size*1.22,t.size*1.12,t.size*1.22);},t=>new THREE.Color().setHSL(h+(t.tint-.5)*.05,s,l+t.tint*.07));
  const fades=new THREE.InstancedBufferAttribute(new Float32Array(items.length).fill(1),1);mesh.geometry.setAttribute('instanceFade',fades);mesh.castShadow=!outside;
  canopies.push({items,fades,sp});
  }}
 });
 group.userData.updateView=(camera,focus)=>{
  const dx=camera.x-focus.x,dy=camera.y-focus.y,dz=camera.z-focus.z,length=dx*dx+dy*dy+dz*dz;
  const reach=Math.sqrt(length);
  for(const {items,fades,sp} of canopies){let changed=false;const fade=fades.array;
   for(let i=0;i<items.length;i++){const t=items[i],vx=t.x-focus.x,vz=t.z-focus.z,radius=sp.fadeRadius*t.size+1,far=reach+radius;let next=1;
    if(vx*vx+vz*vz<far*far){   // only trees near the line of sight need the exact test
     const vy=t.y+sp.fadeHeight*t.size-focus.y,u=Math.max(0,Math.min(1,(vx*dx+vy*dy+vz*dz)/(length||1)));
     if(Math.hypot(vx-dx*u,vy-dy*u,vz-dz*u)<radius)next=0;}
    if(fade[i]!==next){fade[i]=next;changed=true;}
   }if(changed)fades.needsUpdate=true;}
 };
 instances('flower-stems',new THREE.CylinderGeometry(.025,.03,1,3),material(0x5d7941),layout.flowers,(d,f)=>{d.position.set(f.x,f.y+.35*f.size,f.z);d.scale.set(1,.7*f.size,1);});
 instances('flower-heads',new THREE.IcosahedronGeometry(1,0),material(0xffffff),layout.flowers,(d,f)=>{d.position.set(f.x,f.y+.7*f.size,f.z);d.rotation.y=f.angle||0;f.shrub?d.scale.set(.42*f.size,.34*f.size,.42*f.size):d.scale.set(.48*f.size,.16*f.size,.38*f.size);},f=>f.shrub?[0x6f8558,0x7d9163,0x64794f][f.tint%3]:flowerPalette[f.tint%flowerPalette.length]);
 const grass=new THREE.BufferGeometry();grass.setAttribute('position',new THREE.Float32BufferAttribute([-.2,0,0,.2,0,0,0,.55,0,0,0,-.2,0,0,.2,0,.4,0],3));grass.computeVertexNormals();
 instances('wild-grass',grass,new THREE.MeshStandardMaterial({color:0xffffff,side:THREE.DoubleSide,roughness:1}),layout.weeds,(d,w)=>{d.position.set(w.x,w.y,w.z);d.rotation.y=w.tint*Math.PI;d.scale.setScalar(w.size);},w=>new THREE.Color().setHSL(.19+w.tint*.08,.28,.35+w.tint*.12));
 const wallVertices=[];
 for(const {a,b,ha,hb} of layout.wall){
  const p=[a.x,ha-.5,a.z],q=[b.x,hb-.5,b.z],r=[a.x,ha+2.8,a.z],s=[b.x,hb+2.8,b.z];wallVertices.push(...p,...r,...q,...q,...r,...s);
 }
 if(wallVertices.length){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(wallVertices,3));geometry.computeVertexNormals();const wall=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x999b92,side:THREE.DoubleSide,roughness:1}));wall.name='A1-retaining-wall';wall.receiveShadow=true;group.add(wall);}
 const shape=new THREE.Shape();layout.bed.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
 const outlineGeometry=new THREE.ShapeGeometry(shape);outlineGeometry.rotateX(-Math.PI/2);
 const position=outlineGeometry.attributes.position,index=outlineGeometry.index,soilPositions=[];
 function soilTriangle(a,b,c,depth){
  if(depth){const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2],ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);soilTriangle(a,ab,ca,depth-1);soilTriangle(ab,b,bc,depth-1);soilTriangle(ca,bc,c,depth-1);soilTriangle(ab,bc,ca,depth-1);return;}
  for(const [x,z] of [a,b,c])soilPositions.push(x,height(x,z)+.18,z);
 }
 for(let i=0;i<index.count;i+=3){const points=[];for(let k=0;k<3;k++){const v=index.getX(i+k);points.push([position.getX(v),position.getZ(v)]);}soilTriangle(...points,3);}
 outlineGeometry.dispose();const soilGeometry=new THREE.BufferGeometry();soilGeometry.setAttribute('position',new THREE.Float32BufferAttribute(soilPositions,3));soilGeometry.computeVertexNormals();
 const bed=new THREE.Mesh(soilGeometry,material(0xc4beb0));bed.name='south-pointing-teardrop-bed';group.add(bed);
 const planting=[],plantKerb=[];
 for(const ring of gatePlanting){
  const faces=THREE.ShapeUtils.triangulateShape(ring.map(([x,z])=>new THREE.Vector2(x,z)),[]);
  const put=(a,b,c,depth)=>{if(depth){const m=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2],ab=m(a,b),bc=m(b,c),ca=m(c,a);put(a,ab,ca,depth-1);put(ab,b,bc,depth-1);put(ca,bc,c,depth-1);put(ab,bc,ca,depth-1);return;}for(const [x,z] of [a,b,c])planting.push(x,height(x,z)+.22,z);};
  for(const f of faces)put(...f.map(i=>ring[i]),3);
  const out=offsetRing(ring,.22),inn=offsetRing(ring,-.12);
  for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length,v=([x,z])=>[x,height(x,z)+.25,z];plantKerb.push(...v(inn[i]),...v(out[i]),...v(inn[j]),...v(inn[j]),...v(out[i]),...v(out[j]));}
 }
 for(const [points,color,name] of [[planting,0x8f8a6a,'gate-planting'],[plantKerb,0xe6e1d4,'gate-planting-kerb']]){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide}));m.name=name;m.receiveShadow=true;group.add(m);}
 // The kerb uses the same polygon as the road hole; no spline overshoot or gap.
 const inner=offsetRing(layout.bed,-.16),outer=offsetRing(layout.bed,.16),vertices=[];
 function kerbQuad(a,b,c,d){vertices.push(...a,...c,...b,...b,...c,...d);}
 for(let i=0;i<inner.length;i++){const j=(i+1)%inner.length,at=(p,h)=>[p[0],height(...p)+h,p[1]];kerbQuad(at(inner[i],.22),at(outer[i],.22),at(inner[j],.22),at(outer[j],.22));kerbQuad(at(outer[i],-.03),at(outer[i],.22),at(outer[j],-.03),at(outer[j],.22));kerbQuad(at(inner[i],-.03),at(inner[i],.22),at(inner[j],-.03),at(inner[j],.22));}
 const kg=new THREE.BufferGeometry();kg.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));kg.computeVertexNormals();const kerb=new THREE.Mesh(kg,new THREE.MeshStandardMaterial({color:0xcec6b4,roughness:1,side:THREE.DoubleSide}));kerb.name='flowerbed-kerb';group.add(kerb);
 return group;
}
