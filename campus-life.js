// 校園裡的動物、固定站點 NPC 與奶蛙立牌（2026-12-18 使用者同意：先動物、再固定站點 NPC，人群最後做）。
// 動物只遠看：玩家太靠近時會走開或飛走，沒有餵食互動。NPC 只在自己的時段出現，事件卡用 anchor 名稱找到他們的位置。
// 全部是卡通近似模型，沒有真人、真實店家或品牌。奶蛙立牌是使用者要求的期末專案彩蛋，依使用者提供的參考圖以 canvas 重畫（示意）。
import {createToonKit} from './toon.js';
import {createAvatar} from './avatar.js';
import {createScooter} from './scooter.js';
import {inHours} from './campus-events.js';

export const MILK_FROG_KEY='nknu-milk-frog-v1';
// Pure helpers (tested in tests/campus-life.mjs).
export function findFreeSpot(cx,cz,isFree,{min=6,max=30,step=1.5,angles=24,prefer=0}={}){
 for(let d=min;d<=max;d+=step)for(let i=0;i<angles;i++){const a=prefer+(i%2?1:-1)*Math.ceil(i/2)*Math.PI*2/angles,x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;if(isFree(x,z))return[x,z];}
 return null;
}
export function stepAlong(path,state,dist){   // move dist metres along a closed polyline; state={i,t}
 let {i,t}=state;
 while(dist>0){const a=path[i],b=path[(i+1)%path.length],len=Math.hypot(b[0]-a[0],b[1]-a[1])||1e-6,left=(1-t)*len;
  if(dist<left){t+=dist/len;dist=0;}else{dist-=left;i=(i+1)%path.length;t=0;}}
 const a=path[i],b=path[(i+1)%path.length];
 return{i,t,x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,heading:Math.atan2(-(b[0]-a[0]),-(b[1]-a[1]))};
}
export function readMilkFrog(storage){try{return JSON.parse(storage?.getItem(MILK_FROG_KEY)||'{}')||{};}catch{return{};}}

const rnd=(seed=>()=>(seed=(seed*16807)%2147483647)/2147483647)(11);
const faceTo=(obj,x,z)=>{obj.rotation.y=Math.atan2(-(x-obj.position.x),-(z-obj.position.z));};

function dogModel(THREE,kit,coat=0xc89a62,patch=0xf3e6d0){
 const {part,pivot}=kit,g=new THREE.Group(),cap=(r,l)=>new THREE.CapsuleGeometry(r,l,4,10),ball=r=>new THREE.SphereGeometry(r,12,9);
 part(g,cap(.15,.42),coat,{y:.48,rx:Math.PI/2});part(g,cap(.1,.2),patch,{y:.42,z:-.05,rx:Math.PI/2,outline:false});
 const head=pivot(g,0,.66,-.34);part(head,ball(.14),coat,{sz:1.05});part(head,cap(.06,.1),patch,{y:-.03,z:-.14,rx:Math.PI/2});part(head,ball(.03),0x2a2422,{y:-.01,z:-.25,outline:false});
 for(const s of [-1,1]){part(head,new THREE.ConeGeometry(.055,.12,8),coat,{x:s*.08,y:.13,z:.01,rz:s*-.3});part(head,ball(.018),0x231b18,{x:s*.055,y:.04,z:-.12,outline:false});}
 const legs=[];for(const [x,z] of [[-.09,-.2],[.09,-.2],[-.09,.2],[.09,.2]]){const p=pivot(g,x,.4,z);part(p,cap(.045,.26),coat,{y:-.2});legs.push(p);}
 const tail=pivot(g,0,.56,.3);part(tail,cap(.035,.22),coat,{y:.12,rx:-.6});
 g.userData={legs,tail,head};return g;
}
function frogModel(THREE,kit){const {part}=kit,g=new THREE.Group(),ball=r=>new THREE.SphereGeometry(r,10,8);
 part(g,ball(.07),0x6f9a52,{y:.05,sy:.7,sz:1.15});part(g,ball(.05),0xd8d6a4,{y:.035,z:-.02,sy:.5,outline:false});
 for(const s of [-1,1]){part(g,ball(.025),0x6f9a52,{x:s*.035,y:.095,z:-.04});part(g,ball(.012),0x1d1d1b,{x:s*.04,y:.105,z:-.058,outline:false});part(g,ball(.03),0x5f8a46,{x:s*.06,y:.02,z:.05,sx:.6,sz:1.4,outline:false});}
 return g;}
function squirrelModel(THREE,kit){const {part,pivot}=kit,g=new THREE.Group(),ball=r=>new THREE.SphereGeometry(r,12,9);
 part(g,ball(.09),0x8a5a3a,{y:.12,sy:1.25,sz:1.1,rx:.4});part(g,ball(.06),0xe8d2b4,{y:.1,z:-.05,sy:1.2,outline:false});part(g,ball(.065),0x8a5a3a,{y:.25,z:-.06});
 for(const s of [-1,1]){part(g,ball(.016),0x8a5a3a,{x:s*.035,y:.31,z:-.05});part(g,ball(.011),0x1d1d1b,{x:s*.03,y:.265,z:-.115,outline:false});}
 const tail=pivot(g,0,.1,.08);part(tail,new THREE.TorusGeometry(.1,.045,8,14,Math.PI*1.2),0x9b6a46,{y:.1,z:.05,ry:Math.PI/2,rz:-.6});g.userData={tail};return g;}
function pigeonModel(THREE,kit){const {part,pivot}=kit,g=new THREE.Group(),ball=r=>new THREE.SphereGeometry(r,10,8);
 part(g,ball(.08),0x8c93a0,{y:.12,sz:1.4,sy:.85});const head=pivot(g,0,.2,-.09);part(head,ball(.04),0x6e7686);part(head,new THREE.ConeGeometry(.012,.04,6),0xd9c7a8,{z:-.05,rx:-Math.PI/2,outline:false});
 part(g,ball(.045),0x7d8a7f,{y:.16,z:-.06,outline:false});for(const s of [-1,1])part(g,ball(.05),0x7c8392,{x:s*.06,y:.13,z:.02,sx:.4,sz:1.5});part(g,new THREE.BoxGeometry(.06,.01,.08),0x5d6472,{y:.11,z:.15,outline:false});
 g.userData={head};return g;}

export function milkFrogTexture(THREE,back=false){
 // 2026-12-18 依使用者提供的奶蛙參考圖重畫（示意畫法，非原圖）：黃色西洋梨形身體、頭頂兩側的綠色圓眼、
 // 米色大肚子、橄欖褐色的手捧著肚子、短腿和橄欖褐色扁腳。背面同輪廓，印「搬到下一個地方」的提醒。
 const c=document.createElement('canvas');c.width=256;c.height=384;const x=c.getContext('2d');x.clearRect(0,0,256,384);
 const ink='#7a5a1e',olive='#8b7a44',oliveDark='#6b5c30';
 const ell=(cx,cy,rx,ry,f,st,lw=4,rot=0)=>{x.beginPath();x.ellipse(cx,cy,rx,ry,rot,0,Math.PI*2);if(f){x.fillStyle=f;x.fill();}if(st){x.lineWidth=lw;x.strokeStyle=st;x.stroke();}};
 const body=()=>{x.beginPath();x.moveTo(128,22);x.bezierCurveTo(88,22,76,70,74,118);x.bezierCurveTo(70,170,26,220,30,268);x.bezierCurveTo(34,318,80,336,128,336);
  x.bezierCurveTo(176,336,222,318,226,268);x.bezierCurveTo(230,220,186,170,182,118);x.bezierCurveTo(180,70,168,22,128,22);x.closePath();};
 // legs and feet (behind the body)
 for(const s of [-1,1]){x.beginPath();x.roundRect(128+s*38-18,318,36,42,12);x.fillStyle=back?'#e6c560':'#f0c640';x.fill();x.lineWidth=4;x.strokeStyle=ink;x.stroke();
  ell(128+s*44,364,30,11,back?'#a89a6a':olive,oliveDark);}
 const g=x.createLinearGradient(0,22,0,336);g.addColorStop(0,back?'#f2d77c':'#f7d55a');g.addColorStop(1,back?'#e6c35c':'#efbd34');
 body();x.fillStyle=g;x.fill();x.lineWidth=5;x.strokeStyle=ink;x.stroke();
 if(back){x.fillStyle='#5d4a1c';x.textAlign='center';x.font='bold 18px "PingFang TC","Noto Sans TC",sans-serif';
  ['我是流動奶蛙','合照後請把我','搬到下一個地方！','⚠ 勿放消防通道','勿放教室與宿舍內'].forEach((t,i)=>x.fillText(t,128,170+i*28));}
 else{
  ell(128,248,70,62,'#f6e3b0','#d9b866',3);                       // cream belly
  for(const s of [-1,1]){                                          // eyes on the sides of the head
   ell(128+s*34,70,19,19,'#b9d37c',ink,4);ell(128+s*36,71,10,11,'#1f1b17');ell(128+s*32,66,3.5,3.5,'#ffffff');}
  x.beginPath();x.moveTo(116,104);x.quadraticCurveTo(128,108,140,104);x.lineWidth=3.5;x.strokeStyle=ink;x.stroke();   // small mouth
  for(const s of [-1,1]){                                          // arms curving down to hold the belly
   x.beginPath();x.moveTo(128+s*62,150);x.bezierCurveTo(128+s*92,178,128+s*92,222,128+s*58,236);x.lineWidth=20;x.lineCap='round';x.strokeStyle='#efc23e';x.stroke();
   x.lineWidth=3;x.strokeStyle='#c99a2a';x.stroke();
   ell(128+s*52,240,17,13,olive,oliveDark,3,s*.5);for(let k=0;k<3;k++)ell(128+s*(40-k*2),232+k*7,7,4.5,olive,oliveDark,2,s*.3);}
  x.fillStyle='#b48a2c';x.font='bold 22px "PingFang TC","Noto Sans TC",sans-serif';x.textAlign='center';x.fillText('奶蛙',128,262);}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
function milkFrogStandee(THREE){
 const g=new THREE.Group();g.name='milk-frog-standee';
 const front=new THREE.Mesh(new THREE.PlaneGeometry(1.1,1.65),new THREE.MeshLambertMaterial({map:milkFrogTexture(THREE),emissive:0x3a2c08,transparent:true,alphaTest:.5,side:THREE.FrontSide}));front.position.y=.98;
 const back=new THREE.Mesh(new THREE.PlaneGeometry(1.1,1.65),new THREE.MeshLambertMaterial({map:milkFrogTexture(THREE,true),transparent:true,alphaTest:.5}));back.position.set(0,.98,-.012);back.rotation.y=Math.PI;
 const foot=new THREE.Mesh(new THREE.BoxGeometry(.5,.04,.35),new THREE.MeshLambertMaterial({color:0xb8ab98}));foot.position.y=.02;
 const prop=new THREE.Mesh(new THREE.BoxGeometry(.04,.9,.03),new THREE.MeshLambertMaterial({color:0xb8ab98}));prop.position.set(0,.5,-.18);prop.rotation.x=-.35;
 g.add(front,back,foot,prop);front.castShadow=true;return g;
}
function signTexture(THREE,lines,bg='#b49c94'){const c=document.createElement('canvas');c.width=256;c.height=96;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,256,96);x.fillStyle='#fff';x.textAlign='center';x.font='bold 34px "PingFang TC","Noto Sans TC",sans-serif';x.fillText(lines[0],128,44);x.font='20px "PingFang TC","Noto Sans TC",sans-serif';if(lines[1])x.fillText(lines[1],128,78);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}

// spots: {dogPath:[[x,z]...], frogHomes:[[x,z]...], squirrelHome:[x,z], pigeonHome:[x,z], trainee:{at,face}, booth:{at,face}, delivery:{at,heading,hours}, milkFrog:{spots:{name:[x,z,heading]}, default}}
export function mountCampusLife(THREE,{scene,campus,groundAt=()=>0,spots,storage=globalThis.localStorage}){
 const kit=createToonKit(THREE,{outlineWidth:.008}),root=new THREE.Group();root.name='campus-life';scene.add(root);
 const actors=[],anchors={};
 const place=(obj,x,z)=>{obj.position.set(x,groundAt(x,z),z);};
 const add=(a)=>{actors.push(a);return a;};
 // School dog: night patrol along a road loop; stops and looks at the player when close.
 if(spots.dogPath?.length>1){const m=dogModel(THREE,kit);root.add(m);const st={i:0,t:0},hours=[18,6];let pause=0,phase=0;
  add({name:'dog',update(dt,h,p){m.visible=inHours(h,hours);if(!m.visible){anchors.dog=null;return;}
   const near=Math.hypot(p.x-m.position.x,p.z-m.position.z)<3;let speed=0;
   if(near){faceTo(m,p.x,p.z);m.userData.tail.rotation.z=Math.sin(performance.now()/90)*.5;}
   else if(pause>0)pause-=dt;else{speed=1.1;const s=stepAlong(spots.dogPath,st,speed*dt);Object.assign(st,{i:s.i,t:s.t});place(m,s.x,s.z);m.rotation.y=s.heading;if(rnd()<dt*.04)pause=3+rnd()*4;}
   phase+=dt*speed*7;m.userData.legs.forEach((l,k)=>l.rotation.x=Math.sin(phase+(k%3===0?0:Math.PI))*.5*(speed>0?1:0));
   anchors.dog=[m.position.x,m.position.z];}});
  place(m,...spots.dogPath[0]);}
 // Frogs: hop near the lake shore at night, hop away from the player.
 (spots.frogHomes||[]).forEach(([hx,hz],n)=>{const m=frogModel(THREE,kit);root.add(m);place(m,hx,hz);let hop=null,wait=1+rnd()*3;const hours=[19,5];
  add({name:'frog',update(dt,h,p){m.visible=inHours(h,hours);if(!m.visible)return;if(n===0)anchors.frog=[m.position.x,m.position.z];
   if(hop){hop.t+=dt/.45;const k=Math.min(1,hop.t);m.position.x=hop.x0+(hop.x1-hop.x0)*k;m.position.z=hop.z0+(hop.z1-hop.z0)*k;m.position.y=groundAt(m.position.x,m.position.z)+Math.sin(k*Math.PI)*.25;if(k>=1)hop=null;return;}
   const d=Math.hypot(p.x-m.position.x,p.z-m.position.z);wait-=dt;
   if(d<1.6||wait<0){let a=d<1.6?Math.atan2(m.position.z-p.z,m.position.x-p.x):rnd()*Math.PI*2;let x1=m.position.x+Math.cos(a)*.7,z1=m.position.z+Math.sin(a)*.7;
    if(Math.hypot(x1-hx,z1-hz)>3){a=Math.atan2(hz-m.position.z,hx-m.position.x);x1=m.position.x+Math.cos(a)*.7;z1=m.position.z+Math.sin(a)*.7;}
    hop={t:0,x0:m.position.x,z0:m.position.z,x1,z1};faceTo(m,x1,z1);wait=1.5+rnd()*4;}}});});
 // Squirrel: hops around its tree by day, runs off when the player comes within 4 m.
 if(spots.squirrelHome){const [hx,hz]=spots.squirrelHome,m=squirrelModel(THREE,kit);root.add(m);place(m,hx,hz);let target=null,wait=2,flee=0;const hours=[6,18];
  add({name:'squirrel',update(dt,h,p){m.visible=inHours(h,hours);if(!m.visible){anchors.squirrel=null;return;}anchors.squirrel=[m.position.x,m.position.z];
   const d=Math.hypot(p.x-m.position.x,p.z-m.position.z);
   if(d<4&&flee<=0){const a=Math.atan2(m.position.z-p.z,m.position.x-p.x);target=[hx+Math.cos(a)*7,hz+Math.sin(a)*7];flee=6;}
   flee-=dt;wait-=dt;if(!target&&wait<0){const a=rnd()*Math.PI*2,r=1+rnd()*4;target=[hx+Math.cos(a)*r,hz+Math.sin(a)*r];wait=2+rnd()*5;}
   if(target){const dx=target[0]-m.position.x,dz=target[1]-m.position.z,len=Math.hypot(dx,dz),sp=(flee>0?4:1.6)*dt;
    if(len<=sp){place(m,...target);target=null;}else{faceTo(m,target[0],target[1]);const x=m.position.x+dx/len*sp,z=m.position.z+dz/len*sp;place(m,x,z);m.position.y+=Math.abs(Math.sin(performance.now()/80))*.08;}}
   m.userData.tail.rotation.x=Math.sin(performance.now()/300)*.15;}});}
 // Pigeons: peck by day; flush and fly off when the player walks into the flock, land again later.
 if(spots.pigeonHome){const [hx,hz]=spots.pigeonHome,hours=[6,18];
  for(let n=0;n<6;n++){const m=pigeonModel(THREE,kit);root.add(m);const ox=(rnd()-.5)*4,oz=(rnd()-.5)*4;place(m,hx+ox,hz+oz);m.rotation.y=rnd()*6.3;let fly=0,away=0,dir=rnd()*6.3,peck=rnd()*6;
   add({name:'pigeon',update(dt,h,p){const on=inHours(h,hours);if(!on){m.visible=false;return;}
    if(away>0){away-=dt;m.visible=false;if(away<=0){place(m,hx+ox,hz+oz);m.visible=true;}return;}m.visible=true;
    if(fly>0){fly-=dt;m.position.x+=Math.cos(dir)*6*dt;m.position.z+=Math.sin(dir)*6*dt;m.position.y+=4*dt;if(fly<=0)away=20+rnd()*15;return;}
    if(Math.hypot(p.x-m.position.x,p.z-m.position.z)<2.6){fly=2.2;dir=Math.atan2(m.position.z-p.z,m.position.x-p.x)+(rnd()-.5);faceTo(m,m.position.x+Math.cos(dir),m.position.z+Math.sin(dir));return;}
    peck+=dt*3;m.userData.head.rotation.x=Math.max(0,Math.sin(peck))*.9;}});}
  anchors.pigeons=[hx,hz];}
 // Fixed-station people.
 function person(colors,opts,{at,face,hours,name,setup,turn=true}){const a=createAvatar(THREE,colors,opts);const g=new THREE.Group();g.add(a.group);root.add(g);place(g,...at);g.rotation.y=face??0;setup?.(g,a);let sway=rnd()*6;
  add({name,update(dt,h,p){g.visible=inHours(h,hours);anchors[name]=g.visible?[g.position.x,g.position.z]:null;if(!g.visible)return;sway+=dt;a.group.rotation.y=Math.sin(sway*.6)*.15;a.update(dt,0);
   if(turn&&Math.hypot(p.x-g.position.x,p.z-g.position.z)<4)faceTo(g,p.x,p.z);else g.rotation.y=face??0;}});return g;}
 if(spots.trainee)person({shirt:0xf4f1ea,collar:0x46423e,pants:0x2f2f33,shoe:0x2a2422,sole:0x2a2422,hair:0x2a1d18},{backpack:false},{...spots.trainee,hours:[19,23],name:'teacherTrainee',setup(g){
  const board=new THREE.Mesh(new THREE.BoxGeometry(1.4,.9,.05),new THREE.MeshLambertMaterial({color:0xf8f6f2}));board.position.set(0,1.45,-1.1);const frame=new THREE.Mesh(new THREE.BoxGeometry(1.5,1,.04),new THREE.MeshLambertMaterial({color:0x94a397}));frame.position.set(0,1.45,-1.12);
  const leg=new THREE.Mesh(new THREE.BoxGeometry(.05,1,.05),new THREE.MeshLambertMaterial({color:0x8a8f93}));leg.position.set(0,.5,-1.1);g.add(frame,board,leg);}});
 if(spots.booth)person({shirt:0xb49c94,pants:0x4a4f5a,hair:0x1f1a17},{backpack:false},{...spots.booth,hours:[16,21],name:'clubBooth',setup(g){
  const table=new THREE.Mesh(new THREE.BoxGeometry(1.6,.75,.7),new THREE.MeshLambertMaterial({color:0xece8e2}));table.position.set(0,.375,-.8);
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.6,.6),new THREE.MeshLambertMaterial({map:signTexture(THREE,['社團迎新','歡迎來聊聊'])}));sign.position.set(0,.45,-1.16);sign.rotation.y=Math.PI;
  const flyers=new THREE.Mesh(new THREE.BoxGeometry(.3,.04,.22),new THREE.MeshLambertMaterial({color:0xf2d6a2}));flyers.position.set(.4,.77,-.8);g.add(table,sign,flyers);}});
 if(spots.delivery){const d=spots.delivery;person({shirt:0x6f9a7c,pants:0x3a3f44,helmet:0x6f9a7c,stripe:0xf4f1ea},{backpack:false},{at:d.at,face:d.heading,hours:d.hours,name:'delivery',turn:false,setup(g,a){
  const s=createScooter(THREE);s.scale.setScalar(.62);s.visible=true;g.add(s);a.setRiding(true);
  const box=new THREE.Mesh(new THREE.BoxGeometry(.45,.42,.42),new THREE.MeshLambertMaterial({color:0x6f9a7c}));box.position.set(0,1.05,.62);g.add(box);}});}
 // 奶蛙 standee: stays where it was last moved (HP_13 choice 2 carries it to the activity centre).
 let frog=null;if(spots.milkFrog){frog=milkFrogStandee(THREE);root.add(frog);}
 function placeMilkFrog(){if(!frog)return;const key=readMilkFrog(storage)[campus]||spots.milkFrog.default,s=spots.milkFrog.spots[key]||spots.milkFrog.spots[spots.milkFrog.default];place(frog,s[0],s[1]);frog.rotation.y=s[2]||0;frog.userData.spot=key;anchors.milkFrog=[s[0],s[1]];}
 placeMilkFrog();
 function moveMilkFrog(key,turn=0){const v=readMilkFrog(storage);if(key)v[campus]=key;try{storage?.setItem(MILK_FROG_KEY,JSON.stringify(v));}catch{}placeMilkFrog();if(turn&&frog)frog.rotation.y+=turn;}
 let last=0;
 return{root,anchor:name=>anchors[name]||null,moveMilkFrog,milkFrog:()=>frog,
  update(now,hour,player){const dt=last?Math.min(.1,(now-last)/1000):0;last=now;const p={x:player.x,z:player.z};
   for(const a of actors)a.update(dt,hour,p);}};
}
