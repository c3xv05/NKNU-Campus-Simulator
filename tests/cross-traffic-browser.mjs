import {requireBrowser} from './browser-skip.mjs';
// Cars crossing our road (drive.js updateCrossTraffic) keep to the streets: on the junction's arms or our
// own carriageway, turning smoothly where the arms are out of line, and none where our route turns
// (user 2026-12-26: 德民新橋 route junctions). Needs a server on 127.0.0.1:8000.
const {chromium}=await requireBrowser(import.meta.url,'cross-traffic-browser');
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const b=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const spots=[['surface',11334,0],['surface',20184,1],['surface',21092,1],['surface-n10',11892,1],['surface-n10',14076,1],['highway',5180,0],['highway-north',19588,0],['highway-north',20344,0]];
async function check([route,s,some]){
  const c=await b.newContext({viewport:{width:480,height:270}});await serveRepo(c,base);const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'drive.html');await p.waitForSelector('#startActions a',{timeout:60000});
  await p.evaluate(r=>sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:r,vehicle:'sedan',from:'yanchao',at:Date.now()})),route);
  await p.goto(base+'drive.html?route='+route);await p.waitForFunction('window.driveDebug&&driveDebug.car&&driveDebug.car.spec',null,{timeout:60000});
  const r=await p.evaluate(async s=>{
    const d=driveDebug,R=d.route,j=R.junctions.reduce((a,q)=>Math.abs(q.s-s)<Math.abs(a.s-s)?q:a);
    d.jumpTo(j.s-j.boxHalf-9);d.setAutopilot(false,true);d.car.v=0;
    const off=[],last=new Map();let seen=0,turn=0;const t0=performance.now();
    while(performance.now()-t0<24000){
      await new Promise(q=>requestAnimationFrame(q));
      d.crossCars.forEach((cc,k)=>{
        if(!cc.mesh.visible||cc.sigId!==j.i){last.delete(k);return;}
        seen++;const x=cc.mesh.position.x+d.world.ox,z=cc.mesh.position.z+d.world.oz,q=R.project(x,z,j.s),f=R.frame(q.s);
        const on=(q.u>f.left&&q.u<f.outer)||j.legsGeo.some(g=>{const gx=g.x0??R.x[j.i],gz=g.z0??R.z[j.i];return (x-gx)*g.dx+(z-gz)*g.dz>-2&&Math.abs((x-gx)*-g.dz+(z-gz)*g.dx)<g.crossHalf-0.6;});
        if(!on)off.push([Math.round(q.s),+q.u.toFixed(1),+cc.d.toFixed(1)]);
        const yaw=cc.mesh.rotation.y,l=last.get(k);
        if(l&&Math.abs(cc.d-l[1])<3)turn=Math.max(turn,Math.abs(Math.atan2(Math.sin(yaw-l[0]),Math.cos(yaw-l[0])))/Math.max(0.5,Math.abs(cc.d-l[1])));
        last.set(k,[yaw,cc.d]);
      });
    }
    return {at:j.s,seen,off:off.slice(0,5),turn};
  },s);
  assert(!errors.length,route+' '+errors.join('\n'));
  assert(some?r.seen>50:r.seen===0,`${route} ${s}: cross traffic seen ${r.seen}`);
  assert(!r.off.length,`${route} ${s}: a crossing car is off the road ${JSON.stringify(r.off)}`);
  assert(r.turn<0.12,`${route} ${s}: a crossing car swings round ${r.turn}`);
  await c.close();return r;
}
const out=[];for(let i=0;i<spots.length;i+=3)out.push(...await Promise.all(spots.slice(i,i+3).map(check)));
await b.close();console.log('cross-traffic-browser: ok '+out.map(r=>`${r.at}:${r.turn.toFixed(3)}`).join(' '));
