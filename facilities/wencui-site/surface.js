// 文萃樓車道與停車場的地面（2026-12-18）。S06 的道路整坡（roads.js gradeTerrain）會把停車場東北角往路面拉低，
// 所以整坡之後再把停車場網格點拉回車道高度，外圍 LOT_BLEND 公尺內漸變（地形連續、不留台階）；
// 走路高度在停車場內＝渲染出的鋪面高度（lotSurface），與 renderer.js 的瀝青一致；邊緣地面低於鋪面處由白色擋土面收邊。
import {wencuiLot,wencuiStair as S} from '../../data/wencui-site.js';
import {wencuiTerrain as W} from '../../data/wencui-terrain.js';
const LOT_BLEND=6;
const ease=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
function segDist(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);}
function inRing(x,z,r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
export function lotGap(x,z){if(inRing(x,z,wencuiLot))return 0;let d=Infinity;for(let i=0;i<wencuiLot.length;i++)d=Math.min(d,segDist(x,z,wencuiLot[i],wencuiLot[(i+1)%wencuiLot.length]));return d;}
// Game height of the lane / lot surface (level with the drop-off road and the Wencui floor).
export function lotLevel(x,z,datum){return W.lotLevel-datum;}
export function gradeWencuiLot(terrain){
 const m=terrain.mesh,xs=wencuiLot.map(p=>p[0]),zs=wencuiLot.map(p=>p[1]),pad=LOT_BLEND+m.step;
 for(let r=Math.max(0,Math.floor((Math.min(...zs)-pad-m.north)/m.step));r<m.rows&&m.north+r*m.step<=Math.max(...zs)+pad;r++)
  for(let c=Math.max(0,Math.floor((Math.min(...xs)-pad-m.west)/m.step));c<m.columns&&m.west+c*m.step<=Math.max(...xs)+pad;c++){
   const x=m.west+c*m.step,z=m.north+r*m.step,w=1-ease(0,LOT_BLEND,lotGap(x,z));if(w<=0)continue;
   const i=r*m.columns+c;m.heights[i]+=(lotLevel(x,z,terrain.datum)-m.heights[i])*w;
  }
}
// Paved top of the lane / lot: the level, or the ground where the 4 m terrain grid stands higher (never buried, never floating:
// where the ground falls below the level at the edges, renderer.js closes the side with a white retaining face).
export function lotSurface(x,z,ground,datum){return Math.max(lotLevel(x,z,datum),ground)+.035;}
export function wencuiLotWalk(x,z,ground,datum){return lotGap(x,z)===0?lotSurface(x,z,ground,datum):null;}

// ---- 門口往 S06 的階梯（data/wencui-site.js wencuiStair）----
const local=(x,z)=>({a:x*S.axis[0]+z*S.axis[1],b:-x*S.axis[1]+z*S.axis[0]});
const toWorld=(a,b)=>[a*S.axis[0]-b*S.axis[1],a*S.axis[1]+b*S.axis[0]];
// Top = the drop-off road / lot level; bottom = S06's surface at the foot. Two straight flights with a rest landing between
// (n1 then n2 risers); the bottom walk runs from the last riser to S06's kerb, strip by strip (the kerb is not square to the stair).
export function createWencuiStair(terrain,network){
 const top=lotLevel(0,0,terrain.datum),bottom=network.surfaceHeight(...toWorld(S.along,S.foot)),half=S.width/2;
 const n=Math.max(2,Math.round((top-bottom)/S.riser)),rise=(top-bottom)/n,n1=Math.ceil(n/2),n2=n-n1;
 // Where S06's asphalt starts, every 0.5 m across the width.
 const STRIP=.5,edges=[];for(let a=S.along-half;a<=S.along+half+1e-6;a+=STRIP){let b=S.start+4;while(b<S.end&&!network.onMotorRoad(...toWorld(a,b)))b+=.05;edges.push(b);}
 const edgeAt=a=>edges[Math.max(0,Math.min(edges.length-1,Math.round((a-(S.along-half))/STRIP)))];
 // Laid out back from the foot: the last riser stands roadGap from S06's kerb on the centre line; the top landing runs from
 // the drop-off road to the first riser.
 const flightEnd=edgeAt(S.along)-S.roadGap,restEnd=flightEnd-(n2-1)*S.tread,restStart=restEnd-S.rest,landingEnd=restStart-(n1-1)*S.tread;
 const risers=[];for(let i=0;i<n1;i++)risers.push(landingEnd+i*S.tread);for(let j=0;j<n2;j++)risers.push(restEnd+j*S.tread);
 const inside=(x,z)=>{const p=local(x,z);return Math.abs(p.a-S.along)<=half&&p.b>=S.start&&p.b<=edgeAt(p.a)?p:null;};
 // Stepped walking/drawn height (top of paving or tread, without the .035 finish).
 const level=b=>{let k=0;for(const r of risers)if(b>=r)k++;return top-rise*k;};
 // Parapet top line: through the tread nosings, wall.height above them.
 const nosings=risers.map((r,i)=>[r,top-i*rise]);
 const pitch=b=>{if(b<=nosings[0][0])return top;for(let i=1;i<nosings.length;i++)if(b<=nosings[i][0]){const[p,h]=nosings[i-1],[q,g]=nosings[i];return h+(g-h)*(b-p)/(q-p);}return Math.max(bottom,nosings.at(-1)[1]-(b-flightEnd)*rise/S.tread);};
 const walls=[-1,1].map(side=>({a:S.along+side*(half-S.wall.thickness/2),b0:Math.max(S.start+4,landingEnd-S.wallLead),b1:flightEnd+.6}));
 const wallTop=b=>pitch(b)+S.wall.height;
 const restLevel=top-n1*rise,profile=b=>b<=landingEnd?top:b<=restStart?top+(restLevel-top)*(b-landingEnd)/(restStart-landingEnd):b<=restEnd?restLevel:b<=flightEnd?restLevel+(bottom-restLevel)*(b-restEnd)/(flightEnd-restEnd):bottom;
 const far=Math.max(...edges)+.15,footprint=[toWorld(S.along-half,S.start),toWorld(S.along+half,S.start),toWorld(S.along+half,far),toWorld(S.along-half,far)];
 const gap=(x,z)=>{const p=local(x,z),da=Math.max(0,Math.abs(p.a-S.along)-half),db=Math.max(0,S.start-p.b,p.b-S.end);return Math.hypot(da,db);};
 return {top,bottom,n,n1,n2,rise,risers,landingEnd,profile,footprint,restStart,restEnd,flightEnd,edges,edgeAt,inside,level,pitch,walls,wallTop,gap,local,W:toWorld,
  heightAt(x,z){const p=inside(x,z);if(!p)return null;if(walls.some(w=>Math.abs(p.a-w.a)<S.wall.thickness/2&&p.b>=w.b0&&p.b<=w.b1))return wallTop(p.b);return level(p.b)+.035;},
  blocked(x,z,r,y){const p=local(x,z);return walls.some(w=>Math.abs(p.a-w.a)<S.wall.thickness/2+r&&p.b>=w.b0-r&&p.b<=w.b1+r&&y<wallTop(Math.max(w.b0,Math.min(w.b1,p.b)))-.35);},
  // The terrain under the stair is cut out of the rendered ground (index.html, footprint), and the landing, treads and parapets
  // are solid blocks down into the ground, so the ground only has to follow the stair beside it: level with the top landing,
  // then the flights' pitch, level with the rest landing, down to S06. Nodes under the lane / road keep their own grading.
  grade(){const m=terrain.mesh,xs=S.ring.map(p=>p[0]),zs=S.ring.map(p=>p[1]),hold=STAIR_HOLD(m),pad=hold+STAIR_BLEND+m.step;
   for(let r=Math.max(0,Math.floor((Math.min(...zs)-pad-m.north)/m.step));r<m.rows&&m.north+r*m.step<=Math.max(...zs)+pad;r++)
    for(let c=Math.max(0,Math.floor((Math.min(...xs)-pad-m.west)/m.step));c<m.columns&&m.west+c*m.step<=Math.max(...xs)+pad;c++){
     const x=m.west+c*m.step,z=m.north+r*m.step,d=gap(x,z),w=1-ease(hold,hold+STAIR_BLEND,d);if(w<=0)continue;
     const p=local(x,z);if(p.b<S.start||p.b>S.end+hold)continue;
     const i=r*m.columns+c;m.heights[i]+=(profile(Math.min(S.end,p.b))-m.heights[i])*w;
    }}};
}
const STAIR_BLEND=4,STAIR_HOLD=m=>m.step+.1;
