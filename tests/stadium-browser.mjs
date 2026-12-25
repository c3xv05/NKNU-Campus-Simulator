// 操場 in the page: loads without errors, the drawn ground equals the walking ground, a walk from the field up the west stand, and
// the retaining wall behind the theatre cannot be walked up. Needs a static server on 127.0.0.1:8000 and THREE_MODULE_PATH
// (three@0.160.1's build). SHOTS=<dir> saves pictures. PHONE=1: landscape phone.
import {requireBrowser} from './browser-skip.mjs';
import {readFileSync} from 'node:fs';
const {chromium}=await requireBrowser(import.meta.url,'stadium-browser');
const base='http://127.0.0.1:8000/',three=process.env.THREE_MODULE_PATH||'/tmp/three.module.js',shots=process.env.SHOTS,phone=!!process.env.PHONE;
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext(phone?{viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1}:{viewport:{width:1100,height:680},deviceScaleFactor:1});
await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',r=>r.fulfill({path:three,contentType:'text/javascript'}));
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
await context.addInitScript(()=>localStorage.setItem('nknu-onboarding-v1','done'));
const hook=`{const draw=renderer.render.bind(renderer);window.__draw=false;renderer.render=(...a)=>{if(window.__draw){draw(...a);window.__draws=(window.__draws??0)+1;}};
 const d=campus.stadium,A=d.frame.angle*Math.PI/180,at=(x,y)=>[d.frame.origin[0]+x*Math.cos(A)+y*Math.sin(A),d.frame.origin[1]-x*Math.sin(A)+y*Math.cos(A)],B=stadium.surface.base;
 const local=(x,z)=>{const X=x-d.frame.origin[0],Z=z-d.frame.origin[1];return[X*Math.cos(A)-Z*Math.sin(A),X*Math.sin(A)+Z*Math.cos(A)];};
 window.__field={s:()=>({p:local(player.position.x,player.position.z),y:player.position.y-B}),
 pose:(p,to)=>{const w=at(...p),t=at(...to);player.position.set(w[0],walkHeight(...w)+.02,w[1]);yaw=Math.atan2(-(t[0]-w[0]),-(t[1]-w[1]));motion.heading=yaw;player.rotation.y=yaw;},
 ground:()=>{const ray=new THREE.Raycaster();let worst=0,n=0;const meshes=stadium.group.children.filter(m=>/^stadium-(?!face|part)/.test(m.name));stadium.group.updateMatrixWorld(true);
  for(let x=-72;x<60;x+=6.3)for(let y=-120;y<112;y+=6.7){const[wx,wz]=at(x,y);if(distanceToRing(wx,wz,d.site.ring)>0)continue;ray.set(new THREE.Vector3(wx,120,wz),new THREE.Vector3(0,-1,0));const h=ray.intersectObjects(meshes,false)[0];if(!h)return'no drawn ground at '+x+','+y;n++;worst=Math.max(worst,Math.abs(h.point.y-walkHeight(wx,wz)));}return{n,worst};}};}let previous=performance.now();`;
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',()=>hook);
await context.route(u=>u.pathname==='/'||u.pathname==='/index.html',r=>r.fulfill({body:html,contentType:'text/html'}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
await page.goto(base+'?time=10');await page.waitForFunction('window.__field',null,{timeout:240000});
await page.getByRole('button',{name:'開始探索',exact:true}).click();await page.addStyleTag({content:'.story-card{display:none!important}'});
const s=()=>page.evaluate('window.__field.s()'),pose=(...a)=>page.evaluate(a=>window.__field.pose(...a),a);
const shot=async n=>{if(shots){await page.evaluate('window.__draws=0;window.__draw=true');await page.waitForFunction('window.__draws>0',null,{timeout:120000});await page.screenshot({path:shots+'/'+(phone?'phone-':'')+n+'.png'});await page.evaluate('window.__draw=false');}};
const g=await page.evaluate('window.__field.ground()');assert(g.n>300&&g.worst<.1,'drawn and walking ground: '+JSON.stringify(g));
const walk=async(test,ms)=>{await page.keyboard.down('KeyW');const end=Date.now()+ms;let v;do{await page.waitForTimeout(150);v=await s();}while(!test(v)&&Date.now()<end);await page.keyboard.up('KeyW');return v;};
await pose([-42,-37.2],[-60,-37.2]);await page.waitForTimeout(400);await shot('west-stand');
let v=await walk(v=>v.y>4.9,30000);assert(v.y>4.9,'up the west stand '+JSON.stringify(v));
await pose([-49,-113],[-44,-118]);await page.waitForTimeout(400);await shot('theatre');v=await walk(()=>false,5000);assert(v.y<4,'the retaining wall is not a way up '+JSON.stringify(v));
await pose([-30,60],[-30,0]);await page.waitForTimeout(400);await shot('field');
assert(!errors.length,errors.join('\n'));console.log('PASS: 操場 in the page',phone?'(landscape phone)':'',JSON.stringify(g));await browser.close();
