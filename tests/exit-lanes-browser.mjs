import {requireBrowser} from './browser-skip.mjs';
// Freeway exits as on the orthophoto (user 2026-12-25): 燕巢 (our route leaves in the fourth lane), 高雄交流道
// (the fifth lane of 國1 becomes the ramp) and 仁武 (long deceleration lanes): the autopilot changes into the
// exit lane in time, a car driven by hand ends up on the road of its lane, and so does the traffic.
const {chromium}=await requireBrowser(import.meta.url,'exit-lanes-browser');
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:480,height:300}});
await serveRepo(context,base);
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
async function open(route){
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base+'drive.html');await page.waitForSelector('#startActions a',{timeout:60000});
  await page.evaluate(r=>sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:r,vehicle:'sedan',from:r==='highway-north'?'heping':'yanchao',at:Date.now()})),route);
  await page.goto(base+'drive.html?route='+route);
  await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});
  return {page,errors};
}
const auto=(page,from,end)=>page.evaluate(async([from,end])=>{
  const d=driveDebug,c=d.car,log=[],r0=d.route;d.jumpTo(from);d.setAutopilot(true,true);d.setMultiplier(2);
  const t0=performance.now();
  while(d.route===r0&&c.s<end&&performance.now()-t0<90000){await new Promise(r=>setTimeout(r,50));const f=d.route.frame(c.s);log.push([Math.round(c.s),Math.round(f.lanes),c.lane,+(f.ownB-c.u).toFixed(1),+(c.u-f.ownA).toFixed(1)]);}
  return {log,route:d.route.id};
},[from,end]);
// a car by hand: in lane k at `from`, optionally holding a steering key from `keyAt` on
const hand=(page,from,k,v,until,keyAt,keyMs)=>page.evaluate(async([from,k,v,until,keyAt,keyMs])=>{
  const d=driveDebug,c=d.car,r0=d.route;d.jumpTo(from);d.setAutopilot(false,true);
  const f=d.route.frame(c.s);c.u=f.ownA+(k+.5)*f.laneW;c.x=f.x-f.tz*c.u;c.z=f.z+f.tx*c.u;c.heading=Math.atan2(-f.tx,-f.tz);c.v=v;c.laneKeep=true;
  const key=(t)=>window.dispatchEvent(new KeyboardEvent(t,{code:'KeyD',key:'d',bubbles:true}));
  let pressed=0,jump=0,px=c.x,pz=c.z;const t0=performance.now();
  while(d.route===r0&&c.s<until&&performance.now()-t0<60000){
    if(keyAt&&!pressed&&c.s>=keyAt){pressed=performance.now();key('keydown');}
    if(pressed>0&&performance.now()-pressed>keyMs){key('keyup');pressed=-1;}
    c.v=Math.max(c.v,v);px=c.x;pz=c.z;await new Promise(r=>requestAnimationFrame(r));jump=Math.max(jump,Math.hypot(c.x-px,c.z-pz));
  }
  key('keyup');const s0=c.s;for(let q=0;q<25;q++){c.v=Math.max(c.v,12);await new Promise(r=>setTimeout(r,60));}
  const g=d.route.frame(c.s);return {road:d.route.id,s0:Math.round(s0),u:+c.u.toFixed(1),in:c.u>g.ownA&&c.u<g.ownB,jump:+jump.toFixed(1)};
},[from,k,v,until,keyAt,keyMs]);
const traffic=(page,near,s,lanes,lane)=>page.evaluate(async([near,s,lanes,lane])=>{
  const d=driveDebug;d.jumpTo(near);d.setAutopilot(false,true);d.car.v=0;
  const t=d.traffic.find(t=>t.dir===1&&!t.scooter);t.s=s;t.lanes=lanes;t.lane=lane;t.v=20;const t0=performance.now();
  while(!t.gone&&t.s<s+260&&performance.now()-t0<40000){for(const o of d.traffic)if(o!==t&&Math.abs(o.s-t.s)<60)o.s=t.s-150;await new Promise(r=>setTimeout(r,50));}
  const q=d.rampTraffic.find(o=>o.mesh===t.mesh);return t.gone&&q?q.road.id:d.route.id;
},[near,s,lanes,lane]);
async function yanchao(){
  const {page,errors}=await open('highway-north');
  const {log,route}=await auto(page,17800,18600),solid=log.filter(r=>r[0]>18300&&r[0]<18360),after=log.filter(r=>r[0]>18385);
  assert(route==='highway-north'&&after.length>3,'燕巢: the autopilot did not take our exit '+route+JSON.stringify(log.at(-1)));
  assert(solid.length&&solid.every(r=>r[1]===4&&r[2]===3),'燕巢: the autopilot is not in the exit lane '+JSON.stringify(solid));
  assert(after.every(r=>r[3]>0.8&&r[4]>0.8),'燕巢: off the ramp lane '+JSON.stringify(after.filter(r=>!(r[3]>0.8&&r[4]>0.8))));
  const a=await traffic(page,18200,18300,4,1),b=await traffic(page,18200,18300,4,3);
  assert(a==='ix:277513832-1674673293'&&b==='highway-north','燕巢 traffic '+a+' '+b);
  assert(!errors.length,errors.join('\n'));await page.close();
}
async function kaohsiung(){
  const {page,errors}=await open('highway'),K='ix:532763832-2222785428';
  const a=await hand(page,20280,4,22,20520);assert(a.road===K&&a.in&&a.jump<6,'高雄: lane 5 must become the ramp '+JSON.stringify(a));
  const b=await traffic(page,20250,20310,5,4),c=await traffic(page,20250,20310,5,3);assert(b===K&&c==='highway','高雄 traffic '+b+' '+c);
  await page.close();
  const {page:p2,errors:e2}=await open('highway');
  const b4=await hand(p2,20280,3,22,20520);assert(b4.road==='highway'&&b4.in,'高雄: lane 4 goes on along 國1 '+JSON.stringify(b4));
  const {log,route}=await auto(p2,20100,20560);assert(route==='highway'&&log.every(r=>r[2]<4)&&log.at(-1)[0]>=20540,'高雄: the autopilot stays on 國1 '+route);
  assert(!errors.length&&!e2.length,errors.concat(e2).join('\n'));await p2.close();
}
async function renwu(){
  for(const [route,from,keyAt,until,id] of [['highway',10960,11010,11200,'ix:155021905-1674673219'],['highway-north',11470,11530,11800,'ix:155021904-1674673207']]){
    const {page,errors}=await open(route),r=await hand(page,from,2,20,until,keyAt,1300);
    assert(r.road===id&&r.in&&r.jump<6,'仁武: steering into the deceleration lane '+route+' '+JSON.stringify(r));
    assert(!errors.length,errors.join('\n'));await page.close();
  }
}
// 鼎金 (國10 to 國1) and 國1 to 中正一路 (user 2026-12-25): two lanes leave, 2 and 3 go on.
async function two(auto0,solid,main,strip,end){
  const {page,errors}=await open('highway');
  const {log,route}=await auto(page,auto0,end),on=log.filter(r=>r[0]>solid-8&&r[0]<end);
  assert(route==='highway'&&log.at(-1)[0]>=end-20,solid+': the autopilot stays on our route '+route+JSON.stringify(log.at(-1)));
  assert(on.filter(r=>r[0]<solid-2).every(r=>r[1]===main+2&&r[2]>=main),solid+': the autopilot is in a lane that leaves '+JSON.stringify(on.slice(0,6)));
  assert(on.every(r=>r[3]>0.6&&r[4]>0.6),solid+': off the lanes '+JSON.stringify(on.filter(r=>!(r[3]>0.6&&r[4]>0.6)).slice(0,4)));
  const a=await hand(page,solid-60,main,22,solid+150);assert(a.road==='highway'&&a.in&&a.jump<6,solid+': the first lane that leaves '+JSON.stringify(a));
  const c=await traffic(page,solid-130,solid-50,main+2,main+1);assert(c==='highway',solid+': traffic in the ramp lane '+c);
  await page.close();
  const {page:p2,errors:e2}=await open('highway');
  const b=await hand(p2,solid-60,main-1,22,solid+150);assert(b.road===strip&&b.in&&b.jump<6,solid+': the last main lane goes on along the freeway '+JSON.stringify(b));
  assert(!errors.length&&!e2.length,errors.concat(e2).join('\n'));await p2.close();
}
// On the lane of a ramp beside the freeway's edge line, hands off the wheel: the car stays on the ramp
// (user 2026-12-25); steered back over the dashes it is on the freeway again.
async function beside(){
  for(const [route,s,id,back] of [['highway',11060,'ix:155021905-1674673219',1],['highway-north',11560,'ix:155021904-1674673207',1],['highway-north',8869,'ix:564730370-453417937',0]]){
    const {page,errors}=await open(route);
    const r=await page.evaluate(async([s,id,back])=>{
      const d=driveDebug,c=d.car,H=d.route,r=d.net.byId[id],wait=async(ms,f)=>{const t=performance.now();while(performance.now()-t<ms&&!(f&&f())){c.v=20;await new Promise(r=>requestAnimationFrame(r));}};
      const put=()=>{d.setRoad(H,s,0,1,true);d.jumpTo(s);d.setAutopilot(false,true);c.laneKeep=true;const f=H.frame(s),q=r.project(f.x-f.tz*(f.ownB+1.6),f.z+f.tx*(f.ownB+1.6),null),g=r.frame(Math.max(1,q.s)),h=H.project(g.x,g.z,s);
        c.x=g.x;c.z=g.z;c.s=h.s;c.u=h.u;c.heading=Math.atan2(-g.tx,-g.tz);c.v=20;c.lastSteerAt=-1e9;for(const t of d.traffic)if(Math.abs(t.s-s)<400)t.s+=900;};
      const key=t=>window.dispatchEvent(new KeyboardEvent(t,{code:'KeyA',key:'a',bubbles:true}));
      put();await wait(3500);const out=[d.route.id];if(!back)return out;
      put();await wait(300);out.push(d.route.id+'');key('keydown');await wait(1500,()=>d.route.full);key('keyup');await wait(1500);const f=d.route.frame(c.s);out.push(d.route.id,c.u<f.ownB);return out;
    },[s,id,back]);
    assert(r[0]===id&&(!back||(r[1]===id&&r[2]===route&&r[3])),'on the ramp beside '+route+' '+s+': '+JSON.stringify(r));
    assert(!errors.length,errors.join('\n'));await page.close();
  }
}
const only=process.argv[2];   // (one part: yanchao, kaohsiung, renwu, dingjin, zhongzheng or beside)
const parts=[['yanchao',yanchao],['kaohsiung',kaohsiung],['renwu',renwu],['dingjin',()=>two(15450,16262,2,'ix:625705853-1090437686',16480)],
  ['zhongzheng',()=>two(21300,21755,3,'ix:625705850-2222785396',22000)],['beside',beside]].filter(([n])=>!only||n===only);
for(let i=0;i<parts.length;i+=3)await Promise.all(parts.slice(i,i+3).map(([,run])=>run()));
await browser.close();
console.log('exit-lanes-browser: ok');
