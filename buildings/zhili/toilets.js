// Zhili B1–8F toilets (user 2026-12-23): rounded fixtures, stall partitions and swinging stall doors, tiled walls and
// floor, mirrors, grab bars and entrance signs. Layout data comes from scripts/zhili_toilets.py (measured on the floor
// plans); shapes, colours and small fittings are model approximations. Every repeated part is one InstancedMesh for the
// whole tower, so all floors add only a couple of dozen draw calls.
const NORMAL={x0:[1,0],x1:[-1,0],y0:[0,1],y1:[0,-1]};   // a fixture's back side -> the direction it faces (drawing frame)
export function createToilets(THREE,{group,props,frame:f,emissive=.3,night=0}){
 const lit=(m,k=1)=>{if(night)Object.assign(m.userData,{nightGlow:true,dayFill:true,glowStrength:night*k});return m;};   // night: extra lamp light after dark, in the material's own colour
 const mat=(color,extra={})=>lit(new THREE.MeshStandardMaterial({color,roughness:.6,emissive:color,emissiveIntensity:emissive,side:THREE.DoubleSide,...extra}));
 const mats={ceramic:mat(0xf1f0ea,{roughness:.25}),shade:mat(0xc4c9c7,{roughness:.3}),rail:mat(0xe3e2dc,{roughness:.3}),steel:mat(0x9aa3a5,{roughness:.35,metalness:.25}),stall:mat(0xaab8b1),door:mat(0x8fa39b),counter:mat(0xa89e92,{roughness:.35}),mirror:mat(0xc3d3d6,{roughness:.08}),dark:mat(0x4c5152),paper:mat(0xf7f5ef),bin:mat(0xb7a99a)};
 const wc=new THREE.Group();wc.name='zhili-toilets';props.add(wc);
 const parts=new Map(),up=new THREE.Vector3(0,1,0);
 const put=(key,geo,m,matrix)=>{if(!parts.has(key))parts.set(key,{geo,mat:m,list:[]});parts.get(key).list.push(matrix);};
 // --- small geometry kit: primitives merged per material (no addons on the page)
 const at=(g,x=0,y=0,z=0,s=[1,1,1],r=[0,0,0])=>{const q=g.index?g.toNonIndexed():g;q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),new THREE.Vector3(...s)));return q;};
 const merge=list=>{const n=list.reduce((a,g)=>a+g.attributes.position.count,0),pos=new Float32Array(n*3);let o=0;const nor=new Float32Array(n*3);for(const g of list){pos.set(g.attributes.position.array,o);nor.set(g.attributes.normal.array,o);o+=g.attributes.position.count*3;}const out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.BufferAttribute(pos,3));out.setAttribute('normal',new THREE.BufferAttribute(nor,3));return out;};
 const box=(x0,y0,z0,x1,y1,z1)=>at(new THREE.BoxGeometry(x1-x0,y1-y0,z1-z0),(x0+x1)/2,(y0+y1)/2,(z0+z1)/2);
 const rod=(a,b,r=.013)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),g=new THREE.CylinderGeometry(r,r,d.length(),8);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,d.normalize()));const m=A.add(B).multiplyScalar(.5);return at(g,m.x,m.y,m.z);};
 const lathe=(pts,seg=20)=>new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(...p)),seg);
 const rounded=(w,h,r,cx=0,cy=0,Path=THREE.Shape)=>{const s=new Path(),x=cx-w/2,y=cy-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.absarc(x+w-r,y+r,r,-Math.PI/2,0);s.lineTo(x+w,y+h-r);s.absarc(x+w-r,y+h-r,r,0,Math.PI/2);s.lineTo(x+r,y+h);s.absarc(x+r,y+h-r,r,Math.PI/2,Math.PI);s.lineTo(x,y+r);s.absarc(x+r,y+r,r,Math.PI,Math.PI*1.5);return s;};
 const extrude=(shape,depth)=>new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:6});
 const flat=[Math.PI/2,0,0];   // shape plane -> floor plane (shape y = +z, extruded downwards)
 // --- templates: origin on the floor at the middle of the back side, +z = away from the back, +x = along it
 const T={};
 {const rim=rounded(.3,.7,.13,0,.35);rim.holes.push(rounded(.17,.5,.08,0,.4,THREE.Path));
  T.squat={ceramic:merge([at(extrude(rim,.07),0,.075,0,[1,1,1],flat),at(new THREE.SphereGeometry(.13,16,8,0,Math.PI*2,0,Math.PI/2),0,.05,.13,[.95,1.05,.85])]),
   shade:merge([at(extrude(rounded(.18,.51,.08,0,.4),.01),0,.022,0,[1,1,1],flat)]),dark:merge([at(new THREE.CylinderGeometry(.045,.045,.006,14),0,.024,.56)]),
   steel:merge([rod([0,.05,-.09],[0,.95,-.09],.014),rod([0,.95,-.09],[0,.95,-.15],.014),rod([-.05,.8,-.07],[.05,.8,-.07],.018),rod([0,.06,-.09],[0,.06,.03],.014)])};}
 T.seat={ceramic:merge([at(lathe([[.001,0],[.12,0],[.1,.08],[.11,.2],[.17,.34],[.185,.39],[.15,.39],[.12,.3],[.05,.2],[.001,.19]]),0,0,.42,[1,1,1.25]),box(-.09,0,.05,.09,.36,.4),box(-.2,.36,.02,.2,.74,.18),box(-.21,.74,.01,.21,.775,.19)]),
  shade:merge([at(new THREE.TorusGeometry(.155,.024,6,22),0,.4,.42,[1,1.25,.7],flat),at(new THREE.CylinderGeometry(.09,.09,.004,16),0,.23,.42,[1,1,1.25])]),steel:merge([rod([.13,.775,.1],[.13,.79,.1],.022)])};
 {const o=()=>{const s=new THREE.Shape();s.moveTo(-.18,.56);s.quadraticCurveTo(-.17,.38,0,.36);s.quadraticCurveTo(.17,.38,.18,.56);s.lineTo(.17,.98);s.quadraticCurveTo(0,1.03,-.17,.98);s.lineTo(-.18,.56);return s;},ring=o(),h=new THREE.Path();h.moveTo(-.135,.6);h.quadraticCurveTo(-.12,.47,0,.45);h.quadraticCurveTo(.12,.47,.135,.6);h.lineTo(.13,.93);h.quadraticCurveTo(0,.96,-.13,.93);h.lineTo(-.135,.6);ring.holes.push(h);
  T.urinal={ceramic:merge([at(extrude(ring,.2),0,0,.05),at(new THREE.SphereGeometry(.17,16,8,0,Math.PI*2,Math.PI/2,Math.PI/2),0,.57,.16,[1.02,1.15,.95])]),shade:merge([at(extrude(o(),.05),0,0,0)]),
   dark:merge([at(new THREE.CylinderGeometry(.03,.03,.006,12),0,.6,.17),box(-.03,1.14,.012,.03,1.2,.02)]),steel:merge([rod([0,1.0,.05],[0,1.12,.05],.014),box(-.06,1.1,0,.06,1.24,.012),rod([0,1.12,.05],[0,1.12,0],.014)])};}
 T.basin={ceramic:merge([at(lathe([[.001,.852],[.1,.853],[.17,.862],[.2,.885],[.215,.885],[.225,.85]],26),0,0,.3,[1.18,1,.82])]),dark:merge([at(new THREE.CylinderGeometry(.022,.022,.004,12),0,.858,.3)]),
  steel:merge([rod([0,.85,.075],[0,1.0,.075],.016),rod([0,.99,.075],[0,.965,.22],.012),rod([0,1.0,.075],[0,1.025,.11],.009),rod([0,.42,.24],[0,.78,.24],.02),rod([0,.42,.24],[0,.42,0],.02),
   box(.27,1.0,0,.35,1.18,.08)]),bin:merge([])};
 delete T.basin.bin;
 T.mop={ceramic:merge([box(-.29,.1,0,.29,.5,.05),box(-.29,.1,.45,.29,.5,.5),box(-.29,.1,.05,-.24,.5,.45),box(.24,.1,.05,.29,.5,.45),box(-.29,.1,.02,.29,.2,.48),box(-.22,0,.08,.22,.1,.42)]),dark:merge([at(new THREE.CylinderGeometry(.035,.035,.006,12),0,.204,.25)]),
  steel:merge([rod([0,.82,0],[0,.82,.14],.014),rod([0,.82,.14],[0,.74,.16],.013),rod([-.035,.86,.05],[.035,.86,.05],.01)])};
 // Accessible urinal: hung lower than the others (rim 0.38 m) under its own plate, between two floor-standing handrails.
 T['urinal-a']=Object.fromEntries(Object.entries(T.urinal).map(([key,g])=>[key,g.clone().translate(0,-.14,0)]));
 const pipe=(pts,r=.019)=>merge(pts.slice(1).flatMap((p,i)=>[rod(pts[i],p,r),...(i<pts.length-2?[at(new THREE.SphereGeometry(r,10,8),...p)]:[])])),flange=(x,y,z,r)=>at(new THREE.CylinderGeometry(.042,.042,.012,14),x,y,z,[1,1,1],r);
 T.loop={rail:merge([pipe([[0,1.08,0],[0,1.08,.44],[0,1.05,.5],[0,.98,.53],[0,0,.53]]),pipe([[0,.72,0],[0,.72,.53]]),flange(0,1.08,.006,flat),flange(0,.72,.006,flat),flange(0,.006,.53,[0,0,0])])};
 // Seat-toilet rail: L-shaped, on the wall / brick partition on both sides (the long leg at 0.7 m, the upright at the front).
 T.grab=s=>({rail:merge([pipe([[-.3*s,.7,.075],[.27*s,.7,.075],[.3*s,.73,.075],[.3*s,1.3,.075]]),pipe([[-.3*s,.7,0],[-.3*s,.7,.075]]),pipe([[.24*s,.7,0],[.24*s,.7,.075]]),pipe([[.3*s,1.28,0],[.3*s,1.28,.075]]),flange(-.3*s,.7,.006,flat),flange(.24*s,.7,.006,flat),flange(.3*s,1.28,.006,flat)])});
 T.grabL=T.grab(-1);T.grab=T.grab(1);
 T.bin={bin:merge([at(new THREE.CylinderGeometry(.1,.085,.26,16),0,.13,0)]),dark:merge([at(new THREE.CylinderGeometry(.103,.103,.012,16),0,.266,0)])};
 T.roll={steel:merge([box(-.07,.72,0,.07,.86,.02),box(-.075,.84,0,.075,.86,.13)]),paper:merge([at(new THREE.CylinderGeometry(.052,.052,.1,14),0,.775,.075,[1,1,1],[0,0,Math.PI/2])])};
 T.towel={steel:merge([box(-.14,1.15,0,.14,1.5,.11)]),paper:merge([box(-.09,1.1,.04,.09,1.15,.06)])};
 // --- placing: p = middle of the back side, n = facing direction (drawing frame), y = floor height
 const matrix=(p,n,y)=>{const[x,z]=f.toWorld(...p),[u,v]=f.toWorld(p[0]+n[0],p[1]+n[1]);return new THREE.Matrix4().makeRotationY(Math.atan2(u-x,v-z)).setPosition(x,y,z);};
 const place=(kind,p,n,y)=>{const m=matrix(p,n,y);for(const[k,g]of Object.entries(T[kind]))put(kind+'-'+k,g,mats[k],m);};
 const cube=new THREE.BoxGeometry(1,1,1);
 const block=(r,y0,y1,key)=>{const[x,z]=f.toWorld((r[0]+r[2])/2,(r[1]+r[3])/2);put('box-'+key,cube,mats[key],new THREE.Matrix4().compose(new THREE.Vector3(x,(y0+y1)/2,z),new THREE.Quaternion().setFromAxisAngle(up,f.angle),new THREE.Vector3(r[2]-r[0],y1-y0,r[3]-r[1])));};
 const back=(r,face)=>face==='x0'?[r[0],(r[1]+r[3])/2]:face==='x1'?[r[2],(r[1]+r[3])/2]:face==='y0'?[(r[0]+r[2])/2,r[1]]:[(r[0]+r[2])/2,r[3]];
 function fixture(it,y,seats){const r=it.r,n=NORMAL[it.face],wide=it.face[0]==='y',b=back(r,it.face);
  if(it.wc==='grab'){   // the upright of the L stands at the front of the seat it belongs to
   const c=q=>[(q.r[0]+q.r[2])/2,(q.r[1]+q.r[3])/2],g=c(it),s=seats.reduce((a,q)=>Math.hypot(c(q)[0]-g[0],c(q)[1]-g[1])<Math.hypot(c(a)[0]-g[0],c(a)[1]-g[1])?q:a),F=NORMAL[s.face];
   place(n[1]*F[0]-n[0]*F[1]>0?'grab':'grabL',b,n,y);return;}
  if(it.wc!=='vanity'){place(it.wc,b,n,y);if(it.wc==='seat'){const s=wide?[.4,0]:[0,-.42];place('bin',[b[0]+s[0]+n[0]*.14,b[1]+s[1]+n[1]*.14],n,y);}return;}
  block(r,y+.8,y+.85,'counter');
  const front=wide?[r[0],it.face==='y1'?r[1]:r[3]-.03,r[2],it.face==='y1'?r[1]+.03:r[3]]:[it.face==='x0'?r[2]-.03:r[0],r[1],it.face==='x0'?r[2]:r[0]+.03,r[3]];
  block(front,y+.66,y+.8,'counter');   // apron along the front edge
  const strip=(a,b2,t0,t1)=>wide?(it.face==='y1'?[a,r[3]-t1,b2,r[3]-t0]:[a,r[1]+t0,b2,r[1]+t1]):(it.face==='x0'?[r[0]+t0,a,r[0]+t1,b2]:[r[2]-t1,a,r[2]-t0,b2]),lo=wide?r[0]:r[1],hi=wide?r[2]:r[3];
  block(strip(lo,hi,0,.02),y+.85,y+.95,'counter');                                       // splash back
  block(strip(lo+.05,hi-.05,.012,.024),y+1.03,y+1.53,'steel');block(strip(lo+.07,hi-.07,.02,.03),y+1.05,y+1.51,'mirror');
  for(const c of it.basins)place('basin',wide?[c,b[1]]:[b[0],c],n,y);
 }
 // Laminate panels stand clear of the floor on steel feet; urinal screens hang on the wall.
 function panel(s,y){const r=s.rect,screen=s.wc==='screen';block(r,y+(screen?.45:.12),y+s.top,'stall');if(screen)return;
  const wide=r[2]-r[0]>=r[3]-r[1],c=wide?(r[1]+r[3])/2:(r[0]+r[2])/2;block(wide?[r[0],c-.03,r[2],c+.03]:[c-.03,r[1],c+.03,r[3]],y+s.top,y+s.top+.03,'steel');
  const lo=wide?r[0]:r[1],hi=wide?r[2]:r[3];for(const q of hi-lo>.5?[lo+.08,hi-.08]:[(lo+hi)/2])block(wide?[q-.018,c-.018,q+.018,c+.018]:[c-.018,q-.018,c+.018,q+.018],y,y+.12,'steel');}
 // --- tiled walls and floor
 const canvas=(n,draw)=>{const c=document.createElement('canvas');c.width=c.height=n;draw(c.getContext('2d'),n);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;t.colorSpace=THREE.SRGBColorSpace;return t;};
 const tileTex=(shades,grout,k)=>canvas(256,(g,n)=>{const s=n/k;let q=0;for(let i=0;i<k;i++)for(let j=0;j<k;j++){g.fillStyle=shades[(q=(q*7+i*3+j*5+1)%97)%shades.length];g.fillRect(i*s,j*s,s,s);}g.fillStyle=grout;for(let i=0;i<k;i++){g.fillRect(i*s,0,2,n);g.fillRect(0,i*s,n,2);}});
 const wallTex=tileTex(['#dcdcd3','#d8d9d0','#d5d7cf'],'#b9bbb3',4),floorTex=tileTex(['#a3a9a5','#9ca39f','#a8ada8','#989f9b'],'#7f8683',4);
 const wallMat=lit(new THREE.MeshStandardMaterial({map:wallTex,roughness:.35,emissive:0xffffff,emissiveMap:wallTex,emissiveIntensity:.3,side:THREE.DoubleSide}),1.25),floorMat=lit(new THREE.MeshStandardMaterial({map:floorTex,roughness:.5,emissive:0xffffff,emissiveMap:floorTex,emissiveIntensity:.25,side:THREE.DoubleSide}),1.9);   // the tiles catch the blue night sky light, so they need more lamp light
 const wp=[],wu=[],fp=[],fu=[];
 function tiles(t,y){for(const[xa,ya,xb,yb]of t.faces){const L=Math.hypot(xb-xa,yb-ya),n=[-(yb-ya)/L*.016,(xb-xa)/L*.016],e=[(xb-xa)/L*.018,(yb-ya)/L*.018],A=f.toWorld(xa+n[0]-e[0],ya+n[1]-e[1]),B=f.toWorld(xb+n[0]+e[0],yb+n[1]+e[1]),u0=(Math.abs(xb-xa)>Math.abs(yb-ya)?xa:ya)/.8,u1=(Math.abs(xb-xa)>Math.abs(yb-ya)?xb:yb)/.8,h=t.tileTop,y0=y+.008,y1=y+h;
   for(const[p,u,q]of[[A,u0,y0],[B,u1,y0],[B,u1,y1],[A,u0,y0],[B,u1,y1],[A,u0,y1]]){wp.push(p[0],q,p[1]);wu.push(u,(q-y)/.8);}
  }
  for(const tri of t.floor)for(const[x,z]of tri){fp.push(x,y+.009,z);const d=f.toDrawing(x,z);fu.push(d[0]/.8,d[1]/.8);}}
 // --- signs: one drawn plate per kind, muted colours
 const SIGN={m:['男廁','#6f8494'],f:['女廁','#b08a86'],a:['無障礙','#7c8f7f']},signMat={};
 const signMaterial=t=>signMat[t]??=new THREE.MeshBasicMaterial({map:canvas(256,(g,n)=>{const[txt,bg]=SIGN[t];g.fillStyle=bg;g.fillRect(0,0,n,n);g.fillStyle='#f6f3ec';g.strokeStyle='#f6f3ec';const disc=(x,y,r)=>{g.beginPath();g.arc(x,y,r,0,7);g.fill();};
   if(t==='a'){disc(118,40,15);g.lineWidth=13;g.lineCap='round';g.beginPath();g.moveTo(118,64);g.lineTo(120,106);g.lineTo(156,106);g.lineTo(172,142);g.moveTo(119,82);g.lineTo(150,82);g.stroke();g.lineWidth=9;g.beginPath();g.arc(116,122,36,-2.3,.35,true);g.stroke();}
   else{disc(128,38,18);g.beginPath();if(t==='m'){g.roundRect(100,62,56,58,10);g.rect(106,112,19,52);g.rect(131,112,19,52);}else{g.moveTo(112,62);g.lineTo(144,62);g.lineTo(172,132);g.lineTo(84,132);g.closePath();g.rect(110,128,14,36);g.rect(132,128,14,36);}g.fill();}
   g.font=`bold ${txt.length>2?46:54}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`;g.textAlign='center';g.fillText(txt,128,228);})});
 const signGeo=new THREE.PlaneGeometry(.32,.32),signLists={};
 function sign(s,y){const p=[s.p[0]+s.n[0]*.035,s.p[1]+s.n[1]*.035],m=matrix(p,s.n,y+(s.s?1.72:1.75));if(s.s)m.scale(new THREE.Vector3(s.s,s.s,1));(signLists[s.t]??=[]).push(m);}
 // --- stall doors: hinged at a, resting slightly ajar; the ones next to the camera swing away from it
 const doors=[];
 function door(d,y){const A=f.toWorld(...d.a),B=f.toWorld(...d.b),O=f.toWorld(d.a[0]+d.out[0],d.a[1]+d.out[1]),L=Math.hypot(B[0]-A[0],B[1]-A[1]),u=[(B[0]-A[0])/L,(B[1]-A[1])/L],o=[O[0]-A[0],O[1]-A[1]];
  doors.push({A,u,o,L:L-.012,y,mid:[(A[0]+B[0])/2,(A[1]+B[1])/2],locked:d.locked,rest:d.locked?0:.14,angle:d.locked?0:.14});}
 function addFloor(fl,y){const seats=fl.furniture.filter(q=>q.wc==='seat');for(const it of fl.furniture)if(it.wc)fixture(it,y,seats);for(const s of fl.sills)if(s.wc)panel(s,y);const t=fl.toilets;tiles(t,y);for(const s of t.signs)sign(s,y);for(const d of t.doors)door(d,y);
  for(const[k,p,n]of t.fittings)place(k,p,n,y);}   // paper boxes and bins of the squat stalls (approximations)
 function finish(hosts=[]){   // hosts: the wall meshes (one per floor), whichever is on screen runs the check
  // Nothing in here shows from outside or from the rest of the tower: draw it only near one of the blocks (or in the developer floor cut).
  if(hosts.length){wc.visible=false;for(const host of hosts)host.onBeforeRender=(r,sc,cam)=>{const p=f.toDrawing(cam.position.x,cam.position.z);wc.visible=hosts.some(h=>h.userData.floorCutOriginal)||[[38.8,7.6],[61.7,61.2],[24,51],[4,18]].some(b=>Math.hypot(p[0]-b[0],p[1]-b[1])<22);};}
  for(const[key,p]of parts){const m=new THREE.InstancedMesh(p.geo,p.mat,p.list.length);m.name='zhili-wc-'+key;p.list.forEach((q,i)=>m.setMatrixAt(i,q));m.computeBoundingSphere();wc.add(m);}
  const sheet=(pos,uv,mt,name)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();const m=new THREE.Mesh(g,mt);m.name=name;wc.add(m);};
  sheet(wp,wu,wallMat,'zhili-wc-wall-tiles');sheet(fp,fu,floorMat,'zhili-wc-floor-tiles');
  for(const[t,l]of Object.entries(signLists)){const m=new THREE.InstancedMesh(signGeo,signMaterial(t),l.length);m.name='zhili-wc-sign-'+t;l.forEach((q,i)=>m.setMatrixAt(i,q));m.computeBoundingSphere();wc.add(m);}
  if(!doors.length)return;
  // unit leaf: x 0..1 along the door, 0.2–1.95 m above the floor; fittings keep their size on the leaf's free end
  const leaf=new THREE.InstancedMesh(at(new THREE.BoxGeometry(1,1.75,.028),.5,1.075,0),mats.door,doors.length),lock=new THREE.InstancedMesh(merge([box(-.12,1.0,-.03,-.05,1.1,.03),rod([-.09,1.05,-.055],[-.09,1.05,.055],.016)]),mats.steel,doors.length);
  leaf.name='zhili-wc-stall-doors';lock.name='zhili-wc-stall-locks';const M=new THREE.Matrix4(),Sc=new THREE.Matrix4(),X=new THREE.Vector3(),Z=new THREE.Vector3();
  const pose=(d,i)=>{const c=Math.cos(d.angle),s=Math.sin(d.angle);X.set(d.u[0]*c+d.o[0]*s,0,d.u[1]*c+d.o[1]*s);Z.crossVectors(X,up);M.makeBasis(X,up,Z).setPosition(d.A[0],d.y,d.A[1]);leaf.setMatrixAt(i,Sc.copy(M).scale(new THREE.Vector3(d.L,1,1)));lock.setMatrixAt(i,Sc.copy(M).multiply(new THREE.Matrix4().makeTranslation(d.L,0,0)));};
  doors.forEach(pose);leaf.computeBoundingSphere();lock.computeBoundingSphere();lock.boundingSphere.radius+=1;leaf.boundingSphere.radius+=1;wc.add(leaf,lock);
  let last=performance.now();
  leaf.onBeforeRender=(r,sc,cam)=>{const now=performance.now(),dt=Math.min(.1,(now-last)/1000);if(dt<=0)return;last=now;let moved=false;const c=cam.position;
   doors.forEach((d,i)=>{if(d.locked)return;const dx=c.x-d.mid[0],dz=c.z-d.mid[1],near=c.y>d.y-.5&&c.y<d.y+3.4&&dx*dx+dz*dz<1.1;if(!near&&d.angle===d.rest)return;
    if(near&&Math.abs(d.angle)<.2)d.dir=dx*d.o[0]+dz*d.o[1]>0?-1:1;const target=near?d.dir*1.5:d.rest,step=dt*3.6;if(d.angle===target)return;
    d.angle=Math.abs(target-d.angle)<=step?target:d.angle+Math.sign(target-d.angle)*step;pose(d,i);moved=true;});
   if(moved){leaf.instanceMatrix.needsUpdate=true;lock.instanceMatrix.needsUpdate=true;}};
 }
 return{addFloor,finish,doors};
}
// Collision of the partitions: the stiles beside a stall door block slightly less than they show, so a 0.3 m walker fits the 0.7 m doors.
export function panelBlock(s){if(!s.front)return s.rect;const r=s.rect,wide=r[2]-r[0]>=r[3]-r[1],t=Math.min(.09,Math.max(0,((wide?r[2]-r[0]:r[3]-r[1])-.02)/2));return wide?[r[0]+t,r[1],r[2]-t,r[3]]:[r[0],r[1]+t,r[2],r[3]-t];}
