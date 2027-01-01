import {localJunctionOffset,hasLocalJunction} from './local-junction-grade.js';
import {createRoadGradeProfile} from './road-grade-profile.js';
import {createLocalRoadGrade} from './local-road-grade.js';
import {technologyRoadGrade,technologyWestRoadGrade,technologySouthRoadGrade,xiangyangTopGrade} from './data/technology-road-grade.js';
import {s06FrontageGrade} from './data/s06-frontage-grade.js';
import {wencuiDriveGrade} from './data/wencui-drive-grade.js';
import {campusSiteLayout} from './data/site-layout.js';
import {createSiteLevels} from './site-levels.js';
import {widthAtDistance} from './road-width.js';
import {gradeGrid} from './grade-grid.js';
import {createLibraryJunctionGrade} from './library-junction-grade.js';
import {swallowNortheastOffset} from './swallow-northeast-grade.js';
import {qingxinOffset,qingxinSouthOffset} from './qingxin-grade.js';
import {createApproachRoadGrade} from './approach-road-grade.js';
import {SIDEWALK_WIDTH} from './sidewalk-layout.js';
import {hasRoadsidePlanter} from './facilities/roadside-planters/layout.js';
import {ringDistance} from './terrain.js';
import {prepareRingContains} from './planar.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const pointKey=(x,z)=>`${x.toFixed(3)},${z.toFixed(3)}`;
export function roadStyle(road,tags={}) {
  const path=['footway','pedestrian','path','steps'].includes(tags.highway)||road.width<=2.5;
  const oneWay=tags.oneway==='yes'||tags.oneway==='1'||tags.oneway==='-1';
  return {path,oneWay,reverse:tags.oneway==='-1',center:!road.entrance&&!path&&!oneWay&&tags.lanes!=='1'&&road.width>=6.5,edges:!path&&road.width>=4&&!road.plainEdges};
}
// Round unconnected bends; retain every original junction position.
function roundedLine(line,width,connections) {
  const result=[line[0]];
  for(let i=1;i<line.length-1;i++) {
    const a=line[i-1],b=line[i],c=line[i+1];
    if((connections.get(pointKey(...b))||0)>1){result.push(b);continue;}
    const la=Math.hypot(a[0]-b[0],a[1]-b[1]),lc=Math.hypot(c[0]-b[0],c[1]-b[1]);
    const cut=Math.min(width*1.4,12,la*.35,lc*.35);
    if(cut<.3){result.push(b);continue;}
    const p=[b[0]+(a[0]-b[0])*cut/la,b[1]+(a[1]-b[1])*cut/la];
    const q=[b[0]+(c[0]-b[0])*cut/lc,b[1]+(c[1]-b[1])*cut/lc];
    result.push(p);
    const steps=Math.max(2,Math.ceil(cut/.5));
    for(let k=1;k<=steps;k++) {
      const t=k/steps,u=1-t;
      result.push([u*u*p[0]+2*u*t*b[0]+t*t*q[0],u*u*p[1]+2*u*t*b[1]+t*t*q[1]]);
    }
  }
  result.push(line.at(-1));return result;
}
export function createRoadNetwork(roads,height,tags={},options={}) {
  const connections=new Map(),nodes=[],nodeMap=new Map(),routes=[],segments=[];
  for(const road of roads) for(const [x,z] of road.line){const k=pointKey(x,z);connections.set(k,(connections.get(k)||0)+1);}
  function nodeAt(x,z,width){
    const key=pointKey(x,z);let node=nodeMap.get(key);
    if(!node){node={x,z,raw:height(x,z),h:height(x,z),width,neighbours:new Set(),vehicleNeighbours:new Set()};nodeMap.set(key,node);nodes.push(node);}
    node.width=Math.max(width,node.width);return node;
  }
  for(const road of roads) {
    const line=road.entrance||road.curvesPrepared?road.line:roundedLine(road.line,road.width,connections),points=[];
    for(let i=1;i<line.length;i++) {
      const a=line[i-1],b=line[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(length<.001)continue;
      const count=Math.max(1,Math.ceil(length/2));
      for(let j=0;j<count;j++) {
        const t=j/count;points.push(nodeAt(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,road.width));
      }
    }
    points.push(nodeAt(...line.at(-1),road.width));
    for(let i=1;i<points.length;i++){points[i-1].neighbours.add(points[i]);points[i].neighbours.add(points[i-1]);}
    const style=roadStyle(road,tags[road.osm]||{});
    if(!style.path)for(let i=1;i<points.length;i++){points[i-1].vehicleNeighbours.add(points[i]);points[i].vehicleNeighbours.add(points[i-1]);}
    routes.push({...road,style,points});
  }
  // A shared graph avoids independently graded endpoints at intersections.
  for(let iteration=0;iteration<300;iteration++) {
    const next=nodes.map(node=>{
      if(!node.neighbours.size)return node.h;
      let sum=0,weight=0;
      for(const other of node.neighbours){const w=1/Math.max(.3,Math.hypot(node.x-other.x,node.z-other.z));sum+=other.h*w;weight+=w;}
      return node.raw*.006+sum/weight*.994;
    });
    nodes.forEach((node,i)=>node.h=next[i]);
  }
  // Pool adjacent grade violations without reversing the user-confirmed uphill direction.
  for(const route of routes.filter(r=>r.uphillGrade)){
    let distance=0;const blocks=[];
    route.points.forEach((p,i)=>{if(i)distance+=Math.hypot(p.x-route.points[i-1].x,p.z-route.points[i-1].z);const w=(i===0||i===route.points.length-1)?10000:1;blocks.push({items:[{p,distance}],weight:w,value:(p.h-route.uphillGrade.minimumSlope*distance)*w});while(blocks.length>1){const b=blocks.at(-1),a=blocks.at(-2);if(a.value/a.weight<=b.value/b.weight)break;blocks.splice(-2,2,{items:[...a.items,...b.items],weight:a.weight+b.weight,value:a.value+b.value});}});
    for(const b of blocks)for(const {p,distance} of b.items)p.h=b.value/b.weight+route.uphillGrade.minimumSlope*distance;
  }
  const junctions=nodes.filter(node=>node.neighbours.size>2).map(node=>({x:node.x,z:node.z,h:node.h,width:node.width,motor:node.vehicleNeighbours.size>2}));
  // Fit a gradient at shared nodes for continuous, shape-preserving cubic grades.
  for(const node of nodes){
    let xx=0,xz=0,zz=0,xh=0,zh=0;
    for(const other of node.neighbours){
      const dx=other.x-node.x,dz=other.z-node.z,dh=other.h-node.h,w=1/Math.max(.01,dx*dx+dz*dz);
      xx+=dx*dx*w;xz+=dx*dz*w;zz+=dz*dz*w;xh+=dx*dh*w;zh+=dz*dh*w;
    }
    const determinant=xx*zz-xz*xz;
    if(Math.abs(determinant)>1e-7){node.gx=(xh*zz-zh*xz)/determinant;node.gz=(zh*xx-xh*xz)/determinant;}
    else{const trace=xx+zz;node.gx=xh/(trace||1);node.gz=zh/(trace||1);}
  }
  const cellSize=24,buckets=new Map();
  function key(x,z){return `${Math.floor(x/cellSize)},${Math.floor(z/cellSize)}`;}
  for(const route of routes) {
    let distance=0;route.length=route.points.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-route.points[i-1].x,p.z-route.points[i-1].z):0,0);
    for(let i=1;i<route.points.length;i++) {
      const a=route.points[i-1],b=route.points[i],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
      if(length<.001)continue;
      const startWidth=widthAtDistance(route,distance,route.length),endWidth=widthAtDistance(route,distance+length,route.length),segment={a,b,dx,dz,length,width:(startWidth+endWidth)/2,startWidth,endWidth,route,distance};
      segments.push(segment);distance+=length;
      const margin=route.width/2+12;
      for(let z=Math.floor((Math.min(a.z,b.z)-margin)/cellSize);z<=Math.floor((Math.max(a.z,b.z)+margin)/cellSize);z++)
        for(let x=Math.floor((Math.min(a.x,b.x)-margin)/cellSize);x<=Math.floor((Math.max(a.x,b.x)+margin)/cellSize);x++){
          const k=`${x},${z}`;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(segment);
        }
    }
    route.length=distance;
  }
  function nearest(x,z,onlyMotor=false) {
    let closest=null,best=Infinity,motor=null,bestMotor=Infinity;
    for(const segment of buckets.get(key(x,z))||[]) {
      if(onlyMotor&&segment.route.style.path)continue;
      const {a,dx,dz,length}=segment;
      const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(length*length),0,1);
      const width=segment.startWidth+(segment.endWidth-segment.startWidth)*t,d=Math.hypot(x-a.x-dx*t,z-a.z-dz*t);
      // Compare distance to pavement, so a footpath cannot steal a main-road lane.
      const score=Math.max(0,d-width/2)+d*.001;
      if(!(score<best)&&(segment.route.style.path||!(score<bestMotor)))continue;
      const delta=segment.b.h-a.h;
      const limit=slope=>delta===0?0:clamp(slope/delta,0,3)*delta;
      const ma=limit(a.gx*dx+a.gz*dz),mb=limit(segment.b.gx*dx+segment.b.gz*dz);
      const h=(2*t**3-3*t*t+1)*a.h+(t**3-2*t*t+t)*ma+(-2*t**3+3*t*t)*segment.b.h+(t**3-t*t)*mb;
      const candidate={segment,t,d,h,width};
      if(score<best){best=score;closest=candidate;}
      if(!segment.route.style.path&&score<bestMotor){bestMotor=score;motor=candidate;}
    }
    return motor&&motor.d<=motor.width/2+1e-6?motor:closest;
  }
  const edgePavement=(options.edgePavement||[]).map(ring=>({ring,west:Math.min(...ring.map(p=>p[0])),east:Math.max(...ring.map(p=>p[0])),north:Math.min(...ring.map(p=>p[1])),south:Math.max(...ring.map(p=>p[1]))}));
  const filletContains=(options.junctionFillets||[]).map(a=>prepareRingContains(a.ring));
  const pavedContains=(options.pavedAreas||[]).map(a=>prepareRingContains(a.ring));
  const apronContains=options.apron?.ring?prepareRingContains(options.apron.ring):null;
  const apronHoles=(options.apron?.holes||[]).map(prepareRingContains);
  // Thousands of small kerb triangles: only those in the point's 8 m cell are tested.
  const edgeCells=new Map(),edgeCell=8;
  for(const a of edgePavement)for(let iz=Math.floor(a.north/edgeCell);iz<=Math.floor(a.south/edgeCell);iz++)for(let ix=Math.floor(a.west/edgeCell);ix<=Math.floor(a.east/edgeCell);ix++){const k=ix*65536+iz,list=edgeCells.get(k);if(list)list.push(a);else edgeCells.set(k,[a]);}
  function onMotorRoad(x,z){
    if(edgeCells.get(Math.floor(x/edgeCell)*65536+Math.floor(z/edgeCell))?.some(a=>x>=a.west&&x<=a.east&&z>=a.north&&z<=a.south&&ringDistance(x,z,a.ring)===0))return true;
    if(filletContains.some(contains=>contains(x,z)))return true;
    if(pavedContains.some(contains=>contains(x,z)))return true;
    if(apronContains?.(x,z)&&!apronHoles.some(contains=>contains(x,z)))return true;
    return (buckets.get(key(x,z))||[]).some(segment=>{
      if(segment.route.style.path)return false;
      const t=clamp(((x-segment.a.x)*segment.dx+(z-segment.a.z)*segment.dz)/(segment.length*segment.length),0,1);
      return Math.hypot(x-segment.a.x-segment.dx*t,z-segment.a.z-segment.dz*t)<(segment.startWidth+(segment.endWidth-segment.startWidth)*t)/2;
    });
  }
  const surfaceCache=new Map();
  const entranceLevel=height(-267.5,525.5),northEntrance=height(-267.5,475),southEntrance=height(-267.5,555);
  function sharedEntrance(x,z,h){
    const wx=ease(-326,-285,x)*(1-ease(-250,-175,x)),wz=ease(432,480,z)*(1-ease(545,575,z)),weight=wx*wz;
    if(weight<=0)return h;
    const level=z<519?northEntrance+(entranceLevel-northEntrance)*ease(475,519,z):z>534?entranceLevel+(southEntrance-entranceLevel)*ease(534,555,z):entranceLevel;
    return h+(level-h)*weight;
  }

  function fittedRoadSurfaceHeight(x,z) {
    const cacheKey=Math.round(x*1000)*4194304+Math.round(z*1000),cached=surfaceCache.get(cacheKey);if(cached!==undefined)return cached;
    let total=0,value=0,motorTotal=0,motorValue=0,pathTotal=0,pathValue=0,motorPreference=0,coverage=0;let fx=0,fz=0,fh=0,fxx=0,fxz=0,fzz=0,fxh=0,fzh=0;
    const candidates=buckets.get(key(x,z))||[];
    // One continuous height field for every overlapping road, never a nearest-segment step.
    for(const segment of candidates){
      const {a,dx,dz,length,width}=segment;
      const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(length*length),0,1);
      const distance=Math.hypot(x-a.x-dx*t,z-a.z-dz*t),radius=width/2+12;
      if(distance>=radius)continue;
      const delta=segment.b.h-a.h,limit=slope=>delta===0?0:clamp(slope/delta,0,3)*delta;
      const ma=limit(a.gx*dx+a.gz*dz),mb=limit(segment.b.gx*dx+segment.b.gz*dz);
      const h=(2*t**3-3*t*t+1)*a.h+(t**3-2*t*t+t)*ma+(-2*t**3+3*t*t)*segment.b.h+(t**3-t*t)*mb;
      const w=(1-ease(0,radius,distance))**4*length;
      coverage=Math.max(coverage,1-ease(width/2+SIDEWALK_WIDTH+6,width/2+24,distance));
      if(segment.route.style.path){pathTotal+=w;pathValue+=h*w;}
      else{motorTotal+=w;motorValue+=h*w;motorPreference=Math.max(motorPreference,1-ease(width/2+SIDEWALK_WIDTH+6,width/2+18,distance));const px=a.x+dx*t-x,pz=a.z+dz*t-z;fx+=px*w;fz+=pz*w;fh+=h*w;fxx+=px*px*w;fxz+=px*pz*w;fzz+=pz*pz*w;fxh+=px*h*w;fzh+=pz*h*w;}
      total+=w;value+=h*w;
    }
    if(!total)return height(x,z);let motorGrade=motorValue/(motorTotal||1);if(motorTotal){const mx=fx/motorTotal,mz=fz/motorTotal,mh=fh/motorTotal,xx=fxx/motorTotal-mx*mx+.5,xz=fxz/motorTotal-mx*mz,zz=fzz/motorTotal-mz*mz+.5,xh=fxh/motorTotal-mx*mh,zh=fzh/motorTotal-mz*mh,det=xx*zz-xz*xz;let gx=(xh*zz-zh*xz)/det,gz=(zh*xx-xh*xz)/det;const slope=Math.hypot(gx,gz);if(slope>.3){gx*=.3/slope;gz*=.3/slope;}motorGrade=mh-gx*mx-gz*mz;}const average=motorTotal?(pathTotal?(pathValue/pathTotal)*(1-motorPreference)+motorGrade*motorPreference:motorGrade):pathValue/pathTotal;const raw=height(x,z),result=sharedEntrance(x,z,raw+(average-raw)*coverage);if(surfaceCache.size<250000)surfaceCache.set(cacheKey,result);return result;
  }
  // Keep road and adjacent walkway cross sections level, retaining the uphill grade.
  const levelSections=segments.filter(s=>s.route.levelCrossfall),levelBuckets=new Map();
  for(const s of levelSections){const margin=s.width/2+SIDEWALK_WIDTH+13;for(let iz=Math.floor((Math.min(s.a.z,s.b.z)-margin)/cellSize);iz<=Math.floor((Math.max(s.a.z,s.b.z)+margin)/cellSize);iz++)for(let ix=Math.floor((Math.min(s.a.x,s.b.x)-margin)/cellSize);ix<=Math.floor((Math.max(s.a.x,s.b.x)+margin)/cellSize);ix++){const k=ix+','+iz;if(!levelBuckets.has(k))levelBuckets.set(k,[]);levelBuckets.get(k).push(s);}}
  function roadSurfaceHeight(x,z){
    const h=fittedRoadSurfaceHeight(x,z);let best=null;
    for(const s of levelBuckets.get(key(x,z))||[]){const t=clamp(((x-s.a.x)*s.dx+(z-s.a.z)*s.dz)/(s.length*s.length),0,1),px=s.a.x+s.dx*t,pz=s.a.z+s.dz*t,d=Math.hypot(x-px,z-pz);if(!best||d<best.d)best={s,t,px,pz,d};}
    if(!best)return h;const {s,t,px,pz,d}=best,weight=(1-ease(s.width/2+SIDEWALK_WIDTH+1,s.width/2+SIDEWALK_WIDTH+13,d))*(.9+.1*ease(0,25,Math.min(s.distance+t*s.length,s.route.length-s.distance-t*s.length)));if(!weight)return h;
    const along=((x-px)*s.dx+(z-pz)*s.dz)/s.length,grade=(fittedRoadSurfaceHeight(px+s.dx/s.length,pz+s.dz/s.length)-fittedRoadSurfaceHeight(px-s.dx/s.length,pz-s.dz/s.length))/2;
    const target=fittedRoadSurfaceHeight(px,pz)+along*grade;return h+(target-h)*weight;
  }
  const roadGrade=options.observedGrade===false?null:createRoadGradeProfile(routes);
  const localGrade=options.observedGrade===false||options.localFrontageGrade===false?null:createLocalRoadGrade(routes);
  const s06Grade=options.observedGrade===false||options.localFrontageGrade===false?null:createLocalRoadGrade(routes,s06FrontageGrade);
  const wencuiGrade=options.observedGrade===false||options.localFrontageGrade===false?null:createLocalRoadGrade(routes,wencuiDriveGrade);
  const technologyGrade=options.observedGrade===false||options.localFrontageGrade===false?null:createLocalRoadGrade(routes,technologyRoadGrade);
  const technologyRing=options.observedGrade===false||options.localFrontageGrade===false?[]:[technologyWestRoadGrade,technologySouthRoadGrade,xiangyangTopGrade].map(g=>createLocalRoadGrade(routes,g)).filter(Boolean);
  const gradedAt=(x,z)=>(roadGrade?.near(x,z)&&roadGrade.sample(x,z).weight>0)||(localGrade?.sample(x,z).weight>0)||(s06Grade?.sample(x,z).weight>0)||(libraryGradeRef.grade?.sample(x,z).weight>0)||(wencuiGrade?.sample(x,z).weight>0)||(technologyGrade?.sample(x,z).weight>0)||technologyRing.some(g=>g.sample(x,z).weight>0)||(libraryGradeRef.approach?.sample(x,z).weight>0);
  const libraryGradeRef={grade:null};
  const gradePads=(options.gradeObstacles||[]).map(a=>({...a,west:Math.min(...a.ring.map(p=>p[0]))-3,east:Math.max(...a.ring.map(p=>p[0]))+3,north:Math.min(...a.ring.map(p=>p[1]))-3,south:Math.max(...a.ring.map(p=>p[1]))+3}));
  const siteLevels=createSiteLevels(height);
  const paved=(options.pavedAreas||[]).map(a=>({...a,level:roadSurfaceHeight(...a.anchor),west:Math.min(...a.ring.map(p=>p[0])),east:Math.max(...a.ring.map(p=>p[0])),north:Math.min(...a.ring.map(p=>p[1])),south:Math.max(...a.ring.map(p=>p[1]))}));
  function pavedWeight(a,x,z){if(x<a.west-12||x>a.east+12||z<a.north-12||z>a.south+12)return 0;return 1-ease(0,12,ringDistance(x,z,a.ring));}
  function baseSurfaceHeight(x,z){let h=roadSurfaceHeight(x,z);for(const a of paved){const w=pavedWeight(a,x,z);if(w)h+=(a.level-h)*w;}h=siteLevels.heightAt(x,z,h);
   const access=campusSiteLayout.yongxuAccess;if(!access||options.accessCalibration===false)return h;const [a,b]=access.line,dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),along=((x-a[0])*dx+(z-a[1])*dz)/length,across=Math.abs((x-a[0])*dz-(z-a[1])*dx)/length;
   if(along<0||along>length+2||across>access.width/2+3)return h;
   const base=siteLevels.levelAt(...a)??roadSurfaceHeight(...a),t=clamp(along/length,0,1),end=siteLevels.levelAt(...b)??base+access.rise,target=base+(end-base)*t*t*(3-2*t),weight=1-ease(access.width/2,access.width/2+3,across);return h+clamp((target-h)*weight,-access.maxAdjustment,access.maxAdjustment);
  }
  const qingxin=options.observedGrade===false||options.qingxinGrade===false||!routes.some(r=>r.osm===218881793)?()=>0:qingxinOffset;   // 清心路 (2026-12-27), the same field terrain.js adds
  const qingxinSouth=options.observedGrade===false||options.qingxinSouthGrade===false||!routes.some(r=>r.osm===218881798)?()=>0:qingxinSouthOffset;   // 2026-12-31, same rule
  const northeast=options.observedGrade===false||options.swallowNortheast===false?()=>0:swallowNortheastOffset;   // the same field terrain.js adds to the ground
  const ungriddedSurfaceHeight=(x,z)=>{const h=baseSurfaceHeight(x,z),graded=roadGrade?roadGrade.apply(x,z,h):h;return graded+(localGrade?localGrade.offset(x,z):0)+(s06Grade?s06Grade.offset(x,z):0)+(wencuiGrade?wencuiGrade.offset(x,z):0)+(technologyGrade?technologyGrade.offset(x,z):0)+technologyRing.reduce((sum,g)=>sum+g.offset(x,z),0)+northeast(x,z)+qingxin(x,z)+qingxinSouth(x,z);};
  const previousSurface=options.sharedGradeGrid?gradeGrid(ungriddedSurfaceHeight,undefined,{smooth:true}):ungriddedSurfaceHeight;
  // Add the correction on the same triangles as asphalt, tiles and walking support.
  const junctionOffset=options.localJunctionGrade===false||!hasLocalJunction(roads)?()=>0:options.sharedGradeGrid?gradeGrid(localJunctionOffset):localJunctionOffset;
  const junctionCarriageway=(x,z)=>previousSurface(x,z)+junctionOffset(x,z);
  // 圖資大樓 Y junction (S04/S05/S13): one junction plane and one even S13 grade (user 2026-12-18, facilities/library-junction).
  const libraryGrade=options.observedGrade===false||options.libraryJunctionGrade===false?null:createLibraryJunctionGrade(routes,junctionCarriageway,undefined,onMotorRoad);
  const libraryOffset=libraryGrade?(options.sharedGradeGrid?gradeGrid(libraryGrade.offset):libraryGrade.offset):()=>0;
  libraryGradeRef.grade=libraryGrade;
  const libraryCarriageway=libraryGrade?(x,z)=>junctionCarriageway(x,z)+libraryOffset(x,z):junctionCarriageway;
  // S26 / S27 / S28 behind 高斯: even grades from S05 up to the junction (user 2026-12-23, facilities/plaza-south).
  const approachGrade=options.observedGrade===false||options.approachGrade===false?null:createApproachRoadGrade(routes,libraryCarriageway);
  const approachOffset=approachGrade?(options.sharedGradeGrid?gradeGrid(approachGrade.offset):approachGrade.offset):null;
  libraryGradeRef.approach=approachGrade;
  const carriagewayHeight=approachOffset?(x,z)=>libraryCarriageway(x,z)+approachOffset(x,z):libraryCarriageway;
  // Junction fillets flagged gradeTerrain (wide aprons far from any centre line, e.g. S10/S11, 2026-12-06):
  // - their asphalt height is an inverse-distance blend of the joined roads' centre-line heights, eased in from each
  //   carriageway edge (from 2 m out), instead of the per-road extrapolation that dipped ~3 m below both roads 10 m off the centre line;
  // - gradeTerrain pulls the lawn down to that asphalt like the carriageway does, so the 4 m terrain grid leaves no raised
  //   bank over the kerb with sky showing underneath.
  // The gate circle (entranceApron, 2026-12-31) reaches up to 13 m from any lane and is graded the same way.
  const gateApron=options.apron?.ring&&options.apron.gradeTerrain?[options.apron]:[];
  const gradedFillets=[...gateApron,...(options.junctionFillets||[]).filter(a=>a.gradeTerrain)].map(a=>{const xs=a.ring.map(p=>p[0]),zs=a.ring.map(p=>p[1]);
    return {ring:a.ring,contains:prepareRingContains(a.ring),west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs),segments:segments.filter(s=>(a.routes||[]).includes(s.route.osm)),
      // slopeTo (yard beside 清心路, 2027-01-01): falls evenly from the kerb and levels out at a building's floor level, on its own side of the road only.
      slope:a.slopeTo&&{level:height(...a.slopeTo.anchor)+a.slopeTo.offset,length:a.slopeTo.length,x:(Math.min(...xs)+Math.max(...xs))/2,z:(Math.min(...zs)+Math.max(...zs))/2}};});
  // Blended on the surface before the local junction correction, which is then added on top unchanged (the junction
  // lowers its whole neighbourhood by one even offset, tests/junction-half-floor.mjs).
  // Sloping yards come last, on top of whatever the other aprons gave.
  const plainFillets=gradedFillets.filter(a=>!a.slope),slopedFillets=gradedFillets.filter(a=>a.slope);
  const filletSurface=(x,z)=>blendFillets(slopedFillets,x,z,blendFillets(plainFillets,x,z,previousSurface(x,z)));
  function blendFillets(list,x,z,h){
    for(const a of list){if(!a.segments.length||x<a.west-14||x>a.east+14||z<a.north-14||z>a.south+14)continue;
      // Same reach as the lawn grading below (1.5 cells + 8 m), so the graded lawn meets the kerb at the asphalt height.
      const inside=a.contains(x,z)?1:1-ease(6,14,ringDistance(x,z,a.ring));if(!inside)continue;
      const near=new Map();
      for(const s of a.segments){const t=clamp(((x-s.a.x)*s.dx+(z-s.a.z)*s.dz)/(s.length*s.length),0,1),px=s.a.x+s.dx*t,pz=s.a.z+s.dz*t,d=Math.hypot(x-px,z-pz),o=s.route.osm;
        if(!near.has(o)||d<near.get(o).d)near.set(o,{d,px,pz,half:s.width/2,s});}
      if(a.slope&&[...near.values()].some(({s})=>((x-s.a.x)*s.dz-(z-s.a.z)*s.dx)*((a.slope.x-s.a.x)*s.dz-(a.slope.z-s.a.z)*s.dx)<0))continue;
      let sum=0,wsum=0,gap=Infinity;
      for(const n of near.values()){const g=Math.max(0,n.d-n.half),w=1/((g+.5)*(g+.5));sum+=previousSurface(n.px,n.pz)*w;wsum+=w;gap=Math.min(gap,g);}
      if(!wsum)continue;const kerb=sum/wsum,u=a.slope?clamp(gap/a.slope.length,0,1):0,fall=u<.4?u/.7:1-(1-u)**2/.84,target=a.slope?kerb+(a.slope.level-kerb)*fall:kerb;return h+(target-h)*inside*(a.slope?ease(0,3,gap):ease(2,6,gap));}   // zero within 2 m of a kerb: the 1.25 m grade grid never carries it onto a carriageway
    return h;
  }
  // On the shared grade grid like the other corrections, so asphalt, tiles and walking stay on the same triangles.
  const filletOffset=gradedFillets.length?(options.sharedGradeGrid?gradeGrid((x,z)=>filletSurface(x,z)-previousSurface(x,z)):(x,z)=>filletSurface(x,z)-previousSurface(x,z)):null;
  const surfaceHeight=filletOffset?(x,z)=>carriagewayHeight(x,z)+filletOffset(x,z):carriagewayHeight;
  const filletWeight=(x,z,step)=>{let w=0;for(const a of gradedFillets){if(x<a.west-step*1.5-8||x>a.east+step*1.5+8||z<a.north-step*1.5-8||z>a.south+step*1.5+8)continue;w=Math.max(w,1-ease(step*1.5,step*1.5+8,ringDistance(x,z,a.ring)));}return w;};
  function gradeTerrain(mesh,protectedAreas=[]) {
    for(let r=0;r<mesh.rows;r++)for(let c=0;c<mesh.columns;c++){
      const x=mesh.west+c*mesh.step,z=mesh.north+r*mesh.step,road=nearest(x,z),fw=gradedFillets.length?filletWeight(x,z,mesh.step):0;if(!road&&!fw&&!paved.some(a=>pavedWeight(a,x,z)>0))continue;
      const side=road?Math.sign((x-road.segment.a.x)*(-road.segment.dz)+(z-road.segment.a.z)*road.segment.dx):0;
      const dist=road?road.segment.distance+road.t*road.segment.length:0;
      const shift=road&&hasRoadsidePlanter(road.segment.route.osm,side,dist)?SIDEWALK_WIDTH:0;
      const inner=(road?.width||0)/2+shift+mesh.step*1.5,outer=inner+14;if((road?.d??Infinity)>=outer&&!fw&&!paved.some(a=>pavedWeight(a,x,z)>0))continue;
      let levelFade=1;
      if(siteLevels.levelAt(x,z)!==null){
        const s06w=s06Grade?.sample(x,z).weight||0;
        if(!s06w)continue;
        levelFade=s06w;
      }
      if(protectedAreas.some(a=>x>=a.west&&x<=a.east&&z>=a.north&&z<=a.south&&a.contains(x,z)))continue;
      let weight=Math.max(1-ease(inner,outer,road?.d??Infinity),fw,...paved.map(a=>pavedWeight(a,x,z)))*levelFade;if(gradedAt(x,z)||junctionOffset(x,z)!==0)for(const pad of gradePads)if(x>=pad.west&&x<=pad.east&&z>=pad.north&&z<=pad.south)weight*=ease(0,roadGrade?.config.buildingBlend??2,ringDistance(x,z,pad.ring));const index=r*mesh.columns+c;
      mesh.heights[index]+=(surfaceHeight(x,z)-.015-mesh.heights[index])*weight;
    }
  }
  function integratedHeight(x,z,ground){const road=nearest(x,z);const weight=Math.max(road?1-ease(road.width/2+2,road.width/2+16,road.d):0,...paved.map(a=>pavedWeight(a,x,z)));return ground+(surfaceHeight(x,z)-ground)*weight;}
  function walkHeight(x,z,ground) {
    const motor=onMotorRoad(x,z),level=motor?null:siteLevels.levelAt(x,z);
    // Lawn level areas: the terrain mesh is already shaped to the level (+0.185) inside the ring and ramps
    // at its edge, so walking follows the rendered ground like everywhere else instead of a flat level that
    // floated up to ~2.7m above the lawn near the edges. Footpaths inside the area keep the level.
    if(level!==null){const path=nearest(x,z);if(path?.segment.route.style.path&&path.d<=path.width/2)return level+.185;}
    let normal;
    if(!motor&&gradedAt(x,z)){const path=nearest(x,z);if(!path?.segment.route.style.path||path.d>path.width/2)normal=ground+.035;}
    if(normal===undefined)normal=(motor?surfaceHeight(x,z):integratedHeight(x,z,ground))+.035;
    // The 4m terrain mesh only ramps within one cell of the ring, so deeper inside the lawn stays exactly
    // flat at level+0.185; blend from the rendered edge to that flat level between 4m and 6m inside.
    if(level===null)return normal;
    if((s06Grade?.sample(x,z).weight||0)>0&&ground<level+.15)return ground+.035;
    const depth=siteLevels.insideDepth(x,z),w=ease(4,6,depth??0);return normal+(level+.185-normal)*w;
  }
  return {roadGrade,localGrade,s06Grade,wencuiGrade,technologyGrade,technologyRing,libraryGrade,approachGrade,siteLevels:siteLevels.areas,siteLevelAt:siteLevels.levelAt,edgePavement:options.edgePavement||[],junctionFillets:options.junctionFillets||[],pavedAreas:options.pavedAreas||[],apron:options.apron,entranceLevel,integratedHeight,routes,segments,junctions,nearest,surfaceHeight,gradeTerrain,walkHeight,onMotorRoad,groundHeight:height};
}

export function prepareRoadCurves(roads){const sources=roads.map(r=>({...r,line:r.sourceLine||r.line})),connections=new Map();for(const r of sources)for(const p of r.line){const k=pointKey(...p);connections.set(k,(connections.get(k)||0)+1);}return sources.map(r=>({...r,sourceLine:r.line,line:r.preservedLine||(r.entrance?r.line:roundedLine(r.line,r.width,connections)),curvesPrepared:true}));}
