// Site heights for the 圖資大樓 build (scripts/build-library-interior.py): S04 sidewalk beside the fan plaza,
// raw ground at the pad anchor and the ground at the G/H stair tops. Prints JSON.
import fs from 'node:fs';import {createTerrain} from '../terrain.js';import {createRoadNetwork} from '../roads.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));const c=read('data/campus.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true});
const q=JSON.parse(process.argv[2]),out={};
for(const [k,[x,z]] of Object.entries(q.walk||{}))out[k]=+n.walkHeight(x,z,t.height(x,z)).toFixed(3);
// Kerb-side tile top where the rendered sidewalk tiles (data/sidewalk-plan.js) adjoin the point (within 0.35 m),
// otherwise the ground walking height, so a paved rim meets the tiles flush without lifting off the lawn.
if(q.sidewalk){const {createSidewalkSurface}=await import('../sidewalk-surface.js');const {sidewalkPlan}=await import('../data/sidewalk-plan.js');const sw=createSidewalkSurface(n,sidewalkPlan,(x,z)=>t.height(x,z));
 for(const [k,[x,z]] of Object.entries(q.sidewalk)){let best=null;for(const r of [0,.1,.2,.35])for(let i=0;i<16&&best===null;i++){const h=sw.heightAt(x+Math.cos(i*Math.PI/8)*r,z+Math.sin(i*Math.PI/8)*r);if(h!==null)best=h;}
  out[k]=+(best??n.walkHeight(x,z,t.height(x,z))).toFixed(3);}}
for(const [k,[x,z]] of Object.entries(q.raw||{}))out[k]=+t.rawHeight(x,z).toFixed(3);
for(const [k,[x,z]] of Object.entries(q.terrain||{}))out[k]=+t.height(x,z).toFixed(3);
console.log(JSON.stringify(out));
