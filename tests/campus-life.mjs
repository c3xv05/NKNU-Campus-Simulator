// 動物／NPC 擺放與移動的純函式。
import assert from 'node:assert/strict';
import {findFreeSpot,stepAlong,readMilkFrog} from '../campus-life.js';
const wall=(x,z)=>Math.hypot(x,z)>10;   // everything within 10 m of the origin is "building"
const p=findFreeSpot(0,0,wall,{min:6,max:30});assert(p&&Math.hypot(...p)>10&&Math.hypot(...p)<12,'nearest free ring outside the building');
assert.equal(findFreeSpot(0,0,()=>false),null);
const pref=findFreeSpot(0,0,()=>true,{min:5,prefer:Math.PI});assert(pref[0]<-4.9&&Math.abs(pref[1])<1e-9,'preferred direction first');
const sq=[[0,0],[10,0],[10,10],[0,10]];let s={i:0,t:0};s=stepAlong(sq,s,15);assert.deepEqual([+s.x.toFixed(6),+s.z.toFixed(6),s.i],[10,5,1]);
s=stepAlong(sq,s,30);assert.deepEqual([+s.x.toFixed(6),+s.z.toFixed(6),s.i],[5,0,0],'wraps around the closed loop');
assert.deepEqual(readMilkFrog({getItem:()=>'{bad'}),{});assert.deepEqual(readMilkFrog({getItem:()=>'{"heping":"activity"}'}),{heping:'activity'});
console.log('PASS: campus life placement, patrol stepping and standee storage');
