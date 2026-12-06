// Bio A/B hillside: the exact ground strips along S01 (road-level grass shoulder, then the slope foot that runs
// straight up to the 1F apron; no retaining wall, user 2026-12-04 follow-up). Heights come from surface.js, shared with walking.
import {createBiologySite} from './surface.js';
import {coverAt} from '../../landcover.js';
import {ringDistance} from '../../planar.js';
export function addBiologySite(THREE,group,campus,terrain,network){
 const site=createBiologySite(campus,network,terrain),blockers=[];
 const grass=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,vertexColors:true});
 function mesh(positions,material,name,shadow=true){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.name=name;m.receiveShadow=true;m.castShadow=shadow;group.add(m);return m;}
 for(const s of site.surfaces){const positions=[];for(const {p}of s.tris){let [a,b,c]=p;if((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0])>0)[b,c]=[c,b];positions.push(...a,...b,...c);}
  if(!positions.length)continue;const m=mesh(positions,grass,s.id,false);
  // Smooth shading: average the face normals at shared positions (the pieces are fanned, so flat normals show facets).
  {const acc=new Map(),key=i=>positions[i].toFixed(3)+','+positions[i+1].toFixed(3)+','+positions[i+2].toFixed(3),face=[];
   for(let i=0;i<positions.length;i+=9){const ax=positions[i+3]-positions[i],ay=positions[i+4]-positions[i+1],az=positions[i+5]-positions[i+2],bx=positions[i+6]-positions[i],by=positions[i+7]-positions[i+1],bz=positions[i+8]-positions[i+2];
    let n=[ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx];if(n[1]<0)n=n.map(v=>-v);face.push(n);for(let k=0;k<3;k++){const id=key(i+k*3),v=acc.get(id)||[0,0,0];acc.set(id,[v[0]+n[0],v[1]+n[1],v[2]+n[2]]);}}
   const normals=[];for(let i=0;i<positions.length;i+=3){const v=acc.get(key(i)),l=Math.hypot(...v)||1;normals.push(v[0]/l,v[1]/l,v[2]/l);}
   m.geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));}
  // Grass strips take the same land-cover vertex colours as the cut terrain mesh (index.html), so no colour seam shows.
  {const colors=[];for(let i=0;i<positions.length;i+=3){const x=positions[i],z=positions[i+2],c=new THREE.Color(({forest:0x65815a,flowers:0x9d9270,weeds:0x8d9c66})[coverAt(x,z)]||0x85bb78);c.multiplyScalar(1+Math.sin(x*.31+z*.19)*.025);colors.push(c.r,c.g,c.b);}
   m.geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));}}
 // Earth face around the sunken terrace and its S01 apron: wherever the hillside beside them stands above their edge,
 // close the vertical slit from the ground down to below the edge (user 2026-12-06: no broken ground at the stair foot).
 // Edges shared with the terrace, apron or flower plaza, and edges on the road, get none.
 const bio=campus.bioConnection,ring=bio?.stairs?.ring,apron=(campus.campusTransitions||[]).find(a=>a.id==='biology-s01-apron');
 if(ring){const owners=[ring,...(apron?.footprints||[]),bio.eastLanding?.ring].filter(r=>r?.length>2),face=[];
  const outlines=[ring,...(apron?.regions||[]).map(r=>r[0])].filter(r=>r?.length>2);
  const ground=(x,z)=>site.heightAt(x,z)??terrain.height(x,z);
  for(const poly of outlines){const sign=Math.sign(poly.reduce((s,p,i)=>{const q=poly[(i+1)%poly.length];return s+p[0]*q[1]-q[0]*p[1];},0))||1;
   for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<.05)continue;
    // Outward normal (away from the polygon).
    const nx=sign*(b[1]-a[1])/L,nz=-sign*(b[0]-a[0])/L,n=Math.max(1,Math.ceil(L/.5));
    const out=(x,z,d)=>[x+nx*d,z+nz*d],shared=(x,z)=>{const [px,pz]=out(x,z,.12);return owners.some(r=>ringDistance(px,pz,r)===0)||network.onMotorRoad(px,pz);};
    const col=k=>{const t=k/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t,[gx,gz]=out(x,z,.03),top=ground(gx,gz)+.02,bottom=Math.min(top,site.terraceLine(x,z))-1.2;return{x,z,top,bottom,skip:shared(x,z)};};
    for(let k=0;k<n;k++){const p=col(k),q=col(k+1),m=col(k+.5);if(m.skip)continue;face.push(p.x,p.top,p.z,p.x,p.bottom,p.z,q.x,q.bottom,q.z,p.x,p.top,p.z,q.x,q.bottom,q.z,q.x,q.top,q.z);}}}
  if(face.length){const m=mesh(face,new THREE.MeshStandardMaterial({color:0x7f9167,roughness:1,side:THREE.DoubleSide}),'biology-terrace-earth-face',false);m.renderOrder=0;}}
 return{site,blockers,footprints:site.footprints,heightAt:(x,z)=>{const h=site.heightAt(x,z);return h===null?null:h+.035;},blocked:(x,z,r,y)=>site.blocked(x,z,r,y)};
}
