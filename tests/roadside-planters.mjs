import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {createRoadNetwork} from '../roads.js';
import {motorPavementPlan} from '../data/motor-pavement-plan.js';
import {sidewalkPlan} from '../data/sidewalk-plan.js';
import {createSidewalkSurface} from '../sidewalk-surface.js';
import {routeSections} from '../pavement.js';
import {createLandscapeLayout} from '../landscape.js';
import {createRoadsidePlanters} from '../facilities/roadside-planters/surface.js';
import {roadsidePlanters,ROADSIDE_PLANTER_RISE,hasRoadsidePlanter,roadsideSetback} from '../facilities/roadside-planters/layout.js';
import {SIDEWALK_WIDTH,ROAD_SURFACE_LIFT} from '../sidewalk-layout.js';

const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const c=read('data/campus.json');
const lib=read('buildings/library/interior.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.courts,...c.water],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:[...c.places,...c.buildings].filter(a=>a.height)});
n.gradeTerrain(t.mesh);
const surface=createSidewalkSurface(n,sidewalkPlan,t.height);
const planters=createRoadsidePlanters(c,n,{excludeRings:lib.site?.cuts||[],sidewalkAt:surface.heightAt});

// 1. S02, S03, S04, S13 (both sides), S12 (south side -1), and S11 (north/court side -1, d=0..67) have roadside planters; S10 has no sidewalk.
assert.deepEqual(roadsidePlanters.map(p=>p.id),['S02','S03','S04','S13','S12','S11']);
assert(!hasRoadsidePlanter(293423731,-1)&&!hasRoadsidePlanter(293423731,1),'S10 has no sidewalk');
assert(hasRoadsidePlanter(218881799,-1,30)&&!hasRoadsidePlanter(218881799,-1,100)&&!hasRoadsidePlanter(218881799,1,30),'S11 only has roadside planter beside the basketball court');
assert(hasRoadsidePlanter(293423735,-1)&&!hasRoadsidePlanter(293423735,1),'S12 only has south-side sidewalk');
assert.deepEqual(roadsideSetback(399030880,-1,50,55),[SIDEWALK_WIDTH,SIDEWALK_WIDTH]);
assert.deepEqual(roadsideSetback(399030880,1,50,55),[0,0],'S02 west has no sidewalk (data/sidewalk-gaps.js)');
assert.deepEqual(roadsideSetback(218881800,1,50,55),[0,0],'S05 stays unshifted');

// 2. Cross-sections along each roadside-planter road: planter fills [0, 3.6 m], sidewalk sits at [3.6, 7.2 m].
const probes=[
 {id:'S02',osm:399030880,side:-1,d:120},
 {id:'S03',osm:399030881,side:-1,d:100},{id:'S03',osm:399030881,side:1,d:100},
 {id:'S04',osm:293423728,side:-1,d:90},{id:'S04',osm:293423728,side:1,d:90},
 {id:'S11',osm:218881799,side:-1,d:25},
 {id:'S12',osm:293423735,side:-1,d:90},
 {id:'S13',osm:399830914,side:-1,d:30},{id:'S13',osm:399830914,side:1,d:30},
];
for(const pr of probes){
 const r=n.routes.find(x=>x.osm===pr.osm),nodes=routeSections(r),a=nodes.find(s=>s.distance>=pr.d);
 const at=o=>[a.x+a.nx*pr.side*(a.width/2+o),a.z+a.nz*pr.side*(a.width/2+o)];
 const grass=planters.heightAt(...at(SIDEWALK_WIDTH/2));
 assert(grass!==null,`Expected planter grass on ${pr.id} side ${pr.side} @${pr.d}`);
 assert.equal(surface.heightAt(...at(SIDEWALK_WIDTH/2)),null,`Sidewalk must not sit in planter on ${pr.id}`);
 const walk=surface.heightAt(...at(SIDEWALK_WIDTH+SIDEWALK_WIDTH/2));
 assert(walk!==null,`Expected shifted sidewalk at 3.6..7.2 m on ${pr.id} side ${pr.side} @${pr.d}`);
 assert.equal(planters.heightAt(...at(SIDEWALK_WIDTH+SIDEWALK_WIDTH/2)),null,`No planter grass under shifted sidewalk on ${pr.id}`);
 assert(Math.abs(grass-(n.surfaceHeight(...at(SIDEWALK_WIDTH/2))+ROAD_SURFACE_LIFT+ROADSIDE_PLANTER_RISE))<1e-9);
 const seamGrass=planters.heightAt(...at(SIDEWALK_WIDTH-.15)),seamWalk=surface.heightAt(...at(SIDEWALK_WIDTH+.15));
 assert(seamGrass!==null&&seamWalk!==null&&seamWalk-seamGrass>.02&&seamWalk-seamGrass<.08,`Sidewalk curb shows 2-8 cm above grass at seam on ${pr.id}`);
 for(const o of [SIDEWALK_WIDTH-.05,SIDEWALK_WIDTH,SIDEWALK_WIDTH+.05]){
  const pt=at(o);assert(planters.heightAt(...pt)!==null||surface.heightAt(...pt)!==null,`Open seam gap at off=${o} on ${pr.id} side ${pr.side}`);
 }
 const outer=at(2*SIDEWALK_WIDTH+.3);
 assert(Math.abs(t.height(...outer)-walk)<2.5,`Continuous terrain beside shifted sidewalk on ${pr.id}`);
}

// 2b. User 2026-12-08: the S03/S02 west sidewalk stops at 映月湖 (data/sidewalk-gaps.js). North of the lake path it stays; south of
// it (S03 tail and all of S02 to the gate) there is neither sidewalk nor planter, and the terrain meets the road edge.
for(const [osm,d,present] of [[399030881,150,true],[399030881,195,true],[399030881,209.8,false],[399030880,5,false],[399030880,120,false],[399030880,280,false]]){
 const r=n.routes.find(x=>x.osm===osm),a=routeSections(r).find(s=>s.distance>=d);
 const at=o=>[a.x+a.nx*(a.width/2+o),a.z+a.nz*(a.width/2+o)];
 for(const o of [SIDEWALK_WIDTH/2,SIDEWALK_WIDTH*1.5]){
  const any=planters.heightAt(...at(o))!==null||surface.heightAt(...at(o))!==null;
  assert.equal(any,present,`${osm} west @${d} off ${o}: expected ${present?'sidewalk/planter':'none'}`);
 }
 if(!present)assert(planters.trees.every(tr=>Math.hypot(tr.x-at(1.95)[0],tr.z-at(1.95)[1])>3),`No planter tree on ${osm} west @${d}`);
}

// 3. Planter trees sit strictly inside planter grass, clear of asphalt, and provide trunk collision.
assert(planters.trees.length>=60,`Expected street trees in planters, got ${planters.trees.length}`);
for(const tr of planters.trees){
 assert(planters.heightAt(tr.x,tr.z)!==null,'Planter tree must stand inside a planter grass piece');
 assert(!n.onMotorRoad(tr.x,tr.z),'Planter tree must not stand on asphalt');
 assert.equal(surface.heightAt(tr.x,tr.z),null,'Planter tree must not stand on sidewalk tile');
 assert(planters.blocked(tr.x,tr.z,.3),'Planter tree trunk must collide');
}

// 4. Planter ONLY has grass, trees, and streetlights: no landscape weeds or flowers inside planters or shifted sidewalks.
const landscape=createLandscapeLayout(c,n,t.height);
for(const w of landscape.weeds)assert.equal(planters.heightAt(w.x,w.z),null,'No wild weeds inside roadside planters');
for(const f of landscape.flowers)assert.equal(planters.heightAt(f.x,f.z),null,'No flowers inside roadside planters');
for(const f of landscape.flowers){
 const h=surface.heightAt(f.x,f.z);
 assert.equal(h,null,'No flowers on shifted sidewalks');
}

// 5. Crosswalk cut-throughs connect road edge through planter to shifted sidewalk with no grass overlap.
assert(planters.passages.length>=9,'Expected crosswalk passages through roadside planters');
for(const p of planters.passages){
 assert.equal(planters.heightAt(...p.center),null,`No grass inside crosswalk passage ${p.id}`);
 assert(surface.heightAt(...p.center)!==null,`Expected walkable pavement in crosswalk passage ${p.id}`);
}

// 6. Basketball court underground garage driveway on S11 stays completely clear of planter grass, sidewalk tiles, and planter trees.
const entr=c.courtParking.entrance;
for(let i=1;i<entr.line.length;i++){
 const [ax,az]=entr.line[i-1],[bx,bz]=entr.line[i];
 for(let j=1;j<10;j++){
  const x=ax+(bx-ax)*j/10,z=az+(bz-az)*j/10;
  assert.equal(planters.heightAt(x,z),null,`Planter grass must not overlap garage driveway at (${x.toFixed(1)},${z.toFixed(1)})`);
  assert.equal(surface.heightAt(x,z),null,`Sidewalk must not overlap garage driveway at (${x.toFixed(1)},${z.toFixed(1)})`);
  assert(!planters.blocked(x,z,.8),`Planter trees must stay clear of garage driveway at (${x.toFixed(1)},${z.toFixed(1)})`);
 }
}

console.log('PASS: S02–S04, S11 (court), S12 (south), S13 sidewalks shifted outward by 3.6 m with grass/tree/lamp roadside planters and crosswalk cut-throughs',{
 pieces:planters.pieces.length,
 lips:planters.lips.length,
 trees:planters.trees.length,
 passages:planters.passages.length,
});
