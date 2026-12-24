// The covered corner between Huanyu 101 and Zhili (facilities/plaza-nook): doors as drawn, walls sealed, porch solid, way through free.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NOOK as N,T,addPlazaNook} from '../facilities/plaza-nook/renderer.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url))),zhili=load('buildings/zhili/interior.json'),huanyu=load('buildings/huanyu/interior.json');
for(const k of ['a','b','tx','tz'])assert(Math.abs(T[k]-zhili.transform[k])<1e-6,'placement '+k);
const f=zhili.floors.find(q=>q.label==='1F'),hit=(list,u,v)=>list.some(r=>u>=r[0]-.002&&u<=r[2]+.002&&v>=r[1]-.002&&v<=r[3]+.002);
// 1. Lobby double door: drawn at v 17.17-18.87, no wall bits in the opening, wall right up to the frame; shut behind the lowered grille (user 2026-12-24).
const door=f.swingDoors.filter(d=>Math.abs(d.a[0]-11.49)<.1);assert.equal(door.length,1);assert(door[0].locked&&Math.abs(door[0].a[1]-17.24)<.1&&Math.abs(door[0].b[1]-18.84)<.1,'double glass door as drawn');
for(let u=11.1;u<11.75;u+=.05)for(let v=17.3;v<18.75;v+=.05)assert(!hit(f.walls,u,v),'opening blocked at '+[u,v]);
for(const [a,b]of [[16.1,17.2],[18.9,20.5]])for(let v=a;v<b;v+=.02)assert(hit(f.walls,11.3,v),'slit in the wall at v='+v);
const exit=f.exits.find(e=>e.rect.some(r=>r[0]<11.4&&r[2]>11.2&&r[1]<18&&r[3]>17.5));assert(exit&&exit.rect.some(r=>r[1]<17.3&&r[3]>18.8),'the exit covers the whole door');
// 2. Plant-room door at its drawn place: closed leaf reaches both wall ends.
const leaf=f.doorLeaves.find(r=>r[1]>20.5&&r[3]<20.7&&r[0]<3);assert(leaf&&Math.abs(leaf[0]-1.77)<.02&&Math.abs(leaf[2]-2.65)<.02,'plant-room door as drawn');
// 3. Collision: porch walls and columns block, its stair entrance, the walk to the door and the whole upper level stay free.
class Stub{constructor(){this.geometry={};}setAttribute(){}computeVertexNormals(){}};const doc=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
const THREE=new Proxy({ShapeUtils:{triangulateShape:()=>[]}},{get:(t,k)=>t[k]??Stub}),low=38.8,nook=addPlazaNook(THREE,{add(){}},low);globalThis.document=doc;
const at=(u,v)=>[T.a*u-T.b*v+T.tx,T.b*u+T.a*v+T.tz],B=(u,v,h=0,r=.3)=>nook.blocked(...at(u,v),r,low+h);
const P=N.porch;for(let v=P.v[0];v<P.v[1];v+=.2)assert(B(P.u[0],v),'porch front solid');for(let u=P.u[0];u<P.u[1];u+=.2)assert(B(u,P.v[1]-.04),'porch end solid');
for(let v=8.5;v<14.9;v+=.1)assert(!B(6.8,v,v>11?-1.6:0),'side stair free at '+v);for(let u=1;u<10.7;u+=.1)assert(!B(u,18.02),'walk to the grille free at '+u);for(let v=17.2;v<18.86;v+=.1)assert(B(11.1,v),'grille closed at '+v);
for(const c of N.columns)assert(B((c[0]+c[2])/2,(c[1]+c[3])/2),'column solid');assert(!B(P.u[0],12,3.6),'upper plaza not blocked');
assert(!B(2.2,19.7),'plant-room door reachable');
// 4. Nothing hangs below head height, and no loose slab is left over the porch.
for(const h of [N.ceiling.h,N.edge.beam[0],N.podiumBeam.h[0],...N.eave.section.map(p=>p[1])])assert(h>=2.35,'head room '+h);
const H=huanyu.transform,n=H.a**2+H.b**2;for(const r of huanyu.exposedRoofs.filter(q=>q.level===7.2))for(const t of r.triangles){const c=[0,1].map(i=>t.reduce((s,p)=>s+p[i]/3,0)),x=(H.a*(c[0]-H.tx)+H.b*(c[1]-H.tz))/n,y=(-H.b*(c[0]-H.tx)+H.a*(c[1]-H.tz))/n;assert(!(x>-3.5&&x<-1.6&&y>9.2&&y<15),'roof slab over the porch');}
console.log('plaza-nook: doors as drawn, walls sealed, porch and columns solid, grille down, ways free');
// 5. No slit beside any Huanyu exterior door: the wall over the door reaches the wall ends (user 2026-12-24).
for(const g of huanyu.floors)for(const e of g.exits){const r=e.rect[0],ax=r[2]-r[0]>r[3]-r[1]?0:1,o=1-ax,near=g.walls.filter(w=>Math.min(w[o+2],r[o+2])-Math.max(w[o],r[o])>.03);
 for(const gaps of [near.map(w=>r[ax]-w[ax+2]),near.map(w=>w[ax]-r[ax+2])]){const gap=Math.min(...gaps.filter(v=>v>-.05));assert(!(gap>.002&&gap<=.08),g.label+' slit beside the door '+r);}}
