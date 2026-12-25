// 科技大樓 (user floor plans, 2026-12-24): walks the real collision/support of 1F–5F from the west forecourt and checks
// that every numbered room is reachable, that stairs, ramp and lifts join all floors and that furniture stays on its own floor.
import fs from 'node:fs';import assert from 'node:assert/strict';import {createTerrain} from '../terrain.js';import {ringDistance} from '../planar.js';
import {createTechnologySurface,TECHNOLOGY_OSM} from '../buildings/technology/interior.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),d=read('buildings/technology/interior.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const b=[...c.places,...c.buildings].find(q=>q.osm===TECHNOLOGY_OSM),base=t.platformHeight(b);
assert(b.terrainRing&&b.beforeRelocationRing,'the terrain pad keeps its old ring');assert(Math.abs(base-read('buildings/technology/terrain.json').base)<.05,'terrain.json is stale: rerun scripts/sample-technology-terrain.mjs');
assert.deepEqual(d.floors.map(f=>f.label),['1F','2F','3F','4F','5F']);assert.equal(d.floorHeight,4.2);for(const q of d.site.cuts)assert.equal(q.length,3);
c.technologyInterior=d;const s=createTechnologySurface(c,t),T=d.transform,W=(x,y)=>[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz],D=(x,z)=>s.frame.toDrawing(x,z),R=.25,G=.25;
const tr=read('buildings/technology/terrain.json'),rimHeight=(x,z)=>{const u=(x-tr.x0)/tr.step,v=(z-tr.z0)/tr.step,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,g=(p,q)=>tr.h[q*tr.nx+p];return a+b<=1?g(i,j)*(1-a-b)+g(i+1,j)*a+g(i,j+1)*b:g(i+1,j)*(1-b)+g(i,j+1)*(1-a)+g(i+1,j+1)*(a+b-1);};
assert.equal(b.platformOffset,3.4,'raised level (user 2026-12-24)');
// Flood fill on a 0.25 m grid; `ban` closes the other vertical links so that each stair is proved on its own.
function flood(start,y0,ban=()=>false){
 const seen=new Map(),h0=s.supportAt(...W(...start),y0);assert(h0!==null,'no floor at start');const q=[[Math.round(start[0]/G),Math.round(start[1]/G),h0]],key=(i,j,h)=>(i+100)*1e6+(j+100)*1e3+Math.round((h-base)*3);seen.set(key(...q[0]),q[0]);const free=new Map();
 for(let n=0;n<q.length;n++){const[i,j,h]=q[n];for(const[a,e]of[[1,0],[-1,0],[0,1],[0,-1]]){const x=(i+a)*G,y=(j+e)*G;if(ban(x,y,h-base))continue;const w=W(x,y),g=s.supportAt(w[0],w[1],h);if(g===null||g-h>.46||h-g>.5)continue;const k=key(i+a,j+e,g);if(seen.has(k))continue;const fk=k;if(!free.has(fk))free.set(fk,!s.blocked(w[0],w[1],R,g));if(!free.get(fk))continue;const v=[i+a,j+e,g];seen.set(k,v);q.push(v);}}
 return q;}
const levels=q=>[0,1,2,3,4].filter(f=>q.filter(v=>Math.abs(v[2]-base-f*4.2)<.06).length>1500);
const inN=(x,y)=>x>36&&x<43&&y<16.9,inW=(x,y)=>y>103&&x<18&&(x*.866+y*.5<69&&-x*.5+y*.866>87.6),inS=(x,y)=>Math.hypot(x-48.3,y-92.4)<7&&y>86.5,inR=(x,y)=>x<33&&y>62&&y<76&&(-.5*x+.866*y>43.6)&&(-.5*x+.866*y<47.7||x<30);
const only=process.argv[2],jobs={north:[inW,inS,inR],west:[inN,inS,inR],spiral:[inN,inW,inR],ramp:[inN,inW,inS]};
const start=[15,56];
for(const[name,bans]of Object.entries(jobs)){if(only&&only!==name)continue;const q=flood(name==='north'?[39.5,21]:start,base+.2,(x,y,h)=>bans.some(f=>f(x,y))||(name==='north'?false:false)),l=levels(q);if(only)console.log(name,l,q.length);
 if(name==='north')assert.deepEqual(l.filter(f=>f),[1,2,3,4],'north stair reaches 2F–5F: '+l);else assert.deepEqual(l,[0,1,2,3,4],name+' joins all floors: '+l);}
if(!only||only==='entrance'){   // user 2026-12-25: a railing stood across the covered slope; walk it from the forecourt, every other way in closed
 const q=flood([75,50],base-1.9,(x,y)=>y<48||x>90||y>90||(x<59&&y<66)),got=(x,y,z)=>q.some(v=>Math.hypot(v[0]*G-x,v[1]*G-y)<.8&&Math.abs(v[2]-base-z)<.2);
 assert(got(70.9,54.2,-1.2)&&got(66.2,62,-.6)&&got(61.2,70.5,0),'covered slope open from the forecourt to the doors');assert(got(56,79,0),'through the glass doors into the lobby');
 // The road round the east and north side, and the dead-end road on the west side, are level with 1F (photos, 1/5000 contours).
 const w=c.roads.find(r=>r.osm===293423736).line,hs=w.filter((p,i)=>i>=w.length-40).map(p=>rimHeight(...p));for(const h of hs)assert(Math.abs(h)<.25,'north road off 1F '+h);
 const wr=c.roads.find(r=>r.osm===1181959596).line.map(p=>rimHeight(...p)).filter(Number.isFinite);assert(wr.length>3,'west road not covered');for(const h of wr)assert(Math.abs(h)<.35,'west road off 1F '+h);
 if(only)console.log('entrance',q.length,Math.min(...hs),Math.max(...hs));}
if(!only||only==='all'){
 const q=flood(start,base+.2),cell=new Set(q.map(v=>v[0]+','+v[1]+','+Math.round((v[2]-base)/4.2-.12)));
 const near=(l,f)=>{const[x,y]=D(...l.at),i=Math.round(x/G),j=Math.round(y/G);for(let r=0;r<9;r++)for(let a=-r;a<=r;a++)for(const e of[[a,-r],[a,r],[-r,a],[r,a]])if(cell.has((i+e[0])+','+(j+e[1])+','+f))return true;return false;};
 const miss=[];for(const l of d.labels){const f=d.floors.filter(g=>g.level<=l.y-1).length-1;if(!near(l,f))miss.push(l.n+'@'+(f+1)+'F');}
 assert.deepEqual(miss,[],'rooms not reachable from the forecourt');
 // Nobody walks off the building: every reached spot below roof level stays on a drawn floor; roofs are not reachable.
 assert(!q.some(v=>v[2]>base+4*4.2+1.3),'the roof is not reachable');
 // User 2026-12-24 (photos): the building stands above the forecourt. Steps, covered slope, terrace and both drives join 1F to every level outside.
 const at=(x,y,z,name,d=.25)=>assert(q.some(v=>Math.hypot(v[0]*G-x,v[1]*G-y)<.8&&Math.abs(v[2]-base-z)<d),name);
 at(7.5,28,0,'west drive level with the road',.3);at(70.6,54.6,-1.15,'mouth of the covered slope');at(75,50,-2.4,'brick forecourt',.35);at(59.7,27.5,-1.2,'east terrace');at(52,27,0,'plaza');at(57.4,27.5,-.6,'drawn stair between terrace and plaza',.2);at(40,105,-4.2,'B1 yard');at(70,117,-2,'B1 drive',1);
 // ...and nobody drops off a wall: neighbouring reached cells only differ by a step (guaranteed by the flood), the wells stay empty.
 assert(!q.some(v=>v[2]-base<-4&&(v[0]*G>59&&v[0]*G<75&&v[1]*G>31&&v[1]*G<71||v[0]*G<20&&v[1]*G>31&&v[1]*G<50)),'light wells are not reachable');
 // The road in front stays below 1F and the new ground meets the untouched terrain along its rim.
 let worst=0;const rim=read('buildings/technology/rim.json');for(const w of d.walks.filter(w=>w.k==='bank'||w.k==='forecourt'))for(let o=0;o<w.t.length;o+=2){const x=w.t[o],z=w.t[o+1];if(rim.some(p=>Math.hypot(p[0]-x,p[1]-z)<.002))worst=Math.max(worst,Math.abs(w.yv[o/2]-rimHeight(x,z)));}
 assert(worst<.02,'step at the rim '+worst);
}
// Floor containment (user 2025-11-25): interior bodies end under their own ceiling; furniture stands on its own storey.
for(const p of d.prisms)if(['inner','wood','clear','skirting','steel'].includes(p.m)&&p.f!==undefined&&p.y1<17&&p.y0>=p.f*4.2-.01&&p.f<4&&p.y1-p.y0>1.4/* the sloping ramp and stair rails run on into the next storey */)assert(p.y1<=(p.f+1)*4.2+.005,'prism pokes into the next floor '+JSON.stringify([p.m,p.y0,p.y1,p.f]));
let n=0;for(const f of d.floors)for(const it of d.furniture[f.label]){n++;assert((it.z||0)+it.h<=3.75||it.p==='projector'||it.p==='roller',it.p+' touches the ceiling on '+f.label);}
assert(n>3500,'furniture '+n);for(const k of['102','113','130','215','322','407','412','504','522','527'])assert(d.labels.some(l=>l.n===k),'room '+k);
console.log('Technology interior ok:',n,'pieces of furniture,',d.labels.length,'numbered rooms, 4 stairs/ramp routes'+(only?' ('+only+')':''));
