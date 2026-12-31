// Photo mode (2026-12-19, user: 期末成果展示前加入拍照模式).
// The HUD hides, the camera flies freely near the player (WASD／搖桿, Q／E 升降, 拖曳轉向), and the panel sets the
// time of day, a colour filter, zoom, a rule-of-thirds grid and a watermark. 拍照 saves exactly what is on screen
// (plus the filter and watermark) as a JPEG to download or share. Leaving restores the camera, time and zoom.
//
// Filters are lists of CSS filter functions: the screen uses the CSS filter (GPU, cheap) and the saved photo
// applies the same functions per pixel with the CSS matrices, so the file matches what the visitor saw.

export const PHOTO_FILTERS=[
 {id:'none',label:'原色',ops:[],vignette:0},
 {id:'morandi',label:'莫蘭迪',ops:[['saturate',.55],['contrast',.88],['brightness',1.06],['sepia',.12]],vignette:.18},
 {id:'film',label:'底片',ops:[['sepia',.28],['saturate',1.1],['contrast',1.06]],vignette:.38},
 {id:'mono',label:'黑白',ops:[['saturate',0],['contrast',1.12]],vignette:.3},
 {id:'fresh',label:'清新',ops:[['saturate',1.15],['brightness',1.08],['contrast',.94]],vignette:0},
];

export const cssFilter=ops=>ops.length?ops.map(([f,v])=>`${f}(${v})`).join(' '):'none';

// 3×4 colour matrices (rows r,g,b; last column an offset in 0..1) as the Filter Effects spec defines them.
export function opMatrix([f,v]){
 if(f==='saturate')return [[.213+.787*v,.715-.715*v,.072-.072*v,0],[.213-.213*v,.715+.285*v,.072-.072*v,0],[.213-.213*v,.715-.715*v,.072+.928*v,0]];
 if(f==='sepia'){const a=1-Math.min(1,v);return [[.393+.607*a,.769-.769*a,.189-.189*a,0],[.349-.349*a,.686+.314*a,.168-.168*a,0],[.272-.272*a,.534-.534*a,.131+.869*a,0]];}
 if(f==='contrast'){const o=.5-.5*v;return [[v,0,0,o],[0,v,0,o],[0,0,v,o]];}
 if(f==='brightness')return [[v,0,0,0],[0,v,0,0],[0,0,v,0]];
 throw new Error('unknown filter '+f);
}

// Applies the ops to RGBA bytes in place, clamping after each function like the browser does.
export function applyFilterPixels(data,ops){
 if(!ops.length)return data;
 const ms=ops.map(opMatrix);
 for(let i=0;i<data.length;i+=4){
  let r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255;
  for(const m of ms){
   const nr=m[0][0]*r+m[0][1]*g+m[0][2]*b+m[0][3],ng=m[1][0]*r+m[1][1]*g+m[1][2]*b+m[1][3],nb=m[2][0]*r+m[2][1]*g+m[2][2]*b+m[2][3];
   r=nr<0?0:nr>1?1:nr;g=ng<0?0:ng>1?1:ng;b=nb<0?0:nb>1?1:nb;
  }
  data[i]=Math.round(r*255);data[i+1]=Math.round(g*255);data[i+2]=Math.round(b*255);
 }
 return data;
}

const vignetteCss=v=>v?`radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(30,28,26,${v}) 100%)`:'none';
const pad=n=>String(n).padStart(2,'0');

export function createPhotoMode({THREE,root,canvas,camera,heightAt,getPlayer,getView,setView,dayNight,weather=null,placeName,campusLabel='NKNU 燕巢校園模擬器',filePrefix='nknu-yanchao',touch=()=>false,onEnter=()=>{},onExit=()=>{}}){
 const state={active:false,filter:'none',hour:12,fov:65,showAvatar:true,grid:false,watermark:true,postcard:false,panel:true,shot:false,busy:false,lastShot:null,shots:0};
 const pos=new THREE.Vector3(),focus=new THREE.Vector3(),held=new Set(),saved={};
 let lift=0;
 root.innerHTML=`
<div class="ph-vignette"></div><div class="ph-grid" hidden></div><div class="ph-flash"></div>
<div class="ph-panel" role="region" aria-label="拍照模式設定">
 <div class="ph-head"><strong>📷 拍照模式</strong><button class="ph-collapse" type="button" aria-label="收合設定">－</button></div>
 <div class="ph-body">
  <label class="ph-row">時間 <output class="ph-hour"></output><input class="ph-time" type="range" min="0" max="24" step="0.25"></label>
  <div class="ph-presets"><button type="button" data-ph-hour="6.2">🌅 清晨</button><button type="button" data-ph-hour="12">☀ 中午</button><button type="button" data-ph-hour="17.7">🌇 黃昏</button><button type="button" data-ph-hour="21">🌙 夜晚</button></div>
  ${weather?'<div class="ph-row">天氣<div class="weather-pills ph-weather"><button type="button" data-ph-w="clear">☀️ 晴朗</button><button type="button" data-ph-w="rain">🌦 陣雨</button><button type="button" data-ph-w="mist">🌫 薄霧</button></div></div>':''}
  <div class="ph-row">濾鏡<div class="ph-filters">${PHOTO_FILTERS.map(f=>`<button type="button" data-filter="${f.id}">${f.label}</button>`).join('')}</div></div>
  <label class="ph-row">縮放 <output class="ph-fovv"></output><input class="ph-fov" type="range" min="20" max="90" step="1"></label>
  <div class="ph-row ph-checks"><label><input type="checkbox" class="ph-avatar">顯示角色</label><label><input type="checkbox" class="ph-gridc">構圖格線</label><label><input type="checkbox" class="ph-mark">浮水印</label><label><input type="checkbox" class="ph-card">明信片相框</label></div>
  <div class="ph-row ph-lift"><button type="button" class="ph-up">⬆ 升高</button><button type="button" class="ph-down">⬇ 降低</button></div>
  <p class="ph-hint"></p>
 </div>
 <div class="ph-actions"><button type="button" class="ph-shoot">📸 拍照</button><button type="button" class="ph-reset" title="重設鏡頭與縮放">↺ 重設</button><button type="button" class="ph-exit">返回</button></div>
</div>
<div class="ph-preview" hidden role="dialog" aria-label="照片預覽"><img alt="剛拍的照片"><div class="ph-preview-actions"><a class="ph-download" download>⬇ 下載照片</a><button type="button" class="ph-share" hidden>分享</button><button type="button" class="ph-again">繼續拍</button></div></div>`;
 const el=s=>root.querySelector(s);
 function applyLook(){
  const f=PHOTO_FILTERS.find(x=>x.id===state.filter);
  canvas.style.filter=state.active?cssFilter(f.ops):'';
  el('.ph-vignette').style.background=vignetteCss(f.vignette);
  for(const b of root.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(b.dataset.filter===state.filter));
  if(weather)for(const b of root.querySelectorAll('[data-ph-w]'))b.setAttribute('aria-pressed',String(b.dataset.phW===weather.state.mode));
  el('.ph-grid').hidden=!state.grid;
 }
 function syncUI(){
  el('.ph-time').value=state.hour;el('.ph-hour').value=formatH(state.hour);
  el('.ph-fov').value=state.fov;el('.ph-fovv').value=Math.round(65/state.fov*100)+'%';
  el('.ph-avatar').checked=state.showAvatar;el('.ph-gridc').checked=state.grid;el('.ph-mark').checked=state.watermark;el('.ph-card').checked=state.postcard;
  el('.ph-hint').textContent=touch()?'搖桿移動 · 拖曳畫面轉向 · 按住升高／降低':'WASD 移動 · Q／E 降低／升高 · Shift 加速 · 拖曳轉向 · 滾輪縮放 · 空白鍵拍照 · H 隱藏面板 · Esc 返回';
  el('.ph-lift').hidden=!touch();
  root.classList.toggle('ph-collapsed',!state.panel);el('.ph-collapse').textContent=state.panel?'－':'＋';
  applyLook();
 }
 const formatH=h=>pad(Math.floor(h)%24)+':'+pad(Math.round((h%1)*60)%60);
 function enter(){
  if(state.active)return false;
  Object.assign(saved,{mode:dayNight.state.mode,hour:dayNight.state.hour,weather:weather?.state.mode||'clear',fov:camera.fov,camPos:camera.position.clone(),...getView()});
  state.hour=dayNight.state.mode==='real'?dayNight.hour():dayNight.state.hour;state.fov=camera.fov;
  pos.copy(camera.position);state.active=true;state.panel=!touch();   // phones start with the settings folded so the view stays clear
  held.clear();lift=0;
  root.hidden=false;el('.ph-preview').hidden=true;syncUI();onEnter();return true;
 }
 function resetCamera(){
  if(!state.active||!saved.camPos)return;
  pos.copy(saved.camPos);setView(saved);setFov(saved.fov);
 }
 function exit(){
  if(!state.active)return;
  state.active=false;root.hidden=true;held.clear();
  dayNight.setMode(saved.mode,saved.hour);if(weather)weather.setMode(saved.weather);camera.fov=saved.fov;camera.updateProjectionMatrix();setView(saved);
  canvas.style.filter='';onExit();
 }
 function setHour(h){state.hour=((+h%24)+24)%24;dayNight.setMode('fixed',state.hour);syncUI();}
 function setFov(v){state.fov=Math.max(20,Math.min(90,+v));camera.fov=state.fov;camera.updateProjectionMatrix();syncUI();}
 // Free camera: moves along the view direction, stays within 150 m of the player and above the ground.
 function update(dt,stick={x:0,z:0}){
  if(!state.active)return;
  if(dayNight.state.mode!=='fixed'||Math.abs(dayNight.state.hour-state.hour)>1e-6)dayNight.setMode('fixed',state.hour);
  const {yaw,pitch}=getView(),look=Math.max(-1.3,Math.min(1.3,-(pitch-.31)*1.4));
  const fwd=(held.has('KeyW')||held.has('ArrowUp')?1:0)-(held.has('KeyS')||held.has('ArrowDown')?1:0)-stick.z;
  const side=(held.has('KeyD')||held.has('ArrowRight')?1:0)-(held.has('KeyA')||held.has('ArrowLeft')?1:0)+stick.x;
  const up=(held.has('KeyE')?1:0)-(held.has('KeyQ')?1:0)+lift;
  const speed=(held.has('ShiftLeft')||held.has('ShiftRight')?30:10)*dt;
  const dx=-Math.sin(yaw),dz=-Math.cos(yaw);
  pos.x+=(dx*fwd*Math.cos(look)+(-dz)*side)*speed;pos.z+=(dz*fwd*Math.cos(look)+dx*side)*speed;pos.y+=(Math.sin(look)*fwd+up)*speed;
  const p=getPlayer(),ox=pos.x-p.x,oz=pos.z-p.z,d=Math.hypot(ox,oz);
  if(d>150){pos.x=p.x+ox/d*150;pos.z=p.z+oz/d*150;}
  const ground=heightAt(pos.x,pos.z);pos.y=Math.max(ground+.4,Math.min(ground+120,pos.y));
  focus.set(pos.x+dx*Math.cos(look)*8,pos.y+Math.sin(look)*8,pos.z+dz*Math.cos(look)*8);
 }
 function apply(cam){if(!state.active)return;cam.position.copy(pos);cam.lookAt(focus);}
 function shoot(){if(!state.active||state.busy)return;state.shot=true;}
 // Called right after the frame is rendered, while the WebGL drawing buffer still holds it.
 function capture(source){
  if(!state.shot)return null;state.shot=false;state.busy=true;
  const w=source.width,h=source.height,photo=document.createElement('canvas');photo.width=w;photo.height=h;
  const pctx=photo.getContext('2d',{willReadFrequently:true});pctx.drawImage(source,0,0);
  const f=PHOTO_FILTERS.find(x=>x.id===state.filter);
  if(f.ops.length){const img=pctx.getImageData(0,0,w,h);applyFilterPixels(img.data,f.ops);pctx.putImageData(img,0,0);}
  // Same ellipse as the screen's CSS radial-gradient (farthest-corner: radii w/√2 and h/√2).
  if(f.vignette){pctx.save();pctx.translate(w/2,h/2);pctx.scale(1,h/w);const g=pctx.createRadialGradient(0,0,0,0,0,w/Math.SQRT2);g.addColorStop(.55,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(30,28,26,${f.vignette})`);pctx.fillStyle=g;pctx.fillRect(-w/2,-w/2,w,w);pctx.restore();}
  const now=new Date(),date=`${now.getFullYear()}/${pad(now.getMonth()+1)}/${pad(now.getDate())}`,place=placeName(pos.x,pos.z);
  let out=photo,outW=w,outH=h;
  if(state.postcard){
   const padX=Math.max(18,Math.round(Math.min(w,h)*.038)),foot=Math.max(72,Math.round(h*.15));
   outW=w+padX*2;outH=h+padX+foot;
   out=document.createElement('canvas');out.width=outW;out.height=outH;
   const ctx=out.getContext('2d');
   ctx.fillStyle='#f6f1e7';ctx.fillRect(0,0,outW,outH);
   ctx.drawImage(photo,padX,padX);
   ctx.strokeStyle='rgba(40,48,44,.14)';ctx.lineWidth=Math.max(1,Math.round(padX*.06));ctx.strokeRect(padX,padX,w,h);
   // Caption on bottom-left
   const tSize=Math.max(16,Math.round(foot*.24)),sSize=Math.max(12,Math.round(foot*.165));
   ctx.fillStyle='#242c29';ctx.font=`800 ${tSize}px system-ui,"PingFang TC","Noto Sans TC",sans-serif`;ctx.textAlign='left';ctx.textBaseline='top';
   ctx.fillText(`NKNU CAMPUS POSTCARD · ${place}`,padX,padX+h+Math.round(foot*.24));
   ctx.fillStyle='#6c665d';ctx.font=`600 ${sSize}px system-ui,"PingFang TC","Noto Sans TC",sans-serif`;
   ctx.fillText(`${campusLabel}  ·  ${date}  ${formatH(state.hour)}`,padX,padX+h+Math.round(foot*.56));
   // Circular postmark stamp on bottom-right
   const r=Math.round(foot*.33),cx=outW-padX-r-Math.round(foot*.08),cy=padX+h+Math.round(foot*.5);
   ctx.save();ctx.translate(cx,cy);ctx.rotate(-0.18);
   ctx.strokeStyle='#9b7e75';ctx.lineWidth=Math.max(2,Math.round(r*.08));
   ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
   ctx.lineWidth=Math.max(1,Math.round(r*.04));ctx.beginPath();ctx.arc(0,0,r*.78,0,Math.PI*2);ctx.stroke();
   ctx.fillStyle='#86685f';ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.font=`900 ${Math.round(r*.44)}px system-ui,"PingFang TC","Noto Sans TC",sans-serif`;ctx.fillText('高師大',0,-Math.round(r*.08));
   ctx.font=`700 ${Math.round(r*.24)}px system-ui,sans-serif`;ctx.fillText('NKNU',0,Math.round(r*.38));
   ctx.restore();
  }else if(state.watermark){
   const size=Math.max(12,Math.round(h*.024)),text=`${campusLabel} · ${place} · ${date}`;
   pctx.font=`600 ${size}px system-ui,"PingFang TC","Noto Sans TC",sans-serif`;pctx.textAlign='right';pctx.textBaseline='bottom';
   pctx.shadowColor='rgba(0,0,0,.55)';pctx.shadowBlur=size*.4;pctx.fillStyle='rgba(244,241,234,.92)';pctx.fillText(text,w-size,h-size*.8);
  }
  const name=`${filePrefix}-${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.jpg`;
  const flash=el('.ph-flash');flash.classList.remove('on');void flash.offsetWidth;flash.classList.add('on');
  out.toBlob(blob=>{state.busy=false;if(!blob)return;state.shots++;
   if(state.lastShot)URL.revokeObjectURL(state.lastShot.url);
   const url=URL.createObjectURL(blob);state.lastShot={blob,url,name,width:outW,height:outH};
   el('.ph-preview img').src=url;const a=el('.ph-download');a.href=url;a.download=name;
   const file=typeof File==='function'?new File([blob],name,{type:'image/jpeg'}):null;
   el('.ph-share').hidden=!(file&&navigator.canShare?.({files:[file]}));
   el('.ph-share').onclick=()=>navigator.share({files:[file],title:campusLabel}).catch(()=>{});
   el('.ph-preview').hidden=false;
  },'image/jpeg',.92);
  return out;
 }
 const previewOpen=()=>!el('.ph-preview').hidden;
 function closePreview(){el('.ph-preview').hidden=true;}
 // Keys while active: movement is held here, the page's own key handlers never see them.
 function keydown(event){
  if(!state.active)return false;
  if(event.target.matches?.('input[type=range]')&&/^Arrow/.test(event.code))return true;
  event.preventDefault();
  if(event.repeat)return true;
  if(event.code==='Escape'){if(previewOpen())closePreview();else exit();}
  else if(event.code==='KeyP')exit();
  else if(event.code==='Space'){if(previewOpen())closePreview();else shoot();}
  else if(event.code==='KeyH'){state.panel=!state.panel;syncUI();}
  else held.add(event.code);
  return true;
 }
 function keyup(event){held.delete(event.code);}
 el('.ph-time').oninput=e=>setHour(e.target.value);
 el('.ph-presets').onclick=e=>{const b=e.target.closest('[data-ph-hour]');if(b)setHour(b.dataset.phHour);};
 if(weather&&el('.ph-weather'))el('.ph-weather').onclick=e=>{const b=e.target.closest('[data-ph-w]');if(b){weather.setMode(b.dataset.phW);applyLook();}};
 el('.ph-fov').oninput=e=>setFov(e.target.value);
 el('.ph-filters').onclick=e=>{const b=e.target.closest('[data-filter]');if(b){state.filter=b.dataset.filter;applyLook();}};
 el('.ph-avatar').onchange=e=>{state.showAvatar=e.target.checked;};
 el('.ph-gridc').onchange=e=>{state.grid=e.target.checked;applyLook();};
 el('.ph-mark').onchange=e=>{state.watermark=e.target.checked;};
 el('.ph-card').onchange=e=>{state.postcard=e.target.checked;};
 el('.ph-collapse').onclick=()=>{state.panel=!state.panel;syncUI();};
 el('.ph-shoot').onclick=()=>shoot();
 el('.ph-reset').onclick=()=>resetCamera();
 el('.ph-exit').onclick=()=>exit();
 el('.ph-again').onclick=()=>closePreview();
 for(const [cls,v] of [['.ph-up',1],['.ph-down',-1]]){const b=el(cls);
  b.addEventListener('pointerdown',e=>{e.preventDefault();lift=v;b.setPointerCapture(e.pointerId);});
  for(const t of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(t,()=>{lift=0;});}
 canvas.addEventListener('wheel',e=>{if(!state.active)return;e.preventDefault();setFov(state.fov+Math.sign(e.deltaY)*3);},{passive:false});
 return {state,enter,exit,resetCamera,update,apply,shoot,capture,keydown,keyup,setHour,setFov,closePreview,previewOpen,
  setFilter:id=>{state.filter=id;applyLook();},get active(){return state.active;},focus,position:pos};
}
