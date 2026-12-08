import {createToonKit} from './toon.js';
// Player and NPC body (shared by index.html, heping.js, drive.js and npcs.js). Front is -z.
// Two looks (user 2026-12-08):
//   'semi'    五頭身半Q (default): ~5 heads (1.63 m), black toon outline, big eyes with a highlight,
//             light blush, smooth high-segment shapes (user: not polygonal).
//   'classic' the original 7.3-head cartoon (1.76 m), kept so the user can switch back.
// Choose with AVATAR_STYLE below, or per browser: ?avatar=classic|semi or localStorage
// `nknu-avatar-style` (the Yanchao 🌗 menu writes it). The scooter is sized to the look
// (scooterScale) so the rider still fits it.
// Both looks share one gait: walking below ~5.8 m/s, and a real running stride (forward lean,
// high knees, heel fold, bent elbows pumping, flight bounce, torso twist) blended in up to
// ~8 m/s, so running is not just a faster walk (user 2026-12-08).
// NPCs pass options.colors to override parts of the palette and backpack:false.
export const AVATAR_STYLE='semi';
export const AVATAR_STYLES={
 semi:{label:'五頭身半Q',height:1.63,scooterScale:.93},
 classic:{label:'原版卡通',height:1.76,scooterScale:1},
};
export const AVATAR_STYLE_KEY='nknu-avatar-style';
export function avatarStyle(){
 try{const q=new URLSearchParams(globalThis.location?.search||'').get('avatar');if(AVATAR_STYLES[q])return q;}catch{}
 try{const v=globalThis.localStorage?.getItem(AVATAR_STYLE_KEY);if(AVATAR_STYLES[v])return v;}catch{}
 return AVATAR_STYLE;
}
const PALETTE={skin:0xf2c6a2,hair:0x3a2720,shirt:0x3d8fd8,collar:0xf4f1ea,pants:0x2e3d5e,shoe:0xf5f3ee,sole:0xe2493b,bag:0xf2b233,strap:0x9a6a1c,eye:0x231b18,shine:0xffffff,cheek:0xeba596,helmet:0xffffff,stripe:0xe2493b};

// ---- 五頭身半Q ----
function buildSemi(THREE,C,withBag){
 const group=new THREE.Group();group.name='human-avatar';
 const {part,pivot}=createToonKit(THREE,{outlineWidth:.014});
 const cap=(r,len)=>new THREE.CapsuleGeometry(r,len,10,24),ball=(r,w=32,h=24)=>new THREE.SphereGeometry(r,w,h);

 // Torso pivot sits on the ground so the whole body can lean; hips at 0.6 m.
 const torso=pivot(group,0,0,0,'torso');
 const body=part(torso,cap(.17,.24),C.shirt,{y:.88,sx:1.05,sz:.8,name:'body'});
 part(torso,new THREE.TorusGeometry(.07,.02,12,32),C.collar,{y:1.13,rx:Math.PI/2,sx:1.15,outline:false});
 const hips=part(torso,cap(.145,.07),C.pants,{y:.64,rz:Math.PI/2,sz:.85,name:'hips'});
 const backpack=withBag?part(torso,cap(.12,.14),C.bag,{y:.9,z:.17,sx:1.3,sz:.6,name:'backpack'}):null;
 if(withBag)for(const s of [-1,1])part(torso,cap(.016,.26,6),C.strap,{x:s*.09,y:.92,z:-.02,rz:s*.12,outline:false});

 // Head (~0.5 m tall including hair): big eyes with highlights and blush.
 const headPivot=pivot(torso,0,1.13,0,'head-pivot');
 part(headPivot,new THREE.CylinderGeometry(.05,.055,.07,20),C.skin,{y:.02,outline:false});
 const head=part(headPivot,ball(.25),C.skin,{y:.25,sy:1.02,name:'head'});
 part(headPivot,new THREE.SphereGeometry(.262,32,18,0,Math.PI*2,0,Math.PI*.5),C.hair,{y:.28,rx:.28,name:'hair'});
 part(headPivot,ball(.14,24,16),C.hair,{y:.39,z:.08,sx:1.6,sy:.85,outline:false});
 part(headPivot,ball(.2,24,16),C.hair,{y:.27,z:.09,sx:1.18,sy:1.08,outline:false});
 for(const s of [-1,1]){
  part(headPivot,ball(.035,16,12),C.eye,{x:s*.09,y:.23,z:-.23,sy:1.5,sz:.5,outline:false});
  part(headPivot,ball(.012,10,8),C.shine,{x:s*.082,y:.26,z:-.245,outline:false});
  part(headPivot,ball(.035,14,10),C.cheek,{x:s*.15,y:.17,z:-.2,sy:.5,sz:.3,outline:false});
  part(headPivot,ball(.04,14,10),C.skin,{x:s*.25,y:.24,sx:.45,outline:false});
 }
 const helmet=part(headPivot,new THREE.SphereGeometry(.285,32,16,0,Math.PI*2,0,Math.PI/2),C.helmet,{y:.29,sy:1.02,name:'helmet'});
 part(helmet,new THREE.TorusGeometry(.26,.014,8,40,Math.PI),C.stripe,{y:.06,rx:Math.PI/2,rz:Math.PI/2,outline:false});helmet.visible=false;

 // Limbs: shoulder/elbow and hip/knee/ankle pivots so the gait can bend them.
 const limbs={};
 for(const s of [-1,1]){
  const shoulder=pivot(torso,s*.2,1.04,0);part(shoulder,cap(.052,.1),C.shirt,{y:-.09});
  const elbow=pivot(shoulder,0,-.19,0);part(elbow,cap(.043,.09),C.skin,{y:-.07});part(elbow,ball(.055),C.skin,{y:-.17,sz:.85});
  const hip=pivot(torso,s*.085,.6,0);part(hip,cap(.07,.14),C.pants,{y:-.13});
  const knee=pivot(hip,0,-.27,0);part(knee,cap(.063,.13),C.pants,{y:-.12});
  const ankle=pivot(knee,0,-.25,0);part(ankle,ball(.078),C.shoe,{y:-.01,z:-.035,sy:.62,sz:1.45});
  part(ankle,new THREE.CylinderGeometry(.07,.072,.016,24),C.sole,{y:-.05,z:-.035,sz:1.5,outline:false});
  limbs[s]={shoulder,elbow,hip,knee,ankle};
 }

 return{group,body,head,headPivot,torso,backpack,helmet,limbs,
  ride:{y:.24,lean:.2,hip:1.35,knee:-1.25,ankle:.1,shoulder:1.3,elbow:.12,spread:.14},stride:.95};
}

// ---- 原版卡通 (the model before 2026-12-08, geometry unchanged) ----
function buildClassic(THREE,C,withBag){
 const group=new THREE.Group();group.name='human-avatar';
 const {part,pivot}=createToonKit(THREE);
 const cap=(r,len,seg=10)=>new THREE.CapsuleGeometry(r,len,4,seg),ball=(r,w=14,h=10)=>new THREE.SphereGeometry(r,w,h);
 const torso=pivot(group,0,0,0,'torso');
 const body=part(torso,cap(.15,.26),C.shirt,{y:1.22,sx:1.12,sz:.72,name:'body'});
 part(torso,new THREE.TorusGeometry(.06,.018,6,14),C.collar,{y:1.44,rx:Math.PI/2,sx:1.2,outline:false});
 const hips=part(torso,cap(.13,.08),C.pants,{y:.98,rz:Math.PI/2,sx:1,sy:1.05,sz:.85,name:'hips'});
 const backpack=withBag?part(torso,cap(.11,.16),C.bag,{y:1.22,z:.16,sx:1.35,sz:.62,name:'backpack'}):null;
 if(withBag)for(const s of [-1,1])part(torso,cap(.018,.32,6),C.strap,{x:s*.1,y:1.25,z:-.01,rz:s*.12,outline:false});

 // Head.
 const headPivot=pivot(torso,0,1.47,0,'head-pivot');
 part(headPivot,new THREE.CylinderGeometry(.045,.05,.08,10),C.skin,{y:.02,outline:false});
 const head=part(headPivot,ball(.11,18,14),C.skin,{y:.16,sy:1.12,sz:1.04,name:'head'});
 part(headPivot,new THREE.SphereGeometry(.118,18,10,0,Math.PI*2,0,Math.PI*.42),C.hair,{y:.18,z:.012,rx:.28,sy:1.1,sz:1.08,name:'hair'});
 part(headPivot,ball(.112,14,10),C.hair,{y:.16,z:.03,sx:1.02,sy:1.02,sz:.95,outline:false});
 part(headPivot,cap(.03,.12,8),C.hair,{y:.235,z:-.085,rz:Math.PI/2,rx:.35,outline:false});
 for(const s of [-1,1]){part(headPivot,ball(.018,10,8),C.eye,{x:s*.042,y:.163,z:-.104,sy:1.5,sz:.6,outline:false});part(headPivot,ball(.022,8,6),C.skin,{x:s*.112,y:.155,sx:.5,outline:false});}
 const helmet=part(headPivot,new THREE.SphereGeometry(.135,18,10,0,Math.PI*2,0,Math.PI/2),C.helmet,{y:.18,sy:1.05,name:'helmet'});
 part(helmet,new THREE.TorusGeometry(.12,.012,6,20,Math.PI),C.stripe,{y:.04,rx:Math.PI/2,rz:Math.PI/2,outline:false});helmet.visible=false;

 // Limbs: shoulder/hip pivots with elbow/knee joints so the walk can bend them.
 const limbs={};
 for(const s of [-1,1]){
  const shoulder=pivot(torso,s*.205,1.4,0),upper=part(shoulder,cap(.045,.2),C.shirt,{y:-.13});
  const elbow=pivot(shoulder,0,-.28,0);part(elbow,cap(.039,.19),C.skin,{y:-.12});part(elbow,ball(.045),C.skin,{y:-.27,sz:.8});
  const hip=pivot(torso,s*.092,.94,0),thigh=part(hip,cap(.072,.3),C.pants,{y:-.21});
  const knee=pivot(hip,0,-.43,0);part(knee,cap(.06,.3),C.pants,{y:-.2});
  const ankle=pivot(knee,0,-.44,0);part(ankle,cap(.055,.14,10),C.shoe,{y:.03,z:-.04,rx:Math.PI/2,sx:1.05});part(ankle,new THREE.BoxGeometry(.11,.022,.25),C.sole,{y:-.012,z:-.04,outline:false});
  limbs[s]={shoulder,elbow,hip,knee,ankle};
 }

 return{group,body,head,headPivot,torso,backpack,helmet,limbs,
  ride:{y:-.07,lean:.12,hip:1.4,knee:-1.45,ankle:.1,shoulder:.95,elbow:.4,spread:.08},stride:1.4};
}

export function createAvatar(THREE,{colors={},backpack:withBag=true,style=avatarStyle()}={}){
 const look=AVATAR_STYLES[style]?style:AVATAR_STYLE,C={...PALETTE,...colors};
 const m=(look==='classic'?buildClassic:buildSemi)(THREE,C,withBag);
 const {group,body,head,headPivot,torso,backpack,helmet,limbs,ride}=m;
 let riding=false,phase=0,swing=0,run=0;
 function pose(){
  if(riding){
   torso.position.set(0,ride.y,0);torso.rotation.set(ride.lean,0,0);headPivot.rotation.set(0,0,0);
   for(const s of [-1,1]){const L=limbs[s];L.hip.rotation.set(ride.hip,0,s*.08);L.knee.rotation.set(ride.knee,0,0);L.ankle.rotation.set(ride.ankle,0,0);L.shoulder.rotation.set(ride.shoulder,0,s*ride.spread);L.elbow.rotation.set(ride.elbow,0,0);}
   return;
  }
  const w=swing*(1-run),r=swing*run;
  // Running has a flight phase: the body rises twice per cycle; walking only bobs a little.
  const bob=Math.abs(Math.cos(phase))*.022*w+Math.abs(Math.sin(phase))*.075*r;
  torso.position.set(0,bob,0);
  torso.rotation.set(.03*w+.2*r,Math.sin(phase)*.16*r,0);   // +x tips the top towards -z (forward)
  headPivot.rotation.set(-.04*w-.17*r,-Math.sin(phase)*.12*r,0);   // keep the eyes forward while the torso leans and twists
  for(const s of [-1,1]){
   const L=limbs[s],p=phase+(s>0?0:Math.PI),sn=Math.sin(p),cs=Math.cos(p);
   // Legs: walk = modest swing, knee bends while the leg swings forward; run = longer reach,
   // strong knee fold on recovery (heel towards the seat), knee drive up in front.
   const hipWalk=sn*.5,hipRun=sn*.85+.25;
   const kneeWalk=-(Math.max(0,cs)*.75+.04),kneeRun=-(.3+Math.max(0,cs)*1.65+Math.max(0,-sn)*.35);
   L.hip.rotation.set(hipWalk*w+hipRun*r,0,0);
   L.knee.rotation.set(kneeWalk*w+kneeRun*r,0,0);
   L.ankle.rotation.set((Math.max(0,cs)*.25)*r-sn*.1*w,0,0);
   // Arms swing opposite to the leg on the same side; running pumps them with elbows ~85°.
   L.shoulder.rotation.set(-sn*.42*w-sn*.95*r+.1*r,0,s*(.07+.1*r));
   L.elbow.rotation.set(.15+.2*w+1.35*r+Math.max(0,-sn)*.25*r,0,0);
  }
 }
 function setRiding(value){riding=value;helmet.visible=riding;pose();}
 // speed in m/s. Stride (metres per half cycle) grows by ~60% from walking to running.
 function update(dt,speed=0){
  const target=riding?0:Math.min(1,speed/3.5);swing+=(target-swing)*Math.min(1,dt*10);
  const runTarget=riding?0:Math.min(1,Math.max(0,(speed-5.8)/2.2));run+=(runTarget-run)*Math.min(1,dt*7);
  if(swing>.01)phase+=dt*Math.max(speed,1)/(m.stride+.6*run*m.stride/.95)*Math.PI;else phase=0;
  pose();
 }
 pose();
 return{group,body,head,headPivot,torso,backpack,setRiding,update,style:look,height:AVATAR_STYLES[look].height,state:()=>({phase,swing,run,riding})};
}
