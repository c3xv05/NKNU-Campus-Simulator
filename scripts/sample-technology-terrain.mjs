// Ground heights around 科技大樓 relative to its terrain pad, on a 1 m grid of the drawing frame -> buildings/technology/terrain.json.
// scripts/build-technology-interior.py uses them for retaining walls, the outdoor stair and the covered walkway. Rerun after terrain changes nearby.
import fs from 'node:fs';
import {createTerrain,ringDistance} from '../terrain.js';
import {createRoadNetwork} from '../roads.js';
import {motorPavementPlan} from '../data/motor-pavement-plan.js';
const at=p=>new URL('../'+p,import.meta.url),read=p=>JSON.parse(fs.readFileSync(at(p)));
const c=read('data/campus.json'),b=[...c.places,...c.buildings].find(q=>q.osm===381961846);
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const g=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:[...c.places,...c.buildings].filter(a=>a.height)});
g.gradeTerrain(t.mesh,[...c.places.filter(a=>!a.height),...c.water,...c.courts].map(a=>{const xs=a.ring.map(p=>p[0]),zs=a.ring.map(p=>p[1]);return{west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs),contains:(x,z)=>ringDistance(x,z,a.ring)===0};}));
const base=t.platformHeight(b),a=70*Math.PI/180,C=Math.cos(a),S=Math.sin(a),TX=-19.3-(C*39.53-S*36.93),TZ=-482-(S*39.53+C*36.93),x0=-6,y0=-6,nx=102,ny=130,h=[];
for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const x=x0+i,y=y0+j;h.push(+(t.height(C*x-S*y+TX,S*x+C*y+TZ)-base).toFixed(2));}
fs.writeFileSync(at('buildings/technology/terrain.json'),JSON.stringify({x0,y0,nx,ny,base:+base.toFixed(3),h}));console.log('technology terrain grid',nx,ny,'base',base.toFixed(3));
