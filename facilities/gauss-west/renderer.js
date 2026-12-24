import {createGaussWest} from './surface.js';
import {createCorridorGround} from '../campus-corridors/surface.js';
import {coverAt} from '../../landcover.js';
export function addGaussWest(THREE,group,campus,terrain,network){
 // The S32 soil blend equals the terrain 3 m away from the paving, so its height function serves the whole free edge.
 const soil=campus.gaussWestBank&&createCorridorGround(campus,terrain,network).surfaces.find(s=>s.id==='courtyard-s32-soil-blend');
 const site=createGaussWest(campus,terrain,campus.gaussWestBank,soil?.profile),blockers=[];
 if(site.triangles.length){
  const positions=[],colors=[],normals=[];
  for(const t of site.triangles){let [a,b,c]=t;if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0)[b,c]=[c,b];
   for(const [x,z] of [a,b,c]){const e=.15,color=new THREE.Color(({forest:0x65815a,flowers:0x9d9270,weeds:0x8d9c66})[coverAt(x,z)]||0x85bb78).multiplyScalar(1+Math.sin(x*.31+z*.19)*.025),
     normal=new THREE.Vector3(-(site.profile(x+e,z)-site.profile(x-e,z))/(2*e),1,-(site.profile(x,z+e)-site.profile(x,z-e))/(2*e)).normalize();
    positions.push(x,site.profile(x,z),z);colors.push(color.r,color.g,color.b);normals.push(normal.x,normal.y,normal.z);}}
  const g=new THREE.BufferGeometry();for(const [k,v] of [['position',positions],['color',colors],['normal',normals]])g.setAttribute(k,new THREE.Float32BufferAttribute(v,3));
  const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,vertexColors:true}));m.name='gauss-west-bank';m.receiveShadow=true;group.add(m);blockers.push(m);
 }
 return{site,blockers,footprints:site.footprints,heightAt:(x,z)=>{const h=site.heightAt(x,z);return h===null?null:h+.035;}};
}
