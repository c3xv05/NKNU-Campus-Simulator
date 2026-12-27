import {requireBrowser} from './browser-skip.mjs';
// No jerks on the freeway and a passing lane that is mostly free (user 2026-12-25). Over a stretch longer than
// the 800 m after which the scene is re-centred: the camera stays behind the car, no shader is compiled while
// driving, no other car jumps, the autopilot keeps to the middle lane and passes on the left, and few cars keep to the innermost lane. Changing onto a ramp keeps the traffic.
const {chromium}=await requireBrowser(import.meta.url,'drive-smooth-browser');
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:320,height:200}});
await serveRepo(context,base);
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
async function open(route){
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base+'drive.html');await page.waitForSelector('#startActions a',{timeout:60000});
  await page.evaluate(r=>sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:r,vehicle:'sedan',from:'yanchao',at:Date.now()})),route);
  await page.goto(base+'drive.html?route='+route);
  await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});
  return {page,errors};
}
async function drive(route,from,seconds){
  const {page,errors}=await open(route);
  const out=await page.evaluate(async([from,seconds])=>{
    const d=driveDebug,c=d.car,pos=new Map(),jumps=[],r0=d.route;let cars=0,inner=0,cam=0,last,n=0;const own=[];
    d.jumpTo(from);d.setAutopilot(true,true);d.setMultiplier(1);
    await new Promise(r=>setTimeout(r,4000));
    const prog=d.programs,s0=c.s,ox=d.world.ox,oz=d.world.oz,t0=performance.now();last=c.simTime;
    while(performance.now()-t0<seconds*1000){
      await new Promise(r=>requestAnimationFrame(r));
      const dt=c.simTime-last;last=c.simTime;n++;if(d.route===r0){const f=d.route.frame(c.s);own.push(d.route.kind[f.i]===2&&f.lanes>1?c.lane:-1);}
      cam=Math.max(cam,d.camera.position.distanceTo(c.mesh.position));
      const all=[...d.traffic,...d.rampTraffic];
      for(const t of all){
        if(!t.mesh.visible){   // (one that drives out of sight behind the chase camera is hidden on purpose)
          if(pos.has(t.mesh)&&Math.abs(t.s-c.s)>20&&Math.abs(t.s-c.s)<400&&t.dir<0)jumps.push(['gone',Math.round(t.s),t.lane,t.dir]);
          pos.delete(t.mesh);continue;}
        const x=t.mesh.position.x+d.world.ox,z=t.mesh.position.z+d.world.oz,o=pos.get(t.mesh);
        if(o){const D=Math.hypot(x-o[0],z-o[1]);if(D>Math.max(t.v,o[2])*dt+1.5&&Math.hypot(x-c.x,z-c.z)<250&&Math.hypot(o[0]-c.x,o[1]-c.z)<250)jumps.push([Math.round(t.s-c.s),+D.toFixed(1),+t.v.toFixed(1),+dt.toFixed(3)]);}
        pos.set(t.mesh,[x,z,t.v]);
      }
      if(n%30===0&&d.route===r0)for(const t of d.traffic){const f=d.route.frame(t.s);if((t.lanes||0)<3||(t.dir<0&&f.opp<.5))continue;cars++;if(t.lane===0)inner++;}
    }
    const fw=own.filter(k=>k>=0);
    return {fw:fw.length,mid:fw.filter(k=>k===1).length,left:fw.filter(k=>k===0).length,right:fw.filter(k=>k>1).length,end:fw.at(-1),cars,inner,cam,jumps:jumps.slice(0,6),nJumps:jumps.length,programs:d.programs-prog,moved:c.s-s0,rebased:Math.hypot(d.world.ox-ox,d.world.oz-oz),route:d.route.id,frames:n};
  },[from,seconds]);
  await page.close();assert(!errors.length,errors.join('\n'));
  if(process.env.SHOW)console.log(route,from,JSON.stringify(out));
  return out;
}
// From 國10 onto the 仁武 ramp by hand: the cars around are still there when the road under the car changes.
async function ramp(){
  const {page,errors}=await open('highway');
  const out=await page.evaluate(async()=>{
    const d=driveDebug,c=d.car,s=11060,H=d.route,r=d.net.byId['ix:155021905-1674673219'];
    d.jumpTo(s);d.setAutopilot(false,true);await new Promise(q=>setTimeout(q,4000));
    const near=()=>[...d.traffic,...d.rampTraffic].filter(t=>!t.gone&&!(t.dir<0)&&Math.hypot(t.mesh.position.x-c.mesh.position.x,t.mesh.position.z-c.mesh.position.z)<200).map(t=>t.mesh);
    const f=H.frame(s),q=r.project(f.x-f.tz*(f.ownB+1.6),f.z+f.tx*(f.ownB+1.6),null),g=r.frame(q.s),h=H.project(g.x,g.z,s);
    c.x=g.x;c.z=g.z;c.s=h.s;c.u=h.u;c.heading=Math.atan2(-g.tx,-g.tz);c.v=20;c.laneKeep=true;
    let before=near();const t0=performance.now();
    while(d.route===H&&performance.now()-t0<6000){before=near();c.v=20;await new Promise(q=>requestAnimationFrame(q));}
    const after=new Set([...d.traffic,...d.rampTraffic].map(t=>t.mesh));
    return {road:d.route.id,near:before.length,stay:before.filter(m=>after.has(m)).length};
  });
  await page.close();assert(!errors.length,errors.join('\n'));if(process.env.SHOW)console.log('ramp',JSON.stringify(out));
  return out;
}
// A slow car ahead: the autopilot passes it by the inner lane and comes back to the middle one.
async function pass(){
  const {page,errors}=await open('highway');
  const out=await page.evaluate(async()=>{
    const d=driveDebug,c=d.car,seen=[];d.jumpTo(9000);d.setAutopilot(true,true);d.setMultiplier(1);
    await new Promise(q=>setTimeout(q,3000));
    // (it may be passing another car just now: start from the middle lane)
    for(const w=performance.now();c.lane!==1&&performance.now()-w<20000;){for(const t of d.traffic)if(t.dir===1&&Math.abs(t.s-c.s)<260)t.s=c.s-300-Math.random()*200;await new Promise(q=>requestAnimationFrame(q));}
    const slow=d.traffic.find(t=>t.dir===1&&!t.scooter&&t.lane===1)||d.traffic.find(t=>t.dir===1&&!t.scooter);
    slow.lane=1;slow.shift=0;slow.s=c.s+60;slow.want=0.55;slow.v=14;const t0=performance.now();let passed=0;
    while(performance.now()-t0<40000){
      for(const t of d.traffic)if(t!==slow&&t.dir===1&&Math.abs(t.s-c.s)<260)t.s=c.s-300-Math.random()*200;
      if(seen.at(-1)!==c.lane)seen.push(c.lane);
      if(slow.gone||c.s>slow.s+20)passed=1;
      if(passed&&c.lane===1)break;
      await new Promise(q=>requestAnimationFrame(q));
    }
    return {seen,passed,lane:c.lane};
  });
  await page.close();assert(!errors.length,errors.join('\n'));if(process.env.SHOW)console.log('pass',JSON.stringify(out));
  return out;
}
try{
  const [n10,n1,kept,over]=await Promise.all([drive('highway',9000,42),drive('highway',17500,42),ramp(),pass()]);
  assert(over.passed&&over.seen.join()==='1,0,1',`passing on the left and back ${JSON.stringify(over)}`);
  for(const [name,q] of [['國10',n10],['國1',n1]]){
    assert(q.moved>650&&q.rebased>400,`${name}: drove past a re-centring ${JSON.stringify(q)}`);
    assert(q.cam<25,`${name}: the camera left the car (${q.cam} m)`);
    assert(q.programs<=0,`${name}: ${q.programs} shaders compiled while driving`);
    assert(q.nJumps===0,`${name}: cars jump ${JSON.stringify(q.jumps)}`);
    assert(q.fw>100&&q.mid>q.fw*0.5&&q.right<q.fw*0.3,`${name}: the autopilot keeps to the middle lane ${JSON.stringify(q)}`);
    assert(q.cars>60&&q.inner<q.cars*0.15,`${name}: ${q.inner} of ${q.cars} cars in the passing lane`);
  }
  assert(kept.road==='ix:155021905-1674673219'&&kept.near>0&&kept.stay>=kept.near*0.8,`the traffic stays when the car goes onto the ramp ${JSON.stringify(kept)}`);
}finally{await browser.close();}
console.log('drive-smooth-browser: ok');
