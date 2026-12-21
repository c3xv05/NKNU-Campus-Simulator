// 校園 NPC 的遊戲內行為（2026-12-21）：名冊在 data/campus-npcs.js，這裡負責擺放後的動作、對話泡泡與小任務。
// 人物是 avatar.js 的卡通模型（每位 NPC 一個完整模型，數量少）；沒有真人肖像。
import {createAvatar} from './avatar.js';
import {inAnyHours} from './campus-crowds.js';
import {dayKey} from './campus-events.js';

export const NPC_QUEST_KEY='nknu-npc-quest-v1';
// ---------- pure helpers (tests/npc-actors.mjs) ----------
export function readQuests(storage){try{const v=JSON.parse(storage?.getItem(NPC_QUEST_KEY)||'{}');return v&&typeof v==='object'?v:{};}catch{return{};}}
// Today's state of a quest: {got:[...], done:bool, started:bool}; yesterday's progress is dropped.
export function questState(all,id,today=dayKey()){const q=all[id];return q&&q.day===today?{started:true,got:[...(q.got||[])],done:!!q.done}:{started:false,got:[],done:false};}
export function questText(quest,state,stations=quest.stations){
 if(state.done)return quest.after;
 if(!state.started||!state.got.length)return quest.intro;   // just accepted: explain the task first
 const left=stations.filter(s=>!state.got.includes(s));
 return left.length?quest.progress.replace('{left}',left.join('、')):quest.done;
}
// Next line for a talking NPC: cycles through the lines, one per approach.
export const nextLine=(lines,count)=>lines.length?lines[count%lines.length]:'';
// Inset a closed loop toward its centroid (track lane inside the outer edge).
export function insetLoop(ring,by){const cx=ring.reduce((a,p)=>a+p[0],0)/ring.length,cz=ring.reduce((a,p)=>a+p[1],0)/ring.length;
 return ring.map(([x,z])=>{const dx=x-cx,dz=z-cz,l=Math.hypot(dx,dz)||1;return[x-dx/l*by,z-dz/l*by];});}
// A loop on a ring-shaped surface (running track): along `n` rays from the centre of `points`, the first point inside the surface
// plus `lane` metres. Rays that never hit the surface are skipped.
export function trackLane(inside,points,lane=1.2,{n=72,step=.5,reach=150}={}){if(!points.length)return null;
 const cx=points.reduce((a,p)=>a+p[0],0)/points.length,cz=points.reduce((a,p)=>a+p[1],0)/points.length,out=[];
 for(let k=0;k<n;k++){const a=k/n*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);for(let r=0;r<reach;r+=step)if(inside(cx+dx*r,cz+dz*r)){const d=r+lane;if(inside(cx+dx*d,cz+dz*d))out.push([cx+dx*d,cz+dz*d]);break;}}
 return out.length>8?out:null;}
// Convex hull (monotone chain) of [x,z] points.
export function hull(points){const p=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(p.length<3)return p;const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
 const lo=[],up=[];for(const q of p){while(lo.length>=2&&cross(lo.at(-2),lo.at(-1),q)<=0)lo.pop();lo.push(q);}for(const q of p.reverse()){while(up.length>=2&&cross(up.at(-2),up.at(-1),q)<=0)up.pop();up.push(q);}
 return lo.slice(0,-1).concat(up.slice(0,-1));}

const CSS=`.npc-bubble{position:fixed;z-index:30;max-width:min(260px,70vw);padding:8px 12px 9px;border-radius:12px;background:rgba(246,243,238,.95);color:#4b4643;
font:14px/1.45 "PingFang TC","Noto Sans TC",system-ui,sans-serif;box-shadow:0 6px 18px rgba(60,50,45,.18);transform:translate(-50%,-100%);pointer-events:none;opacity:0;transition:opacity .2s}
.npc-bubble.show{opacity:1}.npc-bubble b{display:block;font-size:12px;color:#8a7a72;font-weight:600;margin-bottom:2px}
.npc-bubble:after{content:"";position:absolute;left:50%;bottom:-7px;margin-left:-7px;border:7px solid transparent;border-bottom:0;border-top-color:rgba(246,243,238,.95)}`;

// spots: {npcSpot(npc)->{at:[x,z],face}|null, court(name)->{c:[x,z],r}|null, trackLoop:[[x,z],...]|null, station(name)->[x,z]|null}
export function mountNpcs(THREE,{root,campus,npcs,groundAt=()=>0,spots,storage=globalThis.localStorage,onEvent=null,onToast=null,rnd=Math.random}){
 const anchors={},actors=[],talkers=[],stationTables=[];
 const place=(o,x,z)=>o.position.set(x,groundAt(x,z),z),faceTo=(o,x,z)=>{o.rotation.y=Math.atan2(-(x-o.position.x),-(z-o.position.z));};
 const box=(w,h,d,c)=>new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color:c}));
 function body(look={},n=0){const a=createAvatar(THREE,{...look},{backpack:!!look.backpack});const g=new THREE.Group();g.add(a.group);root.add(g);
  if(look.cap!=null){const c=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.07,14),new THREE.MeshLambertMaterial({color:look.cap}));c.position.set(0,1.79,0);const b=box(.2,.02,.12,look.cap);b.position.set(0,1.76,-.14);g.add(c,b);}
  if(look.hat!=null){const c=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.025,16),new THREE.MeshLambertMaterial({color:look.hat}));c.position.set(0,1.76,0);const t=new THREE.Mesh(new THREE.CylinderGeometry(.11,.13,.12,14),new THREE.MeshLambertMaterial({color:look.hat}));t.position.set(0,1.82,0);g.add(c,t);}
  return{a,g};}
 const headPivot=a=>a.head.parent;
 // ---- one person (stand / wave / sweep / look / read / notes) ----
 function person(npc,at,face){const {a,g}=body(npc.look);place(g,...at);g.rotation.y=face??rnd()*6.28;const home=[...at],baseFace=g.rotation.y;let t=rnd()*6,wave=0,wander=null,wait=2;
  let held=null;
  if(npc.behaviour==='sweep'){const broom=new THREE.Group();const stick=box(.03,1.25,.03,0x8a6a48);stick.position.y=.62;const head=box(.32,.08,.1,0xc9b48a);head.position.y=.02;broom.add(stick,head);broom.position.set(.2,.05,-.45);broom.rotation.x=.45;g.add(broom);held=broom;}
  if(npc.behaviour==='read'){const book=box(.2,.03,.15,0x94a397);book.position.set(0,1.12,-.3);book.rotation.x=-.9;g.add(book);held=book;}
  if(npc.behaviour==='notes'||npc.prop==='clipboard'){const p=box(.2,.28,.015,npc.prop==='clipboard'?0x8a6a48:0xf4f1ea);p.position.set(.12,1.15,-.3);p.rotation.x=-.5;g.add(p);held=p;}
  if(npc.prop==='helmet'&&spots.npcSpot){const s=spots.npcSpot({...npc,search:(npc.search||10)+10,min:6});if(s){const h=new THREE.Mesh(new THREE.SphereGeometry(.16,14,10,0,Math.PI*2,0,Math.PI/2),new THREE.MeshLambertMaterial({color:0x6f9a7c}));place(h,...s.at);h.rotation.z=1.3;h.position.y+=.12;root.add(h);actors.push({update(dt,hr){h.visible=inAnyHours(hr,npc.hours);}});}}
  const me={npc,g,count:0,near:false,visible:false,x:()=>g.position.x,z:()=>g.position.z};
  actors.push({update(dt,hr,p){const on=inAnyHours(hr,npc.hours);g.visible=on;me.visible=on;if(npc.anchor)anchors[npc.anchor]=on?[g.position.x,g.position.z]:null;if(!on)return;t+=dt;
   const d=Math.hypot(p.x-g.position.x,p.z-g.position.z);let speed=0;
   if(npc.behaviour==='sweep'&&d>4){wait-=dt;if(!wander&&wait<0){const ang=rnd()*6.28,r=rnd()*3;wander=[home[0]+Math.cos(ang)*r,home[1]+Math.sin(ang)*r];wait=3+rnd()*4;}
    if(wander){const dx=wander[0]-g.position.x,dz=wander[1]-g.position.z,l=Math.hypot(dx,dz),sp=.5*dt;if(l<=sp)wander=null;else{faceTo(g,wander[0],wander[1]);place(g,g.position.x+dx/l*sp,g.position.z+dz/l*sp);speed=.5;}}}
   if(d<4.5)faceTo(g,p.x,p.z);else if(npc.behaviour!=='sweep')g.rotation.y+=(baseFace-g.rotation.y)*Math.min(1,dt*2);
   a.update(dt,speed);a.group.rotation.y=speed?0:Math.sin(t*.6)*.1;
   const hp=headPivot(a);hp.rotation.set(npc.behaviour==='read'&&d>4.5?.35:0,npc.behaviour==='look'&&d>4.5?Math.sin(t*.9)*.7:0,0);
   if(held&&npc.behaviour==='sweep')held.rotation.y=Math.sin(t*3)*.5;
   if(npc.behaviour==='notes'&&held)held.position.y=1.15+Math.max(0,Math.sin(t*.8))*.1;
   // wave: right arm up and swinging when the player first comes near (again after 20 s away)
   if(npc.behaviour==='wave'){if(d<7&&wave<=-20)wave=2.4;wave-=dt;const L=a.limbs?.[1];if(L&&wave>0){L.shoulder.rotation.set(0,0,2.6);L.elbow.rotation.set(0,0,.35+Math.sin(t*9)*.45);}}
  }});
  talkers.push(me);return me;}
 // ---- joggers on a loop ----
 function joggers(npc,loop){const cum=[0];for(let i=1;i<=loop.length;i++){const a=loop[i-1],b=loop[i%loop.length];cum.push(cum[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1]));}const L=cum.at(-1);
  const at=s=>{s=((s%L)+L)%L;let i=0;while(cum[i+1]<s)i++;const a=loop[i],b=loop[(i+1)%loop.length],t=(s-cum[i])/((cum[i+1]-cum[i])||1);return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];};
  const looks=[{shirt:0xd2b8a3,pants:0x2f3540},{shirt:0x8e9aaf,pants:0x4a4f5a,cap:0xf1ede6},{shirt:0xa8b5a2,pants:0x3a3f48}];
  for(let k=0;k<(npc.count||3);k++){const {a,g}=body({...looks[k%3],hair:[0x1f1a17,0x3a2720,0x2a1d18][k%3]});let s=L*k/(npc.count||3),sp=2.6+k*.35;const me={npc,g,count:0,visible:false,x:()=>g.position.x,z:()=>g.position.z};
   actors.push({update(dt,hr){const on=inAnyHours(hr,npc.hours);g.visible=on;me.visible=on;if(!on)return;s+=sp*dt;const p=at(s),q=at(s+1);place(g,...p);faceTo(g,q[0],q[1]);a.update(dt,sp*1.4);}});talkers.push(me);}}
 // ---- ball players round a court centre ----
 function ballers(npc,court){const n=npc.count||3,ps=[],ball=new THREE.Mesh(new THREE.SphereGeometry(.12,12,9),new THREE.MeshLambertMaterial({color:0xc97f4a}));root.add(ball);
  for(let k=0;k<n;k++){const ang=k/n*6.28+.4,r=Math.min(court.r*.45,3.5),x=court.c[0]+Math.cos(ang)*r,z=court.c[1]+Math.sin(ang)*r;
   const {a,g}=body({shirt:[0xb49c94,0x6f7d8c,0xe8e2d6,0x94a397][k%4],pants:[0x3a3f48,0x4a4f5a][k%2],hair:[0x1f1a17,0x2a1d18,0x3a2720][k%3]});place(g,x,z);faceTo(g,...court.c);
   const me={npc,g,a,home:[x,z],count:0,visible:false,x:()=>g.position.x,z:()=>g.position.z};ps.push(me);talkers.push(me);}
  let from=0,to=1,t=0,dur=1.1;
  actors.push({update(dt,hr){const on=inAnyHours(hr,npc.hours);ball.visible=on;for(const m of ps){m.g.visible=on;m.visible=on;}if(!on)return;
   t+=dt/dur;if(t>=1){t=0;from=to;to=(to+1+Math.floor(rnd()*(n-1)))%n;dur=.8+rnd()*.6;}
   const A=ps[from].g.position,B=ps[to].g.position;ball.position.set(A.x+(B.x-A.x)*t,A.y+1.2+(B.y-A.y)*t+Math.sin(Math.PI*t)*1.6,A.z+(B.z-A.z)*t);
   for(const m of ps){faceTo(m.g,ball.position.x,ball.position.z);m.a.update(dt,0);const L=m.a.limbs?.[1],R=m.a.limbs?.[-1];const ready=m===ps[to]||m===ps[from]?1:0;if(L&&R&&ready){L.shoulder.rotation.x=-1.2;R.shoulder.rotation.x=-1.2;}}}});}
 // ---- quest: stamp stations ----
 let quests=readQuests(storage);const saveQ=()=>{try{storage?.setItem(NPC_QUEST_KEY,JSON.stringify(quests));}catch{}};
 function questNpc(npc,me){const q=npc.quest,tables=[];
  for(const name of q.stations){const at=spots.station?.(name);if(!at)continue;const g=new THREE.Group();const t=box(.9,.75,.55,0xece8e2);t.position.y=.375;const stamp=box(.12,.1,.12,0xb46a5a);stamp.position.set(.2,.8,0);
   const sign=new THREE.Mesh(new THREE.PlaneGeometry(.8,.3),new THREE.MeshLambertMaterial({color:0xb49c94}));sign.position.set(0,.55,-.29);sign.rotation.y=Math.PI;g.add(t,stamp,sign);place(g,...at);root.add(g);tables.push({name,g,at});stationTables.push({name,at});}
  const stations=tables.map(t=>t.name);me.questText=()=>questText(q,questState(quests,q.id),stations);
  me.onTalk=()=>{const s=questState(quests,q.id);const today=dayKey();
   if(!s.started){quests[q.id]={day:today,got:[],done:false};saveQ();return;}
   if(!s.done&&stations.every(n=>s.got.includes(n))){quests[q.id]={day:today,got:s.got,done:true};saveQ();onEvent?.(npc.event,npc);}};
  actors.push({update(dt,hr,p){const s=questState(quests,q.id),open=s.started&&!s.done&&inAnyHours(hr,npc.hours);
   for(const t of tables){t.g.visible=open&&!s.got.includes(t.name);if(t.g.visible&&Math.hypot(p.x-t.at[0],p.z-t.at[1])<2.6){s.got.push(t.name);quests[q.id]={day:dayKey(),got:s.got,done:false};saveQ();onToast?.(`✅ 蓋到「${t.name}」章（${s.got.length}/${stations.length}）`);}}}});}
 for(const npc of npcs){
  if(npc.behaviour==='jog'){if(spots.trackLoop?.length>3)joggers(npc,spots.trackLoop);continue;}
  if(npc.behaviour==='ball'){const c=spots.court?.(npc.court);if(c)ballers(npc,c);continue;}
  const s=spots.npcSpot?.(npc);if(!s)continue;const me=person(npc,s.at,s.face);if(npc.quest)questNpc(npc,me);}
 // ---- speech bubble for the nearest NPC within 3 m ----
 let bubble=null,current=null;const V=new THREE.Vector3();
 if(typeof document!=='undefined'){if(!document.getElementById('npc-bubble-css')){const st=document.createElement('style');st.id='npc-bubble-css';st.textContent=CSS;document.head.append(st);}
  bubble=document.createElement('div');bubble.className='npc-bubble';bubble.setAttribute('role','status');bubble.setAttribute('aria-live','polite');document.body.append(bubble);}
 function talk(me){me.count++;me.onTalk?.();}
 function update(dt,hour,player,camera){
  for(const a of actors)a.update(dt,hour,player);
  let best=null,bd=3;for(const m of talkers){if(!m.visible)continue;const d=Math.hypot(player.x-m.x(),player.z-m.z());if(d<bd){bd=d;best=m;}m.near=m.near&&d<4.5;}
  if(best!==current){if(best&&!best.near){best.near=true;talk(best);}current=best;}
  if(!bubble)return;
  if(!current||!camera){bubble.classList.remove('show');return;}
  const n=current.npc,text=current.questText?current.questText():nextLine(n.lines||[],Math.max(0,current.count-1));
  if(bubble.dataset.text!==n.name+text){bubble.dataset.text=n.name+text;bubble.replaceChildren(Object.assign(document.createElement('b'),{textContent:n.name+'・'+n.role}),document.createTextNode(text));}
  V.set(current.g.position.x,current.g.position.y+2.15,current.g.position.z).project(camera);
  if(V.z>1||V.z<-1){bubble.classList.remove('show');return;}
  bubble.style.left=Math.min(innerWidth-140,Math.max(140,(V.x+1)/2*innerWidth))+'px';bubble.style.top=Math.max(96,(1-V.y)/2*innerHeight)+'px';bubble.classList.add('show');
 }
 return{anchors,update,talkers,stations:stationTables,quests:()=>quests};
}
