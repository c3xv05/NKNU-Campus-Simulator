// Upper central plaza (facilities/plaza-upper): nobody can walk off the edge, every planted court stays reachable, the data stays drawn.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ringDistance} from '../planar.js';
import {plazaUpper as d} from '../data/plaza-upper.js';
import {railingBlocked} from '../facilities/plaza-upper/renderer.js';
import {nearRailing} from '../facilities/plaza-upper/railing.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url))),campus=load('data/campus.json'),zhili=load('buildings/zhili/interior.json'),huanyu=load('buildings/huanyu/interior.json');
const world=t=>([x,y])=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz],W=world(zhili.transform);
const floor=(b)=>b.floors.find(f=>f.label==='2F').slab.map(p=>p.map(r=>r.map(world(b.transform))));
const plaza=campus.courtyard.floorRegions.upper,stair=[[18.9,48.6],[21.5,48.6],[21.5,55.5],[18.9,55.5]].map(W),entry=[[18.9,46],[21.3,46],[21.3,48.6],[18.9,48.6]].map(W),decks=[...plaza,...floor(zhili),...floor(huanyu)];
const inside=(x,z,ring)=>ringDistance(x,z,ring)===0,onDeck=(x,z)=>decks.some(([o,...holes])=>ringDistance(x,z,o)<.45&&!holes.some(h=>inside(x,z,h)))||inside(x,z,stair);
const items=campus.zhiliCurbCuts.plaza.items,solid=[...items.map(i=>i.ring),d.edgeBed.ring,d.edgeBench.ring,...d.treeBeds.map(b=>b.ring),...campus.zhiliCurbCuts.plaza.skylights.map(s=>s.inner)];
const blocked=(x,z,r=.3)=>railingBlocked(x,z,r)||solid.some(s=>ringDistance(x,z,s)<r)||inside(x,z,stair);
// 1. Flood fill over plaza + 2F decks + 2F slabs (rooms count as closed; the 己梯 landing is open).
const shells=[zhili,huanyu].map(b=>b.floors.find(f=>f.label==='2F').outline.map(world(b.transform))),indoor=(x,z)=>shells.some(s=>inside(x,z,s))&&!inside(x,z,entry);
const G=.25,start=W([25,38]),seen=new Set(),queue=[[0,0]],at=(i,j)=>[start[0]+i*G,start[1]+j*G],outside=[];seen.add('0,0');
const near=(x,z)=>Math.hypot(x+140,z+230)<75;
for(let h=0;h<queue.length;h++){const [i,j]=queue[h];for(const [a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const k=(i+a)+','+(j+b);if(seen.has(k))continue;const [x,z]=at(i+a,j+b);if(!near(x,z)||blocked(x,z)||indoor(x,z))continue;seen.add(k);
  if(!onDeck(x,z)){outside.push([+x.toFixed(1),+z.toFixed(1)]);continue;}queue.push([i+a,j+b]);}}
assert.deepEqual(outside,[],'no gap in the edge railing');
// 2. Each court with trees can be entered, and the plaza centre reaches the Huanyu deck.
const reached=(x,z,m)=>queue.some(([i,j])=>{const p=at(i,j);return Math.hypot(p[0]-x,p[1]-z)<m;});
for(const b of d.treeBeds){const n=b.ring.length,c=b.ring.reduce((s,p)=>[s[0]+p[0]/n,s[1]+p[1]/n],[0,0]);assert(reached(...c,2.4),'court '+b.id+' reachable');}
assert(reached(...W([21,-5]),1.5),'Huanyu link deck reachable');assert(reached(...W([-20,1]),1.5),'Huanyu balcony walk reachable');assert(reached(...W([20.2,47.9]),.6),'top of the 己梯 stair stays open');
// 己梯 is L-shaped: the side guard of its upper flight must not close the lower flight.
{const low=campus.levelLink.stairs.find(q=>q.id==='zhili-ji-low');for(let i=0;i<=10;i++)for(const f of[-.25,0,.25]){const [a,b]=low.line,l=Math.hypot(b[0]-a[0],b[1]-a[1]),t=i/10-.1,x=a[0]+(b[0]-a[0])*t-(b[1]-a[1])/l*low.width*f,z=a[1]+(b[1]-a[1])*t+(b[0]-a[0])/l*low.width*f,[p,q]=d.stairSide,k=Math.max(0,Math.min(1,((x-p[0])*(q[0]-p[0])+(z-p[1])*(q[1]-p[1]))/((q[0]-p[0])**2+(q[1]-p[1])**2)));assert(Math.hypot(x-p[0]-(q[0]-p[0])*k,z-p[1]-(q[1]-p[1])*k)>.3,'lower flight of 己梯 open');}}
// 3. Railing as on the user's photo; trees stand in their beds; beds do not overlap the planters.
const R=d.railing;assert(R.height>=1.1&&R.base<R.bar&&R.bar<R.height-R.beam,'one bar inside the opening');
for(const t of d.trees)assert(d.treeBeds.some(b=>inside(t[0],t[1],b.inner)),'tree in its bed');
for(const b of d.treeBeds)for(const i of items)assert(b.ring.every(p=>ringDistance(...p,i.ring)>.3),'bed '+b.id+' clear of planters');
for(const h of d.hedges)assert(h.every(p=>items.some(i=>i.kind==='planter'&&inside(...p,i.ring))),'hedge inside its planter');
for(const f of [...d.canopy.feet,d.canopy.mast.foot])assert(plaza.some(([o])=>inside(...f,o)),'sail post stands on the deck');
// 4. Huanyu's west access from S06: both sides of the ramp closed, the 8 m way to the door open, and the terrace ends solid.
{const a=campus.huanyuAccess,[p,q]=a.ramp.line,l=Math.hypot(q[0]-p[0],q[1]-p[1]),n=[-(q[1]-p[1])/l,(q[0]-p[0])/l],at=(t,o)=>[p[0]+(q[0]-p[0])*t+n[0]*o,p[1]+(q[1]-p[1])*t+n[1]*o];
 for(let t=.03;t<.9;t+=.01){for(const s of [-1,1])assert(nearRailing(d.accessRails,...at(t,s*(a.ramp.width/2-.17)),.02),'ramp side '+s+' closed at '+t.toFixed(2));}
 for(let t=-.3;t<=1.02;t+=.01)for(const o of [-3.3,0,3.3])assert(!nearRailing(d.accessRails,...at(t,o),.3),'way to the Huanyu door open');
 for(const x of [-28.3,-11.5])assert(huanyu.site.boxes.some(b=>b.block&&b.y[0]===7.2&&b.r[0]<x&&b.r[2]>x&&b.r[1]<=-21&&b.r[3]>=-18.2),'terrace end '+x+' blocks');}
console.log('plaza-upper: railing closed, '+d.treeBeds.length+' courts reachable, '+d.trees.length+' trees');
