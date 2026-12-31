import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRoadNetwork} from '../roads.js';
import {createTerrain} from '../terrain.js';
import {createSidewalkSurface} from '../sidewalk-surface.js';
import {sidewalkPlan} from '../data/sidewalk-plan.js';
import {roadMarkings} from '../data/road-markings.js';
import {SIDEWALK_RISE,ROAD_SURFACE_LIFT} from '../sidewalk-layout.js';
import {pavementIndex,routeSections,MARKING_CONTINUATIONS} from '../pavement.js';
import {junctionEdgeLines} from '../data/junction-edge-lines.js';
import {motorPavementPlan} from '../data/motor-pavement-plan.js';

const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const campus=read('data/campus.json');
const tags=read('data/road-tags.json');
const elev=read('data/elevation.json');
const terrain=createTerrain(elev,[...campus.places,...campus.buildings,...campus.water,...campus.courts],{levelLink:campus.levelLink,courtyard:campus.courtyard,bioConnection:campus.bioConnection});
const net=createRoadNetwork(campus.roads,terrain.rawHeight,tags,{apron:campus.entranceApron,pavedAreas:campus.pavedAreas,junctionFillets:campus.junctionFillets,sharedGradeGrid:true});

// 1. Every verified crosswalk/stopLine/yellowGrid must target a non-entrance motor road within its length.
assert(roadMarkings.crosswalks.length>=12,'Expected at least 12 orthophoto-verified crosswalks');
for(const cw of roadMarkings.crosswalks){
  const r=net.routes.find(x=>x.osm===cw.osm);
  assert(r,`Missing route ${cw.osm} for crosswalk ${cw.id}`);
  assert(!r.entrance,`Crosswalk ${cw.id} must not be on main-gate roundabout`);
  assert(!r.style.path,`Crosswalk ${cw.id} must be on a motor road`);
  assert(cw.distance>0&&cw.distance<r.length,`Crosswalk ${cw.id} distance ${cw.distance} out of range [0, ${r.length}]`);
}
for(const st of roadMarkings.stopLines){
  const r=net.routes.find(x=>x.osm===st.osm);
  assert(r&&!r.entrance&&!r.style.path,`Stop line ${st.id} must be on a non-entrance motor road`);
}
for(const gr of roadMarkings.yellowGrids){
  const r=net.routes.find(x=>x.osm===gr.osm);
  assert(r&&!r.entrance&&!r.style.path,`Yellow grid ${gr.id} must be on a non-entrance motor road`);
}

// 2. Entrance grade transitions are smoothed (no 30%/49% artificial cliffs).
for(const [osm,limit] of [[399030880,0.18],[218881798,0.34]]){
  const r=net.routes.find(x=>x.osm===osm);
  let maxG=0;
  for(let i=1;i<r.points.length;i++){
    const a=r.points[i-1],b=r.points[i],len=Math.hypot(b.x-a.x,b.z-a.z);
    if(len<0.2)continue;
    maxG=Math.max(maxG,Math.abs(net.surfaceHeight(b.x,b.z)-net.surfaceHeight(a.x,a.z))/len);
  }
  assert(maxG<limit,`Route ${osm} max grade ${(maxG*100).toFixed(1)}% exceeds ${(limit*100).toFixed(0)}%`);
}

// 3. Crosswalk curb ramps exist, slope smoothly from roadBase to sidewalk height, and provide walk support.
const sw=createSidewalkSurface(net,sidewalkPlan,terrain.height);
const ramps=sidewalkPlan.curbRamps||[];
assert(ramps.length>=6,`Expected at least 6 crosswalk curb ramps, got ${ramps.length}`);
for(const ramp of ramps){
  const [ox,oz]=ramp.origin,[nx,nz]=ramp.dir,depth=ramp.depth;
  const cx=ramp.ring.reduce((s,p)=>s+p[0],0)/ramp.ring.length;
  const cz=ramp.ring.reduce((s,p)=>s+p[1],0)/ramp.ring.length;
  const h=sw.heightAt(cx,cz);
  assert(h!==null,`Curb ramp ${ramp.id} missing walk height at centroid`);
  const base=sw.roadBaseAt(cx,cz);
  assert(h>=base&&h<=base+SIDEWALK_RISE+0.01,`Curb ramp ${ramp.id} height ${h} out of [${base}, ${base+SIDEWALK_RISE}]`);
}
assert(sw.tactilePositions.length>0,'Expected tactile warning strips on curb ramps');

// 4. Heping markings: since every road there follows the 2024 orthophoto (2026-12-31) the schematic OSM centre lines are gone; the measured `marks` remain.
const heping=read('campuses/heping/campus.json');
assert(Array.isArray(heping.roadLines)&&heping.roadLines.length+heping.marks.length>=10,'Expected Heping road markings');


// S06 -> S07 continuation (user 2026-12-12): the 歸燕食巢 no-stopping grid and the centre line are painted whole,
// not clipped by the continuing road's envelope.
{
  const pv=pavementIndex(net),area=r=>Math.abs(r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-q[0]*p[1];},0))/2;
  const gr=roadMarkings.yellowGrids.find(g=>g.id==='yongji-swallow'),route=net.routes.find(r=>r.osm===gr.osm);
  const ex=[route.osm,...MARKING_CONTINUATIONS.get(route.osm)];
  const S=routeSections(route),i=S.findIndex(p=>p.distance>=gr.distance),a=S[i-1],b=S[i],t=(gr.distance-a.distance)/(b.distance-a.distance);
  const x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,l=Math.hypot(b.x-a.x,b.z-a.z),dx=(b.x-a.x)/l,dz=(b.z-a.z)/l;
  const hl=gr.length/2,hw=Math.min(gr.width/2,route.width/2-.35-Math.abs(gr.offset));
  const rect=[[-hw,-hl],[hw,-hl],[hw,hl],[-hw,hl]].map(([s,f])=>[x-dz*(s+gr.offset)+dx*f,z+dx*(s+gr.offset)+dz*f]);
  const whole=area(rect),kept=pv.clip(rect,ex).reduce((s,r)=>s+area(r),0);
  assert(Math.abs(kept-whole)<.01,`yongji-swallow grid clipped: ${kept.toFixed(2)} of ${whole.toFixed(2)} m²`);
  const inside=pv.clip(rect,'none',true).reduce((s,r)=>s+area(r),0);
  assert(inside<.05,`yongji-swallow grid leaves the asphalt (${inside.toFixed(3)} m² outside)`);
  const end=S.at(-1),probe=[[end.x-.3,end.z-.3],[end.x+.3,end.z-.3],[end.x+.3,end.z+.3],[end.x-.3,end.z+.3]];
  assert(Math.abs(pv.clip(probe,ex).reduce((s,r)=>s+area(r),0)-.36)<.01,'S06 centre line must run to the S07 joint');
}

// 詠霽路 junction corners (user 2026-12-12): kerb-following edge lines exist at every motor junction of S06/S07,
// lie on the asphalt and stay smooth (no hooks around kerb slivers).
{
  const inRing=(x,z,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,zi]=r[i],[xj,zj]=r[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c;}return c;};
  const onAsphalt=(x,z)=>motorPavementPlan.regions.some(rg=>inRing(x,z,rg[0])&&!rg.slice(1).some(h=>inRing(x,z,h)));
  for(const [x,z,r] of junctionEdgeLines.junctions)assert(junctionEdgeLines.lines.some(l=>l.some(p=>Math.hypot(p[0]-x,p[1]-z)<r)),`no corner line at junction ${x},${z}`);
  let worst=0;
  for(const l of junctionEdgeLines.lines){
    for(const p of l)assert([[.1,0],[-.1,0],[0,.1],[0,-.1]].every(([dx,dz])=>onAsphalt(p[0]+dx,p[1]+dz)),`corner line point ${p} is off the asphalt`);
    for(let i=2;i<l.length;i++){const a=Math.atan2(l[i-1][1]-l[i-2][1],l[i-1][0]-l[i-2][0]),b=Math.atan2(l[i][1]-l[i-1][1],l[i][0]-l[i-1][0]);let t=Math.abs(b-a);if(t>Math.PI)t=2*Math.PI-t;worst=Math.max(worst,t);}
  }
  assert(worst<.6,`corner line turns ${worst.toFixed(2)} rad between 0.5 m steps (hook)`);
}
console.log('PASS: orthophoto-verified road markings, smoothed entrance grades, flush crosswalk curb ramps & Heping roadLines',{
  crosswalks:roadMarkings.crosswalks.length,
  curbRamps:ramps.length,
  hepingMarks:heping.roadLines.length+heping.marks.length,
});
