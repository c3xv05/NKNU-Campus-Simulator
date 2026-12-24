import {createHuanyuSurface} from './surface.js';
import {addStoneRailing,nearRailing} from '../plaza-upper/railing.js';
import {addForecourt,pavingMaterials} from './forecourt.js';
export function addHuanyuPlatform(THREE,group,campus,terrain,network,tileMaterial){
 const a=campus.huanyuAccess,surface=createHuanyuSurface(campus,terrain,network);if(!surface)return{blockers:[],blocked:()=>false};
 const brick=new THREE.MeshStandardMaterial({color:0xa16450,roughness:1,side:THREE.DoubleSide});
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(surface.vertices,3));geometry.setIndex(surface.indices);const uv=[],[ax,az]=a.axis,tiles=surface.groups.find(g=>g.name==='terrace'),inTiles=k=>k>=tiles.start&&k<tiles.start+tiles.count;
 // Every triangle owns its three vertices (surface.js): the tiled terrace keeps the campus grid, the slabs follow the building.
 for(let i=0;i<surface.vertices.length;i+=3){const x=surface.vertices[i],z=surface.vertices[i+2];uv.push(...(inTiles(i/3)?[x/2.4,z/2.4]:[(x*ax+z*az)/2,(z*ax-x*az)/2]));}geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setAttribute('sidewalkEdgeDistance',new THREE.Float32BufferAttribute(Array(surface.vertices.length/3).fill(1),1));geometry.computeVertexNormals();const deck=new THREE.Mesh(geometry,(paving=>surface.groups.map(({name,start,count},i)=>{geometry.addGroup(start,count,i);return paving[name];}))(pavingMaterials(THREE,tileMaterial)));deck.name='huanyu-forecourt-deck';deck.receiveShadow=true;group.add(deck);
 const walls=[];
 for(let i=0;i<a.ring.length;i++){const p=a.ring[i],q=a.ring[(i+1)%a.ring.length],length=Math.hypot(q[0]-p[0],q[1]-p[1]),count=Math.max(1,Math.ceil(length));for(let j=0;j<count;j++){const at=t=>{const x=p[0]+(q[0]-p[0])*t,z=p[1]+(q[1]-p[1])*t;return[x,surface.heightAt(x,z)??surface.level,z];},v=at(j/count),w=at((j+1)/count),foot=p=>[p[0],Math.min(p[1]-.3,terrain.height(p[0],p[2])-.5),p[2]],r=foot(v),s=foot(w);walls.push(...v,...r,...w,...w,...r,...s);}}
 const wallGeometry=new THREE.BufferGeometry();wallGeometry.setAttribute('position',new THREE.Float32BufferAttribute(walls,3));wallGeometry.computeVertexNormals();const foundation=new THREE.Mesh(wallGeometry,brick);foundation.name='huanyu-forecourt-foundation';group.add(foundation);
 // Rails as photographed: tiled beam round the forecourt, round concrete rail on the bridge, the terrace front and the drive.
 const base=surface.deckHeight,rails=[];for(const style of ['beam','pipe'])rails.push(...addStoneRailing(THREE,group,a.rails[style],base,'huanyu-access-railing-'+style,{sloped:true,skirt:.12,style}));
 const lines=[...a.rails.beam,...a.rails.pipe],court=addForecourt(THREE,group,a,base);
 return{blockers:[deck,foundation,...rails,...court.blockers],blocked(x,z,r,y){const height=surface.heightAt(x,z);if(height!==null&&y<height-.8)return true;const top=base(x,z);if(y<top-.8||y>top+.95)return false;return nearRailing(lines,x,z,r)||court.blocked(x,z,r);}};
}
