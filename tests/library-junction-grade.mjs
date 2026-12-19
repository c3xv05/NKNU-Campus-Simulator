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
// The kerb corner from the fan-plaza bay into S13 (user 2026-12-18 follow-up: the bulging bend) is one long rounded
// crest: along the kerb, 1 m inside the road, the grade changes by at most 4.5 % per 3 m (formerly 8 %, rising then dropping).
const K=c.libraryJunction.eastCurb.slice(7),ks=[0];for(let i=1;i<K.length;i++)ks.push(ks.at(-1)+Math.hypot(K[i][0]-K[i-1][0],K[i][1]-K[i-1][1]));
const onKerb=s=>{let i=1;while(i<K.length-1&&ks[i]<s)i++;const t=(s-ks[i-1])/(ks[i]-ks[i-1]),[ax,az]=K[i-1],[bx,bz]=K[i],l=Math.hypot(bx-ax,bz-az);return[ax+(bx-ax)*t+(bz-az)/l,az+(bz-az)*t-(bx-ax)/l];};
const kerbChange=net=>{let prev=null,m=0;for(let s=0;s<=36;s+=3){const g=(net.surfaceHeight(...onKerb(s+3))-net.surfaceHeight(...onKerb(s)))/3;if(prev!==null)m=Math.max(m,Math.abs(g-prev));prev=g;}return m;};
const crestBefore=kerbChange(base),crestAfter=kerbChange(n);assert(crestBefore>.07&&crestAfter<=.045,`kerb crest ${crestBefore.toFixed(3)} -> ${crestAfter.toFixed(3)}`);
// North edge: the island-nose kerb from S05 to S13 (formerly a 53–55 % drop in its middle) falls evenly, 1 m inside
// the road no 3 m piece steeper than 36 %, and past the S05 sidewalk band no grade change above 5 % per 3 m.
const I=c.libraryJunction.islandCurb,is=[0];for(let i=1;i<I.length;i++)is.push(is.at(-1)+Math.hypot(I[i][0]-I[i-1][0],I[i][1]-I[i-1][1]));
const onIsland=s=>{let i=1;while(i<I.length-1&&is[i]<s)i++;const t=(s-is[i-1])/(is[i]-is[i-1]),[ax,az]=I[i-1],[bx,bz]=I[i],l=Math.hypot(bx-ax,bz-az);return[ax+(bx-ax)*t+(bz-az)/l,az+(bz-az)*t-(bx-ax)/l];};
const islandGrades=net=>{const g=[];for(let s=0;s+3<=is.at(-1);s+=3)g.push((net.surfaceHeight(...onIsland(s+3))-net.surfaceHeight(...onIsland(s)))/3);return g;};
const ig=islandGrades(n),igBase=islandGrades(base);assert(Math.min(...igBase)<-.5&&Math.min(...ig)>-.36,`island kerb steepest ${Math.min(...igBase).toFixed(2)} -> ${Math.min(...ig).toFixed(2)}`);
for(let i=7;i<ig.length;i++)assert(Math.abs(ig[i]-ig[i-1])<.05,`island kerb grade change ${(ig[i-1]*100).toFixed(0)} -> ${(ig[i]*100).toFixed(0)} %`);
// Unchanged: S05 centre line, the southwest junction core, the S04 arm / fan-plaza approach, far away.
for(const r of n.routes.filter(r=>r.osm===218881800))for(const p of r.points)if(Math.hypot(p.x+22.7,p.z+81.5)>6)assert(Math.abs(n.surfaceHeight(p.x,p.z)-base.surfaceHeight(p.x,p.z))<.005,`S05 moved at (${p.x},${p.z})`);
for(let a=0;a<6.3;a+=.5)for(const r of [0,6,12])assert.equal(n.surfaceHeight(34.4+Math.cos(a)*r,-136.6+Math.sin(a)*r),base.surfaceHeight(34.4+Math.cos(a)*r,-136.6+Math.sin(a)*r),'southwest core moved');
// (South of z -72 the kerb corner rounding reaches the S04/S05 node and the fan-plaza approach tip, which
// build-library-interior.py re-fits; the library B1 stays at 10.21, tests/library-interior.mjs.)
for(let z=-72;z<=-44;z+=2)for(let x=-24;x<=0;x+=2)assert(Math.abs(n.surfaceHeight(x,z)-base.surfaceHeight(x,z))<.005,`S04 arm / approach moved at (${x},${z})`);
for(const [x,z] of [[-60,-150],[40,-80],[-22,-40],[60,-150]])assert.equal(n.surfaceHeight(x,z),base.surfaceHeight(x,z));
// Continuous surface where it changed (no step, no gap): over 1 cm the height changes by less than 1 cm, or no more than
// before where the hillside beside the library was already that steep.
let jump=0,changed=0;const step=(net,x,z)=>{const h=net.surfaceHeight(x,z);return Math.max(Math.abs(h-net.surfaceHeight(x+.01,z)),Math.abs(h-net.surfaceHeight(x,z+.01)));};
for(let z=-140;z<=-70;z+=.5)for(let x=-45;x<=40;x+=.7){if(Math.abs(n.surfaceHeight(x,z)-base.surfaceHeight(x,z))<.001)continue;changed++;const j=step(n,x,z);jump=Math.max(jump,j);assert(j<Math.max(.01,step(base,x,z)+.002),`surface step ${j} at (${x},${z})`);}assert(changed>500,'changed area '+changed);
console.log('PASS: 圖資 Y junction grade',{s13:[lo,hi].map(v=>+v.toFixed(3)),steepest:[+before.toFixed(2),+after.toFixed(2)],kerbCrest:[+crestBefore.toFixed(3),+crestAfter.toFixed(3)],islandSteepest:[+Math.min(...igBase).toFixed(2),+Math.min(...ig).toFixed(2)],jump:+jump.toFixed(4)});
