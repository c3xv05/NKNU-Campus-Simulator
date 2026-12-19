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
// Top = the drop-off road / lot level; bottom = S06's surface at the foot. The flight follows the landing under the canopy.
export function createWencuiStair(terrain,network){
 const top=lotLevel(0,0,terrain.datum),foot=[S.along*S.axis[0]+S.end*-S.axis[1],S.along*S.axis[1]+S.end*S.axis[0]],bottom=network.surfaceHeight(...foot);
 const n=Math.max(2,Math.round((top-bottom)/S.riser)),rise=(top-bottom)/n,flightEnd=S.landingEnd+(n-1)*S.tread;
 const inside=(x,z)=>{const p=local(x,z);return Math.abs(p.a-S.along)<=S.width/2&&p.b>=S.start&&p.b<=S.end?p:null;};
 // Stepped walking/drawn height (top of paving or tread, without the .035 finish).
 const level=b=>b<=S.landingEnd?top:b>=flightEnd?bottom:top-rise*Math.min(n-1,Math.floor((b-S.landingEnd)/S.tread)+1);
 // Smooth profile for the ground beside the stair.
 const profile=b=>b<=S.landingEnd?top:b>=flightEnd?bottom:top+(bottom-top)*(b-S.landingEnd)/(flightEnd-S.landingEnd);
 const gap=(x,z)=>{const p=local(x,z),da=Math.max(0,Math.abs(p.a-S.along)-S.width/2),db=Math.max(0,S.start-p.b,p.b-S.end);return Math.hypot(da,db);};
 return {top,bottom,n,rise,flightEnd,inside,level,profile,gap,local,
  heightAt(x,z){const p=inside(x,z);return p?level(p.b)+.035:null;},
  grade(){const m=terrain.mesh,xs=S.ring.map(p=>p[0]),zs=S.ring.map(p=>p[1]),pad=STAIR_HOLD(m)+STAIR_BLEND+m.step;
   for(let r=Math.max(0,Math.floor((Math.min(...zs)-pad-m.north)/m.step));r<m.rows&&m.north+r*m.step<=Math.max(...zs)+pad;r++)
    for(let c=Math.max(0,Math.floor((Math.min(...xs)-pad-m.west)/m.step));c<m.columns&&m.west+c*m.step<=Math.max(...xs)+pad;c++){
     const x=m.west+c*m.step,z=m.north+r*m.step,d=gap(x,z),w=1-ease(STAIR_HOLD(m),STAIR_HOLD(m)+STAIR_BLEND,d);if(w<=0)continue;
     // Only the stretch beside the stair (not beyond its ends, where the lane and S06 keep their own grading).
     const p=local(x,z);if(p.b<S.start-STAIR_HOLD(m)||p.b>S.end+STAIR_HOLD(m))continue;
     const i=r*m.columns+c,reach=m.step*Math.SQRT2,lo=level(Math.min(S.end,p.b+reach));m.heights[i]+=(Math.min(profile(Math.max(S.start,Math.min(S.end,p.b))),lo)-m.heights[i])*w;
    }}};
}
// Every 4 m terrain cell that touches the path has all its corners on the profile (hold = one cell diagonal), and no
// corner stands above the lowest step within one cell diagonal downhill, so a 4 m triangle never covers the short
// flight or the walk at its foot (the landing and treads are solid blocks down to the ground); beyond that the
// ground blends back over STAIR_BLEND.
const STAIR_BLEND=4,STAIR_HOLD=m=>m.step*Math.SQRT2+.1;
