import {addSheds} from './heping-sheds.js';
import * as THREE from './vendor/three/build/three.module.js';
import {mountStats} from './dev-stats.js';
import {registerOffline} from './offline.js';
registerOffline();   // offline backup: pages opened once keep working without network (sw.js)
import {mountContextGuard} from './webgl-guard.js';
import {mountAdaptiveQuality,pixelRatioRange} from './adaptive-quality.js';
import {createAvatar} from './avatar.js';
import {createScooter} from './scooter.js';
import {mountCampusSwitcher} from './campus-switcher.js';
import {createHepingWorld,triangleContains} from './heping-world.js';
import {addZhiliInterior,createPlanSurface} from './buildings/zhili/interior.js';
import {createElevatorRide} from './buildings/zhili/elevators.js';
import {addHepingPlanters} from './heping-planters.js';
import {createFloorCut,buildingFloors} from './developer-floorcut.js';
import {buildRoomIndex,searchRooms,findRoom,roomSpot} from './room-search.js';
import {createDayNight,formatHour} from './day-night.js';
import {mountStoryEvents} from './campus-events.js';
import {mountCampusLife,findFreeSpot} from './campus-life.js';
import {gridPathSteps,queueSlots,doorToward} from './campus-crowds.js';
import {createAmbientAudio} from './ambient-audio.js';
import {isDeveloper} from './developer-auth.js';
import {mountDeveloperCoordinates} from './developer-coordinates.js';
import {dockDeveloperTool} from './developer.js';
import {mountMobileHud} from './mobile-hud.js';
import {mountActionPad} from './action-pad.js';
import {mountViewControls,loadFollow,easeAngle} from './view-controls.js';
import {ringDistance,prepareRingContains} from './planar.js';
import {buildVehicleMesh,SCHOOL_BUS} from './vehicles/garage-cars.js';
import {createCockpit} from './drive-cockpit.js';
import {createZxCabin,tickZx,toggleZxRoof} from './vehicles/zx/zx-cabin.js';
import {mountDriveSettings,mountSteeringWheel} from './drive-controls.js';
import {mountDesktopCollapse,mountShortcutsModal,mountCinematicStart,mountFloorBadge,mountRoomChips,mountDiscoveryBanner,mountInteractPrompt,mountStampBook,mountWeatherControls} from './ui-polish.js';
import {createPhotoMode} from './photo-mode.js';
import {createWeather} from './weather.js';
import {CAMPUS_ARRIVAL,ROUTES,HEPING_SHUTTLE_STOP,SHUTTLE_READER_RADIUS,routeAllows,gateSide,withinGate,departCampus,readFresh,saveTimePref,readTimePref,saveAudioPref,readAudioPref,formatTripSummary} from './campus-link.js';
import {mountShuttleUI} from './shuttle-ui.js';
import {addHepingBuilding} from './heping-facades.js';
import {addRooms} from './heping-rooms.js';
import {addHepingShuttleStop} from './heping-shuttle-stop.js';

const $=id=>document.getElementById(id);
const INTERIOR_OSMS=[179221556,179221553,179221555],ROOM_OSMS=[179221837,179221838].filter(id=>!new URLSearchParams(location.search).has('solid'));   // ROOM_OSMS: 綜合館 and 活動中心 (heping-rooms.js)
const MAJOR_IDS=new Set(['179221556','179221553','179221555','179221946','179221838','art-building','179163373','340553026']);
mountCampusSwitcher('heping',[$('top'),$('panel')]);
mountCinematicStart({mode:'heping'});
let loadPctNow=5;
function setLoadProgress(pct,label){
 loadPctNow=Math.max(loadPctNow,Math.min(100,Math.round(pct)));
 const fill=$('loadFill'),bar=$('loadBar'),pctEl=$('loadPct'),labelEl=$('loadLabel');
 if(fill)fill.style.width=loadPctNow+'%';
 if(bar)bar.setAttribute('aria-valuenow',String(loadPctNow));
 if(pctEl)pctEl.textContent=loadPctNow+'%';
 if(label&&labelEl)labelEl.textContent=label;
}
async function loadingStage(text,pct){
 $('play').textContent=text;
 if(pct!=null)setLoadProgress(pct,text);
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
}
try{await start();}catch(error){$('loadBox')?.classList.add('error');if($('loadLabel'))$('loadLabel').textContent='載入失敗';$('notice').textContent='校園載入失敗，請重新整理後再試。';$('play').textContent='載入失敗';console.error(error);}

async function start(){
 await loadingStage('讀取校園資料…',10);
 let fetched=0;const totalFetches=1+INTERIOR_OSMS.length+ROOM_OSMS.length;
 const bumpFetch=()=>setLoadProgress(10+35*(++fetched/totalFetches));
 const [campusData,...intDatas]=await Promise.all([
  fetch('./campuses/heping/campus.json').then(async r=>{if(!r.ok)throw Error('和平校區圖資載入失敗');const j=await r.json();bumpFetch();return j;}),
  ...[...INTERIOR_OSMS,...ROOM_OSMS].map(id=>fetch(`./campuses/heping/buildings/${id}/interior.json`).then(async r=>{const j=r.ok?await r.json().catch(()=>null):null;bumpFetch();return j;}).catch(()=>{bumpFetch();return null;})),
 ]);
 const data=campusData;
 const interiors={};
 for(let i=0;i<INTERIOR_OSMS.length;i++){
  if(intDatas[i])interiors[INTERIOR_OSMS[i]]=intDatas[i];
 }
 const hepingAdapter={places:data.buildings,buildings:data.buildings,planInteriors:{},rooms:[]};
 const hepingTerrain={platformHeight:()=>0,height:()=>0};

 await loadingStage('準備地面與道路…',52);
 const scene=new THREE.Scene();scene.background=new THREE.Color('#a4d8ec');scene.fog=new THREE.Fog('#a4d8ec',380,1000);
 const camera=new THREE.PerspectiveCamera(60,innerWidth/innerHeight,.1,1300);
 const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;$('scene').append(renderer.domElement);const perfStats=mountStats(renderer);const quality=mountAdaptiveQuality(renderer,pixelRatioRange(1.5));const contextGuard=mountContextGuard(renderer);
 const hemi=new THREE.HemisphereLight(0xffffff,0x6c8560,2.5);scene.add(hemi);
 const sun=new THREE.DirectionalLight(0xfff3d9,2.3);sun.position.set(-180,300,100);scene.add(sun);
 const material=color=>new THREE.MeshStandardMaterial({color,roughness:.9}),obstacles=[];
 const floorCut=createFloorCut(THREE,scene,renderer);

 function meshTriangles(tris,color,y){const vertices=tris.flatMap(t=>t.flatMap(([x,z])=>[x,y,z]));const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();const mat=material(color);mat.side=THREE.DoubleSide;const mesh=new THREE.Mesh(geometry,mat);scene.add(mesh);return mesh;}
 function shape(ring){const s=new THREE.Shape();ring.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();return s;}
 function polygon(ring,color,y=0){const geometry=new THREE.ShapeGeometry(shape(ring));geometry.rotateX(-Math.PI/2);const mesh=new THREE.Mesh(geometry,material(color));mesh.position.y=y;scene.add(mesh);return mesh;}

 meshTriangles(data.surrounding,'#93a884',0);
 meshTriangles(data.ground,'#97b887',0);meshTriangles(data.track,'#b36a56',0);meshTriangles(data.road,'#62696a',0);meshTriangles(data.paths,'#ded8c7',0);
 if(data.roadLines?.length||data.marks?.length){
  const wPos=[],yPos=[],pushQuad=(arr,a,b,w,y)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);if(l<.01)return;const nx=-dz/l*(w/2),nz=dx/l*(w/2);arr.push(a[0]-nx,y,a[1]-nz,a[0]+nx,y,a[1]+nz,b[0]+nx,y,b[1]+nz,a[0]-nx,y,a[1]-nz,b[0]+nx,y,b[1]+nz,b[0]-nx,y,b[1]-nz);};
  for(const line of data.roadLines){
   for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.05)continue;
    const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len,nx=-dz,nz=dx;
    for(const s of [-1,1])pushQuad(wPos,[a[0]+nx*s*2.2,a[1]+nz*s*2.2],[b[0]+nx*s*2.2,b[1]+nz*s*2.2],.12,.012);
    for(let d=0;d<len;d+=6){const d0=d,d1=Math.min(len,d+2.8);if(d1-d0>.4)pushQuad(yPos,[a[0]+dx*d0,a[1]+dz*d0],[a[0]+dx*d1,a[1]+dz*d1],.1,.013);}
   }
  }
  for(const [a,b] of data.marks||[])pushQuad(wPos,a,b,.12,.012);   // parking bays, entrance line (scripts/heping_roundabout.py)
  const addPaint=(pos,color,name)=>{if(!pos.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));m.name=name;m.renderOrder=2;scene.add(m);};
  addPaint(wPos,0xffffff,'heping-road-white');addPaint(yPos,0xffcc00,'heping-road-yellow');
 }
 addHepingPlanters(THREE,scene,data);
 for(const court of data.courts){polygon(court.ring,court.sport==='swimming'?'#4cabc4':court.sport==='soccer'?'#649d6d':'#b58169');
  if(court.sport!=='swimming'){const points=court.ring.map(([x,z])=>new THREE.Vector3(x,.018,z));points.push(points[0]);scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#e9e5ca'})));}}

 await loadingStage('準備建築與室內…',66);
 // Mount walkable interiors for 行政大樓, 圖書館, 教育大樓; render remaining buildings as stepped/solid exteriors.
 const planSurfaces=[];
 for(let i=0;i<INTERIOR_OSMS.length;i++){
  const osm=INTERIOR_OSMS[i],intData=interiors[osm];if(!intData)continue;
  const built=addZhiliInterior(THREE,scene,hepingAdapter,hepingTerrain,intData,null);
  if(built?.blockers)obstacles.push(...built.blockers);
  const surf=createPlanSurface(hepingAdapter,hepingTerrain,osm);
  if(surf)planSurfaces.push(surf);
  setLoadProgress(66+16*((i+1)/INTERIOR_OSMS.length));
 }
 const roomViews=[];hepingAdapter.liftViews??={};
 ROOM_OSMS.forEach((osm,i)=>{const d=intDatas[INTERIOR_OSMS.length+i];if(!d)return;const built=addRooms(THREE,scene,d,hepingAdapter.liftViews);obstacles.push(...built.blockers);planSurfaces.push(built.surface);hepingAdapter.rooms.push(built.surface);roomViews.push(built);});
 // Main gate (和平一路側入口) and a visiting car (user 2026-12-04): the boundary is the air wall;
 // a driver near the gate may agree to go to Yanchao, which opens it for that car.
 const shuttleStop=addHepingShuttleStop(THREE,scene,HEPING_SHUTTLE_STOP);
 const gate={open:false,leaving:false,route:null};let vcar=null,driving=false;
 const gateVehicle=()=>driving&&vcar?vcar.spec.id:riding?'scooter':null;
 // The campus boundary follows the outer walls (2026-12-31), about 6 m beyond the gate line: the air wall itself stands at the gate line.
 const gatePassable=(x,z)=>gate.open&&!!gateVehicle()&&routeAllows(gate.route,gateVehicle())&&withinGate('heping',x,z)&&gateSide('heping',x,z).out<6;
 const gateWall=(x,z)=>{const {out}=gateSide('heping',x,z);return out>.25&&out<8&&withinGate('heping',x,z)&&!gatePassable(x,z);};
 const world=createHepingWorld(data,planSurfaces,{
  outsideOk:gatePassable,
  extraBlocked:(x,z,r)=>gateWall(x,z)||(!!vcar&&!driving&&Math.hypot(x-vcar.x,z-vcar.z)<vcar.spec.len/2+r)||shuttleStop.blocked(x,z,r),
 });
 const hasInterior=new Set(planSurfaces.flatMap(s=>s.osms||[s.osm]).map(String));
 // Lifts of 行政大樓 (B1–10F) and 圖書館 (B1–5F), as on the Yanchao page.
 const lifts=createElevatorRide({surfaces:planSurfaces.flatMap(s=>s.liftSurfaces||(s.elevators?[s]:[])),views:hepingAdapter.liftViews||{},toast:(text,ms)=>showToast(text,ms)});

 addSheds(THREE,scene,data.sheds);   // 車棚 along 和平一路 (user 2026-12-22)
 for(const b of data.buildings){
  const box=new THREE.Box3();
  if(!hasInterior.has(String(b.osm??b.id))){
   const edgeMaterial=new THREE.LineBasicMaterial({color:'#8b9797'});
   const tiers=b.tiers?.length?b.tiers:[{y0:0,y1:b.height,ring:b.ring,floorYs:Array.from({length:Math.max(0,(b.levels||1)-1)},(_,i)=>(i+1)*(b.height/(b.levels||1)))}];
   for(const t of tiers)if(t.y0===0)for(const hole of t.holes||[])polygon(hole,t.holeColor||'#97b887',0);
   for(const mesh of addHepingBuilding(THREE,scene,{...b,tiers},{material})){obstacles.push(mesh);box.expandByObject(mesh);}
   for(const t of tiers)for(const fy of t.floorYs||[]){const pts=t.ring.map(([x,z])=>new THREE.Vector3(x,fy,z));pts.push(pts[0]);scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),edgeMaterial));}
  }else{
   if(hepingAdapter.rooms.some(s=>s.osms.includes(b.osm)))for(const mesh of addHepingBuilding(THREE,scene,{...b,tiers:[],facade:{...b.facade,glass:[],...(hepingAdapter.rooms.find(s=>s.osms.includes(b.osm)).omit.includes('columns')?{columns:[]}:{})}},{material}))obstacles.push(mesh);   // walls and windows come from the interior
   for(const [x,z] of b.ring)box.expandByPoint(new THREE.Vector3(x,0,z));
   box.expandByPoint(new THREE.Vector3(box.min.x,b.height,box.min.z));
  }
  const p=new THREE.Vector3();box.getCenter(p);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=80;const ctx=canvas.getContext('2d');ctx.fillStyle='#5f6b66dd';ctx.fillRect(0,0,512,80);ctx.font='32px sans-serif';ctx.textAlign='center';ctx.fillStyle='white';ctx.fillText(b.name,256,52);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const label=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:true}));label.position.set(p.x,b.height+4,p.z);label.scale.set(26,4,1);label.name='heping-label-'+b.osm;scene.add(label);
 }

 await loadingStage('準備植栽與介面…',90);
 // Deterministic trees only in mapped green areas; excluded from all travel surfaces and walkable interiors.
 const trunkMat=material('#78614b'),leafMat=material('#437557');let seed=176;
 const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 for(const green of data.greens){const xs=green.ring.map(p=>p[0]),zs=green.ring.map(p=>p[1]);
  for(let x=Math.min(...xs)+3;x<Math.max(...xs);x+=10)for(let z=Math.min(...zs)+3;z<Math.max(...zs);z+=10){
   const px=x+(random()-.5)*4,pz=z+(random()-.5)*4;
   const nearIndoor=[[0,0],[3.2,0],[-3.2,0],[0,3.2],[0,-3.2]].some(([dx,dz])=>world.containsIndoor(px+dx,pz+dz));
   if(ringDistance(px,pz,green.ring)!==0||world.blocked(px,pz,2)||nearIndoor||data.road.concat(data.paths).some(t=>ringDistance(px,pz,t)<3))continue;
   if(data.places.some(p=>Math.hypot(p.position[0]-px,p.position[1]-pz)<3))continue;world.trees.push({x:px,z:pz});
   const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.22,.3,3,6),trunkMat);trunk.position.set(px,1.5,pz);scene.add(trunk);const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(2.8,0),leafMat);leaf.position.set(px,4,pz);scene.add(leaf);
  }
 }

 const avatar=createAvatar(THREE),player=new THREE.Group(),scooter=createScooter(THREE);player.add(avatar.group,scooter);scene.add(player);player.position.set(data.spawn[0],0,data.spawn[1]);
 let active=false,riding=false,aerial=false,aerialHeight=60,aerialFloorInfo=null,yaw=0,pitch=.3,speed=0,selected=null,previous=performance.now(),time=0;
 let air=false,vy=0,savedPitch=.3,toastTimer=0,clockAt=0;
 const view={first:false,indoor:false,beforeIndoor:false,auto:true};
 const orbit=new THREE.Vector3(player.position.x,0,player.position.z),keys=new Set(),stick={x:0,y:0};let visits=new Set();
 try{const saved=JSON.parse(localStorage.getItem('nknu-heping-visited-v1')||'[]');if(Array.isArray(saved))visits=new Set(saved.filter(id=>data.buildings.some(b=>b.id===id)));}catch{}

 function showToast(msg,ms=2400){const el=$('travelToast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),ms);}
 function showInfo(message){$('info').textContent=message;time=3;}

 // Day-night cycle & ambient audio (shared with Yanchao)
 const ENV_KEY='nknu-campus-env';
 const loadSettings=()=>{try{return JSON.parse(localStorage.getItem(ENV_KEY)||'{}');}catch{return{};}};
 const saveSettings=patch=>{try{localStorage.setItem(ENV_KEY,JSON.stringify({...loadSettings(),...patch}));}catch{}};
 const settings=loadSettings(),urlParams=new URLSearchParams(location.search);
 const dayNight=createDayNight(THREE,{scene,hemi,sun,camera,skyClarity:.45});dayNight.collectGlow(scene);
 {const t=urlParams.get('time'),tp=readTimePref();if(t!==null&&Number.isFinite(+t))dayNight.setMode('fixed',+t);else if(tp)dayNight.setMode(tp.mode,tp.hour);else dayNight.setMode(settings.timeMode||'real',settings.hour??14.5);}
 const weather=createWeather(THREE,{scene,hemi,sun,fogNear:380,fogFar:1000});
 {const w=urlParams.get('weather');weather.setMode(w||settings.weather||'clear');}
 mountWeatherControls({container:$('envMenu'),weather,onSelect:w=>saveSettings({weather:w})});
 function refreshTimeUI(){clockAt=0;if(dayNight.state.mode!=='real')$('timeNow').textContent='';$('timeMode').value=dayNight.state.mode;$('timeHour').value=dayNight.state.hour;$('timeHourValue').value=formatHour(dayNight.state.hour);$('timeFixed').hidden=dayNight.state.mode!=='fixed';}
 refreshTimeUI();
 $('timeMode').onchange=()=>{dayNight.setMode($('timeMode').value,dayNight.state.mode==='real'?dayNight.hour():dayNight.state.hour);saveSettings({timeMode:dayNight.state.mode,hour:dayNight.state.hour});saveTimePref(dayNight.state.mode,dayNight.state.hour);refreshTimeUI();};
 $('timeHour').oninput=()=>{dayNight.setMode('fixed',+$('timeHour').value);saveSettings({timeMode:dayNight.state.mode,hour:dayNight.state.hour});saveTimePref(dayNight.state.mode,dayNight.state.hour);refreshTimeUI();};
 document.querySelector('#envMenu .time-presets').addEventListener('click',e=>{const b=e.target.closest('[data-hour]');if(!b)return;dayNight.setMode('fixed',+b.dataset.hour);saveSettings({timeMode:dayNight.state.mode,hour:dayNight.state.hour});saveTimePref(dayNight.state.mode,dayNight.state.hour);refreshTimeUI();});
 const audio=createAmbientAudio(),ap=readAudioPref();audio.setEnabled(ap?ap.enabled:(settings.sound??true));audio.setVolume(ap?ap.volume:(settings.volume??.6));
 const refreshSoundUI=()=>{$('soundToggle').textContent=audio.state.enabled?'🔊 音效：開':'🔇 音效：關';$('soundToggle').setAttribute('aria-pressed',String(audio.state.enabled));$('soundVolume').value=audio.state.volume;};
 refreshSoundUI();
 $('soundToggle').onclick=()=>{audio.start();audio.setEnabled(!audio.state.enabled);saveSettings({sound:audio.state.enabled});saveAudioPref(audio.state.enabled,audio.state.volume);refreshSoundUI();};
 $('soundVolume').oninput=()=>{audio.setVolume(+$('soundVolume').value);saveSettings({volume:audio.state.volume});saveAudioPref(audio.state.enabled,audio.state.volume);};

 // Developer context & tools
 window.campusDeveloperContext=()=>({campus:'heping',page:'和平校區',position:{x:player.position.x,y:player.position.y,z:player.position.z},mode:aerial?'aerial':riding?'scooter':'walk',view:{yaw,pitch},...(aerial?{aerial:{center:{x:orbit.x,y:orbit.y,z:orbit.z},height:aerialHeight}}:{})});
 const coordinates=mountDeveloperCoordinates({container:$('tools'),isDeveloper,getContext:window.campusDeveloperContext});
 dockDeveloperTool($('developerCoordinates'));
 // Plan A thumb-arc action pad, the same controls as Yanchao (action-pad.js); ride/speed live in it on touch screens.
 let runToggle=false;
 const actionPad=mountActionPad($('touchright'),{jump:()=>jump(),run:()=>{if(!active||aerial)return;runToggle=!runToggle;actionPad.setRun(runToggle);},act:()=>interact(),ride:()=>{if(active)toggleRide();},roof:()=>toggleRoof()});actionPad.setMode('walk');
 mountMobileHud({tools:$('tools'),touchRight:$('touchright'),mobileControls:[],sheetItems:[$('top').querySelector('.campus-switcher')],travelMenu:$('travelMenu')});
 mountDesktopCollapse({tools:$('tools'),pageClass:'heping-page'});
 mountShortcutsModal({mode:'heping',trigger:$('shortcutsOpen')});
 window.addEventListener('campus-developer-dialog',()=>stop());

 let carCockpit=null;
 const driveSettings=mountDriveSettings($('envMenu'),{quality,inline:true});
 const steeringWheel=mountSteeringWheel({showPedals:true});
 const useCampusWheel=()=>driveSettings.getSettings().campus==='wheel';
 function disposeCarCockpit(){if(!carCockpit)return;scene.remove(carCockpit.group);carCockpit.dispose();carCockpit=null;}
 const stop=()=>{keys.clear();stick.x=stick.y=0;speed=0;$('knob').style.transform='';steeringWheel.reset();};
 const updateProgress=()=>{$('progress').textContent=`已探索 ${visits.size} / ${data.buildings.length} 個地標`;};updateProgress();

 // First-person & indoor auto-switch
 const firstPerson=()=>view.first&&!aerial&&!riding;
 function setFirstPerson(on){view.first=on;if(on&&driving){yaw=carMotion.heading;pitch=0;}viewControls.setPerson(on);}
 function toggleView(){if(!active||aerial||$('mapDialog').open)return;if(riding){showToast('騎機車時固定第三人稱');return;}setFirstPerson(!view.first);showToast(view.first?(driving?'車內第一人稱 · 拖曳環看':'第一人稱 · 拖曳環看'):'第三人稱');}
 // Follow (跟隨前方): the camera swings back behind the walker/vehicle and walking turns the avatar;
 // custom (自訂) keeps the dragged camera angle and walking moves relative to the camera.
 view.follow=loadFollow();
 const viewControls=mountViewControls({onPerson:on=>{if(on!==view.first)toggleView();},onFollow:setFollowView});
 $('mapbox').append(viewControls.element);viewControls.setFollow(view.follow,{remember:false});
 function setFollowView(on){view.follow=on;viewControls.setFollow(on);if(active)showToast(on?'視角跟隨前方 · 拖曳可暫時環看':'自訂視角 · 拖曳後保持');}
 let lastLookAt=0;
 const floorBadge=mountFloorBadge();
 const discoveryBanner=mountDiscoveryBanner();
 const interactPrompt=mountInteractPrompt({onActivate:()=>interact(),touch:()=>matchMedia('(pointer:coarse)').matches});
 function detectIndoorFloor(x,z,y){
  const surf=planSurfaces.find(s=>s.contains(x,z));
  if(!surf)return null;
  if(surf.floorAt){const at=surf.floorAt(x,z,y);return at&&{building:data.buildings.find(a=>a.osm===at.osm)?.name||'室內',floor:at.label};}
  const b=data.buildings.find(a=>a.osm===surf.osm);
  const plan=hepingAdapter.planInteriors?.[surf.osm];
  let floor='';
  if(plan?.floors?.length){
   let best=plan.floors[0],bestD=Infinity;
   for(const f of plan.floors){const d=Math.abs(f.level-y);if(d<bestD){bestD=d;best=f;}}
   floor=best.label||'';
  }
  return{building:b?.name||'室內',floor};
 }
 function updateIndoorView(){
  const inWalk=!aerial&&!riding&&!driving;
  const info=inWalk?detectIndoorFloor(player.position.x,player.position.z,player.position.y):null;
  floorBadge.set(info?.building||null,info?.floor||'');
  if(!view.auto)return;
  const inside=inWalk&&!!info;
  if(inside===view.indoor)return;view.indoor=inside;
  if(inside){view.beforeIndoor=view.first;if(!view.first){setFirstPerson(true);showToast('進入室內 · 自動切換第一人稱（V 切換）');}}
  else if(view.first!==view.beforeIndoor)setFirstPerson(view.beforeIndoor);
 }

 // Aerial / Flight mode + Developer Floor Cut
 function setAerialHeight(v){aerialHeight=THREE.MathUtils.clamp(Number(v)||60,10,200);$('aerialHeight').value=aerialHeight;$('aerialHeightValue').value=Math.round(aerialHeight);}
 // The walkable building under the view centre can be cut by storey; while a cut is shown its building stays chosen.
 // Earth below the basements, shown only with a cut: the ground is open over them and the sky would show through.
 const cutBase=new THREE.Mesh(new THREE.PlaneGeometry(700,700),new THREE.MeshBasicMaterial({color:'#a39784'}));cutBase.rotation.x=-Math.PI/2;cutBase.position.y=-3.8;cutBase.visible=false;cutBase.name='heping-cut-base';scene.add(cutBase);
 function offerFloorCut(osm){
  floorCut.clear();cutBase.visible=false;aerialFloorInfo=osm?buildingFloors(THREE,scene,hepingAdapter,hepingTerrain,osm):null;
  if(aerialFloorInfo){aerialFloorInfo.osm=osm;aerialFloorInfo.labels=(planSurfaces.find(s=>s.osm===osm)?.osms||[osm]).map(id=>'heping-label-'+id);}
  const sel=$('floorCut');sel.innerHTML='<option value="">全部顯示</option>'+(aerialFloorInfo?.floors||[]).map((f,i)=>`<option value="${i}">${f.label} 以上隱藏</option>`).join('');
  sel.value='';$('floorCutBuilding').textContent=aerialFloorInfo?.name||'';$('floorCutBox').hidden=!aerialFloorInfo;$('floorCutHint').hidden=!isDeveloper()||!!aerialFloorInfo;
 }
 function updateFloorCutOffer(){
  if(!isDeveloper()||floorCut.active)return;
  const osm=planSurfaces.find(s=>s.contains(orbit.x,orbit.z))?.osm;
  if(osm&&osm!==aerialFloorInfo?.osm&&document.activeElement!==$('floorCut'))offerFloorCut(osm);
 }
 function setAerial(enabled){
  stop();
  if(enabled){
   if(!aerial){savedPitch=pitch;pitch=.95;}
   orbit.copy(player.position);offerFloorCut(null);updateFloorCutOffer();
  }else if(aerial){
   pitch=savedPitch;offerFloorCut(null);
  }
  aerial=enabled;
  $('aerial').setAttribute('aria-pressed',String(enabled));
  $('aerial').textContent=enabled?'返回地面':'空中觀察';
  $('aerialSettings').hidden=!enabled;
  $('ride').disabled=enabled;
  showInfo(enabled?'飛行／空中觀察 · WASD 飛行、Q/E 升降、拖曳環看':'已返回原地');
 }
 $('aerial').onclick=()=>setAerial(!aerial);
 $('aerialHeight').oninput=e=>setAerialHeight(e.target.value);
 $('floorCut').onchange=e=>{const i=e.target.value;floorCut.apply(aerialFloorInfo,i===''||!aerialFloorInfo?null:aerialFloorInfo.floors[+i].cut);cutBase.visible=floorCut.active;};
 function refreshDevUI(){$('developerTravel').hidden=!isDeveloper();
  // Developers find the aerial view in the orb menu, as on the Yanchao page; visitors keep it in the tool column.
  if(isDeveloper())dockDeveloperTool($('aerialControls'));else if($('aerialControls').parentElement!==$('tools'))$('tools').insertBefore($('aerialControls'),$('speed').parentElement===$('tools')?$('speed'):null);
  if(!isDeveloper()||!aerialFloorInfo)offerFloorCut(null);}
 window.addEventListener('campus-developer-auth',refreshDevUI);refreshDevUI();

 // Teleport & destinations
 function placePlayer(x,y,z,msg,newYaw){
  if(aerial)setAerial(false);
  player.position.set(x,y,z);orbit.set(x,y,z);air=false;vy=0;
  if(Number.isFinite(newYaw)){yaw=newYaw;player.rotation.y=newYaw;}
  stop();updateIndoorView();if(msg)showInfo(msg);drawMaps();
 }
 const enterableNear=()=>data.buildings.find(b=>hasInterior.has(String(b.osm??b.id))&&ringDistance(player.position.x,player.position.z,b.ring)<12);
 function travel(id){
  const place=id==='gate'?{name:'和平一路側入口',position:data.spawn}:data.places.find(p=>p.id===id);
  if(!place)return;const [x,z]=place.position;
  if(world.blocked(x,z,riding?.8:.35,0,riding)){showInfo('此處暫無安全落點');return;}
  placePlayer(x,0,z,'已抵達 '+place.name,place.heading);
 }
 for(const place of [{id:'gate',name:'和平一路側入口'},...data.places]){
  const button=document.createElement('button');button.type='button';button.textContent=place.name;button.onclick=()=>travel(place.id);
  (place.id==='gate'||MAJOR_IDS.has(place.id)?$('destinations'):$('developerTravelList')).append(button);
 }

 // ---- Visiting car: arrived by road through the gate, or parked here earlier this session ----
 const PARK_KEY='nknu-heping-car',carMotion={speed:0,heading:0};
 function makeCar(vehicle,color,x,z,heading){
  if(vcar)scene.remove(vcar.mesh);
  const built=buildVehicleMesh(THREE,vehicle,color);if(!built)return null;
  vcar={spec:built.spec,mesh:built.mesh,color,x,z,yaw:heading,steer:0};
  built.mesh.position.set(x,0,z);built.mesh.rotation.y=heading;scene.add(built.mesh);return vcar;
 }
 function saveCar(){try{if(vcar)sessionStorage.setItem(PARK_KEY,JSON.stringify({vehicle:vcar.spec.id,color:vcar.color,x:vcar.x,z:vcar.z,yaw:vcar.yaw}));else sessionStorage.removeItem(PARK_KEY);}catch{}}
 const zxLines=[...data.road,...data.paths].map((ring,i)=>[i<data.road.length?'#8d979a':'#59636a',3,[...ring,ring[0]]]);   // outlines on ZX's wide screen
 // Surroundings on the RMP4's centre display: heading up, the car in the middle.
 function drawCarMap(g,w,h){
  const x=player.position.x,z=player.position.z,s=1.9,near=ring=>ring.some(p=>Math.abs(p[0]-x)<190&&Math.abs(p[1]-z)<190);
  g.save();g.fillStyle='#232a28';g.fillRect(0,0,w,h);g.translate(w/2,h/2);g.rotate(carMotion.heading);g.scale(s,s);g.translate(-x,-z);
  for(const [rings,color] of [[data.road,'#6d7478'],[data.paths,'#454c4c'],[data.track,'#7a4a3e'],[data.buildings.map(b=>b.ring),'#3b4a52']]){g.fillStyle=color;g.beginPath();for(const ring of rings)if(near(ring)){ring.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();}g.fill();}
  g.restore();
 }
 function enterCar(){
  if(!vcar||aerial)return;if(riding)toggleRide();
  disposeCarCockpit();
  vcar.steerSmooth=0;
  driving=true;carMotion.speed=0;carMotion.heading=vcar.yaw;player.position.set(vcar.x,0,vcar.z);yaw=vcar.yaw;
  carCockpit=vcar.spec.ownCockpit?createZxCabin(THREE,vcar.mesh):createCockpit(THREE,vcar.spec,vcar.color??vcar.spec.paint??vcar.spec.colors?.[0]??0x5c6f78,{drawMap:vcar.spec.eye?drawCarMap:undefined});
  scene.add(carCockpit.group);
  steeringWheel.setVisible(useCampusWheel());
  stop();
  $('ride').textContent='🚗 下車步行';$('ride').setAttribute('aria-pressed','true');
  showToast(`已上車駕駛：${vcar.spec.label}（V 切換車內視角${vcar.mesh.userData.setRoof?' · T 切換敞篷':''} · 左上「⚙ 設定」可切方向盤 · E 下車）`,3200);
 }
 function exitCar(){
  if(!driving)return;driving=false;carMotion.speed=0;gate.open=false;
  vcar.mesh.visible=true;vcar.steerSmooth=0;disposeCarCockpit();steeringWheel.setVisible(false);stop();
  vcar.mesh.userData.headMat&&(vcar.mesh.userData.headMat.emissiveIntensity=.4);
  const lx=-Math.cos(vcar.yaw),lz=Math.sin(vcar.yaw),fx=-Math.sin(vcar.yaw),fz=-Math.cos(vcar.yaw),d=vcar.spec.len/2+.9;
  for(const [ox,oz] of [[lx*2.4,lz*2.4],[-lx*2.4,-lz*2.4],[-fx*d,-fz*d],[fx*d,fz*d]]){
   if(!world.blocked(vcar.x+ox,vcar.z+oz,.35,0,false)){player.position.set(vcar.x+ox,0,vcar.z+oz);break;}
  }
  $('ride').textContent='🛵 騎機車';$('ride').setAttribute('aria-pressed','false');saveCar();showInfo('已下車 · 靠近車輛按 E 上車');
 }
 function toggleRoof(){if(driving&&vcar?.mesh.userData.setRoof)showToast(toggleZxRoof(vcar.mesh),1500);}
 function stepCar(dt,throttle,steerIn){
  carMotion.throttle=throttle;
  const spec=vcar.spec,onRoad=world.groundKind(player.position.x,player.position.z,player.position.y)==='road';
  const maxF=onRoad?spec.topSpeed:Math.min(13.5,spec.topSpeed*.72),m=carMotion;   // same handling as the Yanchao garage cars
  if(throttle>.05)m.speed=Math.min(maxF,m.speed+spec.accel*throttle*dt);
  else if(throttle<-.05){if(m.speed>.4)m.speed=Math.max(0,m.speed+18*throttle*dt);else m.speed=Math.max(-5.5,m.speed+7.5*throttle*dt);}
  else m.speed-=Math.sign(m.speed)*Math.min(Math.abs(m.speed),5.5*dt);
  if(m.speed>maxF)m.speed=Math.max(maxF,m.speed-6*dt);
  const absV=Math.abs(m.speed);
  vcar.steerSmooth=vcar.steerSmooth??0;
  vcar.steerSmooth+=(steerIn-vcar.steerSmooth)*Math.min(1,dt*(absV>12?7.5:11.5));
  if(absV>.15){
   const speedSoften=Math.min(1,12.5/Math.max(12.5,absV));
   m.heading-=vcar.steerSmooth*1.95*Math.min(1,absV/3.2)*speedSoften*(m.speed>=0?1:-1)*dt;
  }
  if(!world.move(player.position,-Math.sin(m.heading)*m.speed*dt,-Math.cos(m.heading)*m.speed*dt,1.0,true))m.speed=0;
  vcar.x=player.position.x;vcar.z=player.position.z;vcar.yaw=m.heading;
  vcar.mesh.position.set(vcar.x,player.position.y,vcar.z);vcar.mesh.rotation.y=m.heading;player.rotation.y=m.heading;
  vcar.steer+=(-vcar.steerSmooth*.42-vcar.steer)*Math.min(1,dt*10);const ud=vcar.mesh.userData;
  for(const p of ud.frontPivots||[])p.rotation.y=vcar.steer;for(const w of ud.spinMeshes||[])w.rotation.x-=m.speed*dt/(ud.wheelR||.33);
  if(ud.headMat)ud.headMat.emissiveIntensity=1.4;
 }
 // Gate prompt / departure (the boundary is the air wall; only an opened gate lets the vehicle out).
 // Highway: cars only; surface route (民族路): cars and scooters.
 const shuttleUI=mountShuttleUI({campus:'heping',onBoard(slot){
  if(slot.hour!=null)saveTimePref('fixed',slot.hour);else saveTimePref(dayNight.state.mode,dayNight.state.hour);
  saveAudioPref(audio.state.enabled,audio.state.volume);
  departCampus('heping','highway',{vehicle:'school-bus',color:0xf2f0ea,passenger:true,scheduleLabel:slot.label});
 }});
 function nearShuttleReader(){const p=player.position,r=shuttleStop.reader;return Math.hypot(p.x-r.x,p.z-r.z)<SHUTTLE_READER_RADIUS&&Math.abs(p.y)<2.5;}
 function updateGate(){
  const p=player.position,side=gateSide('heping',p.x,p.z),near=withinGate('heping',p.x,p.z,.4)&&side.out>-30&&side.out<8,veh=gateVehicle();
  shuttleUI.setVisible(active&&!aerial&&nearShuttleReader()&&!veh);
  if(gate.open&&(!near||!veh||!routeAllows(gate.route,veh))){gate.open=false;gate.route=null;}
  if(gate.open&&!gate.leaving&&side.out>3&&withinGate('heping',p.x,p.z)){
   gate.leaving=true;
   saveTimePref(dayNight.state.mode,dayNight.state.hour);saveAudioPref(audio.state.enabled,audio.state.volume);
   if(driving){const v=vcar;scene.remove(v.mesh);vcar=null;driving=false;saveCar();departCampus('heping',gate.route,{vehicle:v.spec.id,color:v.color,x:p.x,z:p.z,heading:carMotion.heading,speed:carMotion.speed});}
   else departCampus('heping',gate.route,{vehicle:'scooter',color:null,x:p.x,z:p.z,heading:player.rotation.y,speed});
   return;
  }
  const show=active&&!aerial&&near&&!!veh;$('departBox').hidden=!show;if(!show)return;
  const routeMeta={'surface-n10':['🚦 平面道路（國10下）','約 19 km · 30 分','機／汽車',false],'highway':['🛣 國道（國1→國10）','約 24 km · 25 分','限汽車／校車',true],'surface':['🚦 平面道路（德民新橋）','約 20 km · 33 分','機／汽車',false]};
  for(const [id,route] of [['departN10Button','surface-n10'],['departButton','highway'],['departSurfaceButton','surface']]){const b=$(id),ok=routeAllows(route,veh),[title,sub,tag,carOnly]=routeMeta[route];
   b.hidden=gate.open&&gate.route!==route;b.disabled=!ok||gate.open;
   const heading=gate.open?'🚧 大門已開啟（'+ROUTES[route].short+'）':!ok?'🛣 國道不能騎機車':title;
   b.innerHTML=`<span class="route-main"><strong>${heading}</strong><span>${sub}</span></span><span class="route-tag${carOnly?' car-only':''}">${tag}</span>`;}
  $('departNote').textContent=gate.open?'直接'+(driving?'開':'騎')+'出大門即上路前往燕巢校區 · 掉頭即留在校內':(driving?vcar.spec.label:'機車')+' · 要前往燕巢校區嗎？選擇路線後大門開啟';
 }
 function openGate(route){const veh=gateVehicle();if(!veh||!routeAllows(route,veh))return;gate.open=true;gate.route=route;showToast('大門已開啟：'+(driving?'開':'騎')+'出大門即經'+ROUTES[route].short+'前往燕巢校區',2600);updateGate();}
 $('departButton').onclick=()=>openGate('highway');
 $('departSurfaceButton').onclick=()=>openGate('surface');
 $('departN10Button').onclick=()=>openGate('surface-n10');
 addEventListener('pagehide',()=>{if(vcar)saveCar();});

 function toggleRide(){if(driving){exitCar();return;}if(aerial)return;if(!riding&&(world.blocked(player.position.x,player.position.z,.8,player.position.y,true)||player.position.y>.5)){showInfo('請先移至地面寬闊空地再騎車');return;}riding=!riding;avatar.setRiding(riding);scooter.visible=riding;if(riding&&view.first)setFirstPerson(false);stop();$('ride').textContent=riding?'🚶 下車步行':'🛵 騎機車';$('ride').setAttribute('aria-pressed',String(riding));}
 $('ride').onclick=toggleRide;

 // Room Search + Guiding Beacon (shared with Yanchao!)
 const roomIndex=buildRoomIndex(hepingAdapter,hepingTerrain);
 const roomDialog=$('roomDialog'),roomQuery=$('roomQuery'),roomList=$('roomList'),roomCount=$('roomCount');
 let guideTarget=null;
 const beacon=new THREE.Group();beacon.visible=false;
 const beam=new THREE.Mesh(new THREE.CylinderGeometry(.35,.35,4.2,16,1,true),new THREE.MeshBasicMaterial({color:0xf3cf7a,transparent:true,opacity:.35,side:THREE.DoubleSide,depthWrite:false}));beam.position.y=2.1;
 const ringMesh=new THREE.Mesh(new THREE.RingGeometry(.45,.7,24),new THREE.MeshBasicMaterial({color:0xf3cf7a,side:THREE.DoubleSide}));ringMesh.rotation.x=-Math.PI/2;ringMesh.position.y=.08;
 beacon.add(beam,ringMesh);scene.add(beacon);
 function setGuide(entry){
  guideTarget=entry;beacon.visible=!!entry;$('guide').hidden=!entry;
  if(entry){const lbl=[entry.building,entry.floor,entry.title].filter(Boolean).join(' ');beacon.position.set(entry.x,entry.floorY,entry.z);showToast(`開始導引：${lbl}`);}
 }
 $('guideClear').onclick=()=>setGuide(null);
 mountStampBook({campusLabel:'和平校區',trigger:$('progress'),getPlaces:()=>data.buildings.map(b=>{const cx=b.ring.reduce((s,p)=>s+p[0],0)/b.ring.length,cz=b.ring.reduce((s,p)=>s+p[1],0)/b.ring.length;return{key:b.id,name:b.name,desc:hasInterior.has(String(b.osm??b.id))?'可步行進入室內探索':'校園建築地標',x:cx,z:cz};}),getVisited:()=>visits,onGuide:p=>setGuide({building:p.name,floor:'',title:'',x:p.x,z:p.z,floorY:0})});
 function goToRoom(entry){
  const spot=roomSpot(entry);
  if(spot){if(riding)toggleRide();placePlayer(spot.x,spot.y,spot.z,`已前往 ${entry.building} ${entry.floor} ${entry.title}`);setGuide(null);}
  else{setGuide(entry);}
 }
 function shareURL(fragment){return location.origin+location.pathname+location.search+'#c=heping&'+fragment;}
 async function copyLink(url,what){
  try{await navigator.clipboard.writeText(url);showToast('已複製'+what+'連結');}
  catch{window.prompt('複製這個連結：',url);}
 }
 function renderRooms(){
  const hits=searchRooms(roomIndex,roomQuery.value,{near:player.position});
  roomCount.textContent=`共 ${hits.length} 筆空間（行政／圖書館／教育）· 同分依距離排序`;roomList.innerHTML='';
  for(const e of hits.slice(0,40)){
   const d=Math.round(Math.hypot(e.x-player.position.x,e.z-player.position.z));
   const row=document.createElement('div');row.className='room-row';
   row.innerHTML=`<div class="room-meta"><strong>${e.title}<span class="room-dist">約 ${d} m</span></strong><small>${e.building} · ${e.floor}</small></div><div class="room-actions"><button type="button" data-a="go">傳送</button><button type="button" data-a="guide">導引</button><button type="button" data-a="link">連結</button></div>`;
   row.querySelector('[data-a=go]').onclick=()=>{roomDialog.close();goToRoom(e);};
   row.querySelector('[data-a=guide]').onclick=()=>{roomDialog.close();setGuide(e);};
   row.querySelector('[data-a=link]').onclick=()=>copyLink(shareURL('room='+encodeURIComponent(e.id)),`${e.title} 的`);
   roomList.append(row);
  }
 }
 mountRoomChips({input:roomQuery,chips:['行政','圖書館','教育','會議室',{label:'🚻 廁所',query:'廁所'}],onChange:renderRooms});
 function openRoomSearch(){if(!active)return;stop();renderRooms();roomDialog.showModal();roomQuery.focus();}
 $('roomSearchOpen').onclick=openRoomSearch;$('roomClose').onclick=()=>roomDialog.close();roomQuery.oninput=renderRooms;
 $('shareLink').onclick=()=>{if(!active)return;const p=player.position;copyLink(shareURL(`at=${p.x.toFixed(1)},${p.y.toFixed(2)},${p.z.toFixed(1)},${yaw.toFixed(2)}`),'目前位置的');};

 function applyLinkTarget(){
  const h=new URLSearchParams(location.hash.slice(1));if(!h.has('at')&&!h.has('room'))return;
  if(h.get('c')&&h.get('c')!=='heping'){showToast('這個連結屬於其他校區');return;}
  const id=h.get('room');
  if(id){const entry=findRoom(roomIndex,id);if(entry)goToRoom(entry);else showToast('連結中的空間已不存在');return;}
  const [x,y,z,w]=h.get('at').split(',').map(Number);
  if(![x,y,z].every(Number.isFinite))return;
  const sup=world.supportAt(x,z,y);
  placePlayer(x,sup!==null?sup:0,z,'已前往分享的位置',Number.isFinite(w)?w:yaw);
 }
 addEventListener('hashchange',()=>{if(active)applyLinkTarget();});

 setLoadProgress(100,'載入完成');
 $('play').disabled=false;$('play').textContent='開始探索';$('play').onclick=()=>{active=true;$('start').hidden=true;audio.start();stop();applyLinkTarget();};
 // Arriving from the drive: the car comes in through the gate where it left the road; otherwise
 // a car parked here earlier in this session is still where it was left.
 const arrival=(()=>{const a=readFresh(CAMPUS_ARRIVAL);return a&&a.campus==='heping'?a:null;})();
 if(arrival){
  sessionStorage.removeItem(CAMPUS_ARRIVAL);active=true;$('start').hidden=true;stop();
  const resumeAudio=()=>{audio.start();};addEventListener('pointerdown',resumeAudio,{once:true});addEventListener('keydown',resumeAudio,{once:true});
  const sum=formatTripSummary(arrival.trip);
  if(arrival.passenger){const drop=shuttleStop.alighting;player.position.set(drop.x,0,drop.z);orbit.set(drop.x,0,drop.z);yaw=drop.heading;player.rotation.y=yaw;makeCar(SCHOOL_BUS.id,SCHOOL_BUS.colors[0],-113.1,-15.45,1.92);showToast('🚌 校車已抵達和平校區（校門圓環右半邊下車）'+(sum?' · '+sum:''),sum?5500:3000);}
  else if(arrival.vehicle==='scooter'){const [x,z]=arrival.pos;player.position.set(x,0,z);orbit.set(x,0,z);if(!riding)toggleRide();yaw=arrival.heading;player.rotation.y=yaw;speed=Math.min(10,Math.max(0,arrival.speed||0));showToast('已騎入和平校區'+(sum?' · '+sum:''),sum?5200:2600);}
  else if(makeCar(arrival.vehicle,arrival.color,arrival.pos[0],arrival.pos[1],arrival.heading)){enterCar();carMotion.speed=Math.min(vcar.spec.topSpeed,Math.max(0,arrival.speed||0));saveCar();showToast('已駛入和平校區：'+vcar.spec.label+(sum?' · '+sum:''),sum?5200:2600);}
 }else{
  let pk=null;try{pk=JSON.parse(sessionStorage.getItem(PARK_KEY)||'null');}catch{}
  if(pk)makeCar(pk.vehicle,pk.color,pk.x,pk.z,pk.yaw);
  else makeCar(SCHOOL_BUS.id,SCHOOL_BUS.colors[0],-113.1,-15.45,1.92);
 }
 window.hepingDrive={get car(){return vcar;},get driving(){return driving;},gate,enterCar,exitCar,carMotion,openGate:(route='surface-n10')=>openGate(route),get riding(){return riding;},toggleRide,get speed(){return speed;},set speed(v){speed=v;},get yaw(){return yaw;},set yaw(v){yaw=v;player.rotation.y=v;},player};

 // Map dialog
 const mapDialog=$('mapDialog');function openMap(){stop();drawMaps();mapDialog.showModal();}$('mapOpen').onclick=openMap;$('mapClose').onclick=()=>mapDialog.close();mapDialog.addEventListener('close',stop);
 $('mapTravel').onclick=()=>{if(selected){travel(selected);mapDialog.close();}};
 for(const b of data.buildings){const button=document.createElement('button');button.type='button';button.textContent=b.name;button.dataset.place=b.id;button.setAttribute('aria-pressed','false');button.onclick=()=>select(b.id);$('buildingList').append(button);}
 function select(id){selected=id;const b=data.buildings.find(b=>b.id===id);$('selection').textContent=`${b.name} · ${visits.has(id)?'已探索':'未探索'}${hasInterior.has(String(b.osm??b.id))?'（可進入室內）':'（外部量體）'}`;$('mapTravel').disabled=false;for(const button of $('buildingList').children)button.setAttribute('aria-pressed',String(button.dataset.place===id));drawMaps();}
 const xs=data.boundary.map(p=>p[0]),zs=data.boundary.map(p=>p[1]);const west=Math.min(...xs)-15,east=Math.max(...xs)+15,north=Math.min(...zs)-15,south=Math.max(...zs)+15;
 function drawMap(canvas){const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,scale=Math.min(w/(east-west),h/(south-north)),ox=(w-(east-west)*scale)/2,oy=(h-(south-north)*scale)/2;
  const point=([x,z])=>[ox+(x-west)*scale,oy+(z-north)*scale];
  function poly(ring,color){ctx.beginPath();ring.forEach((p,i)=>{const [x,y]=point(p);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();ctx.fillStyle=color;ctx.fill();}
  ctx.fillStyle='#b6c7a9';ctx.fillRect(0,0,w,h);for(const t of data.campusTriangles)poly(t,'#95b684');for(const t of data.road)poly(t,'#727a79');for(const t of data.paths)poly(t,'#e1dccc');for(const t of data.track)poly(t,'#b36a56');for(const c of data.courts)poly(c.ring,c.sport==='swimming'?'#4cabc4':'#b58169');
  for(const b of data.buildings){poly(b.ring,b.id===selected?'#f4c75d':visits.has(b.id)?'#297760':hasInterior.has(String(b.osm??b.id))?'#3b738f':'#31596f');if(w>300&&!b.minor){const px=b.ring.reduce((s,p)=>s+p[0],0)/b.ring.length,pz=b.ring.reduce((s,p)=>s+p[1],0)/b.ring.length,[x,y]=point([px,pz]);ctx.font='12px sans-serif';ctx.textAlign='center';ctx.fillStyle='#102a38';ctx.fillText(b.name,x,y);}}
  const target=aerial?orbit:player.position,[x,y]=point([target.x,target.z]);ctx.save();ctx.translate(x,y);ctx.rotate(-yaw);ctx.fillStyle='#ffdf68';ctx.strokeStyle='#253d43';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(6,6);ctx.lineTo(-6,6);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();ctx.fillStyle='#193941';ctx.font=`bold ${w>300?18:13}px sans-serif`;ctx.textAlign='left';ctx.fillText('N ↑',8,20);
  canvas.mapPoint=point;
 }
 function drawMaps(){drawMap($('map'));if(mapDialog.open)drawMap($('largeMap'));}
 $('largeMap').onclick=event=>{const canvas=$('largeMap'),rect=canvas.getBoundingClientRect();
  const s=Math.min(rect.width/canvas.width,rect.height/canvas.height),left=rect.left+(rect.width-canvas.width*s)/2,top=rect.top+(rect.height-canvas.height*s)/2;
  const px=(event.clientX-left)/s,py=(event.clientY-top)/s;const candidates=data.buildings.map(b=>{const points=b.ring.map(canvas.mapPoint),x=points.reduce((a,p)=>a+p[0],0)/points.length,y=points.reduce((a,p)=>a+p[1],0)/points.length;return{id:b.id,d:Math.hypot(x-px,y-py)};}).sort((a,b)=>a.d-b.d);if(candidates[0]?.d<55)select(candidates[0].id);
 };

 // Photo mode (shared with Yanchao)
 const photoPlace=(x,z)=>{let best=null;for(const b of data.buildings){const d=ringDistance(x,z,b.ring);if(d<45&&(!best||d<best.d))best={d,name:b.name};}return best?best.name:'和平校區';};
 const photoMode=createPhotoMode({THREE,campusLabel:'NKNU 和平校園模擬器',filePrefix:'nknu-heping',root:$('photoUI'),canvas:renderer.domElement,camera,heightAt:(x,z)=>world.supportAt(x,z,player.position.y)??0,getPlayer:()=>player.position,getView:()=>({yaw,pitch}),setView:v=>{yaw=v.yaw;pitch=v.pitch;},dayNight,weather,placeName:photoPlace,touch:()=>matchMedia('(pointer:coarse)').matches,
  onEnter:()=>{stop();document.body.classList.remove('hud-open');document.body.classList.add('photo-mode');},
  onExit:()=>{document.body.classList.remove('photo-mode');avatar.group.visible=!firstPerson()&&!driving;stop();refreshTimeUI();showToast('已返回遊戲',1600);}});
 function startPhoto(){if(!active||photoMode.active)return false;if(aerial)setAerial(false);return photoMode.enter();}
 if($('photoOpen'))$('photoOpen').onclick=()=>startPhoto();

 // Keyboard & pointer controls
 addEventListener('keydown',event=>{
  if(photoMode.active){if(photoMode.keydown(event))event.stopImmediatePropagation();return;}
  if(['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName))return;
  if(event.code==='Escape'||roomDialog.open)return;
  if(!active)return;
  if(event.code==='KeyP'&&!event.repeat&&!mapDialog.open&&!window.campusDeveloper?.isOpen()){event.preventDefault();startPhoto();return;}
  if(event.code==='KeyF'&&!event.repeat&&!mapDialog.open&&!window.campusDeveloper?.isOpen()){event.preventDefault();openRoomSearch();return;}
  if(event.code==='KeyM'&&!event.repeat){event.preventDefault();mapDialog.open?mapDialog.close():openMap();return;}
  if(mapDialog.open)return;
  if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(event.code))event.preventDefault();
  if(event.repeat)return;
  if(event.code==='KeyR'){toggleRide();return;}
  if(!aerial&&lifts.key(event))return;
  if(event.code==='KeyE'){interact();return;}
  if(event.code==='KeyV'){toggleView();return;}
  if(event.code==='KeyT'){toggleRoof();return;}
  if(event.code==='KeyC'&&!event.repeat&&active&&!aerial){setFollowView(!view.follow);return;}
  if(event.code==='Space'){jump();}
  keys.add(event.code);
 });
 function nearCar(){return vcar&&!driving&&!riding&&Math.hypot(player.position.x-vcar.x,player.position.z-vcar.z)<4;}
 function interact(){if(!active||aerial||mapDialog.open)return;if(lifts.act())return;if(!gateVehicle()&&nearShuttleReader()){stop();shuttleUI.open();return;}if(driving)exitCar();else if(nearCar())enterCar();}
 function jump(){if(!active||aerial||air||driving||mapDialog.open||roomDialog.open||lifts.near()?.inside)return;air=true;vy=riding?5.5:6.2;}
 addEventListener('keyup',event=>{photoMode.keyup(event);keys.delete(event.code);});addEventListener('blur',stop);document.addEventListener('visibilitychange',stop);
 let drag=null;renderer.domElement.addEventListener('pointerdown',event=>{if(!active||photoMode.active||mapDialog.open||roomDialog.open)return;drag={id:event.pointerId,x:event.clientX,y:event.clientY};renderer.domElement.setPointerCapture(event.pointerId);});
 renderer.domElement.addEventListener('pointermove',event=>{if(!drag||drag.id!==event.pointerId)return;yaw-=(event.clientX-drag.x)*.005;lastLookAt=performance.now();pitch=THREE.MathUtils.clamp(pitch+(event.clientY-drag.y)*.004,aerial?.15:firstPerson()?-.85:-.15,aerial?1.45:1.1);drag.x=event.clientX;drag.y=event.clientY;});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(name,()=>drag=null);
 let joystickPointer=null;const joystick=$('joystick');
 function updateStick(event){const r=joystick.getBoundingClientRect(),dx=(event.clientX-r.left-r.width/2)/(r.width*.35),dy=(event.clientY-r.top-r.height/2)/(r.height*.35),length=Math.max(1,Math.hypot(dx,dy));stick.x=dx/length;stick.y=-dy/length;$('knob').style.transform=`translate(${stick.x*r.width*.28}px,${-stick.y*r.height*.28}px)`;}
 joystick.onpointerdown=event=>{if(!active||mapDialog.open)return;joystickPointer=event.pointerId;joystick.setPointerCapture(event.pointerId);updateStick(event);};joystick.onpointermove=event=>{if(event.pointerId===joystickPointer)updateStick(event);};for(const name of ['pointerup','pointercancel','lostpointercapture'])joystick.addEventListener(name,()=>{joystickPointer=null;stick.x=stick.y=0;$('knob').style.transform='';});
 const fitView=()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);};addEventListener('resize',fitView);fitView();   // also when turned or resized while loading

 const ray=new THREE.Raycaster(),target=new THREE.Vector3(),cameraTarget=new THREE.Vector3();
 function animate(now){requestAnimationFrame(animate);const dt=Math.max(0,Math.min((now-previous)/1000,.05));previous=now;if(contextGuard.lost())return;
  let walkSpeed=0;
  if(photoMode.active){
   photoMode.update(dt,{x:stick.x,z:-stick.y});
   avatar.group.visible=photoMode.state.showAvatar&&!driving;
   scooter.visible=riding&&photoMode.state.showAvatar;
   if(carCockpit)carCockpit.group.visible=false;
   if(vcar)vcar.mesh.visible=true;
   photoMode.apply(camera);
   dayNight.update(camera.position,0);
   weather.update(dt,camera.position,{indoor:false,daylight:dayNight.state.daylight});
   quality.tick(now);renderer.render(scene,camera);photoMode.capture(renderer.domElement);perfStats();
   return;
  }
  if(active&&!mapDialog.open&&!roomDialog.open&&!window.campusDeveloper?.isOpen()&&!document.hidden){
   let forward=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+stick.y,side=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0)+stick.x;
   const turnKeys=(keys.has('ArrowLeft')?1:0)-(keys.has('ArrowRight')?1:0),tank=view.follow&&!firstPerson()&&!aerial&&!riding&&!driving;
   if(!driving&&turnKeys&&!tank){yaw+=turnKeys*dt*1.6;lastLookAt=now;}
   if(aerial){
    const length=Math.max(1,Math.hypot(forward,side)),v=40;forward/=length;side/=length;
    const dx=(-Math.sin(yaw)*forward+Math.cos(yaw)*side)*v*dt,dz=(-Math.cos(yaw)*forward-Math.sin(yaw)*side)*v*dt;
    orbit.x=THREE.MathUtils.clamp(orbit.x+dx,west,east);orbit.z=THREE.MathUtils.clamp(orbit.z+dz,north,south);
    if(keys.has('KeyQ')||keys.has('KeyE'))setAerialHeight(aerialHeight+((keys.has('KeyE')?1:0)-(keys.has('KeyQ')?1:0))*35*dt);
    updateFloorCutOffer();speed=0;
   }else if(driving){
    const wheelMode=useCampusWheel();
    const keySteer=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
    let carThrottle=THREE.MathUtils.clamp(forward,-1,1),carSteer=THREE.MathUtils.clamp(side+(keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0),-1,1);
    if(wheelMode){
     const sw=steeringWheel.step(dt,keySteer);
     carSteer=sw.steer;
     carThrottle=THREE.MathUtils.clamp((keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+sw.throttle,-1,1);
    }
    const prevHeading=carMotion.heading;
    stepCar(dt,carThrottle,carSteer);speed=carMotion.speed;
    if(firstPerson())yaw+=carMotion.heading-prevHeading;
   }else if(riding){
    speed=THREE.MathUtils.clamp(speed+forward*dt*5,-3,10);if(Math.abs(forward)<.05)speed*=Math.exp(-dt*2);player.rotation.y-=side*dt*1.4*Math.min(1,Math.abs(speed)/2);
    const h=player.rotation.y,dx=-Math.sin(h)*speed*dt,dz=-Math.cos(h)*speed*dt;
    if(!world.move(player.position,dx,dz,.8,true)){
     // A scooter stops at the steps or doors of a walkable building; say why instead of just standing still (user 2026-12-31).
     if(forward>.05&&time<=0&&enterableNear())showInfo('機車不能騎進大樓 · '+(matchMedia('(pointer:coarse)').matches?'點「下車步行」':'按 R 下車')+'後走進去');
     speed=0;
    }
    if(air){vy-=18*dt;player.position.y+=vy*dt;const floor=world.supportAt(player.position.x,player.position.z,player.position.y)??0;if(player.position.y<=floor){player.position.y=floor;vy=0;air=false;}}
   }else{
    const length=Math.max(1,Math.hypot(forward,side)),v=keys.has('ShiftLeft')||keys.has('ShiftRight')||runToggle?8:4.2;
    forward/=length;side/=length;
    let dx,dz;
    if(tank){player.rotation.y-=THREE.MathUtils.clamp(side-turnKeys,-1,1)*2.4*dt;const h=player.rotation.y,f=forward*(forward<0?.6:1);dx=-Math.sin(h)*f*v*dt;dz=-Math.cos(h)*f*v*dt;}
    else{dx=(-Math.sin(yaw)*forward+Math.cos(yaw)*side)*v*dt;dz=(-Math.cos(yaw)*forward-Math.sin(yaw)*side)*v*dt;}
    if(Math.hypot(dx,dz)>1e-5&&world.move(player.position,dx,dz,.3,false))walkSpeed=v*Math.min(1,Math.hypot(forward,side));
    if(air){
     vy-=18*dt;player.position.y+=vy*dt;
     const floor=world.supportAt(player.position.x,player.position.z,player.position.y)??0;
     if(player.position.y<=floor){player.position.y=floor;vy=0;air=false;}
    }
    if(firstPerson())player.rotation.y=yaw;else if(!tank&&Math.hypot(dx,dz)>1e-5)player.rotation.y=Math.atan2(-dx,-dz);
    speed=0;avatar.update?.(dt,walkSpeed);
   }
   const lifted=lifts.update(dt,player.position,!aerial&&!riding&&!driving);if(lifted){player.position.y+=lifted;air=false;vy=0;}
   updateIndoorView();updateGate();
   actionPad.setMode(aerial?'aerial':driving?'drive':riding?'ride':'walk');actionPad.setRoof(!aerial&&driving&&!!vcar.mesh.userData.setRoof,!!vcar&&vcar.mesh.userData.zx?.roofOn===false);actionPad.setSpeed((driving?carMotion.speed:speed)*3.6);const lift=aerial?null:lifts.near();actionPad.setAction(lift?(lift.inside?'開門':'電梯'):!gateVehicle()&&nearShuttleReader()?'刷卡搭車':nearCar()?'上車':null);
   steeringWheel.setVisible(!aerial&&driving&&useCampusWheel());
   if(!aerial){
    const near=data.buildings.find(b=>ringDistance(player.position.x,player.position.z,b.ring)<12);
    if(near&&!visits.has(near.id)){visits.add(near.id);try{localStorage.setItem('nknu-heping-visited-v1',JSON.stringify([...visits]));}catch{}updateProgress();discoveryBanner.show({name:near.name,count:visits.size,total:data.buildings.length,detail:hasInterior.has(String(near.osm??near.id))?'可步行進入室內':'校園地標'});}
    const carNear=vcar&&!driving&&Math.hypot(player.position.x-vcar.x,player.position.z-vcar.z)<4;
    const shuttleNear=!gateVehicle()&&nearShuttleReader();
    if(time<=0&&lift)$('info').textContent=lifts.moving()?`${lift.car.bank} · 前往 ${lifts.lifts.labels[lift.car.queue[0]]}`:lift.inside?`${lift.car.bank} · 選樓層`:`${lift.car.bank} · ${matchMedia('(pointer:coarse)').matches?'點右下角亮起的按鈕':'按 E'} 叫電梯`;
    else if(time<=0&&driving)$('info').textContent=`駕駛中：${vcar.spec.label} · V 切換車內視角 · E 或 R 下車`;
    else if(time<=0&&carNear)$('info').textContent=`${vcar.spec.label} · 按 E 上車`;
    else if(time<=0)$('info').textContent=near?`${near.name} · ${hasInterior.has(String(near.osm??near.id))?(riding?'下車後可步行進入室內':'可步行進入室內'):'外部量體'}`:'靠近建築查看名稱';
    if(time<=0&&lift&&lift.inside)interactPrompt.set(null);
    else if(time<=0&&lift)interactPrompt.set({title:`🛗 搭乘 ${lift.car.bank}`,sub:'呼叫電梯'});
    else if(time<=0&&shuttleNear)interactPrompt.set({title:'🚌 刷卡搭乘校車',sub:'前往燕巢校區 · 開啟班次時刻表'});
    else if(time<=0&&carNear)interactPrompt.set({title:`🚗 上車駕駛 · ${vcar.spec.label}`,sub:'上車後可按 V 切換車內視角'});
    else interactPrompt.set(null);
   }else{interactPrompt.set(null);}
   time-=dt;
  }

  // Guiding HUD update
  if(guideTarget){
   const dx=guideTarget.x-player.position.x,dz=guideTarget.z-player.position.z,dist=Math.hypot(dx,dz),df=Math.round((guideTarget.floorY-player.position.y)/3.6);
   if(dist<2.5&&df===0){showToast(`已抵達 ${guideTarget.building} ${guideTarget.floor} ${guideTarget.title}`);setGuide(null);}
   else{
    const rel=Math.atan2(-dx,-dz)-yaw;$('guideArrow').style.transform=`rotate(${-rel}rad)`;
    $('guideText').textContent=`${guideTarget.building} ${guideTarget.floor} ${guideTarget.title} · ${Math.round(dist)} m${df>0?`（上 ${df} 層）`:df<0?`（下 ${-df} 層）`:''}`;
   }
  }

  // Camera
  const inCarCockpit=driving&&firstPerson();
  if(active&&inCarCockpit&&!drag&&now-lastLookAt>900){yaw=easeAngle(yaw,carMotion.heading,dt,4);pitch+=(-pitch)*Math.min(1,dt*4);}
  if(active&&view.follow&&!firstPerson()&&!aerial&&!drag&&now-lastLookAt>600){
   const followRate=driving?THREE.MathUtils.lerp(3.5,7.5,Math.min(1,Math.abs(carMotion.speed)/22)):3;
   yaw=easeAngle(yaw,driving?carMotion.heading:player.rotation.y,dt,followRate);
  }
  viewControls.setPersonLocked(aerial||riding);
  avatar.group.visible=!firstPerson()&&!driving;scooter.visible=riding&&!firstPerson();
  if(vcar)vcar.mesh.visible=!inCarCockpit||!!vcar.spec.ownCockpit;
  if(aerial){
   if(carCockpit)carCockpit.group.visible=false;
   target.set(orbit.x,0,orbit.z);
   const distance=aerialHeight/Math.tan(pitch);   // dragging up and down tilts the view, as on the Yanchao page
   cameraTarget.set(orbit.x+Math.sin(yaw)*distance,aerialHeight,orbit.z+Math.cos(yaw)*distance);
   camera.position.copy(cameraTarget);camera.lookAt(target);
  }else if(inCarCockpit){
   const sp=vcar.spec,eyeH=sp.bus?2.15:sp.id==='super-truck'?1.48:(sp.limited||sp.style==='sports'||sp.style==='supercar')?1.16:1.32;
   if(sp.eye){vcar.mesh.updateMatrixWorld(true);camera.position.copy(vcar.mesh.localToWorld(new THREE.Vector3(...sp.eye)));}   // the driver's seat of a car with its own cabin
   else camera.position.set(player.position.x,player.position.y+eyeH,player.position.z);
   const {x:eyeX,y:eyeY,z:eyeZ}=camera.position;
   camera.lookAt(eyeX-Math.sin(yaw)*Math.cos(pitch),eyeY-Math.sin(pitch),eyeZ-Math.cos(yaw)*Math.cos(pitch));
   if(carCockpit){
    carCockpit.group.visible=true;
    carCockpit.group.position.copy(camera.position);
    carCockpit.group.rotation.order='YXZ';
    carCockpit.group.rotation.set(0,carMotion.heading,0);
    const gear=carMotion.speed<-.1?'R':Math.abs(carMotion.speed)<.05?'P':'D';
    carCockpit.update({steer:vcar.steer,kmh:Math.abs(carMotion.speed)*3.6,limit:0,autopilot:false,gear,roadName:'和平校區',rain:false,night:dayNight.state.daylight<.45,...(sp.eye?{laneKeep:false,clock:formatHour(dayNight.hour())}:{}),dt});
   }
  }else if(firstPerson()){
   if(carCockpit)carCockpit.group.visible=false;
   const eyeY=player.position.y+1.6;
   camera.position.set(player.position.x,eyeY,player.position.z);
   camera.lookAt(player.position.x-Math.sin(yaw)*Math.cos(pitch),eyeY-Math.sin(pitch),player.position.z-Math.cos(yaw)*Math.cos(pitch));
  }else{
   if(carCockpit)carCockpit.group.visible=false;
   target.set(player.position.x,player.position.y+1.6,player.position.z);
   const distance=driving?10.5:riding?8:5;
   cameraTarget.set(target.x+Math.sin(yaw)*distance*Math.cos(pitch),target.y+2+Math.sin(pitch)*distance,target.z+Math.cos(yaw)*distance*Math.cos(pitch));
   const direction=cameraTarget.clone().sub(target),length=direction.length();ray.set(target,direction.normalize());ray.far=length;
   const hit=ray.intersectObjects(obstacles,false)[0];if(hit)cameraTarget.copy(target).addScaledVector(direction,Math.max(.5,hit.distance-.3));
   camera.position.copy(cameraTarget);camera.lookAt(target);
  }

  const viewCenter=aerial?orbit:player.position;
  dayNight.update(viewCenter,0);
  for(const v of roomViews){const at=aerial?orbit:camera.position;v.update(at.x,at.y,at.z);}
  weather.update(dt,viewCenter,{indoor:view.indoor,daylight:dayNight.state.daylight});
  if(active)audio.update({dt,daylight:dayNight.state.daylight,indoor:view.indoor,height:aerial?aerialHeight:0,nearWater:null,walkSpeed,ground:view.indoor?'tile':world.groundKind(player.position.x,player.position.z,player.position.y),vehicle:driving?(vcar.spec.ownCockpit?null:'car'):riding?'scooter':null,speed});
  if(vcar?.spec.ownCockpit)tickZx(vcar.mesh,{kmh:driving?carMotion.speed*3.6:0,throttle:driving&&carMotion.throttle||undefined,daylight:dayNight.state.daylight,hour:dayNight.hour(),x:vcar.x,z:vcar.z,heading:vcar.yaw,lines:zxLines,roadName:'和平校區',firstPerson:inCarCockpit,silent:!driving||aerial},dt,audio);
  if(dayNight.state.mode==='real'&&now>clockAt){clockAt=now+15000;$('timeNow').textContent='目前校園時間 '+formatHour(dayNight.hour())+'（依你的裝置時鐘）';}
  $('speed').textContent=aerial?`飛行 ${Math.round(aerialHeight)} m`:driving||riding?`${Math.abs(speed*3.6).toFixed(0)} km/h`:firstPerson()?'第一人稱':'步行';
  // Aerial depth precision (see index.html): move the near plane out only once the camera is clear of the tallest roofs (~40 m on the shared flat baseline).
  {const wantNear=THREE.MathUtils.clamp((camera.position.y-45)*.1,.1,8);if(Math.abs(camera.near-wantNear)>.02){camera.near=wantNear;camera.updateProjectionMatrix();}}
  coordinates.update(now);drawMaps();if(inCarCockpit&&carCockpit?.own)carCockpit.renderMirrors(renderer,scene,{enabled:renderer.getPixelRatio()>.76});quality.tick(now);/* before render: a new resolution clears the canvas */renderer.render(scene,camera);perfStats();
  campusLife.update(now,dayNight.hour(),player.position);storyEvents.update(now);
 }
 // 2026-12-17 校園事件卡（和平）：從燕巢抵達時可出現 YC_12；空中觀察與對話框開啟時暫停。
 // 2026-12-18 動物與固定站點 NPC（campus-life.js）：文學大樓旁松鼠與鴿子、教育大樓前教程生、活動中心社團攤位、校門外送員、愛閱館奶蛙立牌。
 const campusLife=(()=>{
  const used=[],at=name=>data.places.find(p=>p.name===name)?.position;
  // People and the standee stand on paved walkways (tile); animals on grass or paving; never on a road.
  // Never on the running track or a sports court (2026-12-21: the club booth had landed on a court next to 活動中心).
  const courts=data.courts.map(c=>({ring:c.ring,inside:prepareRingContains(c.ring)}));
  const sport=(x,z)=>data.track.some(t=>triangleContains(x,z,t))||courts.some(c=>c.inside(x,z)||ringDistance(x,z,c.ring)<1.5);
  const free=kinds=>(x,z)=>!world.blocked(x,z,1.6)&&kinds.includes(world.groundKind(x,z))&&!sport(x,z)&&used.every(u=>Math.hypot(x-u[0],z-u[1])>4);
  const pick=(name,opts={},kinds=['tile'])=>{const c=at(name);if(!c)return null;const p=findFreeSpot(c[0],c[1],free(kinds),{min:8,max:40,...opts})||findFreeSpot(c[0],c[1],free(['tile','soft']),{min:8,max:40,...opts});if(p)used.push(p);return p;};
  // away/toward: headings for avatars (front = -z); the standee's printed face is +z, hence +π for it.
  const away=(p,name)=>{const c=at(name);return Math.atan2(-(p[0]-c[0]),-(p[1]-c[1]));},toward=(p,name)=>away(p,name)+Math.PI;
  const squirrel=pick('文學大樓',{},['soft']),pigeons=pick('文學大樓',{prefer:Math.PI},['tile','soft']),trainee=pick('教育大樓'),booth=pick('活動中心'),aiyue=pick('愛閱館'),activity=pick('活動中心',{prefer:Math.PI});
  const gateSpot=findFreeSpot(-128,-8,free(['tile','soft']),{min:1,max:14});if(gateSpot)used.push(gateSpot);
  // 2026-12-21 人群：發傳單（活動中心社團攤位旁）、早上校車排隊（和平圓環刷卡機）、通勤與午餐人潮（大門⇄各大樓）。時段與人數是模型近似。
  const flyerSpots=[];if(booth)for(const prefer of [0,Math.PI]){const p=findFreeSpot(booth[0],booth[1],free(['tile']),{min:4.5,max:16,prefer})||findFreeSpot(booth[0],booth[1],free(['tile','soft']),{min:4.5,max:12,prefer});if(p){flyerSpots.push(p);used.push(p);}}
  const stand=(x,z)=>!world.blocked(x,z,.45)&&world.groundKind(x,z)!=='road'&&!sport(x,z);
  const R=HEPING_SHUTTLE_STOP.reader,qHead=[R.x+R.nx*1.1,R.z+R.nz*1.1],qHeading=Math.atan2(R.nx,R.nz);
  const GATE=[-132,-14],door=(name,toward)=>{const b=data.buildings.find(q=>q.name===name);return b?doorToward(b.ring,toward,3,stand):at(name);};
  const trips=(names,other,out)=>names.map(n=>door(n,other)).filter(Boolean).map(d=>out?{from:d,to:other}:{from:other,to:d});
  const B=['教育大樓','行政大樓','文學大樓','圖書館','特教大樓'],dorms=['芝心樓','涵泳樓','蘭苑'];
  const kindCost={tile:1,soft:2.2,road:6};
  const crowds={cacheId:'heping',max:44,
   pathFor:(from,to)=>gridPathSteps(from,to,(x,z)=>world.blocked(x,z,.6)?Infinity:(kindCost[world.groundKind(x,z)]??2.5),{cell:2,margin:50,snap:26}),
   queues:[{name:'shuttleQueue',hours:[7,8.5],heading:qHeading,busEvery:180,slots:queueSlots(qHead,qHeading,18,{isFree:stand})}],
   streams:[
    {name:'morning',hours:[7.3,8.4],perMinute:14,routes:trips(B,GATE,false)},
    {name:'toShuttle',hours:[6.9,8.2],perMinute:9,join:'shuttleQueue',routes:[...trips(dorms,qHead,true),{from:GATE,to:qHead}]},
    {name:'lunch',hours:[12,12.7],perMinute:12,routes:trips(B,GATE,true)},
    {name:'evening',hours:[17,17.8],perMinute:14,routes:trips(B,GATE,true)}]};
  return mountCampusLife(THREE,{scene,campus:'heping',groundAt:()=>0,crowds,onFlyer:t=>showToast('📄 收到一張傳單：'+t,2600),spots:{squirrelHome:squirrel,pigeonHome:pigeons,
   flyers:flyerSpots.map((p,i)=>({at:p,hours:[[12,13.5],[16,21]],free:stand,face:away(p,'活動中心')})),
   trainee:trainee&&{at:trainee,face:toward(trainee,'教育大樓')},booth:booth&&{at:booth,face:away(booth,'活動中心')},
   delivery:gateSpot&&{at:gateSpot,heading:Math.atan2(-.924,.383),hours:[22.5,1]},
   milkFrog:aiyue&&{default:'aiyue',spots:{aiyue:[aiyue[0],aiyue[1],away(aiyue,'愛閱館')+Math.PI],...(activity?{activity:[activity[0],activity[1],away(activity,'活動中心')+Math.PI]}:{})}}}});
 })();
 const storyEvents=mountStoryEvents({campus:'heping',arrivedFrom:arrival?'yanchao':null,getState:()=>({x:player.position.x,z:player.position.z,y:player.position.y,hour:dayNight.hour(),mode:driving?'car':riding?'scooter':'walk',blocked:!active||aerial||mapDialog.open||roomDialog.open||!!window.campusDeveloper?.isOpen?.()}),getAnchor:campusLife.anchor,
  onChoice:(id,i)=>{if(id==='HP_13'&&i===1)campusLife.moveMilkFrog('activity');}});
 drawMaps();requestAnimationFrame(animate);
}
