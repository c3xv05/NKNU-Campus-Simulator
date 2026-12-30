// Detailed furniture of 寰宇 and 高斯 (user 2026-12-30: 「把寰宇和高斯的家具升級成致理那種細緻版」, scripts/furnish_pieces.py):
// every piece has a model, stands in its own room, not in a wall, a door, a stair or another piece, in front of no window, and stays inside its storey.
import fs from 'node:fs';import assert from 'node:assert/strict';
import{FURNITURE_PIECES}from'../buildings/zhili/furniture.js';
const MOUNTED=new Set(['board','whiteboard','bulletin','screen','roller','projector','clock','patch','curtain','toolboard']),TALL={instrument:1.35,labbench:1.4,desk:1.2,labwall:1.25,labsink:1.2,projector:.45};
const hit=(a,b,e=.02)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>e&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>e;
let n=0;
for(const key of['huanyu','gauss']){const d=JSON.parse(fs.readFileSync(new URL(`../buildings/${key}/interior.json`,import.meta.url))),T=d.transform;
 const D=p=>[T.a*(p[0]-T.tx)+T.b*(p[1]-T.tz),-T.b*(p[0]-T.tx)+T.a*(p[1]-T.tz)];
 for(const f of d.floors){const P=f.pieces,at=`${key} ${f.label} `;if(f.label==='RF'||(key==='huanyu'&&f.label==='B1')){assert.equal(P.length,0);continue;}
  assert(P.length>=200,at+'furnished');const solid=[];
  const top=f.ceilingHeight??d.floorHeight-d.slab-.1;
  for(const q of P){n++;const what=`${at}${q.room} ${q.p} at ${q.at}`,[w,h]=q.f[0]==='y'?[q.w,q.d]:[q.d,q.w],g=(q.a||0)*Math.PI/180,W=w/2*Math.abs(Math.cos(g))+h/2*Math.abs(Math.sin(g)),H=w/2*Math.abs(Math.sin(g))+h/2*Math.abs(Math.cos(g)),r=[q.at[0]-W,q.at[1]-H,q.at[0]+W,q.at[1]+H],z=q.z||0,hall=q.room.startsWith('101 視');
   assert(FURNITURE_PIECES.includes(q.p),'no model: '+what);assert(z>=(hall?-1.61:0)&&z+Math.max(TALL[q.p]||0,q.h)<=top+.011,'leaves its storey: '+what);
   assert(!f.walls.some(o=>o[4]===undefined&&hit(r,o)),'stands in a wall: '+what);
   if(MOUNTED.has(q.p)){if(['board','whiteboard','bulletin'].includes(q.p))assert(!f.sills.some(s=>!s.low&&hit([r[0]-.2,r[1]-.2,r[2]+.2,r[3]+.2],s.rect,q.w/3)),'hangs over a window: '+what);continue;}
   assert(f.furnitureBlocks.some(o=>o.every((v,i)=>Math.abs(v-r[i])<.01)),'can be walked through: '+what);
   assert(!f.stairs.some(s=>!s.tiers&&hit(r,s.rect)),'stands on a stair: '+what);
   if(!q.a)for(const o of solid)assert(!hit(r,o.r,.03),'stands in another piece: '+what+' / '+o.what);solid.push({r,what,room:q.room});
   if(q.h>1.2&&!hall)for(const s of f.sills)if(!s.low)assert(!hit([r[0]-.12,r[1]-.12,r[2]+.12,r[3]+.12],s.rect,.13),'stands before a window: '+what);
  }
  for(const door of f.doors){const[a,b]=door.line.map(D),x=Math.abs(b[0]-a[0])>Math.abs(b[1]-a[1]),r=[Math.min(a[0],b[0])-(x?0:.95),Math.min(a[1],b[1])-(x?.95:0),Math.max(a[0],b[0])+(x?0:.95),Math.max(a[1],b[1])+(x?.95:0)];for(const o of solid)if(o.room.startsWith(door.name)||/走廊|玄關|門廳|交誼/.test(o.room))assert(!hit(r,o.r),`${at}door ${door.name} blocked by ${o.what}`);}
  // Every named room with furniture in the drawing's sense has some (not the wet rooms, stairs, tanks and plain corridors).
  for(const s of f.spaces)if(!['toilet','stair','corridor'].includes(s.type)&&!/水池/.test(s.name))assert(P.some(q=>q.room===s.name),at+'empty room '+s.name);
 }}
const H=JSON.parse(fs.readFileSync(new URL('../buildings/huanyu/interior.json',import.meta.url))).floors.find(f=>f.label==='1F').pieces.filter(q=>q.room.startsWith('101'));
assert.equal(H.filter(q=>q.p==='theatre').length,144,'101 of 寰宇 keeps its 144 seats');
// No rim of the central plaza stands inside a room of Huanyu 1F (2026-12-30: one crossed classroom 103).
{const h=JSON.parse(fs.readFileSync(new URL('../buildings/huanyu/interior.json',import.meta.url))),T=h.transform,o=h.floors.find(f=>f.label==='1F').outline;
 const inside=([x,y])=>{let r=false;for(let i=0,j=o.length-1;i<o.length;j=i++)if((o[i][1]>y)!==(o[j][1]>y)&&x<(o[j][0]-o[i][0])*(y-o[i][1])/(o[j][1]-o[i][1])+o[i][0])r=!r;return r;};
 for(const e of JSON.parse(fs.readFileSync(new URL('../data/campus.json',import.meta.url))).courtyard.zhiliExtension.edges)for(let t=.02;t<1;t+=.02){const[x,z]=[0,1].map(i=>e.line[0][i]+(e.line[1][i]-e.line[0][i])*t),q=[T.a*(x-T.tx)+T.b*(z-T.tz),-T.b*(x-T.tx)+T.a*(z-T.tz)];assert(!inside(q),'plaza rim inside Huanyu 1F at '+q.map(v=>v.toFixed(1)));}}
console.log('PASS: detailed furniture of Huanyu and Gauss,',n,'pieces in their rooms');
