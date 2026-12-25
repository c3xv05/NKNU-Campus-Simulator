// User 2026-12-25: Zhili's door / window frames and toilets must not go dark at night, and their daytime look must not change.
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import * as THREE from '../vendor/three/build/three.module.js';
import {createToilets} from '../buildings/zhili/toilets.js';
const ctx=new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const floors=JSON.parse(readFileSync(new URL('../buildings/zhili/interior.json',import.meta.url))).floors.filter(f=>f.toilets),frame={toWorld:(x,y)=>[x,y],toDrawing:(x,z)=>[x,z],angle:0};
const materials=night=>{const props=new THREE.Group(),kit=createToilets(THREE,{group:props,props,frame,...(night?{night}:{})});kit.addFloor(floors[0],0);kit.finish();const set=new Set();props.traverse(o=>o.material&&set.add(o.material));return[...set].filter(m=>m.emissive);};
const plain=materials(0),lit=materials(.45);assert(plain.length>8&&plain.length===lit.length);
plain.forEach((m,i)=>{const q=lit[i];assert(!m.userData.nightGlow,'other buildings keep their toilets as they are');
 assert.equal(q.emissiveIntensity,m.emissiveIntensity,'day light unchanged');assert.equal(q.emissive.getHex(),m.emissive.getHex());
 assert(q.userData.nightGlow&&q.userData.dayFill&&q.userData.glowStrength>=.45,'lit after dark in its own colour');});
const src=readFileSync(new URL('../buildings/zhili/interior.js',import.meta.url),'utf8');
assert.match(src,/night:osm===ZHILI_OSM\?\.45:0/);
const line=src.split('\n').findIndex(l=>/\['frame','steel'\].*nightGlow:true,dayFill:true/.test(l)),b1=src.split('\n').findIndex(l=>l.includes("mats[k+'B1']=mats[k].clone()"));
assert(line>b1&&b1>0,'frames glow at night; the B1 clones are made first, so the lamp-lit basement keeps one brightness day and night');
console.log('zhili night ok',lit.length);
