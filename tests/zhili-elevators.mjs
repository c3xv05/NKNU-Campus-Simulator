import assert from 'node:assert/strict';import fs from 'node:fs';
import {createPlanSurface,ZHILI_OSM} from '../buildings/zhili/interior.js';
import {createElevators} from '../buildings/zhili/elevators.js';
// Zhili lifts (user 2026-12-23): four cars serving B1–8F, and one set of lift / stair core walls on every floor.
const d=JSON.parse(fs.readFileSync(new URL('../buildings/zhili/interior.json',import.meta.url))),labels=d.floors.map(f=>f.label);
const at=(f,x,y)=>f.walls.some(r=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]);
// Thickness of the wall crossed by a line through (x,y) along axis (0 = x, 1 = y).
const thick=(f,x,y,axis)=>{const s=.0125,p=axis?q=>at(f,x,q):q=>at(f,q,y),c=axis?y:x;let a=c,b=c;if(!p(c))return 0;while(p(a-s))a-=s;while(p(b+s))b+=s;return b-a;};
assert.deepEqual(d.elevators.map(e=>e.id),['南1','南2','北1','北2']);
for(const f of d.floors){
 for(const x of [48.2,49,50.2,51])assert(Math.abs(thick(f,x,23.72,1)-.16)<.04,`北側電梯／丙梯 wall ${f.label} x${x}: ${thick(f,x,23.72,1).toFixed(3)}`);
 for(const y of [47.5,49,50.5])assert(Math.abs(thick(f,39.5,y,0)-.125)<.03,`甲梯 wall ${f.label} y${y}: ${thick(f,39.5,y,0).toFixed(3)}`);
 for(const e of d.elevators){const s=e.shaft,o=e.opening;
  for(let u=.05;u<1;u+=.1)for(let v=.05;v<1;v+=.1)assert(!at(f,s[0]+(s[2]-s[0])*u,s[1]+(s[3]-s[1])*v),'shaft '+e.id+' clear on '+f.label);
  assert(!at(f,(o[0]+o[2])/2,(o[1]+o[3])/2),'landing door '+e.id+' '+f.label);assert(f.lintels.some(l=>(o[0]+o[2])/2>l[0]&&(o[0]+o[2])/2<l[2]&&(o[1]+o[3])/2>l[1]&&(o[1]+o[3])/2<l[3]),'header over '+e.id+' '+f.label);}
 assert(!f.doors.some(q=>q.name==='丙梯'&&q.drawing[0][0]>49),'stair break marks are not doors '+f.label);
}
// 乙梯 (user 2026-12-23): its north wall, the short walls beside the bay glass and the corridor corner stand on every floor, none thicker than drawn.
for(const f of d.floors){const b=f.label==='B1',fail=m=>`乙梯 ${m} ${f.label}`;
 for(let x=59.4;x<64;x+=.2)assert(Math.abs(thick(f,x,55.22,1)-.145)<.03,fail(`north wall x${x.toFixed(1)}: ${thick(f,x,55.22,1).toFixed(3)}`));
 for(let y=55.4;y<58.25;y+=.1)for(let x=61;x<65.5;x+=.25)assert(!at(f,x,y),fail(`hall is clear at ${x.toFixed(2)},${y.toFixed(1)}`));
 // flights start and turn where the drawings put them (first riser / half-landing edge), 26 cm goings
 const yi=f.stairs.find(s=>s.id==='乙梯');if(yi){const up=yi.treads.filter(t=>t.flight===0),first={B1:61.56,'1F':61.79}[f.label]??61.52;
  assert(Math.abs(up[0].rect[0]-first)<.02,fail('first riser '+up[0].rect[0]));assert(up.every(t=>Math.abs(t.rect[2]-t.rect[0]-.26)<.005),fail('going'));}
 if(b){for(let y=55.4;y<58.2;y+=.2)assert(at(f,65.75,y),fail('east wall'));continue;}
 for(const y of [55.4,55.55,55.7,57.92,58.05,58.2])assert(at(f,65.68,y),fail('wall beside the bay glass y'+y));
 for(const y of [57.7,57.9,58.1,58.25])assert(at(f,58.72,y),fail('corridor corner y'+y));
}
// Walk in, ride to every floor and walk out into a lobby joined to the stairs, for all four cars.
const surf=createPlanSurface({places:[{osm:ZHILI_OSM}],buildings:[],zhiliInterior:d},{platformHeight:()=>0,height:()=>0},ZHILI_OSM),L=surf.elevators,T=d.transform,W=(x,y)=>[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz];
const free=(p,fi,r=.3)=>{const y=surf.floors[fi].y+.08,w=W(...p),h=surf.supportAt(...w,y);return h!==null&&Math.abs(h-y)<.02&&!surf.blocked(...w,r,y);};
const path=(c,k)=>{const o=c.opening,s=c.shaft,x0=c.face==='x0',mid=x0?(o[1]+o[3])/2:(o[0]+o[2])/2,out=x0?o[0]-1:o[3]+1,inn=x0?(s[0]+s[2])/2:(s[1]+s[3])/2,q=out+(inn-out)*k;return x0?[q,mid]:[mid,q];};
const run=(p,fi,done)=>{let ride=null;for(let i=0;i<2000;i++){ride=L.update(.05,p,ride?ride.to:fi)??ride;if(done())return ride;}assert.fail('lift did not finish');};
for(const c of L.cars)for(let to=0;to<labels.length;to++){
 const from=c.floor===to?(to+4)%labels.length:c.floor;
 if(c.floor!==from){L.request(c,from);run(null,-1,()=>c.floor===from&&c.phase==='open');}
 if(c.phase!=='open'){run(null,-1,()=>c.phase==='idle');assert(!free(path(c,.5),from),'closed door blocks '+c.id);assert(free(path(c,0),from),'lobby in front of '+c.id+' '+labels[from]);L.request(c,from);run(path(c,0),from,()=>c.phase==='open');}
 for(let k=0;k<=1;k+=.05)assert(free(path(c,k),from),`walk into ${c.id} on ${labels[from]} k${k.toFixed(2)}`);
 assert(!surf.floors.some((_,q)=>q!==from&&free(path(c,.5),q)),'only the car\'s own floor is open');
 {const y=surf.floors[from].y+.08;assert(surf.blocked(...W(...path(c,.5)),.3,y,true),'no scooters in the lift');}
 const inside=path(c,1);L.request(c,to);const ride=run(inside,from,()=>c.floor===to&&c.phase==='open');assert(ride&&ride.car===c&&ride.from===from&&ride.to===to,'carried '+c.id);
 for(let k=1;k>=0;k-=.05)assert(free(path(c,k),to),`walk out of ${c.id} on ${labels[to]}`);
}
// The doors wait for a passenger in the doorway or one who has not chosen a floor, and a lobby call brings the bank's nearest car.
{const M=createElevators(d.elevators,labels),c=M.cars[2],step=(n,p,fi)=>{for(let i=0;i<n;i++)M.update(.05,p,fi);};
 M.request(c,1);step(40,null,-1);assert.equal(c.phase,'open');step(400,path(c,.55),1);assert.equal(c.phase,'open','doorway');step(400,path(c,1),1);assert.equal(c.phase,'open','undecided passenger');step(400,null,-1);assert.equal(c.phase,'idle');assert.equal(c.open,0);
 assert.equal(M.call('北側電梯',2),c);assert.equal(M.call('北側電梯',2),c);step(200,null,-1);assert.equal(c.floor,2);assert.equal(M.call('北側電梯',7).id,'北2');}
console.log('PASS: Zhili lifts ride B1–8F, closed doors block, core walls equal on every floor');
