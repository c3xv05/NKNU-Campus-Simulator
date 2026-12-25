// Blender car models (vehicles/glb-car.js): every regular and limited car (ZX has its own loader) replaces its stand-in, keeps the wheel /
// headlight contract used by driving, and the page has the importmap GLTFLoader needs. Zhili B1 details exist and
// stay inside the B1 storey, and leave the light well open. The seven ordinary cars get their own first-person cabins. No local server needed; renders at a tiny size because software GL is slow.
import {requireBrowser} from './browser-skip.mjs';
import {readFileSync} from 'node:fs';
import {serveRepo} from './serve-repo.mjs';
const {chromium}=await requireBrowser(import.meta.url,'car-models-browser');
const base='http://127.0.0.1:8000/',assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const models=['suv','ev','cross','sedan','gt','coupe','super'],limited=['big-bull','super-truck','benben-gt','baobao-ma','weimeng-long','old-mac','bao-jie','ma-jin','rmp4'];
models.push(...limited);
async function check(name,url,extra){
 const context=await browser.newContext({viewport:{width:200,height:120}});await serveRepo(context,base);
 await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
 if(name==='yanchao'){const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();','window.__cars={garageCars,campus};let previous=performance.now();');await context.route(base,r=>r.fulfill({body:html,contentType:'text/html'}));}
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(base+url,{waitUntil:'domcontentloaded'});
 const got=await page.evaluate(async([ids,limited])=>{
  const THREE=await import('./vendor/three/build/three.module.js'),{buildVehicleMesh}=await import('./vehicles/garage-cars.js'),out={};
  const made=ids.map(id=>[id,buildVehicleMesh(THREE,id,limited.includes(id)?undefined:0x123456)]);
  for(let i=0;i<300&&!made.every(([,b])=>b.mesh.userData.glb);i++)await new Promise(r=>setTimeout(r,100));
  for(const [id,{mesh,spec}] of made){mesh.updateMatrixWorld(true);const u=mesh.userData,lod=mesh.children.find(o=>o.isLOD),size=new THREE.Vector3(),tri=l=>{let n=0;l.object.traverse(o=>{if(o.isMesh)n+=o.geometry.index.count/3;});return n;};
   new THREE.Box3().setFromObject(lod).getSize(size);let paint=null;lod?.traverse(o=>{if(o.name==='car-paint')paint=o.material.color.getHex();});
   out[id]={glb:!!u.glb,wheels:u.spinMeshes.length,front:u.frontPivots.length,head:!!u.headMat?.emissive,r:u.wheelR,near:tri(lod.levels[0]),far:tri(lod.levels[1]),dl:size.z-spec.len,h:size.y-spec.h,nose:Math.max(...u.frontPivots.map(p=>p.position.z)),paint};}
  // The RMP4's driver's view: modelled cabin with a turning wheel, in place of the built-in dashboard.
  const {createCockpit}=await import('./drive-cockpit.js'),spec=made.find(([id])=>id==='rmp4')[1].spec,ck=createCockpit(THREE,spec,spec.paint),ok=await ck.ready,node=ck.group.getObjectByName('RC_steering_wheel');
  const at=steer=>{ck.update({steer,kmh:50,limit:50,gear:'D',roadName:'',night:false,dt:.05,accel:0,lateral:0,rain:false});return node?.quaternion.toArray();},a=at(0),b=at(.3);let n=0;ck.group.traverse(o=>{if(o.isMesh)n+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
  out.cabin={ok,turns:!!a&&a.some((v,i)=>Math.abs(v-b[i])>.05),triangles:n,mirrors:ck.mirrors.length};ck.dispose();
  // first-person cabins (vehicles/cabin/): one per ordinary and per limited car (the RMP4 is above), merged by material, nothing broken
  out.cabins=Object.fromEntries(ids.filter(id=>id!=='rmp4').map(id=>{const c=createCockpit(THREE,made.find(m=>m[0]===id)[1].spec,0x3f5c78);let meshes=0,tris=0,bad=0,own=false;c.update({kmh:40,steer:.2,gear:'D',dt:.05,night:true});
   c.group.traverse(o=>{if(o.name===(limited.includes(id)?'limited-cabin':'everyday-cabin'))own=true;if(!o.isMesh)return;meshes++;const p=o.geometry.attributes.position;tris+=(o.geometry.index||p).count/3;for(const v of p.array)if(!Number.isFinite(v))bad++;});c.dispose();return[id,{meshes,tris,bad,own}];}));
  return out;},[models,limited]);
 assert(got.cabin.ok&&got.cabin.turns&&got.cabin.mirrors===3&&got.cabin.triangles<130000,`${name} RMP4 cabin ${JSON.stringify(got.cabin)}`);
 for(const [id,c] of Object.entries(got.cabins))assert(c.own&&!c.bad&&c.meshes<110&&c.tris<90000,`${name} ${id} cabin ${JSON.stringify(c)}`);
 delete got.cabins;
 for(const id of models){const m=got[id];assert(m.glb&&m.wheels===4&&m.front===2&&m.head&&m.r>.3&&m.r<(id==='super-truck'?.44:.4),`${name} ${id} ${JSON.stringify(m)}`);
  assert(m.nose<0,`${name} ${id}: front wheels must be on -Z`);assert(Math.abs(m.dl)<.2&&Math.abs(m.h)<.2,`${name} ${id} size ${JSON.stringify(m)}`);
  assert(m.near<(id==='rmp4'?72000:38000)&&m.far<9500,`${name} ${id} triangles ${m.near}/${m.far}`);if(!limited.includes(id))assert(m.paint===0x123456,`${name} ${id} not repainted`);}
 if(extra)await extra(page);
 assert(!errors.length,name+' page errors '+errors.join(' | '));await context.close();return got;
}
const [m]=await Promise.all([check('drive','drive.html'),check('heping','heping.html'),check('yanchao','',async page=>{
 await page.waitForFunction('window.__cars',null,{timeout:180000});
 const v=await page.evaluate(async()=>{const THREE=await import('./vendor/three/build/three.module.js'),{garageCars:g,campus}=window.__cars,parked=g.cars.filter(c=>/^car-/.test(c.id));for(let i=0;i<300&&!parked.every(c=>c.mesh.userData.glb);i++)await new Promise(r=>setTimeout(r,100));
  const y=parked[0].y-.08,G=campus.zhiliGarage.group;let lo=1e9,hi=-1e9;const names=[];G.traverse(o=>{if(o.isMesh){names.push(o.name);o.geometry.computeBoundingBox();lo=Math.min(lo,o.geometry.boundingBox.min.y);hi=Math.max(hi,o.geometry.boundingBox.max.y);}});
  // light well: nothing of the garage ceiling, beams or pipes over it, but a ceiling beside it
  const T=campus.planInteriors[444867693].transform,over=(x,z)=>{const at=new THREE.Vector3(T.a*x-T.b*z+T.tx,y+1.6,T.b*x+T.a*z+T.tz);return new THREE.Raycaster(at,new THREE.Vector3(0,1,0),0,4).intersectObjects(G.children,false).length;};
  const well=[[34,41.3],[38.9,43.4],[41.7,44.6],[43.2,45.6]].map(p=>over(...p)),beside=[[31,43],[38,38.5],[46.9,43]].map(p=>over(...p));
  const car=g.spawnLimited('big-bull',parked[0].x,parked[0].y,parked[0].z,parked[0].yaw);for(let i=0;i<100&&!car.mesh.userData.glb;i++)await new Promise(r=>setTimeout(r,100));
  const motion={speed:0,heading:car.yaw};for(let i=0;i<30;i++)g.stepCar(motion,.03,1,1,car,true,false);const u=car.mesh.userData;
  return{well,beside,glb:parked.every(c=>c.mesh.userData.glb),n:parked.length,lo:lo-y,hi:hi-y,names,inside:campus.zhiliGarage.contains(parked[0].x,parked[0].y,parked[0].z),above:campus.zhiliGarage.contains(parked[0].x,parked[0].y+3.6,parked[0].z),speed:motion.speed,spin:u.spinMeshes.map(w=>w.rotation.x),steer:u.frontPivots.map(p=>p.rotation.y),lamp:u.headMat.emissiveIntensity};});
 assert(v.glb&&v.n>=11&&v.names.length===5,JSON.stringify(v));
 assert(v.lo>=-.001&&v.hi<=3.401,`garage details leave the B1 storey ${v.lo} ${v.hi}`);assert(v.inside&&!v.above,'garage zone');assert(v.well.every(n=>n===0)&&v.beside.every(n=>n>0),`light well ${v.well} beside ${v.beside}`);
 assert(v.speed>1&&v.spin.every(a=>Math.abs(a)>.1)&&v.steer.every(a=>Math.abs(a)>.02)&&v.lamp>1,'driving contract '+JSON.stringify(v));})]);
console.log('car models ok',Object.entries(m).filter(([k])=>k!=="cabin").map(([k,v])=>`${k} ${v.near}/${v.far}`).join(', '));
await browser.close();
