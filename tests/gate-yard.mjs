// The asphalt yard between 清心路 and the long building 397467188 (user 2027-01-01): flush with the road, an even fall to the floor, no ground over the asphalt.
import fs from 'node:fs';import assert from 'node:assert/strict';import {createTerrain,ringDistance} from '../terrain.js';import {createRoadNetwork} from '../roads.js';import {motorPavementPlan} from '../data/motor-pavement-plan.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),all=[...c.places,...c.buildings],yard=c.junctionFillets.find(f=>f.id==='gate-east-yard'),b=all.find(a=>a.osm===397467188);
const make=fillets=>{const t=createTerrain(read('data/elevation.json'),[...all,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection}),n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:fillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:all.filter(a=>a.height)});n.gradeTerrain(t.mesh,[]);return{t,n};};
const {t,n}=make(c.junctionFillets),old=make(c.junctionFillets.filter(f=>f!==yard)),floor=t.platformHeight(b),h=(x,z)=>n.surfaceHeight(x,z);
const inPlan=(x,z)=>motorPavementPlan.regions.some(r=>ringDistance(x,z,r[0])===0&&!r.slice(1).some(k=>ringDistance(x,z,k)===0));
let steep=0,over=-1,count=0;
for(let z=479;z<510;z+=.5)for(let x=-204;x<-183;x+=.5){if(ringDistance(x,z,yard.ring))continue;count++;assert(n.onMotorRoad(x,z)&&inPlan(x,z),`no asphalt at ${x},${z}`);
 steep=Math.max(steep,Math.hypot(h(x+.5,z)-h(x-.5,z),h(x,z+.5)-h(x,z-.5)));over=Math.max(over,t.height(x,z)-h(x,z)-.035);}
assert(count>1200&&steep<.2,`slope ${steep}`);assert(over<0,`ground ${over} m over the asphalt`);
// Along the wall the yard meets the floor; 清心路 itself and the circle keep their heights.
for(const [x,z] of [[-190,495.2],[-194,500.5],[-198,505.6],[-199.5,509]])assert(Math.abs(h(x,z)-floor)<.2,`${h(x,z)-floor} m from the floor at ${x},${z}`);
for(const r of c.roads.filter(r=>[218881798,218881805,293423732,293423733,399030880].includes(r.osm)))for(const p of r.line)assert(Math.abs(h(...p)-old.n.surfaceHeight(...p))<.02,`${r.osm} moved at ${p}`);
// The lawn beside it has no step.
let step=0;for(let z=482;z<512;z+=1)for(let x=-214;x<-202;x+=1)step=Math.max(step,Math.abs(t.height(x+1,z)-t.height(x,z)),Math.abs(t.height(x,z+1)-t.height(x,z)));assert(step<.35,`lawn step ${step}`);
console.log('PASS: gate yard',{steep:+steep.toFixed(3),over:+over.toFixed(3),step:+step.toFixed(3)});
