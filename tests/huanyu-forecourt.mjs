// Huanyu's S06 forecourt (user street-view photos 2026-12-24): flush with the sidewalk and the 2F terrace, watertight, closed all round, open where one walks.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain,ringDistance} from '../terrain.js';import {createRoadNetwork} from '../roads.js';import {createHuanyuSurface} from '../facilities/huanyu-platform/surface.js';
import {segmentDistance,nearRailing} from '../facilities/plaza-upper/railing.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],c),n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{pavedAreas:c.pavedAreas,apron:c.entranceApron,sharedGradeGrid:true});
const a=c.huanyuAccess,s=createHuanyuSurface(c,t,n),h=read('buildings/huanyu/interior.json'),T=h.transform,W=(x,y)=>[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz],inside=(x,z)=>ringDistance(x,z,a.ring)===0;
// Surface: no hole, no step, gentle; flush with the walkway (two-level-plaza.mjs) and with Huanyu's 2F.
let steepest=0;for(let x=-206;x<-180;x+=.2)for(let z=-207;z<-177;z+=.2){if(!inside(x,z))continue;const y=s.heightAt(x,z);assert(y!==null,`hole at ${x},${z}`);for(const [u,v]of [[.2,0],[0,.2]])if(inside(x+u,z+v))steepest=Math.max(steepest,Math.abs(s.heightAt(x+u,z+v)-y)/.2);}
assert(steepest<.12,'steepest '+steepest.toFixed(3));
for(let x=-22.5;x<-17;x+=.5)assert(Math.abs(s.heightAt(...W(x,-21.05))-s.level)<.001);
// Collision as in renderer.js: rails, planter wall, zigzag parapet and pillar.
const lines=[...a.rails.beam,...a.rails.pipe,a.zigzag.line],P=a.planter,hit=(x,z,r)=>nearRailing(lines,x,z,r)||Math.hypot(x-a.pillar.at[0],z-a.pillar.at[1])<a.pillar.size/2+r||ringDistance(x,z,P.bed)<r||P.wall.some((p,i)=>i&&segmentDistance(x,z,P.wall[i-1],p)<P.thickness/2+r);
const walk=a.bar.stations.map(q=>q.edge),r=.3,step=.25,start=W(-19.87,-32),seen=new Set(),queue=[start];let reachedWalk=0,reachedDoor=false,seat=false,bay=false,southGate=false;
while(queue.length){const [x,z]=queue.pop(),key=Math.round(x/step)+','+Math.round(z/step);if(seen.has(key))continue;seen.add(key);
 const lx=T.a*(x-T.tx)+T.b*(z-T.tz),ly=-T.b*(x-T.tx)+T.a*(z-T.tz);
 if(ly>-19.5){reachedDoor=true;continue;}
 if(hit(x,z,r))continue;
 if(!inside(x,z)&&ly<-21){const d=Math.min(...walk.slice(1).map((p,i)=>segmentDistance(x,z,walk[i],p)));if(d<1){reachedWalk++;continue;}assert(lx<-27.8&&ly<-43,'one can leave the forecourt at '+[x,z,lx,ly].map(v=>v.toFixed(2)));continue;}
 if(Math.hypot(x+201.2,z+187.8)<.4)seat=true;if(lx>-6.5&&ly>-33)bay=true;if(Math.hypot(x+199.9,z+181.3)<.4)southGate=true;
 for(const [u,v]of [[step,0],[-step,0],[0,step],[0,-step]])queue.push([x+u,z+v]);}
assert(reachedWalk>40&&reachedDoor&&seat&&bay&&southGate,JSON.stringify({reachedWalk,reachedDoor,seat,bay,southGate}));
for(const x of [-28.3,-11.5])assert(h.site.boxes.some(b=>b.block&&b.y[0]===7.2&&b.r[0]<x&&b.r[2]>x&&b.r[1]<=-21&&b.r[3]>=-18.2),'terrace end '+x+' blocks');
console.log('PASS: Huanyu forecourt flush, watertight, closed at every drop, seat / bay / bridge / south gate walkable',{steepest:+steepest.toFixed(3),cells:seen.size});
