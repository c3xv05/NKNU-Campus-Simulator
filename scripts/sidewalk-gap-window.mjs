// Prints the REBUILD_WINDOW rings (JSON) covering every data/sidewalk-gaps.js band: carriageway edge to the former outer
// sidewalk edge (planter 3.6 m + sidewalk 3.6 m) plus a 1.5 m margin. Use with scripts/build-sidewalk-plan.py.
import fs from 'node:fs';import{createRoadNetwork}from'../roads.js';import{routeSections}from'../pavement.js';import{sidewalkGaps}from'../data/sidewalk-gaps.js';import{SIDEWALK_WIDTH}from'../sidewalk-layout.js';
const c=JSON.parse(fs.readFileSync('data/campus.json')),n=createRoadNetwork(c.roads,()=>0,JSON.parse(fs.readFileSync('data/road-tags.json')),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets});
const rings=[];
for(const g of sidewalkGaps){const route=n.routes.find(r=>r.osm===g.road);const nodes=routeSections(route).filter(p=>p.distance>=g.from-1&&p.distance<=g.to+1);
 const at=(p,o)=>[+(p.x+p.nx*g.side*o).toFixed(3),+(p.z+p.nz*g.side*o).toFixed(3)];
 const inner=nodes.map(p=>at(p,p.width/2-.3)),outer=nodes.map(p=>at(p,p.width/2+2*SIDEWALK_WIDTH+1.5)).reverse();
 rings.push([...inner,...outer]);}
process.stdout.write(JSON.stringify(rings));
