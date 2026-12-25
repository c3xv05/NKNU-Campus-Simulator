// 環手星月大道 northeast of 燕窩 (user 2026-12-24/25): one falling grade, hillside on the 5 m contours, and nothing else moved.
import fs from 'node:fs';import assert from 'node:assert/strict';import {createTerrain,ringDistance} from '../terrain.js';import {createRoadNetwork} from '../roads.js';
import {motorPavementPlan} from '../data/motor-pavement-plan.js';import {swallowNortheastOffset as offset} from '../swallow-northeast-grade.js';import {swallowNortheastGrade as data} from '../data/swallow-northeast-grade.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),src=read('facilities/swallow-northeast/contours.json'),all=[...c.places,...c.buildings];
const make=o=>{const t=createTerrain(read('data/elevation.json'),[...all,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection,...o}),n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:all.filter(a=>a.height),...o});
 n.gradeTerrain(t.mesh,[...c.places.filter(a=>!a.height),...c.water,...c.courts].map(a=>{const xs=a.ring.map(p=>p[0]),zs=a.ring.map(p=>p[1]);return{west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs),contains:(x,z)=>ringDistance(x,z,a.ring)===0};}));return{t,n};};
const now=make({}),old=make({swallowNortheast:false});
// The road falls all the way from beside the junction to the stadium side, never steeper than 12.5 %, and its ends stay put.
const line=c.roads.find(r=>r.osm===218881799).line.slice().reverse(),s=[0];for(let i=1;i<line.length;i++)s.push(s[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]));
const at=(k,net)=>{const i=Math.max(1,s.findIndex(v=>v>=k)),u=(k-s[i-1])/(s[i]-s[i-1]);return net.n.surfaceHeight(line[i-1][0]+(line[i][0]-line[i-1][0])*u,line[i-1][1]+(line[i][1]-line[i-1][1])*u);};
let steep=0;for(let k=34;k<260;k+=6){const g=(at(k,now)-at(k+6,now))/6;assert(g>-.003,`rises at ${k} m: ${g}`);steep=Math.max(steep,g);}assert(steep<.125,'steepest '+steep);
for(const k of [0,10,20,270,300,340])assert(Math.abs(at(k,now)-at(k,old))<.005,'end moved at '+k);
// Level across carriageway and sidewalks (13 m), as the road was before.
let cross=0;for(let k=40;k<255;k+=3){const i=Math.max(1,s.findIndex(v=>v>=k)),a=line[i-1],b=line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=(k-s[i-1])/l,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u,nx=-(b[1]-a[1])/l*6.5,nz=(b[0]-a[0])/l*6.5,tilt=n=>Math.abs(n.n.surfaceHeight(x+nx,z+nz)-n.n.surfaceHeight(x-nx,z-nz))/13;cross=Math.max(cross,tilt(now)-Math.max(0,tilt(old)-.01));}assert(cross<.03,'crossfall '+cross);
// Asphalt, terrain and walking share the field; it has no steps.
let jump=0;for(let z=-525;z<-370;z+=1.5)for(let x=20;x<230;x+=1.5)jump=Math.max(jump,Math.abs(offset(x+.1,z)-offset(x,z)),Math.abs(offset(x,z+.1)-offset(x,z)));assert(jump<.09,'field steeper than 0.9 m per m: '+jump);
// Every building pad and the 操場 keep their level; the mesh only moves inside the window.
for(const a of [...all,...c.courts])assert.equal(now.t.platformHeight(a),old.t.platformHeight(a),a.name);
const m=now.t.mesh;for(let r=0;r<m.rows;r++)for(let k=0;k<m.columns;k++){const x=m.west+k*m.step,z=m.north+r*m.step;if(x>=16&&x<=236&&z>=-528&&z<=-360)continue;assert.equal(m.heights[r*m.columns+k],old.t.mesh.heights[r*m.columns+k],`moved at ${x},${z}`);}
// Hillside between the road and the wood: on the 105–115 m contours within the accuracy of the map.
const shift=now.t.datum-src.gameMinusReal,err=net=>Object.entries(src.contours).filter(([h])=>['105','110','115'].includes(h)).flatMap(([h,ps])=>ps.filter(([x,z])=>x>120&&x<192&&z>-494&&z<-444&&!all.some(a=>a.height&&ringDistance(x,z,a.ring)<8)).map(([x,z])=>net.t.height(x,z)+shift-h));
const rms=v=>Math.sqrt(v.reduce((a,b)=>a+b*b,0)/v.length),e1=err(now),e0=err(old);assert(e1.length>25,'contour points '+e1.length);assert(rms(e1)<1.6&&Math.max(...e1.map(Math.abs))<4,`contours rms ${rms(e1)} max ${Math.max(...e1.map(Math.abs))}`);
// 燕窩 bank: never below the underside of B1 along the walls (it opened a slit at the east gable once).
const dorm=read('buildings/swallow-dorm/interior.json');let foot=0;for(const w of dorm.groups.find(g=>g.key==='site').walks.filter(w=>w.k==='bank'))for(let i=0;i<w.yv.length;i++)if(ringDistance(w.t[2*i],w.t[2*i+1],dorm.outline)<.2){foot++;assert(w.yv[i]>-.03,`bank ${w.yv[i]} under the wall at ${w.t[2*i]},${w.t[2*i+1]}`);}assert(foot>50);
console.log('PASS: 燕窩 northeast road and hillside',{steepest:+steep.toFixed(3),cross:+cross.toFixed(3),jump:+jump.toFixed(3),points:e1.length,rms:+rms(e1).toFixed(2),before:+rms(e0).toFixed(2),max:+Math.max(...e1.map(Math.abs)).toFixed(2)});
