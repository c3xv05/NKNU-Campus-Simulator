// 科技大樓南側環路 293423735（2026-12-27）：從東路口一路升到西南路口與 172 m 處，不再凹陷；高度對照 1/5000 地形圖（真實海拔，遊戲高 4.7 m）。
import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain} from '../terrain.js';import {createRoadNetwork} from '../roads.js';import {motorPavementPlan} from '../data/motor-pavement-plan.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const g=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:[...c.places,...c.buildings].filter(a=>a.height)});
const real=(x,z)=>g.surfaceHeight(x,z)+90.6-4.7;
function profile(osm,step=4){const l=g.routes.find(r=>r.osm===osm).points,out=[];let s=0,next=0;for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],n=Math.hypot(b.x-a.x,b.z-a.z);while(next<=s+n){const k=(next-s)/n;out.push([next,real(a.x+(b.x-a.x)*k,a.z+(b.z-a.z)*k)]);next+=step;}s+=n;}return out;}
const ring=profile(293423735),at=(p,s)=>p.reduce((a,b)=>Math.abs(b[0]-s)<Math.abs(a[0]-s)?b:a)[1];
for(const [s,h,tol] of [[0,113.7,.4],[45,115,.7],[131,117.4,.4],[172,120,.4]])assert(Math.abs(at(ring,s)-h)<tol,`ring road ${s} m: ${at(ring,s)} (map ${h})`);
for(let i=1;i<ring.length&&ring[i][0]<=172;i++){const d=(ring[i][1]-ring[i-1][1])/4;assert(d>-.005&&d<.18,`ring road grade ${d.toFixed(3)} at ${ring[i][0]} m`);}
const top=profile(218881795).filter(p=>p[0]<=80);for(let i=1;i<top.length;i++){const d=(top[i-1][1]-top[i][1])/4;assert(d>.03&&d<.17,`向陽路 grade ${d.toFixed(3)} at ${top[i][0]} m`);}
const west=profile(1181959596);for(const [s,h] of west)if(s<=32)assert(Math.abs(h-115.03)<.35,'west road off 1F at '+s);for(let i=1;i<west.length;i++)assert(Math.abs(west[i][1]-west[i-1][1])/4<.09,'west drive grade at '+west[i][0]);
// Where the roads meet there is one height: no step across either mouth.
for(const [x,z] of [[-70.8,-379.3],[-74.8,-357.2]])for(let k=0;k<16;k++){const a=k*Math.PI/8;assert(Math.abs(real(x+Math.cos(a)*2,z+Math.sin(a)*2)-real(x,z))<.45,'junction step near '+x);}
console.log('Technology ring road ok',ring.filter(p=>p[0]%20===0).map(p=>p[1].toFixed(1)).join(' '));
