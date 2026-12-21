// 人群（排隊、發傳單、通勤人潮）的純函式：A* 路徑、排隊位置、尖峰曲線、沿路取點。
import assert from 'node:assert/strict';
import {gridPath,queueSlots,rushLevel,inAnyHours,resample,pointAt,FLYER_TEXTS} from '../campus-crowds.js';

// rush: zero outside, peaks mid-window, handles lists of windows and midnight wrap
assert.equal(rushLevel(6,[7,8]),0);assert.equal(rushLevel(8.5,[7,8]),0);
assert.ok(rushLevel(7.5,[7,8])>.99);assert.ok(rushLevel(7.05,[7,8])<rushLevel(7.3,[7,8]));
assert.ok(rushLevel(16.5,[[12,13],[16,17]])>.99);assert.ok(rushLevel(23.9,[23,1])>.9);
assert.ok(inAnyHours(12.5,[[12,13],[16,17]])&&!inAnyHours(14,[[12,13],[16,17]])&&inAnyHours(0.5,[23,1]));

// path goes round a wall, never through it, and prefers cheap cells (a walkway) over dear ones
const wall=(x,z)=>x>-2&&x<2&&z>-30&&z<12;
const path=gridPath([-20,0],[20,0],(x,z)=>wall(x,z)?Infinity:1,{cell:1,margin:20});
assert.ok(path&&path.length>=3,'found a route round the wall');
const dense=resample(path,.25);assert.ok(dense.every(([x,z])=>!(x>-1.5&&x<1.5&&z<11.5)),'route never enters the wall (within half a cell)');
assert.ok(dense.some(([x,z])=>z>=12),'route passes the open end');
const lane=(x,z)=>Math.abs(z-10)<1.5?1:4;
const p2=gridPath([-20,10],[20,10],lane,{cell:1,margin:10});
assert.ok(resample(p2,.5).every(([,z])=>Math.abs(z-10)<1.6),'stays on the cheap walkway');
// unreachable target and an edge veto
assert.equal(gridPath([-10,0],[10,0],(x)=>Math.abs(x)<1?Infinity:1,{cell:1,margin:4}),null);
const cliff=gridPath([-10,0],[10,0],()=>1,{cell:1,margin:6,edgeOk:(ax,az,bx,bz)=>!(ax<0!==bx<0&&Math.abs(az)<3)});
assert.ok(cliff&&resample(cliff,.2).some(([x,z])=>Math.abs(x)<.6&&Math.abs(z)>=2.5),'edge veto forces a detour');

// queue: first slot is the head, spacing kept, line runs behind the facing direction, bends round a blocker
const q=queueSlots([0,0],0,8,{spacing:.8});   // heading 0 faces -z, so the line runs to +z
assert.equal(q.length,8);assert.deepEqual(q[0],[0,0]);
for(let i=1;i<q.length;i++)assert.ok(Math.abs(Math.hypot(q[i][0]-q[i-1][0],q[i][1]-q[i-1][1])-.8)<1e-9);
assert.ok(q.at(-1)[1]>5&&Math.abs(q.at(-1)[0])<1e-6);
const bent=queueSlots([0,0],0,10,{spacing:.8,isFree:(x,z)=>!(z>3&&x<1)});
assert.ok(bent.length===10&&bent.every(([x,z])=>!(z>3&&x<1)),'bends round the blocked area');

// pointAt walks a polyline with heights
const pl=[[0,0,0],[10,0,1],[10,10,1]],cum=[0,10,20];
const m=pointAt(pl,cum,5);assert.ok(Math.abs(m.x-5)<1e-9&&Math.abs(m.y-.5)<1e-9&&m.dx===1);
const e=pointAt(pl,cum,15);assert.ok(Math.abs(e.z-5)<1e-9&&e.dz===1&&e.i===1);
assert.ok(FLYER_TEXTS.length>=4);
console.log('PASS: campus crowds paths, queues, rush curve and polyline sampling');
// doorToward: the facade facing the destination, outside the ring
import {doorToward as dt} from '../campus-crowds.js';
const sq=[[0,0],[10,0],[10,10],[0,10]],d1=dt(sq,[30,5]);assert.ok(d1[0]>10,'door on the east side for an eastern destination');
const d2=dt(sq,[-20,-20]);assert.ok(d2[0]<0&&d2[1]<0);
console.log('PASS: doorToward picks the facade facing the trip');
const d3=dt(sq,[30,5],3,(x)=>x<5);assert.ok(d3[0]<0,'falls back to an open facade point');
console.log('PASS: doorToward skips blocked facade points');
