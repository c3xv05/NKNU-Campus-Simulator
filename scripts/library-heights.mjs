// Site heights for the 圖資大樓 build (scripts/build-library-interior.py): S04 sidewalk beside the fan plaza,
// raw ground at the pad anchor and the ground at the G/H stair tops. Prints JSON.
import fs from 'node:fs';import {createTerrain} from '../terrain.js';import {createRoadNetwork} from '../roads.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));const c=read('data/campus.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true});
const q=JSON.parse(process.argv[2]==='-'?fs.readFileSync(0,'utf8'):process.argv[2]),out={};   // '-': query on stdin (large batches)
for(const [k,[x,z]] of Object.entries(q.walk||{}))out[k]=+n.walkHeight(x,z,t.height(x,z)).toFixed(3);
for(const [k,[x,z]] of Object.entries(q.raw||{}))out[k]=+t.rawHeight(x,z).toFixed(3);
for(const [k,[x,z]] of Object.entries(q.terrain||{}))out[k]=+t.height(x,z).toFixed(3);
// Shared carriageway surface (roads.js surfaceHeight, junction fillets included): the NW driveway mouth meets it.
for(const [k,[x,z]] of Object.entries(q.road||{}))out[k]=+n.surfaceHeight(x,z).toFixed(3);
// Kerb-side tile top where the rendered sidewalk tiles (data/sidewalk-plan.js) adjoin the point (within 0.35 m),
// otherwise the walking height over the terrain as rendered: graded by the road network exactly as index.html does
// (edge pavement, obstacles, protected platforms), so the paved rim neither floats above nor sinks below the lawn.
// Runs last because grading mutates the terrain mesh used by the other queries.
if(q.sidewalk||q.ground){const {createSidewalkSurface}=await import('../sidewalk-surface.js');const {sidewalkPlan}=await import('../data/sidewalk-plan.js');const {motorPavementPlan}=await import('../data/motor-pavement-plan.js');const {ringDistance:distanceToRing}=await import('../terrain.js');
 const g=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:[...c.places,...c.buildings].filter(a=>a.height)});
 const prot=[...c.places.filter(a=>!a.height),...c.water,...c.courts].map(a=>{const xs=a.ring.map(p=>p[0]),zs=a.ring.map(p=>p[1]);return{west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs),contains:(x,z)=>distanceToRing(x,z,a.ring)===0};});
 g.gradeTerrain(t.mesh,prot);
 // ground queries see the terrain exactly as index.html renders it, which also runs the corridor and teaching grading
 if(q.ground){const {gradeCampusCorridors}=await import('../facilities/campus-corridors/surface.js');const {gradeTeachingAccess}=await import('../teaching-access-ground.js');gradeCampusCorridors(t,c,g);gradeTeachingAccess(t,c,g);}const sw=createSidewalkSurface(g,sidewalkPlan,(x,z)=>t.height(x,z));
 for(const [k,[x,z]] of Object.entries(q.sidewalk||{})){let best=null;for(const r of [0,.1,.2,.35])for(let i=0;i<16&&best===null;i++){const h=sw.heightAt(x+Math.cos(i*Math.PI/8)*r,z+Math.sin(i*Math.PI/8)*r);if(h!==null)best=h;}
  out[k]=+(best??t.height(x,z)).toFixed(3);}
 // [graded terrain height, 1 when a sidewalk tile or roadside planter covers the point, that surface's top]: the NW driveway's lawn side slopes end on the lawn
 // as rendered and stop short of the tiles.
 let rp=null;if(q.ground){const {createRoadsidePlanters}=await import('../facilities/roadside-planters/surface.js');rp=createRoadsidePlanters(c,g,{sidewalkAt:sw.heightAt});}
 for(const [k,[x,z]] of Object.entries(q.ground||{})){const h=sw.heightAt(x,z)??rp.heightAt(x,z);out[k]=[+t.height(x,z).toFixed(3),h===null?0:1,h===null?null:+h.toFixed(3)];}}
console.log(JSON.stringify(out));
