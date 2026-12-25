// 校園人群（2026-12-21，使用者：「做人群場景（排隊、發傳單、通勤人潮）」）。
// 人群是通用的卡通路人，沒有真人、真實社團或店家；時段與人數是模型近似，不是實測的人流。
// 效能（使用者用 Intel MacBook Air）：所有路人共用一組 InstancedMesh（約 14 個 draw call，含描邊），不論同時有幾個人。
import {inHours} from './campus-events.js';
import {createToonKit} from './toon.js';

// ---------- pure helpers (tests/campus-crowds.mjs) ----------
export function inAnyHours(h,hours){return Array.isArray(hours?.[0])?hours.some(w=>inHours(h,w)):inHours(h,hours);}
// 0 outside the window, rising to 1 in the middle and back down at the end (people trickle in, peak, thin out).
export function rushLevel(h,hours){
 const wins=Array.isArray(hours?.[0])?hours:[hours];let best=0;
 for(const [a,b] of wins){if(!inHours(h,[a,b]))continue;const len=((b-a)+24)%24||24,t=(((h-a)%24)+24)%24/len;best=Math.max(best,Math.sin(Math.PI*Math.min(1,Math.max(0,t)))**.6);}
 return best;
}
// A* on a lazy grid. costAt(x,z) -> Infinity (blocked) or >=1 (1 = preferred walkway). edgeOk(ax,az,bx,bz) can veto a step
// (Yanchao: retaining walls and drops). Returns [[x,z],...] from near `from` to near `to`, string-pulled, or null.
export function gridPath(from,to,costAt,opts={}){const it=gridPathSteps(from,to,costAt,opts);for(;;){const r=it.next();if(r.done)return r.value;}}
// Same search as a generator that yields every `slice` expanded cells, so a page can spread an expensive search over frames.
export function* gridPathSteps(from,to,costAt,{cell=2,margin=40,edgeOk=null,snap=14,maxVisit=60000,slice=150}={}){
 const x0=Math.min(from[0],to[0])-margin,z0=Math.min(from[1],to[1])-margin,nx=Math.ceil((Math.max(from[0],to[0])+margin-x0)/cell)+1,nz=Math.ceil((Math.max(from[1],to[1])+margin-z0)/cell)+1;
 const N=nx*nz,cost=new Float32Array(N).fill(-1),cx=i=>x0+(i%nx)*cell,cz=i=>z0+Math.floor(i/nx)*cell;
 const C=i=>{if(cost[i]<0){const v=costAt(cx(i),cz(i));cost[i]=Number.isFinite(v)?Math.max(1,v):Infinity;}return cost[i];};
 const idx=(x,z)=>{const i=Math.round((x-x0)/cell),k=Math.round((z-z0)/cell);return i<0||k<0||i>=nx||k>=nz?-1:k*nx+i;};
 // nearest open cell, searched ring by ring outwards (stops at the first ring that has one; yields between rings)
 function* near(p){const r=Math.ceil(snap/cell),ci=Math.round((p[0]-x0)/cell),ck=Math.round((p[1]-z0)/cell);
  for(let d=0;d<=r;d++){let best=-1,bd=Infinity;for(let k=-d;k<=d;k++)for(let i=-d;i<=d;i++){if(Math.max(Math.abs(i),Math.abs(k))!==d)continue;const a=ci+i,b=ck+k;if(a<0||b<0||a>=nx||b>=nz)continue;const e=i*i+k*k;if(e<bd&&Number.isFinite(C(b*nx+a))){bd=e;best=b*nx+a;}}if(best>=0)return best;yield;}return -1;}
 const s=yield* near(from),g=yield* near(to);if(s<0||g<0)return null;
 const gs=new Float64Array(N).fill(Infinity),prev=new Int32Array(N).fill(-1),closed=new Uint8Array(N),heap=[];
 const push=(f,i)=>{heap.push([f,i]);let k=heap.length-1;while(k){const p=(k-1)>>1;if(heap[p][0]<=heap[k][0])break;[heap[p],heap[k]]=[heap[k],heap[p]];k=p;}};
 const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let k=0;for(;;){const l=2*k+1,r=l+1;let m=k;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===k)break;[heap[m],heap[k]]=[heap[k],heap[m]];k=m;}}return top;};
 const gx=cx(g),gz=cz(g),h=i=>Math.hypot(cx(i)-gx,cz(i)-gz)/cell;
 gs[s]=0;push(h(s),s);let visits=0;
 const D=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
 while(heap.length){const [,i]=pop();if(closed[i])continue;closed[i]=1;if(i===g)break;if(++visits>maxVisit)return null;if(visits%slice===0)yield;
  const a=i%nx,b=Math.floor(i/nx);
  for(const [da,db,w] of D){const na=a+da,nb=b+db;if(na<0||nb<0||na>=nx||nb>=nz)continue;const j=nb*nx+na;if(closed[j])continue;const cj=C(j);if(!Number.isFinite(cj))continue;
   if(da&&db&&(!Number.isFinite(C(b*nx+na))||!Number.isFinite(C(nb*nx+a))))continue;   // no corner cutting past walls
   if(edgeOk&&!edgeOk(cx(i),cz(i),cx(j),cz(j)))continue;
   const ng=gs[i]+w*(C(i)+cj)/2;if(ng<gs[j]){gs[j]=ng;prev[j]=i;push(ng+h(j),j);}}}
 if(prev[g]<0&&g!==s)return null;
 const cells=[];for(let i=g;i>=0;i=prev[i]){cells.push(i);if(i===s)break;}cells.reverse();
 // String pulling: skip ahead while the straight line stays on cells no dearer than its ends and every step is allowed.
 const ok=(i,j)=>{const ax=cx(i),az=cz(i),bx=cx(j),bz=cz(j),len=Math.hypot(bx-ax,bz-az),n=Math.ceil(len/(cell*.4)),lim=Math.max(C(i),C(j))+1e-6;let px=ax,pz=az;
  for(let k=1;k<=n;k++){const x=ax+(bx-ax)*k/n,z=az+(bz-az)*k/n,c=idx(x,z);if(c<0||!(C(c)<=lim))return false;if(edgeOk&&!edgeOk(px,pz,x,z))return false;px=x;pz=z;}return true;};
 const out=[cells[0]];for(let i=0;i<cells.length-1;){let j=cells.length-1;while(j>i+1&&!ok(cells[i],cells[j])){j--;if(j%8===0)yield;}out.push(cells[j]);i=j;}
 return out.map(i=>[cx(i),cz(i)]);
}
// Where people leave / enter a building: the ring vertex nearest the other end of their trip, pushed `out` metres away from the
// building's centre (so routes start beside the facade facing the destination instead of at an enclosed courtyard).
// With isFree, vertices are tried nearest-first until the pushed point is open (e.g. not outside the campus fence).
export function doorToward(ring,toward,out=3,isFree=null){const cx=ring.reduce((a,p)=>a+p[0],0)/ring.length,cz=ring.reduce((a,p)=>a+p[1],0)/ring.length;
 const push=p=>{const dx=p[0]-cx,dz=p[1]-cz,l=Math.hypot(dx,dz)||1;return[p[0]+dx/l*out,p[1]+dz/l*out];};
 const order=[...ring].sort((a,b)=>Math.hypot(a[0]-toward[0],a[1]-toward[1])-Math.hypot(b[0]-toward[0],b[1]-toward[1]));
 if(isFree)for(const v of order){const d=push(v);if(isFree(d[0],d[1]))return d;}
 return push(order[0]);}
// Resample a polyline every `step` metres (heights are then sampled on the dense points, so long straight legs follow the ground).
export function resample(path,step=2){const out=[path[0].slice()];for(let i=1;i<path.length;i++){const [ax,az]=path[i-1],[bx,bz]=path[i],len=Math.hypot(bx-ax,bz-az),n=Math.max(1,Math.ceil(len/step));for(let k=1;k<=n;k++)out.push([ax+(bx-ax)*k/n,az+(bz-az)*k/n]);}return out;}
// Queue positions behind the head: people face `heading` (avatar convention: front = -z) and line up behind it; the line bends
// around anything isFree rejects.
export function queueSlots(head,heading,n,{spacing=.8,isFree=()=>true}={}){
 const out=[[head[0],head[1]]];let dir=Math.atan2(Math.cos(heading),Math.sin(heading));   // angle of the "behind" direction in x/z
 for(let k=1;k<n;k++){const [px,pz]=out[out.length-1];let placed=false;
  for(const turn of [0,.35,-.35,.7,-.7,1.05,-1.05,1.5,-1.5]){const a=dir+turn,x=px+Math.cos(a)*spacing,z=pz+Math.sin(a)*spacing;
   if(isFree(x,z)&&out.every(q=>Math.hypot(q[0]-x,q[1]-z)>spacing*.9)){out.push([x,z]);dir=a;placed=true;break;}}
  if(!placed)break;}
 return out;
}
// Point at distance s along a path with cumulative lengths `cum`; returns {x,z,y,dx,dz,i}.
export function pointAt(path,cum,s,hint=0){let i=Math.max(0,Math.min(hint,cum.length-2));while(i<cum.length-2&&cum[i+1]<s)i++;while(i>0&&cum[i]>s)i--;
 const a=path[i],b=path[i+1],len=cum[i+1]-cum[i]||1e-6,t=Math.min(1,Math.max(0,(s-cum[i])/len));
 return{x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,y:(a[2]??0)+((b[2]??0)-(a[2]??0))*t,dx:(b[0]-a[0])/len,dz:(b[1]-a[1])/len,i};}
export const FLYER_TEXTS=['吉他社期初社大：週三晚上見','登山社新生健行：報名中','熱舞社迎新成發：歡迎來看','桌遊社：每週四晚上開桌','攝影社外拍：帶手機就能來','志工服務隊：寒假營隊招募'];

// ---------- runtime ----------
const PALETTE={shirt:[0xb49c94,0x94a397,0x8e9aaf,0xd8c9a8,0xc4a69b,0xe8e2d6,0x7c8a8f,0xa8b5a2,0xd2b8a3,0x9c8f9e,0x6f7d8c,0xf1ede6],
 pants:[0x3a3f48,0x4a4f5a,0x5d6472,0x6b6358,0x2f3540,0x8a8f93],hair:[0x1f1a17,0x2a1d18,0x3a2720,0x4a3428,0x1d1d1b],skin:[0xf2c6a2,0xe9b991,0xf5d2b3,0xdca883],
 bag:[0x94a397,0xb49c94,0x6f7d8c,0xd8c9a8,0x3a3f48,0xc9a46a]};
export function createCrowdPool(THREE,max=48){
 // Same look as the player / NPC avatars (toon.js: three-step toon shading + inverted-hull outline), but every body part is one
 // InstancedMesh shared by all people (legs, arms, shoes and eyes hold two instances per person): ~12 draw calls in total.
 const root=new THREE.Group();root.name='campus-crowd';
 const kit=createToonKit(THREE,{outlineWidth:.01}),mat=kit.mat(0xffffff);
 const cap=(r,len)=>new THREE.CapsuleGeometry(r,len,3,8);
 const mk=(geo,name,per=1,outline=true,color=true)=>{const n=max*per,m=new THREE.InstancedMesh(geo,color?mat:kit.mat(0x231b18),n);m.name='crowd-'+name;m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);if(color)m.setColorAt(0,new THREE.Color());m.castShadow=false;root.add(m);
  if(outline){const o=new THREE.InstancedMesh(geo,kit.outlineMaterial,n);o.instanceMatrix=m.instanceMatrix;o.count=0;o.frustumCulled=false;o.name=m.name+'-outline';root.add(o);m.userData.outline=o;}return m;};
 const torso=mk(cap(.15,.3),'torso'),hips=mk(cap(.13,.06).rotateZ(Math.PI/2),'hips',1,false),head=mk(new THREE.SphereGeometry(.11,12,10),'head'),hair=mk(new THREE.SphereGeometry(.118,12,8,0,Math.PI*2,0,Math.PI*.48),'hair',1,false);
 const legs=mk(cap(.068,.66).translate(0,-.4,0),'legs',2),arms=mk(cap(.045,.5).translate(0,-.3,0),'arms',2),shoes=mk(cap(.055,.14).rotateX(Math.PI/2),'shoes',2,false),bag=mk(cap(.11,.16),'bag'),eyes=mk(new THREE.SphereGeometry(.018,6,5),'eyes',2,false,false);
 const parts=[torso,hips,head,hair,legs,arms,shoes,bag,eyes];
 const people=[],M=new THREE.Matrix4(),P=new THREE.Matrix4(),Q=new THREE.Quaternion(),E=new THREE.Euler(),S=new THREE.Vector3(1,1,1),V=new THREE.Vector3(),col=new THREE.Color();
 let seed=97;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,pick=a=>a[Math.floor(rnd()*a.length)];
 function spawn(x,y,z,h=0){if(people.length>=max)return null;
  const p={x,y,z,h,phase:rnd()*6,swing:0,speed:0,c:{shirt:pick(PALETTE.shirt),pants:pick(PALETTE.pants),hair:pick(PALETTE.hair),skin:pick(PALETTE.skin),shoe:pick([0xf5f3ee,0x3a3f48,0x8a8f93,0xe8e2d6]),bag:rnd()<.7?pick(PALETTE.bag):null},scale:.94+rnd()*.12};
  people.push(p);return p;}
 function remove(p){const i=people.indexOf(p);if(i>=0)people.splice(i,1);}
 const L=new THREE.Matrix4(),local=(x,y,z,rx=0,sx=1,sy=1,sz=1)=>{E.set(rx,0,0);Q.setFromEuler(E);V.set(x,y,z);S.set(sx,sy,sz);return L.compose(V,Q,S);};
 function set(mesh,i,l,color){M.multiplyMatrices(P,l);mesh.setMatrixAt(i,M);if(color!=null&&mesh.instanceColor)mesh.setColorAt(i,col.setHex(color));}
 function update(dt){
  let n=0;
  for(const p of people){const target=Math.min(1,p.speed/1.2);p.swing+=(target-p.swing)*Math.min(1,dt*8);if(p.swing>.02)p.phase+=dt*Math.max(p.speed,.8)*4.2;
   const sw=Math.sin(p.phase)*.5*p.swing,bob=Math.abs(Math.cos(p.phase))*.03*p.swing;
   E.set(0,p.h,0);Q.setFromEuler(E);V.set(p.x,p.y+bob,p.z);S.setScalar(p.scale);P.compose(V,Q,S);
   set(torso,n,local(0,1.22,0,0,1.12,1,.72),p.c.shirt);set(hips,n,local(0,.98,0,0,1,1.05,.85),p.c.pants);
   set(head,n,local(0,1.63,0,0,1,1.12,1.04),p.c.skin);set(hair,n,local(0,1.65,.012,.28,1.02,1.1,1.08),p.c.hair);
   for(const [k,side] of [[0,-1],[1,1]]){const legSw=side*sw,armSw=-side*sw*.8;
    set(legs,2*n+k,local(side*.092,.94,0,legSw),p.c.pants);
    const footZ=-Math.sin(legSw)*.86,footY=.94-Math.cos(legSw)*.86;set(shoes,2*n+k,local(side*.092,Math.max(.05,footY+.04),footZ-.04),p.c.shoe);
    set(arms,2*n+k,local(side*.205,1.4,0,armSw),p.c.shirt);
    set(eyes,2*n+k,local(side*.042,1.65,-.104,0,1,1.5,.6));}
   set(bag,n,p.c.bag==null?local(0,1.22,0,0,0,0,0):local(0,1.22,.16,0,1.35,1,.62),p.c.bag??0);n++;}
  for(const m of parts){const per=m===legs||m===arms||m===shoes||m===eyes?2:1;m.count=n*per;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;if(m.userData.outline)m.userData.outline.count=n*per;}
 }
 return{root,people,spawn,remove,update,rnd};
}

// spec: {queues:[{name,heading,hours,slots:[[x,z],...],busEvery,capacity,boardEvery}],
//        streams:[{name,hours,perMinute,routes:[{from,to}],join?:queueName}], heightAt, pathFor(from,to)->[[x,z],...]|null}
// Found routes are kept in localStorage (key per campus + CROWD_ROUTE_VERSION; bump it when walkways or buildings change).
export const CROWD_ROUTE_VERSION=1;
export function mountCrowds(THREE,{root,heightAt=()=>0,pathFor,queues=[],streams=[],max=48,cacheId=null,storage=globalThis.localStorage}){
 const cacheKey=cacheId&&`nknu-crowd-routes-v${CROWD_ROUTE_VERSION}:${cacheId}`;let cache={};try{cache=cacheKey&&JSON.parse(storage?.getItem(cacheKey)||'{}')||{};}catch{cache={};}
 const pool=createCrowdPool(THREE,max);root.add(pool.root);const rnd=pool.rnd;
 const Q=queues.map(q=>({busEvery:150,capacity:18,boardEvery:1.3,...q,slots:q.slots.map(([x,z])=>[x,z,heightAt(x,z)]),members:[],boardT:0,leaving:[]}));
 const routes=new Map(),pending=[];
 function routeFor(r){const key=r.from.join()+'>'+r.to.join();if(!routes.has(key)){routes.set(key,undefined);pending.push([key,r]);}return routes.get(key);}
 // pathFor may return a path or a generator (gridPathSteps): a generator is advanced for at most `budget` ms per frame.
 // The slice is ~20% of the last frame (4-12 ms), so slow machines still finish in a reasonable number of frames.
 let job=null,lastWork=0;
 function work(){const now=performance.now(),budget=Math.min(12,Math.max(4,lastWork?(now-lastWork)*.2:4));lastWork=now;
  while(!job&&pending.length){const [key,r]=pending.shift();if(Array.isArray(cache[key])){build(key,r,cache[key],0,0,true);continue;}const res=pathFor(r.from,r.to);job={key,r,it:res&&typeof res.next==='function'?res:null,res,ms:0};}
  if(!job)return;const t0=performance.now();
  if(job.it){let n;do{n=job.it.next();}while(!n.done&&performance.now()-t0<budget);const el=performance.now()-t0;job.ms+=el;job.worst=Math.max(job.worst||0,el);if(!n.done)return;job.res=n.value;}
  const j=job;job=null;build(j.key,j.r,j.res,j.ms,j.worst);}
 function build(key,r,raw,ms,worst=ms,cached=false){if(!raw||raw.length<2){routes.set(key,null);console.info('[crowd] no route',r.from,r.to,Math.round(ms)+'ms');return;}
  if(!cached&&cacheKey){cache[key]=raw.map(([x,z])=>[Math.round(x*10)/10,Math.round(z*10)/10]);try{storage?.setItem(cacheKey,JSON.stringify(cache));}catch{}}
  const path=resample(raw,2).map(([x,z])=>[x,z,heightAt(x,z)]),cum=[0];for(let i=1;i<path.length;i++)cum.push(cum[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));routes.set(key,{path,cum,len:cum[cum.length-1],ms,worst,cached});}
 const S=streams.map(s=>({...s,acc:rnd()*.5}));const walkers=[];
 const queueOf=name=>Q.find(q=>q.name===name);
 function stepTo(p,x,z,y,speed,dt){const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);if(d<.05){p.speed=0;return true;}const s=Math.min(d,speed*dt);p.x+=dx/d*s;p.z+=dz/d*s;p.y+=(y-p.y)*Math.min(1,dt*6);p.h=Math.atan2(-dx,-dz);p.speed=speed;return d-s<.05;}
 const anchors={};let warm=false;
 function update(dt,hour,player){
  work();   // route searches, a few ms per frame
  // Arriving mid-rush (page load or a time jump): once the routes are ready, fast-forward ~2 minutes so the paths and the
  // queue are already busy instead of filling up from nothing.
  const active=S.some(s=>rushLevel(hour,s.hours)>0);
  if(!active)warm=false;
  else if(!warm&&!pending.length&&!job&&S.every(s=>rushLevel(hour,s.hours)<=0||s.routes.every(r=>routeFor(r)!==undefined))){warm=true;for(let k=0;k<480;k++)sim(.25,hour,{x:1e9,z:1e9});}
  sim(dt,hour,player);pool.update(dt);
 }
 function sim(dt,hour,player){
  for(const s of S){const lvl=rushLevel(hour,s.hours);
   if(lvl<=0){continue;}
   const rs=s.routes.map(routeFor).filter(Boolean);if(!rs.length)continue;
   s.acc+=dt*s.perMinute/60*lvl;
   while(s.acc>=1){s.acc-=1;if(pool.people.length>=max-2)break;const r=rs[Math.floor(rnd()*rs.length)],p0=r.path[0];
    const p=pool.spawn(p0[0],p0[2],p0[1]);if(!p)break;walkers.push({p,r,s:0,seg:0,off:(rnd()-.5)*1.6,speed:1.05+rnd()*.5,wait:0,join:s.join});}}
  // walkers along their routes
  for(let k=walkers.length-1;k>=0;k--){const w=walkers[k],p=w.p;
   const pt=pointAt(w.r.path,w.r.cum,w.s,w.seg);w.seg=pt.i;
   const ahead=Math.hypot(player.x-(p.x-Math.sin(p.h)*.8),player.z-(p.z-Math.cos(p.h)*.8))<.9;   // someone in the way: wait, then step round
   if(ahead&&w.wait<2.5){w.wait+=dt;p.speed=0;continue;}if(!ahead)w.wait=0;
   w.s+=w.speed*dt;const q=pointAt(w.r.path,w.r.cum,Math.min(w.s,w.r.len),w.seg),fade=Math.min(1,w.s/6,(w.r.len-w.s)/6);
   const nx=-q.dz,nz=q.dx,off=w.off*Math.max(0,fade);p.x=q.x+nx*off;p.z=q.z+nz*off;p.y=q.y;p.h=Math.atan2(-q.dx,-q.dz);p.speed=w.speed;
   if(w.s>=w.r.len){walkers.splice(k,1);const qq=w.join&&queueOf(w.join);
    if(qq&&qq.members.length<qq.slots.length&&inAnyHours(hour,qq.hours))qq.members.push(p);else pool.remove(p);}}
  // queues: shuffle forward to the slot, the head boards every few seconds
  // A bus comes every `busEvery` seconds and takes up to `capacity` people, one every `boardEvery` s; after the window the rest board.
  for(const q of Q){const open=inAnyHours(hour,q.hours);q.busT=(q.busT??q.busEvery*.6)+dt;q.boardT+=dt;
   if(q.busT>=q.busEvery||!open){if(!q.boarding&&q.members.length){q.boarding=open?q.capacity:q.members.length;}q.busT=0;}
   if(q.boarding>0&&q.members.length&&q.boardT>q.boardEvery){q.boardT=0;q.boarding--;const p=q.members.shift();const a=q.heading;q.leaving.push({p,x:p.x-Math.sin(a)*3,z:p.z-Math.cos(a)*3});}
   if(!q.members.length)q.boarding=0;
   q.members.forEach((p,i)=>{const s=q.slots[i];stepTo(p,s[0],s[1],s[2],1,dt);if(Math.hypot(s[0]-p.x,s[1]-p.z)<.06){p.h=q.heading;p.speed=0;}});
   for(let k=q.leaving.length-1;k>=0;k--){const l=q.leaving[k];if(stepTo(l.p,l.x,l.z,l.p.y,1.2,dt)){pool.remove(l.p);q.leaving.splice(k,1);}}
   anchors[q.name]=q.members.length>=3?[q.slots[0][0],q.slots[0][1]]:null;}
 }
 return{update,anchors,pool,queues:Q,walkers,routes,ready:()=>!pending.length&&!job};
}
