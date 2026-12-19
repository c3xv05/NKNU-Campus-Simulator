// 文萃樓停車場（data/wencui-site.js）：下車處往東北的車道與東北端停車場，鋪面貼地形、白色停車格線、東南與東北側路緣。
import {wencuiLot,wencuiLotStalls,wencuiLotTriangles,wencuiLotKerbs,wencuiCanopy} from '../../data/wencui-site.js';
import {lotSurface,lotLevel,createWencuiStair} from './surface.js';
import {wencuiStair as S} from '../../data/wencui-site.js';
export function addWencuiLot(THREE,group,terrain){
 const top=(x,z)=>lotSurface(x,z,terrain.height(x,z),terrain.datum),pos=[];for(const t of wencuiLotTriangles)for(const [x,z] of t)pos.push(x,top(x,z),z);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
 const asphalt=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x3f4446,roughness:.95,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1}));asphalt.name='wencui-lot';asphalt.receiveShadow=true;group.add(asphalt);
 const strip=[],stripe=(a,b,w,lift)=>{const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=-dz/len*w/2,nz=dx/len*w/2,n=Math.max(1,Math.ceil(len));for(let i=0;i<n;i++){const p=[a[0]+dx*i/n,a[1]+dz*i/n],q=[a[0]+dx*(i+1)/n,a[1]+dz*(i+1)/n],v=[[p[0]+nx,p[1]+nz],[p[0]-nx,p[1]-nz],[q[0]-nx,q[1]-nz],[q[0]+nx,q[1]+nz]].map(([x,z])=>[x,top(x,z)-.035+lift,z]);strip.push(...v[0],...v[1],...v[2],...v[0],...v[2],...v[3]);}};
 // Stall lines: the two long sides of every bay, and the back line.
 for(const [a,b,c,d] of wencuiLotStalls){stripe(a,b,.12,.05);stripe(d,c,.12,.05);stripe(a,d,.12,.05);}
 const lines=new THREE.BufferGeometry();lines.setAttribute('position',new THREE.Float32BufferAttribute(strip,3));lines.computeVertexNormals();
 const paint=new THREE.Mesh(lines,new THREE.MeshStandardMaterial({color:0xe8e4d8,roughness:.8,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}));paint.name='wencui-lot-lines';group.add(paint);
 // Low concrete kerb along the south-east edge of the lane and the north-east end (white in the 2023 orthophoto).
 const kerb=new THREE.MeshStandardMaterial({color:0xd8d4c8,roughness:.9});
 for(const [a,b] of wencuiLotKerbs){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,y=lotLevel(mx,mz,terrain.datum);const m=new THREE.Mesh(new THREE.BoxGeometry(len,.45,.18),kerb);m.position.set(mx,y+.1,mz);m.rotation.y=-Math.atan2(dz,dx);m.name='wencui-lot-kerb';group.add(m);}
 // White retaining face wherever the ground outside an edge falls below the paved top (the 2023 orthophoto shows white walls/kerbs there).
 const face=[],level=lotLevel(0,0,terrain.datum);
 for(let i=0;i<wencuiLot.length;i++){const a=wencuiLot[i],b=wencuiLot[(i+1)%wencuiLot.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(len/.5)),ox=(b[1]-a[1])/len*.12,oz=-(b[0]-a[0])/len*.12;
  for(let k=0;k<n;k++){const p=[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],q=[a[0]+(b[0]-a[0])*(k+1)/n,a[1]+(b[1]-a[1])*(k+1)/n];
   const low=Math.min(terrain.height(p[0]+ox,p[1]+oz),terrain.height(q[0]+ox,q[1]+oz),terrain.height(p[0]-ox,p[1]-oz),terrain.height(q[0]-ox,q[1]-oz))-.1;if(low>level-.02)continue;
   const t=level+.035;face.push(p[0],low,p[1],q[0],low,q[1],q[0],t,q[1],p[0],low,p[1],q[0],t,q[1],p[0],t,p[1]);}}
 if(face.length){const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.Float32BufferAttribute(face,3));fg.computeVertexNormals();const fm=new THREE.Mesh(fg,new THREE.MeshStandardMaterial({color:0xd8d4c8,roughness:.9,side:THREE.DoubleSide}));fm.name='wencui-lot-edge';group.add(fm);}
}
// 文萃樓東南面有屋頂的下車處（使用者 2026-12-18）：外側兩根柱、平屋頂貼建築東南面；淨高 3.6 m 為模型近似。
export function addWencuiCanopy(THREE,group,terrain){
 const [a,b,c,d]=wencuiCanopy,ground=Math.max(...wencuiCanopy.map(([x,z])=>terrain.height(x,z))),under=ground+3.6,thick=.35;
 const ux=b[0]-a[0],uz=b[1]-a[1],len=Math.hypot(ux,uz),vx=d[0]-a[0],vz=d[1]-a[1],depth=Math.hypot(vx,vz),cx=(a[0]+c[0])/2,cz=(a[1]+c[1])/2,yaw=-Math.atan2(uz,ux);
 const mat=new THREE.MeshStandardMaterial({color:0xdfd9ce,roughness:.85}),edge=new THREE.MeshStandardMaterial({color:0xad7763,roughness:.9});
 const roof=new THREE.Mesh(new THREE.BoxGeometry(len,thick,depth),mat);roof.position.set(cx,under+thick/2,cz);roof.rotation.y=yaw;roof.castShadow=roof.receiveShadow=true;roof.name='wencui-canopy-roof';group.add(roof);
 // Fascia band in the building's brick colour along the three free edges.
 const fascia=new THREE.Mesh(new THREE.BoxGeometry(len+.1,.28,depth+.1),edge);fascia.position.set(cx,under+thick+.14,cz);fascia.rotation.y=yaw;fascia.scale.set(1,1,1);fascia.name='wencui-canopy-fascia';group.add(fascia);
 const cap=new THREE.Mesh(new THREE.BoxGeometry(len-.3,.3,depth-.3),mat);cap.position.set(cx,under+thick+.16,cz);cap.rotation.y=yaw;group.add(cap);
 // Entrance doors on the facade under the canopy and the name sign standing on the outer edge
 // (the building's generic porch is turned off with showEntrance:false because it would sit at the facade midpoint, not here).
 const doorBase=Math.max(terrain.height(a[0],a[1]),terrain.height(b[0],b[1])),nx=vx/depth,nz=vz/depth,mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
 const door=new THREE.Mesh(new THREE.BoxGeometry(5.2,2.7,.2),new THREE.MeshStandardMaterial({color:0x2f3a3d,roughness:.4,metalness:.2}));door.position.set(mid[0]+nx*.12,doorBase+1.35,mid[1]+nz*.12);door.rotation.y=yaw;door.name='wencui-entrance-door';group.add(door);
 for(const t of [-3,3]){const post=new THREE.Mesh(new THREE.BoxGeometry(.4,3.2,.5),mat);post.position.set(mid[0]+ux/len*t+nx*.25,doorBase+1.6,mid[1]+uz/len*t+nz*.25);post.rotation.y=yaw;group.add(post);}
 if(typeof document!=='undefined'){const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;const ctx=canvas.getContext('2d');ctx.fillStyle='#8e8d80';ctx.fillRect(0,0,1024,256);ctx.fillStyle='#e9cb83';ctx.textAlign='center';ctx.font='bold 120px serif';ctx.fillText('文萃樓',512,170);const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(4.8,1.2),new THREE.MeshBasicMaterial({map:tex}));const ox=(d[0]+c[0])/2+nx*.08,oz=(d[1]+c[1])/2+nz*.08;sign.position.set(ox,under+thick+.95,oz);sign.rotation.y=Math.atan2(nx,nz);sign.name='wencui-canopy-sign';group.add(sign);
  const back=new THREE.Mesh(new THREE.BoxGeometry(5,1.3,.12),mat);back.position.set(ox-nx*.08,under+thick+.95,oz-nz*.08);back.rotation.y=yaw;group.add(back);}
 for(const t of [.03,.97]){const x=d[0]+ux*t-vx/depth*.3,z=d[1]+uz*t-vz/depth*.3,y0=terrain.height(x,z)-.2,h=under-y0;const col=new THREE.Mesh(new THREE.BoxGeometry(.4,h,.4),mat);col.position.set(x,y0+h/2,z);col.rotation.y=yaw;col.castShadow=true;col.name='wencui-canopy-column';group.add(col);}
}
// 文萃樓門口往 S06 的階梯（data/wencui-site.js wencuiStair）：屋頂下的平台、一段直階梯、往 S06 的平鋪步道，皆為實心混凝土塊（底部埋入地面）。
export function addWencuiStair(THREE,group,terrain,network){
 const st=createWencuiStair(terrain,network),u=S.axis,W=st.W,yaw=-Math.atan2(u[1],u[0]),half=S.width/2;
 const tread=new THREE.MeshStandardMaterial({color:0xc9c5b8,roughness:.95}),edge=new THREE.MeshStandardMaterial({color:0x9a9b92,roughness:.95}),wallMat=new THREE.MeshStandardMaterial({color:0xd8d3c6,roughness:.9}),capMat=new THREE.MeshStandardMaterial({color:0xb8b2a4,roughness:.85});
 // a0..a1 across the width, b0..b1 down the stair; solid down to just below the lowest ground under it.
 const block=(a0,a1,b0,b1,top,mat,name)=>{const corners=[W(a0,b0),W(a1,b0),W(a1,b1),W(a0,b1)],base=Math.min(...corners.map(([x,z])=>terrain.height(x,z)))-.35,[x,z]=W((a0+a1)/2,(b0+b1)/2),h=top-base;
  const m=new THREE.Mesh(new THREE.BoxGeometry(a1-a0,h,b1-b0),mat);m.position.set(x,base+h/2,z);m.rotation.y=yaw;m.receiveShadow=true;m.castShadow=true;m.name=name;group.add(m);};
 const A0=S.along-half,A1=S.along+half;
 block(A0,A1,S.start,st.landingEnd,st.top+.035,tread,'wencui-stair-landing');
 st.risers.forEach((r,k)=>{if(k===st.risers.length-1)return;const next=st.risers[k+1];block(A0,A1,r,next,st.level(r)+.035,tread,k===st.n1-1?'wencui-stair-rest':'wencui-stair-tread');});
 // Thin dark nosing strip on each riser edge, so the steps read from a distance.
 st.risers.forEach(r=>{const[x,z]=W(S.along,r),m=new THREE.Mesh(new THREE.BoxGeometry(S.width-2*S.wall.thickness,.04,.06),edge);m.position.set(x,st.level(r-.01)+.035-.015,z);m.rotation.y=yaw;group.add(m);});
 // Bottom walk: 0.5 m strips, each to S06's kerb.
 st.edges.forEach((e,i)=>{const a0=Math.max(A0,A0+(i-.5)*.5),a1=Math.min(A1,A0+(i+.5)*.5);if(a1-a0<.01)return;for(let b=st.flightEnd;b<e-1e-6;b+=3)block(a0,a1,b,Math.min(e+.15,b+3),st.bottom+.035,tread,'wencui-stair-walk');});
 // Parapets (扶手矮牆): a side profile through the nosings, wall.height high, extruded across its thickness; base below the ground.
 const basis=new THREE.Matrix4().makeBasis(new THREE.Vector3(-u[1],0,u[0]),new THREE.Vector3(0,1,0),new THREE.Vector3(-u[0],0,-u[1]));
 for(const w of st.walls){
  const shape=new THREE.Shape(),bs=[];for(let b=w.b0;b<w.b1;b+=.25)bs.push(b);bs.push(w.b1);
  const lowAt=b=>Math.min(...[w.a-S.wall.thickness/2-.2,w.a+S.wall.thickness/2+.2].map(a=>terrain.height(...W(a,b))),st.level(b))-.35;
  shape.moveTo(bs[0],st.wallTop(bs[0]));for(const b of bs.slice(1))shape.lineTo(b,st.wallTop(b));for(const b of bs.slice().reverse())shape.lineTo(b,lowAt(b));
  const g=new THREE.ExtrudeGeometry(shape,{depth:S.wall.thickness,bevelEnabled:false});g.applyMatrix4(basis);
  const m=new THREE.Mesh(g,wallMat),[x,z]=W(w.a+S.wall.thickness/2,0);m.position.set(x,0,z);m.castShadow=true;m.receiveShadow=true;m.name='wencui-stair-parapet';group.add(m);
  // Cap strip along the top.
  const cap=new THREE.Shape();cap.moveTo(bs[0],st.wallTop(bs[0])+.04);for(const b of bs.slice(1))cap.lineTo(b,st.wallTop(b)+.04);for(const b of bs.slice().reverse())cap.lineTo(b,st.wallTop(b)-.03);
  const cg=new THREE.ExtrudeGeometry(cap,{depth:S.wall.thickness+.06,bevelEnabled:false});cg.applyMatrix4(basis);const cm=new THREE.Mesh(cg,capMat),[cx,cz]=W(w.a+S.wall.thickness/2+.03,0);cm.position.set(cx,0,cz);cm.castShadow=true;cm.name='wencui-stair-parapet-cap';group.add(cm);
 }
 return st;
}
