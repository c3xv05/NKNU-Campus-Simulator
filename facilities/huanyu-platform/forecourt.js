// Furniture of Huanyu's S06 forecourt: tiled planter wall with the round seat, zigzag parapet and pillar, plants, lamp, paving materials.
// Layout: campus.huanyuAccess (scripts/build-huanyu-platform.py); sources and approximations: README.md.
import {ringDistance} from '../../planar.js';
import {railingMaterials,segmentDistance} from '../plaza-upper/railing.js';
export function pavingMaterials(THREE,tiles){
 const slab=(base,line)=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle=line;g.fillRect(0,0,128,128);for(let i=0;i<2;i++)for(let j=0;j<2;j++){const v=base+((i*5+j*3)%4)*4;g.fillStyle=`rgb(${v},${v+2},${v})`;g.fillRect(i*64+1,j*64+1,62,62);}
  const map=new THREE.CanvasTexture(c);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;return new THREE.MeshStandardMaterial({map,roughness:1,side:THREE.DoubleSide});};
 const plain=color=>new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide});
 return{terrace:tiles||plain(0xd8d8d0),bay:plain(0xc3c2b9),border:slab(112,'#5f6360'),strip:plain(0xcfcfc7),slab:slab(152,'#7f8380')};
}
export function addForecourt(THREE,group,a,heightAt){
 const M=railingMaterials(THREE),P=a.planter,tiled=[],tiledUv=[],cap=[],stone=[],soil=[],solids=[],segments=[];
 const quad=(o,a,b,c,e)=>o.push(...a,...b,...c,...a,...c,...e);
 const tile=(a,b,c,e,l,h0,h1,u=0)=>{quad(tiled,a,b,c,e);const k=2.5;tiledUv.push(u*k,h0*k,(u+l)*k,h0*k,(u+l)*k,h1*k,u*k,h0*k,(u+l)*k,h1*k,u*k,h1*k);};
 // A wall along a polyline: mitred sides, tiled faces, smooth coping. tops: absolute heights per point.
 const ribbon=(line,tops,width,{coping=.07,over=.03}={})=>{
  const side=(k,w)=>{const p=line[k],q=line[Math.max(0,k-1)],r=line[Math.min(line.length-1,k+1)],u=[p[0]-q[0],p[1]-q[1]],v=[r[0]-p[0],r[1]-p[1]],n=t=>{const l=Math.hypot(...t)||1;return[-t[1]/l,t[0]/l];},m=!k?n(v):k===line.length-1?n(u):[(n(u)[0]+n(v)[0]),(n(u)[1]+n(v)[1])],l=Math.hypot(...m),mx=m[0]/l,mz=m[1]/l,ref=k?n(u):n(v),s=w/Math.max(.45,mx*ref[0]+mz*ref[1]);return[[p[0]+mx*s,p[1]+mz*s],[p[0]-mx*s,p[1]-mz*s]];};
  let u=0;for(let k=1;k<line.length;k++){const l=Math.hypot(line[k][0]-line[k-1][0],line[k][1]-line[k-1][1]),A=side(k-1,width/2),B=side(k,width/2),C=side(k-1,width/2+over),D=side(k,width/2+over),y0=tops[k-1],y1=tops[k],f=i=>heightAt(...line[i])-.25;
   for(const s of [0,1])tile([A[s][0],f(k-1),A[s][1]],[B[s][0],f(k),B[s][1]],[B[s][0],y1-coping,B[s][1]],[A[s][0],y0-coping,A[s][1]],l,0,y1-f(k),u);
   for(const s of [0,1])quad(cap,[C[s][0],y0-coping,C[s][1]],[D[s][0],y1-coping,D[s][1]],[D[s][0],y1,D[s][1]],[C[s][0],y0,C[s][1]]);
   for(const [h0,h1]of [[y0,y1],[y0-coping,y1-coping]])quad(cap,[C[0][0],h0,C[0][1]],[D[0][0],h1,D[0][1]],[D[1][0],h1,D[1][1]],[C[1][0],h0,C[1][1]]);
   for(const [i,Q,E,y]of [[k-1,A,C,y0],[k,B,D,y1]])if(i===0||i===line.length-1){tile([Q[0][0],f(i),Q[0][1]],[Q[1][0],f(i),Q[1][1]],[Q[1][0],y-coping,Q[1][1]],[Q[0][0],y-coping,Q[0][1]],width,0,y-f(i));quad(cap,[E[0][0],y-coping,E[0][1]],[E[1][0],y-coping,E[1][1]],[E[1][0],y,E[1][1]],[E[0][0],y,E[0][1]]);}
   u+=l;segments.push([line[k-1],line[k],width/2]);}
 };
 // Planter wall: high at the drive, seat height round the arc, low towards the pillar.
 const w=P.wall,n=w.length,H=P.heights,lift=k=>!k?H.start:k===1?(H.arc+.1):k===n-1?H.end:H.arc;
 ribbon(w,w.map((p,k)=>heightAt(...p)+lift(k)),P.thickness,{coping:.09,over:.05});
 const back=[w[n-1],...P.back,w[0]];ribbon(back,back.map(p=>heightAt(...p)+P.backHeight),.2,{coping:.05,over:.02});
 {const pts=P.bed.map(p=>new THREE.Vector2(...p));for(const t of THREE.ShapeUtils.triangulateShape(pts,[]))for(const k of t)soil.push(P.bed[k][0],heightAt(...P.bed[k])+P.soil,P.bed[k][1]);}
 solids.push({ring:P.bed,h:P.soil+.3});
 // Zigzag end of the south parapet and its pillar.
 {const [p,q]=a.zigzag.line,at=t=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t],line=a.zigzag.profile.map(v=>at(v[0]));ribbon(line,a.zigzag.profile.map((v,k)=>heightAt(...line[k])+v[1]),.3,{coping:.06,over:.02});}
 {const {at:[x,z],size,height}=a.pillar,[cx,cz]=a.axis,s=size/2,c=[[-s,-s],[s,-s],[s,s],[-s,s]].map(([u,v])=>[x+cx*u-cz*v,z+cz*u+cx*v]),y=heightAt(x,z);for(let i=0;i<4;i++){const p=c[i],q=c[(i+1)%4];tile([p[0],y-.3,p[1]],[q[0],y-.3,q[1]],[q[0],y+height,q[1]],[p[0],y+height,p[1]],size,0,height+.3);}
  quad(cap,...c.map(p=>[p[0],y+height,p[1]]));solids.push({ring:c,h:height});}
 const add=(pos,material,name,uv,normals)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));if(normals)g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));else g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.name=name;m.castShadow=m.receiveShadow=true;group.add(m);return m;};
 const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide,...extra});
 const blockers=[add(tiled,M.base,'huanyu-forecourt-tiled-walls',tiledUv),add(cap,M.body,'huanyu-forecourt-coping'),add(soil,mat(0x6d6a48),'huanyu-forecourt-soil')];
 // Edge line of the motorcycle bay.
 {const y=[];for(let i=1;i<a.yellow.length;i++){const p=a.yellow[i-1],q=a.yellow[i],l=Math.hypot(q[0]-p[0],q[1]-p[1]),nx=-(q[1]-p[1])/l*.05,nz=(q[0]-p[0])/l*.05,m=Math.ceil(l/.6);for(let j=0;j<m;j++){const g=t=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t],[u,v]=[g(j/m),g((j+1)/m)],c=([x,z],s)=>[x+nx*s,heightAt(x,z)+.022,z+nz*s];quad(y,c(u,-1),c(v,-1),c(v,1),c(u,1));}}add(y,mat(0xc79a3f),'huanyu-forecourt-yellow-line').castShadow=false;}
 // Plants: small feather palms, a croton and shrubs. One merged mesh per colour.
 const fronds=[],trunks=[],leaves={croton:[[],[]],bronze:[[],[]],shrub:[[],[]]},trees=[];
 P.plants.forEach(([kind,x,z,s],i)=>{const y=heightAt(x,z)+P.soil;
  if(kind==='palm'){const g=new THREE.CylinderGeometry(.09*s,.16*s,1.3*s,7).toNonIndexed();g.translate(x,y+.6*s,z);trunks.push(...g.attributes.position.array);g.dispose();trees.push([x,z,.2]);
   for(let k=0;k<11;k++){const t=k*2.399+i,len=(1.9+.3*Math.sin(k*2.1))*s,up=.5+.5*((k*7)%5)/4,rib=u=>[x+Math.cos(t)*len*u,y+s*(1.25+2.5*up*u-2.1*u*u),z+Math.sin(t)*len*u],px=-Math.sin(t),pz=Math.cos(t),wide=u=>.34*s*Math.sin(Math.PI*Math.min(1,.12+u*.88)),N=6;
    for(let j=0;j<N;j++){const u0=j/N,u1=(j+1)/N,p=rib(u0),q=rib(u1),e=(r,u,d)=>[r[0]+px*wide(u)*d,r[1]-wide(u)*.45,r[2]+pz*wide(u)*d];for(const d of [-1,1])quad(fronds,p,q,e(q,u1,d),e(p,u0,d));}}
  }else for(let k=0;k<15;k++){const t=k*2.399,h=k?.25+1.05*((k*5)%14)/13:.7,r=k?s*.55*Math.sqrt(Math.max(.1,1-((h-.6)/.85)**2)):0,g=new THREE.SphereGeometry(s*(k?.32:.82),7,5).toNonIndexed();g.scale(1,.85,1);g.translate(x+Math.cos(t)*r,y+s*h,z+Math.sin(t)*r);const into=leaves[kind==='croton'&&k%3===1?'bronze':kind];into[0].push(...g.attributes.position.array);into[1].push(...g.attributes.normal.array);g.dispose();if(!k)trees.push([x,z,.45*s]);}});
 add(trunks,mat(0x80664c),'huanyu-forecourt-palm-trunks');add(fronds,mat(0x7f9a4a),'huanyu-forecourt-palm-fronds');for(const [k,color]of [['croton',0xa9853c],['bronze',0x8a5a38],['shrub',0x7e9a63]])add(leaves[k][0],mat(color),'huanyu-forecourt-'+k,null,leaves[k][1]);
 {const [x,z]=P.lamp,y=heightAt(x,z)+P.soil,o=[],push=(g,h)=>{const m=g.toNonIndexed();m.translate(x,y+h,z);o.push(...m.attributes.position.array);};push(new THREE.CylinderGeometry(.045,.07,3.3,8),1.65);push(new THREE.CylinderGeometry(.2,.1,.06,6),3.32);push(new THREE.ConeGeometry(.24,.22,6),3.86);add(o,mat(0x35393a),'huanyu-forecourt-lamp-post');const g=new THREE.CylinderGeometry(.19,.11,.4,6);g.translate(x,y+3.55,z);const m=new THREE.Mesh(g,mat(0xf0e8cf,{emissive:0x3a352a}));m.name='huanyu-forecourt-lamp';group.add(m);}
 return{blockers,blocked(x,z,r){return segments.some(([p,q,h])=>segmentDistance(x,z,p,q)<h+r)||solids.some(s=>ringDistance(x,z,s.ring)<r);}};
}
