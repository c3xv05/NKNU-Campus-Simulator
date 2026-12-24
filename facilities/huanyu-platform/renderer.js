import {createHuanyuSurface} from './surface.js';
import {plazaUpper} from '../../data/plaza-upper.js';
import {addStoneRailing,nearRailing,RAILING} from '../plaza-upper/railing.js';
export function addHuanyuPlatform(THREE,group,campus,terrain,network,tileMaterial){
 const a=campus.huanyuAccess,surface=createHuanyuSurface(campus,terrain,network);if(!surface)return{blockers:[],blocked:()=>false};
 const concrete=new THREE.MeshStandardMaterial({color:0xbabbb3,roughness:.95,side:THREE.DoubleSide}),brick=new THREE.MeshStandardMaterial({color:0xa16450,roughness:1,side:THREE.DoubleSide});
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(surface.vertices,3));geometry.setIndex(surface.indices);const uv=[];for(let i=0;i<surface.vertices.length;i+=3)uv.push(surface.vertices[i]/2.4,surface.vertices[i+2]/2.4);geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setAttribute('sidewalkEdgeDistance',new THREE.Float32BufferAttribute(Array(surface.vertices.length/3).fill(1),1));geometry.computeVertexNormals();const deck=new THREE.Mesh(geometry,tileMaterial||concrete);deck.name='huanyu-third-floor-t-plaza';deck.receiveShadow=true;group.add(deck);
 const walls=[];
 for(let i=0;i<a.ring.length;i++){const p=a.ring[i],q=a.ring[(i+1)%a.ring.length],length=Math.hypot(q[0]-p[0],q[1]-p[1]),count=Math.max(1,Math.ceil(length));for(let j=0;j<count;j++){const at=t=>{const x=p[0]+(q[0]-p[0])*t,z=p[1]+(q[1]-p[1])*t;return[x,surface.heightAt(x,z)??surface.level,z];},v=at(j/count),w=at((j+1)/count),foot=p=>[p[0],Math.min(p[1]-.3,terrain.height(p[0],p[2])-.5),p[2]],r=foot(v),s=foot(w);walls.push(...v,...r,...w,...w,...r,...s);}}
 const wallGeometry=new THREE.BufferGeometry();wallGeometry.setAttribute('position',new THREE.Float32BufferAttribute(walls,3));wallGeometry.computeVertexNormals();const foundation=new THREE.Mesh(wallGeometry,brick);foundation.name='huanyu-solid-t-plaza-foundation';group.add(foundation);
 // Same stone railing as the central plaza (user 2026-12-24), following the ramp; it blocks, unlike the former thin steel one.
 const lines=plazaUpper.accessRails,railing=addStoneRailing(THREE,group,lines,(x,z)=>surface.heightAt(x,z)??surface.level,'huanyu-access-railing',{sloped:true,skirt:.12});
 return{blockers:[deck,foundation,...railing],blocked(x,z,r,y){const height=surface.heightAt(x,z);if(height!==null&&y<height-.8)return true;return nearRailing(lines,x,z,r)&&y<(height??surface.barHeight(x,z))+RAILING.height-.1&&(height!==null||y>terrain.height(x,z)-1);}};
}
