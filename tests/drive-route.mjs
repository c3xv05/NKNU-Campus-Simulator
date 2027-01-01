// Pure checks for the 燕巢 ⇄ 和平 routes (routes/<id>/route.json, drive-world.js): the highway, and
// the surface route via 民族路 (user 2026-12-04/05; cars and scooters, no freeway).
import {readFileSync} from 'node:fs';
import {laneOffsets,createRoute,signalPhase,pierColumns} from '../drive-world.js';
import {indexLandmarks} from '../drive-landmarks.js';
import {CAMPUSES,ROUTES,routeAllows,gateSide,toCampus} from '../campus-link.js';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const data=JSON.parse(readFileSync(new URL('../routes/highway/route.json',import.meta.url),'utf8'));
const route=createRoute(data);

// Length and end points (Yanchao gate → Heping 和平一路 entrance, model approximations).
assert(route.length>23500&&route.length<25500,'length '+route.length);
const R=6371008.8,[lon0,lat0]=data.origin;
const ll=(x,z)=>[lon0+x/(R*Math.cos(lat0*Math.PI/180))*180/Math.PI,lat0-z/R*180/Math.PI];
const dist=([a,b],[c,d])=>Math.hypot((a-c)*Math.cos(lat0*Math.PI/180),b-d)*Math.PI/180*R;
assert(dist([lon0,lat0],[120.40432,22.78178])<30,'start is not the Yanchao gate');
assert(dist(ll(route.x[route.n-1],route.z[route.n-1]),[120.31995,22.62564])<40,'end is not the Heping entrance');

// Continuous line, sensible sample spacing.
for(let i=1;i<route.n;i++){const d=route.s[i]-route.s[i-1];assert(d>0.5&&d<data.step*1.6,'gap at '+i+': '+d);}

// Road order: urban start → ramp → 國10 → system ramp → 國1 → off ramp → city streets → Heping.
const kinds=data.sections.map(s=>data.names[s.name].kind).filter((k,i,a)=>k!==a[i-1]);
assert(kinds.join()==='urban,ramp,freeway,ramp,freeway,ramp,urban','kinds '+kinds);
const refs=new Set(data.sections.map(s=>data.names[s.name].ref).filter(Boolean));
for(const r of ['國道10號','國道1號','台22線'])assert(refs.has(r),'missing '+r);
assert(data.names[data.sections.at(-1).name].name==='和平校區入口','last section '+data.names[data.sections.at(-1).name].name);

// Road edges never fold over (inner-side clamp keeps every edge moving forward).
let folds=0;
// (the last 3 samples are the 90° turn into the Heping entrance, beyond the arrival trigger)
for(let i=1;i<route.n-3;i++){
  for(const u of [route.cs.outer[i]+route.cs.sidewalk[i],route.cs.left[i]-route.cs.sidewalk[i]]){
    const [ax,az]=route.point(i-1,u),[bx,bz]=route.point(i,u);
    if((bx-ax)*route.tx[i]+(bz-az)*route.tz[i]<=0)folds++;
  }
}
assert(folds===0,'folded edge samples '+folds);

// Cross-section continuity (no abrupt edge jumps between road kinds).
for(let i=1;i<route.n;i++)for(const k of ['ownA','ownB','outer','left'])
  assert(Math.abs(route.cs[k][i]-route.cs[k][i-1])<0.6,`${k} jumps at ${i}`);

// Signs lie on the route and gantries come before their exits.
for(const s of data.signs)assert(s.s>=0&&s.s<=route.length+1,'sign off route '+s.s);
for(const exit of data.signs.filter(s=>s.kind==='exit'))
  assert(data.signs.some(g=>g.kind==='gantry'&&g.lines[0]===exit.lines[0]&&g.s<exit.s),'no gantry before '+exit.lines[0]);
// Elevation: real Mapzen/SRTM DEM groundY (~91 m Yanchao gate -> ~55 m 深中路 -> ~7-9 m Heping)
// + viaduct clearance (國10 on viaduct, 鼎金 flyover >= 14 m, urban streets at ground level).
const Y=route.y,GY=route.groundY;let maxGrade=0;
for(let i=1;i<route.n;i++)maxGrade=Math.max(maxGrade,Math.abs(Y[i]-Y[i-1])/(route.s[i]-route.s[i-1]));
assert(maxGrade<=0.13,'grade '+maxGrade);
assert(Math.abs(Y[0]-GY[0])<0.01&&Math.abs(Y[route.n-1]-GY[route.n-1])<0.01,'ends not at ground');
assert(GY[0]>85&&GY[0]<96&&GY[route.n-1]>4&&GY[route.n-1]<15,'DEM groundY '+GY[0]+' -> '+GY[route.n-1]);
assert(GY[0]-route.frame(508).groundY>25,'校區聯絡道 downhill drop '+(GY[0]-route.frame(508).groundY));
for(let i=0;i<route.n;i++)if(route.kind[i]===0&&route.cs.sidewalk[i]>3.4)assert(Y[i]-GY[i]<0.01,'urban sample elevated at '+i);
// (the bridge over 面埔前溪 on the link road is guarded by tests/gate-bridge-browser.mjs)
let peakClr=0,peakIdx=0;for(let i=0;i<route.n;i++)if(route.s[i]>600&&Y[i]-GY[i]>peakClr){peakClr=Y[i]-GY[i];peakIdx=i;}
const peakName=route.frame(route.s[peakIdx]).name.name;
assert(peakClr>=5&&peakName==='鼎金系統交流道','flyover peak '+peakClr+' '+peakName);
// 鼎金 (user 2026-12-21: the ramp from 國10 was drawn twice): the route's ramp takes the heights of the
// OSM ramp strips it runs on (STRIP_RAMPS), so no same-way strip runs beside it at another level
{const ixd=JSON.parse(readFileSync(new URL('../routes/interchanges.json',import.meta.url),'utf8'));
 for(const [rid,rr] of [['highway',route]]){let dup=0,on=0;
  for(let i=0;i<rr.n;i++){const f=rr.frame(rr.s[i]);if(f.name.name!=='鼎金系統交流道')continue;on++;
   for(const st of ixd.strips)for(let k=0;k+1<st.x.length;k++){const dx=st.x[k]-f.x,dz=st.z[k]-f.z;if(dx*dx+dz*dz>9)continue;
    const ex=st.x[k+1]-st.x[k],ez=st.z[k+1]-st.z[k],el=Math.hypot(ex,ez)||1;
    if((ex*f.tx+ez*f.tz)/el>0.9&&Math.abs(st.y[k]-f.y)>1.2){dup++;break;}}}
  assert(on>300&&dup<=8,rid+' 鼎金 ramp drawn twice at '+dup+' of '+on+' samples');}}
// viaducts follow OSM bridge tags (user 2026-12-10): 國10 is a viaduct, 國1 between 鼎金 and 高雄交流道 is on the ground
for(const [s,name] of [[10000,'高雄支線']]){const f=route.frame(s);assert(f.name.name===name&&(f.y-f.groundY)>4,'not elevated at '+s);}
for(const [s,name] of [[19000,'中山高速公路'],[20500,'中山高速公路']]){const f=route.frame(s);assert(f.name.name===name&&(f.y-f.groundY)<0.01,'國1 not on the ground at '+s);}
// ETC gantries and fixed speed cameras are intentionally omitted (user 2026-12-06)
assert(!data.etcs && !data.cameras,'highway should not include ETCs or speed cameras');
// Mainline continues past our diverge / arrives before our merge on both freeways.
const modes=route.ghosts.map(g=>g.mode).join();
assert(modes==='approach,continue,approach,continue','ghosts '+modes);
// Urban junctions from OSRM intersections; no intermediate junctions on 校區聯絡道 before 深中路 (user 2026-12-11).
assert(!route.junctions.some(j=>j.s<500),'spurious junction before 深中路 '+JSON.stringify(route.junctions.filter(j=>j.s<500)));
assert(route.signals.length>=12,'signals '+route.signals.length);
for(const j of route.signals){assert(j.stopS<j.s&&j.oppStopS>j.s&&j.legsGeo.length,'signal geometry at '+j.s);assert(Math.abs(route.y[j.i]-route.groundY[j.i])<0.01,'signal elevated '+j.s);}
assert(route.junctions.some(j=>j.kind==='interchange'),'no interchange stubs');
const ph=new Set();for(let t=0;t<70;t++)ph.add(signalPhase(route.signals[0],t).state);
assert(ph.size===3,'signal phases '+[...ph]);
// Real speed limits (user 2026-12-04: 校外速限比照現實) from OSM maxspeed along the route.
const L=data.samples.limit;assert(L&&L.length===route.n,'no per-sample limits');
const limitAt=s=>route.frame(s).limit;
assert(limitAt(10000)===100&&limitAt(12000)===80&&limitAt(19000)===100&&limitAt(23000)===50&&limitAt(2000)===60,'limits '+[10000,12000,19000,23000,2000].map(limitAt));
assert(L.every(v=>[30,40,50,60,70,80,100,110].includes(v)),'unexpected limit');
function checkLinks(data,route,routeId){
// Campus links: route ends sit on the gate lines; campus-link.js offsets match the build.
  for(const [campus,c] of Object.entries(CAMPUSES)){
    const link=data.campusLinks[campus];assert(link,'link '+campus);
    const off=ROUTES[routeId]?.offsets?.[campus]||c.offset;
    assert(Math.hypot(link.offset[0]-off[0],link.offset[1]-off[1])<0.05,'offset mismatch '+routeId+' '+campus);
    const i=link.end==='start'?0:route.n-1,[x,z]=toCampus(campus,route.x[i],route.z[i],routeId),g=gateSide(campus,x,z);
    assert(Math.abs(g.out)<1.8&&g.along>-0.1&&g.along<1.1,'route end off the gate '+routeId+' '+campus+' '+JSON.stringify(g));
    const k=link.end==='start'?10:route.n-11,[x2,z2]=toCampus(campus,route.x[k],route.z[k],routeId);
    assert(gateSide(campus,x2,z2).out>3,'route does not leave through the gate '+routeId+' '+campus);
  }
}
checkLinks(data,route,'highway');
// project() inverts point(): free positions map back onto s / u.
for(const s of [500,9000,17000,23000]){const i=route.indexAt(s),[px,pz]=route.point(i,2.5),p=route.project(px,pz,s);assert(Math.abs(p.s-route.s[i])<0.5&&Math.abs(p.u-2.5)<0.3,'project at '+s+' '+JSON.stringify(p));}

// --- highway-north (和平 → 燕巢 real northbound OSRM ramps) ---------------------------------
assert(ROUTES['highway-north'].file&&routeAllows('highway-north','sedan')&&routeAllows('highway-north','school-bus')&&!routeAllows('highway-north','scooter'),'highway-north rules');
const ndata=JSON.parse(readFileSync(new URL('../routes/highway-north/route.json',import.meta.url),'utf8')),nr=createRoute(ndata);
assert(nr.length>23800&&nr.length<25600,'highway-north length '+nr.length);
assert(ndata.sections.map(s=>ndata.names[s.name].kind).filter((k,i,a)=>k!==a[i-1]).join()==='urban,ramp,freeway,ramp,freeway,ramp,urban','highway-north kinds');
assert(nr.groundY[0]>4&&nr.groundY[0]<15&&nr.groundY[nr.n-1]>84&&nr.groundY[nr.n-1]<96,'highway-north DEM '+nr.groundY[0]+' -> '+nr.groundY[nr.n-1]);
assert(!nr.junctions.some(j=>j.s>nr.length-500),'highway-north spurious junction on 燕巢校區入口');
assert(!ndata.etcs && !ndata.cameras && nr.ghosts.length===4,'highway-north features');
checkLinks(ndata,nr,'highway-north');

// --- surface route (民族路) ------------------------------------------------------------------
assert(routeAllows('surface','scooter')&&routeAllows('surface','sedan')&&routeAllows('surface','school-bus')&&!routeAllows('highway','scooter')&&routeAllows('highway','sedan')&&routeAllows('highway','school-bus'),'route vehicle rules');
assert(ROUTES.surface.file&&ROUTES.highway.file,'route files');
// Northbound signs (和平 → 燕巢): gantries south of northbound exits on highway, street signs on both routes.
assert(Array.isArray(data.northSigns)&&data.northSigns.length>=10,'highway northSigns');
for(const exit of data.northSigns.filter(s=>s.kind==='exit'))
  assert(data.northSigns.some(g=>g.kind==='gantry'&&g.lines[0]===exit.lines[0]&&g.s>exit.s),'no northbound gantry before '+exit.lines[0]);
const sdata=JSON.parse(readFileSync(new URL('../routes/surface/route.json',import.meta.url),'utf8')),sr=createRoute(sdata);
assert(Array.isArray(sdata.northSigns)&&sdata.northSigns.length>=10,'surface northSigns');
assert(sr.length>23000&&sr.length<24500,'surface length '+sr.length);
assert(dist(sdata.origin,[120.40432,22.78178])<30,'surface start is not the Yanchao gate');
for(let i=1;i<sr.n;i++){const d=sr.s[i]-sr.s[i-1];assert(d>0.5&&d<sdata.step*1.6,'surface gap at '+i);}
assert(sdata.names.every(n=>n.kind==='urban'),'surface route must not use a freeway or ramp');
// Surface bridges (德民新橋) arch smoothly above groundY while all signalized junctions stay at ground level.
let sMaxGrade=0,sPeakClr=0,sPeakIdx=0;
for(let i=1;i<sr.n;i++)sMaxGrade=Math.max(sMaxGrade,Math.abs(sr.y[i]-sr.y[i-1])/(sr.s[i]-sr.s[i-1]));
for(let i=0;i<sr.n;i++)if(sr.s[i]>600&&sr.y[i]-sr.groundY[i]>sPeakClr){sPeakClr=sr.y[i]-sr.groundY[i];sPeakIdx=i;}
assert(sMaxGrade<=0.13,'surface grade '+sMaxGrade);
assert(!sr.junctions.some(j=>j.s<500),'surface spurious junction before 深中路');
// bridge peaks: 德民新橋 (named peak) and the 高楠公路 rail overpass at 楠梓 (OSM bridge layer 1, 528 m; user 2026-12-10)
const peakOf=nm=>{let m=0;for(let i=0;i<sr.n;i++)if(sr.frame(sr.s[i]).name.name===nm)m=Math.max(m,sr.y[i]-sr.groundY[i]);return m;};
const dm=peakOf('德民新橋');assert(dm>=3.5&&dm<=5.0,'德民新橋 peak '+dm);
const gn=sr.frame(12300);assert(gn.name.name==='高楠公路'&&Math.abs(gn.y-gn.groundY-7)<0.3,'高楠公路 overpass '+(gn.y-gn.groundY));
assert(sPeakClr<=7.3,'surface bridge peak '+sPeakClr);
for(const j of sr.signals)assert(Math.abs(sr.y[j.i]-sr.groundY[j.i])<0.01,'surface signal elevated at '+j.s);
assert(!sdata.etcs && !sdata.cameras,'surface should not include ETCs or speed cameras');
const sNames=sdata.sections.map(s=>sdata.names[s.name].name);
let at=0;for(const nm of ['深中路','橫山路','旗楠路','土庫一路','德民路','高楠公路','民族一路','建國一路','和平一路','和平校區入口']){const k=sNames.indexOf(nm,at);assert(k>=at,'surface order: '+nm+' in '+sNames);at=k;}
const sRefs=new Set(sdata.names.map(n=>n.ref));assert(sRefs.has('台22線')&&sRefs.has('台1線')&&!sRefs.has('國道1號'),'surface refs '+[...sRefs]);
assert(sdata.samples.limit.length===sr.n&&sdata.samples.limit.every(v=>[30,40,50,60,70].includes(v)),'surface limits');
const sl=s=>sr.frame(s).limit;
assert(sl(2000)===60&&sl(3300)===70&&sl(20000)===50,'surface limits '+[2000,3300,20000].map(sl));
// divided arterials: a planted median island, open across junction boxes; lanes stay clear of it
const fm=sr.frame(19000);assert(fm.name.name==='民族一路'&&fm.island>2&&fm.ownA>fm.island/2,'民族一路 island '+JSON.stringify({i:fm.island,a:fm.ownA}));
assert(sr.signals.length>=30,'surface signals '+sr.signals.length);
assert(sr.signals.some(j=>sr.cs.island[j.i]>0.6&&sr.flags.box[j.i]),'island not opened at a junction');
for(let i=1;i<sr.n;i++)for(const k of ['ownA','ownB','outer','left','island'])assert(Math.abs(sr.cs[k][i]-sr.cs[k][i-1])<0.6,`surface ${k} jumps at ${i}`);
let sFolds=0;for(let i=1;i<sr.n;i++)for(const u of [sr.cs.outer[i]+sr.cs.sidewalk[i],sr.cs.left[i]-sr.cs.sidewalk[i]]){const [ax,az]=sr.point(i-1,u),[bx,bz]=sr.point(i,u);if((bx-ax)*sr.tx[i]+(bz-az)*sr.tz[i]<=0)sFolds++;}
assert(sFolds===0,'surface folded edge samples '+sFolds);
checkLinks(sdata,sr,'surface');
// --- 平面道路「國10下」 (user 2026-12-10): 台22 → 和平路／澄觀路 under the 國10 viaduct → 大中一路 → 民族一路
assert(routeAllows('surface-n10','scooter')&&routeAllows('surface-n10','sedan')&&routeAllows('surface-n10','school-bus'),'surface-n10 vehicles');
const ndat=JSON.parse(readFileSync(new URL('../routes/surface-n10/route.json',import.meta.url),'utf8')),n10=createRoute(ndat);
assert(n10.length>23500&&n10.length<24800,'surface-n10 length '+n10.length);
assert(dist(ndat.origin,[120.40432,22.78178])<30,'surface-n10 start is not the Yanchao gate');
for(let i=1;i<n10.n;i++){const d=n10.s[i]-n10.s[i-1];assert(d>0.5&&d<ndat.step*1.6,'surface-n10 gap at '+i);}
assert(ndat.names.every(n=>n.kind==='urban'),'surface-n10 must not use a freeway or ramp');
// on the ground except 大中一路 westbound over 鼎金 (OSM layer-2 bridge, user 2026-12-21), which lies
// inside the one-way stretch (eastbound drives its own bypass strip)
{const ow=ndat.samples.oneway;assert(ow&&ow.some(v=>v),'surface-n10 one-way stretch');let peak=0;
  for(let i=0;i<n10.n;i++){const h=n10.y[i]-n10.groundY[i];if(n10.s[i]<480)continue;/* the link's bridge */if(!ow[i])assert(Math.abs(h)<0.01,'surface-n10 raised at '+n10.s[i]);else{peak=Math.max(peak,h);assert(['澄觀路','大中一路'].includes(n10.frame(n10.s[i]).name.name),'surface-n10 one-way off 大中一路 at '+n10.s[i]);}}
  assert(peak>12&&peak<15,'大中一路 viaduct height '+peak);}
assert(n10.groundY[0]>85&&n10.groundY[n10.n-1]>4&&n10.groundY[n10.n-1]<15,'surface-n10 DEM '+n10.groundY[0]+' -> '+n10.groundY[n10.n-1]);
assert(!n10.junctions.some(j=>j.s<500),'surface-n10 spurious junction before 深中路');
{const nm=ndat.sections.map(s=>ndat.names[s.name].name);let at=0;
  for(const x of ['深中路','橫山路','鳳東路','鳳澄路','和平路一段','和平路二段','澄觀路二段','澄觀路一段','澄觀路','大中一路','民族一路','建國一路','和平一路','和平校區入口']){const k=nm.indexOf(x,at);assert(k>=at,'surface-n10 order: '+x+' in '+nm);at=k;}
  assert(!nm.includes('高楠公路')&&!nm.includes('德民新橋'),'surface-n10 takes the other surface route');}
assert(ndat.samples.limit.every(v=>[30,40,50,60,70].includes(v))&&n10.signals.length>=30,'surface-n10 limits / signals');
// (the far kerb closes in on our lanes where the one-way stretch begins: left / island move faster there)
for(let i=1;i<n10.n;i++)for(const k of ['ownA','ownB','outer','left','island'])if(!((k==='left'||k==='island')&&ndat.samples.oneway.slice(Math.max(0,i-8),i+8).some(v=>v)))assert(Math.abs(n10.cs[k][i]-n10.cs[k][i-1])<(k==='island'&&n10.cw[i]?1.2:0.6),`surface-n10 ${k} jumps at ${i}`);
{let folds=0;for(let i=1;i<n10.n;i++)for(const u of [n10.cs.outer[i]+n10.cs.sidewalk[i],n10.cs.left[i]-n10.cs.sidewalk[i]]){const [ax,az]=n10.point(i-1,u),[bx,bz]=n10.point(i,u);if((bx-ax)*n10.tx[i]+(bz-az)*n10.tz[i]<=0)folds++;}
  assert(folds===0,'surface-n10 folded edge samples '+folds);}
checkLinks(ndat,n10,'surface-n10');
// the frontage roads on both sides of the 國10 viaduct: a wide planted median measured from OSM,
// the 國10 decks (OSM line) above it, piers never on our carriageways, no median trees under the decks
{const S=ndat.samples;let wide=0;
  for(let i=0;i<n10.n;i++){const nm=ndat.names[S.name[i]].name;if(['和平路二段','澄觀路二段','澄觀路一段','澄觀路'].includes(nm)){assert(S.island[i]>8,'narrow median under 國10 at '+n10.s[i]+' '+S.island[i]);wide+=ndat.step;}}
  assert(wide>6000,'wide median length '+wide);
  assert(Array.isArray(ndat.overhead)&&ndat.overhead.length>=4&&/OpenStreetMap/.test(ndat.overheadSource),'國10 overhead');
  let piers=0,under=0;
  for(const o of ndat.overhead){assert(o.height>=7&&o.width>8,'deck size');
    for(const [x,z,i,p] of o.pts){if(!p)continue;piers++;const pr=n10.project(x,z,n10.s[i]);const a=Math.abs(pr.u);
      assert(a<(pr.u>=0?n10.cs.island:n10.cs.islandOpp)[pr.i]/2-0.9||pr.u<n10.cs.left[pr.i]-0.9||pr.u>n10.cs.outer[pr.i]+0.9,'pier on the road at '+pr.s+' u '+pr.u);}}
  for(let i=0;i<n10.n;i++)under+=n10.underDeck[i];
  assert(piers>200&&under*ndat.step>7000,'piers '+piers+' under '+under*ndat.step);
  assert(!data.overhead,'no overhead on highway');
  // 民族陸橋 (user 2026-12-20): ramped viaduct over 民族一路 and 民族建國路口 on both surface routes,
  // and 民族建國路口 merged into one clean 4-way signalized junction (no duplicate 6-way nodes).
  for(const [id,d,r] of [['surface-n10',ndat,n10],['surface',sdata,sr]]){
    const mz=(d.overhead||[]).find(o=>o.name==='民族陸橋');
    assert(mz&&mz.ramp&&mz.height>=7&&mz.width>=12&&mz.pts.length>100,id+' missing 民族陸橋');
    assert(mz.pts[0][4]<0.35&&mz.pts[mz.pts.length-1][4]<0.35&&mz.pts[mz.pts.length>>1][4]>=6.5,id+' 民族陸橋 ramp profile');
    const jNear=d.junctions.filter(j=>{const i=r.indexAt(j.s);return r.z[i]>16040&&r.z[i]<16150;});
    assert(jNear.length===1&&jNear[0].signal&&jNear[0].legs.length===2&&jNear[0].legLengths?.some(l=>l>=200),id+' 民族建國路口 should be one clean 4-way junction with extended 民族二路, got '+JSON.stringify(jNear));
    const jJH=d.junctions.filter(j=>{const i=r.indexAt(j.s);return r.z[i]>16325&&r.z[i]<16365;});
    assert(jJH.length===1&&jJH[0].signal&&jJH[0].legs.length===1,id+' 建國和平路口 should have continuing 建國一路 leg + signal, got '+JSON.stringify(jJH));
    const jHB=d.junctions.filter(j=>{const i=r.indexAt(j.s);return r.z[i]>16370&&r.z[i]<16395;});
    assert(jHB.length===1&&jHB[0].legs.length===2&&jHB[0].oneway&&jHB[0].onewayDir===315,id+' 河北一路 should be 2-leg oneway NW, got '+JSON.stringify(jHB));
    const jHN=d.junctions.filter(j=>{const i=r.indexAt(j.s);return r.z[i]>16400&&r.z[i]<16430;});
    assert(jHN.length===1&&jHN[0].legs.length===2&&jHN[0].oneway&&jHN[0].onewayDir===135,id+' 河南路 should be 2-leg oneway SE, got '+JSON.stringify(jHN));
  }}
// 快慢車道分隔 on 高楠公路 / 民族一路 from the parallel OSM carriageways (user 2026-12-10)
{const S=sdata.samples;let len=0;
  for(let i=0;i<sr.n;i++)if(S.sep[i]>0.6){len+=sdata.step;const nm=sdata.names[S.name[i]].name;
    assert(['高楠公路','民族一路'].includes(nm)&&S.fast[i]>=2&&S.sep[i]<=6&&S.lanes[i]>S.fast[i]-0.01,'separator at '+i*sdata.step+' '+nm);}
  assert(len>7000,'separator length '+len);
  assert(!data.samples.sep.some(v=>v>0)&&!ndata.samples.sep.some(v=>v>0),'separator on the highway routes');
  const f=sr.frame(17200);assert(f.sep>1&&f.fast===2&&f.outer>f.ownA+3*f.laneW+f.sep-0.01,'民族一路 cross section '+JSON.stringify({sep:f.sep,fast:f.fast,outer:f.outer}));}
// 機車專用道 at the 高楠公路 overpass (user 2026-12-10): southbound scooter bridge at deck level,
// northbound ground lane beside it; both clear of the road edge, transitions on the ground
assert(sr.scooterPaths.length===2&&route.scooterPaths.length===0&&nr.scooterPaths.length===0,'scooter paths');
{const fs=sr.frame(12250),south=sr.scooterAt(12250,1),north=sr.scooterAt(12250,-1);
  assert(fs.y-fs.groundY>6,'overpass not raised at 12250');
  assert(south&&south.deck&&south.open===1&&south.u-south.width/2>fs.outer+0.8&&Math.abs(south.y-fs.y)<0.01,'southbound scooter bridge');
  assert(north&&!north.deck&&north.u+north.width/2<fs.left-0.8&&Math.abs(north.y-fs.groundY)<0.01,'northbound scooter ground lane');
  assert(Math.abs(sr.heightAt(12250,north.u)-fs.groundY)<0.01&&Math.abs(sr.heightAt(12250,-5)-fs.y)<0.01,'heightAt on the ground lane / deck');
  for(const p of sr.scooterPaths){const n=p.u.length;
    for(const k of [0,n-1]){const i=p.i0+k;assert(sr.y[i]-sr.groundY[i]<0.3&&p.open[k]===0,'scooter path end off the ground '+p.name);}
    for(let k=1;k<n;k++)assert(Math.abs(p.u[k]-p.u[k-1])<1.2,'scooter path u jumps '+p.name+' '+k);}
  assert(!sr.scooterAt(11000,1)&&!sr.scooterAt(13000,-1),'scooter path outside the overpass');}
// lanes per direction from OSM `lanes` tags where tagged (user 2026-12-10); untagged keep the rule value
for(const [id,d] of [['highway',data],['highway-north',ndata],['surface',sdata],['surface-n10',ndat]]){
  const S=d.samples;assert(Array.isArray(S.lanesOsm)&&S.lanesOsm.length===S.x.length,id+' lanesOsm');
  const at=nm=>S.lanes.filter((v,i)=>d.names[S.name[i]].name===nm&&S.lanesOsm[i]);
  if(!id.startsWith('surface')){const f10=at('高雄支線'),f1=at('中山高速公路');
    assert(f10.length>1500&&f10.filter(v=>Math.round(v)===3).length>0.95*f10.length,id+' 國10 lanes');
    assert(f1.some(v=>Math.round(v)===5),id+' 國1 lanes');}
  for(let i=1;i<S.x.length;i++)assert(Math.abs(S.lanes[i]-S.lanes[i-1])<=0.2,id+' lane count jumps at '+i);
}
// roadside landmarks and schools from OSM (routes/source/landmarks-osm.json; generic models per kind)
const KINDS=new Set(['school','university','hospital','temple','church','library','police','fire','civic','park','sports','mall','station','flag','attraction','monument','tower']);
for(const [id,d,r,names] of [['highway',data,route,['橫山國小','國立高雄師範大學和平校區','高雄市立中正高級中學']],['highway-north',ndata,nr,['橫山國小','國立高雄師範大學和平校區','高雄市立中正高級中學']],['surface',sdata,sr,['橫山國小','文藻外語大學','大統百貨和平店','國立高雄師範大學和平校區']],['surface-n10',ndat,n10,['橫山國小','國立高雄師範大學和平校區']]]){
  const L=d.landmarks;assert(Array.isArray(L)&&L.length>=40,id+' landmarks '+(L&&L.length));
  assert(/OpenStreetMap/.test(d.landmarkSource||''),id+' landmark source');
  for(const nm of names)assert(L.some(l=>l.name===nm),id+' missing landmark '+nm);
  const ids=new Set();
  for(const l of L){
    assert(KINDS.has(l.kind),id+' kind '+l.kind);assert(!ids.has(l.id),id+' duplicate '+l.id);ids.add(l.id);
    assert(l.s>=0&&l.s<=r.length+1&&l.dist<=(l.poly?460:260),id+' landmark out of range '+l.name);
    assert(l.poly?l.poly.length>=3:Array.isArray(l.at),id+' landmark geometry '+l.name);
  }
  const idx=indexLandmarks(r);
  assert(idx.list.length===L.length&&idx.list.every(l=>l.box&&l.centre),id+' landmark index');
}
// OSM interchanges (routes/interchanges.json, user 2026-12-11): real ramps of 燕巢、仁武、鼎金系統、
// 高雄交流道 in the common frame; never below the ground, joined at their branch points, sane grades.
const ix=JSON.parse(readFileSync(new URL('../routes/interchanges.json',import.meta.url),'utf8'));
for(const nm of ['燕巢交流道','仁武交流道','鼎金系統交流道','高雄交流道']){
  const ramps=ix.strips.filter(s=>s.interchange===nm&&s.kind==='ramp');
  assert(ramps.length>=4,nm+' ramps '+ramps.length);
}
assert(ix.strips.some(s=>s.ways.includes(155021905)&&s.toSurface&&s.toSurface.includes('澄觀路二段')),'仁武 exit to 澄觀路二段');
assert(ix.strips.some(s=>s.ways.includes(155021908)&&s.fromSurface&&s.fromSurface.includes('澄觀路二段')),'仁武 entrance from 澄觀路二段');
const allRoutes=[route,nr,sr,n10],onRoad=(px,pz,py)=>allRoutes.some(r=>{const p=r.project(px,pz,null);if(p.s<0||p.s>r.length)return false;const f=r.frame(p.s);return p.u>=f.left-6&&p.u<=f.outer+6&&Math.abs(f.y-py)<1.5;});
const ends=new Map();let ixGrade=0;
for(const s of ix.strips){
  for(let i=0;i<s.x.length;i++){
    if(s.y[i]<s.groundY[i]-0.05&&i%5===0)assert(onRoad(s.x[i],s.z[i],s.y[i]),'strip '+s.id+' sinks into the ground at '+i);
    if(i)ixGrade=Math.max(ixGrade,Math.abs(s.y[i]-s.y[i-1])/Math.max(0.5,Math.hypot(s.x[i]-s.x[i-1],s.z[i]-s.z[i-1])));
  }
  for(const [node,k] of [[s.from,0],[s.to,s.x.length-1]]){
    const e=ends.get(node);
    if(e)assert(Math.abs(e[0]-s.x[k])<0.05&&Math.abs(e[1]-s.z[k])<0.05&&Math.abs(e[2]-s.y[k])<0.02,'strips do not meet at node '+node);
    else ends.set(node,[s.x[k],s.z[k],s.y[k]]);
  }
}
// 0.12 (was 0.11) since 2026-12-21: with the 鼎金 ramp no longer a 16 m flyover the 國10 mainline west of
// 鼎金 clears 大中一路 (it crossed it at grade before) and the 大中路 on-ramp 25303532 climbs over it
// (~11.7% since its merge is held level with the mainline; not on any route; pending, docs/next-chat.md)
assert(ixGrade<0.12,"interchange grade "+ixGrade);
// user 2026-12-25 (the freeway breaks up before the 高雄 exit): a strip that follows a route had every other
// sample lifted a few cm, and the route's exit lanes beside it fought it in steps; no height zigzag
for(const s of ix.strips){
  let zig=0;
  for(let i=2;i<s.y.length-1;i++){const c1=s.y[i]-(s.y[i-1]+s.y[i+1])/2,c0=s.y[i-1]-(s.y[i-2]+s.y[i])/2;if(c1*c0<0&&Math.abs(c1)>0.01&&Math.abs(c0)>0.01)zig++;}
  assert(zig<3,'strip height zigzag '+s.id+' '+zig);
}
// both freeway routes agree on the mainline deck (one map)
for(let i=0;i<route.n;i+=5){
  if(route.kind[i]!==2)continue;
  const p=nr.project(route.x[i],route.z[i],null);if(p.s<0||p.s>nr.length||Math.abs(p.u)>3)continue;
  const f=nr.frame(p.s);if(nr.kind[f.i]!==2)continue;
  assert(Math.abs(f.y-route.y[i])<0.6,'highway / highway-north deck differ at '+route.s[i]);
}
// One road network (drive-network.js, user 2026-12-11): every route and ramp in one world, drawn once.
const {createNetwork,ROUTE_ORDER}=await import('../drive-network.js');
const {createTerrain}=await import('../drive-terrain.js');
const rd=id=>JSON.parse(readFileSync(new URL(`../routes/${id}/route.json`,import.meta.url),'utf8'));
const net=createNetwork({routes:ROUTE_ORDER.map(id=>({id,data:rd(id),info:ROUTES[id]})),interchanges:ix,terrain:createTerrain(JSON.parse(readFileSync(new URL('../routes/terrain.json',import.meta.url),'utf8')))});
assert(net.roads.length===4+ix.strips.length,'network roads');
const shN=r=>r.shadow.reduce((a,b)=>a+b,0);
assert(shN(net.byId.highway)===0,'highway is never shadowed');
assert(shN(net.byId['highway-north'])>net.byId['highway-north'].n*0.5,'highway-north mainline not drawn once');
assert(shN(net.byId['surface-n10'])>200&&shN(net.byId.surface)>200,'shared surface stretches not drawn once');
const strip=w=>net.roads.find(r=>!r.full&&r.strip.ways.includes(w));
const exitR=strip(155021905),entR=strip(155021908),hwI=net.byId.highway.idx,n10I=net.byId['surface-n10'].idx;
assert(exitR.shadowBy[0]===hwI&&exitR.shadowBy[exitR.n-1]===n10I&&exitR.shadow.some(v=>!v),'仁武 exit: leaves 國10, joins 澄觀路, drawn between');
assert(entR.shadowBy[0]===n10I&&entR.shadowBy[entR.n-1]===hwI,'仁武 entrance: leaves 澄觀路, joins 國10');
// a car on the free middle of the exit ramp is on the ramp only
const km=exitR.n>>1,hereR=net.roadsAt(exitR.x[km],exitR.z[km],exitR.y[km],{dy:1.2});
assert(hereR.length&&hereR[0].road===exitR,'ramp middle belongs to the ramp');
// overlapping ramps are never drawn twice, a shadowed stretch is drawn by an unshadowed road
for(const r of net.roads)for(let i=0;i<r.n;i+=7)if(r.shadow[i])assert(!net.roads[r.shadowBy[i]].shadow[net.roads[r.shadowBy[i]].project(r.x[i],r.z[i],null).i]||r.full,'shadow chain at '+r.id+' '+i);
// the 國10 deck over 平面道路（國10下）is the freeway road itself where one runs there
const ov=net.byId['surface-n10'].overhead;assert(ov.reduce((a,o)=>a+o.hide.reduce((x,y)=>x+y,0),0)>ov.reduce((a,o)=>a+o.pts.length,0)*0.8,'國10 deck drawn twice');
// scooters: ramps and freeway mainlines are cars-only roads
assert(net.roads.filter(r=>!r.full&&r.strip.kind!=='bypass').every(r=>!r.allows.includes('scooter')),'scooter allowed on a ramp');
// 大中一路 eastbound at 鼎金 (user 2026-12-21): its own OSM road (bridge, embankment) as a bypass of
// 平面道路（國10下）, open to scooters, attached to the route's other direction
{const bp=net.roads.find(r=>!r.full&&r.strip.kind==='bypass'&&r.strip.ways.includes(25303535));
  assert(bp&&bp.allows.includes('scooter')&&bp.bypassOf===net.byId['surface-n10'],'大中一路 eastbound bypass');
  const b=net.byId['surface-n10'].bypasses.find(q=>q.road===bp);assert(b&&b.dir===-1&&b.sEnter>b.sLeave,'bypass entry '+JSON.stringify(b&&{d:b.dir,e:b.sEnter,l:b.sLeave}));
  const ow=net.byId['surface-n10'].frame(b.sEnter),ol=net.byId['surface-n10'].frame(b.sLeave);assert(ow.opp>0.9&&ol.opp>0.9,'bypass ends on the two-way road');
  let far=0;for(let i=0;i<bp.n;i++){const p=net.byId['surface-n10'].project(bp.x[i],bp.z[i],null);far=Math.max(far,-p.u);}
  assert(far>200,'bypass follows the real road (south of the interchange) '+far);
  const hi=Math.max(...bp.y.map((y,i)=>y-bp.groundY[i]));assert(hi>6&&hi<12,'bypass bridge height '+hi);}
// 大中一路 eastbound onto 國10 at 鼎金 (user 2026-12-26): a connector along 大中一路 from 平面道路（國10下）
// reaches the on-ramp's start (its end lies 9 m beyond the modelled carriageway), cars and bus only;
// the ramp climbs onto the 高雄支線 viaduct, which stands over 大中一路 (user 2026-12-27: OSM bridge /
// layer, orthophoto), never drawn on it
{const n10=net.byId['surface-n10'],ramp=strip(25303532),cn=net.roads.find(r=>!r.full&&r.strip.kind==='connector'&&r.strip.to==='261763594');
  assert(cn&&ramp&&!cn.allows.includes('scooter'),'大中一路 → 國10 connector');
  const a=n10.project(cn.x[0],cn.z[0],null),fa=n10.frame(a.s);
  assert(Math.abs(cn.y[0]-n10.heightAt(a.s,a.u))<0.15&&a.u>fa.left&&a.u<0,'connector starts on 大中一路 eastbound '+JSON.stringify(a));
  {const c=cn.strip,r=ramp.strip;assert(Math.hypot(c.x.at(-1)-r.x[0],c.z.at(-1)-r.z[0])<0.5&&Math.abs(c.y.at(-1)-r.y[0])<0.05,'connector reaches the ramp');}
  assert(cn.tx.at(-1)*ramp.tx[0]+cn.tz.at(-1)*ramp.tz[0]>0.9,'connector runs on into the ramp');
  const g=strip(1323923798);
  assert(g.shadowBy.every(q=>q<0||!net.roads[q].full)&&Math.min(...g.y.map((y,i)=>y-g.groundY[i]))>8,'高雄支線 over 大中一路 is a viaduct');
  {const r=ramp.strip;let up=0;for(let i=1;i<r.y.length;i++)up=Math.max(up,(r.y[i]-r.y[i-1])/Math.hypot(r.x[i]-r.x[i-1],r.z[i]-r.z[i-1]));
   assert(r.y.at(-1)-r.groundY.at(-1)>8&&up<0.065,'on-ramp climbs onto the viaduct '+up);}}
// the 國10 mainline through 鼎金 (OSM bridge, layer 1–2) stands on its viaduct in both directions
// (user 2026-12-27; the strips once lost their OSM tags and lay at grade)
for(const w of [383444253,277512395,1323923798,625705848,625705854,625705853,564730367,340081690,277512778]){
  const g=strip(w),lo=Math.min(...g.y.map((y,i)=>y-g.groundY[i]));assert(lo>4,'國10 at 鼎金 on the ground '+w+' '+lo);}
// campuses passed (user 2026-12-12): OSM footprints become landmarks of routes passing within 1.4 km
{
  const {addCampusLandmarks}=await import('../drive-landmarks.js');
  const {createBasemap}=await import('../drive-basemap.js');
  const cs=JSON.parse(readFileSync(new URL('../routes/campuses.json',import.meta.url),'utf8')).campuses;
  const stu=cs.find(c=>c.id==='stu'),nk=cs.find(c=>c.id==='nkust-jiangong');
  assert(stu&&stu.buildings.length>=8&&nk&&nk.buildings.length>=20,'campus footprints missing');
  assert([...stu.buildings,...nk.buildings].every(b=>b.poly.length>=3&&b.levels>=1&&b.levels<=20),'bad campus building');
  const d=JSON.parse(readFileSync(new URL('../routes/highway/route.json',import.meta.url),'utf8'));
  assert(addCampusLandmarks(d,cs)===2,'highway should pass both campuses');
  const l=d.landmarks.find(l=>l.id==='campus:stu');assert(l.dist<50&&l.kind==='university','樹德 landmark '+l.dist);
  // 2D base map: districts from Overture/OSM division areas
  const bm=createBasemap(JSON.parse(readFileSync(new URL('../routes/basemap.json',import.meta.url),'utf8')));
  assert(bm.districtAt(0,0)==='燕巢區','gate district '+bm.districtAt(0,0));
  assert(bm.districtAt(route.x[route.n-1],route.z[route.n-1])==='苓雅區','Heping district '+bm.districtAt(route.x[route.n-1],route.z[route.n-1]));
}
// Plan B (user 2026-12-12): single-route rendering + switchable 仁武 interchange ramps only.
{
  const snet=createNetwork({routes:ROUTE_ORDER.map(id=>({id,data:rd(id),info:ROUTES[id]})),interchanges:ix,terrain:createTerrain(JSON.parse(readFileSync(new URL('../routes/terrain.json',import.meta.url),'utf8'))),singleRoute:true});
  assert(snet.singleRoute===true&&snet.routes.length===4,'singleRoute flag / routes');
  const ramps=snet.roads.filter(r=>!r.full);
  assert(ramps.length===4&&ramps.every(r=>r.switchRamp&&!r.allows.includes('scooter')),'singleRoute switchable ramps '+ramps.length);
  for(const r of snet.routes){
    assert(r.shadow.every(v=>v===0),'singleRoute must never shadow main route '+r.id);
    const act=snet.activeRoadsFor(r,r,0);
    assert(act.filter(x=>x.full).length===1&&act[0]===r,'activeRoadsFor main route '+r.id);
  }
  // surface-n10 keeps its 國10 overhead viaducts 100% visible (no highway route rendered over it)
  assert(snet.byId['surface-n10'].overhead.every(o=>o.hide.every(v=>v===0)),'singleRoute hid surface-n10 overhead');
  // highway and highway-north keep their ghosts (straight mainline continuations)
  assert(snet.byId.highway.ghosts.length===4&&snet.byId['highway-north'].ghosts.length===4,'singleRoute dropped ghosts');
  // 仁武 exit ramps on highway (right side -> surface-n10) and entrance ramps on surface-n10 (left side -> highway/highway-north)
  const hwEx=snet.byId.highway.exitRamps.find(e=>e.dir===1);
  assert(hwEx&&hwEx.side===1&&hwEx.targetRoute===snet.byId['surface-n10'],'highway 仁武 exit '+JSON.stringify(hwEx&&{side:hwEx.side,t:hwEx.targetRoute.id}));
  const n10S=snet.byId['surface-n10'].exitRamps.find(e=>e.dir===1),n10N=snet.byId['surface-n10'].exitRamps.find(e=>e.dir===-1);
  assert(n10S&&n10S.side===-1&&n10S.targetRoute===snet.byId.highway,'surface-n10 south 仁武 entrance');
  assert(n10N&&n10N.side===-1&&n10N.targetRoute===snet.byId['highway-north'],'surface-n10 north 仁武 entrance');
  // while on a ramp, activeRoadsFor swaps from origin route (first half) to target route (second half), never both at once
  const rExit=hwEx.ramp;
  const firstHalf=snet.activeRoadsFor(rExit,snet.byId.highway,rExit.length*0.2);
  const secondHalf=snet.activeRoadsFor(rExit,snet.byId.highway,rExit.length*0.6);
  assert(firstHalf.filter(x=>x.full).length===1&&firstHalf[0]===snet.byId.highway,'ramp first half main route');
  assert(secondHalf.filter(x=>x.full).length===1&&secondHalf[0]===snet.byId['surface-n10'],'ramp second half main route');
  // Every switchable ramp stays flush with its origin/destination decks (zero floor-clipping), has
  // smooth grade, visible road surface & concrete parapets, and gore markings on its main routes.
  for(const r of ramps){
    assert(r.iLeave>0&&r.iJoin<r.n-1&&r.iJoin>r.iLeave+15,'ramp leave/join '+r.id);
    for(let i=0;i<=r.iLeave;i++){
      const p=r.fromRoute.project(r.x[i],r.z[i],null),f=r.fromRoute.frame(Math.max(0,Math.min(r.fromRoute.length,p.s)));
      assert(Math.abs(r.y[i]-f.y)<0.02,'ramp sinks/steps on origin deck '+r.id+' i='+i+' dy='+(r.y[i]-f.y));
    }
    for(let i=r.iJoin;i<r.n;i++){
      const p=r.targetRoute.project(r.x[i],r.z[i],null),f=r.targetRoute.frame(Math.max(0,Math.min(r.targetRoute.length,p.s)));
      assert(Math.abs(r.y[i]-f.y)<0.02,'ramp steps on target deck '+r.id+' i='+i+' dy='+(r.y[i]-f.y));
    }
    let mg=0,bothRails=0;
    for(let i=1;i<r.n;i++)mg=Math.max(mg,Math.abs(r.y[i]-r.y[i-1])/(r.s[i]-r.s[i-1]));
    assert(mg<0.095,'ramp grade '+r.id+' '+mg);
    for(let i=r.iLeave+4;i<=r.iJoin-8;i++){
      assert(!r.flags.skipSurface[i],'ramp surface missing at '+r.id+' i='+i);
      if(!r.flags.noRailL[i]&&!r.flags.noRailR[i])bothRails++;
    }
    assert(bothRails>=10,'ramp missing parapets '+r.id+' bothRails='+bothRails);
  }
  assert(snet.byId.highway.gores.length>=2&&snet.byId['highway-north'].gores.length>=2&&snet.byId['surface-n10'].gores.length>=4,'gore markings');
  // Overhead gantry sign boards (1 km, 500 m, LED CMS, exit/enter, and mid-ramp gantries)
  assert(snet.byId.highway.overheadGantries.some(g=>g.kind==='cms')&&snet.byId.highway.overheadGantries.filter(g=>g.kind==='hw-advance').length>=4,'highway overhead gantries');
  assert(snet.byId['highway-north'].overheadGantries.some(g=>g.kind==='hw-exit'),'highway-north overhead gantries');
  assert(snet.byId['surface-n10'].overheadGantries.filter(g=>g.kind==='sf-advance'||g.kind==='sf-enter').length>=4,'surface-n10 overhead gantries');
  assert(ramps.every(r=>Array.isArray(r.overheadGantries)&&r.overheadGantries.length===1),'ramp overhead gantries');
  // Highway city approach uses 中正一路 -> 五福一路 -> 和平一路 (user 2026-12-13), not 輔仁路/四維路
  for(const id of ['highway','highway-north']){
    const nms=snet.byId[id].data.names.map(x=>x.name);
    assert(nms.includes('中正一路')&&nms.includes('五福一路')&&nms.includes('和平一路')&&!nms.includes('輔仁路')&&!nms.includes('四維一路'),id+' city route '+nms);
  }
  // Climbing entrance ramps stay laterally clear of the freeway deck while below deck height (zero floor-clipping)
  // and have smooth sample spacing (no projection-hint jumps).
  for(const r of ramps.filter(x=>x.y[x.n-1]>x.y[0]+1.5)){
    for(let i=1;i<r.n;i++)assert(Math.hypot(r.x[i]-r.x[i-1],r.z[i]-r.z[i-1])<8.0,'ramp jump '+r.id+' i='+i);
    for(let i=r.iLeave+8;i<r.iJoin;i++){
      const p=r.targetRoute.project(r.x[i],r.z[i],null),f=r.targetRoute.frame(Math.max(0,Math.min(r.targetRoute.length,p.s)));
      if(r.y[i]-f.y<-0.15)assert(Math.abs(p.u)>=f.outer+1.5,'climbing ramp under freeway deck '+r.id+' i='+i+' u='+p.u);
    }
  }
}
// Unified world (user 2026-12-13): all 3 routes in one world, Renwu ramps on 澄觀路 inner side with zero jumps,
// cross-route switchZones at 台22/鳳東/民族, and 嘉保路 forced 2 lanes each way.
{
  const uRamps=net.roads.filter(r=>r.switchRamp);
  assert(uRamps.length===4,'unified switchRamps '+uRamps.length);
  for(const r of uRamps){
    for(let i=1;i<r.n;i++)assert(Math.hypot(r.x[i]-r.x[i-1],r.z[i]-r.z[i-1])<8.0,'unified ramp jump '+r.id+' i='+i);
  }
  assert(net.byId['surface-n10'].exitRamps.every(e=>e.side===-1)&&net.byId['surface-n10'].exitRamps.length===2,'unified Renwu inner-side ramps on 澄觀路');
  assert(net.byId['surface-n10'].switchZones.length>=4&&net.byId.surface.switchZones.length>=3,'unified cross-route switchZones');
  assert(net.byId['highway-north'].frame(19000).lanes>=1.95,'嘉保路 northbound must be 2 lanes');
  // 燕巢交流道 integration (user 2026-12-20): off-route strips marked bgOnly (air wall),
  // 國10 eastbound mainline aligned flush to highway deck, bridge phantom stubs suppressed.
  const ycStrips=net.roads.filter(r=>!r.full&&r.strip.interchange==='燕巢交流道');
  assert(ycStrips.length>=15&&ycStrips.every(r=>r.bgOnly===true),'燕巢 off-route strips must be bgOnly');
  const ebMain=net.byId['ix:277513832-1674673293'],pEb=net.byId.highway.project(ebMain.x[0],ebMain.z[0],null);
  assert(Math.abs(ebMain.y[0]-net.byId.highway.frame(pEb.s).y)<0.1,'國10 eastbound height step');
  const hnShift=net.byId['highway-north'].length-24705.6;   // distances read on the 24705.6 m line
  const stubs=net.byId['highway-north'].junctions.filter(j=>Math.abs(j.s-18856-hnShift)<25||Math.abs(j.s-18964-hnShift)<25);
  assert(stubs.length&&stubs.every(j=>j.skipStub),'燕巢 bridge stubs');
}
// 中正一路 / 五福一路 (user 2026-12-22): one centre line for 國道 and 國道北上, reviewed junctions,
// each signal junction one clock in both directions
{
  const D=net.byId.highway,N=net.byId['highway-north'],nm=(r,i)=>r.data.names[r.data.samples.name[i]].name;
  let count=0;
  for(let i=0;i<D.n;i++){
    if(!['中正一路','五福一路'].includes(nm(D,i))||D.x[i]>-7060||D.x[i]<-8780)continue;
    const p=N.project(D.x[i],D.z[i],null),f=N.frame(p.s);count++;
    assert(Math.abs(p.u)<0.3,'中正/五福 centre lines apart '+p.u+' at '+D.s[i]);
    assert(Math.abs(f.lanes-D.frame(D.s[i]).lanes)<0.35&&Math.abs(f.island-D.cs.island[i])<0.8,'中正/五福 cross-sections differ at '+D.s[i]);
    assert(N.flags.skipSurface[N.indexAt(p.s)]&&!D.flags.skipSurface[i],'中正/五福 not drawn exactly once at '+D.s[i]);
  }
  assert(count>400,'中正/五福 samples '+count);
  for(const place of ['輔仁路','正言路','福德二路／福德三路','福安路','大順三路','凱旋路','五福一路41巷']){
    const a=D.junctions.filter(j=>j.place===place),b=N.junctions.filter(j=>j.place===place);
    assert(a.length===1&&b.length===1&&a[0].signal&&b[0].signal,'signal junction '+place);
    for(let t=0;t<200;t+=5)assert(signalPhase(a[0],t).state===signalPhase(b[0],t).state,'two clocks at '+place);
  }
  // Heping gate (user 2026-12-22: 修和平校門口的轉角): both directions on one bend, 和平一路 runs on
  // south as the third arm, and no sidewalk of either route lies on the other's pavement
  let bend=0;
  for(let i=0;i<N.n&&N.s[i]<60;i++){
    const p=D.project(N.x[i],N.z[i],null);bend++;
    assert(Math.abs(p.u)<0.3,'gate bend lines apart '+p.u+' at '+N.s[i]);
    assert(N.flags.skipSurface[i],'gate bend drawn twice at '+N.s[i]);
  }
  assert(bend>10,'gate bend samples '+bend);
  const gD=D.junctions.filter(j=>j.place==='和平校門'),gN=N.junctions.filter(j=>j.place==='和平校門');
  assert(gD.length===1&&gN.length===1&&gD[0].signal&&gN[0].signal&&gD[0].legsGeo.length===1,'gate junction');
  for(let t=0;t<200;t+=5)assert(signalPhase(gD[0],t).state===signalPhase(gN[0],t).state,'two clocks at the gate');
  assert(D.junctions.find(j=>j.place==='大順三路').legsGeo.length===4&&D.junctions.find(j=>j.place==='凱旋路').legsGeo.length===3,'legs of the two large junctions');
}
// Heping campus at the route end (user 2026-12-22: buildings inside were not aligned): the volumes seen
// from the drive are those of campuses/heping/campus.json, moved by the gate link offset, on level ground
{
  const {addCampusLandmarks,hepingCampus}=await import('../drive-landmarks.js');
  const {createTerrain}=await import('../drive-terrain.js');
  const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
  const src=read('campuses/heping/campus.json'),h=hepingCampus(src,CAMPUSES.heping.offset),T=createTerrain(read('routes/terrain.json'));
  assert(h.buildings.length===src.buildings.length&&h.buildings.length>15,'Heping buildings '+h.buildings.length);
  h.buildings.forEach((b,k)=>b.poly.forEach(([x,z],i)=>{const [cx,cz]=toCampus('heping',x,z,'highway'),q=src.buildings[k].ring[i];assert(Math.hypot(cx-q[0],cz-q[1])<0.01,'Heping building off its campus place '+b.name);}));
  const far=T.heightAt(-8000,16000);T.flatten(h.outline,7.88);
  for(const b of h.buildings)for(const [x,z] of b.poly)assert(Math.abs(T.heightAt(x,z)-7.88)<1e-6,'Heping ground not level at '+b.name);
  assert(T.heightAt(-8000,16000)===far,'flatten reaches too far');
  for(const id of ['highway','highway-north','surface','surface-n10']){
    const d=read(ROUTES[id].file.slice(2));addCampusLandmarks(d,[h]);
    const own=d.landmarks.filter(l=>l.name===h.name);
    assert(own.length===1&&own[0].buildings&&!d.landmarks.some(l=>l.id==='w179163373'),'Heping campus drawn twice on '+id);
    if(!id.startsWith('highway'))continue;   // 和平一路 here is drawn by 國道
    const r=createRoute(d);
    for(const b of h.buildings)assert(b.poly.every(([x,z])=>r.clearance(x,z)>0.3),'Heping building on the road '+b.name);
  }
}
// 燕巢校門 (user 2026-12-22: 校門口不該長這樣): one divided 校區聯絡道 for all four routes; out west of the
// 警衛室 and in east of it, through the campus page's own two gates; its forecourt data are the campus's
{
  const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
  const gate=read('routes/yanchao-gate.json'),campus=read('data/campus.json'),H=createRoute(read('routes/highway/route.json'));
  campus.gatehouse.gates.forEach((g,k)=>{const [x,z]=toCampus('yanchao',...gate.gatehouse.gates[k],'highway');assert(Math.hypot(x-g[0],z-g[1])<0.02,'gate data off the campus');});
  for(const id of ['highway','highway-north','surface','surface-n10']){
    const r=createRoute(read(ROUTES[id].file.slice(2))),north=id==='highway-north',S=d=>north?r.length-d:d;
    for(let d=2;d<440;d+=8){
      const f=r.frame(S(d)),p=H.project(f.x,f.z,null);
      assert(Math.abs(p.u)<0.35,'gate road drawn apart '+id+' '+d+' '+p.u);
      if(d<420)assert(f.island>1.5&&f.sidewalk<0.1,'gate road not divided '+id+' '+d);
    }
    const f=r.frame(S(1)),u=f.ownA+f.laneW/2,x=f.x-f.tz*u,[gx]=gate.gatehouse.gates[north?1:0];
    assert(Math.abs(x-gx)<1.6,'lane misses its gate '+id+' '+x+' '+gx);
    assert(!r.flags.box[r.indexAt(S(3))]&&r.flags.box[r.indexAt(S(25))]&&!r.flags.box[r.indexAt(S(60))],'forecourt '+id);
  }
  const heping=read('campuses/heping/campus.json');
  assert(heping.sheds.length===2,'Heping 車棚');
  // (user 2026-12-22) the north 車棚 runs on to the gate; neither shed stands in the gate road
  const [north,south]=heping.sheds.map(s=>s.ring);
  assert(Math.max(...north.map(p=>p[1]))>-22&&Math.max(...north.map(p=>p[1]))<-18,'north shed does not reach the gate');
  assert(Math.min(...south.map(p=>p[1]))>-7,'south shed in the gate road');
  // 高雄市文化中心 across the road: nothing of it on the carriageway of any route
  const cc=read('routes/culture-center.json');
  for(const id of ['highway','highway-north','surface','surface-n10']){
    const data=read(ROUTES[id].file.slice(2)),r=createRoute(data);
    assert(data.landmarks.some(l=>l.id===cc.landmark),'no 文化中心 on '+id);
    for(const ring of [cc.site,cc.main.ring,cc.entrance,cc.forecourt,cc.parking,cc.scooters,cc.strip,...cc.grass,...cc.annexes.map(a=>a.ring)])
      for(let i=0;i<ring.length;i++)for(let k=0;k<8;k++){const a=ring[i],b=ring[(i+1)%ring.length],x=a[0]+(b[0]-a[0])*k/8,z=a[1]+(b[1]-a[1])*k/8;const q=r.project(x,z,null),f=r.frame(q.s);assert(Math.hypot(f.x-x,f.z-z)>(q.u>0?f.outer:-f.left)+1,'文化中心 on the road '+id+' '+x+' '+z+' '+q.u);}
  }
}
// 仁武 (user 2026-12-22): three lanes; the inner one is the ramp's lane, so two pass beside a ramp; no lane under a ramp's climbing body
{
  const C=ndat.carriageways,nr=net.byId['surface-n10'];
  assert(C&&C.own.b.length===C.opp.b.length,'surface-n10 carriageways');
  for(let i=n10.indexAt(11120);i<n10.indexAt(12980);i++){
    assert(n10.cw[i]&&n10.lanes[i]>=2&&n10.lanesOpp[i]>=2&&n10.lanes[i]<=5&&n10.lanesOpp[i]<=5,'仁武 lanes at '+n10.s[i]);
    assert(n10.cs.ownA[i]>1&&n10.cs.oppA[i]>1,'仁武 carriageways overlap at '+n10.s[i]);
  }
  for(const [s,own,opp] of [[11160,3,3],[11400,2,2],[11600,3,3],[11850,4,4],[11980,3,5],[12250,3,5],[12460,3,2],[12620,2,2],[12850,3,3]]){const f=n10.frame(s);assert(f.lanes===own&&f.lanesOpp===opp,`仁武 ${s}: ${f.lanes}/${f.lanesOpp} lanes`);}
  // the rest of 國10下 (user 2026-12-22): three lanes each way all along, from the end of the undivided stretch to 鼎金
  for(let s=6724;s<16420;s+=4){
    if(s>11020&&s<13090)continue;
    const f=n10.frame(s);
    assert(f.cw&&f.lanes===3&&f.lanesOpp===3,`國10下 ${s}: ${f.lanes}/${f.lanesOpp} lanes`);
    for(const dir of [1,-1]){const u=laneOffsets(f,dir);assert(u.length===3&&u[0]-f.laneW/2>=(dir>0?f.island:f.islandOpp)/2-0.1&&u[0]>1.6,`國10下 ${s}: inner lane on the island`);}
    assert(n10.rampLaneAt(s,1)===null&&n10.rampLaneAt(s,-1)===null,'ramp lane outside 仁武');
  }
  assert(!n10.frame(6600).cw&&!n10.frame(16500).cw&&!n10.frame(17600).cw,'國10下 lanes end at 和平路 / 鼎金');
  for(const q of C.ramp){
    const r=net.roads.find(r=>!r.full&&r.strip.ways.includes(q.way));
    {
      const e=q.kind==='enter'?0:r.n-1,p=nr.project(r.x[e],r.z[e],null),f=nr.frame(p.s),inner=laneOffsets(f,q.dir)[0];
      assert(Math.sign(p.u)===q.dir&&Math.abs(Math.abs(p.u)-inner)<0.6,`ramp ${q.way} is not the inner lane: ${p.u.toFixed(1)} vs ${inner.toFixed(1)}`);
    }
    for(let i=0;i<r.n;i++){
      const p=nr.project(r.x[i],r.z[i],null),f=nr.frame(p.s),dy=r.y[i]-f.y,au=Math.abs(p.u);
      if(dy<0.5||dy>5||p.s<11050||p.s>13060)continue;
      assert(au+3.4<(p.u>0?f.ownA:f.oppA)+0.6,`ramp ${q.way} stands on a lane at ${p.s.toFixed(0)}: ${(au+3.4).toFixed(1)} vs ${(p.u>0?f.ownA:f.oppA).toFixed(1)}`);
    }
  }
}
// 國10 acceleration lanes at 仁武 end where the orthophoto's dashes end (user 2026-12-22), inside the parapet
for(const [id,s1] of [['ix:155021906-759519562',13070],['ix:155021908-275625586',11010]]){
  const st=net.byId[id],q=net.byId['surface-n10'].project(st.x[st.iMerge],st.z[st.iMerge],null);
  assert(Math.abs(q.s-s1)<12,`${id} acceleration lane ends at ${q.s.toFixed(0)}`);
  assert(st.frame(st.s[st.iMerge]).limit>=80&&st.frame(60).limit===50,id+' speed limit');
  for(let i=st.iJoin+7;i<=st.iMerge;i++){
    const p=st.targetRoute.project(st.x[i],st.z[i],null),f=st.targetRoute.frame(p.s),c=Math.abs(p.u)-f.ownB,e=(p.u>0?st.cs.outer[i]:-st.cs.left[i]);
    assert(c>1.3&&c<3&&e>1.2&&!st.shadow[i],`${id} lane at ${i}: ${c.toFixed(2)} ${e.toFixed(2)}`);
  }
}
// the 14.1 km junction is one divided street with four slip lanes, not streets on top of each other (user 2026-12-22)
{
  const js=net.byId['surface-n10'].junctions.filter(j=>j.s>13990&&j.s<14150);
  assert(js.length===1&&js[0].legsGeo.length===2&&js[0].slipsGeo.length===4&&js[0].signal,'14.1 km junction '+js.map(j=>j.s));
}
// three more wide divided streets that OSRM gave as two streets side by side (user 2026-12-25): one box each;
// at 11.9 km a divided diagonal street and two right-turn lanes belong to the same box
{
  const r=net.byId['surface-n10'];
  for(const [s0,s1,legs,slips] of [[11760,12020,3,2],[20540,20640,2,0],[23530,23620,2,0]]){
    const js=r.junctions.filter(j=>j.s>s0&&j.s<s1);
    assert(js.length===1&&js[0].signal&&js[0].divided&&js[0].legsGeo.length===legs&&js[0].slipsGeo.length===slips,'one junction at '+s0+': '+js.map(j=>j.s));
    for(const g of js[0].legsGeo)assert(g.crossHalf>=12,'narrow street at '+s0);
  }
  // the same on the 德民新橋 route and at 21.1 km, whose arms are out of line; at 11.3 km our route turns (user 2026-12-26)
  for(const [id,s0,s1] of [['surface',11290,11380],['surface',20130,20240],['surface',21050,21150],['surface',23120,23220],['surface-n10',21450,21560]]){
    const js=net.byId[id].junctions.filter(j=>j.s>s0&&j.s<s1);
    assert(js.length===1&&js[0].signal&&js[0].divided&&js[0].legsGeo.length===2,id+' one junction at '+s0+': '+js.map(j=>j.s));
  }
  // 橫山路: the 樹德科大 gate, a T and the 嘉保路 junction are the same three signals on all four routes (user 2026-12-27)
  for(const id of ['highway','highway-north','surface','surface-n10'])for(const [x,z] of [[-3002.6,1872.9],[-3640,2284.4],[-3723,2340]]){
    const R=net.byId[id],js=R.junctions.filter(j=>Math.hypot(R.x[j.i]-x,R.z[j.i]-z)<40);
    assert(js.length===1&&js[0].signal&&js[0].legsGeo.filter(l=>!l.skip).length===1,id+' one junction at '+x+': '+js.map(j=>j.s));
    const own=net.byId.highway.junctions.find(j=>Math.hypot(net.byId.highway.x[j.i]-x,net.byId.highway.z[j.i]-z)<40);
    if(x===-3723)assert(!js[0].skipStub&&js[0].divided&&js[0].legsGeo.find(l=>!l.skip).len>=300,id+' 義大路 is a whole road, no short stub');
    assert((js[0].phaseS??js[0].s)===(own.phaseS??own.s),id+' shares the signal clock at '+x);
  }
  // 國道北上 turns the 嘉保路 corner on the road that is drawn there, not across its sidewalk (user 2026-12-27)
  {const H=net.byId.highway,N=net.byId['highway-north'];
   for(let i=N.indexAt(19400);i<N.indexAt(19700);i++)assert(Math.abs(H.project(N.x[i],N.z[i],null).u)<0.4,'highway-north leaves the drawn road at '+N.s[i]);}
  // station entrances stand beside the roads, never on one (捷運文化中心站 stood across 中正一路)
  for(const id of Object.keys(net.byId))for(const l of net.byId[id].landmarks||[])if(l.kind==='station'&&!l.foreign){
    assert(net.byId[id].clearance(...l.at)>3,id+' '+l.name+' stands on a road');
  }
}
// 國10 stands on columns above 國10下 (user 2026-12-22): on the planted island or beside the road, never on a lane or in a junction
{
  const hw=net.byId.highway,nr=net.byId['surface-n10'],at=[];
  for(let i=0;i<hw.n-1;i++){
    if(hw.flags.noPier[i]||hw.flags.skipSurface[i]||(hw.shadow&&hw.shadow[i])||(hw.s[i]%30)>=hw.s[i+1]-hw.s[i])continue;
    const p=nr.project(hw.x[i],hw.z[i],null);
    if(p.s<7050||p.s>16300||Math.abs(p.u)>40||hw.y[i]-nr.frame(p.s).y<4)continue;
    const cols=pierColumns(hw,i,hw.cs.left[i],hw.cs.outer[i],hw.cs.opp[i]>0.5,net.onLowerRoad);
    if(cols.length)at.push(p.s);
    for(const u of cols){
      const [x,z]=hw.point(i,u),q=nr.project(x,z,p.s),f=nr.frame(q.s),half=(q.u>=0?f.island:f.islandOpp)/2;
      const onIsland=Math.abs(q.u)<half-1&&(!f.box||f.rampBox),beside=q.u>f.outer+1||q.u<f.left-1;
      assert(onIsland||beside,`國10 column on 國10下 at ${q.s.toFixed(0)} u ${q.u.toFixed(1)}`);
      // beside a 仁武 ramp opening the island goes on: clear of the ramp's own lanes (user 2026-12-25)
      for(const r of net.roads)if(!r.full&&r.kind!=='mainline')for(let k=0;k<r.n;k++)if(r.y[k]<hw.y[i]-1&&Math.hypot(r.x[k]-x,r.z[k]-z)<Math.max(-r.cs.left[k],r.cs.outer[k])+1.5)
        throw new Error(`國10 column on ramp ${r.id} at ${q.s.toFixed(0)}`);
    }
  }
  at.sort((a,b)=>a-b);
  assert(at.length>220,'國10 columns above 國10下: '+at.length);
  for(let k=1;k<at.length;k++)assert(at[k]-at[k-1]<110,`國10 without columns ${at[k-1].toFixed(0)}-${at[k].toFixed(0)}`);
}
// Ramps of our own routes onto the freeway at 鼎金 and 燕巢 (user 2026-12-23): the ramp lies beside the
// freeway's lanes, the paving never steps, and the lanes last as long as on the orthophoto.
{
  const {createNetwork,ROUTE_ORDER,LANE_MERGES}=await import('../drive-network.js'),{createTerrain}=await import('../drive-terrain.js');
  const J=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
  const net=createNetwork({routes:ROUTE_ORDER.map(id=>({id,data:J(`routes/${id}/route.json`),info:ROUTES[id]})),interchanges:J('routes/interchanges.json'),terrain:createTerrain(J('routes/terrain.json'))});
  const strip=id=>net.roads.find(r=>r.id==='ix:'+id);
  assert(LANE_MERGES.length===3,'three merges');
  for(const m of LANE_MERGES){
    const R=net.byId[m.route],H=strip(m.host),D=m.down&&strip(m.down),name=m.route+' '+m.host;
    const at=xz=>R.indexAt(R.project(...xz,null).s),iSolid=at(m.solid),iTip=at(m.tip),iEnd=m.end?at(m.end):R.indexAt(R.project(H.x[H.n-1],H.z[H.n-1],null).s);
    // paving edge of what is drawn beyond the freeway, in the route's u
    const right=i=>{let e=R.flags.skipSurface[i]?-99:R.drawOuter[i];for(const Q of [H,D]){if(!Q)continue;const p=Q.project(R.x[i],R.z[i],null);if(p.s<=0||p.s>=Q.length-0.01||Q.flags.skipSurface[p.i])continue;e=Math.max(e,Q.drawOuter[p.i]-p.u);}return e;};
    for(let i=iTip-20;i<iEnd+4;i++){
      assert(Math.abs(right(i+1)-right(i))<1.1,`${name}: paving steps at ${R.s[i].toFixed(0)} ${right(i).toFixed(1)} -> ${right(i+1).toFixed(1)}`);
      const Q=D&&H.project(R.x[i],R.z[i],null).s>=H.length-0.01?D:H,p=Q.project(R.x[i],R.z[i],null),f=Q.frame(p.s);
      if(i>=iTip&&i<iSolid){
        assert(Math.round(R.lanes[i])===m.ramp&&R.cs.ownA[i]>f.ownB-p.u-0.05,`${name}: the ramp's lanes on the freeway's at ${R.s[i].toFixed(0)}`);
        assert(Math.abs(f.y-R.y[i])<0.05,`${name}: ramp and freeway not level at ${R.s[i].toFixed(0)}`);
      }
    }
    // a car keeps its place: the outermost lane before and after the lanes are counted together
    const o=s=>{const f=R.frame(s);return laneOffsets(f).at(-1);};
    assert(Math.abs(o(R.s[iSolid])-o(R.s[iSolid-1]))<0.8,name+': the lane jumps where the solid line ends');
    if(m.end){const w=i=>{const Q=D||H,p=Q.project(R.x[i],R.z[i],null);return R.cs.outer[i]-(Q.frame(p.s).outer-p.u);},iT=at(m.taper);
      assert(w(iT)>3.3,name+': acceleration lane too narrow where its taper begins');assert(w(iEnd-6)>0.05&&w(iEnd+7)<(D?0.3:2.2),name+': acceleration lane ends elsewhere than on the photo');}
  }
}
// Exits as on the NLSC 2024 orthophoto (user 2026-12-25): deceleration lanes and exit lanes start and end
// where the photo shows them, every lane is paved and level, and nothing covers the paving at 鼎金.
{
  const {DECEL_LANES,LANE_EXITS}=await import('../drive-network.js'),hw=net.byId.highway,hn=net.byId['highway-north'],ixr=id=>net.roads.find(r=>r.id==='ix:'+id);
  const paved=(R,s,u)=>{const f=R.frame(s),x=f.x-f.tz*u,z=f.z+f.tx*u;return net.roads.some(r=>{const p=r.project(x,z,null);if(p.s<-2||p.s>r.length+2)return false;const i=Math.min(r.n-2,r.indexAt(Math.max(0,Math.min(r.length,p.s)))),t=Math.max(0,Math.min(1,(p.s-r.s[i])/(r.s[i+1]-r.s[i])));if(r.flags.skipSurface[i])return false;
    const L=r.drawLeft||r.cs.left,O=r.drawOuter||r.cs.outer;return Math.abs(r.frame(Math.max(0,Math.min(r.length,p.s))).y-f.y)<0.25&&p.u>=L[i]+(L[i+1]-L[i])*t-0.1&&p.u<=O[i]+(O[i+1]-O[i])*t+0.1;});};
  for(const [id,m] of Object.entries(DECEL_LANES)){
    const R=ixr(id),Q=net.byId[m.route],at=xz=>Q.project(...xz,null).s,s0=at(m.start),sS=at(m.solid),s1=Q.project(R.x[R.iLeave],R.z[R.iLeave],null).s;
    assert(sS-s0>100&&Math.abs(Q.project(R.x[0],R.z[0],null).s-s0)<3,id+': deceleration lane starts elsewhere than on the photo');
    for(let s=s0+6;s<s1;s+=4){const f=Q.frame(s),p=R.project(f.x-f.tz*(f.ownB+1.5),f.z+f.tx*(f.ownB+1.5),null),g=R.frame(p.s);
      assert(paved(Q,s,f.ownB+0.5)&&paved(Q,s,f.outer+(s-s0>100?0.6:-0.2)),id+': gap in the paving at '+Math.round(s));
      assert(Math.abs(g.y-f.y)<0.12,id+': step at '+Math.round(s));}
    assert([hw,hn].some(r=>(r.accelDashes||[]).some(d=>Math.abs(d.s1-d.s0-(sS-s0))<4)),id+': dashes missing');
  }
  { const m=LANE_EXITS.kaohsiung,K=ixr(m.ramp),at=xz=>hw.project(...xz,null).s,sS=at(m.solid);
    assert(Math.round(hw.frame(sS-8).lanes)===5&&Math.round(hw.frame(sS+8).lanes)===4,'高雄: five lanes to the split, four behind it');
    assert(Math.abs(hw.frame(sS-8).ownA-hw.frame(sS+8).ownA)<0.1,'高雄: the lanes that go on must not shift');
    for(let s=20250;s<20480;s+=4){const f=hw.frame(s),i=hw.indexAt(s);for(let u=f.ownA;u<=f.outer;u+=1.5)assert(paved(hw,s,u),'高雄: unpaved at '+s+' '+u);}
    for(let s=60;s<200;s+=4){const f=K.frame(s);assert(paved(K,s,f.ownA+0.5)&&paved(K,s,Math.min(f.ownB,f.outer)-0.4),'高雄 ramp unpaved at '+s);}
    assert(hw.laneExits.some(e=>e.road===K&&e.uMin),'高雄: lane 5 leads to the ramp'); }
  // two lanes leave (user 2026-12-25): 鼎金 國10 to 國1 (2 go on), 國1 to 中正一路 (3 go on)
  { const {TWO_LANE_EXITS}=await import('../drive-network.js');
    for(const m of TWO_LANE_EXITS){
      const at=xz=>hw.project(...xz,null).s,sO=at(m.open),sF=at(m.full),sS=at(m.solid),name=m.main===2?'鼎金':'中正一路';
      const e=hw.laneExits.find(q=>Math.abs(q.s-sS)<5);assert(e&&e.main===m.main&&e.uMax!==undefined,name+': the freeway lanes go on');
      assert(Math.round(hw.frame(sO-30).lanes)===m.main+1&&Math.round(hw.frame(sF+10).lanes)===m.main+2&&Math.round(hw.frame(sS-8).lanes)===m.main+2&&Math.round(hw.frame(sS+8).lanes)===2,name+': lane counts '+[sO-30,sF+10,sS-8,sS+8].map(s=>hw.frame(s).lanes));
      for(let s=at(m.take)-40;s<sS+60;s+=4){const f=hw.frame(s),a=s<sS?f.ownA:f.ownA;for(let u=a;u<=f.outer-0.2;u+=1.2)assert(paved(hw,s,u),name+': unpaved at '+Math.round(s)+' '+u.toFixed(1));}
      for(let s=sS;s<sS+30;s+=4){const f=hw.frame(s),p=e.road.project(f.x,f.z,null),g=e.road.frame(p.s);assert(Math.abs(g.y-f.y)<0.15,name+': the freeway beside the ramp is not level at '+Math.round(s));}
      for(let s=at(m.take)-60;s<sS+200;s+=4){const a=hw.frame(s),b=hw.frame(s+4);if(s<sS-6||s>sS+2)assert(Math.abs(a.ownA-b.ownA)<1,name+': the lanes jump at '+Math.round(s)+' '+(b.ownA-a.ownA).toFixed(2));}
    } }
  { const m=LANE_EXITS.yanchao,at=xz=>hn.project(...xz,null).s,sO=at(m.open),sF=at(m.full),sS=at(m.solid);
    assert(Math.round(hn.frame(sO-20).lanes)===3&&Math.round(hn.frame(sF+4).lanes)===4&&Math.round(hn.frame(sS-6).lanes)===4&&Math.round(hn.frame(sS+6).lanes)===1,'燕巢: the exit lane opens and leaves as on the photo');
    assert(Math.abs(hn.frame(sS-6).ownB-hn.frame(sS+6).ownB)<1.2,'燕巢: the exit lane must go straight on into the ramp');
    for(let s=sO-40;s<sS+140;s+=4){const f=hn.frame(s);for(let u=f.ownA+0.2;u<=f.outer-0.1;u+=1.2)assert(paved(hn,s,u),'燕巢: unpaved at '+Math.round(s)+' '+u.toFixed(1));}
    assert(Array.from(hn.s).every((s,i)=>s<sO-460||s>sS-4||s<sO-440||hn.flags.exitIn[i]),'燕巢: keep right ahead of the exit'); }
  // 鼎金: 國1 -> 國10 paved without a gap, and no road's ground above another's paving
  for(let s=6244;s<6900;s+=4){const f=hn.frame(s);for(let u=f.ownA+0.2;u<=f.outer-0.1;u+=1.2)assert(paved(hn,s,u),'鼎金: unpaved at '+s+' '+u.toFixed(1));}
  for(let i=hn.indexAt(6400);i<hn.indexAt(6860);i++){const p=hw.project(hn.x[i],hn.z[i],null),y=hw.frame(p.s).y;if(Math.abs(y-hn.y[i])<1)assert(hn.groundY[i]<y,'鼎金: ground above the paving at '+Math.round(hn.s[i]));}
  assert(!ixr('816123215-7205175048').flags.skipSurface[0],'鼎金: the ramp end is paved');
  // 鼎金 ramp grade & clearance over 大中一路 (2026-12-28): no 13.8% kink on 340081689, >=4.7m clearance on 25303532 & 277512395
  {
    const r340=ixr('340081689-2984391065');
    for(let i=1;i<r340.n;i++)assert(Math.abs(r340.y[i]-r340.y[i-1])/Math.max(0.1,r340.s[i]-r340.s[i-1])<0.065,'鼎金 340081689 steep kink at i='+i);
    const sfn=net.byId['surface-n10'];
    for(const id of ['25303532-261763594','277512395-5440442909']){
      const r=ixr(id);let minDy=99;
      for(let i=2;i<r.n-2;i++){if(r.flags.skipSurface[i])continue;const p=sfn.project(r.x[i],r.z[i],null),k=sfn.indexAt(Math.max(0,Math.min(sfn.length,p.s)));
        if(p.u>=sfn.cs.left[k]&&p.u<=sfn.cs.outer[k]&&Math.hypot(sfn.x[k]-r.x[i],sfn.z[k]-r.z[i])<25){const dy=Math.abs(r.y[i]-sfn.y[k]);if(dy>0.4)minDy=Math.min(minDy,dy);}}
      assert(minDy>=4.7,'鼎金 low clearance over 大中一路 on '+id+': '+minDy.toFixed(2)+'m');
    }
    const r564=ixr('564743833-5440442909'),r253=ixr('25303532-261763594');let c564=99;
    for(let i=2;i<r564.n-2;i++){if(r564.flags.skipSurface[i])continue;const p=r253.project(r564.x[i],r564.z[i],null);if(!p||p.s<2||p.s>r253.length-2)continue;const k=r253.indexAt(p.s);
      if(p.u>=r253.cs.left[k]&&p.u<=r253.cs.outer[k]&&Math.hypot(r253.x[k]-r564.x[i],r253.z[k]-r564.z[i])<15){const dy=r564.y[i]-r253.frame(p.s).y;if(dy>0.5)c564=Math.min(c564,dy);}}
    assert(c564>=4.7,'鼎金 low clearance 564743833 over 25303532: '+c564.toFixed(2)+'m');
  }
  // 鼎金 overhead gantries (2026-12-28): advance/CMS/exit boards on both freeway approaches and Dazhong splits
  {
    const sfn=net.byId['surface-n10'];
    const djGantries=[hw,hn,sfn,ixr('625705853-1090437686'),ixr('564730367-3472884127'),ixr('340081689-2984391065'),ixr('340081690-2204725528'),ixr('277512777-262678398'),ixr('25303532-261763594')]
      .flatMap(r=>(r.overheadGantries||[]).filter(g=>{const f=r.frame(g.s);return f.x>-9600&&f.x<-6100&&f.z>10200&&f.z<14500;}).map(g=>({r,g})));
    assert(djGantries.length>=19,'鼎金: expected >=19 overhead gantries, got '+djGantries.length);
    for(const {r,g} of djGantries){const i=r.indexAt(g.s);assert(!r.shadow[i]&&!r.flags.skipSurface[i],'鼎金 gantry hidden at '+r.id+' s='+g.s);}
    assert(hw.overheadGantries.some(g=>g.dir===1&&g.kind==='hw-exit'&&g.s>16100&&g.s<16250),'鼎金: missing 國10W exit gantry');
    assert(hw.overheadGantries.some(g=>g.dir===-1&&g.kind==='hw-exit'&&g.s>17950&&g.s<18150),'鼎金: missing 國1N exit gantry');
  }
  // 鼎金 國1 北上過鼎金 (2026-12-28): boundary dead-end strips stay rendered but block player entry
  for(const id of ['625705852-1090437786','210397789-5440443321','93838306-1090437784','93838303-1090437788','625705856-493930831']){
    const r=ixr(id);assert(r&&r.bgOnly&&r.bgOnlyMsg,'鼎金 國1N dead-end not bgOnly: '+id);
  }
  // 鼎金 往鼎力路斷頭與對向高程尖峰 (2026-12-30): Dingli dead-end is bgOnly; 國10 主線與大中東繞道無尖峰
  for(const id of ['361134897-2204725294','816123215-7205175048']){
    const r=ixr(id);assert(r&&r.bgOnly&&r.bgOnlyMsg,'鼎金 鼎力路 dead-end not bgOnly: '+id);
  }
  for(const [id,lim] of [['625705848-453417955',0.035],['625705853-1090437686',0.045],['bp-dazhong-east',0.06]]){
    const r=ixr(id);for(let i=1;i<r.n;i++)assert(Math.abs(r.y[i]-r.y[i-1])/Math.max(0.1,r.s[i]-r.s[i-1])<lim,'鼎金 steep spike on '+id+' at i='+i);
  }
  // 鼎金 branch exit/merge markings (2026-12-30): dashes and gore wedges on 大中一路/二路 exits & 國10E merge
  for(const id of ['340081690-2984391065','277512778-262678398','277512395-5440442909']){
    const r=ixr(id);
    assert((r.accelDashes||[]).length>0&&(r.goreFills||[]).length>0,'鼎金 branch markings missing on '+id);
  }
  // 民族大中 merge seam (2026-12-28) & unified reviewed junction (2026-12-30)
  {
    const sfn=net.byId['surface-n10'],sf=net.byId.surface;
    assert(sf.shadow[sf.indexAt(17548)]&&sf.flags.skipSurface[sf.indexAt(17548)],'民族大中: corner sample not shadowed');
    for(let s=17984;s<=18016;s+=4)assert(sfn.flags.box[sfn.indexAt(s)],'民族大中: median cuts into surface lane at s='+s);
    for(const r of [sfn,sf]){
      const js=r.junctions.filter(j=>Math.hypot(r.x[j.i]+8735,r.z[j.i]-11432)<60);
      assert(js.length===1&&js[0].legSpec&&js[0].signal,'民族大中: expected 1 reviewed signal junction on '+r.id+', got '+js.length);
    }
    // 大中一路東向三股分流外側機慢車道 (2027-01-01): optional bypass open to scooters & cars, meets bp-dazhong-east
    const moto=ixr('bp-dazhong-moto'),bpe=ixr('bp-dazhong-east');
    assert(moto&&moto.strip.optional&&moto.allows.includes('scooter')&&moto.allows.includes('car'),'bp-dazhong-moto missing or wrong allows');
    assert(!sfn.bypasses.some(b=>b.road===moto),'bp-dazhong-moto should be optional, not mandatory bypass');
    assert(Math.hypot(moto.x[moto.n-1]-bpe.x[0],moto.z[moto.n-1]-bpe.z[0])<0.5,'bp-dazhong-moto does not meet bp-dazhong-east');
    // 國1南下匯入接縫與中央重複鋪面修正 (2027-01-01)
    const n118=ixr('118106300-1328999858');
    assert(n118&&n118.flags.skipSurface.every(v=>v===1),'118106300 should be fully suppressed under highway');
    for(let s=18340;s<=18460;s+=20){const i=hw.indexAt(s);assert(!hw.flags.skipSurface[i]&&(!hw.noOppDraw||!hw.noOppDraw[i]),'highway two-way gap at s='+s);}
  }
  // Guardrail reconciliation (2026-12-30): zero open elevated edges without a parapet, zero guardrails blocking a carriageway
  {
    const bp=ixr('bp-dazhong-east');
    for(let s=400;s<=800;s+=40){const i=bp.indexAt(s);assert(!bp.flags.noRailL[i]&&!bp.flags.noRailR[i],'bp-dazhong-east missing bridge parapet at s='+s);}
    assert(hw.flags.noRailR[hw.indexAt(16435)],'highway R guardrail still blocks 625705852 at s=16435');
    let miss=0,block=0;
    for(const r of net.roads){
      if(!r.full&&r.strip.kind==='connector')continue;
      const dL=r.drawLeft||r.cs.left,dO=r.drawOuter||r.cs.outer,thr=r.switchRamp?0.15:0.8;
      for(let i=1;i<r.n-1;i+=2){
        if(r.flags.skipSurface[i])continue;
        const elev=(r.y[i]-(r.groundY?r.groundY[i]:0))>thr;
        for(const [isR,uEdge,noRail,trim] of [[false,dL[i],r.flags.noRailL[i],r.trimL?r.trimL[i]:0],[true,dO[i],r.flags.noRailR[i],r.trimR?r.trimR[i]:0]]){
          if(trim||(!isR&&r.medianTop&&r.medianTop[i]))continue;
          const px=r.x[i]-r.tz[i]*uEdge,pz=r.z[i]+r.tx[i]*uEdge,py=r.y[i];let hasAdj=false,blocks=false;
          for(const [qi,[k]] of net.nearSamples(px,pz,40)){
            const o=net.roads[qi];if(o===r)continue;
            const p=o.project(px,pz,null);if(!p||p.s<-1||p.s>o.length+1)continue;
            const sC=Math.max(0,Math.min(o.length,p.s)),ok=o.indexAt(sC);if(o.flags.skipSurface[ok])continue;
            const dy=Math.abs(o.frame(sC).y-py),oL=o.drawLeft?o.drawLeft[ok]:o.cs.left[ok],oO=o.drawOuter?o.drawOuter[ok]:o.cs.outer[ok];
            if(dy<1.8&&p.u>=oL-2.5&&p.u<=oO+2.5)hasAdj=true;
            const inOwn=p.u>o.cs.ownA[ok]+0.35&&p.u<o.cs.ownB[ok]-0.35;
            const inOpp=o.cs.opp[ok]>0.5&&!(o.noOppDraw&&o.noOppDraw[ok])&&p.u<-o.cs.oppA[ok]-0.35&&p.u>-o.cs.oppB[ok]+0.35;
            if(dy<1.2&&(inOwn||inOpp)){blocks=true;break;}
          }
          if(noRail&&elev&&!hasAdj)miss++;
          if(!noRail&&(elev||r.kind[i]===2||r.kind[i]===1)&&blocks)block++;
        }
      }
    }
    assert(miss===0&&block===0,'guardrail reconciliation failed: miss='+miss+' block='+block);
  }
}
console.log('drive-route: ok highway',Math.round(route.length),'m; highway-north',Math.round(nr.length),'m; surface',Math.round(sr.length),'m',sr.signals.length,'signals; surface-n10',Math.round(n10.length),'m',n10.signals.length,'signals');
