// 清心路 from the gate circle eastward (user 2026-12-31): on the 5 m contours, up to 莘學路 and round the flower field; 師大路, the gate circle and the stretch beyond (50,157) unchanged.
import fs from 'node:fs';import assert from 'node:assert/strict';import {createTerrain,ringDistance} from '../terrain.js';import {createRoadNetwork} from '../roads.js';
import {motorPavementPlan} from '../data/motor-pavement-plan.js';import {qingxinSouthOffset as offset} from '../qingxin-grade.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),src=read('facilities/qingxin-south/contours.json'),all=[...c.places,...c.buildings];
const make=o=>{const t=createTerrain(read('data/elevation.json'),[...all,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection,...o}),n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:all.filter(a=>a.height),...o});
 n.gradeTerrain(t.mesh,[...c.places.filter(a=>!a.height),...c.water,...c.courts].map(a=>{const xs=a.ring.map(p=>p[0]),zs=a.ring.map(p=>p[1]);return{west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs),contains:(x,z)=>ringDistance(x,z,a.ring)===0};}));return{t,n};};
const now=make({}),old=make({qingxinSouthGrade:false}),shift=now.t.datum-src.gameMinusReal,at=(o,x,z)=>o.n.surfaceHeight(x,z);
const along=id=>{const L=c.roads.find(r=>r.osm===id).line,out=[];for(let i=1;i<L.length;i++){const [a,b]=[L[i-1],L[i]],l=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let s=0;s<l;s+=2)out.push([a[0]+(b[0]-a[0])*s/l,a[1]+(b[1]-a[1])*s/l]);}return out;};
for(const [x,z,h] of [[-221,476.4,85],[-141,459,80],[-111,424,80],[-59,352,85],[50,157,85]])assert(Math.abs(at(now,x,z)+shift-h)<.8,`${at(now,x,z)+shift} instead of ${h}`);
// The drop out of the circle was 28 %.
const steepest=o=>{const P=along(218881798).filter(p=>p[1]>160),n=5;let m=0;for(let i=n;i<P.length;i++){const d=Math.hypot(P[i][0]-P[i-n][0],P[i][1]-P[i-n][1]);if(d>3)m=Math.max(m,Math.abs(at(o,...P[i])-at(o,...P[i-n]))/d);}return m;},g=steepest(now);assert(g<.09,'steepest '+g);
for(const id of [399030880,399030881,218881805,293423732,293423733])for(const p of along(id))if(id===399030880||id===399030881||p[0]<-250)assert(Math.abs(at(now,...p)-at(old,...p))<.03,`${id} moved at ${p}`);
for(const p of along(218881798))if(p[1]<150)assert(Math.abs(at(now,...p)-at(old,...p))<.03,`清心路 moved at ${p}`);
// Both roads meet at one height; 莘學路 comes down evenly.
const X=along(218881794).filter(p=>p[1]>126);let xs=0;for(let i=3;i<X.length;i++)xs=Math.max(xs,Math.abs(at(now,...X[i])-at(now,...X[i-3]))/6);assert(xs<.16,'莘學路 '+xs);
// Every pad stays, and the two raised buildings neither sink into nor stand above the ground round them.
for(const a of all)assert.equal(now.t.platformHeight(a),old.t.platformHeight(a));
for(const [id,x,z] of [[397467188,-190,472.2],[397467189,-86,388]]){const b=all.find(a=>a.osm===id),d=now.t.platformHeight(b)-at(now,x,z);assert(Math.abs(d)<1.5,`${id} is ${d} m from the road level`);}
// 397467188 stands where the NLSC map and orthophoto show it (user 2026-12-31), its floor level with the ground round it.
{const b=all.find(a=>a.osm===397467188),P=now.t.platformHeight(b),R=b.ring;let area=0;R.forEach((p,i)=>{const q=R[(i+1)%R.length];area+=p[0]*q[1]-q[0]*p[1];});area=Math.abs(area)/2;assert(area>460&&area<505,'area '+area);assert(ringDistance(-189,506,R)===0&&ringDistance(-165,500,R)>8,'moved back east');
 R.forEach((p,i)=>{const q=R[(i+1)%R.length];for(const u of [0,.25,.5,.75]){const x=p[0]+(q[0]-p[0])*u,z=p[1]+(q[1]-p[1])*u,d=now.t.height(x,z)-P;assert(Math.abs(d)<.6,`ground ${d} m from the floor at ${x},${z}`);}});}
let jump=0;for(let z=100;z<590;z+=2)for(let x=-304;x<140;x+=2){const o=offset(x,z);jump=Math.max(jump,Math.abs(offset(x+.1,z)-o),Math.abs(offset(x,z+.1)-o));}assert(jump<.11,'field jump '+jump);
const pads=all.filter(a=>a.height),pts=Object.entries(src.contours).flatMap(([h,p])=>p.map(([x,z])=>[x,z,+h])).filter(([x,z])=>x>-225&&x<20&&z>180&&z<530&&(z<415||x<-95)&&!pads.some(a=>ringDistance(x,z,a.ring)<12));
const rms=o=>Math.sqrt(pts.reduce((s,[x,z,h])=>s+(o.t.height(x,z)+shift-h)**2,0)/pts.length),a=rms(now),b=rms(old);assert(pts.length>25&&a<2.2&&a<b*.5,`rms ${a}, before ${b}`);
console.log('PASS: 清心路 south on the real heights',{steepest:+g.toFixed(3),before:+steepest(old).toFixed(3),jump:+jump.toFixed(3),points:pts.length,rms:+a.toFixed(2),rmsBefore:+b.toFixed(2)});
