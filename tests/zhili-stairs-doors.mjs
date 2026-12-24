import assert from 'node:assert/strict';import fs from 'node:fs';
import {createPlanSurface,ZHILI_OSM} from '../buildings/zhili/interior.js';
// Zhili second drawing audit (2026-12-24): 丁梯 walls and window, drawn flights, headers as thick as their wall, 2F openings, dispensers, 803 tiers.
const d=JSON.parse(fs.readFileSync(new URL('../buildings/zhili/interior.json',import.meta.url))),F=l=>d.floors.find(f=>f.label===l);
const hit=(L,x,y)=>L.some(r=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]),at=(f,x,y)=>hit(f.walls,x,y);
const thick=(f,x,y,axis)=>{const s=.0125,p=axis?q=>at(f,x,q):q=>at(f,q,y),c=axis?y:x;let a=c,b=c;if(!p(c))return 0;while(p(a-s))a-=s;while(p(b+s))b+=s;return b-a;};
for(const f of d.floors){const b1=f.label==='B1',say=m=>`丁梯 ${m} ${f.label}`;
 for(const y of [5.2,6.5,8])assert(thick(f,b1?48.35:47.98,y,0)<(b1?.3:.2)&&at(f,b1?48.35:47.98,y),say('thin east wall y'+y));
 for(let x=45.1;x<47.8;x+=.3)for(let y=4.6;y<10.2;y+=.2)assert(!at(f,x,y),say(`hall clear at ${x.toFixed(1)},${y.toFixed(1)}`));
 assert.equal(f.windows.filter(w=>Math.abs(w.a[0]-48.04)<.01&&Math.abs(w.a[1]-9.8)<.01).length,b1?0:1,say('window'));
 // first riser and going as drawn
 for(const [id,up,base] of [['甲梯',50.67,50.35],['丙梯',48.97,49.27],['丁梯',8.75,8.47]]){const st=f.stairs.find(s=>s.id===id);if(!st)continue;
  const t=st.treads.filter(q=>q.flight===0)[0].rect,v=id==='丙梯'?[t[0],t[2]-t[0]]:[t[3],t[3]-t[1]];assert(Math.abs(v[0]-(b1?base:up))<.02&&Math.abs(v[1]-.26)<.005,id+' flight '+f.label+' '+v);}
 for(const l of f.lintels)assert(Math.min(l[2]-l[0],l[3]-l[1])<(['1F','2F'].includes(f.label)?.51:.36),'header no thicker than a wall '+f.label+' '+l);
 assert.equal(f.furniture.filter(q=>q.kind==='dispenser').length,b1||f.label==='5F'?0:2,'dispensers '+f.label);
}
for(const x of [9.2,11.5,14.5])assert(!at(F('1F'),x,46.41),'no partition inside the shop (user 2026-12-24)');
assert(F('7F').doors.some(q=>Math.abs(q.drawing[0][0]-53.3)<.1&&q.drawing[0][1]>49&&q.drawing[1][1]<50.1),'712 has a door frame');
assert.equal(F('2F').doors.filter(q=>q.drawing.every(p=>p[0]>21&&p[0]<22.5&&p[1]>55.5&&p[1]<57.5)).length,1,'one door from the corridor to the plaza walk');
// Walk it.
const surf=createPlanSurface({places:[{osm:ZHILI_OSM}],buildings:[],zhiliInterior:d},{platformHeight:()=>0,height:()=>0},ZHILI_OSM),T=d.transform,W=(x,y)=>[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz];
const walk=(pts,fi,label)=>{let y=surf.floors[fi].y+.08;for(let i=1;i<pts.length;i++){const[a,b]=[pts[i-1],pts[i]],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.1);
  for(let k=0;k<=n;k++){const p=[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],w=W(...p),h=surf.supportAt(...w,y);assert(h!==null&&Math.abs(h-y)<.3,`${label}: step at ${p.map(v=>v.toFixed(2))} ${h} from ${y}`);y=h;assert(!surf.blocked(...w,.3,y),`${label}: blocked at ${p.map(v=>v.toFixed(2))}`);}}return y;};
for(let i=0;i<8;i++){const top=surf.floors[i+1].y,b=i===0;
 const land={丁梯:b?[45.7,5.2,47.5]:[45.4,5.2,47.1],甲梯:[37.2,47.1,38.7]};
 for(const [id,start] of [['丁梯',b?9.9:10.2],['甲梯',b?52:52.3]]){const [x0,yl,x1]=land[id],flip=[[x0,x1],[x1,x0]].map(([a,c])=>[[a,start],[a,yl],[c,yl],[c,id==='丁梯'?9.3:51.6]]);
  const ok=flip.some(p=>{try{return Math.abs(walk(p,i,id)-top)<.12;}catch{return false;}});if(!ok)flip.forEach(p=>{try{console.log(walk(p,i,id),top)}catch(e){console.log(e.message)}});assert(ok,`${id} climbs ${d.floors[i].label}→${d.floors[i+1].label}`);}
 const xl=52.6,ys=[21.3,22.9],ok=[ys,[...ys].reverse()].some(([a,c])=>{try{return Math.abs(walk([[48.5,a],[xl,a],[xl,c],[48.4,c]],i,'丙梯')-top)<.12;}catch{return false;}});assert(ok,'丙梯 climbs '+d.floors[i].label);
}
for(let i=1;i<9;i++)walk([[46,9.95],[43.6,10.05]],i,'丁梯 door '+d.floors[i].label);walk([[45.6,9.8],[45.6,11.2]],0,'丁梯 door B1');
walk([[24.5,56.5],[20.5,56.5]],2,'2F corridor to the plaza walk');walk([[37.6,28],[37.6,29.7]],2,'陽台 to its opening');walk([[52,49.6],[54.3,49.6]],7,'712');
{const e=F('2F').exits.find(q=>q.rect[0][0]>36&&q.rect[0][2]<39);assert(e&&e.manual&&e.rect.every(r=>!F('2F').walls.some(w=>w[0]<r[2]-.02&&w[2]>r[0]+.02&&w[1]<r[3]&&w[3]>r[1])),'the 陽台 opens onto the roof garden');}   // glazed or open by the ground outside
const rise=walk([[27.5,58.4],[35.6,58.4]],8,'803 tiers')-surf.floors[8].y;assert(Math.abs(rise-.92)<.1,'803 tiers climb '+rise);
{const P=F('8F').pieces,seats=P.filter(q=>q.p==='theatre');assert(seats.length===117&&seats.every(q=>q.f==='x0'),'803: nine rows of 13 seats facing the platform');
 for(const q of seats){const y=surf.floors[8].y+(q.z||0),h=surf.supportAt(...W(q.at[0],q.at[1]),y+.08);assert(Math.abs(h-y-.08)<.02,'seat stands on its tier '+q.at);}
 for(const y of [58.4,65.45])walk([[27,y],[35.5,y]],8,'803 aisle y'+y);
 assert(Math.abs(walk([[26.2,60],[25.2,60],[25.2,60.4]],8,'803 platform')-surf.floors[8].y-.23)<.02,'platform');}
console.log('PASS: Zhili 丁梯, flights, headers, 2F openings and 803 tiers follow the sheets');
