// Central plaza, south opening (2026-12-23): straight walk + forecourt from S32 to the lower plaza, no steps, gaps or floating edges.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createTerrain,ringDistance} from '../terrain.js';
import {createRoadNetwork} from '../roads.js';
import {createCampusCorridors,gradeCampusCorridors,createCorridorGround} from '../facilities/campus-corridors/surface.js';
import {gradeTeachingAccess} from '../teaching-access-ground.js';
import {groundKindAt} from '../site-physics.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.courts,...c.water],c),n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{pavedAreas:c.pavedAreas,apron:c.entranceApron,junctionFillets:c.junctionFillets,sharedGradeGrid:true}),s=createCampusCorridors(c,t,n);
n.gradeTerrain(t.mesh);gradeCampusCorridors(t,c,n);gradeTeachingAccess(t,c,n);
const walk=s.approaches.find(a=>a.id==='courtyard-s32'),yard=s.approaches.find(a=>a.id==='courtyard-s32-yard'),d=c.courtyard.southAccess;
assert(walk&&yard&&d);assert.equal(yard.level,s.lower);assert.equal(walk.level,s.lower);
const inLower=(x,z)=>c.courtyard.floorRegions.lower.some(([r,...h])=>ringDistance(x,z,r)===0&&!h.some(q=>ringDistance(x,z,q)===0));
// On its curves the drawn asphalt reaches up to 8 cm beyond the road's nominal half width.
const onRoad=(x,z)=>[[0,0],[.08,0],[-.08,0],[0,.08],[0,-.08]].some(([u,v])=>n.onMotorRoad(x+u,z+v));
const support=(x,z)=>walk.heightAt(x,z)??yard.heightAt(x,z)??(inLower(x,z)?s.lower:onRoad(x,z)?n.surfaceHeight(x,z)+.035/*drawn asphalt*/:null);
// 1. From the S32 centre line to the plaza, over the full width of the walk: always supported, one gentle grade, no step.
const line=walk.line,top=line.at(-1),joint=line.at(-2),L=Math.hypot(top[0]-joint[0],top[1]-joint[1]),dir=[(top[0]-joint[0])/L,(top[1]-joint[1])/L];
assert(L>16,'The tiled walk is one straight run');let maxGrade=0,samples=0;
for(const off of[-2.2,-1.1,0,1.1,2.2]){let prev=null;const path=[...line.slice(0,-1).map(p=>[...p]),[top[0]+dir[0]*3,top[1]+dir[1]*3]];
 for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let q=0;q<=l;q+=.1){const x=a[0]+(b[0]-a[0])*q/l-dir[1]*off,z=a[1]+(b[1]-a[1])*q/l+dir[0]*off;if(n.onMotorRoad(x,z)&&prev===null)continue;
  const h=support(x,z);if(h===null){assert(Math.abs(off)>2&&i<path.length-1&&ringDistance(x,z,yard.regions[0][0])<.6,'Unsupported gap at '+[x,z,off]);prev=null;continue;}
  if(prev&&Math.hypot(x-prev[0],z-prev[1])>.05){const g=Math.abs(h-prev[2])/Math.hypot(x-prev[0],z-prev[1]);maxGrade=Math.max(maxGrade,g);assert(g<.12,'Step at '+[x,z,g]);}prev=[x,z,h];samples++;}}}
// 2. Road mouth: forecourt and road meet at one height.
let mouth=0;for(const p of yard.regions[0][0])if(onRoad(...p)){mouth++;assert(Math.abs(yard.profile(...p)-n.surfaceHeight(...p)-.035)<.01,'Forecourt must meet S32 flush');}
// 3. The soil beside the paving meets it within a few centimetres.
const soil=createCorridorGround(c,t,n);let edge=0;for(const a of[walk,yard])for(const [p,q]of d.kerbs[a.id]){const l=Math.hypot(q[0]-p[0],q[1]-p[1]);for(const side of[-1,1]){const x=(p[0]+q[0])/2-(q[1]-p[1])/l*side*.1,z=(p[1]+q[1])/2+(q[0]-p[0])/l*side*.1,g=soil.heightAt(x,z);if(g===null)continue;edge++;assert(Math.abs(g-a.profile(x,z))<.12,'Kerb stands on the soil '+[x,z,g]);}}assert(edge>40);
// 4. Gauss planters and the retaining wall reach the sunken court; the forecourt counts as road, the walk as tiles.
const gauss=t.platformHeight(c.places.find(a=>a.osm===c.levelLink.to));assert(s.lower-gauss>3&&d.retaining.above>=.8);
const src=fs.readFileSync(new URL('../facilities/teaching-courtyard/renderer.js',import.meta.url),'utf8');assert(src.includes("p.source==='gauss'?gaussLevel-.3"),'Gauss planters stand on the court');
const ring=yard.regions[0][0],kind=(x,z)=>groundKindAt(x,z,support(x,z)+.08,c,t,n),mid=[(line[1][0]+joint[0])/2,(line[1][1]+joint[1])/2],yp=ringDistance(...mid,ring)===0?mid:line[Math.floor(line.length/2)];
assert.equal(kind(...yp),'road');assert.equal(kind((joint[0]+top[0])/2,(joint[1]+top[1])/2),'tile');
// 5. Lawns, shrubs and the tree leave the way in free.
for(const p of[...d.shrubs.map(([x,z,r])=>[x,z,r]),[...d.tree.center,d.tree.radius]]){const u=(p[0]-joint[0])*dir[0]+(p[1]-joint[1])*dir[1],v=Math.abs(-(p[0]-joint[0])*dir[1]+(p[1]-joint[1])*dir[0]);assert(u<-1||u>L+6||v-p[2]*.75>1.8,'Planting on the walk '+p);}
// 2026-12-24: the slatted band is one continuous Z, the terrace lies in the lawn, trees stand in planting and not on paving.
const on=(floor,x,z)=>c.courtyard.floorRegions[floor].some(([r,...h])=>ringDistance(x,z,r)===0&&!h.some(q=>ringDistance(x,z,q)===0));
const mids=d.slats.map(r=>[(r[0][0]+r[2][0])/2,(r[0][1]+r[2][1])/2]);assert(mids.every(([x,z])=>on('lower',x,z)&&!on('lowerLawn',x,z)),'Slats lie on the paving');
for(let i=1;i<mids.length;i++)assert(Math.hypot(mids[i][0]-mids[i-1][0],mids[i][1]-mids[i-1][1])<6,'The slatted band is continuous');
for(const [x,z]of d.terrace)assert(c.courtyard.floorRegions.lower.some(([r])=>ringDistance(x,z,r)<.05),'Terrace stays on the lower plaza');
assert(on('lowerLawn',...d.terrace[0].map((v,k)=>(v+d.terrace[2][k])/2)));
for(const t of d.trees)assert(t.top?c.courtyard.planters.some(p=>p.top===t.top&&ringDistance(...t.at,p.ring)===0):on('lowerLawn',...t.at),'Tree outside its bed '+t.at);
for(const r of d.lawnEdges)for(const p of r)assert(c.courtyard.floorRegions.lower.some(([o])=>ringDistance(...p,o)<.05),'Lawn stays on the lower plaza');
console.log('PASS: plaza south opening – straight walk, flush road mouth, no gaps',{maxGrade:+maxGrade.toFixed(4),samples,mouth,edge});
