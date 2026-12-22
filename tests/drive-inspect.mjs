// Route overview checks (drive-inspect.js, drive-overview.html; user 2026-12-19): the developer
// top view lists suspicious places of the drive road network. This guards that the checks run on the
// built network, give each issue a road, distance and frame point, and that the centre lines have
// no sample gaps; and that the base map keeps only the major rivers (user: too many rivers).
import {readFileSync} from 'node:fs';
import {createNetwork,ROUTE_ORDER} from '../drive-network.js';
import {createTerrain} from '../drive-terrain.js';
import {ROUTES} from '../campus-link.js';
import {inspectNetwork,ISSUE_KINDS} from '../drive-inspect.js';
const J=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const net=createNetwork({routes:ROUTE_ORDER.map(id=>({id,data:J(ROUTES[id].file.slice(2)),info:ROUTES[id]})),interchanges:J('routes/interchanges.json'),terrain:createTerrain(J('routes/terrain.json')),singleRoute:false});
const issues=inspectNetwork(net);
assert(issues.length>0&&issues.length<400,'issue count '+issues.length);
for(const it of issues){
  assert(ISSUE_KINDS[it.kind]&&net.byId[it.road]&&Number.isFinite(it.x)&&Number.isFinite(it.z)&&it.s1>=it.s0&&it.level>=0&&it.level<=3,'malformed issue '+JSON.stringify(it));
}
assert(!issues.some(it=>it.kind==='gap'),'centre line sample gaps '+JSON.stringify(issues.filter(it=>it.kind==='gap')));
// the campus gate slopes are known and ranked low
assert(issues.filter(it=>it.kind==='grade'&&it.detail.includes('校門')).every(it=>it.level===1),'gate grades not ranked low');
// user 2026-12-20 (fix the suspicious places): no ramp ends in the open and no pavement is drawn
// twice; the ramps onto streets the routes do not follow reach a route along a connector street
const bad=issues.filter(it=>(it.kind==='dangling'||it.kind==='overlap')&&it.level>=2);
assert(!bad.length,'dangling / overlapping roads '+JSON.stringify(bad.map(it=>[it.kind,it.road,it.s0|0])));
// user 2026-12-22: 國道 and 國道北上 share one 中正一路 / 五福一路 — never two roads side by side, and
// the road that is drawn paves the lanes of both (known corner, not changed: 燕巢 台22 × 嘉保路).
assert(!issues.some(it=>it.kind==='twin'&&it.level>=2),'same street drawn twice '+JSON.stringify(issues.filter(it=>it.kind==='twin')));
const known=[[-3680,2470,170]];
const bare=issues.filter(it=>it.kind==='unpaved'&&it.level>=2&&!known.some(([x,z,d])=>Math.hypot(it.x-x,it.z-z)<d));
assert(!bare.length,'own lanes without pavement '+JSON.stringify(bare));
const conns=J('routes/interchanges.json').strips.filter(s=>s.kind==='connector');
for(const way of [641603883,641603884])assert(conns.some(c=>c.interchange==='燕巢交流道'&&c.name==='嘉保路'&&c.on.length),'燕巢 ramp '+way+' has no connector');
for(const c of conns)assert(net.byId['ix:'+c.id]&&net.byId['ix:'+c.id].allows.join()==='car,bus','connector '+c.id+' not cars/bus only');
// base map rivers: only the major ones (406 small streams and drains before)
const base=J('routes/basemap.json');
assert(base.rivers.length>50&&base.rivers.length<200,'basemap rivers '+base.rivers.length);
const c={};for(const it of issues)c[it.kind]=(c[it.kind]||0)+1;
// user 2026-12-22: the 國10 viaduct had lost its parapets for 10 km, opened by OSM carriageways that
// 國道 itself draws; an edge without one needs another drawn road beside it at the same level
{
  const r=net.byId.highway,open=[];let n=0;
  for(let i=r.indexAt(6400);i<r.indexAt(16100);i++){
    if(r.flags.skipSurface[i]||r.y[i]-r.groundY[i]<2.4)continue;
    for(const [bare,u] of [[r.flags.noRailR[i],r.cs.outer[i]],[r.flags.noRailL[i],r.cs.left[i]]]){
      n++;if(!bare)continue;
      const x=r.x[i]-r.tz[i]*u,z=r.z[i]+r.tx[i]*u;
      if(!net.roads.some(o=>{if(o===r||o.full)return false;const p=o.project(x,z,null),k=o.indexAt(p.s);return Math.hypot(o.x[k]-x,o.z[k]-z)<60&&Math.abs(o.y[k]-r.y[i])<3&&p.u>o.cs.left[k]-6&&p.u<o.cs.outer[k]+6;}))open.push(Math.round(r.s[i]));
    }
  }
  assert(n>3000&&open.length===0,'viaduct edges without a parapet '+open.length+'/'+n+' '+open.slice(0,8));
}
console.log('drive-inspect: ok',issues.length,'issues',JSON.stringify(c));
