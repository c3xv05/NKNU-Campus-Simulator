// Pure geometry for the S02–S04, S12, and S13 roadside planting strips (no THREE):
// grass pieces, road/passage curb lips, terrain cutouts, deterministic street trees, and trunk collision.
import {roadsidePlanters,ROADSIDE_PLANTER_RISE,ROADSIDE_TREE_SPACING,crosswalkPassagePolygons} from './layout.js';
import {sidewalkPlan} from '../../data/sidewalk-plan.js';
import {routeSections} from '../../pavement.js';
import {ringDistance} from '../../terrain.js';
import {ROAD_SURFACE_LIFT,SIDEWALK_WIDTH} from '../../sidewalk-layout.js';
import {roadMarkings} from '../../data/road-markings.js';

const cell=4;
const bbox=ring=>{const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);return{ring,west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs)};};
const hash01=(x,z,k=0)=>{const v=Math.sin(x*12.9898+z*78.233+k*37.719)*43758.5453;return v-Math.floor(v);};

export function createRoadsidePlanters(campus,network,{excludeRings=[],sidewalkAt}={}){
 const passages=crosswalkPassagePolygons(network);
 const pieces=sidewalkPlan.roadsidePlanters||[];
 const topAt=(x,z)=>network.surfaceHeight(x,z)+ROAD_SURFACE_LIFT+ROADSIDE_PLANTER_RISE;
 const grid=new Map();
 for(const points of pieces){
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),item={points};
  for(let z=Math.floor(Math.min(...zs)/cell);z<=Math.floor(Math.max(...zs)/cell);z++)
   for(let x=Math.floor(Math.min(...xs)/cell);x<=Math.floor(Math.max(...xs)/cell);x++){
    const k=x+','+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(item);
   }
 }
 const onEdge=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l)):0;return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)<1e-7;};
 const inside=(x,z,points)=>{let hit=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if(onEdge(x,z,a,b))return true;if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
 const heightAt=(x,z)=>{if(sidewalkAt&&sidewalkAt(x,z)!==null)return null;for(const {points} of grid.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[])if(inside(x,z,points))return topAt(x,z);return null;};
 // Road-side lip: piece edges lying on the asphalt edge.
 const lips=[];
 for(const points of pieces){
  for(let i=0;i<points.length;i++){
   const a=points[i],b=points[(i+1)%points.length],m=[(a[0]+b[0])/2,(a[1]+b[1])/2],r=network.nearest(m[0],m[1],true);
   if(r&&Math.abs(r.d-r.width/2)<.04&&(!sidewalkAt||sidewalkAt(m[0],m[1])===null))lips.push([a,b]);
  }
 }
 // Street trees planted along the planting strip (offset 1.95 m from road edge so street lamps at 0.75 m stay clear).
 const obstacles=[...campus.places,...campus.buildings,...campus.water,...campus.courts,...(campus.courtParking?.entrance?.ring?[{ring:campus.courtParking.entrance.ring}]:[])].map(a=>bbox(a.ring));
 const excludes=excludeRings.filter(r=>r&&r.length>=3).map(bbox);
 const cwSpots=(roadMarkings.crosswalks||[]).map(cw=>{
  const r=network.routes.find(x=>x.osm===cw.osm);if(!r)return null;
  let trav=0;
  for(let i=1;i<r.points.length;i++){
   const a=r.points[i-1],b=r.points[i],len=Math.hypot(b.x-a.x,b.z-a.z);
   if(trav+len>=cw.distance||i===r.points.length-1){const t=Math.max(0,Math.min(1,(cw.distance-trav)/(len||1)));return{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,r:r.width/2+SIDEWALK_WIDTH+2};}
   trav+=len;
  }
  return null;
 }).filter(Boolean);
 const trees=[];
 const treeOffset=1.95; // inside [0, 3.6], leaving 1.2 m lateral clearance from street lamps at 0.75 m
 for(const cfg of roadsidePlanters){
  const route=network.routes.find(r=>r.osm===cfg.road);
  if(!route)continue;
  const nodes=routeSections(route);
  const dFrom=cfg.from??0,dTo=cfg.to??route.length;
  for(const side of cfg.sides){
   let nextDist=dFrom+(side<0?7:14);
   for(let i=1;i<nodes.length;i++){
    const a=nodes[i-1],b=nodes[i];
    if(a.distance>dTo)break;
    while(nextDist<=Math.min(b.distance,dTo)){
     const t=(nextDist-a.distance)/((b.distance-a.distance)||1);
     const mx=a.x+(b.x-a.x)*t,mz=a.z+(b.z-a.z)*t;
     const nx=a.nx+(b.nx-a.nx)*t,nz=a.nz+(b.nz-a.nz)*t,nl=Math.hypot(nx,nz)||1;
     const w=a.width+(b.width-a.width)*t;
     const x=mx+(nx/nl)*side*(w/2+treeOffset),z=mz+(nz/nl)*side*(w/2+treeOffset);
     nextDist+=ROADSIDE_TREE_SPACING;
     const y=heightAt(x,z);
     if(y===null||network.onMotorRoad(x,z))continue;
     if(sidewalkAt&&[[0,0],[.7,0],[-.7,0],[0,.7],[0,-.7]].some(([dx,dz])=>sidewalkAt(x+dx,z+dz)!==null))continue;
     const near=network.nearest(x,z,true);
     if(!near||near.d<near.width/2+.85)continue;
     if(passages.some(p=>Math.hypot(p.center[0]-x,p.center[1]-z)<3.6))continue;
     if(cwSpots.some(cw=>Math.hypot(cw.x-x,cw.z-z)<cw.r&&Math.abs(near.segment.route.osm-cfg.road)===0&&Math.hypot(cw.x-mx,cw.z-mz)<4.0))continue;
     if(obstacles.some(o=>x>=o.west-2.2&&x<=o.east+2.2&&z>=o.north-2.2&&z<=o.south+2.2&&ringDistance(x,z,o.ring)<2.2))continue;
     if(excludes.some(o=>x>=o.west-1.2&&x<=o.east+1.2&&z>=o.north-1.2&&z<=o.south+1.2&&ringDistance(x,z,o.ring)<1.2))continue;
     if(trees.some(tr=>Math.hypot(tr.x-x,tr.z-z)<6.5))continue;
     const size=.76+hash01(x,z,1)*.28,tint=hash01(x,z,2);
     trees.push({x,z,y,size,tint,road:cfg.road,side});
    }
   }
  }
 }
 const treeCells=new Map();
 for(const t of trees){const k=Math.floor(t.x/12)+','+Math.floor(t.z/12);if(!treeCells.has(k))treeCells.set(k,[]);treeCells.get(k).push(t);}
 function blocked(x,z,radius=.5){
  const cx=Math.floor(x/12),cz=Math.floor(z/12);
  for(let iz=cz-1;iz<=cz+1;iz++)for(let ix=cx-1;ix<=cx+1;ix++)
   for(const t of treeCells.get(ix+','+iz)||[])
    if(Math.hypot(x-t.x,z-t.z)<radius+.24*t.size)return true;
  return false;
 }
 return{config:roadsidePlanters,pieces,footprints:pieces,passages,heightAt,topAt,lips,trees,blocked};
}
