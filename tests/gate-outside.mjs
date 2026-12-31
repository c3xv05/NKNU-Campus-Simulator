// 校區聯絡道 outside the main gate and the grove beside it (gate-outside.js, gate-grove.js, user 2026-12-31).
import assert from 'node:assert/strict';import fs from 'node:fs';import{createRoadNetwork}from'../roads.js';import{createTerrain}from'../terrain.js';import{createLandscapeLayout}from'../landscape.js';
import{createOutsideField,outsideAsphaltAt,outsideEdge,outsideTrees,outsideCut,outsideRoadEnd}from'../gate-outside.js';import{gateGroveAt}from'../gate-grove.js';import{coverAt}from'../landcover.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.courts,...c.water],c);
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true});n.gradeTerrain(t.mesh);
const field=createOutsideField(t.height);
// Joined to the forecourt: same kerbs, same height, no step along the road or across the end of the terrain data (z 580).
const row=c.entranceApron.ring.filter(p=>Math.abs(p[1]-544)<.01).map(p=>p[0]);assert(Math.abs(Math.min(...row)-.3-outsideEdge('sideWest',544))<.05&&Math.abs(Math.max(...row)+.3-outsideEdge('linkEast',544))<.05,'kerbs do not meet at z 544');
let joint=0;for(let x=-273.5;x<-253;x+=1)joint=Math.max(joint,Math.abs(field(x,545)-n.surfaceHeight(x,543.9)));assert(joint<.15,`step of ${joint} m at the forecourt`);
for(const [x0,x1,z] of [[-300,-236,580]])for(let x=x0;x<=x1;x+=2)assert(Math.abs(field(x,z+.01)-field(x,z-.01))<.02,`step at ${x},${z}`);
for(let z=546;z<=580;z+=2)for(const x of [-300,-236])assert(Math.abs(field(x,z)-t.height(x,z))<.12,`ground edge ${x},${z}: ${field(x,z)-t.height(x,z)}`);
let grade=0;for(const [w,e] of [['linkWest','linkEast'],['sideWest','sideEast']])for(let z=548;z<outsideRoadEnd-2;z+=2){const m=q=>(outsideEdge(w,q)+outsideEdge(e,q))/2;grade=Math.max(grade,Math.abs(field(m(z+2),z+2)-field(m(z),z))/2);
 if(z>570)assert(Math.abs(field(outsideEdge(w,z),z)-field(outsideEdge(e,z),z))<.05,'road tilts sideways');}
assert(grade<.17,`road grade ${grade}`);
// The heights are those of the road drawn by the drive page (same datum), so changing pages at the gate shows the same hill.
const d=read('routes/surface-n10/route.json').samples;for(let i=0;i<90&&d.z[i]+524.84<790;i++){const z=d.z[i]+524.84,x=d.x[i]-274.74;if(z<556)continue;assert(x>outsideEdge('linkWest',z)&&x<outsideEdge('linkEast',z),'centre line leaves the road');assert(Math.abs(field(outsideEdge('linkEast',z),z)+t.datum-d.y[i])<1,`height at z ${z}`);}
// Trees: none on the asphalt, none floating; the grove is wooded and the seeded sequence keeps its former cover there.
const trees=outsideTrees(t.height);assert(trees.length>300&&trees.length<900,trees.length);for(const p of trees){const median=p.z>592&&p.x>outsideEdge('medianWest',p.z)&&p.x<outsideEdge('medianEast',p.z);assert(median||!outsideAsphaltAt(p.x,p.z));assert.equal(p.y,field(p.x,p.z));}
const grove=createLandscapeLayout(c,n,t.height).trees.filter(p=>gateGroveAt(p.x,p.z));assert(grove.length>60);for(const p of grove){assert.equal(gateGroveAt(p.x,p.z),'forest');assert(!n.onMotorRoad(p.x,p.z));}
assert.equal(coverAt(-235,505),'forest');assert.equal(coverAt(-210,490),'lawn');assert.equal(coverAt(-235,505,true),'flowers');
for(const [x,z] of outsideCut)assert((x+460)%4===0&&(z+580)%4===0,'the cut must lie on terrain grid lines');
assert(!fs.readFileSync(new URL('../gate-model.js',import.meta.url),'utf8').includes("words('機車請右轉')"));
console.log('PASS: road, terrain and trees outside the gate',{joint:+joint.toFixed(3),grade:+grade.toFixed(3),trees:trees.length,grove:grove.length});
