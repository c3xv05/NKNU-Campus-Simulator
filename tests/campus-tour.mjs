// Pure checks for the automatic tour plan (campus-tour.js): every stop resolves from campus.json,
// the flight is continuous between orbits and transitions, and the camera never races.
import {readFileSync} from 'node:fs';
import {planTour,orbitPose,transitionPose,TOUR_STOPS} from '../campus-tour.js';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const campus=JSON.parse(readFileSync(new URL('../data/campus.json',import.meta.url)));
const shots=planTour(campus);
assert(shots.length===TOUR_STOPS.length,`all ${TOUR_STOPS.length} stops should resolve, got ${shots.map(s=>s.id)}`);
assert(shots[0].id==='gate'&&shots.at(-1).id==='overview','tour runs from the gate to the overview');
const total=shots.reduce((s,x,i)=>s+x.duration+(i<shots.length-1?x.travel:0),0);
assert(total>120&&total<260,'tour should last 2–4 minutes, got '+total);
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
for(let i=0;i<shots.length;i++){
 const a=shots[i],b=shots[(i+1)%shots.length];
 assert(d(orbitPose(a,1).pos,transitionPose(a,b,0).pos)<1e-6,'flight leaves '+a.id+' without a jump');
 assert(d(transitionPose(a,b,1).pos,orbitPose(b,0).pos)<1e-6,'flight reaches '+b.id+' without a jump');
 const limit=i===shots.length-1?220:120;   // the loop back from the overview may swoop faster
 let p=transitionPose(a,b,0).pos,max=0;
 for(let t=.005;t<=1.0001;t+=.005){const q=transitionPose(a,b,t).pos;max=Math.max(max,d(p,q)/(.005*a.travel));p=q;}
 assert(max<limit,`${a.id} → ${b.id} flies ${max.toFixed(0)} m/s`);
 for(let u=0;u<=1;u+=.1){const p=orbitPose(a,u);assert(Math.hypot(p.pos.x-a.target.x,p.pos.z-a.target.z)>=Math.min(...a.radius)-1e-6,a.id+' orbit keeps its radius');}
}
console.log('campus tour plan checks passed');
