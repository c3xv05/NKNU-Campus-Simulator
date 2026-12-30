// 2026-12-30: the wall paint of the rooms must not show between or beside the outside brick (white hairlines all over Huanyu and Gauss).
import assert from 'node:assert/strict';import fs from 'node:fs';
import * as THREE from '../vendor/three/build/three.module.js';
import {createTerrain} from '../terrain.js';import {ringDistance} from '../planar.js';
const g=new Proxy({},{get:(t,k)=>k==='measureText'?()=>({width:10}):()=>g,set:()=>true});globalThis.document={createElement:()=>({getContext:()=>g,style:{},width:1,height:1})};
const {addZhiliInterior}=await import('../buildings/zhili/interior.js');
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
for(const b of['huanyu','gauss']){const d=read(`buildings/${b}/interior.json`),base=t.platformHeight(c.places.find(q=>q.osm===d.building)),T=d.transform,D=(x,z)=>[T.a*(x-T.tx)+T.b*(z-T.tz),-T.b*(x-T.tx)+T.a*(z-T.tz)];
 const root=new THREE.Group();addZhiliInterior(THREE,root,c,t,d,null);
 const boxes=[],paint=[],m=new THREE.Matrix4(),p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();
 root.traverse(o=>{const n=o.name||'';if(o.isInstancedMesh&&/-(outer|trim|frame|steel|glass|glassShut)$/.test(n))for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.decompose(p,q,s);const[x,y]=D(p.x,p.z);boxes.push([x-s.x/2,y-s.z/2,x+s.x/2,y+s.z/2,p.y-s.y/2-base,p.y+s.y/2-base]);}
  else if(n.includes('-paintWall-')){const a=o.geometry.getAttribute('position');for(let i=0;i<a.count;i+=24){const r=[1e9,1e9,-1e9,-1e9,1e9,-1e9,n.split('-').pop()];for(let k=i;k<i+24;k++){const[x,y]=D(a.getX(k),a.getZ(k)),h=a.getY(k)-base;r[0]=Math.min(r[0],x);r[1]=Math.min(r[1],y);r[2]=Math.max(r[2],x);r[3]=Math.max(r[3],y);r[4]=Math.min(r[4],h);r[5]=Math.max(r[5],h);}paint.push(r);}}});
 const G=new Map();for(const e of boxes)for(let i=Math.floor(e[0]-.1);i<=Math.floor(e[2]+.1);i++)for(let j=Math.floor(e[1]-.1);j<=Math.floor(e[3]+.1);j++){const k=i+','+j;(G.get(k)??G.set(k,[]).get(k)).push(e);}
 const solid=(x,y,h)=>(G.get(Math.floor(x)+','+Math.floor(y))||[]).some(e=>x>=e[0]-5e-4&&x<=e[2]+5e-4&&y>=e[1]-5e-4&&y<=e[3]+5e-4&&h>e[4]&&h<e[5]);
 const bad=[];for(const e of paint){const f=d.floors.find(v=>v.label===e[6]);if(!f)continue;const rings=f.wallRings||[f.outline];
  for(const[ax,sg]of[[0,-1],[0,1],[1,-1],[1,1]]){const o=1-ax,face=sg<0?e[ax]:e[ax+2],L=e[o+2]-e[o],st=Math.max(Math.min(.004,L/3),L/400);
   for(const h of[e[4]+.03,(e[4]+e[5])/2,e[5]-.03]){let len=0;for(let v=e[o]+st/2;v<e[o+2];v+=st){const at=by=>{const w=[0,0];w[ax]=face+sg*by;w[o]=v;return w;};if(rings.every(r=>ringDistance(...at(.001),r)>1e-6)&&![.001,.03,.06].some(by=>solid(...at(by),h)))len+=st;}
    if(len>.01)bad.push([e[6],...e.slice(0,4).map(v=>+v.toFixed(2)),+len.toFixed(3)]);}}}
 assert(paint.length>4000&&boxes.length>3000,'model built');assert.deepEqual(bad,[],b+': wall paint shows on the brick facade');}
console.log('PASS: no wall paint on the brick facades of Huanyu and Gauss');
