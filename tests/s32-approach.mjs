// S26 / S27 / S28 / S32 behind 高斯 / 寰宇 on the 2023 orthophoto alignment (user 2026-12-23, facilities/plaza-south/README.md).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createTerrain,ringDistance} from '../terrain.js';
import {createRoadNetwork} from '../roads.js';
import {roadMarkings} from '../data/road-markings.js';
import {motorPavementPlan} from '../data/motor-pavement-plan.js';
import {sidewalkPlan} from '../data/sidewalk-plan.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),road=id=>c.roads.find(r=>r.osm===id),[S05,S26,S27,S28,S32,foot]=[218881800,418049573,418049574,418049575,495017564,742398750].map(road);
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.courts,...c.water],c),make=o=>createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{pavedAreas:c.pavedAreas,apron:c.entranceApron,junctionFillets:c.junctionFillets,sharedGradeGrid:true,...o}),n=make({});
const has=(r,p)=>r.line.some(q=>q[0]===p[0]&&q[1]===p[1]);
// 1. One connected network; the S27 / S05 node stays, S05 keeps its shape.
assert(has(S05,S26.line[0]));assert.deepEqual(S26.line.at(-1),S28.line[0]);assert.deepEqual(S27.line[0],S28.line[0]);assert.deepEqual(S28.line.at(-1),S32.line[0]);assert.deepEqual(foot.line[0],S32.line[0]);
assert.deepEqual(S27.line.at(-1),S27.beforeApproachRealign.line.at(-1));assert(has(S05,S27.line.at(-1)));
assert.deepEqual(S05.line.filter(p=>p!==S05.line.find(q=>q[0]===S26.line[0][0]&&q[1]===S26.line[0][1])),S05.beforeApproachRealign.line);
// 2. Arcs, never corners, clear of the buildings.
for(const line of[[...S26.line,...S28.line.slice(1),...S32.line.slice(1)],S27.line.slice(0,-1)])for(let i=1;i<line.length-1;i++){const a=line[i-1],b=line[i],d=line[i+1],turn=Math.abs(Math.atan2((b[0]-a[0])*(d[1]-b[1])-(b[1]-a[1])*(d[0]-b[0]),(b[0]-a[0])*(d[0]-b[0])+(b[1]-a[1])*(d[1]-b[1])));assert(turn<.4,'Corner at '+b);}
let gap=Infinity;for(const r of[S26,S27,S28,S32]){assert.equal(r.width,6.4);for(const p of r.line)for(const b of[...c.places,...c.buildings])if(b.height)gap=Math.min(gap,ringDistance(...p,b.ring)-r.width/2);}assert(gap>.5,'Road against a wall '+gap);
// 3. Even grades: no steeper than 16 %, no sudden change; nothing altered beyond the approach.
let steep=0,bend=0;for(const r of[S26,S27,S28,S32]){let prev=null,last=null,pg=null;for(let i=1;i<r.line.length;i++){const a=r.line[i-1],b=r.line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),k=Math.max(1,Math.round(l/.5));for(let j=0;j<k;j++){const p=[a[0]+(b[0]-a[0])*j/k,a[1]+(b[1]-a[1])*j/k];if(last&&Math.hypot(p[0]-last[0],p[1]-last[1])<2)continue;const h=n.surfaceHeight(...p);if(last){const g=(h-prev)/Math.hypot(p[0]-last[0],p[1]-last[1]);steep=Math.max(steep,Math.abs(g));if(pg!==null)bend=Math.max(bend,Math.abs(g-pg));pg=g;}prev=h;last=p;}}}
assert(steep<.16,'Steep '+steep);assert(bend<.09,'Grade break '+bend);
const base=make({approachGrade:false});for(const p of n.routes.find(r=>r.osm===S05.osm).points)assert(Math.abs(n.surfaceHeight(p.x,p.z)-base.surfaceHeight(p.x,p.z))<1e-6,'S05 is not touched');
assert(Math.abs(n.localGrade.knotHeights[1]-33.895)<.02,'S05 keeps its height in front of 高斯');
// 4. Asphalt and sidewalk: paved along the new lines, the walk along S05 closed over the old mouth and open at the new one.
const inside=(plan,p)=>plan.regions.some(([o,...h])=>ringDistance(...p,o)===0&&!h.some(q=>ringDistance(...p,q)===0));
for(const r of[S26,S27,S28,S32])for(const p of r.line)assert(inside(motorPavementPlan,p));
assert(!inside(motorPavementPlan,[-108,-150.6]),'Old S28 is lawn / forest again');
const beside=(z,d)=>{const i=S05.line.findIndex(p=>p[1]>z),a=S05.line[i-1],b=S05.line[i],k=(z-a[1])/(b[1]-a[1]),l=Math.hypot(b[0]-a[0],b[1]-a[1]);return[a[0]+(b[0]-a[0])*k-(b[1]-a[1])/l*d,z+(b[0]-a[0])/l*d];};
assert(inside(sidewalkPlan,beside(-162.4,7)));assert(inside(motorPavementPlan,beside(-171.6,7)));assert(inside(sidewalkPlan,beside(-181,7)));
// 5. Scooter stalls stay between the two mouths of S27.
const row=roadMarkings.scooterRows.find(a=>a.osm===S27.osm),len=n.routes.find(r=>r.osm===S27.osm).length;assert(row.from>6&&row.to<len-15&&row.width<S27.width-3.5);
console.log('PASS: S26/S27/S28/S32 on the orthophoto line, even grades, sidewalk closed over the old mouth',{gap:+gap.toFixed(2),steep:+steep.toFixed(3),bend:+bend.toFixed(3)});
