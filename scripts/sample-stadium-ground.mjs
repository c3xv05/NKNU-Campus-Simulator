// Terrain mesh round the stadium exactly as index.html grades it, for scripts/build-stadium.py (which joins the edge of
// its site to these triangles): {west,north,step,columns,rows of the window,heights,field}. usage: node scripts/sample-stadium-ground.mjs
import fs from 'node:fs';import {createTerrain,ringDistance} from '../terrain.js';import {createRoadNetwork} from '../roads.js';
import {motorPavementPlan} from '../data/motor-pavement-plan.js';import {sidewalkPlan} from '../data/sidewalk-plan.js';
import {gradeCampusCorridors} from '../facilities/campus-corridors/surface.js';import {gradeTeachingAccess} from '../teaching-access-ground.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.courts,...c.water],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:[...c.places,...c.buildings].filter(a=>a.height)});
n.gradeTerrain(t.mesh,[...c.places.filter(a=>!a.height),...c.water,...c.courts].map(a=>{const xs=a.ring.map(p=>p[0]),zs=a.ring.map(p=>p[1]);return{west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs),contains:(x,z)=>ringDistance(x,z,a.ring)===0};}));
gradeCampusCorridors(t,c,n);gradeTeachingAccess(t,c,n);
const m=t.mesh,c0=Math.floor((10-m.west)/m.step),c1=Math.ceil((260-m.west)/m.step),r0=Math.floor((-460-m.north)/m.step),r1=Math.ceil((-150-m.north)/m.step),heights=[];
for(let r=r0;r<=r1;r++)for(let k=c0;k<=c1;k++)heights.push(m.heights[r*m.columns+k]);
console.log(JSON.stringify({west:m.west+c0*m.step,north:m.north+r0*m.step,step:m.step,columns:c1-c0+1,heights,field:t.platformHeight(c.places.find(p=>p.osm===444902482)),
 roads:motorPavementPlan.regions,walks:[...sidewalkPlan.regions,...sidewalkPlan.footprints.map(f=>[f]),...sidewalkPlan.roadsidePlanters.map(f=>[f])]}));
