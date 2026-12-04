// Bio A/B hillside: the exact ground strips along S01 (road-level grass shoulder, then the slope foot that runs
// straight up to the 1F apron; no retaining wall, user 2026-12-04 follow-up). Heights come from surface.js, shared with walking.
import {createBiologySite} from './surface.js';
import {coverAt} from '../../landcover.js';
export function addBiologySite(THREE,group,campus,terrain,network){
 const site=createBiologySite(campus,network,terrain),blockers=[];
 const grass=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,vertexColors:true});
 function mesh(positions,material,name,shadow=true){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.name=name;m.receiveShadow=true;m.castShadow=shadow;group.add(m);return m;}
 for(const s of site.surfaces){const positions=[];for(const {p}of s.tris){let [a,b,c]=p;if((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0])>0)[b,c]=[c,b];positions.push(...a,...b,...c);}
  if(!positions.length)continue;const m=mesh(positions,grass,s.id,false);
  // Grass strips take the same land-cover vertex colours as the cut terrain mesh (index.html), so no colour seam shows.
  {const colors=[];for(let i=0;i<positions.length;i+=3){const x=positions[i],z=positions[i+2],c=new THREE.Color(({forest:0x65815a,flowers:0x9d9270,weeds:0x8d9c66})[coverAt(x,z)]||0x85bb78);c.multiplyScalar(1+Math.sin(x*.31+z*.19)*.025);colors.push(c.r,c.g,c.b);}
   m.geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));}}
 // Earth face along the terrace's long sides: where the graded hillside ends above the terrace edge, close the slit down to below it.
 const ring=campus.bioConnection?.stairs?.ring;if(ring){const face=[];
  for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<15)continue;
   const n=Math.ceil(L/.5),at=k=>{const t=k/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t,top=terrain.height(x,z)+.02,bottom=Math.min(top,site.terraceLine(x,z))-1.2;return[[x,top,z],[x,bottom,z]];};
   for(let k=0;k<n;k++){const [p0,p1]=at(k),[q0,q1]=at(k+1);face.push(...p0,...p1,...q1,...p0,...q1,...q0);}}
  if(face.length){const m=mesh(face,new THREE.MeshStandardMaterial({color:0x7f9167,roughness:1,side:THREE.DoubleSide}),'biology-terrace-earth-face',false);m.renderOrder=0;}}
 return{site,blockers,footprints:site.footprints,heightAt:(x,z)=>{const h=site.heightAt(x,z);return h===null?null:h+.035;},blocked:(x,z,r,y)=>site.blocked(x,z,r,y)};
}
