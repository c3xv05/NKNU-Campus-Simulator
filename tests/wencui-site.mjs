// 2026-12-12 使用者同意：文萃樓改用 BUILDX 實際輪廓、周邊依光達等高線修正、東北側瀝青停車場。
import assert from 'node:assert/strict';import fs from 'node:fs';import{createTerrain,ringDistance}from'../terrain.js';import{createRoadNetwork}from'../roads.js';import{wencuiHeight}from'../terrain-calibration.js';import{wencuiTerrain as W}from'../data/wencui-terrain.js';import{wencuiRing,wencuiLot,wencuiLotStalls}from'../data/wencui-site.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),g=read('data/elevation.json'),tags=read('data/road-tags.json'),b=read('buildings/wencui/building.json'),areas=[...c.places,...c.buildings,...c.courts,...c.water],opts={levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection},t=createTerrain(g,areas,opts),before=createTerrain(g,areas,{...opts,observationAdjustments:false});
assert.deepEqual(b.geometry.ring,wencuiRing,'building ring = BUILDX ring');const cb=c.places.find(a=>a.osm===381735221);assert.deepEqual(cb.ring,wencuiRing);
const sea=(x,z)=>t.height(x,z)+t.datum;
const pad=sea(-262,-75);assert(Math.abs(pad-140)<1.5,'Wencui pad near the 140 m contour: '+pad);
const nw=sea(-292,-100);assert(nw<135&&nw>126,'NW valley toward the 130 m contour: '+nw);assert(nw<before.height(-292,-100)+t.datum-3,'NW valley lowered');
/* before 2026-12-12 the S06 west ridge stood at about 163 m (-270,-100) and 161 m (-262,-125) */const north=sea(-262,-125),northBefore=161.4;assert(north<142&&sea(-270,-100)<140,'S06 west ridge removed north of Wencui: '+north);assert(Math.abs(sea(-240,-200)-140.1)<1.5,'ridge farther along S06 kept');
for(const line of W.keepRoads)for(const p of line.filter((_,i)=>i%5===0)){const h=10;assert.equal(wencuiHeight(p[0],p[1],h,t.datum),h,'road centre unchanged at '+p);}
for(const [x,z] of [[-200,-250],[-400,-60],[-250,60]])assert.equal(wencuiHeight(x,z,7,t.datum),7,'outside the region unchanged');
let lo=Infinity,hi=-Infinity;for(const s of wencuiLotStalls)for(const p of s.ring||s){const h=t.height(p[0],p[1]);lo=Math.min(lo,h);hi=Math.max(hi,h);}assert(hi-lo<.6,'lot nearly flat: '+(hi-lo));
const r=c.roads.find(r=>r.osm===399908546);let gap=Infinity;for(const p of r.line)gap=Math.min(gap,ringDistance(p[0],p[1],wencuiRing));assert(gap>2.5,'road 399908546 clears the building: '+gap);const end=r.line.at(-1);assert(ringDistance(end[0],end[1],wencuiRing)<6,'road reaches the south notch');
assert(!c.grassParking,'old stalls in front of Wencui stay removed');
console.log('PASS: Wencui BUILDX footprint, LiDAR terrain (pad, NW valley, ridge cut), untouched roads, flat lot and notch road',{pad,nw,north,northBefore,lotRange:hi-lo,roadGap:gap});
