// Huanyu's west front (photos 2026-12-24): the added concrete must not cover a drawn window, except where the photos show an eave in front of its foot.
import assert from 'node:assert/strict';import fs from 'node:fs';import {FACADE} from '../buildings/huanyu/facade.js';
const h=JSON.parse(fs.readFileSync(new URL('../buildings/huanyu/interior.json',import.meta.url))),clash=[];let windows=0;
for(const f of h.floors)for(const w of f.windows){if(w.normal[1]!==-1||w.a[1]>-15)continue;windows++;const x=[w.a[0],w.b[0]].sort((a,b)=>a-b),y=w.a[1],H=[f.level-7.2+w.sill,f.level-7.2+w.head];
 for(const b of FACADE.boxes)if(b.y[0]<y&&y-b.y[0]<.8&&Math.min(b.x[1],x[1])-Math.max(b.x[0],x[0])>.03&&Math.min(b.h[1],H[1])-Math.max(b.h[0],H[0])>.03)clash.push([f.label,x,b]);}
assert(windows>100);assert.deepEqual(clash,[]);
for(const [x]of FACADE.rounds){const w=h.floors.find(f=>f.label==='2F').windows.find(w=>w.normal[1]===-1&&Math.abs((w.a[0]+w.b[0])/2-x)<.25&&Math.abs(w.a[1]+18.27)<.05);assert(w,'round window sits on a drawn 2F window');assert(Math.hypot((w.b[0]-w.a[0])/2,.75)<FACADE.roundR+.05);}
// Nothing hangs low over the bridge or the terrace.
for(const e of [...FACADE.eaves,...FACADE.boxes])if(e.h[0]<2.2)assert(e.x[1]-e.x[0]<.7,'only columns below 2.2 m');
console.log('PASS: Huanyu west front clear of the drawn windows',{windows,boxes:FACADE.boxes.length});
