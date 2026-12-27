// Shared by the tests that compare against older baselines: the 2026-11-19 Jiyuan move (orthophoto + S22) and the
// 2026-11-22 move of 歸燕食巢/飛燕 change terrain, pads and plants only inside these windows. Everything else must
// stay identical to the old data, so the windows are derived from the old/new level-area rings (+ margin).
import {yongjiLiftInfluence} from '../terrain-calibration.js';
import {swallowNortheastOffset} from '../swallow-northeast-grade.js';
function windowOf(rings,margin){const pts=rings.flat(),xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);return[Math.min(...xs)-margin,Math.min(...zs)-margin,Math.max(...xs)+margin,Math.max(...zs)+margin];}
export function relocationWindow(campus,margin=15){
 const rings=[];
 for(const a of campus.levelAreas||[])if(['foresight-forecourt','restaurant-quarter'].includes(a.id))rings.push(a.ring,a.beforeRelocationRing||[]);
 for(const p of [...campus.places,...campus.buildings])if(p.osm===381732645||p.osm===381734405)rings.push(p.ring);
 rings.push([[-272,-34],[-220,28]]);
 const w0=windowOf(rings,margin);
 // 2026-11-23: Bio A/B redrawn from the floor plans (new pads, 1F 0.9 m lower, terraced ramps to S01): own window.
 const bio=[...campus.places].filter(p=>p.osm===444867696||p.osm===444867695).flatMap(p=>[p.ring,p.beforeDrawingFootprint?.ring||[]]);if(campus.bioConnection?.stairs?.ring)bio.push(campus.bioConnection.stairs.ring);const w1=bio.length?windowOf(bio,margin):null;
 // 2026-11-23: S06/S07 were returned to the real terrain (added rise 14m/8m -> 0), so the whole former lift region may differ (+6m for grade smoothing).
 // 2026-11-25: 圖資大樓 placed from the floor plans on the orthophoto (new shell, terrain pad and fan plaza): own window.
 const lib=[...campus.places,...campus.buildings].filter(p=>p.osm===381963953).flatMap(p=>[p.ring,p.beforeRelocationRing||[],p.terrainRing||[]]).filter(r=>r.length);const terrace=(campus.levelAreas||[]).filter(a=>a.id==='library-west-terrace').map(a=>a.ring);const w2=lib.length?windowOf([...lib,...terrace],margin+10):null;
 // 2026-12-24: 科技大樓 raised 3.4 m onto its photographed level; its smaller pad only touches ground near the building.
 const tech=[...campus.places,...campus.buildings].filter(p=>p.osm===381961846&&p.beforeRaiseTerrainRing).flatMap(p=>[p.ring,p.terrainRing,p.beforeRaiseTerrainRing]),w3=tech.length?windowOf(tech,margin+2):null;
 const lifted=(x,z)=>[[0,0],[6,0],[-6,0],[0,6],[0,-6]].some(([dx,dz])=>yongjiLiftInfluence(x+dx,z+dz)>0);
 // 2026-11-26: removed footpaths east of the S04 sidewalk (terrain grading follows paths): +30 m around their lines (shared road grading).
 const gone=(campus.removeFootpaths||[]).map(r=>r.line).concat((campus.roads||[]).filter(r=>[293423736,1181959596].includes(r.osm)/* 2026-12-25: regraded roads round 科技大樓 */).map(r=>r.line));
 // 2026-12-27: 293423735 south of 科技大樓 and the top 80 m of 向陽路 follow the map; the ground beside them moves up to 34 m out (+6 m for grade smoothing).
 const ring=(campus.roads||[]).filter(r=>[293423735,218881795].includes(r.osm)).map(r=>r.osm===218881795?r.line.filter(p=>p[1]<-285):r.line);
 const nearLine=(x,z)=>[...gone.map(l=>[l,30]),...ring.map(l=>[l,40])].some(([l,reach])=>{for(let i=0;i<l.length-1;i++){const[a,b]=[l[i],l[i+1]],dx=b[0]-a[0],dz=b[1]-a[1],q=dx*dx+dz*dz,u=q?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/q)):0;if(Math.hypot(x-a[0]-dx*u,z-a[1]-dz*u)<reach)return true;}return false;});
 const inside=(w,x,z)=>w&&x>=w[0]&&x<=w[2]&&z>=w[1]&&z<=w[3];
 return(x,z)=>inside(w0,x,z)||inside(w1,x,z)||inside(w2,x,z)||inside(w3,x,z)||nearLine(x,z)||lifted(x,z)||[[0,0],[6,0],[-6,0],[0,6],[0,-6]].some(([dx,dz])=>swallowNortheastOffset(x+dx,z+dz)!==0);   // 2026-12-25: 燕窩 northeast road and hillside
}
