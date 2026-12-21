// 2026-12-12 使用者同意：文萃樓改用 BUILDX 實際輪廓、周邊依光達等高線修正、東北側瀝青停車場。
import assert from 'node:assert/strict';import fs from 'node:fs';import{createTerrain,ringDistance}from'../terrain.js';import{createRoadNetwork}from'../roads.js';import{wencuiHeight}from'../terrain-calibration.js';import{wencuiTerrain as W}from'../data/wencui-terrain.js';import{wencuiRing,wencuiLot,wencuiLotStalls,wencuiCanopy,wencuiLotTriangles}from'../data/wencui-site.js';import{gradeWencuiLot,lotSurface,lotGap,createWencuiStair}from'../facilities/wencui-site/surface.js';import{wencuiStair as S}from'../data/wencui-site.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),g=read('data/elevation.json'),tags=read('data/road-tags.json'),b=read('buildings/wencui/building.json'),areas=[...c.places,...c.buildings,...c.courts,...c.water],opts={levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection},t=createTerrain(g,areas,opts),before=createTerrain(g,areas,{...opts,observationAdjustments:false});
assert.deepEqual(b.geometry.ring,wencuiRing,'building ring = BUILDX ring');const cb=c.places.find(a=>a.osm===381735221);assert.deepEqual(cb.ring,wencuiRing);
const sea=(x,z)=>t.height(x,z)+t.datum;
/* 2026-12-19 user: Wencui stands higher than the LiDAR 140 m line suggested; the drop-off, lot and floor were raised 1 m together. */
const pad=sea(-262,-75);assert(pad>141.5&&pad<144,'Wencui pad above the 140 m contour: '+pad);
const nw=sea(-292,-100);assert(nw<135&&nw>126,'NW valley toward the 130 m contour: '+nw);assert(nw<before.height(-292,-100)+t.datum-3,'NW valley lowered');
/* before 2026-12-12 the S06 west ridge stood at about 163 m (-270,-100) and 161 m (-262,-125) */const north=sea(-262,-125),northBefore=161.4;assert(north<142&&sea(-270,-100)<140,'S06 west ridge removed north of Wencui: '+north);assert(Math.abs(sea(-240,-200)-140.1)<1.5,'ridge farther along S06 kept');
for(const line of W.keepRoads)for(const p of line.filter((_,i)=>i%5===0)){const h=10;assert.equal(wencuiHeight(p[0],p[1],h,t.datum),h,'road centre unchanged at '+p);}
for(const [x,z] of [[-200,-250],[-400,-60],[-250,60]])assert.equal(wencuiHeight(x,z,7,t.datum),7,'outside the region unchanged');
let lo=Infinity,hi=-Infinity;for(const s of wencuiLotStalls)for(const p of s.ring||s){const h=t.height(p[0],p[1]);lo=Math.min(lo,h);hi=Math.max(hi,h);}assert(hi-lo<.6,'lot nearly flat: '+(hi-lo));
const r=c.roads.find(r=>r.osm===399908546);let gap=Infinity;for(const p of r.line)gap=Math.min(gap,ringDistance(p[0],p[1],wencuiRing));assert(gap>2.5,'road 399908546 clears the building: '+gap);const end=r.line.at(-1);/* 2026-12-18 user: Wencui is a rectangle; the part toward the road is a roofed drop-off */assert.equal(wencuiRing.length,4,'rectangular footprint');assert.equal(ringDistance(end[0],end[1],wencuiCanopy),0,'road ends under the drop-off canopy');assert(c.walkObstacles.filter(o=>o.ring.every(p=>ringDistance(p[0],p[1],wencuiCanopy)<.5)).length===4,'two canopy columns block walking');
assert(!c.grassParking,'old stalls in front of Wencui stay removed');
/* 2026-12-18 user: the lot is reached by the drop-off road running on parallel to the building. After S06's grading the lot is
   pulled back to the level; its paved top is the level or the ground, never below the ground, and the lane starts on the road under the canopy. */
const n=createRoadNetwork(c.roads,t.rawHeight,tags,{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true});n.gradeTerrain(t.mesh,[]);gradeWencuiLot(t);
let topLo=Infinity,topHi=-Infinity;for(const tri of wencuiLotTriangles)for(const [x,z] of tri){const g=t.height(x,z),top=lotSurface(x,z,g,t.datum);assert(top>=g+.03);topLo=Math.min(topLo,top);topHi=Math.max(topHi,top);}
assert(topHi-topLo<.2,'lane and lot paved level: '+(topHi-topLo));assert(Math.abs(topLo-.035+t.datum-W.lotLevel)<.01);
const lane=r.line.at(-1);assert.equal(lotGap(lane[0],lane[1]),0,'the lane starts at the end of the drop-off road');assert(Math.abs(n.surfaceHeight(lane[0],lane[1])-(topLo-.035))<.15,'lane level with the drop-off road');
assert(Math.abs(t.platformHeight(cb)-(topLo-.035))<.2,'Wencui floor level with the lane');
/* 2026-12-19: the drive climbs evenly from S06 to the drop-off (data/wencui-drive-grade.js), no steeper than 8 %. */
{let prev=null;for(let i=0;i<r.line.length;i++){const[x,z]=r.line[i],h=n.surfaceHeight(x,z);if(prev){const run=Math.hypot(x-prev[0],z-prev[1]);if(run>.5)assert(Math.abs(h-prev[2])/run<.08,'drive grade at '+i);}prev=[x,z,h];}}
/* 2026-12-18 user: a stair runs from the entrance road down to S06 and lands about opposite 歸燕食巢's entrance.
   2026-12-19 user: as wide as the drop-off canopy, a rest landing halfway, low parapet walls on both sides. */
const st=createWencuiStair(t,n);st.grade();assert(st.n>=6&&st.rise>.12&&st.rise<.18,'stair risers '+st.n+' x '+st.rise);
assert(st.n1>=3&&st.n2>=3&&st.restEnd-st.restStart>=2.5,'two flights with a long rest landing between them');
/* 2026-12-19 user: the whole stair moves toward the road, its foot 4 m from S06. */assert(Math.abs(st.edgeAt(S.along)-st.flightEnd-4)<.05,'last riser 4 m from S06');assert(st.landingEnd>S.start+5,'top landing runs on from the drop-off road');
{const V=wencuiCanopy.map(([x,z])=>x*0.5598636128887157+z*-0.8285847783800969),cw=Math.max(...V)-Math.min(...V);assert(Math.abs(cw-S.width)<.15,'stair as wide as the canopy '+cw);}
assert.equal(st.walls.length,2,'parapets on both sides');for(const w of st.walls){const p=st.W(w.a,(st.restStart+st.restEnd)/2);assert(st.blocked(...p,.3,st.level(st.restStart)+.1),'parapet blocks');assert(!st.blocked(...st.W(S.along,(st.restStart+st.restEnd)/2),.3,st.level(st.restStart)+.1),'middle open');}assert(Math.abs(st.top-(topLo-.035))<.01,'stair starts at the drop-off level');
const sw=JSON.parse(fs.readFileSync(new URL('../buildings/swallow-restaurant/interior.json',import.meta.url))).transform,porch=[sw.a*0-sw.b*-17.7+sw.tx,sw.b*0+sw.a*-17.7+sw.tz];
const U=[0.5598636128887157,-0.8285847783800969],footP=st.W(S.along,S.foot),footRoad=n.nearest(...footP);
assert(footRoad?.segment.route.osm===293423729&&footRoad.d<=footRoad.width/2+.3,'the stair reaches S06');assert(Math.abs(st.bottom-n.surfaceHeight(...footP))<.05,'stair foot level with S06');
const road=n.nearest(...footP),across=n.nearest(...porch);assert(Math.abs((road.segment.distance+road.t*road.segment.length)-(across.segment.distance+across.t*across.segment.length))<7,'foot opposite the 歸燕 entrance');
/* The ground under the stair is cut out of the rendered terrain (index.html uses st.footprint); beside the stair it follows the
   stair's profile, so the parapets stand about their height above it and the top landing sits flush with the ground. */
const fp=st.footprint;assert.equal(fp.length,4,'stair ground cut');{const src=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');assert(src.includes('wencuiStair.footprint'),'index.html cuts the ground under the stair');}
let off=0;for(let b=S.start+1;b<st.flightEnd+3;b+=.5)for(const side of [-1,1]){const p=st.W(S.along+side*(S.width/2+.8),b);off=Math.max(off,Math.abs(t.height(...p)-st.profile(b)));}
assert(off<.5,'ground beside the stair follows it (4 m grid): '+off);
console.log('PASS: Wencui rectangle and drop-off canopy, lane and lot on one level, drive raised evenly, canopy-wide two-flight entrance stair with rest landing and parapets down to S06 opposite 歸燕, LiDAR terrain (pad, NW valley, ridge cut), untouched roads, flat lot and road under the drop-off canopy',{pad,nw,north,northBefore,lotRange:hi-lo,roadGap:gap});
