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
// base map rivers: only the major ones (406 small streams and drains before)
const base=J('routes/basemap.json');
assert(base.rivers.length>50&&base.rivers.length<200,'basemap rivers '+base.rivers.length);
const c={};for(const it of issues)c[it.kind]=(c[it.kind]||0)+1;
console.log('drive-inspect: ok',issues.length,'issues',JSON.stringify(c));
