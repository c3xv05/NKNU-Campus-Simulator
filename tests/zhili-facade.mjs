// Zhili's photo facade (buildings/zhili/facade.js, user photos 2026-12-24): stays outside the rooms, leaves every drawn window clear,
// keeps head room over the entrances, and is a handful of meshes only.
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import * as THREE from '../vendor/three/build/three.module.js';
import {addZhiliFacade,framedWindows,SCREENS} from '../buildings/zhili/facade.js';import {ringDistance} from '../planar.js';
const ctx=new Proxy({},{get:()=>()=>{},set:()=>true});globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
const data=JSON.parse(readFileSync(new URL('../buildings/zhili/interior.json',import.meta.url))),group=new THREE.Group(),f={toWorld:(x,y)=>[x,y],toDrawing:(x,y)=>[x,y]};
addZhiliFacade(THREE,group,data,f,0,new THREE.MeshStandardMaterial());
assert(group.children.length<=14,'few draw calls: '+group.children.length);
const solid=group.children.filter(m=>/-(concrete|brick|white|dark|line)$/.test(m.name));let tris=0;const seg=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);};
for(const m of group.children){const p=m.geometry.attributes.position;tris+=p.count/3;for(let i=0;i<p.count*3;i++)assert(Number.isFinite(p.array[i]),m.name+' has finite vertices');}
assert(tris<40000,'light enough: '+tris+' triangles');
for(const m of solid){const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++){const q=[p.getX(i),p.getZ(i)],h=p.getY(i),fl=data.floors.find(fl=>fl.label!=='B1'&&h>fl.level+.15&&h<fl.level+3.35);if(!fl||ringDistance(...q,fl.wallOutline||fl.outline)>0)continue;   // wallOutline: the roofed but open part of 2F counts as outdoors
 const depth=Math.min(...fl.outline.map((a,k)=>seg(q,a,fl.outline[(k+1)%fl.outline.length])));assert(depth<.4,`${m.name} reaches ${depth.toFixed(2)} m into ${fl.label} at ${q.map(v=>v.toFixed(1))}`);}}
// Every drawn outside window: looking straight out, the first 0.4 m is free of concrete and brick.
for(const m of solid)m.material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});group.updateMatrixWorld(true);const ray=new THREE.Raycaster();let windows=0;
for(const fl of data.floors.slice(1))for(const w of fl.windows){if(w.inner||w.head-w.sill>2.5)continue;const c=[(w.a[0]*.6+w.b[0]*.4),(w.a[1]*.6+w.b[1]*.4)];
 for(const h of [w.sill+.35,(w.sill+w.head)/2]){const fy=fl.level+h;if(fl.level>=21.6&&c[1]>66&&c[0]>37.5&&c[0]<43.5)continue;ray.set(new THREE.Vector3(c[0],fy,c[1]),new THREE.Vector3(w.normal[0],0,w.normal[1]).normalize());ray.far=.4;const hit=ray.intersectObjects(solid,false)[0];assert(!hit,`${fl.label} window at ${c.map(v=>v.toFixed(1))} is covered by ${hit?.object.name}`);}windows++;}
// Head room: below 2.4 m over 1F nothing stands more than 0.45 m off the walls.
for(const m of solid){const p=m.geometry.attributes.position,o=data.floors[1].outline;for(let i=0;i<p.count;i++){if(p.getY(i)>2.4||p.getY(i)<-.3)continue;const q=[p.getX(i),p.getZ(i)];assert(Math.min(...o.map((a,k)=>seg(q,a,o[(k+1)%o.length])))<1.5,m.name+' stands in the way at '+q);}}
const framed=framedWindows(data);assert(framed.length>150&&framed.every(w=>w.floor>=3));assert.deepEqual(SCREENS.map(s=>s.cols.length),[7,7,7],'six bays per screen, as in the photos');
// The 2F 挑空 beside the main steps (floor plan + street photo 2026-12-24): no wall on its north side, a parapet instead; ring beams, soffit
// and second pier; level brick tiers; nothing of the plaza floor left hanging over the steps.
{const f2=data.floors[2],T=data.transform,D=p=>[T.a*(p[0]-T.tx)+T.b*(p[1]-T.tz),-T.b*(p[0]-T.tx)+T.a*(p[1]-T.tz)],{plazaUpper}=await import('../data/plaza-upper.js'),campus=JSON.parse(readFileSync(new URL('../data/campus.json',import.meta.url)));
 assert(!f2.walls.some(w=>w[0]<21.2&&w[2]>16.8&&w[1]<58.4&&w[3]>57.5),'the void has no wall on the plaza side');
 assert(plazaUpper.rails.some(l=>{const q=l.map(D);return Math.min(...q.map(p=>p[0]))<16.5&&Math.max(...q.map(p=>p[0]))>21.2&&q.every(p=>Math.abs(p[1]-57.55)<.1);}),'parapet along the void');
 const [out,...holes]=f2.slab[0],well=holes.find(h=>ringDistance(20.2,50,h)===0);assert(well&&ringDistance(20.8,54,well)===0&&ringDistance(19.4,54.6,well)>.5,'己梯 opening follows the drawn S-curve');
 const at=(x,y,z,k)=>{ray.set(new THREE.Vector3(x,y,z),new THREE.Vector3(0,1,0));ray.far=9;return ray.intersectObjects(group.children.filter(m=>m.name.endsWith('-'+k)),false)[0];};
 for(const m of group.children)m.material.side=THREE.DoubleSide;
 assert(at(16.6,1,62,'concrete')&&at(19,1,66.4,'concrete')&&at(19,1,58,'concrete')&&at(21.1,1,62,'concrete'),'beams on all four sides');assert(at(19,1,60,'cream')&&!at(19,1,60,'concrete'),'open up to the soffit');
 const tiers=campus.courtyard.planters.filter(p=>p.source==='zhili');assert.equal(tiers.length,3);assert(tiers.every(p=>p.above===undefined)&&tiers[0].top>tiers[1].top&&tiers[1].top>tiers[2].top,'three level tiers');
 for(const r of campus.courtyard.floorRegions.lower)for(const p of r[0].map(D))assert(!(p[0]>16&&p[0]<26.5&&p[1]>63&&p[1]<67),'plaza floor over the steps '+p);}
// B1 after dark (user 2026-12-24): the lecture hall has its own ceiling, no basement part is lit by daylight only, and the store landing's
// brick base stops inside the slab instead of standing in B02 / B03.
{const T=data.transform,D=p=>[T.a*(p[0]-T.tx)+T.b*(p[1]-T.tz),-T.b*(p[0]-T.tx)+T.a*(p[1]-T.tz)],inTri=(p,t)=>{const c=(a,b)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]),q=[c(t[0],t[1]),c(t[1],t[2]),c(t[2],t[0])];return q.every(v=>v>=0)||q.every(v=>v<=0);},tiles=data.floors[1].ceilingTriangles.map(t=>t.map(D));
 for(const q of [[8,22],[14,30],[20,39],[3,28],[4,34]])assert(tiles.some(t=>inTri(q,t)),'ceiling over B05 at '+q);
 const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');assert(/for\(const k of \['frame','steel','trim'\]\)/.test(src('buildings/zhili/interior.js')),'basement frames and rails keep their own light');
 assert(/over\?bridgeLevel-\.18:base/.test(src('connections.js')),'landing base stops in the slab over B1');}
console.log(`PASS: Zhili facade (${windows} windows clear, ${framed.length} framed, ${Math.round(tris)} triangles)`);
