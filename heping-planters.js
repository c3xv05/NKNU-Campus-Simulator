// Roundabout island, beds in the walks and brick bands at the roundabout (scripts/heping_roundabout.py → campus.json planters / decor).
// Plan shapes are from the NLSC 2024 orthophoto; heights, plants and colours are approximations.
export function addHepingPlanters(THREE,scene,data){
 const group=new THREE.Group();group.name='heping-roundabout';scene.add(group);
 const mat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.92,side:THREE.DoubleSide});
 const shape=ring=>{const s=new THREE.Shape();ring.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();return s;};
 for(const d of data.decor||[]){const pos=[];for(const t of d.triangles)for(const [x,z] of t)pos.push(x,.006,z);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(pos.map((_,i)=>i%3===1?1:0),3));
  const m=mat(d.color);Object.assign(m,{side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});const mesh=new THREE.Mesh(g,m);mesh.receiveShadow=true;group.add(mesh);}
 const wall=mat('#cfc8b8'),soil=mat('#7f9c6d'),hedge=mat('#5f7f58'),flower=mat('#b98a86'),stone=mat('#9a9c98');
 const add=(geometry,material,y=0)=>{geometry.rotateX(-Math.PI/2);const mesh=new THREE.Mesh(geometry,material);mesh.position.y=y;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;};
 for(const p of data.planters||[]){
  const h=p.height,n=p.ring.length,[cx,cz]=p.center||[p.ring.reduce((a,q)=>a+q[0],0)/n,p.ring.reduce((a,q)=>a+q[1],0)/n];
  const inner=p.ring.map(([x,z])=>{const l=Math.hypot(x-cx,z-cz),k=1-.32/l;return[cx+(x-cx)*k,cz+(z-cz)*k];});
  const rim=shape(p.ring);rim.holes.push(new THREE.Path(inner.map(([x,z])=>new THREE.Vector2(x,-z))));
  add(new THREE.ExtrudeGeometry(rim,{depth:h,bevelEnabled:false}),p.stone?stone:wall);
  if(!p.center){add(new THREE.ExtrudeGeometry(shape(inner),{depth:h+.14,bevelEnabled:false}),hedge);continue;}
  add(new THREE.ShapeGeometry(shape(inner)),soil,h-.06);
  add(new THREE.RingGeometry(p.flower[0],p.flower[1],40),flower,h-.04).position.set(cx,h-.04,cz);
  // Low clipped shrubs in the middle.
  const balls=new THREE.InstancedMesh(new THREE.SphereGeometry(1,10,7),hedge,9),m=new THREE.Matrix4();
  for(let i=0;i<9;i++){const a=i*Math.PI/4,r=i<8?2.9:0,k=i<8?.85:1.5;m.makeScale(k,k*.8,k).setPosition(cx+Math.cos(a)*r,h+k*.3,cz+Math.sin(a)*r);balls.setMatrixAt(i,m);}
  balls.castShadow=true;group.add(balls);
 }
 return group;
}
