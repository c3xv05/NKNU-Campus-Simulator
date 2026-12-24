// Walking along walls (walk-slide.js, user 2026-12-24): a refused step slides along the obstacle, a head-on wall still stops.
import assert from 'node:assert/strict';import {slideMove} from '../walk-slide.js';import {createZhiliSurface} from '../buildings/zhili/interior.js';
const world=blocked=>{const p={x:0,z:0};return{p,move:(dx,dz)=>{if(blocked(p.x+dx,p.z+dz))return false;p.x+=dx;p.z+=dz;}};};
{const w=world(()=>false);assert.equal(slideMove(.1,0,w.move),1);assert.equal(w.p.x,.1);}
{const w=world(x=>x>1);w.p.x=.95;let last=1;for(let i=0;i<60;i++)last=slideMove(.083,0,w.move);assert(last<.07&&w.p.x>.99&&Math.abs(w.p.z)<.03,'head-on stops without drifting '+[last,w.p.x,w.p.z]);}
for(const deg of[20,35,45,55,-30,-50]){const w=world(x=>x>1);w.p.x=.95;const a=deg*Math.PI/180,step=.083;let share=0;for(let i=0;i<60;i++)share+=slideMove(Math.cos(a)*step,Math.sin(a)*step,w.move)/60;
 assert(w.p.x<=1,'never enters the wall');assert(Math.sign(w.p.z)===Math.sign(deg)&&Math.abs(w.p.z)>60*step*Math.abs(Math.sin(a))*.55,'slides along the wall at '+deg+'° ('+w.p.z.toFixed(2)+' m)');assert(share<=1);}
{const w=world((x,z)=>x>1&&z<.3||x>1&&z>1.2);w.p.x=.95;w.p.z=.2;for(let i=0;i<40;i++)slideMove(.07,.045,w.move);assert(w.p.x>1.5,'finds the doorway beside it');}
assert(createZhiliSurface);console.log('PASS: walking slides along walls and still stops head-on');
