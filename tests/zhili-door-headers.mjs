import assert from 'node:assert/strict';import fs from 'node:fs';
// Zhili third audit (2026-12-27): door headers and frames stay in their own wall, 205 has no hole, the corridor's west window sees daylight, no ceiling hangs outside the B1 hall doors.
const d=JSON.parse(fs.readFileSync(new URL('../buildings/zhili/interior.json',import.meta.url))),T=d.transform,F=l=>d.floors.find(f=>f.label===l);
const D=([x,z])=>[T.a*(x-T.tx)+T.b*(z-T.tz),-T.b*(x-T.tx)+T.a*(z-T.tz)],hit=(L,x,y)=>L.some(r=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]);
for(const f of d.floors){
 for(const q of f.doors)if(!q.manual)assert(Math.abs(q.frame[1])<.3,`${f.label} ${q.name}: frame ${q.frame[1]} m off its door line at ${q.drawing[0]}`);
 // A header wider than a door meets a wall at one end at least (jamb slivers and glass entrances with their own posts are ignored).
 for(const l of f.lintels){const h=l[2]-l[0]>l[3]-l[1],n=h?l[2]-l[0]:l[3]-l[1],t=h?l[3]-l[1]:l[2]-l[0];if(n<.6||t<.05||(f.doorPosts??[]).some(p=>p[0]<l[2]&&p[2]>l[0]&&p[1]<l[3]+.05&&p[3]>l[1]-.05))continue;const c=h?(l[1]+l[3])/2:(l[0]+l[2])/2;
  assert([l[h?0:1]-.11,l[h?2:3]+.11].some(e=>[-t/2-.05,-t/4,0,t/4,t/2+.05].some(s=>h?hit(f.walls,e,c+s):hit(f.walls,c+s,e))),`${f.label}: header hangs free at ${l}`);}
}
for(let y=59.75;y<63.6;y+=.05)assert(hit(F('2F').walls,48.97,y),'205 east wall closed at y'+y.toFixed(2));
assert(!F('8F').lintels.some(l=>l[0]>36&&l[2]<39.5&&l[1]>53.28&&l[3]<53.8),'甲梯 8F has one header');
for(const f of d.floors.slice(3)){assert(!hit(f.walls,16.55,56.5),'west recess open '+f.label);assert(f.sills.some(s=>s.top===1.1&&s.rect[0]<16.6&&s.rect[2]<16.7&&s.rect[1]<56&&s.rect[3]>57),'its low wall '+f.label);assert(f.windows.some(w=>Math.abs(w.a[0]-17.27)<.05&&Math.abs(w.a[1]-55.65)<.05),'corridor window '+f.label);}
const inTri=(p,[a,b,c])=>{const s=(u,v)=>(v[0]-u[0])*(p[1]-u[1])-(v[1]-u[1])*(p[0]-u[0]),x=s(a,b),y=s(b,c),z=s(c,a);return(x>=0&&y>=0&&z>=0)||(x<=0&&y<=0&&z<=0);},ceil=F('B1').ceilingTriangles.map(t=>t.map(D)),over=(x,y)=>ceil.some(t=>inTri([x,y],t));
for(const p of [[48.7,29],[40.5,47.95],[7.9,46.45],[45.6,10.7],[22,18],[47.5,23],[13.9,54.4],[9,57.2]])assert(!over(...p),'no hall ceiling over the driveway at '+p);
for(const p of [[51,29],[40.5,50],[44.2,54],[9,44]])assert(over(...p),'hall ceiling at '+p);
console.log('PASS: Zhili door headers in their walls, 205 wall, west recess, B1 hall ceilings');
