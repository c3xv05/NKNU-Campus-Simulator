// The covered corner of the lower central plaza between Huanyu's lecture hall 101 and Zhili's lobby (user photo 2026-12-24, README.md):
// glazed porch over 101's side stair, slatted ceiling, concrete edge with brick infill, columns and roller grille.
// Zhili drawing metres [u, v] and heights above the lower plaza. Doors, walls and columns stand where the 1F sheets draw them.
// Placement of the Zhili drawing (transform in buildings/zhili/interior.json; tests/plaza-nook.mjs keeps them equal).
export const T={a:-.3360888,b:-.9418303,tx:-165.8424046,tz:-211.7905042};
export const NOOK={
 porch:{u:[5.59,7.92],v:[9.75,15.49],panel:1.05,eave:2.2,top:2.66,bays:4,wall:.07},
 eave:{v:[3.95,14.74],section:[[7.92,3.12],[6.48,3.12],[5.72,4.74],[5.72,4.82],[6.02,4.82],[6.4,3.98],[6.5,3.34],[7.92,3.34]]},
 edge:{u:[7.2,7.82],v:[14.74,20.58],beam:[2.72,3.64],top:4.6,posts:[14.87,16.25,17.65,19.05,20.45],pipe:.16},
 ceiling:{u:[7.7,11.15],v:[15.5,20.56],h:2.78},
 columns:[[1.22,20.05,1.7,20.62],[6.15,20.05,6.85,20.62]],
 podiumBeam:{u:[1.2,7.4],v:[20.12,20.6],h:[2.72,3.5]},
 grille:{u:11.1,v:[17.16,18.88],h:[.03,2.76]}
};
export function addPlazaNook(THREE,group,lower){
 const N=NOOK,W=(u,v,h)=>[T.a*u-T.b*v+T.tx,lower+h,T.b*u+T.a*v+T.tz],blockers=[];
 const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide,...extra});
 const quad=(o,a,b,c,d)=>o.push(...a,...b,...c,...a,...c,...d);
 const box=(o,[u0,v0,u1,v1],h0,h1)=>{const c=h=>[W(u0,v0,h),W(u1,v0,h),W(u1,v1,h),W(u0,v1,h)],b=c(h0),t=c(h1);for(let i=0;i<4;i++)quad(o,b[i],b[(i+1)%4],t[(i+1)%4],t[i]);quad(o,...b);quad(o,...t);};
 // A closed [u, h] section swept along v.
 const sweep=(o,section,v0,v1)=>{section.forEach(([u,h],i)=>{const [p,q]=section[(i+1)%section.length];quad(o,W(u,v0,h),W(p,v0,q),W(p,v1,q),W(u,v1,h));});
  for(const v of [v0,v1])for(const t of THREE.ShapeUtils.triangulateShape(section.map(p=>new THREE.Vector2(...p)),[]))for(const i of t)o.push(...W(section[i][0],v,section[i][1]));};
 const add=(pos,material,name,uv)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.name='plaza-nook-'+name;m.castShadow=m.receiveShadow=true;group.add(m);blockers.push(m);return m;};
 const concrete=[],brick=[],metal=[],panel=[],dark=[];
 // Glazed porch: aluminium frame, metal panels below, dark glazing above and a curved dark roof; the stair side (low v) stays open.
 {const P=N.porch,[u0,u1]=P.u,[v0,v1]=P.v,w=P.wall,step=(v1-v0)/P.bays;
  box(panel,[u0+.02,v0,u0+w-.02,v1],.02,P.panel);box(panel,[u0,v1-w+.02,u1,v1-.02],.02,P.panel);
  box(dark,[u0+.025,v0,u0+w-.025,v1],P.panel,P.eave);box(dark,[u0,v1-w+.025,u1,v1-.025],P.panel,P.eave);
  for(let i=0;i<=P.bays;i++){const v=Math.min(v1-w,v0+step*i);box(metal,[u0,v,u0+w,v+w],0,P.eave);if(i<P.bays)box(metal,[u0+.012,v+step/2,u0+w-.012,v+step/2+.03],.02,P.panel);}
  for(const v of [v0,v1-w])box(metal,[u1-w,v,u1,v+w],0,P.eave);
  for(const [h,t]of [[P.panel-.03,.06],[P.eave-.05,.09],[0,.06]]){box(metal,[u0-.006,v0,u0+w+.006,v1+.006],h,h+t);box(metal,[u0,v1-w-.006,u1,v1+.006],h,h+t);}
  box(metal,[u0,v0,u1,v0+w],P.eave-.05,P.eave+.04);
  const K=7,at=k=>{const t=k*Math.PI/2/K;return[u0-.04+(u1-u0+.04)*(1-Math.cos(t)),P.eave+.03+(P.top-P.eave)*Math.sin(t)];};
  for(let k=0;k<K;k++){const [a,h]=at(k),[b,q]=at(k+1);quad(dark,W(a,v0,h),W(b,v0,q),W(b,v1,q),W(a,v1,h));for(const v of [v0+.01,v1-.01])dark.push(...W(u1,v,P.eave+.03),...W(a,v,h),...W(b,v,q));
   for(let i=0;i<=P.bays;i++){const v=Math.min(v1-.05,v0+step*i);quad(metal,W(a,v,h+.012),W(b,v,q+.012),W(b,v+.05,q+.012),W(a,v+.05,h+.012));}}}
 // Leaning concrete edge of the deck above the lecture hall.
 sweep(concrete,N.eave.section,...N.eave.v);
 // Deck edge over the corner: beam, posts, brick infill and the round top rail. It stands outside the plaza's own railing.
 {const E=N.edge,[u0,u1]=E.u,[v0,v1]=E.v;box(concrete,[u0,v0,u1,v1],...E.beam);box(brick,[u0+.12,v0+.02,u1-.02,v1],E.beam[1],E.top);
  for(const v of E.posts)box(concrete,[u0-.01,v-.12,u1+.01,v+.12],E.beam[1],E.top);
  const n=10,c=k=>[(u0+u1)/2+Math.cos(k*2*Math.PI/n)*(u1-u0)/2,E.top+Math.sin(k*2*Math.PI/n)*E.pipe];sweep(concrete,Array.from({length:n},(_,k)=>c(k)),v0,v1);}
 for(const r of N.columns)box(concrete,r,0,N.podiumBeam.h[0]);
 {const B=N.podiumBeam;box(concrete,[B.u[0],B.v[0],B.u[1],B.v[1]],...B.h);}
 // Roller grille, rolled down in front of the locked glass door (user 2026-12-24): nobody passes here.
 {const G=N.grille,[v0,v1]=G.v;for(const v of [v0,v1-.05])box(metal,[G.u,v,G.u+.05,v+.05],0,G.h[1]);for(let h=G.h[0];h<G.h[1];h+=.085)box(metal,[G.u+.015,v0,G.u+.035,v1],h,h+.018);}
 // Jamb trims close the plaster strip between the grille guides and the glass door.
 box(metal,[11.12,17.19,11.46,17.255],0,2.42);box(metal,[11.12,18.8,11.46,18.875],0,2.42);
 // Faces that look down are tinted green by the hemisphere light: the eave soffit gets its own paler skin.
 {const E=N.eave,[a,b]=E.section,o=[];quad(o,W(a[0],E.v[0],a[1]-.004),W(b[0],E.v[0],b[1]-.004),W(b[0],E.v[1],b[1]-.004),W(a[0],E.v[1],a[1]-.004));add(o,mat(0x8f908a,{emissive:0x4a4946}),'soffit');}
 // Metal-slat ceiling.
 {const C=N.ceiling,c=document.createElement('canvas');c.width=64;c.height=8;const g=c.getContext('2d');g.fillStyle='#b9bab6';g.fillRect(0,0,64,8);g.fillStyle='#5d5f5d';g.fillRect(0,0,7,8);
  const map=new THREE.CanvasTexture(c);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;const pos=[],[u0,u1]=C.u,[v0,v1]=C.v,k=1/.15;
  quad(pos,W(u0,v0,C.h),W(u1,v0,C.h),W(u1,v1,C.h),W(u0,v1,C.h));add(pos,mat(0x9a9b97,{map,emissive:0x777773,emissiveMap:map}),'ceiling',[0,0,0,1,(v1-v0)*k,1,0,0,(v1-v0)*k,1,(v1-v0)*k,0]);}
 add(concrete,mat(0xb3b0a8,{emissive:0x2b2a28}),'concrete');add(brick,mat(0x8f5a4a),'brick');add(metal,mat(0x9b9c99,{metalness:.25,roughness:.6,emissive:0x1c1c1c}),'metal');add(panel,mat(0x7f7e79,{metalness:.2,roughness:.7,emissive:0x181818}),'panels');
 add(dark,mat(0x443c42,{transparent:true,opacity:.78,roughness:.35,depthWrite:false}),'glazing').castShadow=false;
 const {u:[a,b],v:[p,q]}=N.porch,G=N.grille,solids=[[a,p,a+.08,q],[a,q-.08,b,q],...N.columns,[G.u,G.v[0],G.u+.05,G.v[1]]];
 return{blockers,blocked(x,z,r,y){if(y<lower-.4||y>lower+2.3)return false;const X=x-T.tx,Z=z-T.tz,u=T.a*X+T.b*Z,v=T.a*Z-T.b*X;
  return solids.some(s=>Math.hypot(Math.max(s[0]-u,0,u-s[2]),Math.max(s[1]-v,0,v-s[3]))<r);}};
}
