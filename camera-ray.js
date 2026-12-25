// "Is something between the walker and the follow camera?" The plain raycast tested every triangle of the merged interiors each frame
// (about 11 ms on a desktop, far more on an Intel laptop). Fixed obstacles go once into a 4 m ground grid; a ray only looks at its own cells.
// Obstacles that move (lift cabs, doors) are passed in `moving` and are raycast normally.
const CELL=4,SPLIT=48,MAX_CELLS=600;
export function createCameraRay(THREE,obstacles,moving=[]){
 const cells=new Map(),entries=[],live=[],proxy=new THREE.Mesh(),box=new THREE.Box3(),point=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),matrix=new THREE.Matrix4();
 let built=-1,stamp=0;
 const add=(entry,bb)=>{const x0=Math.floor(bb.min.x/CELL),x1=Math.floor(bb.max.x/CELL),z0=Math.floor(bb.min.z/CELL),z1=Math.floor(bb.max.z/CELL);
  if(!(x1-x0<MAX_CELLS)||!(z1-z0<MAX_CELLS)||(x1-x0+1)*(z1-z0+1)>MAX_CELLS)return false;
  entry.box=bb.clone().expandByScalar(.001);entry.stamp=0;entries.push(entry);for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){const k=x*65536+z;let l=cells.get(k);if(!l)cells.set(k,l=[]);l.push(entry);}return true;};
 function build(){
  built=obstacles.length;cells.clear();entries.length=0;live.length=0;const skip=new Set(moving);
  for(const mesh of obstacles){
   if(!mesh.isMesh||skip.has(mesh)||mesh.userData.moving){live.push(mesh);continue;}
   mesh.updateWorldMatrix(true,false);const g=mesh.geometry;if(!g.boundingBox)g.computeBoundingBox();
   if(mesh.isInstancedMesh){for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);matrix.premultiply(mesh.matrixWorld);box.copy(g.boundingBox).applyMatrix4(matrix);if(!add({mesh,matrix:matrix.clone()},box)){live.push(mesh);break;}}continue;}
   const p=g.attributes.position,index=g.index,n=(index?index.count:p.count)/3;
   if(n>SPLIT&&!Array.isArray(mesh.material)&&!mesh.isSkinnedMesh){
    for(let t=0;t<n;t++){box.makeEmpty();for(let k=0;k<3;k++)box.expandByPoint(point.fromBufferAttribute(p,index?index.getX(t*3+k):t*3+k).applyMatrix4(mesh.matrixWorld));if(!add({mesh,t},box)){live.push(mesh);break;}}
   }else{box.copy(g.boundingBox).applyMatrix4(mesh.matrixWorld);if(!add({mesh,matrix:mesh.matrixWorld.clone()},box))live.push(mesh);}
  }
 }
 /** Distance to the first obstacle on the raycaster's ray (within its far), or null. */
 function distance(raycaster){
  if(built!==obstacles.length)build();
  const ray=raycaster.ray,o=ray.origin,d=ray.direction,hits=[];let best=raycaster.far;stamp++;
  const ex=o.x+d.x*best,ez=o.z+d.z*best,x1=Math.floor(Math.max(o.x,ex)/CELL),z0=Math.floor(Math.min(o.z,ez)/CELL),z1=Math.floor(Math.max(o.z,ez)/CELL);let found=false;
  for(let x=Math.floor(Math.min(o.x,ex)/CELL);x<=x1;x++)for(let z=z0;z<=z1;z++)for(const e of cells.get(x*65536+z)||[]){
   if(e.stamp===stamp)continue;e.stamp=stamp;
   if(!e.box.containsPoint(o)&&(!ray.intersectBox(e.box,point)||point.distanceTo(o)>best))continue;
   if(e.matrix){proxy.geometry=e.mesh.geometry;proxy.material=e.mesh.material;proxy.matrixWorld=e.matrix;hits.length=0;proxy.raycast(raycaster,hits);for(const h of hits)if(h.distance<=best){best=h.distance;found=true;}continue;}
   const g=e.mesh.geometry,p=g.attributes.position,i=g.index,m=e.mesh.matrixWorld,at=(v,k)=>v.fromBufferAttribute(p,i?i.getX(e.t*3+k):e.t*3+k).applyMatrix4(m);at(a,0);at(b,1);at(c,2);
   const side=e.mesh.material.side,hit=side===THREE.BackSide?ray.intersectTriangle(c,b,a,true,point):ray.intersectTriangle(a,b,c,side!==THREE.DoubleSide,point);
   if(hit){const q=hit.distanceTo(o);if(q<=best&&q>=raycaster.near){best=q;found=true;}}
  }
  if(live.length){const h=raycaster.intersectObjects(live,false)[0];if(h&&h.distance<=best){best=h.distance;found=true;}}
  return found?best:null;
 }
 return{distance,build,stats:()=>({entries:entries.length,cells:cells.size,live:live.length})};
}
