// Working lifts of 致理 (user 2026-12-23: 開放電梯，四座全通 B1–8F) and 寰宇 (三座: 中央兩座 1F–6F, 南側 B1–6F). Shaft and door positions come from interior.json
// `elevators` (LIFTS in scripts/build-zhili-interior.py and scripts/build-huanyu-interior.py); car fittings, speeds and door timing are model values.
// createElevators() is the pure logic (positions in the drawing frame, floors by index) that the walking surface asks for closed doors;
// addElevators() draws it. The car carries its passenger in one step at the end of the trip, while its doors are shut, so no slab needs a hole.
const DOOR_TIME=.9,DWELL=5,HEAD=2.25;
const dist=(p,r)=>Math.hypot(Math.max(r[0]-p[0],0,p[0]-r[2]),Math.max(r[1]-p[1],0,p[1]-r[3]));
export const tripTime=n=>1.4+.8*Math.abs(n);
export function createElevators(specs,labels){
 const home=labels.indexOf('1F'),serve=s=>new Set(s.floors?s.floors.map(l=>labels.indexOf(l)).filter(i=>i>=0):labels.keys()),   // `floors`: a car that skips some floors (Huanyu: only the south car goes to B1, none to the roof)
  cars=specs.map((s,i)=>({...s,serves:serve(s),index:i,floor:[home,Math.min(4,labels.length-1),home,labels.length-1][i%4],open:0,phase:'idle',queue:[],timer:0,t:0,from:0,pos:0}));
 for(const c of cars)c.pos=c.floor;
 const inside=(c,p)=>dist(p,c.shaft)===0;
 const carAt=p=>cars.find(c=>inside(c,p))??null;
 const passable=(c,fi)=>c.floor===fi&&c.phase!=='moving'&&c.open>.85;
 // Someone in the doorway (or right in front of it) keeps the doors open.
 const doorway=(c,p,fi)=>!!p&&fi===c.floor&&(inside(c,p)?dist(p,c.opening)<.06:dist(p,c.opening)<.34);
 function blocked(p,r,fi,riding){
  for(const c of cars){const d=dist(p,c.opening);if(d>=r+.02||!c.serves.has(fi))continue;
   if(!riding&&passable(c,fi))continue;
   if(!inside(c,p)||d<.02)return true;}
  return false;
 }
 function request(c,fi){if(c.serves.has(fi)&&!c.queue.includes(fi))c.queue.push(fi);}
 // Lobby call: a car already at this floor opens, otherwise the bank's nearest one comes.
 function call(bank,fi){
  const own=cars.filter(c=>c.bank===bank&&c.serves.has(fi)),coming=own.find(c=>c.queue.includes(fi));if(coming)return coming;
  const cost=c=>Math.abs((c.phase==='moving'?c.queue[0]:c.floor)-fi)+(c.queue.length?3:0);
  const c=own.reduce((a,b)=>cost(b)<cost(a)?b:a);request(c,fi);return c;
 }
 // p = passenger on foot (drawing frame) on floor index fi, or null. Returns {car,from,to} when a passenger has just been carried.
 function update(dt,p=null,fi=-1){
  let ride=null;
  for(const c of cars){
   const rider=!!p&&fi===c.floor&&inside(c,p);
   if(c.phase==='idle'){if(c.queue.includes(c.floor))c.phase='opening';else if(c.queue.length){c.phase='moving';c.t=0;c.from=c.floor;}}
   else if(c.phase==='opening'){c.queue=c.queue.filter(q=>q!==c.floor);c.open=Math.min(1,c.open+dt/DOOR_TIME);if(c.open===1){c.phase='open';c.timer=DWELL;}}
   else if(c.phase==='open'){
    if(c.queue.includes(c.floor)){c.queue=c.queue.filter(q=>q!==c.floor);c.timer=DWELL;}
    if(rider&&c.queue.length)c.timer=Math.min(c.timer,.4);
    if(doorway(c,p,fi)||(rider&&!c.queue.length))c.timer=Math.max(c.timer,.4);else c.timer-=dt;   // the doors wait for a passenger who has not chosen a floor
    if(c.timer<=0)c.phase='closing';}
   else if(c.phase==='closing'){if(doorway(c,p,fi)||c.queue.includes(c.floor)){c.phase='opening';continue;}c.open=Math.max(0,c.open-dt/DOOR_TIME);if(c.open===0)c.phase='idle';}
   else if(c.phase==='moving'){
    const to=c.queue[0],T=tripTime(to-c.from);c.t+=dt;const u=Math.min(1,c.t/T);c.pos=c.from+(to-c.from)*u*u*(3-2*u);
    if(u===1){if(rider)ride={car:c,from:c.from,to};c.floor=to;c.pos=to;c.phase='opening';}}
  }
  return ride;
 }
 // What a walker can do here: {car,inside} or null. Outside = on the lobby side, within reach of a landing door.
 function near(p,fi){
  if(fi<0)return null;const at=carAt(p);if(at)return{car:at,inside:true};
  let best=null;for(const c of cars){if(!c.serves.has(fi))continue;const o=c.opening,front=c.face==='x0'?o[0]-p[0]:c.face==='y0'?o[1]-p[1]:p[1]-o[3],d=dist(p,o);if(front>0&&d<1.5&&(!best||d<best.d))best={car:c,inside:false,d};}
  return best;
 }
 const direction=c=>c.phase==='moving'?Math.sign(c.queue[0]-c.from):0,label=c=>labels[Math.round(c.pos)];
 return{cars,labels,blocked,call,request,update,near,carAt,direction,label};
}

const COLORS={door:0xb4bab6,edge:0x6f7773,frame:0x8b938f,steel:0xb9bdb9,dark:0x3f4544,wall:0xcdc6b9,back:0xc0b8ab,floor:0x8c867c,ceiling:0xe6e2d8,light:0xfffdf4,mirror:0xc3d0d1,button:0xf1e6cf,call:0xe3b98f};
export function addElevators(THREE,{group,props,frame:f,floors,lifts}){
 const tint=new THREE.Color(),basic=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
 // Boxes given in the drawing frame [x0,y0,x1,y1] with heights, merged into one unlit mesh (indoor walls are unlit too); faces get a fixed shade.
 function merged(boxes,name){const pos=[],col=[];
  for(const[r,y0,y1,c]of boxes){const q=[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]].map(p=>f.toWorld(...p)),v=(i,y)=>[q[i][0],y,q[i][1]];
   const face=(a,b,d,e,s)=>{tint.setHex(COLORS[c]).multiplyScalar(c==='light'?1:s);for(const p of[a,b,d,a,d,e]){pos.push(...p);col.push(tint.r,tint.g,tint.b);}};
   face(v(0,y1),v(1,y1),v(2,y1),v(3,y1),1);face(v(0,y0),v(1,y0),v(2,y0),v(3,y0),.82);
   for(let i=0;i<4;i++){const j=(i+1)%4;face(v(i,y0),v(j,y0),v(j,y1),v(i,y1),i%2?.9:.96);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));const m=new THREE.Mesh(g,basic);m.name=name;return m;}
 // Upright sign quads facing n (drawing frame), all showing the car's display texture.
 function signs(list,mat,name){const pos=[],uv=[];
  for(const{p,n,y,w,h}of list){const a=f.toWorld(...p),b=f.toWorld(p[0]+n[0],p[1]+n[1]),nx=b[0]-a[0],nz=b[1]-a[1],R=[nz*w/2,-nx*w/2],P=(s,t)=>[a[0]+R[0]*s,y+h/2*t,a[1]+R[1]*s];
   for(const[s,t]of[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){pos.push(...P(s,t));uv.push((s+1)/2,(t+1)/2);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));const m=new THREE.Mesh(g,mat);m.name=name;return m;}
 // Local axes of a car: `along` the door, `out` towards the lobby. L(s0,s1,d0,d1) is a drawing rectangle s along the door, d metres in from the car's front edge.
 const local=c=>{const S=c.shaft,x0=c.face==='x0';return{lo:x0?S[1]:S[0],hi:x0?S[3]:S[2],o0:x0?c.opening[1]:c.opening[0],o1:x0?c.opening[3]:c.opening[2],depth:x0?S[2]-S[0]:S[3]-S[1],n:x0?[-1,0]:c.face==='y0'?[0,-1]:[0,1],
  L:(s0,s1,d0,d1)=>x0?[S[0]+d0,s0,S[0]+d1,s1]:c.face==='y0'?[s0,S[1]+d0,s1,S[1]+d1]:[s0,S[3]-d1,s1,S[3]-d0]};};
 const WALL=.16,fixed=[],displays=[],cabs=[],blockers=[];
 // One leaf (unit box) with dark edge trims, so the pair reads as two doors.
 const plate=new THREE.BoxGeometry(1,1,1),lp=[],lc=[];for(const[cx,cz,sx,sz,c]of[[0,0,1,.94,'door'],[0,-.485,1,.03,'edge'],[0,.485,1,.03,'edge']]){tint.setHex(COLORS[c]);const g=plate.clone().scale(sx,1,sz).translate(cx,0,cz).toNonIndexed().getAttribute('position');for(let i=0;i<g.count;i++){lp.push(g.getX(i),g.getY(i),g.getZ(i));lc.push(tint.r,tint.g,tint.b);}}
 const leaf=new THREE.BufferGeometry();leaf.setAttribute('position',new THREE.Float32BufferAttribute(lp,3));leaf.setAttribute('color',new THREE.Float32BufferAttribute(lc,3));
 const leaves=new THREE.InstancedMesh(leaf,basic,lifts.cars.length*floors.length*2);leaves.name='zhili-lift-doors';
 const dummy=new THREE.Object3D(),setLeaves=(c,fi,open)=>{const a=local(c),w=(a.o1-a.o0)/2;for(const k of[0,1]){const s0=k?a.o0+w+open*(w-.02):a.o0-open*(w-.02),r=a.L(s0+.003,s0+w-.003,-WALL+.05,-WALL+.09),[x,z]=f.toWorld((r[0]+r[2])/2,(r[1]+r[3])/2);
  dummy.position.set(x,floors[fi].y+HEAD/2+.01,z);dummy.rotation.set(0,f.angle+(c.face==='x0'?0:Math.PI/2),0);dummy.scale.set(.04,HEAD,w-.006);dummy.updateMatrix();leaves.setMatrixAt((c.index*floors.length+fi)*2+k,dummy.matrix);}leaves.instanceMatrix.needsUpdate=true;};
 for(const c of lifts.cars){const a=local(c),W=.02,T=.03,lo=a.lo+W,hi=a.hi-W,D=a.depth-W,top=2.44;
  for(const[fi,fl]of floors.entries()){const y=fl.y,e=-WALL-.012;if(!c.serves.has(fi)){for(const k of[0,1]){const[x,z]=f.toWorld((c.shaft[0]+c.shaft[2])/2,(c.shaft[1]+c.shaft[3])/2);dummy.position.set(x,y,z);dummy.scale.set(0,0,0);dummy.updateMatrix();leaves.setMatrixAt((c.index*floors.length+fi)*2+k,dummy.matrix);}continue;}
   fixed.push([a.L(a.o0-.06,a.o0+.012,e,-.02),y,y+HEAD+.06,'frame'],[a.L(a.o1-.012,a.o1+.06,e,-.02),y,y+HEAD+.06,'frame'],[a.L(a.o0-.06,a.o1+.06,e,-.02),y+HEAD-.02,y+HEAD+.06,'frame'],[a.L(a.o0,a.o1,-WALL,.03),y+.004,y+.012,'frame']);
   displays.push({car:c,p:(r=>[(r[0]+r[2])/2,(r[1]+r[3])/2])(a.L(a.o0,a.o1,-WALL-.02,-WALL-.02)),n:a.n,y:y+HEAD+.2,w:.5,h:.2});
   setLeaves(c,fi,0);}
  const cab=merged([[a.L(lo,hi,0,D),.006,.016,'floor'],[a.L(lo,hi,0,D),top,top+.03,'ceiling'],[a.L(lo+.25,hi-.25,.35,.75),top-.012,top,'light'],[a.L(lo+.25,hi-.25,D-.75,D-.35),top-.012,top,'light'],
   [a.L(lo,hi,D-T,D),.01,top,'back'],[a.L(lo,lo+T,0,D),.01,top,'wall'],[a.L(hi-T,hi,0,D),.01,top,'wall'],[a.L(lo,a.o0,.005,.04),.01,top,'steel'],[a.L(a.o1,hi,.005,.04),.01,top,'steel'],[a.L(a.o0,a.o1,.005,.04),HEAD-.02,top,'steel'],
   [a.L(lo+.3,hi-.3,D-T-.008,D-T),1.05,2.1,'mirror'],[a.L(lo+T,hi-T,D-T-.07,D-T-.035),.86,.9,'steel'],[a.L(lo+T+.035,lo+T+.07,.5,D-.1),.86,.9,'steel'],[a.L(hi-T-.07,hi-T-.035,.5,D-.1),.86,.9,'steel'],
   [a.L(hi-T-.012,hi-T,.12,.34),.95,1.6,'dark'],...[...c.serves].map((_,i)=>[a.L(hi-T-.02,hi-T-.01,.15+.06*(i%3),.19+.06*(i%3)),1.02+.1*Math.floor(i/3),1.06+.1*Math.floor(i/3),'button'])],'zhili-lift-car-'+c.id);
  const canvas=document.createElement('canvas');canvas.width=160;canvas.height=64;const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;const mat=new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide});
  const mid=a.L((a.o0+a.o1)/2,(a.o0+a.o1)/2,.05,.05);cab.add(signs([{p:[mid[0],mid[1]],n:[-a.n[0],-a.n[1]],y:2.33,w:.36,h:.144}],mat,'zhili-lift-car-display'));
  props.add(signs(displays.filter(d=>d.car===c),mat,'zhili-lift-displays-'+c.id));group.add(cab);cab.userData.moving=true;blockers.push(cab);
  cabs.push({c,cab,canvas,tex,shown:'',open:0,at:-1});}
 // Call plate between the two doors of each bank, beside the door of a single car.
 for(const bank of new Set(lifts.cars.map(c=>c.bank))){const[p,q]=lifts.cars.filter(c=>c.bank===bank),a=local(p),m=q?(a.o1+local(q).o0)/2:a.o1+.25;
  for(const[fi,fl]of floors.entries()){if(!p.serves.has(fi))continue;fixed.push([a.L(m-.06,m+.06,-WALL-.025,-WALL+.02),fl.y+.98,fl.y+1.3,'frame'],[a.L(m-.022,m+.022,-WALL-.032,-WALL),fl.y+1.16,fl.y+1.204,'call'],[a.L(m-.022,m+.022,-WALL-.032,-WALL),fl.y+1.07,fl.y+1.114,'call']);}}
 props.add(merged(fixed,'zhili-lift-frames'));group.add(leaves);leaves.computeBoundingSphere();leaves.userData.moving=true;blockers.push(leaves);
 function sync(){for(const v of cabs){const{c}=v;
  if(v.at!==c.floor){if(v.at>=0)setLeaves(c,v.at,0);v.at=c.floor;v.cab.position.y=floors[c.floor].y;setLeaves(c,c.floor,c.open);v.open=c.open;}
  if(v.open!==c.open){v.open=c.open;setLeaves(c,c.floor,c.open*c.open*(3-2*c.open));}
  const d=lifts.direction(c),text=(d>0?'▲ ':d<0?'▼ ':'')+lifts.label(c);
  if(text!==v.shown){v.shown=text;const g=v.canvas.getContext('2d');g.fillStyle='#2d3231';g.fillRect(0,0,160,64);g.fillStyle='#eec39a';g.font='bold 44px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,80,34);v.tex.needsUpdate=true;}}}
 sync();return{sync,blockers};
}

// Floor buttons at the bottom of the screen while standing in a car, plus the walker's side of calling and riding.
export function createElevatorRide({surfaces,views,toast}){
 const rides=surfaces.map((s,i)=>rideOf({surface:s,frame:s.frame,view:views[s.osm],toast,id:i?'liftPanel-'+s.osm:'liftPanel'})),here=()=>rides.find(r=>r.near());
 return{update:(dt,position,walking)=>rides.reduce((dy,r)=>dy+r.update(dt,position,walking),0),act:()=>!!here()?.act(),key:e=>!!here()?.key(e),hide:()=>rides.forEach(r=>r.hide()),near:()=>here()?.near()??null,moving:()=>!!here()?.moving(),get lifts(){return(here()??rides[0]).lifts;}};
}
 function rideOf({surface,frame:f,view,toast,id}){
 const lifts=surface.elevators,floorOf=y=>surface.floors.findIndex(fl=>y>fl.y-.3&&y<fl.y+2);
 const box=document.createElement('div');box.id=id;box.className='lift-panel';box.hidden=true;box.setAttribute('role','group');box.setAttribute('aria-label','電梯樓層');
 if(!document.getElementById('liftPanelStyle')){
  const style=document.createElement('style');style.id='liftPanelStyle';style.textContent=`.lift-panel[hidden]{display:none!important}.lift-panel{position:fixed;right:max(18px,env(safe-area-inset-right));bottom:max(22px,env(safe-area-inset-bottom));width:154px;display:grid;grid-template-columns:repeat(3,1fr);justify-items:center;align-items:center;gap:8px;padding:12px 12px 12px;border-radius:18px;background:rgba(26,33,31,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(232,207,194,.38);box-shadow:0 16px 38px rgba(0,0,0,.45);z-index:8}.lift-panel output{grid-column:1 / -1;width:100%;box-sizing:border-box;padding:8px 10px;margin-bottom:2px;border-radius:10px;background:#111715;border:1px solid rgba(255,255,255,.14);color:#f0cf85;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:900;font-size:19px;letter-spacing:.08em;text-align:center;font-variant-numeric:tabular-nums;text-shadow:0 0 10px rgba(240,207,133,.45)}.lift-panel button{width:40px;height:40px;min-width:40px;min-height:40px;padding:0;border-radius:50%;font-size:13px;font-weight:800;background:#2b3431;color:#ece6da;border:1.5px solid rgba(255,255,255,.22);transition:border-color .15s,box-shadow .15s,background .15s,color .15s}.lift-panel button:hover:not(:disabled){border-color:#f0cf85;color:#fff}.lift-panel button.here{border-color:#9aa89b;color:#d6eee0}.lift-panel button.on{background:rgba(240,207,133,.26);border-color:#f0cf85;color:#ffeab5;box-shadow:0 0 12px rgba(240,207,133,.6)}.lift-panel button:disabled{opacity:.5;cursor:default}.lift-panel .lift-door-btn{grid-column:1 / -1;width:100%;height:32px;min-height:32px;border-radius:9px;margin-top:2px;font-size:12px;background:#3a4541;border-color:rgba(232,207,194,.32)}
body.in-lift #info,body.in-lift #interactPrompt{display:none!important}
@media(pointer:coarse) and (orientation:landscape){.lift-panel{top:max(54px,calc(env(safe-area-inset-top) + 46px));bottom:auto;left:50%;right:auto;transform:translateX(-50%);width:auto;max-width:min(360px,calc(100vw - 260px));grid-template-columns:repeat(5,1fr);gap:6px;padding:8px 10px}.lift-panel output{font-size:15px;padding:4px 8px}.lift-panel button{width:36px;height:36px;min-width:36px;min-height:36px;font-size:12px}}
@media(pointer:coarse) and (orientation:portrait){.lift-panel{top:max(106px,calc(env(safe-area-inset-top) + 98px));bottom:auto;left:50%;right:auto;transform:translateX(-50%)}}`;
  document.head.append(style);
 }
 const shown=document.createElement('output'),buttons=lifts.labels.map((label,i)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.style.order=String(lifts.labels.length-i);b.onclick=()=>{b.blur();pick(i);};return b;});
 shown.style.order='0';
 const doorBtn=document.createElement('button');doorBtn.type='button';doorBtn.className='lift-door-btn';doorBtn.textContent='◀▶ 開門 (E)';doorBtn.style.order='99';doorBtn.onclick=()=>{doorBtn.blur();act();};
 box.append(shown,...buttons,doorBtn);document.body.append(box);
 let here=null,floor=-1;
 function pick(i){if(!here?.inside||!here.car.serves.has(i))return false;const c=here.car;if(floor!==c.floor){lifts.request(c,floor);return true;}if(c.phase==='moving')return false;c.queue=[];lifts.request(c,i);return true;}
 function act(){
  if(!here)return false;const c=here.car;
  if(here.inside){if(floor!==c.floor)lifts.request(c,floor);else if(c.phase!=='moving')lifts.request(c,c.floor);return true;}   // inside: E holds / reopens the doors
  const came=lifts.call(c.bank,floor);if(came.floor!==floor||came.phase==='moving')toast('電梯從 '+lifts.label(came)+' 過來…',1800);return true;
 }
 function key(event){if(!here?.inside||event.repeat)return false;const m=/^(?:Digit|Numpad)([0-9])$/.exec(event.code),label=m?(m[1]==='0'?'10':m[1])+'F':event.code==='KeyB'?'B1':null,i=label?lifts.labels.indexOf(label):-1;if(i<0)return false;event.preventDefault();pick(i);return true;}
 // position = the player ({x,y,z}); walking = on foot. Returns the height change when the car has just carried the player.
 function update(dt,position,walking){
  const p=f.toDrawing(position.x,position.z);floor=walking&&surface.contains(position.x,position.z)?floorOf(position.y):-1;
  const ride=lifts.update(dt,floor>=0?p:null,floor);let dy=0;
  if(ride){dy=surface.floors[ride.to].y-surface.floors[ride.from].y;floor=ride.to;toast(lifts.labels[ride.to]+' 到了',1500);}
  view.sync();here=lifts.near(p,floor);
  const open=!!here?.inside;if(box.hidden===open){box.hidden=!open;document.body.classList.toggle('in-lift',!!document.querySelector('.lift-panel:not([hidden])'));}
  if(open){const c=here.car,d=lifts.direction(c),text=(d>0?'▲ ':d<0?'▼ ':'')+lifts.label(c);if(shown.textContent!==text)shown.textContent=text;buttons.forEach((b,i)=>{if(b.hidden===c.serves.has(i))b.hidden=!c.serves.has(i);const on=c.queue.includes(i)&&i!==c.floor;if(b.classList.contains('on')!==on)b.classList.toggle('on',on);const isHere=i===c.floor;if(b.classList.contains('here')!==isHere)b.classList.toggle('here',isHere);const off=c.phase==='moving';if(b.disabled!==off)b.disabled=off;});doorBtn.disabled=c.phase==='moving';}
  return dy;
 }
 const hide=()=>{box.hidden=true;here=null;document.body.classList.toggle('in-lift',!!document.querySelector('.lift-panel:not([hidden])'));};
 return{update,act,key,hide,lifts,near:()=>here,moving:()=>!!here?.inside&&here.car.phase==='moving'};
}
