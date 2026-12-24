// 燕窩 (user floor plans, 2026-12-24): walks real collision and support along the drawn routes of every storey and checks
// the data contract: storeys, room numbers, floor containment, lifts, entrances, terrace railings and the north bank.
import fs from 'node:fs';import assert from 'node:assert/strict';import {createTerrain} from '../terrain.js';import {createRoadNetwork} from '../roads.js';
import {createDormSurface,dormLabels,DORM_OSM} from '../buildings/swallow-dorm/interior.js';import {ringDistance} from '../planar.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),d=read('buildings/swallow-dorm/interior.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
c.dormInterior=d;const s=createDormSurface(c,t),base=s.base,L=Object.fromEntries(d.floors.map(f=>[f.label,f.level])),T=d.transform,K=.0727;
// Page-6 pixels -> world; blocks C, W, E as in scripts/build-swallow-dorm-interior.py; m=-1 mirrors to the right half.
const at=(bl,a,b,m=1)=>{const C=Math.cos(Math.PI/6);let[x,y]=bl==='C'?[a,311+b]:bl==='W'?[a,478+b]:bl==='E'?[305+a*C+b/2,622-a/2+b*C]:[a,b];if(m<0)x=1970-x;const u=(x-985)*K,v=(y-640)*K;return[T.a*u-T.b*v+T.tx,T.b*u+T.a*v+T.tz];};
let steps=0;const failures=[];
const route=(...a)=>{try{return walk(...a);}catch(e){failures.push(e.message);}};
function walk(name,h0,pts,end){let[x,z]=at(...pts[0]),h=s.supportAt(x,z,base+h0+.2);assert(h!==null&&Math.abs(h-base-h0)<.3,`${name}: no floor at the start (${h===null?h:(h-base).toFixed(2)})`);
 for(const[i,p]of pts.slice(1).entries()){const[X,Z]=at(...p),n=Math.max(1,Math.ceil(Math.hypot(X-x,Z-z)/.12)),x0=x,z0=z;for(let k=1;k<=n;k++){x=x0+(X-x0)*k/n;z=z0+(Z-z0)*k/n;steps++;
  assert(!s.blocked(x,z,.3,h),`${name}: blocked on leg ${i+1} (${k}/${n}) at height ${(h-base).toFixed(2)}`);const g=s.supportAt(x,z,h);assert(g!==null,`${name}: no floor on leg ${i+1} (${k}/${n})`);assert(Math.abs(g-h)<=.46,`${name}: step of ${(g-h).toFixed(2)} on leg ${i+1} (${k}/${n})`);h=g;}}
 if(end!==undefined)assert(Math.abs(h-base-end)<.12,`${name}: ends at ${(h-base).toFixed(2)}, expected ${end}`);return h;}
const blockedAt=(bl,a,b,m,y)=>s.blocked(...at(bl,a,b,m),.3,base+y);
// ---- storeys and room numbers
assert.deepEqual(d.floors.map(f=>f.label),['B1','1F','2F','3F','4F','5F','6F','7F']);
const labels=dormLabels(d),nums=new Set(labels.map(l=>l.n));for(let f=1;f<=6;f++)for(let n=1;n<=41;n++)assert(nums.has(f+String(n).padStart(2,'0')),`room ${f}${String(n).padStart(2,'0')}`);
for(let n=1;n<=14;n++)if(n!==7)assert(nums.has('7'+String(n).padStart(2,'0')),'room 7'+n);assert(!nums.has('707'),'707 is not drawn');
for(const l of labels)assert(s.supportAt(l.at[0],l.at[1],base+l.floor.level+.7)!==null,'label without a floor: '+l.floor.label+' '+l.n);
// ---- every bedroom can be entered from its corridor, on both halves
const E=[[-141,1],[-85,1],[-28.5,1]],ES=[-196,-138,-84.5,-28],W=[528,584,639],WS=[472,528,584,639];
for(const f of ['1F','2F','4F','6F'])for(const m of[1,-1]){const h=L[f],g=f==='1F';
 for(const[q]of E)route(`${f} end block north room ${q}/${m}`,h,[['E',q,112,m],['E',q,60,m]],h);
 for(const q of g?[-214,-121,-101,-7.5]:ES)route(`${f} end block south room ${q}/${m}`,h,[['E',q,112,m],['E',q,g?185:190,m]],h);
 for(const q of W)route(`${f} wing north room ${q}/${m}`,h,[['W',q,112,m],['W',q,50,m]],h);for(const q of WS)route(`${f} wing south room ${q}/${m}`,h,[['W',q,112,m],['W',q,170,m]],h);
 route(`${f} lounge ${m}`,h,[['W',695,112,m],['W',695,190,m]],h);
 // whole length: end stair – end block – lift lobby – wing – link – centre
 route(`${f} corridor ${m}`,h,[['E',-240,112,m],['E',0,112,m],['E',22,112,m],['P',415,690,m],['P',405,590,m],['P',695,590,m],['P',695,424,m],['P',975,424,m]],h);
 route(`${f} toilets and drying yard ${m}`,h,[['W',393.5,112,m],['W',393.5,60,m],['W',427,60,m],['W',427,10,m]],h);}
for(const f of ['2F','6F','7F'])for(const q of[804,860,916,1053.5,1109,1165.5])route(`${f} centre south ${q}`,L[f],[['C',q,112],['C',q,170]],L[f]);
for(const f of ['1F','3F','7F'])for(const q of[802.5,860,1057.5,1110,1166])route(`${f} centre north ${q}`,L[f],[['C',q,112],['C',q,50]],L[f]);
// ---- stairs of all three kinds, B1 up to the roof terraces
for(const m of[1,-1]){const up=(f,n)=>route(`wing stair ${f}-${n} ${m}`,L[f],[['W',375,112,m],['W',375,85,m],['W',375,20,m],['W',351,20,m],['W',351,85,m],['W',375,90,m],['W',375,112,m]],L[n]);
 for(const[f,n]of[['B1','1F'],['1F','2F'],['3F','4F'],['6F','7F']])up(f,n);
 for(const[f,n]of[...(m<0?[['B1','1F']]:[]),['1F','2F'],['5F','6F'],['6F','7F']])route(`end stair ${f}-${n} ${m}`,L[f],[['E',-268,m<0&&f==='B1'?118:112,m],['E',-268,182,m],['E',-240,182,m],['E',-240,112,m]],L[n]);
 route('wing roof '+m,L['7F'],[['W',375,112,m],['W',434.5,112,m],['W',434.5,150,m],['W',560,150,m],['W',560,60,m]],L['7F']+.6);
 route('end block roof '+m,L['7F'],[['E',-240,112,m],['E',-100,112,m],['E',-100,190,m],['E',-240,60,m],['E',-240,10,m]],L['7F']);}
for(const[f,n]of[['1F','2F'],['4F','5F'],['6F','7F']])route(`centre stair ${f}-${n}`,L[f],[['C',975,112],['C',975,76],['C',949,76],['C',945,65],['C',900,65],['C',900,22],['C',949,24],['C',949,70],['C',960,76],['C',975,76]],L[n]);
assert(blockedAt('C',936,65,1,L['7F']),'rail where no flight goes on above 7F');for(const m of[1,-1])assert(blockedAt('W',374,66.5,m,L['7F']),'rail at the 7F wing stair');
// ---- entrances: 男舍大門 to the north, 女舍大門 to the west, B1 to the court, garden terrace and spiral stairs
route('north door',L['1F'],[['C',977,112],['C',977,20],['C',977,-20]],L['1F']);route('west door',L['1F'],[['W',400,112],['W',320,112],['W',290,112]],L['1F']);
route('centre lobby to the terrace',L['1F'],[['C',985,112],['C',985,250],['P',985,585]],L['1F']);
for(const m of[1,-1]){route('wing corridor to the terrace '+m,L['1F'],[['W',695,108,m],['P',745,585.5,m],['P',800,580,m]],L['1F']);
 route('dining hall to the court '+m,0,[['P',405,590,m],['P',560,590,m],['P',700,614,m],['P',850,614,m],['P',900,735,m]],0);
 route('B1 exit under the lift lobby '+m,0,[['P',405,590,m],['P',408,700,m],['P',419,733,m]],0);
 route('K書中心 '+m,0,[['C',985,250],['C',985,114],['C',900,114,m],['C',800,150,m]],0);}
for(const m of[1,-1]){const cx=837,cy=727,pt=k=>{const a=(90+540/26*(k+.5)*-m)*Math.PI/180;return m>0?['P',cx+Math.cos(a)*1.02/K,cy+Math.sin(a)*1.02/K,1]:['P',cx-Math.cos(a)*1.02/K,cy+Math.sin(a)*1.02/K,-1];};
 route('spiral stair '+m,0,[['P',cx,cy+30,m],['P',cx,cy+24,m],...Array.from({length:26},(_,k)=>pt(k)),['P',cx,cy-22,m],['P',cx,cy-45,m]],L['1F']);}
assert.equal(failures.length,0,failures.length+' routes fail:\n'+failures.join('\n'));
// ---- nobody can walk off the terrace, a balcony or a roof
{let edge=0;const ring=d.groups.find(g=>g.key==='deck').walks[0].t,box=[Infinity,Infinity,-Infinity,-Infinity];for(let i=0;i<ring.length;i+=2){box[0]=Math.min(box[0],ring[i]);box[1]=Math.min(box[1],ring[i+1]);box[2]=Math.max(box[2],ring[i]);box[3]=Math.max(box[3],ring[i+1]);}
 for(const[f,area]of[['1F',box],['2F',null],['7F',null]]){const y=base+L[f]+(0),b=area||(()=>{const xs=d.outline.map(p=>p[0]),zs=d.outline.map(p=>p[1]);return[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];})(),step=.3,seen=new Set(),q=[];
  const start=f==='1F'?at('P',985,600):f==='2F'?at('C',975,112):at('C',975,112);const key=(i,j)=>i*10000+j;q.push([0,0,s.supportAt(...start,y+.2)]);seen.add(key(5000,5000));
  while(q.length){const[i,j,h]=q.pop();for(const[a,e]of[[1,0],[-1,0],[0,1],[0,-1]]){const I=i+a,J=j+e,k=key(I+5000,J+5000);if(seen.has(k))continue;const x=start[0]+I*step,z=start[1]+J*step;if(s.blocked(x,z,.3,h))continue;const g=s.supportAt(x,z,h);seen.add(k);edge++;
    if(g===null){assert(f==='1F',`${f}: walks off the building at ${x.toFixed(1)},${z.toFixed(1)}`);continue;}
    assert(g>h-1.2,`${f}: drop of ${(h-g).toFixed(1)} m at ${x.toFixed(1)},${z.toFixed(1)}`);if(Math.abs(g-h)<=.46&&Math.abs(g-y)<1.5)q.push([I,J,g]);}}}
 assert(edge>20000,'the walk reaches the whole storeys '+edge);}
// ---- floor containment: nothing on one storey pokes into the next one
for(const g of d.groups.filter(g=>['1F','typ','7F'].includes(g.key)))for(const p of g.prisms)if(p.i)assert(p.y1<=d.floorHeight-d.slab+.001&&p.y0>=-d.slab-.001||p.m==='tread'&&p.y1<=d.floorHeight+.001,`${g.key} ${p.m} ${p.y0}..${p.y1}`);
// ---- lifts: doors shut until called, then a ride in every bank
assert.deepEqual(s.liftSurfaces.map(b=>b.floors.length),[8,7,7]);
for(const b of s.liftSurfaces)for(const car of b.elevators.cars){const o=car.opening,mid=[(o[0]+o[2])/2,(o[1]+o[3])/2],front=b.frame.toWorld(o[0]-.6,mid[1]),centre=b.frame.toWorld((car.shaft[0]+car.shaft[2])/2,(car.shaft[1]+car.shaft[3])/2);
 for(const f of b.floors){assert(!s.blocked(...front,.3,f.y),`${car.id} ${f.label}: lobby side free`);assert(s.supportAt(...centre,f.y+.1)!==null,`${car.id} ${f.label}: car floor`);}
 const fi=2,f=b.floors[fi];car.floor=0;car.phase='idle';car.queue=[];car.open=0;assert(s.blocked(...b.frame.toWorld(...mid),.3,f.y),car.id+' closed door blocks');
 b.elevators.request(car,fi);for(let k=0;k<400&&!(car.floor===fi&&car.open===1);k++)b.elevators.update(.05);
 for(let k=0;k<=20;k++){const u=k/20,p=[front[0]+(centre[0]-front[0])*u,front[1]+(centre[1]-front[1])*u];assert(!s.blocked(...p,.3,f.y),`${car.id}: way into the open car (${u})`);}}
// ---- north bank: level with 1F at the walls, on the rendered terrain at its edge, clear of the roads
for(const ring of d.site.cuts)assert.equal(ring.length,3);
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,gradeObstacles:[...c.places,...c.buildings].filter(a=>a.height)});
const bank=d.groups.find(g=>g.key==='site').walks.filter(w=>w.k==='bank');assert(bank.length>=2,'bank on both sides of the north steps');
{const edges=new Map();for(const w of bank)for(let o=0;o<w.t.length;o+=6)for(let j=0;j<3;j++){const a=[w.t[o+2*j],w.t[o+2*j+1],w.yv[o/2+j]],k=(j+1)%3,b=[w.t[o+2*k],w.t[o+2*k+1],w.yv[o/2+k]],id=[a,b].map(p=>p[0]+','+p[1]).sort().join('|');edges.set(id,edges.has(id)?null:[a,b]);}
 let worst=0;for(const w of bank)for(let i=0;i<w.yv.length;i++)assert(!n.onMotorRoad(w.t[2*i],w.t[2*i+1]),'bank on a road');
 for(const e of edges.values())if(e)for(const p of e){if(ringDistance(p[0],p[1],d.outline)<2.6)continue;worst=Math.max(worst,p[2]);}assert(worst>4&&worst<9.5,'bank rises to the road '+worst);}
console.log(JSON.stringify({result:'PASS',base:+base.toFixed(2),rooms:labels.length,steps,prisms:d.groups.reduce((a,g)=>a+g.prisms.length*g.levels.length,0)}));
