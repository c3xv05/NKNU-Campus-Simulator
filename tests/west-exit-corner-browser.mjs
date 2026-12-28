import {requireBrowser} from './browser-skip.mjs';
// Driving by hand, stepped at 60 frames a second (user 2026-12-27): a car going straight on west of 鼎金 is
// led down to 大中一路 (or 大中二路) a little at a time and never reaches the end of 國10 at 左營端; no car is
// held where one strip ends and the next begins; and a car cutting a sharp corner (大中一路 → 民族一路) is
// never held at the corner's pivot. Needs a server on 127.0.0.1:8000.
const {chromium}=await requireBrowser(import.meta.url,'west-exit-corner-browser');
import {readFileSync} from 'node:fs';
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
// drive.js with its clock and its step in the test's hands
let src=readFileSync(new URL('../drive.js',import.meta.url),'utf8');
const patch=(a,b)=>{assert(src.split(a).length===2,'drive.js no longer has: '+a);src=src.replace(a,b);};
patch('const now = () => performance.now();','let simNow = null; const now = () => simNow ?? performance.now();');
patch('window.driveDebug = {','window.sim = { keys, step: dt => { simNow = (simNow ?? performance.now()) + dt * 1000; step(dt); } }; window.driveDebug = {');
patch('function loop(t) {','function loop(t) { if (window.simHold) { requestAnimationFrame(loop); return; }');
const b=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function open(route,vehicle){
  const c=await b.newContext({viewport:{width:480,height:270}});await serveRepo(c,base);const p=await c.newPage();p.errors=[];p.on('pageerror',e=>p.errors.push(e.message));
  await p.route('**/drive.js*',r=>r.fulfill({contentType:'text/javascript',body:src}));
  await p.goto(base+'drive.html');await p.waitForSelector('#startActions a',{timeout:60000});
  await p.evaluate(h=>sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({...h,from:'yanchao',at:Date.now()})),{route,vehicle});
  await p.goto(base+'drive.html?route='+route);await p.waitForFunction('window.driveDebug&&driveDebug.car&&driveDebug.car.spec',null,{timeout:60000});
  await p.evaluate(()=>{
    window.simHold=true;const d=driveDebug,c=d.car;
    window.put=(r,s,u,v)=>{d.setAutopilot(false,true);c.done=false;d.setRoad(r,s,u,1,true);const f=r.frame(s);c.dir=1;c.x=f.x-f.tz*u;c.z=f.z+f.tx*u;c.heading=Math.atan2(-f.tx,-f.tz);c.v=v;c.westTold=null;};
    // held: the wheels turn but the car makes less than 1 m in 2 s
    window.held={at:null,t:0};window.oneStep=(keys={},dt=1/60)=>{d.traffic.length=0;for(const k in sim.keys)sim.keys[k]=false;Object.assign(sim.keys,keys);sim.step(dt);
      if(!held.at||Math.hypot(c.x-held.at[0],c.z-held.at[1])>1){held.at=[c.x,c.z];held.t=0;}else if(c.v>2)held.t+=dt;return held.t>2;};
  });
  return p;
}
async function west(){
  const p=await open('highway','sedan');
  const out=await p.evaluate(()=>{
    const d=driveDebug,c=d.car,res=[],road=id=>d.net.roads.find(r=>r.id==='ix:'+id);
    const cases=[];
    for(const [v,k,mult] of [[8,'',0],[18,'',0],[28,'KeyA',0],[28,'KeyD',0],[55,'KeyA',0],[25,'',5]])cases.push(['625705853-1090437686',40,-3.6,v,k,mult,'340081689-2984391065'],['210397751-313349657',500,0,v,k,mult,'277512777-262678398']);
    for(const [id,s0,u0,v,k,mult,ramp] of cases){
      put(road(id),s0,u0,v);held.at=null;held.t=0;if(mult){d.setAutopilot(true,true);d.setMultiplier(mult);}
      const seen=new Set();let side=0,stuck=false,t=0;
      for(let i=0;i<60*260&&!d.route.full&&!stuck;i++){
        const led=d.route.id==='ix:340081690-2984391065'||d.route.id==='ix:277512778-262678398'||d.route.id==='ix:'+ramp,h=c.heading,x=c.x,z=c.z;
        stuck=oneStep({KeyW:!mult&&c.v<v,...(k&&i%60<20?{[k]:true}:{})});t+=1/60;seen.add(d.route.id.slice(3));
        if(led&&!mult)side=Math.max(side,Math.abs((c.x-x)*Math.cos(h)-(c.z-z)*Math.sin(h)));
      }
      res.push({id,v,k,mult,ramp:seen.has(ramp),end:d.route.id,s:Math.round(c.s),side,stuck,t:Math.round(t)});
    }
    return res;
  });
  for(const r of out){const n=JSON.stringify(r);assert(!r.stuck,'held '+n);assert(r.ramp,'not led onto the ramp '+n);assert(r.end==='surface-n10','not down on 大中一路 '+n);assert(r.side<0.5,'thrown sideways '+n);}
  assert(!p.errors.length,p.errors.join('\n'));await p.context().close();return out.length;
}
// 國1 north of 鼎金 is the edge of the model (user 2026-12-28): no car gets onto it, whichever way it steers.
async function north(){
  const p=await open('highway','sedan');
  const out=await p.evaluate(()=>{
    const d=driveDebug,c=d.car,res=[],road=id=>d.net.roads.find(r=>r.id===id),closed=d.net.roads.filter(r=>r.closed);
    const cases=[];
    for(const v of [10,28,50])for(const k of ['','KeyA','KeyD']){
      for(const u of [-6,-3])cases.push(['highway',16330,u,v,k,16900,1]);              // 國10 westbound → 國1 southbound
      for(const u of [3.4,7.2,10.8])cases.push(['highway-north',5950,u,v,k,6700,1]);    // 國1 northbound → 國10 eastbound
      cases.push(['ix:bp-dazhong-east',20,0,v,k,500,1]);                                // 大中一路 eastbound
    }
    for(const u of [3.4,7.2,14])cases.push(['highway-north',5950,u,25,'auto',6700,1]);
    for(const [id,s0,u0,v,k,to] of cases){
      put(road(id),s0,u0,v);held.at=null;held.t=0;if(k==='auto'){d.setAutopilot(true,true);d.setMultiplier(1);}
      let stuck=false,side=0,at='',bad='',t=0;const seen=[];
      for(let i=0;i<60*130&&!stuck&&!bad&&!(c.s>to&&d.route.id===id);i++){
        const h=c.heading,x=c.x,z=c.z,r0=d.route;stuck=oneStep(k==='auto'?{}:{KeyW:c.v<v,...(k&&i%60<20?{[k]:true}:{})});t+=1/60;
        if(d.route.id!==seen.at(-1))seen.push(d.route.id);
        if(closed.includes(d.route))bad=d.route.id;
        const q=Math.abs((c.x-x)*Math.cos(h)-(c.z-z)*Math.sin(h));if(q>side){side=q;at=d.route.id+'@'+Math.round(c.s);}
        if(seen.length>1&&d.route.full&&d.route.id!==id)break;
      }
      res.push({id,u0,v,k,bad,stuck,side:+side.toFixed(2),at,seen,s:Math.round(c.s),dir:c.dir,t:Math.round(t)});
    }
    return res;
  });
  if(process.env.SHOW)console.log(out.map(r=>JSON.stringify(r)).join('\n'));
  for(const r of out){const n=JSON.stringify(r);assert(!r.bad,'on the closed 國1 '+n);assert(!r.stuck,'held '+n);assert(r.dir>0,'turned round '+n);assert(r.side<1,'thrown sideways '+n);}
  assert(!p.errors.length,p.errors.join('\n'));await p.context().close();return out.length;
}
// Corner: hold the wheel to `side` from s0 until the car faces the way of the road at `to`.
async function corner(route,vehicle,from,to,side,starts,us){
  const p=await open(route,vehicle);
  const out=await p.evaluate(([from,to,side,starts,us])=>{
    const d=driveDebug,c=d.car,R=d.route,g=R.frame(to),goal=Math.atan2(-g.tx,-g.tz),res=[];let n=0;
    for(const v of [5,8,12])for(const u0 of us)for(const s0 of starts){
      put(R,from,u0,v);held.at=null;held.t=0;let phase=0,stuck=false;n++;
      for(let i=0;i<60*(to-from+60)/v&&!stuck;i++){
        if(!phase&&c.s>=s0)phase=1;
        const e=Math.atan2(Math.sin(goal-c.heading),Math.cos(goal-c.heading))*(side==='KeyA'?1:-1);if(phase===1&&e<0.12)phase=2;
        stuck=oneStep({KeyW:c.v<v,[side]:phase===1});if(d.route===R&&c.s>to&&c.dir>0)break;
      }
      if(stuck)res.push([v,u0,s0,d.route.id,Math.round(c.s),+c.u.toFixed(1)]);
    }
    return {n,res};
  },[from,to,side,starts,us]);
  assert(!p.errors.length,p.errors.join('\n'));assert(!out.res.length,`${route} ${vehicle} ${from}: held in the corner ${JSON.stringify(out.res.slice(0,6))}`);
  await p.context().close();return out.n;
}
const steps=(a,b,d)=>Array.from({length:Math.floor((b-a)/d)+1},(_,k)=>a+k*d);
const mz=v=>corner('surface-n10',v,17885,18000,'KeyA',steps(17920,17968,4),[3.4,6.8,10.2]);
const n=await Promise.all([west(),mz('sedan'),mz('scooter'),
  corner('highway','sedan',22230,22320,'KeyD',steps(22250,22286,6),[1.8,5]),corner('highway-north','sedan',2280,2370,'KeyA',steps(2318,2336,3),[3,6.5]),north()]);
await b.close();console.log(`west-exit-corner-browser: ok ${n[0]} drives west of 鼎金, ${n[1]+n[2]} turns at 大中／民族, ${n[3]+n[4]} in the other two sharp corners, ${n[5]} past the closed 國1 north`);
