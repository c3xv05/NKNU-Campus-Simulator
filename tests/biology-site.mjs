// Bio A/B hillside + S01 retaining wall (facilities/biology-site, user 2026-12-04):
// no foundation below 1F shows, the wall tapers to zero at both ends, the exact strips stay out of the
// buildings and the terrace, and the strip surface meets the graded mesh without a step.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {createRoadNetwork} from '../roads.js';
import {gradeCampusCorridors} from '../facilities/campus-corridors/surface.js';
import {gradeTeachingAccess} from '../teaching-access-ground.js';
import {createBiologySite} from '../facilities/biology-site/surface.js';
import {ringDistance} from '../planar.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const c=read('data/campus.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.courts,...c.water],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,gradeObstacles:[...c.places,...c.buildings].filter(a=>a.height)});
const prot=[...c.places.filter(a=>!a.height),...c.water,...c.courts].map(area=>{const xs=area.ring.map(p=>p[0]),zs=area.ring.map(p=>p[1]);return{west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs),contains:(x,z)=>ringDistance(x,z,area.ring)===0};});
n.gradeTerrain(t.mesh,prot);gradeCampusCorridors(t,c,n);gradeTeachingAccess(t,c,n);
const site=createBiologySite(c,n,t),base=site.base;

assert.ok(site.walls.length>=2,'one wall run in front of each Bio building');
for(const w of site.walls){const hs=w.map(s=>s.height);
 assert.ok(hs[0]<.1&&hs.at(-1)<.1,'wall tapers to ~0 at both ends ('+hs[0].toFixed(2)+'/'+hs.at(-1).toFixed(2)+')');
 assert.ok(Math.max(...hs)<8,'wall height stays below 8 m');
 for(let i=1;i<w.length;i++)assert.ok(Math.abs(w[i].top-w[i-1].top)<.6,'wall top has no abrupt step');}

// Foundation: ground just outside the 1F shell is at least near the 1F floor.
for(const b of ['bio-a','bio-b']){const I=read(`buildings/${b}/interior.json`),T=I.transform,W=(x,y)=>[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz],out=I.floors[0].outline.map(p=>W(...p));
 let low=Infinity;for(let i=0;i<out.length;i++){const p=out[i],q=out[(i+1)%out.length],L=Math.hypot(q[0]-p[0],q[1]-p[1]);for(let d=.25;d<L;d+=.5){const x=p[0]+(q[0]-p[0])*d/L,z=p[1]+(q[1]-p[1])*d/L,nx=(q[1]-p[1])/L,nz=-(q[0]-p[0])/L;
  for(const sg of [1,-1]){const X=x+nx*.3*sg,Z=z+nz*.3*sg;if(ringDistance(X,Z,out)===0)continue;if(ringDistance(X,Z,c.bioConnection.stairs.ring)===0)continue;low=Math.min(low,t.height(X,Z)-base);}}}
 assert.ok(low>=-.15,`${b}: ground beside the 1F shell is ${low.toFixed(2)} m below 1F`);}

// Strips: outside buildings and terrace; upper strip meets the mesh at its far edge.
const rings=[...c.buildings.filter(a=>[444867696,444867695].includes(a.osm)).map(a=>a.ring),c.bioConnection.stairs.ring];
for(const s of site.surfaces)for(const {p} of s.tris){const cx=(p[0][0]+p[1][0]+p[2][0])/3,cz=(p[0][2]+p[1][2]+p[2][2])/3;
 for(const r of rings)assert.ok(ringDistance(cx,cz,r)>0,s.id+' triangle inside a Bio ring or the terrace');}
let worst=0;for(const w of site.walls)for(const st of w){if(st.height<.05)continue;const [x,z]=site.point(st.s,site.offset+site.config.strip-.02),h=site.heightAt(x,z);if(h===null)continue;worst=Math.max(worst,Math.abs(h-t.height(x,z)));}
assert.ok(worst<.05,'upper strip meets the graded hillside (seam '+worst.toFixed(3)+' m)');
console.log('biology-site ok: walls',site.walls.map(w=>Math.max(...w.map(s=>s.height)).toFixed(2)).join('/'),'m, seam',worst.toFixed(3));
