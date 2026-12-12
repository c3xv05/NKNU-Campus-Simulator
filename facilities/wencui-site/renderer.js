// 文萃樓東北側瀝青停車場（data/wencui-site.js）：鋪面貼地形、白色停車格線與東北／東南側路緣。
import {wencuiLot,wencuiLotStalls,wencuiLotTriangles} from '../../data/wencui-site.js';
export function addWencuiLot(THREE,group,terrain){
 const pos=[];for(const t of wencuiLotTriangles)for(const [x,z] of t)pos.push(x,terrain.height(x,z)+.035,z);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
 const asphalt=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x3f4446,roughness:.95,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1}));asphalt.name='wencui-lot';asphalt.receiveShadow=true;group.add(asphalt);
 const strip=[],stripe=(a,b,w,lift)=>{const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=-dz/len*w/2,nz=dx/len*w/2,n=Math.max(1,Math.ceil(len));for(let i=0;i<n;i++){const p=[a[0]+dx*i/n,a[1]+dz*i/n],q=[a[0]+dx*(i+1)/n,a[1]+dz*(i+1)/n],v=[[p[0]+nx,p[1]+nz],[p[0]-nx,p[1]-nz],[q[0]-nx,q[1]-nz],[q[0]+nx,q[1]+nz]].map(([x,z])=>[x,terrain.height(x,z)+lift,z]);strip.push(...v[0],...v[1],...v[2],...v[0],...v[2],...v[3]);}};
 // Stall lines: the two long sides of every bay, and the back line.
 for(const [a,b,c,d] of wencuiLotStalls){stripe(a,b,.12,.05);stripe(d,c,.12,.05);stripe(a,d,.12,.05);}
 const lines=new THREE.BufferGeometry();lines.setAttribute('position',new THREE.Float32BufferAttribute(strip,3));lines.computeVertexNormals();
 const paint=new THREE.Mesh(lines,new THREE.MeshStandardMaterial({color:0xe8e4d8,roughness:.8,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}));paint.name='wencui-lot-lines';group.add(paint);
 // Low concrete kerb along the north-east and south-east edges (white in the 2023 orthophoto).
 const kerb=new THREE.MeshStandardMaterial({color:0xd8d4c8,roughness:.9});
 for(const [a,b] of [[wencuiLot[0],wencuiLot[1]],[wencuiLot[1],wencuiLot[2]],[wencuiLot[2],wencuiLot[3]]]){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,y=Math.min(terrain.height(a[0],a[1]),terrain.height(b[0],b[1]),terrain.height(mx,mz));const m=new THREE.Mesh(new THREE.BoxGeometry(len,.45,.18),kerb);m.position.set(mx,y+.1,mz);m.rotation.y=-Math.atan2(dz,dx);m.name='wencui-lot-kerb';group.add(m);}
}
