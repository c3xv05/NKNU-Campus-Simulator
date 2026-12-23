import {requireBrowser} from './browser-skip.mjs';
// 國10下 at 仁武 (user 2026-12-22): three lanes — inner car lane (禁行機車), middle mixed lane, outer
// 機慢車道; at a 國10 ramp the inner one is the ramp's lane and two pass beside it. The car autopilot keeps to the middle lane
// through the lane changes, both ways; the scooter keeps to the outer one and is warned off the inner lanes;
// traffic uses the ramps.
const {chromium}=await requireBrowser(import.meta.url,'renwu-lanes-browser');
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:640,height:400}});
await serveRepo(context,base);
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
async function open(vehicle){
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base+'drive.html');await page.waitForSelector('#startActions a',{timeout:60000});
  await page.evaluate(v=>sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'surface-n10',vehicle:v,from:'yanchao',at:Date.now()})),vehicle);
  await page.goto(base+'drive.html?route=surface-n10');
  await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});
  return {page,errors};
}
// drive on autopilot from s to end, noting where the car is among the lanes
const run=(page,from,end,back)=>page.evaluate(async([from,end,back])=>{
  const d=driveDebug,c=d.car,log=[];d.jumpTo(from);d.setAutopilot(true,true);if(back)d.turnBack();d.setMultiplier(5);
  const t0=performance.now();
  while((end-c.s)*c.dir>0&&performance.now()-t0<180000){
    await new Promise(r=>setTimeout(r,60));
    const f=d.route.frame(c.s),n=Math.round(c.dir>0?f.lanes:f.lanesOpp),b=c.dir>0?f.ownB:f.oppB;
    log.push([Math.round(c.s),n,c.lane,+((b-c.u*c.dir)/f.laneW).toFixed(2),d.route.id,f.cw]);
  }
  return log;
},[from,end,back]);
async function carWay(from,end,back,max){
  const {page,errors}=await open('sedan'),log=(await run(page,from,end,back));
  const z=log.filter(r=>r[5]&&r[0]>11160&&r[0]<12960);
  assert(log.every(r=>r[4]==='surface-n10'),'autopilot left the road '+JSON.stringify(log.at(-1)));
  assert(z.length>15&&Math.abs(log.at(-1)[0]-end)<120,'did not get through '+JSON.stringify(log.at(-1)));
  // the middle lane is the second from the outer edge: 1–2 lane widths from it
  // (off it only while passing a slower car or changing lanes); in its lane it keeps to the lane's middle
  const mid=z.filter(r=>r[2]===r[1]-2),out=mid.filter((r,k)=>k>8&&(r[3]<1.05||r[3]>1.95));
  assert(z.every(r=>r[1]>=2)&&z.some(r=>r[1]===2)&&Math.max(...z.map(r=>r[1]))===max,'lane counts '+JSON.stringify(z.map(r=>r[1])));
  assert(mid.length>=z.length*0.5&&out.length<=mid.length*0.12,`not in the middle lane ${mid.length}/${z.length} `+JSON.stringify(out));
  assert(!errors.length,errors.join('\n'));await page.close();
}
async function scooter(){
  const {page,errors}=await open('scooter');
  const r=await page.evaluate(async()=>{
    const d=driveDebug,c=d.car,wait=ms=>new Promise(r=>setTimeout(r,ms)),out={};
    d.jumpTo(12250);d.setAutopilot(true,true);d.setMultiplier(1);await wait(2500);
    const f=d.route.frame(c.s);out.lane=c.lane;out.n=f.lanes;out.quiet=c.noScooterWarns||0;
    d.setAutopilot(false,true);const lane=async k=>{const q=d.route.frame(c.s);c.u=q.ownB-(k+0.5)*q.laneW;c.x=q.x-q.tz*c.u;c.z=q.z+q.tx*c.u;c.heading=Math.atan2(-q.tx,-q.tz);c.v=8;const w=c.noScooterWarns;c.noScooterAt=-1e9;c.laneKeep=true;await wait(500);return c.noScooterWarns-w;};
    out.middle=await lane(1);out.inner=await lane(2);return out;
  });
  assert(r.n===3&&r.lane===2&&r.quiet===0&&r.middle===0&&r.inner>0,'scooter lanes '+JSON.stringify(r));
  assert(!errors.length,errors.join('\n'));await page.close();
}
async function rampTraffic(){
  const {page,errors}=await open('sedan');
  const got=await page.evaluate(async()=>{
    const d=driveDebug,seen={enter:0,exit:0,off:0};d.jumpTo(12380);d.setAutopilot(false,true);
    const t=d.traffic.find(t=>t.dir===1&&!t.scooter);t.s=12440;t.lanes=3;t.lane=0;t.v=14;   // one car in the entrance lane
    for(let k=0;k<400&&!(seen.enter&&seen.exit);k++){d.car.v=0;await new Promise(r=>setTimeout(r,100));
      for(const t of d.rampTraffic){seen[t.kind]++;const p=t.road.project(t.mesh.position.x+d.world.ox,t.mesh.position.z+d.world.oz,null);if(Math.abs(p.u)>4)seen.off++;}}
    return seen;
  });
  assert(got.enter>0&&got.exit>0&&!got.off,'ramp traffic '+JSON.stringify(got));
  assert(!errors.length,errors.join('\n'));await page.close();
}
// driven by hand without steering: the inner lane leads onto 國10, the middle one drives on; a car that
// leaves the inner lane before the ramp stays on the road too (user 2026-12-22)
async function innerLane(from,to,back,lane,want,away=false){
  const {page,errors}=await open('sedan');
  const seq=await page.evaluate(async([from,to,back,lane,away])=>{
    const d=driveDebug,c=d.car,seq=[],t0=performance.now();
    d.jumpTo(from);if(back){d.setAutopilot(true,true);d.turnBack();}d.setAutopilot(false,true);
    const put=k=>{const f=d.route.frame(c.s),L=f.laneW,b=c.dir>0?f.ownB:f.oppB;c.u=c.dir*(b-(k+0.5)*L);c.x=f.x-f.tz*c.u;c.z=f.z+f.tx*c.u;c.heading=Math.atan2(-f.tx*c.dir,-f.tz*c.dir);};
    put(lane);let moved=false;
    while(performance.now()-t0<50000){
      c.v=14;const id=d.route.id;if(seq.at(-1)!==id)seq.push(id);
      if(away&&!moved&&(c.s-from)*c.dir>40){moved=true;put(1);}
      if((!d.route.full&&c.s>120)||(d.route.full&&(c.s-to)*c.dir>0))break;
      await new Promise(r=>setTimeout(r,50));
    }
    return seq.join(' → ')+' '+c.dir;
  },[from,to,back,lane,away]);
  assert(seq===want,`lane ${lane} from ${from}: ${seq}`);
  assert(!errors.length,errors.join('\n'));await page.close();
}
// 國10 acceleration lane (user 2026-12-22, orthophoto length): the car stays on it to the end of the dashes
async function accelLane(from,back,ramp){
  const {page,errors}=await open('sedan');
  const got=await page.evaluate(async([from,back,ramp])=>{
    const d=driveDebug,c=d.car,t0=performance.now();let last=null;
    d.jumpTo(from);if(back){d.setAutopilot(true,true);d.turnBack();}d.setAutopilot(false,true);
    const f=d.route.frame(c.s),b=c.dir>0?f.ownB:f.oppB;c.u=c.dir*(b-2.5*f.laneW);c.x=f.x-f.tz*c.u;c.z=f.z+f.tx*c.u;c.heading=Math.atan2(-f.tx*c.dir,-f.tz*c.dir);
    while(performance.now()-t0<120000){
      const R=d.route;
      if(R.id===ramp){if(!c.autopilot&&c.s>60){d.setAutopilot(true,true);d.setMultiplier(3);}last={s:c.s,merge:R.s[R.iMerge],join:R.s[R.iJoin],u:Math.abs(c.u)};}
      else if(last)return {...last,to:R.id};
      if(!c.autopilot)c.v=14;
      await new Promise(r=>setTimeout(r,30));
    }
    return {...last,to:d.route.id,timeout:true};
  },[from,back,ramp]);
  assert(got.to.startsWith('highway')&&got.s>got.merge-15&&got.merge-got.join>220,'acceleration lane '+JSON.stringify(got));
  assert(!errors.length,errors.join('\n'));await page.close();
}
await Promise.all([carWay(10960,13140,false,4),carWay(13160,10960,true,5),scooter(),rampTraffic()]);
await Promise.all([innerLane(12400,12800,false,2,'surface-n10 → ix:155021906-759519562 1'),innerLane(11600,11200,true,2,'surface-n10 → ix:155021908-275625586 1'),
  innerLane(12400,12800,false,1,'surface-n10 1'),innerLane(12400,12800,false,2,'surface-n10 1',true)]);
await Promise.all([accelLane(12400,false,'ix:155021906-759519562'),accelLane(11600,true,'ix:155021908-275625586')]);
console.log('renwu-lanes-browser: ok');
await browser.close();
