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
// the road that is drawn paves the lanes of both (known corners, not changed: 燕巢 台22 × 嘉保路 and
// the bend at the Heping gate).
assert(!issues.some(it=>it.kind==='twin'&&it.level>=2),'same street drawn twice '+JSON.stringify(issues.filter(it=>it.kind==='twin')));
const known=[[-3680,2470,170],[-8674,17369,25]];
const bare=issues.filter(it=>it.kind==='unpaved'&&it.level>=2&&!known.some(([x,z,d])=>Math.hypot(it.x-x,it.z-z)<d));
assert(!bare.length,'own lanes without pavement '+JSON.stringify(bare));
const conns=J('routes/interchanges.json').strips.filter(s=>s.kind==='connector');
for(const way of [641603883,641603884])assert(conns.some(c=>c.interchange==='燕巢交流道'&&c.name==='嘉保路'&&c.on.length),'燕巢 ramp '+way+' has no connector');
for(const c of conns)assert(net.byId['ix:'+c.id]&&net.byId['ix:'+c.id].allows.join()==='car,bus','connector '+c.id+' not cars/bus only');
// base map rivers: only the major ones (406 small streams and drains before)
const base=J('routes/basemap.json');
assert(base.rivers.length>50&&base.rivers.length<200,'basemap rivers '+base.rivers.length);
const c={};for(const it of issues)c[it.kind]=(c[it.kind]||0)+1;
console.log('drive-inspect: ok',issues.length,'issues',JSON.stringify(c));
