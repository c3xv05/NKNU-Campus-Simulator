// Street lamps along the motor roads (illustrative: one every ~34 m, alternating sides; real lamp
// positions on campus are not surveyed). Glow is emissive + a faint additive light cone, no real lights,
// and everything is three InstancedMeshes so the cost is a handful of draw calls.
export function addStreetLamps(THREE,scene,{roads,heightAt,reject,spacing=34,minGap=15}){
 const spots=[];
 for(const road of roads){
  if(!(road.width>=4.5)||!road.line||road.line.length<2)continue;
  let carry=spacing*.5,side=spots.length%2?1:-1;
  for(let i=0;i+1<road.line.length;i++){
   const[ax,az]=road.line[i],[bx,bz]=road.line[i+1],len=Math.hypot(bx-ax,bz-az);if(!len)continue;
   const ux=(bx-ax)/len,uz=(bz-az)/len,nx=-uz,nz=ux;
   for(let d=carry;d<len;d+=spacing){
    side=-side;const off=road.width/2+.75;
    const x=ax+ux*d+nx*off*side,z=az+uz*d+nz*off*side;
    if(spots.some(s=>Math.hypot(s.x-x,s.z-z)<minGap)||reject(x,z))continue;
    // Arm points back over the carriageway.
    spots.push({x,z,y:heightAt(x,z),yaw:Math.atan2(-nx*side,-nz*side)});
   }
   carry=(carry-len)%spacing;if(carry<0)carry+=spacing;
  }
 }
 const group=new THREE.Group();group.name='street-lamps';scene.add(group);
 const POLE=5.6,ARM=1.1;
 const poleMat=new THREE.MeshStandardMaterial({color:0x7d8588,roughness:.6,metalness:.3});
 const headMat=new THREE.MeshStandardMaterial({color:0xe9e4d6,emissive:0xffd9a0,emissiveIntensity:0,roughness:.4});
 const coneMat=new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,fog:true});
 const pole=new THREE.CylinderGeometry(.06,.09,POLE,6);pole.translate(0,POLE/2,0);
 const arm=new THREE.BoxGeometry(.06,.06,ARM);arm.translate(0,POLE-.08,ARM/2-.05);
 const merged=mergeBoxes(THREE,[pole,arm]);
 const head=new THREE.BoxGeometry(.24,.1,.5);head.translate(0,POLE-.16,ARM-.05);
 const cone=new THREE.ConeGeometry(2.4,POLE-.3,18,6,true);cone.translate(0,(POLE-.3)/2,0);cone.translate(0,0,ARM-.05);
 // Additive blending: vertex colour fades from the lamp head (bright) to black at the ground, so the cone has no hard rim.
 {const p=cone.attributes.position,col=[];for(let i=0;i<p.count;i++){const v=Math.pow(Math.max(0,p.getY(i)/(POLE-.3)),1.6);col.push(v,v*.86,v*.62);}cone.setAttribute('color',new THREE.Float32BufferAttribute(col,3));}
 const poles=new THREE.InstancedMesh(merged,poleMat,spots.length),heads=new THREE.InstancedMesh(head,headMat,spots.length),cones=new THREE.InstancedMesh(cone,coneMat,spots.length);
 poles.castShadow=true;cones.visible=false;cones.renderOrder=2;
 const m=new THREE.Object3D();
 spots.forEach((s,i)=>{m.position.set(s.x,s.y,s.z);m.rotation.set(0,s.yaw,0);m.updateMatrix();poles.setMatrixAt(i,m.matrix);heads.setMatrixAt(i,m.matrix);cones.setMatrixAt(i,m.matrix);});
 group.add(poles,heads,cones);
 const cell=new Map(),key=(x,z)=>Math.floor(x/8)+','+Math.floor(z/8);
 for(const s of spots){const k=key(s.x,s.z);if(!cell.has(k))cell.set(k,[]);cell.get(k).push(s);}
 function blocked(x,z,r){const cx=Math.floor(x/8),cz=Math.floor(z/8);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const s of cell.get((cx+i)+','+(cz+j))||[])if(Math.hypot(s.x-x,s.z-z)<r+.1)return true;return false;}
 function setNight(n){headMat.emissiveIntensity=n*1.8;coneMat.opacity=n*.22;cones.visible=n>.05;}
 return{group,spots,blocked,setNight};
}
function mergeBoxes(THREE,list){
 // Minimal merge for non-indexed copies (avoids importing BufferGeometryUtils from the CDN).
 const pos=[],nor=[];
 for(const g of list){const n=g.index?g.toNonIndexed():g;pos.push(...n.attributes.position.array);nor.push(...n.attributes.normal.array);}
 const out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));out.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));return out;
}
