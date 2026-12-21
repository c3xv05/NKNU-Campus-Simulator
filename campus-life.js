// 校園裡的動物、固定站點 NPC 與奶蛙立牌（2026-12-18 使用者同意：先動物、再固定站點 NPC，人群最後做）。
// 動物只遠看：玩家太靠近時會走開或飛走，沒有餵食互動。NPC 只在自己的時段出現，事件卡用 anchor 名稱找到他們的位置。
// 全部是卡通近似模型，沒有真人、真實店家或品牌。奶蛙立牌是使用者要求的期末專案彩蛋，正面印使用者提供的原圖。
// 2026-12-21 人群：發傳單的人（完整人物）、排隊與通勤人潮（campus-crowds.js，instanced）。
import {createToonKit} from './toon.js';
import {createAvatar} from './avatar.js';
import {createScooter} from './scooter.js';
import {inHours} from './campus-events.js';
import {mountCrowds,inAnyHours,FLYER_TEXTS} from './campus-crowds.js';
import {mountNpcs} from './npc-actors.js';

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

// 2026-12-18 使用者要求「完全照我給的圖」：立牌正面直接印使用者提供的奶蛙圖（assets/milk-frog.webp，
// 去背原圖、不重畫），外加立牌常見的白邊；背面是同輪廓的紙板色，印「搬到下一個地方」的提醒。
export const MILK_FROG_IMAGE=new URL('./assets/milk-frog.webp',import.meta.url).href;
export const MILK_FROG_ASPECT=359/720;            // source image width / height
export function milkFrogTexture(THREE,back=false,{src=MILK_FROG_IMAGE}={}){
 const W=420,H=800,pad=30,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
 const img=new Image();img.decoding='async';
 img.onload=()=>{
  const w=W-pad*2,h=H-pad*2;
  // silhouette = the image's alpha, grown by a ring of copies (white standee border)
  const sil=document.createElement('canvas');sil.width=W;sil.height=H;const sx=sil.getContext('2d');
  for(let k=0;k<24;k++){const a=k/24*Math.PI*2;sx.drawImage(img,pad+Math.cos(a)*12,pad+Math.sin(a)*12,w,h);}
  sx.drawImage(img,pad,pad,w,h);sx.globalCompositeOperation='source-in';sx.fillStyle=back?'#d8c9a8':'#ffffff';sx.fillRect(0,0,W,H);
  x.clearRect(0,0,W,H);x.drawImage(sil,0,0);
  if(back){x.save();x.translate(W,0);x.scale(-1,1);x.globalAlpha=.18;x.drawImage(img,pad,pad,w,h);x.restore();   // faint print-through, mirrored like the back of a board
   x.fillStyle='#5d4a1c';x.textAlign='center';x.font='bold 26px "PingFang TC","Noto Sans TC",sans-serif';
   ['我是流動奶蛙','合照後請把我','搬到下一個地方！','⚠ 勿放消防通道','勿放教室與宿舍內'].forEach((s,i)=>x.fillText(s,W/2-10,300+i*40));}
  else x.drawImage(img,pad,pad,w,h);
  t.needsUpdate=true;};
 img.src=src;return t;
}
function milkFrogStandee(THREE){
 // 1.75 m tall board, width follows the image's proportions (plus the white border)
 const g=new THREE.Group();g.name='milk-frog-standee';const H=1.75,W=H*420/800;
 const tex=milkFrogTexture(THREE);   // emissiveMap keeps the printed colours close to the source image in shade
 const front=new THREE.Mesh(new THREE.PlaneGeometry(W,H),new THREE.MeshLambertMaterial({map:tex,emissiveMap:tex,emissive:0x666666,transparent:true,alphaTest:.5,side:THREE.FrontSide}));front.position.y=H/2+.03;
 const back=new THREE.Mesh(new THREE.PlaneGeometry(W,H),new THREE.MeshLambertMaterial({map:milkFrogTexture(THREE,true),transparent:true,alphaTest:.5}));back.position.set(0,H/2+.03,-.012);back.rotation.y=Math.PI;
 const foot=new THREE.Mesh(new THREE.BoxGeometry(.5,.04,.35),new THREE.MeshLambertMaterial({color:0xb8ab98}));foot.position.y=.02;
 const prop=new THREE.Mesh(new THREE.BoxGeometry(.04,.9,.03),new THREE.MeshLambertMaterial({color:0xb8ab98}));prop.position.set(0,.5,-.18);prop.rotation.x=-.35;
 g.add(front,back,foot,prop);front.castShadow=true;return g;
}
function signTexture(THREE,lines,bg='#b49c94'){const c=document.createElement('canvas');c.width=256;c.height=96;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,256,96);x.fillStyle='#fff';x.textAlign='center';x.font='bold 34px "PingFang TC","Noto Sans TC",sans-serif';x.fillText(lines[0],128,44);x.font='20px "PingFang TC","Noto Sans TC",sans-serif';if(lines[1])x.fillText(lines[1],128,78);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}

// spots: {dogPath:[[x,z]...], frogHomes:[[x,z]...], squirrelHome:[x,z], pigeonHome:[x,z], trainee:{at,face}, booth:{at,face}, delivery:{at,heading,hours}, milkFrog:{spots:{name:[x,z,heading]}, default}}
export function mountCampusLife(THREE,{scene,campus,groundAt=()=>0,spots,storage=globalThis.localStorage,crowds=null,onFlyer=null,npcs=null,npcSpots=null,onNpcEvent=null,onToast=null}){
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
 // Flyer handers (2026-12-21 人群): pace near their spot in their hours; walk up within 2.2 m and one of them holds out a
 // flyer (fictional generic clubs, see FLYER_TEXTS). Each hander offers again only after 90 s.
 for(const [n,f] of (spots.flyers||[]).entries()){let cool=0,offer=0,wander=null,wait=1+rnd()*3;const home=f.at,text=()=>FLYER_TEXTS[Math.floor(rnd()*FLYER_TEXTS.length)];
  const a=createAvatar(THREE,{shirt:f.shirt??[0xc4a69b,0x8e9aaf,0xa8b5a2][n%3],pants:0x4a4f5a,hair:[0x1f1a17,0x3a2720,0x2a1d18][n%3]},{backpack:false});const g=new THREE.Group();g.add(a.group);root.add(g);place(g,...home);g.rotation.y=f.face??0;
  const stack=new THREE.Mesh(new THREE.BoxGeometry(.22,.05,.3),new THREE.MeshLambertMaterial({color:0xf4f1ea}));stack.position.set(.26,.98,-.1);
  const sheet=new THREE.Mesh(new THREE.PlaneGeometry(.15,.21),new THREE.MeshLambertMaterial({color:0xf6ead2,emissive:0x5a5246,side:THREE.DoubleSide}));sheet.position.set(-.18,1.12,-.32);sheet.rotation.x=-.5;g.add(stack,sheet);
  const name='flyer'+n;
  add({name,update(dt,h,p){g.visible=inAnyHours(h,f.hours);anchors[name]=g.visible?[g.position.x,g.position.z]:null;if(!g.visible)return;cool-=dt;
   const d=Math.hypot(p.x-g.position.x,p.z-g.position.z);
   if(d<2.2&&cool<=0){cool=90;offer=2.5;onFlyer?.(text());}
   if(d<5){faceTo(g,p.x,p.z);a.update(dt,0);}
   else{wait-=dt;if(!wander&&wait<0){const ang=rnd()*Math.PI*2,r=rnd()*2.5;const x=home[0]+Math.cos(ang)*r,z=home[1]+Math.sin(ang)*r;wander=(f.free?.(x,z)??true)?[x,z]:null;wait=2+rnd()*4;}
    if(wander){const dx=wander[0]-g.position.x,dz=wander[1]-g.position.z,len=Math.hypot(dx,dz),sp=.8*dt;if(len<=sp){place(g,...wander);wander=null;a.update(dt,0);}else{faceTo(g,wander[0],wander[1]);place(g,g.position.x+dx/len*sp,g.position.z+dz/len*sp);a.update(dt,.8);}}else a.update(dt,0);}
   offer=Math.max(0,offer-dt);const k=Math.min(1,offer*2);sheet.position.set(-.18+.1*k,1.12+.12*k,-.32-.3*k);sheet.rotation.x=-.5+.4*k;}});}
 // Crowds (queues and commute streams, campus-crowds.js): instanced, cheap.
 const crowd=crowds?mountCrowds(THREE,{root,heightAt:groundAt,...crowds}):null;
 if(crowd)add({name:'crowd',update(dt,h,p){crowd.update(dt,h,p);Object.assign(anchors,crowd.anchors);}});
 // NPC roster (data/campus-npcs.js, npc-actors.js): everyday passers-by, talking classmates, the stamp quest and event NPCs.
 let camera=null;const npcLayer=npcs?.length?mountNpcs(THREE,{root,campus,npcs,groundAt,spots:npcSpots||{},storage,onEvent:onNpcEvent,onToast:onToast||onFlyer,rnd}):null;
 if(npcLayer)add({name:'npcs',update(dt,h,p){npcLayer.update(dt,h,p,camera);Object.assign(anchors,npcLayer.anchors);}});
 // 奶蛙 standee: stays where it was last moved (HP_13 choice 2 carries it to the activity centre).
 let frog=null;if(spots.milkFrog){frog=milkFrogStandee(THREE);root.add(frog);}
 function placeMilkFrog(){if(!frog)return;const key=readMilkFrog(storage)[campus]||spots.milkFrog.default,s=spots.milkFrog.spots[key]||spots.milkFrog.spots[spots.milkFrog.default];place(frog,s[0],s[1]);frog.rotation.y=s[2]||0;frog.userData.spot=key;anchors.milkFrog=[s[0],s[1]];}
 placeMilkFrog();
 function moveMilkFrog(key,turn=0){const v=readMilkFrog(storage);if(key)v[campus]=key;try{storage?.setItem(MILK_FROG_KEY,JSON.stringify(v));}catch{}placeMilkFrog();if(turn&&frog)frog.rotation.y+=turn;}
 let last=0;
 return{root,anchor:name=>anchors[name]||null,moveMilkFrog,milkFrog:()=>frog,crowd,npcs:npcLayer,
  update(now,hour,player,cam=null){const dt=last?Math.min(.1,(now-last)/1000):0;last=now;camera=cam;const p={x:player.x,z:player.z};
   for(const a of actors)a.update(dt,hour,p);}};
}
