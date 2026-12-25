// Ground heights around 科技大樓 relative to its 1F floor -> buildings/technology/terrain.json.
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
// Nodes of the 4 m terrain mesh, so that the builder follows the very triangles that are drawn.
const e=read('data/elevation.json'),T=read('buildings/technology/interior.json').transform,W=(x,y)=>[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz],q=[W(-20,-12),W(108,-12),W(108,136),W(-20,136)];
const base=t.platformHeight(b),S=4,c0=Math.floor((Math.min(...q.map(p=>p[0]))-e.west)/S),c1=Math.ceil((Math.max(...q.map(p=>p[0]))-e.west)/S),r0=Math.floor((Math.min(...q.map(p=>p[1]))-e.north)/S),r1=Math.ceil((Math.max(...q.map(p=>p[1]))-e.north)/S),h=[];
for(let r=r0;r<=r1;r++)for(let k=c0;k<=c1;k++)h.push(+(t.height(e.west+S*k,e.north+S*r)-base).toFixed(3));
fs.writeFileSync(at('buildings/technology/terrain.json'),JSON.stringify({x0:e.west+S*c0,z0:e.north+S*r0,step:S,nx:c1-c0+1,ny:r1-r0+1,base:+base.toFixed(3),h}));console.log('technology terrain nodes',c1-c0+1,r1-r0+1,'base',base.toFixed(3));
