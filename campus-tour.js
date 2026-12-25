// Automatic guided tour (2026-12-17, user: 期末成果展示用的自動導覽／電影運鏡).
// The camera flies a fixed route from the gate up the hillside, orbits each stop while a caption
// introduces it, and ends on a whole-campus view. The player is not moved: stopping the tour hands
// the camera back to wherever the player was standing.
// Stops are looked up by name in campus.json, so relocated buildings keep their tour positions.
// Captions describe what the simulator models; they are not verified campus facts beyond that.

export const TOUR_STOPS=[
 {id:'gate',title:'校門口',text:'從校門出發。整個燕巢校區依 OpenStreetMap 輪廓與公開高程重建，再依現場回饋逐段校正坡度。',at:'gate',radius:[34,70],height:[6,38],sweep:-.55,duration:10},
 {id:'lake',title:'映月湖',text:'沿師大路上坡，第一片湖景。道路、人行道與湖岸共用同一個連續高度場，不留斷差。',water:'映月湖',radius:60,height:34,sweep:.7},
 {id:'jiyuan',title:'霽遠樓',text:'五層雙翼宿舍。依原始平面圖重建房間、走廊、樓梯與衛浴，每一層都走得進去。',place:'霽遠樓',radius:62,height:40,sweep:-.75},
 {id:'canteen',title:'歸燕食巢',text:'學生餐廳。建築與門前的詠霽路依國土測繪中心 2023 年正射影像調整位置與路寬。',place:'歸燕食巢',radius:58,height:36,sweep:.7},
 {id:'yongxu',title:'詠絮樓',text:'L 形宿舍，量體依俯瞰示意圖重描。',place:'詠絮樓',radius:60,height:42,sweep:-.6},
 {id:'plaza',title:'致理・高斯・寰宇',text:'三棟教學大樓圍出上下兩層廣場，樓層高低依平面圖對齊；三棟都做出可以走進去的室內。',places:['致理大樓','高斯大樓','寰宇大樓'],radius:95,height:66,sweep:.85,duration:12},
 {id:'bio',title:'生科 A・B 館',text:'生物科技館與生物教學大樓依平面圖重建，東側花園平台、之字坡道與花台階梯一路接到坡下道路。',places:['生科 A 館（生物科技館）','生科 B 館（生物教學大樓）'],radius:80,height:52,sweep:-.7,face:1.9},
 {id:'technology',title:'科技大樓',text:'校區北端的教學與研究大樓。',place:'科技大樓',radius:70,height:48,sweep:.6},
 {id:'yanwo',title:'燕窩',text:'學生宿舍，依平面圖重建地下一樓到七樓，走廊、寢室、樓梯與電梯都能走進去；地下一樓是餐廳與K書中心，一樓平台上有花園。',place:'燕窩',radius:72,height:50,sweep:-.6},
 {id:'field',title:'操場',text:'四百公尺跑道，西側是階梯看台與司令台，北邊有露天劇場。',place:'操場',radius:105,height:60,sweep:.65},
 {id:'biyin',title:'碧茵湖',text:'校區東側的湖，湖岸樹林依實地觀察配置。',water:'碧茵湖',radius:85,height:48,sweep:-.6},
 {id:'library',title:'圖資大樓',text:'依平面圖重建兩層室內，西側扇形廣場與台階連接道路。可用「找教室」直接導引到各個空間。',place:'圖資大樓',radius:62,height:38,sweep:.75},
 {id:'overview',title:'燕巢校區全景',text:'謝謝觀看！按「結束導覽」就能自己走一走：步行、騎機車、開車，或按 F 找教室。',overview:true,radius:[430,520],height:[330,380],sweep:.5,duration:12},
];

const centre=ring=>({x:ring.reduce((s,p)=>s+p[0],0)/ring.length,z:ring.reduce((s,p)=>s+p[1],0)/ring.length});
const span=ring=>{const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);return Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs));};
const pair=v=>Array.isArray(v)?v:[v,v];

// Resolves each stop to a world target (x, z) and the camera orbit it flies; pure, so tests can run it in node.
export function planTour(campus,{heightAt=()=>0,stops=TOUR_STOPS}={}){
 const byName=name=>[...campus.places,...campus.buildings].find(p=>p.name===name);
 const shots=[];
 for(const stop of stops){
  let target,size=0,top=0;
  if(stop.at==='gate'){const g=campus.gate;target={x:(g[0][0]+g[1][0])/2,z:(g[0][1]+g[1][1])/2};}
  else if(stop.water){const lake=campus.water.find(w=>w.name===stop.water);if(!lake)continue;target=centre(lake.ring);size=span(lake.ring);}
  else if(stop.overview){const b=campus.boundary;target=centre(b);size=span(b);}
  else{const found=(stop.places||[stop.place]).map(byName).filter(Boolean);if(!found.length)continue;
   const cs=found.map(p=>centre(p.ring));target={x:cs.reduce((s,c)=>s+c.x,0)/cs.length,z:cs.reduce((s,c)=>s+c.z,0)/cs.length};
   size=Math.max(...found.map(p=>span(p.ring)));top=Math.max(...found.map(p=>p.height||0));}
  const ground=heightAt(target.x,target.z);
  // Long buildings need the camera further out to stay clear of their wings.
  const fit=top>0?Math.max(1,size*.68/Math.max(...pair(stop.radius))):1;
  shots.push({...stop,target:{x:target.x,y:ground+(stop.overview?0:Math.min(top*.45,10)),z:target.z},size,top,
   radius:pair(stop.radius).map(r=>r*fit),height:pair(stop.height).map(h=>h*fit+(stop.overview?0:Math.max(0,top-25)*.6)),duration:stop.duration||9});
 }
 // Each orbit starts on the side the camera arrives from, so the flight keeps moving forward;
// `face` (radians, 0 = camera south of the target, π/2 = east) centres the orbit on a chosen side instead.
 for(let i=0;i<shots.length;i++){
  const s=shots[i],prev=shots[i-1],next=shots[i+1];
  s.azimuth=Number.isFinite(s.face)?s.face-s.sweep/2:prev?Math.atan2(prev.target.x-s.target.x,prev.target.z-s.target.z):next?Math.atan2(s.target.x-next.target.x,s.target.z-next.target.z):0;
 }
 for(let i=0;i<shots.length;i++){const a=orbitPose(shots[i],1).pos,b=orbitPose(shots[(i+1)%shots.length],0).pos;shots[i].travel=Math.min(10,Math.max(4.5,Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)/45));}
 return shots;
}

// Camera on an orbit at progress u (0..1): constant angular speed, radius and height eased between their ends.
export function orbitPose(shot,u){
 const e=u*u*(3-2*u),r=shot.radius[0]+(shot.radius[1]-shot.radius[0])*e,h=shot.height[0]+(shot.height[1]-shot.height[0])*e,a=shot.azimuth+shot.sweep*u,t=shot.target;
 return {pos:{x:t.x+Math.sin(a)*r,y:t.y+h,z:t.z+Math.cos(a)*r},look:{x:t.x,y:t.y,z:t.z}};
}
function orbitVelocity(shot,u){const d=1e-3,a=orbitPose(shot,Math.max(0,u-d)),b=orbitPose(shot,Math.min(1,u+d)),k=1/((Math.min(1,u+d)-Math.max(0,u-d))*shot.duration);return {x:(b.pos.x-a.pos.x)*k,y:(b.pos.y-a.pos.y)*k,z:(b.pos.z-a.pos.z)*k};}
const hermite=(p0,v0,p1,v1,t,T)=>{const t2=t*t,t3=t2*t;return p0*(2*t3-3*t2+1)+v0*T*(t3-2*t2+t)+p1*(-2*t3+3*t2)+v1*T*(t3-t2);};
const smooth=t=>t*t*t*(t*(t*6-15)+10);

// Flight between two orbits: Hermite curve matching both orbit velocities, lifted mid-way for long hops.
export function transitionPose(from,to,t){
 const T=from.travel,p0=orbitPose(from,1),p1=orbitPose(to,0),v0=orbitVelocity(from,1),v1=orbitVelocity(to,0);
 const dist=Math.hypot(p1.pos.x-p0.pos.x,p1.pos.z-p0.pos.z),lift=Math.min(70,dist*.18)*Math.sin(Math.PI*t)**2,s=smooth(t);
 return {pos:{x:hermite(p0.pos.x,v0.x,p1.pos.x,v1.x,t,T),y:hermite(p0.pos.y,v0.y,p1.pos.y,v1.y,t,T)+lift,z:hermite(p0.pos.z,v0.z,p1.pos.z,v1.z,t,T)},
  look:{x:p0.look.x+(p1.look.x-p0.look.x)*s,y:p0.look.y+(p1.look.y-p0.look.y)*s,z:p0.look.z+(p1.look.z-p0.look.z)*s}};
}

// Runtime controller. The page calls update(dt) each frame and apply(camera) after its own camera code.
export function createCampusTour({THREE,campus,heightAt,overlay,onStart=()=>{},onEnd=()=>{}}){
 const shots=planTour(campus,{heightAt});
 const state={active:false,paused:false,loop:false,index:0,phase:'orbit',time:0,pose:null};
 const focus=new THREE.Vector3(),eye=new THREE.Vector3();
 const el=sel=>overlay.querySelector(sel);
 function caption(){
  const s=shots[state.index];
  el('.tour-step').textContent=`${state.index+1} / ${shots.length}`;
  el('.tour-title').textContent=s.title;el('.tour-text').textContent=s.text;
  overlay.classList.toggle('tour-moving',state.phase!=='orbit');
 }
 function progress(){
  const total=shots.reduce((s,x,i)=>s+x.duration+(i<shots.length-1?x.travel:0),0);
  let done=0;for(let i=0;i<state.index;i++)done+=shots[i].duration+shots[i].travel;
  done+=state.phase==='orbit'?state.time:shots[state.index].duration+state.time;
  el('.tour-bar span').style.width=Math.min(100,done/total*100).toFixed(1)+'%';
 }
 function go(index){state.index=(index+shots.length)%shots.length;state.phase='orbit';state.time=0;caption();}
 function start({loop=false,from=0}={}){
  if(!shots.length)return false;
  state.active=true;state.paused=false;state.loop=loop;go(from);
  overlay.hidden=false;el('.tour-pause').textContent='⏸ 暫停';el('.tour-pause').setAttribute('aria-pressed','false');
  onStart();return true;
 }
 function stop(){if(!state.active)return;state.active=false;overlay.hidden=true;onEnd();}
 function pause(value=!state.paused){state.paused=value;el('.tour-pause').textContent=value?'▶ 繼續':'⏸ 暫停';el('.tour-pause').setAttribute('aria-pressed',String(value));}
 function next(){if(state.index===shots.length-1&&!state.loop){stop();return;}go(state.index+1);}
 function previous(){go(state.phase==='orbit'&&state.time<1.5?state.index-1:state.index);}
 function update(dt){
  if(!state.active)return;
  if(!state.paused){
   state.time+=dt;const s=shots[state.index];
   if(state.phase==='orbit'&&state.time>=s.duration){
    if(state.index===shots.length-1&&!state.loop){stop();return;}
    state.phase='travel';state.time-=s.duration;caption();
   }
   if(state.phase==='travel'&&state.time>=s.travel){const left=state.time-s.travel;go(state.index+1);state.time=left;}
  }
  const s=shots[state.index];
  const pose=state.phase==='orbit'?orbitPose(s,Math.min(1,state.time/s.duration)):transitionPose(s,shots[(state.index+1)%shots.length],Math.min(1,state.time/s.travel));
  // Keep the camera clear of the hillside under it.
  pose.pos.y=Math.max(pose.pos.y,heightAt(pose.pos.x,pose.pos.z)+8);
  state.pose=pose;eye.set(pose.pos.x,pose.pos.y,pose.pos.z);focus.set(pose.look.x,pose.look.y,pose.look.z);
  progress();
 }
 function apply(camera){if(!state.active||!state.pose)return;camera.position.copy(eye);camera.lookAt(focus);}
 el('.tour-pause').onclick=()=>pause();
 el('.tour-next').onclick=()=>next();
 el('.tour-prev').onclick=()=>previous();
 el('.tour-exit').onclick=()=>stop();
 function goTo(index,time=0){if(!state.active)return;go(index);state.time=time;}
 return {shots,state,start,stop,pause,next,previous,goTo,update,apply,
  get active(){return state.active;},focus,eye,
  // Distance from camera to what it looks at, so the page can push the fog back for aerial shots.
  viewDistance:()=>eye.distanceTo(focus)};
}
