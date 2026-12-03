// Browser side of the multiplayer room. Shared by Yanchao (index.html) and Heping (heping.js):
// each page passes its own campus id, so the two campuses are separate rooms.
// Only position, heading, mode and a nickname are exchanged; no account or personal data.
import {createAvatar} from './avatar.js';
import {createScooter,SCOOTER_OUTER_SCALE} from './scooter.js';
import {MULTIPLAYER_SERVER} from './multiplayer-config.js';
import {COLORS,NAME_MAX,SEND_INTERVAL_MS,HEARTBEAT_MS,sanitizeName,sanitizeColor,sanitizeState,parseMessage} from './multiplayer-protocol.js';

const STORE='nknu-multiplayer-v1';
const MODE_LABEL={walk:'步行',ride:'騎車',car:'開車',fly:'空中觀察'};
const INTERP_DELAY=260;

export function multiplayerServer(){
 try{const q=new URLSearchParams(location.search).get('mp');if(q&&/^wss?:\/\//.test(q))return q.replace(/\/$/,'');}catch{}
 return String(MULTIPLAYER_SERVER||'').replace(/\/$/,'');
}
function load(){try{return JSON.parse(localStorage.getItem(STORE)||'{}')||{};}catch{return{};}}
function save(patch){try{localStorage.setItem(STORE,JSON.stringify({...load(),...patch}));}catch{}}
const lerpAngle=(a,b,t)=>{let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return a+d*t;};

function nameSprite(THREE,text,color){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');canvas.width=256;canvas.height=64;
 ctx.font='700 30px system-ui,"Noto Sans TC",sans-serif';const w=Math.min(248,ctx.measureText(text).width+34);
 ctx.fillStyle='#4f5a55e0';ctx.beginPath();ctx.roundRect((256-w)/2,8,w,48,22);ctx.fill();
 ctx.fillStyle=color;ctx.beginPath();ctx.arc((256-w)/2+17,32,7,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#f4f1ea';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,128+8,33);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:true,transparent:true}));
 sprite.scale.set(1.6,.4,1);sprite.position.y=2.25;sprite.renderOrder=5;sprite.name='mp-name';return sprite;
}
function simpleCar(THREE,color){
 const g=new THREE.Group(),m=new THREE.MeshLambertMaterial({color}),dark=new THREE.MeshLambertMaterial({color:'#3b4140'});
 const body=new THREE.Mesh(new THREE.BoxGeometry(1.8,.75,4.3),m);body.position.y=.65;g.add(body);
 const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.6,.6,2.2),dark);cabin.position.set(0,1.3,.2);g.add(cabin);
 for(const [x,z] of [[-.8,-1.4],[.8,-1.4],[-.8,1.4],[.8,1.4]]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.25,12),dark);w.rotation.z=Math.PI/2;w.position.set(x,.34,z);g.add(w);}
 g.visible=false;return g;
}

/**
 * @param {object} o
 * @param {string} o.campus 'yanchao' | 'heping'
 * @param {object} o.THREE
 * @param {object} o.scene
 * @param {HTMLElement} o.container  tools panel to mount the 👥 menu in
 * @param {()=>{x:number,y:number,z:number,yaw:number,mode:string,speed:number}} o.getState
 * @param {(x:number,y:number,z:number,yaw:number,name:string)=>void} o.teleport
 * @param {(text:string)=>void} [o.toast]
 */
export function createMultiplayer({campus,THREE,scene,container,getState,teleport,toast=()=>{}}){
 const server=multiplayerServer(),stored=load();
 const remotes=new Map();
 const me={name:sanitizeName(stored.name||''),color:sanitizeColor(stored.color??Math.floor(Math.random()*COLORS.length)),id:null};
 let ws=null,want=false,status='off',retry=0,retryTimer=0,lastSent=0,lastPayload='',pingTimer=0;

 // ---- UI -------------------------------------------------------------------------------
 const menu=document.createElement('details');menu.id='multiplayerMenu';
 menu.innerHTML=`<summary>👥 多人連線 <span class="mp-count" hidden></span></summary>
 <label>暱稱<input class="mp-name" type="text" maxlength="${NAME_MAX}" autocomplete="nickname" placeholder="不要用真實姓名"></label>
 <div class="mp-colors" role="radiogroup" aria-label="衣服顏色"></div>
 <button class="mp-connect" type="button" aria-pressed="false">連線</button>
 <p class="mp-status env-note" role="status"></p>
 <ul class="mp-list" aria-label="在線玩家"></ul>
 <p class="env-note">只分享暱稱、位置與移動方式；${campus==='heping'?'和平':'燕巢'}校區的玩家彼此看得到。</p>`;
 const anchor=container.querySelector('#envMenu');anchor?anchor.after(menu):container.append(menu);
 const $=s=>menu.querySelector(s);
 const nameInput=$('.mp-name'),connectBtn=$('.mp-connect'),statusEl=$('.mp-status'),listEl=$('.mp-list'),countEl=$('.mp-count'),colorsEl=$('.mp-colors');
 nameInput.value=me.name;
 COLORS.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.className='mp-color';b.style.background=c;b.setAttribute('role','radio');b.setAttribute('aria-label','顏色 '+(i+1));b.dataset.i=i;colorsEl.append(b);});
 const refreshColors=()=>colorsEl.querySelectorAll('button').forEach(b=>b.setAttribute('aria-checked',String(+b.dataset.i===me.color)));refreshColors();
 // Keys typed into the nickname box must not move the player.
 for(const type of ['keydown','keyup'])nameInput.addEventListener(type,e=>e.stopPropagation());
 const style=document.createElement('style');style.textContent=`#multiplayerMenu{background:#5f6b66e8;border:1px solid #d9d2c588;border-radius:12px;padding:9px;font-size:13px}#multiplayerMenu summary{cursor:pointer;font-weight:800}#multiplayerMenu label{display:grid;gap:4px;font-size:12px;margin-top:8px}#multiplayerMenu .mp-name{width:100%;min-width:0;font:inherit;font-size:14px;border-radius:7px;padding:6px;border:1px solid #a39c8f;background:#f4f1ea;color:#3b4140}#multiplayerMenu .mp-colors{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}#tools #multiplayerMenu .mp-colors .mp-color{display:inline-block;width:24px;height:24px;min-height:0;margin:0;padding:0;border-radius:50%;border:2px solid #f4f1ea55;flex:none}#tools #multiplayerMenu .mp-colors .mp-color[aria-checked=true]{border-color:#f4f1ea;box-shadow:0 0 0 2px #3b4140}#tools #multiplayerMenu .mp-connect{width:100%;min-height:40px;padding:8px;margin-top:4px;background:#b49c94}#tools #multiplayerMenu .mp-connect[aria-pressed=true]{background:#6d7a74}.mp-count{background:#b49c94;border-radius:999px;padding:0 7px;font-size:11px;margin-left:4px}.mp-list{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:4px}.mp-list li{display:flex;align-items:center;gap:6px;font-size:12px}.mp-list .dot{width:10px;height:10px;border-radius:50%;flex:none}.mp-list .who{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#tools #multiplayerMenu .mp-list button{display:inline-block;width:auto;margin:0;padding:4px 10px;min-height:30px;font-size:11px;background:#b49c94;flex:none}#multiplayerMenu .mp-status{margin:6px 0 0;font-size:12px}`;
 document.head.append(style);

 function setStatus(s,text){status=s;statusEl.textContent=text;connectBtn.textContent=want?'中斷連線':'連線';connectBtn.setAttribute('aria-pressed',String(want));renderList();}
 function renderList(){
  const n=remotes.size;countEl.hidden=status!=='on';countEl.textContent=String(n+1);
  listEl.replaceChildren();if(status!=='on')return;
  const self=document.createElement('li');self.innerHTML='<span class="dot"></span><span class="who"></span>';self.querySelector('.dot').style.background=COLORS[me.color];self.querySelector('.who').textContent=me.name+'（你）';listEl.append(self);
  for(const r of remotes.values()){
   const li=document.createElement('li');li.innerHTML='<span class="dot"></span><span class="who"></span><button type="button">前往</button>';
   li.querySelector('.dot').style.background=COLORS[r.color];li.querySelector('.who').textContent=`${r.name} · ${MODE_LABEL[r.mode]||'步行'}`;
   li.querySelector('button').setAttribute('aria-label','傳送到 '+r.name+' 旁邊');
   li.querySelector('button').onclick=()=>{const s=r.target;if(!s)return;teleport(s.x,s.y,s.z,s.yaw,r.name);};
   listEl.append(li);
  }
 }
 nameInput.addEventListener('change',()=>{const n=sanitizeName(nameInput.value);nameInput.value=n;me.name=n;save({name:n});if(status==='on'&&n)sendHello();});
 colorsEl.addEventListener('click',e=>{const b=e.target.closest('.mp-color');if(!b)return;me.color=+b.dataset.i;save({color:me.color});refreshColors();if(status==='on')sendHello();});
 connectBtn.onclick=()=>{if(want)disconnect();else connect();};

 // ---- Network --------------------------------------------------------------------------
 const sendRaw=data=>{if(ws?.readyState===1)ws.send(typeof data==='string'?data:JSON.stringify(data));};
 function statePayload(){const s=getState();return{p:[s.x,s.y,s.z,s.yaw],m:s.mode,v:s.speed};}
 function sendHello(){const st=sanitizeState(statePayload());sendRaw({t:'hello',name:me.name,color:me.color,...(st||{})});}
 function connect(){
  if(!server){setStatus('off','尚未設定多人伺服器（multiplayer-config.js）。');return;}
  me.name=sanitizeName(nameInput.value);nameInput.value=me.name;
  if(!me.name){setStatus('off','請先輸入暱稱。');nameInput.focus();return;}
  save({name:me.name,color:me.color,auto:true});want=true;open();
 }
 function open(){
  clearTimeout(retryTimer);setStatus('connecting','連線中…');
  let socket;try{socket=new WebSocket(`${server}/room/${campus}`);}catch{setStatus('off','伺服器網址格式錯誤。');want=false;return;}
  ws=socket;
  socket.onopen=()=>{if(ws!==socket)return;retry=0;sendHello();clearInterval(pingTimer);pingTimer=setInterval(()=>sendRaw('ping'),25000);};
  socket.onmessage=e=>{if(ws!==socket||e.data==='pong')return;handle(parseMessage(e.data));};
  socket.onclose=()=>{if(ws!==socket)return;ws=null;clearInterval(pingTimer);clearRemotes();
   if(!want){setStatus('off','未連線');return;}
   if(status==='full'){want=false;setStatus('off','房間人數已滿，請稍後再試。');return;}
   retry=Math.min(retry+1,6);const wait=Math.min(30000,1000*2**retry);setStatus('connecting',`連線中斷，${Math.round(wait/1000)} 秒後重試…`);retryTimer=setTimeout(()=>{if(want)open();},wait);};
 }
 function disconnect(){want=false;save({auto:false});clearTimeout(retryTimer);clearInterval(pingTimer);const s=ws;ws=null;try{s?.close(1000);}catch{}clearRemotes();setStatus('off','未連線');}
 function handle(msg){
  if(!msg)return;
  if(msg.t==='welcome'){me.id=msg.id;if(msg.name&&msg.name!==me.name){me.name=sanitizeName(msg.name);nameInput.value=me.name;}
   for(const p of msg.players||[])upsert(p,true);setStatus('on',remotes.size?`已連線，另有 ${remotes.size} 人在線`:'已連線，目前只有你');lastPayload='';return;}
  if(msg.t==='full'){status='full';return;}
  if(msg.t==='join'){upsert(msg,true);toast(`👋 ${sanitizeName(msg.name)} 加入了校園`);setStatus('on',`已連線，另有 ${remotes.size} 人在線`);return;}
  if(msg.t==='leave'){const r=remotes.get(msg.id);if(r){removeRemote(r);toast(`${r.name} 離開了`);setStatus('on',remotes.size?`已連線，另有 ${remotes.size} 人在線`:'已連線，目前只有你');}return;}
  if(msg.t==='name'){const r=remotes.get(msg.id);if(r){r.name=sanitizeName(msg.name)||r.name;r.color=sanitizeColor(msg.color);restyle(r);renderList();}return;}
  if(msg.t==='s'){const r=remotes.get(msg.id);if(r)pushState(r,msg);}
 }

 // ---- Remote avatars -------------------------------------------------------------------
 function restyle(r){
  r.avatar.body.material.color.set(COLORS[r.color]);
  if(r.label){r.label.material.map.dispose();r.label.material.dispose();r.group.remove(r.label);}
  r.label=nameSprite(THREE,r.name,COLORS[r.color]);r.group.add(r.label);
  r.car.children[0].material.color.set(COLORS[r.color]);
 }
 function upsert(p,snap){
  if(typeof p.id!=='string'||p.id===me.id)return;
  let r=remotes.get(p.id);
  if(!r){
   const group=new THREE.Group();group.name='mp-remote-'+p.id;
   // The toon kit shares one material per colour inside each avatar, so recolouring the shirt
   // material recolours the torso and sleeves of this avatar only.
   const avatar=createAvatar(THREE);
   const scooter=createScooter(THREE);scooter.scale.setScalar(SCOOTER_OUTER_SCALE);scooter.visible=false;
   const car=simpleCar(THREE,'#888');
   group.add(avatar.group,scooter,car);group.visible=false;scene.add(group);
   r={id:p.id,name:'',color:0,mode:'walk',group,avatar,scooter,car,label:null,buffer:[],target:null,shown:null,riding:false};
   remotes.set(p.id,r);
  }
  r.name=sanitizeName(p.name)||r.name||'訪客';r.color=sanitizeColor(p.color);restyle(r);
  if(Array.isArray(p.p))pushState(r,p,snap);
  renderList();
 }
 function pushState(r,msg,snap=false){
  const s=sanitizeState(msg);if(!s)return;
  const [x,y,z,yaw]=s.p,now=performance.now(),sample={t:now,x,y,z,yaw,v:s.v};
  // A jump larger than 25 m between two samples is a teleport: snap instead of gliding.
  const last=r.buffer[r.buffer.length-1];
  if(snap||!last||Math.hypot(x-last.x,z-last.z,y-last.y)>25){r.buffer=[sample];r.shown={...sample};}
  else{r.buffer.push(sample);if(r.buffer.length>12)r.buffer.shift();}
  r.target=sample;if(r.mode!==s.m){r.mode=s.m;renderList();}
 }
 function removeRemote(r){scene.remove(r.group);r.group.traverse(o=>{if(o.isSprite){o.material.map?.dispose();o.material.dispose();}});remotes.delete(r.id);renderList();}
 function clearRemotes(){for(const r of [...remotes.values()])removeRemote(r);}
 function sample(r,t){
  const b=r.buffer;if(!b.length)return null;if(t<=b[0].t)return b[0];
  for(let i=1;i<b.length;i++)if(b[i].t>=t){const a=b[i-1],c=b[i],k=(t-a.t)/Math.max(1,c.t-a.t);return{x:a.x+(c.x-a.x)*k,y:a.y+(c.y-a.y)*k,z:a.z+(c.z-a.z)*k,yaw:lerpAngle(a.yaw,c.yaw,k),v:c.v};}
  return b[b.length-1];
 }

 // ---- Per frame ------------------------------------------------------------------------
 function update(dt,now=performance.now()){
  if(ws?.readyState===1&&status==='on'){
   const payload=sanitizeState(statePayload());
   if(payload){const key=JSON.stringify(payload.p)+payload.m;
    const changed=key!==lastPayload,due=now-lastSent>=(changed?SEND_INTERVAL_MS:HEARTBEAT_MS);
    if(due){sendRaw({t:'s',...payload});lastSent=now;lastPayload=key;}}
  }
  for(const r of remotes.values()){
   const s=sample(r,now-INTERP_DELAY);if(!s){r.group.visible=false;continue;}
   r.group.visible=true;r.group.position.set(s.x,s.y,s.z);r.group.rotation.y=s.yaw;
   const riding=r.mode==='ride',car=r.mode==='car';
   if(riding!==r.riding){r.riding=riding;r.avatar.setRiding(riding);}
   r.scooter.visible=riding;r.car.visible=car;r.avatar.group.visible=!car;
   r.label.position.y=car?2.4:riding?2.05:2.25;
   const prev=r.prevPos||s,moved=Math.hypot(s.x-prev.x,s.z-prev.z)/Math.max(dt,1e-3);r.prevPos={x:s.x,z:s.z};
   r.avatar.update(dt,riding||car?0:Math.min(9,moved));
  }
 }
 const players=()=>[...remotes.values()].filter(r=>r.group.visible).map(r=>({id:r.id,name:r.name,color:COLORS[r.color],x:r.group.position.x,y:r.group.position.y,z:r.group.position.z,yaw:r.group.rotation.y,mode:r.mode}));
 setStatus('off',server?'未連線':'尚未設定多人伺服器（multiplayer-config.js）。');
 if(!server)connectBtn.disabled=true;
 const startAuto=()=>{if(server&&stored.auto&&me.name&&!want)connect();};
 addEventListener('pagehide',()=>{try{ws?.close(1000);}catch{}});
 return{update,players,connect,disconnect,startAuto,get status(){return status;},get id(){return me.id;},menu};
}

// Draw other players as coloured dots on a 2D map whose transform is already set to world x/z.
export function drawPlayerDots(ctx,players,pixel=1){
 for(const p of players){ctx.beginPath();ctx.arc(p.x,p.z,4.5*pixel,0,Math.PI*2);ctx.fillStyle=p.color;ctx.fill();ctx.lineWidth=1.5*pixel;ctx.strokeStyle='#f4f1ea';ctx.stroke();}
}
