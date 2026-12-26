// Roofs, columns and solar panels of the court halls (facilities/sports-courts/layout.json "halls").
// Pure geometry first (shared with tests); every height is a model estimate, plan outlines come from the 2023 orthophoto.
const span=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
const refine=(stops,step)=>stops.slice(1).flatMap((b,i)=>span(stops[i],b,Math.max(1,Math.ceil((b-stops[i])/step))).slice(i?1:0));
// Height above the hall's floor at (along, across).
export function hallProfile(hall){
 const [lo,hi,left,right]=hall.roof;
 if(hall.form==='shed')return a=>hall.eave+hall.rise*(a-lo)/(hi-lo);
 if(hall.form==='arch')return(a,b)=>{const t=(a-(lo+hi)/2)/((hi-lo)/2),fold=(b-left)/(right-left)*hall.bays%1;return hall.eave+hall.rise*(1-t*t)+.3*(1-Math.abs(fold*2-1));};
 // gables: one ridge or several bays with valleys halfway between the ridges
 const ridges=[...hall.ridges].sort((a,b)=>a-b),valleys=[left,...ridges.slice(1).map((r,i)=>(r+ridges[i])/2),right];
 return(a,b)=>{const i=Math.max(0,Math.min(ridges.length-1,valleys.findIndex(v=>v>=b)-1)),r=ridges[i],edge=b<r?valleys[i]:valleys[i+1];return hall.eave+hall.rise*(1-Math.min(1,Math.abs(b-r)/Math.abs(edge-r)));};
}
export function hallGrid(hall){
 const [lo,hi,left,right]=hall.roof;
 if(hall.form==='arch')return{along:span(lo,hi,14),across:span(left,right,hall.bays*2)};
 if(hall.form==='shed')return{along:[lo,hi],across:[left,right]};
 const ridges=[...hall.ridges].sort((a,b)=>a-b);
 return{along:[lo,hi],across:[left,...ridges.flatMap((r,i)=>i?[(r+ridges[i-1])/2,r]:[r]),right]};
}
export const hallColumns=hall=>hall.columns.along.flatMap(a=>hall.columns.across.map(b=>[a,b]));
export function addSportsHalls(THREE,group,campus,terrain){
 const roofs=[],columns=[],blockers=[],steel=new THREE.MeshStandardMaterial({color:0x8f9e97,roughness:.8}),dummy=new THREE.Object3D();
 for(const hall of campus.sportsHalls||[]){
  const owner=[...campus.courts,...campus.buildings].find(a=>a.osm===(hall.building??hall.courts[0])),base=terrain.platformHeight(owner)+(hall.building?0:.07),u=hall.axis,v=[-u[1],u[0]],yaw=Math.atan2(-u[1],u[0]);
  const [lo,hi,left,right]=hall.roof,profile=hallProfile(hall),grid=hallGrid(hall);
  // The basketball roof's two gable ends bow outwards in the photo.
  const bow=(a,b)=>hall.bulge?b+(b===left?-1:b===right?1:0)*hall.bulge*(1-((a-(lo+hi)/2)/((hi-lo)/2))**2):b;
  const at=(a,b,dy=0,q=b)=>[a*u[0]+q*v[0],base+profile(a,Math.max(left,Math.min(right,b)))+dy,a*u[1]+q*v[1]];
  const top=[],under=[],edge=[];
  for(let i=1;i<grid.along.length;i++)for(let j=1;j<grid.across.length;j++){
   const [a,c]=[grid.along[i-1],grid.along[i]],[b,d]=[grid.across[j-1],grid.across[j]],q=(x,y,dy)=>at(x,y,dy,bow(x,y)),p=[q(a,b,0),q(a,d,0),q(c,b,0),q(c,d,0)],s=[q(a,b,-.18),q(a,d,-.18),q(c,b,-.18),q(c,d,-.18)];
   top.push(...p[0],...p[1],...p[2],...p[2],...p[1],...p[3]);under.push(...s[0],...s[2],...s[1],...s[2],...s[3],...s[1]);
   const rim=(m,n)=>edge.push(...p[m],...p[n],...s[m],...s[m],...p[n],...s[n]);
   if(i===1)rim(0,1);if(i===grid.along.length-1)rim(2,3);if(j===1)rim(0,2);if(j===grid.across.length-1)rim(1,3);
  }
  const material=(color,options={})=>new THREE.MeshStandardMaterial({color,roughness:.75,...options}),meshes=[];
  const mesh=(positions,mat,name)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();const m=new THREE.Mesh(g,mat);m.name=name;group.add(m);meshes.push(m);return m;};
  const canopy=mesh(top,material(hall.color,{side:THREE.DoubleSide}),'canopy-'+hall.id);canopy.castShadow=true;blockers.push(canopy);
  mesh(under,material(0xd5d9cc,{emissive:0x5f645a}),'canopy-underside-'+hall.id);mesh(edge,material(0x93a48b,{side:THREE.DoubleSide}),'canopy-edge-'+hall.id);
  if(hall.solar){
   const cells=[],frames=[],lift=.12;
   for(const [r0,r1]of hall.solar.rows)for(const mid of hall.solar.across){
    const w=hall.solar.width/2,rows=span(r0,r1,Math.max(1,Math.round((r1-r0)/2)));
    // Racks span the folded sheets, so a panel strip follows the roof only along its length.
    const y=a=>Math.max(...[-w,0,w].map(k=>profile(a,mid+k)))+lift,p=(a,b,dy=0)=>[a*u[0]+b*v[0],base+y(a)+dy,a*u[1]+b*v[1]];
    for(let i=1;i<rows.length;i++){const a=rows[i-1],c=rows[i];cells.push(...p(a,mid-w),...p(a,mid+w),...p(c,mid-w),...p(c,mid-w),...p(a,mid+w),...p(c,mid+w));for(const [m,n]of[[[a,mid-w],[a,mid+w]],[[a,mid-w],[c,mid-w]],[[a,mid+w],[c,mid+w]],[[a,mid],[c,mid]]])frames.push(...p(...m,.02),...p(...n,.02));}
   }
   const panels=mesh(cells,material(0x33465a,{roughness:.35,metalness:.25,side:THREE.DoubleSide}),'canopy-solar-'+hall.id);panels.castShadow=true;
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(frames,3));const lines=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xa9b7bd}));lines.name='canopy-solar-frames-'+hall.id;group.add(lines);meshes.push(lines);
  }
  // Columns up to the underside, with a beam along every column line.
  const boxes=[],beam=(p,q,size)=>{const a=new THREE.Vector3(...p),b=new THREE.Vector3(...q),d=b.clone().sub(a),length=d.length();if(length<.05)return;dummy.position.copy(a).add(b).multiplyScalar(.5);dummy.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),d.normalize());dummy.scale.set(length,size,size);dummy.updateMatrix();boxes.push(dummy.matrix.clone());};
  for(const [a,b]of hallColumns(hall)){const h=profile(a,b)-.2,x=a*u[0]+b*v[0],z=a*u[1]+b*v[1];dummy.position.set(x,base+h/2,z);dummy.rotation.set(0,yaw,0);dummy.scale.set(.3,h,.3);dummy.updateMatrix();boxes.push(dummy.matrix.clone());columns.push({x,z,radius:.22});}
  const under2=(a,b)=>at(a,b,-.32);
  for(const a of hall.columns.along){const stops=hall.form==='gable'?grid.across:[left,right];for(let i=1;i<stops.length;i++)beam(under2(a,stops[i-1]),under2(a,stops[i]),.22);}
  for(const b of hall.columns.across){const stops=hall.form==='arch'?refine([lo,hi],4):[lo,hi];for(let i=1;i<stops.length;i++)beam(under2(stops[i-1],b),under2(stops[i],b),.18);}
  const frame=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),steel,boxes.length);boxes.forEach((m,i)=>frame.setMatrixAt(i,m));frame.name='hall-frame-'+hall.id;frame.castShadow=true;frame.computeBoundingSphere();group.add(frame);
  roofs.push({id:hall.id,meshes,top:base+hall.eave+Math.max(0,hall.rise),shades:!hall.building});
 }
 // Seen from well above, a court roof fades so the courts stay readable (user-accepted since 2026-11); from the higher road beside it stays solid.
 return{roofs,columns,blockers,update(camera){for(const roof of roofs){const above=!!camera&&roof.shades&&camera.y>roof.top+10;if(roof.above===above)continue;roof.above=above;for(const m of roof.meshes){m.material.transparent=above;m.material.opacity=above?.16:1;m.material.depthWrite=!above;m.material.needsUpdate=true;if(m.name.startsWith('canopy-'+roof.id)||m.name.startsWith('canopy-solar-'+roof.id))m.castShadow=!above;}}}};
}
