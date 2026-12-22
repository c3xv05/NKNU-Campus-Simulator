import {yongjiTerrain as config} from './data/yongji-terrain.js';
import {wencuiTerrain as wencui} from './data/wencui-terrain.js';
import {wencuiRing,wencuiLot} from './data/wencui-site.js';
import {lotLevel} from './facilities/wencui-site/surface.js';
const clamp=v=>Math.max(0,Math.min(1,v));const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
function prepare(line){let station=0;const segments=[];for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);segments.push({a,b,dx,dz,length,station});station+=length;}return{segments,length:station};}
const s06=prepare(config.s06),combined=prepare([...config.s06,...config.s07.slice(1)]);
function project(x,z,path){let best=null,limit=Infinity;for(const s of path.segments){const raw=((x-s.a[0])*s.dx+(z-s.a[1])*s.dz)/(s.length*s.length),t=clamp(raw),px=s.a[0]+s.dx*t,pz=s.a[1]+s.dz*t,dx=x-px,dz=z-pz;if(dx*dx+dz*dz>limit)continue;const distance=Math.hypot(dx,dz);if(!best||distance<best.distance){limit=distance*distance*(1+1e-9);best={station:s.station+s.length*t,distance,side:(-s.dz*dx+s.dx*dz)/s.length,beyond:Math.sqrt(Math.max(0,distance*distance-((-s.dz*dx+s.dx*dz)/s.length)**2))};}}return best;}
export function yongjiHeightAdjustment(x,z){
 const p=project(x,z,combined);if(p.distance>Math.max(config.westRiseFadeEnd,config.eastLiftFade,150)+10)return 0;
 const station=p.station,lift=station<=s06.length?config.s06AddedRise*station/s06.length:config.s06AddedRise+config.s07AddedRise*(station-s06.length)/(combined.length-s06.length);
 const across=p.side>=0?1-ease(config.nearRoad,config.westLiftFade,p.side):1-ease(config.eastLiftNear,config.eastLiftFade,-p.side),endFade=1-ease(70,150,p.beyond);
 const west=project(x,z,s06),ridge=west.side>0?config.westRiseHeight*ease(config.westRiseStart,config.westRiseFull,west.side)*(1-ease(config.westRiseFadeStart,config.westRiseFadeEnd,west.side))*ease(0,30,west.station)*(1-ease(s06.length-20,s06.length,west.station))*(1-ease(0,35,west.beyond)):0;
 return lift*across*endFade+ridge*ease(wencui.ridgeCut[0],wencui.ridgeCut[1],ringGap(x,z,wencuiRing));
}
// Region where the 2026-11-11 added rise (s06/s07AddedRise, set to 0 on 2026-11-23) used to lift the ground. Tests use it to tell
// which terrain/road/plant heights may legitimately differ from older baselines after the rise was removed.
export function yongjiLiftInfluence(x,z){
 const p=project(x,z,combined);if(p.distance>Math.max(config.westRiseFadeEnd,config.eastLiftFade,150)+10)return 0;
 const across=p.side>=0?1-ease(config.nearRoad,config.westLiftFade,p.side):1-ease(config.eastLiftNear,config.eastLiftFade,-p.side),endFade=1-ease(70,150,p.beyond);
 return (p.station>0||p.beyond<40)?across*endFade:0;   // also the ~40 m north of the S06 start: the junction re-grades when the S06 profile changes
}
export function isS06WestForest(x,z){if(z<config.s06[0][1]||z>config.s06.at(-1)[1])return false;for(const s of s06.segments)if(z>=Math.min(s.a[1],s.b[1])&&z<=Math.max(s.a[1],s.b[1])){const t=(z-s.a[1])/s.dz;return x<s.a[0]+s.dx*t;}return false;}
export const yongjiCalibration=config;

// ---- 文萃樓周邊（光達等高線校正，data/wencui-terrain.js）----
function segDist(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);}
function lineDist(x,z,line){let d=Infinity;for(let i=1;i<line.length;i++)d=Math.min(d,segDist(x,z,line[i-1],line[i]));return d;}
function inRing(x,z,r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
function ringGap(x,z,r){return inRing(x,z,r)?0:lineDist(x,z,[...r,r[0]]);}
// Signed side of the 140 m line: > 0 on its north-west (downhill) side.
function side140(x,z){let best=Infinity,s=0;const l=wencui.contour140;for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],d=segDist(x,z,a,b);if(d<best){best=d;s=(b[0]-a[0])*(z-a[1])-(b[1]-a[1])*(x-a[0]);}}return s>0?best:-best;}
const wencuiRoads=wencui.keepRoads;
const wencuiBox=(()=>{const xs=wencuiRing.map(p=>p[0]),zs=wencuiRing.map(p=>p[1]);return[Math.min(...xs)-wencui.outer,Math.min(...zs)-wencui.outer,Math.max(...xs)+wencui.outer,Math.max(...zs)+wencui.outer];})();
// h: datum-relative height after the other observation adjustments; datum: game height = sea level - datum.
export function wencuiHeight(x,z,h,datum){
 if(x<wencuiBox[0]||x>wencuiBox[2]||z<wencuiBox[1]||z>wencuiBox[3])return h;
 const region=1-ease(wencui.inner,wencui.outer,ringGap(x,z,wencuiRing));if(region<=0)return h;
 const roadGap=Math.min(...wencuiRoads.map(l=>lineDist(x,z,l))),road=ease(wencui.roadKeep[0],wencui.roadKeep[1],roadGap)*ease(wencui.keepAreaFade[0],wencui.keepAreaFade[1],Math.min(...wencui.keepAreas.map(r=>ringGap(x,z,r))));
 const s=side140(x,z);
 if(road>0&&s>0){const d130=lineDist(x,z,wencui.contour130),target=wencui.upper-(wencui.upper-wencui.lower)*s/(s+d130)-datum;h+=(target-h)*region*road*ease(0,wencui.lineBlend,s);}
 // The lot is levelled whole (2026-12-18: it reaches 16 m from S06's centre line); only S06's own strip (lotRoadKeep) stays untouched.
 // Lane level falls from the drop-off road (lotLevel[0]) to the lot on the 140 m contour (lotLevel[1]) along the building axis.
 const lot=ease(0,wencui.lotBlend,ringGap(x,z,wencuiLot));if(lot<1)h+=(lotLevel(x,z,datum)-h)*(1-lot)*ease(wencui.lotRoadKeep[0],wencui.lotRoadKeep[1],roadGap);
 return h;
}
