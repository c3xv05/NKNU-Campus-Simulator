import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import {createAvatar} from './avatar.js';
import {createScooter} from './scooter.js';
import {mountCampusSwitcher} from './campus-switcher.js';
import {createHepingWorld} from './heping-world.js';
import {createInteriors,addInteriorMeshes} from './heping-interior.js';
import {isDeveloper} from './developer-auth.js';
import {mountDeveloperCoordinates} from './developer-coordinates.js';
import {dockDeveloperTool} from './developer.js';
import {mountMobileHud} from './mobile-hud.js';
import {createDayNight,formatHour} from './day-night.js';
import {createAmbientAudio} from './ambient-audio.js';
import {createFloorCut} from './developer-floorcut.js';
import {ringDistance} from './planar.js';
const $=id=>document.getElementById(id);
mountCampusSwitcher('heping',[$('top'),$('panel')]);
try{await start();}catch(error){$('notice').textContent='校園載入失敗，請重新整理後再試。';$('play').textContent='載入失敗';console.error(error);}
async function start(){
 const json=async url=>{const r=await fetch(url);if(!r.ok)throw Error('和平校區圖資載入失敗：'+url);return r.json();};
 const data=await json('./campuses/heping/campus.json');
 // Plan-based walkable interiors (scripts/build-heping-interiors.py) and the covered walkways between them.
 const interiorList=await Promise.all(data.buildings.filter(b=>b.interior).map(b=>json(`./campuses/heping/buildings/${b.id}/${b.interior}`)));
 const connectors=await json('./campuses/heping/connectors.json').catch(()=>[]);
 const interiors=createInteriors(interiorList),world=createHepingWorld(data,{interiors,connectors});
 const scene=new THREE.Scene();scene.background=new THREE.Color('#a4d8ec');scene.fog=new THREE.Fog('#a4d8ec',380,1000);
 const camera=new THREE.PerspectiveCamera(60,innerWidth/innerHeight,.1,1300);
 const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;$('scene').append(renderer.domElement);
 const hemi=new THREE.HemisphereLight(0xffffff,0x6c8560,2.5);scene.add(hemi);const sun=new THREE.DirectionalLight(0xfff3d9,2.3);sun.position.set(-180,300,100);scene.add(sun,sun.target);
 const material=color=>new THREE.MeshStandardMaterial({color,roughness:.9}),obstacles=[];
 function meshTriangles(tris,color,y){const vertices=tris.flatMap(t=>t.flatMap(([x,z])=>[x,y,z]));const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();const mat=material(color);mat.side=THREE.DoubleSide;const mesh=new THREE.Mesh(geometry,mat);scene.add(mesh);return mesh;}
 function shape(ring){const s=new THREE.Shape();ring.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();return s;}
 function polygon(ring,color,y=0){const geometry=new THREE.ShapeGeometry(shape(ring));geometry.rotateX(-Math.PI/2);const mesh=new THREE.Mesh(geometry,material(color));mesh.position.y=y;scene.add(mesh);return mesh;}
 // Cut the surrounding ground at the campus boundary; no hidden near-coplanar plane.
 meshTriangles(data.surrounding,'#93a884',0);
 // Ground is cut to exactly the pavement/building boundaries at their shared y=0.
 meshTriangles(data.ground,'#97b887',0);meshTriangles(data.track,'#b36a56',0);meshTriangles(data.road,'#62696a',0);meshTriangles(data.paths,'#ded8c7',0);
 if(data.roadLines?.length){
  const wPos=[],yPos=[],pushQuad=(arr,a,b,w,y)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);if(l<.01)return;const nx=-dz/l*(w/2),nz=dx/l*(w/2);arr.push(a[0]-nx,y,a[1]-nz,a[0]+nx,y,a[1]+nz,b[0]+nx,y,b[1]+nz,a[0]-nx,y,a[1]-nz,b[0]+nx,y,b[1]+nz,b[0]-nx,y,b[1]-nz);};
  for(const line of data.roadLines){
   for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.05)continue;
    const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len,nx=-dz,nz=dx;
    for(const s of [-1,1])pushQuad(wPos,[a[0]+nx*s*2.2,a[1]+nz*s*2.2],[b[0]+nx*s*2.2,b[1]+nz*s*2.2],.12,.012);
    for(let d=0;d<len;d+=6){const d0=d,d1=Math.min(len,d+2.8);if(d1-d0>.4)pushQuad(yPos,[a[0]+dx*d0,a[1]+dz*d0],[a[0]+dx*d1,a[1]+dz*d1],.1,.013);}
   }
  }
  const addPaint=(pos,color,name)=>{if(!pos.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));m.name=name;m.renderOrder=2;scene.add(m);};
  addPaint(wPos,0xffffff,'heping-road-white');addPaint(yPos,0xffcc00,'heping-road-yellow');
 }
 for(const court of data.courts){polygon(court.ring,court.sport==='swimming'?'#4cabc4':court.sport==='soccer'?'#649d6d':'#b58169');
  if(court.sport!=='swimming'){const points=court.ring.map(([x,z])=>new THREE.Vector3(x,.018,z));points.push(points[0]);scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#e9e5ca'})));}}
 const labels=[];
 function addLabel(text,x,y,z){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=80;const ctx=canvas.getContext('2d');ctx.fillStyle='#5f6b66dd';ctx.fillRect(0,0,512,80);ctx.font='32px sans-serif';ctx.textAlign='center';ctx.fillStyle='white';ctx.fillText(text,256,52);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const label=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:true}));label.position.set(x,y,z);label.scale.set(26,4,1);scene.add(label);labels.push(label);return label;}
 const interiorViews=new Map();
 for(const b of data.buildings){
  const surface=interiors.byId(b.id);
  if(surface){
   // Walkable interior from the floor plans replaces the solid mass (facade, rooms, stairs, slabs).
   const view=addInteriorMeshes(THREE,scene,surface,{facadeColor:b.color});interiorViews.set(b.id,{...view,surface});obstacles.push(...view.meshes);
   const xs=b.ring.map(p=>p[0]),zs=b.ring.map(p=>p[1]);addLabel(b.name,(Math.min(...xs)+Math.max(...xs))/2,b.height+4,(Math.min(...zs)+Math.max(...zs))/2);continue;
  }
  const edgeMaterial=new THREE.LineBasicMaterial({color:'#8b9797'});
  const box=new THREE.Box3();
  const tiers=b.tiers?.length?b.tiers:[{y0:0,y1:b.height,ring:b.ring,floorYs:Array.from({length:Math.max(0,(b.levels||1)-1)},(_,i)=>(i+1)*(b.height/(b.levels||1)))}];
  for(let ti=0;ti<tiers.length;ti++){
   const t=tiers[ti],s=shape(t.ring);
   if(t.holes?.length)for(const hole of t.holes){const hp=new THREE.Path();hole.forEach(([x,z],i)=>i?hp.lineTo(x,-z):hp.moveTo(x,-z));hp.closePath();s.holes.push(hp);if(t.y0===0)polygon(hole,t.holeColor||'#97b887',0);}
   const g=new THREE.ExtrudeGeometry(s,{depth:t.y1-t.y0,bevelEnabled:false});g.rotateX(-Math.PI/2);
   const bm=material(t.color||b.color);bm.side=THREE.DoubleSide;const mesh=new THREE.Mesh(g,bm);mesh.position.y=t.y0;mesh.name=`heping-building-${b.id}${ti?'-t'+ti:''}`;scene.add(mesh);obstacles.push(mesh);box.expandByObject(mesh);
   for(const fy of t.floorYs||[]){const pts=t.ring.map(([x,z])=>new THREE.Vector3(x,fy,z));pts.push(pts[0]);scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),edgeMaterial));}
  }
  const p=new THREE.Vector3();box.getCenter(p);addLabel(b.name,p.x,b.height+4,p.z);
 }
 // Covered walkways (ground level): paving strip, slender columns and a thin flat roof.
 {const roofMat=material('#c9c1b3'),colMat=material('#9aa39f'),paveMat=new THREE.MeshStandardMaterial({color:'#d9d1c1',roughness:.9,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  for(const c of connectors){
   const pave=new THREE.Mesh(new THREE.ShapeGeometry(shape(c.ring)),paveMat);pave.geometry.rotateX(-Math.PI/2);pave.position.y=.006;pave.name='heping-connector-paving';scene.add(pave);
   const roof=new THREE.ExtrudeGeometry(shape(c.ring),{depth:.15,bevelEnabled:false});roof.rotateX(-Math.PI/2);const rm=new THREE.Mesh(roof,roofMat);rm.position.y=c.height;rm.name='heping-connector-roof';scene.add(rm);obstacles.push(rm);
   for(const q of c.columns||[]){const g=new THREE.ExtrudeGeometry(shape(q),{depth:c.height,bevelEnabled:false});g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,colMat);m.name='heping-connector-column';scene.add(m);}
  }}
 // Deterministic trees only in mapped green areas; excluded from all travel surfaces.
 const trunkMat=material('#78614b'),leafMat=material('#437557');let seed=176;
 const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 for(const green of data.greens){const xs=green.ring.map(p=>p[0]),zs=green.ring.map(p=>p[1]);
  for(let x=Math.min(...xs)+3;x<Math.max(...xs);x+=10)for(let z=Math.min(...zs)+3;z<Math.max(...zs);z+=10){
   const px=x+(random()-.5)*4,pz=z+(random()-.5)*4;
   if(ringDistance(px,pz,green.ring)!==0||world.blocked(px,pz,2)||data.road.concat(data.paths).some(t=>ringDistance(px,pz,t)<3))continue;
   if(connectors.some(c=>ringDistance(px,pz,c.ring)<3)||data.buildings.some(b=>b.interior&&ringDistance(px,pz,b.ring)<4))continue;
   if(data.places.some(p=>Math.hypot(p.position[0]-px,p.position[1]-pz)<3))continue;world.trees.push({x:px,z:pz});
   const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.22,.3,3,6),trunkMat);trunk.position.set(px,1.5,pz);scene.add(trunk);const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(2.8,0),leafMat);leaf.position.set(px,4,pz);scene.add(leaf);
  }
 }
 const avatar=createAvatar(THREE),player=new THREE.Group(),scooter=createScooter(THREE);player.add(avatar.group,scooter);scene.add(player);player.position.set(data.spawn[0],0,data.spawn[1]);
 let active=false,riding=false,aerial=false,yaw=0,pitch=.3,speed=0,selected=null,previous=performance.now(),time=0,running=false,jumpY=0,jumpV=0;
 const view={first:false,auto:false,indoor:false};
 const orbit=new THREE.Vector3(player.position.x,0,player.position.z),keys=new Set(),stick={x:0,y:0};let visits=new Set(),aerialHeight=120;
 try{const saved=JSON.parse(localStorage.getItem('nknu-heping-visited-v1')||'[]');if(Array.isArray(saved))visits=new Set(saved.filter(id=>data.buildings.some(b=>b.id===id)));}catch{}
 const SETTINGS='nknu-heping-settings-v1';let settings={};try{settings=JSON.parse(localStorage.getItem(SETTINGS)||'{}')||{};}catch{}
 const saveSettings=patch=>{settings={...settings,...patch};try{localStorage.setItem(SETTINGS,JSON.stringify(settings));}catch{}};
 // Where the player is: interior building and floor (coordinates/reports always name the campus).
 function placeNow(){const p=player.position,s=interiors.at(p.x,p.z);if(!s)return null;return{building:s.name,floor:s.floorAt(p.x,p.z,p.y)};}
 window.campusDeveloperContext=()=>({campus:'heping',page:'和平校區',position:{x:player.position.x,y:player.position.y,z:player.position.z},mode:aerial?'aerial':riding?'scooter':view.first?'walk-first-person':'walk',view:{yaw,pitch},...(placeNow()?{place:placeNow()}:{}),...(aerial?{aerial:{center:{x:orbit.x,y:orbit.y,z:orbit.z},height:aerialHeight}}:{})});
 const coordinates=mountDeveloperCoordinates({container:$('tools'),isDeveloper,getContext:window.campusDeveloperContext});dockDeveloperTool($('developerCoordinates'));
 mountMobileHud({tools:$('tools'),touchRight:$('touchright'),mobileControls:[$('ride'),$('viewToggle'),$('speed')],sheetItems:[$('top').querySelector('.campus-switcher')],travelMenu:$('travelMenu')});
 window.addEventListener('campus-developer-dialog',()=>stop());
 const stop=()=>{keys.clear();stick.x=stick.y=0;speed=0;$('knob').style.transform='';};
 const updateProgress=()=>{$('progress').textContent=`已探索 ${visits.size} / ${data.buildings.length} 個地標`;};updateProgress();
 function showInfo(message){$('info').textContent=message;time=3;}
 let toastTimer;function showToast(message){const t=$('toast');t.textContent=message;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2200);}
 function placePlayer(x,y,z,message,newYaw=yaw){player.position.set(x,y,z);orbit.set(x,y,z);yaw=newYaw;jumpY=jumpV=0;stop();if(message)showInfo(message);updateIndoor(true);drawMaps();}
 function travel(id){const place=id==='gate'?{name:'和平一路側入口',position:data.spawn}:data.places.find(p=>p.id===id);if(!place)return;const [x,z]=place.position;if(world.blocked(x,z,riding?.8:.35,0,riding)){showInfo('此處暫無安全落點');return;}placePlayer(x,world.height(x,z,0),z,'已抵達 '+place.name);}
 // Floor travel inside a plan building (stair landing of that floor); scooters are parked first.
 function travelFloor(id,label){const s=interiors.byId(id),spot=s?.spotOn(label);if(!spot){showToast('此樓層暫無安全落點');return;}if(riding)toggleRide();if(aerial)setAerial(false);placePlayer(spot.x,spot.y,spot.z,`已抵達 ${s.name} ${label}`,spot.yaw??yaw);}
 for(const place of [{id:'gate',name:'和平一路側入口'},...data.places]){const button=document.createElement('button');button.type='button';button.textContent=place.name;button.onclick=()=>travel(place.id);$('destinations').append(button);}
 function toggleRide(){if(aerial)return;if(!riding&&(interiors.at(player.position.x,player.position.z)||world.blocked(player.position.x,player.position.z,.8,player.position.y,true))){showInfo('請先移至室外較寬的空地再騎車');return;}riding=!riding;avatar.setRiding(riding);scooter.visible=riding;stop();$('ride').textContent=riding?'🚶 下車步行':'🛵 騎機車';$('ride').setAttribute('aria-pressed',String(riding));if(riding&&view.first)setFirstPerson(false);}
 $('ride').onclick=toggleRide;
 // ---- view: first / third person (auto first person indoors, as in Yanchao) ----
 function setFirstPerson(on){view.first=on;if(!on)view.auto=false;$('viewToggle').textContent=on?'🎥 第三人稱':'👁 第一人稱';$('viewToggle').setAttribute('aria-pressed',String(on));}
 function toggleView(){if(aerial||riding)return;view.auto=false;setFirstPerson(!view.first);}
 $('viewToggle').onclick=toggleView;
 function updateIndoor(force=false){const indoor=!!interiors.at(player.position.x,player.position.z)&&!riding;if(indoor===view.indoor&&!force)return;view.indoor=indoor;
  if(indoor&&!view.first&&!aerial){setFirstPerson(true);view.auto=true;}else if(!indoor&&view.auto){setFirstPerson(false);}}
 // ---- aerial observation ("flight"): height 10–200 m, Q/E, floor cut ----
 const floorCut=createFloorCut(THREE,scene,renderer);
 for(const [id,v] of interiorViews){const o=document.createElement('option');o.value=id;o.textContent=v.surface.name;$('floorCutBuilding').append(o);}
 function setAerialHeight(value){aerialHeight=THREE.MathUtils.clamp(Number(value)||120,10,200);$('aerialHeight').value=aerialHeight;$('aerialHeightValue').value=Math.round(aerialHeight);}
 function refreshFloorCut(){const id=$('floorCutBuilding').value,v=interiorViews.get(id),sel=$('floorCut');floorCut.clear();for(const l of labels)l.visible=true;
  sel.hidden=!v;if(!v)return;const keep=sel.dataset.building===id?sel.value:'';sel.dataset.building=id;
  sel.innerHTML='<option value="">全部顯示</option>'+v.surface.floors.map((f,i)=>`<option value="${i}">${f.label} 以上隱藏</option>`).join('');sel.value=keep;applyFloorCut();}
 function applyFloorCut(){const id=$('floorCutBuilding').value,v=interiorViews.get(id),i=$('floorCut').value;floorCut.clear();if(!v||i==='')return;
  const fl=v.surface.floors[+i],H=v.surface.data.wallHeight||3.4;floorCut.apply({groups:[v.root.name],plaza:false},fl.y+H-.05);for(const l of labels)l.visible=false;}
 $('floorCutBuilding').onchange=refreshFloorCut;$('floorCut').onchange=applyFloorCut;$('aerialHeight').oninput=e=>setAerialHeight(e.target.value);
 function setAerial(on){aerial=on;orbit.copy(player.position);stop();$('aerial').setAttribute('aria-pressed',String(aerial));$('aerial').textContent=aerial?'返回地面':'✈ 空中觀察';$('ride').disabled=aerial;$('aerialSettings').hidden=!aerial;
  if(aerial){const s=interiors.at(player.position.x,player.position.z)||[...interiorViews.values()].map(v=>v.surface).find(s=>ringDistance(player.position.x,player.position.z,data.buildings.find(b=>b.id===s.id).ring)<25);
   $('floorCutBuilding').value=s?s.id:'';refreshFloorCut();if(s){const fl=s.floorAt(player.position.x,player.position.z,player.position.y);const i=s.floors.findIndex(f=>f.label===fl);if(i>=0&&fl!=='1F'){$('floorCut').value=String(i);applyFloorCut();}}}
  else{floorCut.clear();for(const l of labels)l.visible=true;}
  showInfo(aerial?'空中觀察 · 搖桿或WASD平移，Q／E升降，拖曳環看':'已返回原地');}
 $('aerial').onclick=()=>setAerial(!aerial);
 // ---- floor search ----
 const floorDialog=$('floorDialog');
 for(const [id,v] of interiorViews){const sec=document.createElement('section'),h=document.createElement('h3'),row=document.createElement('div');h.textContent=v.surface.name;row.className='floors';
  for(const f of v.surface.floors){const b=document.createElement('button');b.type='button';b.textContent=f.label;b.onclick=()=>{floorDialog.close();travelFloor(id,f.label);};row.append(b);}sec.append(h,row);$('floorList').append(sec);}
 function openFloorSearch(){stop();floorDialog.showModal();}
 $('floorSearchOpen').onclick=openFloorSearch;$('floorClose').onclick=()=>floorDialog.close();floorDialog.addEventListener('close',stop);
 // Developer orb: every floor of the plan buildings, one tap away.
 {const dock=document.createElement('details');dock.id='devFloorDock';dock.innerHTML='<summary>🚀 樓層傳送（圓環三棟）</summary>';
  for(const [id,v] of interiorViews){const p=document.createElement('p');p.textContent=v.surface.name;const row=document.createElement('div');row.className='floors';for(const f of v.surface.floors){const b=document.createElement('button');b.type='button';b.textContent=f.label;b.dataset.travel=id;b.onclick=()=>travelFloor(id,f.label);row.append(b);}dock.append(p,row);}
  dockDeveloperTool(dock);}
 // ---- time of day and ambient sound ----
 const dayNight=createDayNight(THREE,{scene,hemi,sun,camera});dayNight.collectGlow(scene);
 {const t=new URLSearchParams(location.search).get('time');if(t!==null&&Number.isFinite(+t))dayNight.setMode('fixed',+t);else dayNight.setMode(settings.timeMode||'real',settings.hour??14.5);}
 let clockAt=0;
 function refreshTimeUI(){clockAt=0;if(dayNight.state.mode!=='real')$('timeNow').textContent='';$('timeMode').value=dayNight.state.mode;$('timeHour').value=dayNight.state.hour;$('timeHourValue').value=formatHour(dayNight.state.hour);$('timeFixed').hidden=dayNight.state.mode!=='fixed';}
 refreshTimeUI();
 $('timeMode').onchange=()=>{dayNight.setMode($('timeMode').value,dayNight.state.mode==='real'?dayNight.hour():dayNight.state.hour);saveSettings({timeMode:dayNight.state.mode,hour:dayNight.state.hour});refreshTimeUI();};
 $('timeHour').oninput=()=>{dayNight.setMode('fixed',+$('timeHour').value);saveSettings({timeMode:'fixed',hour:dayNight.state.hour});refreshTimeUI();};
 document.querySelector('#envMenu .time-presets').addEventListener('click',e=>{const b=e.target.closest('[data-hour]');if(!b)return;dayNight.setMode('fixed',+b.dataset.hour);saveSettings({timeMode:'fixed',hour:dayNight.state.hour});refreshTimeUI();});
 const audio=createAmbientAudio();audio.state.enabled=settings.sound!==false;audio.setVolume(settings.volume??.6);$('soundVolume').value=audio.state.volume;
 function refreshSound(){$('soundToggle').textContent=audio.state.enabled?'🔊 音效：開':'🔇 音效：關';$('soundToggle').setAttribute('aria-pressed',String(audio.state.enabled));}refreshSound();
 $('soundToggle').onclick=()=>{audio.setEnabled(!audio.state.enabled);if(audio.state.enabled)audio.start();saveSettings({sound:audio.state.enabled});refreshSound();};
 $('soundVolume').oninput=()=>{audio.setVolume(+$('soundVolume').value);saveSettings({volume:audio.state.volume});};
 document.addEventListener('visibilitychange',()=>document.hidden?audio.suspend():audio.resume());
 // ---- share link (#c=heping&at=x,y,z,yaw) ----
 const mobile=matchMedia('(pointer:coarse)');
 const shareURL=fragment=>location.origin+location.pathname+location.search+'#c=heping&'+fragment;
 async function copyLink(url,what){try{if(navigator.share&&mobile.matches){await navigator.share({title:'NKNU 和平校園探索',url});return;}await navigator.clipboard.writeText(url);showToast('已複製'+what+'連結');}catch(error){if(error?.name==='AbortError')return;window.prompt('複製這個連結：',url);}}
 $('shareLink').onclick=()=>{if(!active)return;const p=player.position;copyLink(shareURL(`at=${p.x.toFixed(1)},${p.y.toFixed(2)},${p.z.toFixed(1)},${yaw.toFixed(2)}`),'目前位置的');};
 const xs=data.boundary.map(p=>p[0]),zs=data.boundary.map(p=>p[1]);const west=Math.min(...xs)-15,east=Math.max(...xs)+15,north=Math.min(...zs)-15,south=Math.max(...zs)+15;
 function applyLinkTarget(){
  const h=new URLSearchParams(location.hash.slice(1));if(!h.has('at'))return;
  if(h.get('c')&&h.get('c')!=='heping'){showToast('這個連結屬於燕巢校區');return;}
  const [x,y,z,w]=h.get('at').split(',').map(Number);
  if(![x,y,z].every(Number.isFinite)||x<west||x>east||z<north||z>south){showToast('位置連結格式不正確');return;}
  const ground=world.height(x,z,y);if(ground===null||Math.abs(ground-y)>1.2||world.blocked(x,z,.35,ground)){showToast('連結位置目前無法站立');return;}
  if(riding)toggleRide();placePlayer(x,ground,z,'已前往分享的位置',Number.isFinite(w)?w:yaw);
 }
 addEventListener('hashchange',()=>{if(active)applyLinkTarget();});
 $('play').disabled=false;$('play').textContent='開始探索';$('play').onclick=()=>{active=true;$('start').hidden=true;stop();if(audio.state.enabled)audio.start();applyLinkTarget();};
 // ---- interact ----
 function interact(){if(!active||aerial)return;const p=player.position,s=interiors.at(p.x,p.z);
  if(s){const fl=s.floorAt(p.x,p.z,p.y);showInfo(`${s.name} · ${fl}　依校方平面圖建置；房間名稱尚未整理`);return;}
  const c=connectors.find(c=>ringDistance(p.x,p.z,c.ring)<1.5);if(c){showInfo(`${c.name} · 地面層有頂連廊（位置依配置圖近似）`);return;}
  const near=data.buildings.map(b=>({b,d:ringDistance(p.x,p.z,b.ring)})).sort((a,b)=>a.d-b.d)[0];
  showInfo(near&&near.d<15?`${near.b.name} · ${near.b.interior?'可由門口進入，F 找樓層':'外觀量體初版（尚無室內）'}`:'附近沒有可互動的地標');}
 function jump(){if(!active||aerial||riding||jumpY>0)return;jumpV=4.2;}
 $('interact').onclick=interact;$('jump').onpointerdown=e=>{e.preventDefault();jump();};
 $('run').onclick=()=>{running=!running;$('run').setAttribute('aria-pressed',String(running));};
 const mapDialog=$('mapDialog');function openMap(){stop();drawMaps();mapDialog.showModal();}$('mapOpen').onclick=openMap;$('mapClose').onclick=()=>mapDialog.close();mapDialog.addEventListener('close',stop);
 $('mapTravel').onclick=()=>{if(selected){travel(selected);mapDialog.close();}};
 for(const b of data.buildings){const button=document.createElement('button');button.type='button';button.textContent=b.name;button.dataset.place=b.id;button.setAttribute('aria-pressed','false');button.onclick=()=>select(b.id);$('buildingList').append(button);}
 function select(id){selected=id;const b=data.buildings.find(b=>b.id===id);$('selection').textContent=`${b.name} · ${visits.has(id)?'已探索':'未探索'}（${b.interior?'依平面圖建置內部，可用「找樓層」前往各層':'OSM輪廓；外觀近似'}）`;$('mapTravel').disabled=false;for(const button of $('buildingList').children)button.setAttribute('aria-pressed',String(button.dataset.place===id));drawMaps();}
 function drawMap(canvas){const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,scale=Math.min(w/(east-west),h/(south-north)),ox=(w-(east-west)*scale)/2,oy=(h-(south-north)*scale)/2;
  const point=([x,z])=>[ox+(x-west)*scale,oy+(z-north)*scale];
  function poly(ring,color){ctx.beginPath();ring.forEach((p,i)=>{const [x,y]=point(p);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();ctx.fillStyle=color;ctx.fill();}
  ctx.fillStyle='#b6c7a9';ctx.fillRect(0,0,w,h);for(const t of data.campusTriangles)poly(t,'#95b684');for(const t of data.road)poly(t,'#727a79');for(const t of data.paths)poly(t,'#e1dccc');for(const t of data.track)poly(t,'#b36a56');for(const c of data.courts)poly(c.ring,c.sport==='swimming'?'#4cabc4':'#b58169');for(const c of connectors)poly(c.ring,'#cfc6b4');
  for(const b of data.buildings){poly(b.ring,b.id===selected?'#f4c75d':visits.has(b.id)?'#297760':'#31596f');if(w>300){const px=b.ring.reduce((s,p)=>s+p[0],0)/b.ring.length,pz=b.ring.reduce((s,p)=>s+p[1],0)/b.ring.length,[x,y]=point([px,pz]);ctx.font='12px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.fillText(b.name,x,y+4);}}
  const target=aerial?orbit:player.position,[x,y]=point([target.x,target.z]);ctx.save();ctx.translate(x,y);ctx.rotate(-yaw);ctx.fillStyle='#ffdf68';ctx.strokeStyle='#253d43';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(6,6);ctx.lineTo(-6,6);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();ctx.fillStyle='#193941';ctx.font=`bold ${w>300?18:13}px sans-serif`;ctx.textAlign='left';ctx.fillText('N ↑',8,20);
  canvas.mapPoint=point;
 }
 function drawMaps(){drawMap($('map'));if(mapDialog.open)drawMap($('largeMap'));}
 $('largeMap').onclick=event=>{const canvas=$('largeMap'),rect=canvas.getBoundingClientRect();
  // Canvas is letterboxed by object-fit; account for the actual image rectangle.
  const s=Math.min(rect.width/canvas.width,rect.height/canvas.height),left=rect.left+(rect.width-canvas.width*s)/2,top=rect.top+(rect.height-canvas.height*s)/2;
  const px=(event.clientX-left)/s,py=(event.clientY-top)/s;const candidates=data.buildings.map(b=>{const points=b.ring.map(canvas.mapPoint),x=points.reduce((a,p)=>a+p[0],0)/points.length,y=points.reduce((a,p)=>a+p[1],0)/points.length;return{id:b.id,d:Math.hypot(x-px,y-py)};}).sort((a,b)=>a.d-b.d);if(candidates[0]?.d<55)select(candidates[0].id);
 };
 const dialogsOpen=()=>mapDialog.open||floorDialog.open;
 addEventListener('keydown',event=>{if(['TEXTAREA','SELECT'].includes(event.target.tagName)||event.target.tagName==='INPUT'&&event.target.type!=='range')return;if(event.code==='Escape')return;if(!active)return;if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(event.code))event.preventDefault();if(event.repeat)return;
  if(event.code==='KeyM'){floorDialog.open||(mapDialog.open?mapDialog.close():openMap());return;}if(event.code==='KeyF'){mapDialog.open||(floorDialog.open?floorDialog.close():openFloorSearch());return;}if(dialogsOpen())return;
  if(event.code==='KeyR')toggleRide();if(event.code==='KeyV')toggleView();if(event.code==='Space')jump();if(event.code==='KeyE'&&!aerial)interact();keys.add(event.code);
 });addEventListener('keyup',event=>keys.delete(event.code));addEventListener('blur',stop);document.addEventListener('visibilitychange',stop);
 let drag=null;renderer.domElement.addEventListener('pointerdown',event=>{if(!active||dialogsOpen())return;drag={id:event.pointerId,x:event.clientX,y:event.clientY};renderer.domElement.setPointerCapture(event.pointerId);});
 renderer.domElement.addEventListener('pointermove',event=>{if(!drag||drag.id!==event.pointerId)return;yaw-=(event.clientX-drag.x)*.005;pitch=THREE.MathUtils.clamp(pitch+(event.clientY-drag.y)*.004,-.15,1.1);drag.x=event.clientX;drag.y=event.clientY;});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(name,()=>drag=null);
 let joystickPointer=null;const joystick=$('joystick');
 function updateStick(event){const r=joystick.getBoundingClientRect(),dx=(event.clientX-r.left-r.width/2)/(r.width*.35),dy=(event.clientY-r.top-r.height/2)/(r.height*.35),length=Math.max(1,Math.hypot(dx,dy));stick.x=dx/length;stick.y=-dy/length;$('knob').style.transform=`translate(${stick.x*r.width*.28}px,${-stick.y*r.height*.28}px)`;}
 joystick.onpointerdown=event=>{if(!active||dialogsOpen())return;joystickPointer=event.pointerId;joystick.setPointerCapture(event.pointerId);updateStick(event);};joystick.onpointermove=event=>{if(event.pointerId===joystickPointer)updateStick(event);};for(const name of ['pointerup','pointercancel','lostpointercapture'])joystick.addEventListener(name,()=>{joystickPointer=null;stick.x=stick.y=0;$('knob').style.transform='';});
 for(const [id,key] of [['turnL','ArrowLeft'],['turnR','ArrowRight']]){const button=$(id);button.onpointerdown=event=>{if(!active||dialogsOpen())return;button.setPointerCapture(event.pointerId);keys.add(key);};for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,()=>keys.delete(key));}
 addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
 const ray=new THREE.Raycaster(),target=new THREE.Vector3(),cameraTarget=new THREE.Vector3(),look=new THREE.Vector3();
 function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-previous)/1000,.05);previous=now;let walkSpeed=0;
  if(active&&!dialogsOpen()&&!window.campusDeveloper?.isOpen()&&!document.hidden){let forward=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+stick.y,side=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0)+stick.x;
   yaw+=((keys.has('ArrowLeft')?1:0)-(keys.has('ArrowRight')?1:0))*dt*1.6;
   if(aerial)aerialHeight=THREE.MathUtils.clamp(aerialHeight+((keys.has('KeyE')?1:0)-(keys.has('KeyQ')?1:0))*dt*40,10,200),setAerialHeight(aerialHeight);
   if(riding&&!aerial){speed=THREE.MathUtils.clamp(speed+forward*dt*5,-3,10);if(Math.abs(forward)<.05)speed*=Math.exp(-dt*2);yaw-=side*dt*1.4*Math.min(1,Math.abs(speed)/2);const dx=-Math.sin(yaw)*speed*dt,dz=-Math.cos(yaw)*speed*dt;if(!world.move(player.position,dx,dz,.8,true))speed=0;}
   else{const length=Math.max(1,Math.hypot(forward,side)),fast=running||keys.has('ShiftLeft')||keys.has('ShiftRight'),v=aerial?Math.max(20,aerialHeight*.35):fast?7:3.5;forward/=length;side/=length;const dx=(-Math.sin(yaw)*forward+Math.cos(yaw)*side)*v*dt,dz=(-Math.cos(yaw)*forward-Math.sin(yaw)*side)*v*dt;
    if(aerial){orbit.x=THREE.MathUtils.clamp(orbit.x+dx,west,east);orbit.z=THREE.MathUtils.clamp(orbit.z+dz,north,south);}else{world.move(player.position,dx,dz,.35);walkSpeed=Math.hypot(forward,side)>.05?v:0;}speed=0;avatar.update?.(dt,walkSpeed);}
   player.rotation.y=yaw;
   if(jumpV||jumpY>0){jumpV-=9.8*dt;jumpY=Math.max(0,jumpY+jumpV*dt);if(jumpY===0)jumpV=0;}avatar.group.position.y=jumpY;
   updateIndoor();
   if(!aerial){const near=data.buildings.find(b=>ringDistance(player.position.x,player.position.z,b.ring)<12);if(near&&!visits.has(near.id)){visits.add(near.id);try{localStorage.setItem('nknu-heping-visited-v1',JSON.stringify([...visits]));}catch{}updateProgress();}
    if(time<=0){const pl=placeNow();$('info').textContent=pl?`${pl.building} · ${pl.floor}`:near?`${near.name} · ${near.interior?'可進入（依平面圖）':'外觀量體初版'}`:'靠近建築查看名稱';}}time-=dt;
  }
  target.copy(aerial?orbit:player.position);target.y=(aerial?orbit.y:player.position.y)+(aerial?0:1.6)+(aerial?0:jumpY);
  avatar.group.visible=!(view.first&&!aerial);
  if(aerial){cameraTarget.set(target.x+Math.sin(yaw)*aerialHeight*.5,target.y+aerialHeight,target.z+Math.cos(yaw)*aerialHeight*.5);camera.position.copy(cameraTarget);camera.lookAt(target);}
  else if(view.first){const l=pitch-.3;camera.position.copy(target);look.set(target.x-Math.sin(yaw)*Math.cos(l),target.y-Math.sin(l),target.z-Math.cos(yaw)*Math.cos(l));camera.lookAt(look);}
  else{const distance=riding?8:5;cameraTarget.set(target.x+Math.sin(yaw)*distance*Math.cos(pitch),target.y+2+Math.sin(pitch)*distance,target.z+Math.cos(yaw)*distance*Math.cos(pitch));const direction=cameraTarget.clone().sub(target),length=direction.length();ray.set(target,direction.normalize());ray.far=length;const hit=ray.intersectObjects(obstacles,false)[0];if(hit)cameraTarget.copy(target).addScaledVector(direction,Math.max(.5,hit.distance-.3));camera.position.copy(cameraTarget);camera.lookAt(target);}
  dayNight.update(aerial?orbit:player.position,0);
  if(dayNight.state.mode==='real'&&now-clockAt>20000){clockAt=now;$('timeNow').textContent='現在 '+formatHour(dayNight.state.current??dayNight.hour());}
  audio.update({dt,daylight:dayNight.state.daylight,indoor:view.indoor,height:aerial?aerialHeight:0,nearWater:null,walkSpeed,ground:view.indoor?'tile':'road',vehicle:riding?'scooter':null,speed});
  $('speed').textContent=aerial?`空中 ${Math.round(aerialHeight)} m`:riding?`${Math.abs(speed*3.6).toFixed(0)} km/h`:(running||keys.has('ShiftLeft')||keys.has('ShiftRight'))?'奔跑':'步行';coordinates.update(now);drawMaps();renderer.render(scene,camera);
 }
 drawMaps();requestAnimationFrame(animate);
}
