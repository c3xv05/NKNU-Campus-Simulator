// The gate circle (facilities/main-gate): one smooth paved area joined flush to 師大路 and 清心路.
import assert from 'node:assert/strict';import fs from 'node:fs';import{createRoadNetwork}from'../roads.js';import{createTerrain}from'../terrain.js';import{ringDistance}from'../terrain.js';import{gateBedRing,gatePlanting}from'../gate-bed.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.courts,...c.water],c);
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true});
assert.deepEqual(c.flowerbed.ring,gateBedRing(),'campus.flowerbed is out of date: run scripts/apply-main-gate-roads.mjs');
for(const ring of gatePlanting)for(const p of ring)assert.equal(ringDistance(...p,c.flowerbed.ring),0);
const ring=c.entranceApron.ring,at=(osm)=>n.routes.find(r=>r.osm===osm);
// No kerb corner sharper than 35° except at the two road mouths and the gate line.
const cut=(p)=>p[1]<443||p[0]>-215||p[1]>517;
for(let i=0;i<ring.length;i++){const a=ring[(i+ring.length-1)%ring.length],b=ring[i],d=ring[(i+1)%ring.length];if(cut(b))continue;const u=Math.atan2(b[1]-a[1],b[0]-a[0]),v=Math.atan2(d[1]-b[1],d[0]-b[0]),turn=Math.abs(Math.atan2(Math.sin(v-u),Math.cos(v-u)));assert(turn<.61,`kerb corner at ${b}`);}
// Both roads keep their width into the circle: the paving at the mouths is as wide as the road, without a notch.
for(const [osm,end] of [[399030880,'last'],[218881798,'first']]){const segs=n.segments.filter(s=>s.route.osm===osm).filter(s=>{const x=(s.a.x+s.b.x)/2,z=(s.a.z+s.b.z)/2;return osm===399030880?z>430&&z<446:x>-218&&x<-206;});assert(segs.length,end);
 for(const s of segs)for(const side of [-1,1]){const x=(s.a.x+s.b.x)/2-s.dz/s.length*(s.width/2-.3)*side,z=(s.a.z+s.b.z)/2+s.dx/s.length*(s.width/2-.3)*side;assert(n.onMotorRoad(x,z));assert(s.width>9,'road narrows at the gate circle');}}
assert(at(218881798)&&at(399030880));
// The circle itself is nearly level: no fold away from the lanes.
let steep=0;for(let z=474;z<515;z+=1)for(let x=-295;x<-244;x+=1)if([[0,0],[1,0],[0,1]].every(([a,b])=>n.onMotorRoad(x+a,z+b))){const h=n.surfaceHeight(x,z);steep=Math.max(steep,Math.hypot(n.surfaceHeight(x+1,z)-h,n.surfaceHeight(x,z+1)-h));}
assert(steep<.16,`gate circle slope ${steep}`);
console.log('PASS: gate circle kerb, road mouths and even paving',{steep:+steep.toFixed(3)});
