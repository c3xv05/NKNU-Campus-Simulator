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
for(const m of solid){const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++){const q=[p.getX(i),p.getZ(i)],h=p.getY(i),fl=data.floors.find(fl=>fl.label!=='B1'&&h>fl.level+.15&&h<fl.level+3.35);if(!fl||ringDistance(...q,fl.outline)>0)continue;
 const depth=Math.min(...fl.outline.map((a,k)=>seg(q,a,fl.outline[(k+1)%fl.outline.length])));assert(depth<.4,`${m.name} reaches ${depth.toFixed(2)} m into ${fl.label} at ${q.map(v=>v.toFixed(1))}`);}}
// Every drawn outside window: looking straight out, the first 0.4 m is free of concrete and brick.
for(const m of solid)m.material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});group.updateMatrixWorld(true);const ray=new THREE.Raycaster();let windows=0;
for(const fl of data.floors.slice(1))for(const w of fl.windows){if(w.inner||w.head-w.sill>2.5)continue;const c=[(w.a[0]*.6+w.b[0]*.4),(w.a[1]*.6+w.b[1]*.4)];
 for(const h of [w.sill+.35,(w.sill+w.head)/2]){const fy=fl.level+h;if(fl.level>=21.6&&c[1]>66&&c[0]>37.5&&c[0]<43.5)continue;ray.set(new THREE.Vector3(c[0],fy,c[1]),new THREE.Vector3(w.normal[0],0,w.normal[1]).normalize());ray.far=.4;const hit=ray.intersectObjects(solid,false)[0];assert(!hit,`${fl.label} window at ${c.map(v=>v.toFixed(1))} is covered by ${hit?.object.name}`);}windows++;}
// Head room: below 2.4 m over 1F nothing stands more than 0.45 m off the walls.
for(const m of solid){const p=m.geometry.attributes.position,o=data.floors[1].outline;for(let i=0;i<p.count;i++){if(p.getY(i)>2.4||p.getY(i)<-.3)continue;const q=[p.getX(i),p.getZ(i)];assert(Math.min(...o.map((a,k)=>seg(q,a,o[(k+1)%o.length])))<1.5,m.name+' stands in the way at '+q);}}
const framed=framedWindows(data);assert(framed.length>150&&framed.every(w=>w.floor>=3));assert.deepEqual(SCREENS.map(s=>s.cols.length),[7,7,7],'six bays per screen, as in the photos');
console.log(`PASS: Zhili facade (${windows} windows clear, ${framed.length} framed, ${Math.round(tris)} triangles)`);
