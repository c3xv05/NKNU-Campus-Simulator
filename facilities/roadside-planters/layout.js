// Roadside planting strips (花圃) between the carriageway edge and outward-shifted sidewalks.
// User instruction (2026-12-03): for S02–S04, S10, S13, S11, S12 wherever a sidewalk exists, shift the sidewalk
// outward by one sidewalk width (SIDEWALK_WIDTH = 3.6 m) to leave a roadside planting strip containing only
// grass, trees, and streetlights. (S10 and S11 have no sidewalks; S12 has a sidewalk on the south side only.)
import {SIDEWALK_WIDTH} from '../../sidewalk-layout.js';
import {s06Planter,setbackPair} from '../s06-planter/layout.js';
import {roadMarkings} from '../../data/road-markings.js';

export const ROADSIDE_PLANTER_RISE=.11; // Grass top 11 cm above road surface (4 cm below the 15 cm sidewalk curb)
export const ROADSIDE_TREE_SPACING=14;  // Street-tree spacing along the planter strip (metres)

export const roadsidePlanters=[
 {id:'S02',road:399030880,sides:[-1,1],width:SIDEWALK_WIDTH},
 {id:'S03',road:399030881,sides:[-1,1],width:SIDEWALK_WIDTH},
 {id:'S04',road:293423728,sides:[-1,1],width:SIDEWALK_WIDTH},
 {id:'S13',road:399830914,sides:[-1,1],width:SIDEWALK_WIDTH},
 {id:'S12',road:293423735,sides:[-1],width:SIDEWALK_WIDTH},
];

const byRoad=new Map(roadsidePlanters.map(p=>[p.road,p]));

export function hasRoadsidePlanter(osm,side){
 const p=byRoad.get(osm);
 return !!(p&&p.sides.includes(side));
}

// Combined sidewalk setback (metres) for both the S06 1 m planter and the S02–S04/S12/S13 3.6 m roadside planters.
export function roadsideSetback(osm,side,aDistance=0,bDistance=aDistance){
 if(osm===s06Planter.road&&side===s06Planter.side)return setbackPair(osm,aDistance,bDistance);
 const p=byRoad.get(osm);
 if(p&&p.sides.includes(side))return[p.width,p.width];
 return[0,0];
}

// Paved pedestrian cut-throughs across the roadside planting strip at orthophoto-verified crosswalks,
// connecting each crosswalk curb ramp straight through the planter to the shifted sidewalk.
export function crosswalkPassagePolygons(network){
 const out=[];
 for(const cw of roadMarkings.crosswalks||[]){
  const cfg=byRoad.get(cw.osm);
  if(!cfg||!cw.curbRamps)continue;
  const route=network.routes.find(r=>r.osm===cw.osm);
  if(!route||route.entrance||route.style.path)continue;
  let trav=0;
  for(let i=1;i<route.points.length;i++){
   const a=route.points[i-1],b=route.points[i],len=Math.hypot(b.x-a.x,b.z-a.z);
   if(trav+len>=cw.distance||i===route.points.length-1){
    const t=Math.max(0,Math.min(1,(cw.distance-trav)/(len||1)));
    const x0=a.x+(b.x-a.x)*t,z0=a.z+(b.z-a.z)*t,dx=(b.x-a.x)/(len||1),dz=(b.z-a.z)/(len||1);
    const half=route.width/2,hw=Math.min((cw.width||3)/2,1.6);
    for(const side of cfg.sides){
     // cw.span reaching past the carriageway (圖資 S04 roadside bay, facilities/library-junction): the kerb ramp sits on the
     // bay's own kerb and there is no planting strip to cut through on that side.
     if(cw.span&&(side<0?-cw.span[0]:cw.span[1])>half+.5)continue;
     const nx=-dz*side,nz=dx*side;
     const inner=half-.2,outer=half+cfg.width+.15;
     out.push({
      id:`${cw.id}-${side>0?'r':'l'}`,
      road:cw.osm,
      side,
      center:[x0+nx*(half+cfg.width/2),z0+nz*(half+cfg.width/2)],
      points:[
       [x0+nx*inner-dx*hw,z0+nz*inner-dz*hw],
       [x0+nx*outer-dx*hw,z0+nz*outer-dz*hw],
       [x0+nx*outer+dx*hw,z0+nz*outer+dz*hw],
       [x0+nx*inner+dx*hw,z0+nz*inner+dz*hw],
      ],
     });
    }
    break;
   }
   trav+=len;
  }
 }
 return out;
}
