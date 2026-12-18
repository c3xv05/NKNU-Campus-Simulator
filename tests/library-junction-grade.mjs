// 圖資大樓 Y junction grade (user 2026-12-18: S05/S13 junction uneven and too steep, facilities/library-junction):
// S13 falls at one even grade from the southwest junction core to the junction, the island-nose fold is gone, and
// S05, the southwest 4.68 m drop and the fan-plaza approach keep their heights.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain} from '../terrain.js';import {createRoadNetwork} from '../roads.js';import {motorPavementPlan} from '../data/motor-pavement-plan.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.courts,...c.water],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const make=o=>createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,...o});
const n=make({}),base=make({libraryJunctionGrade:false}),g=n.libraryGrade;assert(g,'library junction grade missing');
// S13 centre line: one even grade (formerly 17–25 % with a level stretch at the junction).
const grades=[];for(let s=28;s<=46;s+=2)grades.push((n.surfaceHeight(...g.pointAt(s))-n.surfaceHeight(...g.pointAt(s+2)))/-2);
const lo=Math.min(...grades),hi=Math.max(...grades);assert(hi-lo<.02&&hi<.22,`S13 not even: ${lo.toFixed(3)}..${hi.toFixed(3)}`);
for(let s=20;s<=84;s+=2)assert(n.surfaceHeight(...g.pointAt(s+2))>n.surfaceHeight(...g.pointAt(s))-.005,`S13 rises monotonically towards the junction at ${s}`);
// Junction asphalt: the island-nose fold (formerly up to ~59 %) is evened out.
const steepest=net=>{let m=0;for(let z=-112;z<=-80;z+=.5)for(let x=-34;x<=4;x+=.5){if(!net.onMotorRoad(x,z)||!net.onMotorRoad(x+.5,z)||!net.onMotorRoad(x,z+.5))continue;const h=net.surfaceHeight(x,z);m=Math.max(m,Math.hypot(net.surfaceHeight(x+.5,z)-h,net.surfaceHeight(x,z+.5)-h)/.5);}return m;};
const before=steepest(base),after=steepest(n);assert(before>.5&&after<.45,`junction steepest ${before.toFixed(2)} -> ${after.toFixed(2)}`);
// Unchanged: S05 centre line, the southwest junction core, the S04 arm / fan-plaza approach, far away.
for(const r of n.routes.filter(r=>r.osm===218881800))for(const p of r.points)assert(Math.abs(n.surfaceHeight(p.x,p.z)-base.surfaceHeight(p.x,p.z))<.005,`S05 moved at (${p.x},${p.z})`);
for(let a=0;a<6.3;a+=.5)for(const r of [0,6,12])assert.equal(n.surfaceHeight(34.4+Math.cos(a)*r,-136.6+Math.sin(a)*r),base.surfaceHeight(34.4+Math.cos(a)*r,-136.6+Math.sin(a)*r),'southwest core moved');
for(let z=-80;z<=-44;z+=2)for(let x=-24;x<=0;x+=2)assert(Math.abs(n.surfaceHeight(x,z)-base.surfaceHeight(x,z))<.005,`S04 arm / approach moved at (${x},${z})`);
for(const [x,z] of [[-60,-150],[40,-80],[-22,-40],[60,-150]])assert.equal(n.surfaceHeight(x,z),base.surfaceHeight(x,z));
// Continuous surface where it changed (no step, no gap): over 1 cm the height changes by less than 1 cm, or no more than
// before where the hillside beside the library was already that steep.
let jump=0,changed=0;const step=(net,x,z)=>{const h=net.surfaceHeight(x,z);return Math.max(Math.abs(h-net.surfaceHeight(x+.01,z)),Math.abs(h-net.surfaceHeight(x,z+.01)));};
for(let z=-140;z<=-70;z+=.5)for(let x=-45;x<=40;x+=.7){if(Math.abs(n.surfaceHeight(x,z)-base.surfaceHeight(x,z))<.001)continue;changed++;const j=step(n,x,z);jump=Math.max(jump,j);assert(j<Math.max(.01,step(base,x,z)+.002),`surface step ${j} at (${x},${z})`);}assert(changed>500,'changed area '+changed);
console.log('PASS: 圖資 Y junction grade',{s13:[lo,hi].map(v=>+v.toFixed(3)),steepest:[+before.toFixed(2),+after.toFixed(2)],jump:+jump.toFixed(4)});
