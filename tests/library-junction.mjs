// 圖資大樓 Y junction enlarged to the NLSC 2023 orthophoto kerbs (user 2026-12-04, facilities/library-junction):
// island nose and S04 east roadside bay are asphalt, white tiles follow the new kerbs, the fan-plaza approach meets
// the kerb-side tiles flush with no slit, and the visitor arrival stands on tiles.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {createRoadNetwork} from '../roads.js';
import {motorPavementPlan} from '../data/motor-pavement-plan.js';
import {sidewalkPlan} from '../data/sidewalk-plan.js';
import {createSidewalkSurface} from '../sidewalk-surface.js';
import {roadMarkings} from '../data/road-markings.js';

const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const c=read('data/campus.json'),cfg=read('facilities/library-junction/layout.json'),lib=read('buildings/library/interior.json'),libGeom=read('buildings/library/building.json').geometry;
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.courts,...c.water],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:[...c.places,...c.buildings].filter(a=>a.height)});
const surface=createSidewalkSurface(n,sidewalkPlan,t.height);

// Data contract: the measured kerbs are stored and the build added fillets + kerb-side tiles.
assert.deepEqual(c.libraryJunction.islandCurb,cfg.islandCurb);
assert(c.junctionFillets.some(f=>f.id.startsWith('library-y-')),'library junction asphalt fillets');
assert(c.pedestrianAreas.some(a=>a.id.startsWith('library-y-walk-')),'kerb-side tiles along the new kerbs');

// Island nose: formerly a V apex at z≈-93; the orthophoto kerb is ≈11 m further north.
for(const [x,z] of [[-25,-102.5],[-20,-102.5],[-15,-104],[-10,-106.5],[-30,-103.5]])assert(n.onMotorRoad(x,z),`junction asphalt at (${x},${z})`);
for(const [x,z] of [[-20,-106],[-25,-106.2],[-10,-110.5]]){assert(!n.onMotorRoad(x,z),`island kerb tiles, not asphalt, at (${x},${z})`);assert(surface.heightAt(x,z)!==null,`tiles behind the island kerb at (${x},${z})`);}
// S04 east roadside bay in front of the fan plaza (kerb ≈ -15 at z -50 … -12.9 at z -70) and the fan-corner sweep.
for(const [x,z] of [[-16,-55],[-14,-68],[-12.3,-74],[-11.5,-78],[-9,-85]])assert(n.onMotorRoad(x,z),`roadside bay asphalt at (${x},${z})`);
assert(!n.onMotorRoad(-13.5,-60),'kerb at the fan plaza, not road');
// The west carriageway edge and the S05 / S13 centre lines are unchanged.
const roads=Object.fromEntries(c.roads.map(r=>[r.osm,r]));for(const id of cfg.roads)assert.equal(roads[id].width,10.5);

// Tiles never sink below the asphalt (kerb ramps slope down to it, edges sample both sides); heights are continuous across the new kerb (15 cm tile rise, no step or gap).
for(let z=-104;z<=-40;z+=.5)for(let x=-42;x<=4;x+=.5){const tile=surface.heightAt(x,z);if(tile===null)continue;if(!n.onMotorRoad(x,z))continue;const d=tile-n.surfaceHeight(x,z);assert(d>-.02&&d<.24,`tile ${d.toFixed(3)} vs asphalt at (${x},${z})`);}
for(const [x,z,nx,nz] of [[-15.4,-55,1,0],[-12.9,-70,1,0],[-20,-104.2,0,-1]]){let edge=null;for(let s=0;s<4;s+=.02)if(!n.onMotorRoad(x+nx*s,z+nz*s)){edge=s;break;}assert(edge!==null,'kerb found');
 const road=n.surfaceHeight(x+nx*(edge-.05),z+nz*(edge-.05)),tile=surface.heightAt(x+nx*(edge+.15),z+nz*(edge+.15));assert(tile!==null,`tiles start at the kerb near (${x},${z})`);assert(Math.abs(tile-road-.185)<.05,`kerb rise ${(tile-road).toFixed(3)} near (${x},${z})`);}

// Fan-plaza approach rim meets the kerb-side tiles flush (formerly 0.15–0.9 m lower with a see-through slit).
const ap=lib.walks.find(w=>w.k==='approach');let checked=0;
for(let i=0;i<ap.yv.length;i++){const x=ap.t[2*i],z=ap.t[2*i+1];let tile=null;for(const r of [.08,.15,.25])for(let k=0;k<16&&tile===null;k++)tile=surface.heightAt(x+Math.cos(k*Math.PI/8)*r,z+Math.sin(k*Math.PI/8)*r);
 if(tile===null)continue;checked++;assert(Math.abs(lib.base+ap.yv[i]-tile)<.04,`approach rim ${(lib.base+ap.yv[i]).toFixed(3)} vs tiles ${tile.toFixed(3)} at (${x.toFixed(2)},${z.toFixed(2)})`);}
assert(checked>20,`approach rim vertices beside tiles: ${checked}`);
// No slit: scanning east from the S04 kerb towards the plaza, tiles hand over to the approach paving without a gap.
const inApproach=(x,z)=>{for(let i=0;i<ap.t.length;i+=6){const [ax,az,bx,bz,cx,cz]=ap.t.slice(i,i+6),d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz),l1=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d,l2=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d;if(l1>=-1e-6&&l2>=-1e-6&&l1+l2<=1+1e-6)return true;}return false;};
let probes=0;for(let z=-74;z<=-48;z+=.5){let miss=0,reached=false;for(let x=-17;x<=-8;x+=.01){if(inApproach(x,z)){reached=true;break;}if(surface.heightAt(x,z)!==null||n.onMotorRoad(x,z))miss=0;else assert(++miss<=2,`open slit before the fan plaza at (${x.toFixed(2)},${z})`);}assert(reached,`approach reached at z ${z}`);probes++;}

// Visitor arrival stands on kerb-side tiles beside the fan plaza, not on the bay asphalt.
const [ax,az]=libGeom.arrival;assert(!n.onMotorRoad(ax,az),'arrival not on asphalt');assert(surface.heightAt(ax,az)!==null,'arrival on tiles');

// Markings: the S04 crossing band reaches the bay kerb with a kerb ramp; the S13 zebra sits where the orthophoto shows it.
const band=roadMarkings.crosswalks.find(cw=>cw.id==='s03-library-fan');assert.deepEqual(band.span,[-10.55,5.25]);
const ramps=Object.fromEntries(sidewalkPlan.curbRamps.map(r=>[r.id,r.origin]));
assert(Math.hypot(ramps['s03-library-fan-l'][0]+11.3,ramps['s03-library-fan-l'][1]+75.6)<.6,'east kerb ramp of the S04 band at the bay kerb');
const ne=[ramps['xingyue-library-ne-l'],ramps['xingyue-library-ne-r']],mid=[(ne[0][0]+ne[1][0])/2,(ne[0][1]+ne[1][1])/2];assert(Math.hypot(mid[0]-4.2,mid[1]+111.2)<1.2,`S13 zebra centre ${mid.map(v=>v.toFixed(1))}`);
assert(roadMarkings.stopLines.some(s=>s.id==='xingyue-library-mouth'),'S13 mouth stop line');

// Library pavers (user 2026-12-04): only the frontage in front of the library uses the fan-plaza pavers.
const front=c.libraryJunction.frontPaving;assert(front&&front.length>=3,'frontPaving polygon');
const inRing=(x,z,r)=>{let k=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,zi]=r[i],[xj,zj]=r[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)k=!k;}return k;};
assert(inRing(ax,az,front),'arrival on the library pavers');for(const [x,z] of [[-25,-60],[-20,-106],[-30,-95]])assert(!inRing(x,z,front),`pavers only in front of the library, not at (${x},${z})`);
// Rounded kerbs (user 2026-12-04): no hairline grass slits in the new asphalt east of S04's west kerb.
for(let z=-100;z<=-36;z+=.25)for(let x=-24;x<=2;x+=.25){if(n.onMotorRoad(x,z)||surface.heightAt(x,z)!==null)continue;const on=(dx,dz)=>n.onMotorRoad(x+dx,z+dz);assert(!((on(.15,0)&&on(-.15,0))||(on(0,.15)&&on(0,-.15))),`slit in the junction asphalt at (${x},${z})`);}
console.log(JSON.stringify({result:'PASS',fillets:c.junctionFillets.filter(f=>f.id.startsWith('library-y-')).length,approachRimChecked:checked,slitProbes:probes}));
