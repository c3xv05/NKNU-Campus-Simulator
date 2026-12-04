// Bio A/B hillside: S01 retaining wall with a low parapet, plus the exact ground strips on both sides of it
// (road-level shoulder in front, graded hillside behind). Heights come from surface.js, shared with walking.
import {createBiologySite} from './surface.js';
import {coverAt} from '../../landcover.js';
export function addBiologySite(THREE,group,campus,terrain,network){
 const site=createBiologySite(campus,network,terrain),blockers=[];
 const concrete=new THREE.MeshStandardMaterial({color:0xb7b4aa,roughness:.95}),coping=new THREE.MeshStandardMaterial({color:0xc9c6bc,roughness:.9}),
  grass=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,vertexColors:true}),shoulder=new THREE.MeshStandardMaterial({color:0x9a978f,roughness:1});
 function mesh(positions,material,name,shadow=true){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.name=name;m.receiveShadow=true;m.castShadow=shadow;group.add(m);return m;}
 for(const s of site.surfaces){const positions=[];for(const {p}of s.tris){let [a,b,c]=p;if((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0])>0)[b,c]=[c,b];positions.push(...a,...b,...c);}
  if(!positions.length)continue;const isShoulder=s.id.endsWith('shoulder'),m=mesh(positions,isShoulder?shoulder:grass,s.id,false);
  // Grass strips take the same land-cover vertex colours as the cut terrain mesh (index.html), so no colour seam shows.
  if(!isShoulder){const colors=[];for(let i=0;i<positions.length;i+=3){const x=positions[i],z=positions[i+2],c=new THREE.Color(({forest:0x65815a,flowers:0x9d9270,weeds:0x8d9c66})[coverAt(x,z)]||0x85bb78);c.multiplyScalar(1+Math.sin(x*.31+z*.19)*.025);colors.push(c.r,c.g,c.b);}
   m.geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));}}
 // Wall: road face, hillside face (only the parapet shows above the ground), top and end caps, as one prism per station gap.
 for(const [k,list] of site.walls.entries()){const body=[],cap=[];
  const quad=(a,b,c,d,out)=>out.push(...a,...b,...c,...a,...c,...d);
  for(let i=1;i<list.length;i++){const p=list[i-1],q=list[i];if(p.height<=.005&&q.height<=.005)continue;
   const P=(st,which,y)=>{const o=st[which];return[o[0],y,o[1]];},top=st=>Math.max(st.H1,st.parapetTop-.08),capTop=st=>Math.max(st.H1,st.parapetTop);
   quad(P(p,'inner',p.bottom),P(q,'inner',q.bottom),P(q,'inner',top(q)),P(p,'inner',top(p)),body);      // road face
   quad(P(q,'outer',q.bottom),P(p,'outer',p.bottom),P(p,'outer',top(p)),P(q,'outer',top(q)),body);      // hillside face
   quad(P(p,'inner',top(p)),P(q,'inner',top(q)),P(q,'inner',capTop(q)),P(p,'inner',capTop(p)),cap);
   quad(P(q,'outer',top(q)),P(p,'outer',top(p)),P(p,'outer',capTop(p)),P(q,'outer',capTop(q)),cap);
   quad(P(p,'inner',capTop(p)),P(q,'inner',capTop(q)),P(q,'outer',capTop(q)),P(p,'outer',capTop(p)),cap);}
  for(const st of [list[0],list.at(-1)])if(st.height>.005)quad([st.inner[0],st.bottom,st.inner[1]],[st.outer[0],st.bottom,st.outer[1]],[st.outer[0],st.parapetTop,st.outer[1]],[st.inner[0],st.parapetTop,st.inner[1]],body);
  const m=mesh(body,concrete,'biology-s01-retaining-wall-'+k);m.material.side=THREE.DoubleSide;blockers.push(m);
  if(cap.length){const c=mesh(cap,coping,'biology-s01-retaining-wall-coping-'+k);c.material.side=THREE.DoubleSide;blockers.push(c);}}
 // Earth face along the terrace's long sides: where the graded hillside ends above the terrace edge, close the slit down to below it.
 const ring=campus.bioConnection?.stairs?.ring;if(ring){const face=[];
  for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<15)continue;
   const n=Math.ceil(L/.5),at=k=>{const t=k/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t,top=terrain.height(x,z)+.02,bottom=Math.min(top,site.terraceLine(x,z))-1.2;return[[x,top,z],[x,bottom,z]];};
   for(let k=0;k<n;k++){const [p0,p1]=at(k),[q0,q1]=at(k+1);face.push(...p0,...p1,...q1,...p0,...q1,...q0);}}
  if(face.length){const m=mesh(face,new THREE.MeshStandardMaterial({color:0x7f9167,roughness:1,side:THREE.DoubleSide}),'biology-terrace-earth-face',false);m.renderOrder=0;}}
 return{site,blockers,footprints:site.footprints,heightAt:(x,z)=>{const h=site.heightAt(x,z);return h===null?null:h+.035;},blocked:(x,z,r,y)=>site.blocked(x,z,r,y)};
}
