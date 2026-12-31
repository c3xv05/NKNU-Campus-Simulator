import {addHuanyuFacade} from '../huanyu/facade.js';
import {buildFurniture,furnitureLod} from './furniture.js';
import {addZhiliFacade} from './facade.js';
import {ringDistance} from '../../planar.js';
import {sidewalkPlan} from '../../data/sidewalk-plan.js';
import {ROAD_SURFACE_LIFT} from '../../sidewalk-layout.js';
import {createLibrarySurface} from '../library/interior.js';
import {createTechnologySurface} from '../technology/interior.js';
import {createDormSurface} from '../swallow-dorm/interior.js';
import {createStadiumSurface} from '../../facilities/stadium/surface.js';
import {addGarageDetails,inLightWell} from './garage.js';
import {createToilets,panelBlock} from './toilets.js';
import {createElevators,addElevators} from './elevators.js';
// Zhili B1–2F interior and plan-driven facade compiled from the reviewed floor plans (scripts/build-zhili-interior.py).
// Geometry is authored in the drawing frame (axis-aligned rectangles) and placed with one rigid transform.
export const ZHILI_OSM=444867693;
export const ZHILI_CLEARANCE=.08;
// Plan-driven interiors share this runtime: Zhili, Gauss, Huanyu, Swallow Restaurant, Bio A and Bio B, keyed by OSM id.
export const GAUSS_OSM=444867692,HUANYU_OSM=444867694,SWALLOW_OSM=381732645,BIO_A_OSM=444867696,BIO_B_OSM=444867695,PLAN_OSMS=[ZHILI_OSM,GAUSS_OSM,HUANYU_OSM,SWALLOW_OSM,BIO_A_OSM,BIO_B_OSM];
const prepared=new WeakMap();
function frame(t){return{toDrawing:(x,z)=>[t.a*(x-t.tx)+t.b*(z-t.tz),-t.b*(x-t.tx)+t.a*(z-t.tz)],toWorld:(x,y)=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz],angle:Math.atan2(-t.b,t.a)};}
const inRect=(p,r,m=0)=>p[0]>=r[0]-m&&p[0]<=r[2]+m&&p[1]>=r[1]-m&&p[1]<=r[3]+m;
const rectDistance=(p,r)=>Math.hypot(Math.max(r[0]-p[0],0,p[0]-r[2]),Math.max(r[1]-p[1],0,p[1]-r[3]));
const insideRegions=(p,regions)=>regions.some(([outer,...holes])=>ringDistance(p[0],p[1],outer)===0&&!holes.some(h=>ringDistance(p[0],p[1],h)===0));
// Index wall rectangles on a 4m grid so walking checks stay cheap.
// Closed footprint of a locked swing door (drawing a→b, axis-aligned): a 0.12 m band on the door line.
function swingRect(d){const t=.06;return[Math.min(d.a[0],d.b[0])-(d.a[1]===d.b[1]?0:t),Math.min(d.a[1],d.b[1])-(d.a[1]===d.b[1]?t:0),Math.max(d.a[0],d.b[0])+(d.a[1]===d.b[1]?0:t),Math.max(d.a[1],d.b[1])+(d.a[1]===d.b[1]?t:0)];}
function grid(rects){const cells=new Map();for(const r of rects)for(let i=Math.floor(r[0]/4);i<=Math.floor(r[2]/4);i++)for(let j=Math.floor(r[1]/4);j<=Math.floor(r[3]/4);j++){const k=i+','+j;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(r);}return(p,m)=>{const out=new Set();for(let i=Math.floor((p[0]-m)/4);i<=Math.floor((p[0]+m)/4);i++)for(let j=Math.floor((p[1]-m)/4);j<=Math.floor((p[1]+m)/4);j++)for(const r of cells.get(i+','+j)||[])out.add(r);return out;};}
// Gauss 101 (2026-12-23): rows with slanted edges are polygons: `ring` + `tris` in the drawing frame, `rect` is their bounding box.
const inTri=(p,[a,b,c])=>{const s=(u,v)=>(v[0]-u[0])*(p[1]-u[1])-(v[1]-u[1])*(p[0]-u[0]),x=s(a,b),y=s(b,c),z=s(c,a);return(x>=-1e-9&&y>=-1e-9&&z>=-1e-9)||(x<=1e-9&&y<=1e-9&&z<=1e-9);};
// Where a storey has no floor: the holes of its slab and the wells of the stairs coming up from the storey below (a well at the outline is no slab hole).
const voidRings=(data,fl)=>[...(fl.slab||[]).flatMap(p=>p.slice(1)),...(data.floors[data.floors.indexOf(fl)-1]?.stairs||[]).filter(s=>s.hole&&!s.tiers).map(({hole:h})=>[[h[0],h[1]],[h[2],h[1]],[h[2],h[3]],[h[0],h[3]]])];
export function createZhiliSurface(campus,terrain){return createPlanSurface(campus,terrain,ZHILI_OSM);}
// The library (buildings/library/interior.js), 科技大樓 (buildings/technology/interior.js) and 燕窩 (buildings/swallow-dorm/interior.js) have their own prism data but the same surface interface.
export function planSurfaces(campus,terrain){return [...PLAN_OSMS.map(o=>createPlanSurface(campus,terrain,o)),createLibrarySurface(campus,terrain),createTechnologySurface(campus,terrain),createDormSurface(campus,terrain),createStadiumSurface(campus,terrain)].filter(Boolean);}
export function createPlanSurface(campus,terrain,osm){
 if(!prepared.has(campus))prepared.set(campus,new Map());const cache=prepared.get(campus);if(cache.has(osm))return cache.get(osm);
 const data=campus.planInteriors?.[osm]??(osm===ZHILI_OSM?campus.zhiliInterior:null),building=[...campus.places,...campus.buildings].find(b=>b.osm===osm);
 if(!data||!building)return null;
 const f=frame(data.transform),base=terrain.platformHeight(building),H=data.floorHeight;
 // Walls, window glass/sills and glazed entrances all block; open entrances and doors do not.
 const floors=[...data.floors,...(data.upperFloors||[])].map(fl=>{const blocking=[...fl.walls.filter(w=>w[4]===undefined),...(fl.furnitureBlocks||[]),...(fl.sills||[]).map(s=>s.wc?panelBlock(s):s.rect),...(fl.toilets?.doors||[]).filter(d=>d.locked).map(swingRect),...(fl.blockOnly||[]),...(fl.doorLeaves||[]),...(fl.fireDoors||[]),...(fl.doorPosts||[]),...(fl.swingDoors||[]).filter(d=>d.locked).map(swingRect),...(fl.stairs||[]).filter(st=>st.divider).map(st=>st.divider),...fl.exits.filter(e=>!e.open).flatMap(e=>e.rect)];return{...fl,y:base+fl.level,h:fl.height??H,near:grid(blocking),blocking};});
 const elevators=data.elevators?.length?createElevators(data.elevators,data.floors.map(fl=>fl.label)):null;
 const stepRects=floors.flatMap(fl=>fl.exits.flatMap(e=>(e.steps||[]).map(t=>t.rect)));
 // Outdoor site pieces outside the outline (Swallow sunken loading yard and ramp, 2026-12): sloped walk triangles
 // [[x,y,h]x3] in the drawing frame with heights above the base, and blocking boxes {r,y:[bottom,top]}.
 const siteWalk=(data.site?.walk||[]).map(t=>{const xs=t.map(q=>q[0]),ys=t.map(q=>q[1]);return{t,r:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]};}),siteBlocks=[...(data.site?.boxes||[]).filter(b=>b.block),...(data.site?.blocks||[]),...data.floors.flatMap(fl=>fl.walls.filter(w=>w[4]!==undefined).map(w=>({r:w,y:[fl.level,fl.level+w[4]]})))];   // `blocks`: undrawn, height-limited (walls under a stair that people walk over)
 const siteHeight=p=>{for(const{t,r}of siteWalk){if(!inRect(p,r))continue;const[a,b,c]=t,d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(!d)continue;const u=((b[1]-c[1])*(p[0]-c[0])+(c[0]-b[0])*(p[1]-c[1]))/d,v=((c[1]-a[1])*(p[0]-c[0])+(a[0]-c[0])*(p[1]-c[1]))/d,w=1-u-v;if(u>=-1e-9&&v>=-1e-9&&w>=-1e-9)return u*a[2]+v*b[2]+w*c[2];}return null;};
 // `pit` = part of a floor that steps down below its level (Huanyu 101, 2026-12-23): its treads have negative heights and the floor's walls block down there too.
 const under=fl=>fl.y-.5-(fl.pit?.depth||0);
 function supportAt(x,z,y){
  const p=f.toDrawing(x,z);
  if(siteWalk.length){const h=siteHeight(p);if(h!==null){const yy=base+h+ZHILI_CLEARANCE;if(Math.abs(y-yy)<.6)return yy;}}
  if(ringDistance(p[0],p[1],data.outline)!==0&&!stepRects.some(r=>inRect(p,r)))return null;
  // Stairs first: the slab below a flight must never pull a walker down.
  let best=null,error=Infinity;
  for(const fl of floors){if(y<under(fl)||y>fl.y+fl.h+.6)continue;for(const s of fl.stairs){if(!inRect(p,s.rect))continue;for(const t of s.treads)if(inRect(p,t.rect)&&(!t.tris||t.tris.some(q=>inTri(p,q)))){const h=fl.y+t.height+ZHILI_CLEARANCE,e=Math.abs(y-h);if(e<.44&&e<error){best=h;error=e;}}}}
  for(const fl of floors)for(const e of fl.exits)for(const t of e.steps||[])if(inRect(p,t.rect)){const h=fl.y+t.height+ZHILI_CLEARANCE,er=Math.abs(y-h);if(er<.44&&er<error){best=h;error=er;}}
  if(best!==null)return best;
  // Driveway ramp (B1): the floor slopes from the garage mouth down to the sidewalk-tile pad at the road.
  for(const fl of floors){const r=fl.ramp;if(!r||y<fl.y-.75-Math.max(0,r.drop)||y>fl.y+.9+Math.max(0,-r.drop)||!inRect(p,r.rect))continue;const t=Math.min(1,Math.max(0,(p[1]-r.rect[1])/(r.rect[3]-r.rect[1])));return fl.y+ZHILI_CLEARANCE-r.drop*t;}
  for(const fl of floors)if(Math.abs(y-fl.y-ZHILI_CLEARANCE)<.85&&insideRegions(p,fl.slab))return fl.y+ZHILI_CLEARANCE;
  return null;
 }
 function blocked(x,z,r,y,riding=false){
  const p=f.toDrawing(x,z);for(const b of siteBlocks)if(y<base+b.y[1]-.3&&y+1.6>base+b.y[0]&&rectDistance(p,b.r)<r+.02)return true;
  if(ringDistance(p[0],p[1],data.outline)>=r+.05)return false;
  for(const fl of floors){if(y<under(fl)||y>fl.y+fl.h-.7)continue;const d=ringDistance(p[0],p[1],fl.outline);if(d>=r+.05)continue;
   // Riding stays out of the building, except on the B1 driveway ramp down to the street (user 2026-11-25: an invisible threshold stopped scooters at the mouth).
   if(riding&&fl.level>0&&!(fl.ramp&&inRect(p,[fl.ramp.rect[0],fl.ramp.rect[1],fl.ramp.rect[2],fl.ramp.rect[3]+1.2])))return true;   // user 2026-11-25: scooters ride on the ground floor and the basement; upper floors stay on foot
   if(elevators?.blocked(p,r,floors.indexOf(fl),riding))return true;   // closed landing doors
   for(const w of fl.near(p,r+.1))if(rectDistance(p,w)<r+.02)return true;
   if(d===0&&!(fl.openAreas||[]).some(a=>inRect(p,a))&&supportAt(x,z,y)===null)return true;
  }
  return false;
 }
 // Is there a wall here (furniture left out)? Used by room-search.js to stay in the same room.
 const wallAt=(x,z,y)=>{const p=f.toDrawing(x,z);for(const fl of floors){if(y<under(fl)||y>fl.y+fl.h-.7)continue;if(fl.walls.some(w=>rectDistance(p,w)<.06)||(fl.sills||[]).some(s=>rectDistance(p,s.wc?panelBlock(s):s.rect)<.06))return true;}return false;};
 // B1 garage concrete (driveway and lanes) counts as road for scooter speed; any other supported indoor floor is tile.
 function triContains(t,x,z){const d=(t[1][1]-t[2][1])*(t[0][0]-t[2][0])+(t[2][0]-t[1][0])*(t[0][1]-t[2][1]);if(!d)return false;const a=((t[1][1]-t[2][1])*(x-t[2][0])+(t[2][0]-t[1][0])*(z-t[2][1]))/d,b=((t[2][1]-t[0][1])*(x-t[2][0])+(t[0][0]-t[2][0])*(z-t[2][1]))/d;return a>=0&&b>=0&&a+b<=1;}
 function groundKind(x,z,y){const h=supportAt(x,z,y);if(h===null)return null;const p=f.toDrawing(x,z);if(siteHeight(p)!==null&&ringDistance(p[0],p[1],data.outline)!==0)return'road';for(const fl of floors){if(Math.abs(h-fl.y)>1.3)continue;if(fl.ramp&&inRect(p,fl.ramp.rect))return'road';for(const t of fl.garageTriangles||[])if(triContains(t,x,z))return'road';}return'tile';}
 const result={base,floors,frame:f,elevators,supportAt,blocked,wallAt,groundKind,contains:(x,z)=>{const p=f.toDrawing(x,z);return ringDistance(p[0],p[1],data.outline)===0;}};result.osm=osm;cache.set(osm,result);return result;
}
// Terrain is cut away under the lowest floor and, where a basement lies under a part of 1F only (`foundations`: Gauss, Huanyu), under all of 1F: the hillside came up through the other rooms (2026-12-30).
export const planGroundCuts=data=>data.floors.filter((fl,i)=>!i||data.foundations&&fl.label==='1F').flatMap(fl=>fl.slabTriangles);
export function zhiliSupportAt(x,z,y,campus,terrain){for(const s of planSurfaces(campus,terrain)){const h=s.supportAt(x,z,y);if(h!==null)return h;}return null;}
// Meshes: slabs, walls with real window openings, lintels, stair halls and treads, entrances, plan facade for 3F+.
export function addZhiliInterior(THREE,parent,campus,terrain,data,network){
 const osm=data.building??ZHILI_OSM,key=data.key||'zhili';(campus.planInteriors??={})[osm]=data;if(osm===ZHILI_OSM)campus.zhiliInterior=data;const building=campus.places.find(b=>b.osm===osm),base=terrain.platformHeight(building),H=data.floorHeight,SLAB=data.slab||.2,f=frame(data.transform);
 // Driveway ramp (B1): the drop from the floor to the sidewalk-tile pad at the road is measured from the live road height (S05 grade changes move it).
 const padPolys=(sidewalkPlan.curbCuts||[]).map(p=>p.ring),padTop=(x,z)=>(network?network.surfaceHeight(x,z):terrain.height(x,z))+ROAD_SURFACE_LIFT+.004,padAt=(x,z)=>padPolys.some(r=>ringDistance(x,z,r)===0);
 for(const fl of data.floors)if(fl.ramp){const r=fl.ramp.rect,[wx,wz]=f.toWorld((r[0]+r[2])/2,r[3]+.3);fl.ramp.drop=base+fl.level+.004-padTop(wx,wz);}
 // Entrances: open where the ground outside meets the floor; a landing and indoor steps when it is up to 1.6m higher; otherwise glazed.
 for(const fl of data.floors)for(const e of fl.exits){const cy=campus.courtyard?.floorRegions,zb=terrain.platformHeight(campus.places.find(b=>b.osm===campus.levelLink?.from)),gb=terrain.platformHeight(campus.places.find(b=>b.osm===campus.levelLink?.to)),decks=cy?[['lower',zb],['upper',zb+(campus.courtyard.floorHeight||3.6)],['gaussCourt',gb]].filter(([k])=>cy[k]&&insideRegions(e.outside,cy[k])).map(([,h])=>h):[],deck=decks.length?decks.reduce((a,h)=>Math.abs(h-(base+fl.level))<Math.abs(a-(base+fl.level))?h:a):null,padG=(()=>{const[ox,oz]=e.outside,[ix,iz]=e.inside,l=Math.hypot(ox-ix,oz-iz)||1;for(let s=.8;s<=4.5;s+=.4){const px=ox+(ox-ix)/l*s,pz=oz+(oz-iz)/l*s;if(padAt(px,pz))return padTop(px,pz);}return null;})(),g=deck??padG??(network?network.walkHeight(...e.outside,terrain.height(...e.outside)):terrain.height(...e.outside)),rise=g-(base+fl.level);e.rise=rise;e.open=Boolean(e.forceOpen)||Math.abs(rise)<.45||e.header===false;
  if(e.manual&&e.header!==false&&rise>=.45&&rise<=1.6){const a=f.toDrawing(...e.line[0]),b=f.toDrawing(...e.line[1]),o=f.toDrawing(...e.outside),i=f.toDrawing(...e.inside),mid=[(a[0]+b[0])/2,(a[1]+b[1])/2],len=Math.hypot(i[0]-o[0],i[1]-o[1]),u=[(i[0]-o[0])/len,(i[1]-o[1])/len],half=Math.hypot(b[0]-a[0],b[1]-a[1])/2,n=Math.ceil(rise/.18),h=rise/n,rect=(d0,d1)=>{const p0=[mid[0]+u[0]*d0,mid[1]+u[1]*d0],p1=[mid[0]+u[0]*d1,mid[1]+u[1]*d1],across=[Math.abs(u[1])*half,Math.abs(u[0])*half];return[Math.min(p0[0],p1[0])-across[0],Math.min(p0[1],p1[1])-across[1],Math.max(p0[0],p1[0])+across[0],Math.max(p0[1],p1[1])+across[1]];};
   e.steps=[{rect:rect(-.3,1.2),height:rise}];for(let k=0;k<n-1;k++)e.steps.push({rect:rect(1.2+k*.3,1.2+(k+1)*.3),height:rise-(k+1)*h});e.open=true;}
  // Ground lower than the floor (east main entrance on S05, drawing 階梯): outdoor steps down from the threshold.
  if(e.manual&&rise<=-.45&&rise>=-2.6){const a=f.toDrawing(...e.line[0]),b=f.toDrawing(...e.line[1]),o=f.toDrawing(...e.outside),i=f.toDrawing(...e.inside),mid=[(a[0]+b[0])/2,(a[1]+b[1])/2],len=Math.hypot(i[0]-o[0],i[1]-o[1]),u=[(i[0]-o[0])/len,(i[1]-o[1])/len],half=Math.hypot(b[0]-a[0],b[1]-a[1])/2+.3,n=Math.ceil(-rise/.17),h=-rise/n,rect=(d0,d1)=>{const p0=[mid[0]+u[0]*d0,mid[1]+u[1]*d0],p1=[mid[0]+u[0]*d1,mid[1]+u[1]*d1],across=[Math.abs(u[1])*half,Math.abs(u[0])*half];return[Math.min(p0[0],p1[0])-across[0],Math.min(p0[1],p1[1])-across[1],Math.max(p0[0],p1[0])+across[0],Math.max(p0[1],p1[1])+across[1]];};
   e.steps=[];for(let k=0;k<n-1;k++)e.steps.push({rect:rect(-(k+1)*.3,-k*.3),height:-(k+1)*h,bottom:rise-.4});e.open=true;}}
 const group=new THREE.Group();group.name=key+'-interior';parent.add(group);const blockers=[],props=new THREE.Group();props.name=key+'-interior-details';group.add(props);
 const mats={};for(const[k,c]of Object.entries({outer:data.palette?.outer??0xa7644e,trim:data.palette?.trim??0xbdbcb1,inner:0xece6d6,floor:0xd3cfc4,ceiling:0xe4e2da,frame:data.palette?.frame??0x8f938c,tread:0xc9c5b8,glass:0x6f98a3,steel:0x7f898b,wood:0xa87c50,metal:0x8f979c,fabric:0x4f6f98,board:0x2e4a3c,white:0xeeeeea,dark:0x3b3d40,screen:0xe6e8ea,green:0x2f6d4a,orange:0xd96b27,red:0xb83b3b}))mats[k]=k==='ceiling'?new THREE.MeshBasicMaterial({color:c,side:THREE.DoubleSide}):new THREE.MeshStandardMaterial({color:c,roughness:.88,side:THREE.DoubleSide,...(k==='glass'?{transparent:true,opacity:.5,roughness:.3}:{}),...(['inner','floor','tread','wood','metal','fabric','board','white','dark','screen','green','orange','red'].includes(k)?{emissive:c,emissiveIntensity:.38}:{})});
 mats.glass.userData.nightGlow=true;mats.glass.userData.glowStrength=.5;if(osm===ZHILI_OSM||data.palette?.glassOutside)mats.glass.emissiveIntensity=0;   // clear by day, lit at night
 mats.glassShut=mats.glass.clone();Object.assign(mats.glassShut,{color:new THREE.Color(0x5d757a),transparent:false,opacity:1,roughness:.55});   // outer windows of closed rooms: opaque, same night light
 for(const[k,c,metal]of[['leafWood',0xa07a55],['leafWoodDark',0x7d5d40],['leafSteel',0x8d9a97],['leafSteelDark',0x66726f],['leafMetal',0xb4babb,.2],['leafKey',0x3a3f41]]){const m=mats[k]=new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.38,roughness:metal?.4:.75,metalness:metal??0});if(osm===ZHILI_OSM)Object.assign(m.userData,{nightGlow:true,dayFill:true,glowStrength:.3});}
 // Interior finish (Zhili, user 2026-11-19): square floor tiles, off-white walls, black skirting, T-bar ceiling with recessed lights.
 const fin=data.finish,surf={};
 if(fin){mats.inner.color.set(fin.wall);mats.inner.emissive.set(fin.wall);mats.inner.emissiveIntensity=.72;mats.innerB1=mats.inner.clone();mats.innerB1.emissiveIntensity=.42;
  // User 2026-12-24: the basement is lit by its own lamps day and night, so its door frames, railings and plant must not fall back on daylight (they went black after dark).
  if(osm===ZHILI_OSM)for(const k of ['frame','steel','trim']){const m=mats[k+'B1']=mats[k].clone();m.emissive.copy(m.color);m.emissiveIntensity=.38;}
  // User 2026-12-25: the other floors' door / window frames and toilets keep their own colour under the lamps after dark. Day values are unchanged:
  // the fill (day-night.js nightGlow, dayFill = own colour instead of the warm window glow) only fades in with the night. Set after the B1 clones, which are lit all day.
  if(osm===ZHILI_OSM)for(const k of ['frame','steel']){const m=mats[k];m.emissive.copy(m.color);m.emissiveIntensity=0;Object.assign(m.userData,{nightGlow:true,dayFill:true,glowStrength:.45});}
  // User 2026-12-23 (1F first, then every floor): the emissive paint plus daylight clipped to pure white. The painted walls of finish.paint floors are
  // unlit like the ceiling panels (outdoor sun never reaches them): a matt off-white with a fine, faint roller texture, no baked light.
  if(fin.paint){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,256,256);
   for(let k=0;k<9000;k++){g.fillStyle=`rgba(96,88,74,${Math.random()*.045})`;g.fillRect(Math.random()*256,Math.random()*256,1,1+Math.random());}
   const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
   mats.paintWall=new THREE.MeshBasicMaterial({color:fin.paint.color,map:t,vertexColors:true});
   // B05's rake and stage: unlit like the walls (the sun bleached them by day and they went dark at night).
   mats.tier=new THREE.MeshBasicMaterial({color:0xb9b3a6,map:t,vertexColors:true});mats.stage=new THREE.MeshBasicMaterial({color:0xb08a62,map:t,vertexColors:true});
   mats.innerFrost=new THREE.MeshBasicMaterial({color:0xb7bfba});   // corridor windows of closed rooms (user 2026-12-27): frosted, nothing shows through
   mats.innerGlass=new THREE.MeshBasicMaterial({color:0xb9c9c8,transparent:true,opacity:.2,depthWrite:false,side:THREE.DoubleSide});}   // clear corridor windows, no night glow
  mats.skirting=new THREE.MeshStandardMaterial({color:fin.skirting,roughness:.6});
  const canvasTex=(size,draw)=>{const c=document.createElement('canvas');c.width=c.height=size;draw(c.getContext('2d'),size);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;};
  // 2×2 floor tiles per texture repeat, slight shade variation, grey grout.
  const tiles=canvasTex(256,(g,n)=>{const h=n/2,shades=['#d8d4cb','#d3cfc6','#d6d2c9','#d1cdc3'];for(let i=0;i<2;i++)for(let j=0;j<2;j++){g.fillStyle=shades[i*2+j];g.fillRect(i*h,j*h,h,h);}
   for(let k=0;k<1400;k++){g.fillStyle=`rgba(120,110,95,${Math.random()*.08})`;g.fillRect(Math.random()*n,Math.random()*n,2,2);}g.fillStyle='#a9a398';for(const s of[0,h]){g.fillRect(s,0,3,n);g.fillRect(0,s,n,3);}});
  tiles.colorSpace=THREE.SRGBColorSpace;
  surf.floor=new THREE.MeshStandardMaterial({map:tiles,roughness:.45,emissive:0xffffff,emissiveMap:tiles,emissiveIntensity:.32});if(fin.paint)surf.floorIndoor=new THREE.MeshBasicMaterial({map:tiles});surf.floorRepeat=2*fin.tile;
  // 4×4 ceiling panels per repeat (2.4 m): mineral-fibre boards on a grey T-bar grid, one 60×120 recessed light.
  const P=4,draw=(lightOnly)=>(g,n)=>{const s=n/P;g.fillStyle=lightOnly?'#4a4a48':'#dcdbd3';g.fillRect(0,0,n,n);
   if(!lightOnly)for(let k=0;k<2600;k++){g.fillStyle=`rgba(110,110,100,${Math.random()*.12})`;g.fillRect(Math.random()*n,Math.random()*n,1.5,1.5);}
   g.fillStyle=lightOnly?'#ffffff':'#ffffff';g.fillRect(s+4,s+4,s-8,2*s-8);
   if(!lightOnly){g.strokeStyle='#e4e6ea';g.lineWidth=2;for(let k=1;k<6;k++){const x=s+4+k*(s-8)/6;g.beginPath();g.moveTo(x,s+6);g.lineTo(x,3*s-6);g.stroke();}}
   g.fillStyle=lightOnly?'#2c2c2a':'#a9aaa5';for(let k=0;k<=P;k++){g.fillRect(k*s-2,0,4,n);g.fillRect(0,k*s-2,n,4);}};
  const ceilMap=canvasTex(512,draw(false));ceilMap.colorSpace=THREE.SRGBColorSpace;
  // Garage: sealed concrete floor, white stall paint, bare tube lights (B1 parking, user 2026-11-19).
  const conc=canvasTex(256,(g,n)=>{g.fillStyle='#8f9390';g.fillRect(0,0,n,n);for(let k=0;k<4000;k++){const v=Math.random();g.fillStyle=`rgba(${v<.5?60:200},${v<.5?62:205},${v<.5?60:200},${Math.random()*.08})`;g.fillRect(Math.random()*n,Math.random()*n,2,2);}});
  conc.colorSpace=THREE.SRGBColorSpace;surf.garage=new THREE.MeshStandardMaterial({map:conc,roughness:.75,emissive:0xffffff,emissiveMap:conc,emissiveIntensity:.25});
  mats.paint=new THREE.MeshBasicMaterial({color:0xf2f2ec});mats.lamp=new THREE.MeshBasicMaterial({color:0xffffff});
  surf.ceiling=new THREE.MeshBasicMaterial({map:ceilMap,side:THREE.DoubleSide});/* unlit: the hemisphere light tints a lit ceiling green */surf.ceilingRepeat=4*fin.ceilingPanel;}
 // A flat surface over drawing-frame triangles with UVs aligned to the building grid (tiles and ceiling panels).
 function surface(triangles,y,mat,repeat,name){const pos=[],uv=[];for(const t of triangles)for(const[x,z]of t){pos.push(x,y,z);const d=f.toDrawing(x,z);uv.push(d[0]/repeat,d[1]/repeat);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();const m=new THREE.Mesh(g,mat);m.name=name;m.receiveShadow=(mat!==surf.ceiling&&mat!==surf.floorIndoor&&mat!==mats.paint&&mat!==mats.lamp);group.add(m);return m;}
 const cube=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D(),batches=new Map();
 const ringGap=(x,y,ring)=>ring.rings?Math.min(...ring.rings.map(q=>ringDistance(x,y,q))):ringDistance(x,y,ring);   // `wallRings`: a floor whose walls stand round several halls (Huanyu's roof)
 const isExterior=(r,ring)=>[[r[0]-.15,(r[1]+r[3])/2],[r[2]+.15,(r[1]+r[3])/2],[(r[0]+r[2])/2,r[1]-.15],[(r[0]+r[2])/2,r[3]+.15]].some(([x,y])=>ringGap(x,y,ring)>0);
 let dimWalls=false;   // the B1 car park level: walls lit by tubes only
 let paintFloor='',paintWalls=false,wallPieces=[],openings=[],voids=[],skirtCuts=[];   // floors listed in finish.paint use the matt wall paint
 // Brick that ends exactly at the plaza floor (Gauss 1F under the lower plaza) stops 12 cm lower, inside the 25 cm slab, else its top shows as red hairlines in the paving, from far away too.
 const plazaFloor=campus.levelLink&&osm===campus.levelLink.to?terrain.platformHeight(campus.places.find(b=>b.osm===campus.levelLink.from)):null;
 // 2026-12-24 (user: basement walls above the plaza floor): the same for every plan building under either plaza floor, but only where the paving really covers the brick.
 const plazaFloors=(()=>{const c=campus.courtyard,from=campus.levelLink&&campus.places.find(b=>b.osm===campus.levelLink.from);if(!c?.floorRegions||!from)return[];const y=terrain.platformHeight(from);return[[y,[...c.floorRegions.lower,...(c.floorRegions.lowerLawn||[])]],[y+c.floorHeight,c.floorRegions.upper]];})();
 function rectBox(r,y0,y1,key){
  const deck=key==='outer'&&y1-y0>.2&&plazaFloors.find(([y])=>y1>y-.03&&y1<y+.012);if(!deck)return box3(r,y0,y1,key);
  const ax=r[2]-r[0]>=r[3]-r[1]?0:1,L=r[ax+2]-r[ax],n=Math.max(1,Math.round(L/.2)),mid=(r[1-ax]+r[3-ax])/2;
  const under=i=>{const p=[mid,mid];p[ax]=r[ax]+(i+.5)*L/n;const w=f.toWorld(...p);return deck[1].some(([o,...holes])=>ringDistance(...w,o)<.15&&!holes.some(h=>ringDistance(...w,h)===0&&!h.some((a,k)=>segmentGap(w,a,h[(k+1)%h.length])<.15)));};
  for(let i=0,j;i<n;i=j){const u=under(i);for(j=i+1;j<n&&under(j)===u;)j++;const q=r.slice(0,4);q[ax]=r[ax]+i*L/n;q[ax+2]=r[ax]+j*L/n;box3(q,y0,u?deck[0]-.12:y1,key);}
 }
 const segmentGap=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);};
 // 2026-12-30: the measured wall pieces end up to 5 cm in front of or behind the outline; their sunlit side faces drew light hairlines all over the brick. The outside faces of Huanyu and Gauss therefore all stand 2 cm in front of the outline, which also covers the floor slabs' edges.
 const facadeRings=osm===ZHILI_OSM?{}:Object.fromEntries(data.floors.map(fl=>[fl.label,fl.wallRings||[fl.outline]]));
 function onOutline(r){const q=r.slice(0,4);for(const i of[0,1,2,3]){const c=i%2,o=1-c;let best=.056,at=null;for(const ring of facadeRings[paintFloor]||[])for(let k=0;k<ring.length;k++){const a=ring[k],b=ring[(k+1)%ring.length];if(Math.abs(a[c]-b[c])>.002)continue;
   const g=Math.abs(a[c]-r[i]);if(g<best&&Math.min(r[o+2],Math.max(a[o],b[o]))-Math.max(r[o],Math.min(a[o],b[o]))>Math.min(.05,(r[o+2]-r[o])*.5)){const m=(Math.max(r[o],Math.min(a[o],b[o]))+Math.min(r[o+2],Math.max(a[o],b[o])))/2,p=[m,m];p[c]=a[c]+.01;const sg=ringDistance(p[0],p[1],ring)>0?1:-1;if(sg!==(i<2?-1:1))continue;best=g;at=a[c]+sg*.02;}}if(at!==null)q[i]=at;}
  return q[2]-q[0]>.01&&q[3]-q[1]>.01?q:r;}
 function box3(r,y0,y1,key,asIs){if(key==='outer'&&!asIs)r=onOutline(r);if(key==='outer'&&plazaFloor!==null&&Math.abs(y1-plazaFloor)<.012)y1=plazaFloor-.12;if(y1-y0<=.001)return;if(paintWalls&&key==='inner')key='paintWall';if(dimWalls&&mats[key+'B1'])key+='B1';const [x,z]=f.toWorld((r[0]+r[2])/2,(r[1]+r[3])/2);if(!batches.has(key))batches.set(key,[]);batches.get(key).push({floor:paintFloor,w:r[2]-r[0],h:y1-y0,d:r[3]-r[1],x,y:(y0+y1)/2,z});}
 // Box along a slanted drawing segment a→b (e.g. the glazed bay beside 乙梯): length along, 'across' thick, shifted 'out' along n.
 function oBox(a,b,across,y0,y1,key,n=[0,0],out=0,extend=0){if(y1-y0<=.001)return;if(paintWalls&&key==='inner')key='paintWall';if(dimWalls&&mats[key+'B1'])key+='B1';const wa=f.toWorld(a[0]+n[0]*out,a[1]+n[1]*out),wb=f.toWorld(b[0]+n[0]*out,b[1]+n[1]*out),len=Math.hypot(wb[0]-wa[0],wb[1]-wa[1]);if(!batches.has(key))batches.set(key,[]);batches.get(key).push({floor:paintFloor,w:len+extend,h:y1-y0,d:across,x:(wa[0]+wb[0])/2,y:(y0+y1)/2,z:(wa[1]+wb[1])/2,ang:Math.atan2(-(wb[1]-wa[1]),wb[0]-wa[0])});}
 function addAutoDoor(d,y){
  const A=d.a,B=d.b,L=Math.hypot(B[0]-A[0],B[1]-A[1]);if(L<.4)return;
  const u=[(B[0]-A[0])/L,(B[1]-A[1])/L],n=d.side||[-u[1],u[0]],off=d.offset??.09,H0=d.height??2.2,lw=L/2+.04;
  const at=(t,o=off)=>f.toWorld(A[0]+u[0]*t+n[0]*o,A[1]+u[1]*t+n[1]*o),ang=Math.atan2(-(f.toWorld(...B)[1]-f.toWorld(...A)[1]),f.toWorld(...B)[0]-f.toWorld(...A)[0]);
  oBox([A[0]-u[0]*.06,A[1]-u[1]*.06],[B[0]+u[0]*.06,B[1]+u[1]*.06],.16,y+H0,y+2.25,'dark',n,off);   // track / operator housing
  const [cx,cz]=at(L/2),leaves=[];
  for(const sgn of[-1,1]){
   const leaf=new THREE.Group();leaf.rotation.y=ang;
   const box=(w,h,dd,px,py,key)=>{const m=new THREE.Mesh(cube,mats[key]);m.scale.set(w,h,dd);m.position.set(px,py,0);leaf.add(m);return m;};
   const pane=box(lw-.08,H0-.12,.02,0,H0/2,'glass');
   box(lw,.06,.05,0,.03,'steel');box(lw,.06,.05,0,H0-.03,'steel');box(.05,H0,.05,-lw/2+.025,H0/2,'steel');box(.05,H0,.05,lw/2-.025,H0/2,'steel');
   leaves.push({leaf,sgn,pane});group.add(leaf);}
  const place=t=>{for(const l of leaves){const s0=L/2+l.sgn*(lw/2-.02)+l.sgn*t*(lw-.1),[wx,wz]=at(s0,off+(l.sgn>0?.035:-.035));l.leaf.position.set(wx,y,wz);}};
  let open=0,last=performance.now();place(0);
  const tick=(r,sc,cam)=>{const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now;if(dt<=0)return;
   const near=Math.hypot(cam.position.x-cx,cam.position.z-cz)<(d.range??4.2)&&cam.position.y>y-.5&&cam.position.y<y+3.6;
   const target=near?1:0;if(Math.abs(target-open)<.001)return;open+=Math.sign(target-open)*Math.min(Math.abs(target-open),dt*1.6);place(open);};
  for(const l of leaves)l.pane.onBeforeRender=tick;
 }
 function addSwingDoor(d,y){
  const A=d.a,B=d.b,L=Math.hypot(B[0]-A[0],B[1]-A[1]);if(L<.4)return;
  const u=[(B[0]-A[0])/L,(B[1]-A[1])/L],n=[-u[1],u[0]],H0=d.height??2.2,lw=(d.single?L:L/2)-.01;   // single: one leaf hinged at a
  oBox(A,B,.12,y+H0,y+2.4,'frame');                                       // transom
  const wA=f.toWorld(...A),wB=f.toWorld(...B),ang=Math.atan2(-(wB[1]-wA[1]),wB[0]-wA[0]),nw=(()=>{const p=f.toWorld(A[0]+n[0],A[1]+n[1]);return[p[0]-wA[0],p[1]-wA[1]];})();
  const leaves=[];
  for(const[h,base]of d.single?[[wA,ang]]:[[wA,ang],[wB,ang+Math.PI]]){
   const g=new THREE.Group();g.position.set(h[0],y,h[1]);g.rotation.y=base;
   const box=(w,hh,dd,px,py,key)=>{const m=new THREE.Mesh(cube,mats[key]);m.scale.set(w,hh,dd);m.position.set(px,py,0);g.add(m);return m;};
   const pane=box(lw-.1,H0-.16,.02,lw/2,H0/2,'glass');
   box(lw,.08,.05,lw/2,.04,'steel');box(lw,.08,.05,lw/2,H0-.04,'steel');box(.06,H0,.05,.03,H0/2,'steel');box(.06,H0,.05,lw-.03,H0/2,'steel');
   for(const sd of[-1,1])box(.03,.7,.03,lw-.16,1.05,'dark').position.z=sd*.06;   // pull handles on both faces
   leaves.push({g,base,pane});group.add(g);}
  if(d.locked)return;
  const mid=[(wA[0]+wB[0])/2,(wA[1]+wB[1])/2];let open=0,dir=1,last=performance.now();
  const tick=(r,sc,cam)=>{const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now;if(dt<=0)return;
   const dx=cam.position.x-mid[0],dz=cam.position.z-mid[1],near=Math.hypot(dx,dz)<(d.range??3.2)&&cam.position.y>y-.5&&cam.position.y<y+3.6;
   if(open<.02)dir=(dx*nw[0]+dz*nw[1])>0?-1:1;   // swing to the side away from the camera: side = dir*nw
   const target=near?1:0;if(Math.abs(target-open)<.001)return;open+=Math.sign(target-open)*Math.min(Math.abs(target-open),dt*2.2);
   for(const l of leaves){const r2=l.base+.1,sg=(Math.cos(r2)*nw[0]-Math.sin(r2)*nw[1])*dir>0?1:-1;l.g.rotation.y=l.base+sg*open*Math.PI*.47;}};
  for(const l of leaves)l.pane.onBeforeRender=tick;
 }
 // 寰宇、高斯 (user 2026-12-30): the room number in large type over every door, the name small below it; a closed room shows its number only
 function numberPlate(txt,px,y,pz,ang){const[,num,name]=/^(\S+)\s*(.*)$/.exec(txt),c=document.createElement('canvas');c.width=384;c.height=name?208:144;const g=c.getContext('2d');
  g.fillStyle='#23434b';g.fillRect(0,0,c.width,c.height);g.strokeStyle='#d6c59a';g.lineWidth=6;g.strokeRect(4,4,c.width-8,c.height-8);g.fillStyle='#fff1cc';g.textAlign='center';g.textBaseline='middle';
  g.font='bold 118px sans-serif';g.fillText(num,192,name?76:78);if(name){g.font=`bold ${Math.min(46,Math.floor(340/name.length))}px sans-serif`;g.fillText(name,192,168);}
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const w=.8,h=w*c.height/384,m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,side:THREE.FrontSide}));
  m.name=key+'-number-'+num;m.position.set(px,y+2.31+h/2,pz);m.rotation.y=ang;props.add(m);}
 const slanted=(a,b)=>{const dx=Math.abs(b[0]-a[0]),dy=Math.abs(b[1]-a[1]);return Math.min(dx,dy)>.15*Math.max(dx,dy);};
 function slab(triangles,top,bottom,key,name){const pos=[],edgeCount=new Map(),edgePts=new Map();
  const ek=(a,b)=>`${Math.round(a[0]*1e3)},${Math.round(a[1]*1e3)}>${Math.round(b[0]*1e3)},${Math.round(b[1]*1e3)}`;
  for(const t of triangles){for(const[x,z]of t)pos.push(x,top,z);for(const[x,z]of[...t].reverse())pos.push(x,bottom,z);
   for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3],k=ek(a,b),rk=ek(b,a);if(edgeCount.has(rk))edgeCount.set(rk,edgeCount.get(rk)+1);else{edgeCount.set(k,(edgeCount.get(k)||0)+1);edgePts.set(k,[a,b]);}}}
  for(const [k,cnt] of edgeCount){if(cnt!==1)continue;const [a,b]=edgePts.get(k);pos.push(a[0],top,a[1],b[0],top,b[1],b[0],bottom,b[1],a[0],top,a[1],b[0],bottom,b[1],a[0],bottom,a[1]);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();const m=new THREE.Mesh(g,mats[key]);m.name=name;m.receiveShadow=(key==='outer'||key==='floor');group.add(m);blockers.push(m);return m;}
 function plate(text,x,y,z,angle,width=1,bg='#23434b',fg='#fff1cc'){const c=document.createElement('canvas');c.width=384;c.height=144;const g=c.getContext('2d');if(bg){g.fillStyle=bg;g.fillRect(0,0,384,144);}g.fillStyle=fg;g.font=bg?'bold 80px serif':'bold 48px serif';g.textAlign='center';if(bg)g.fillText(text,192,100);else[...text].forEach((ch,i,a)=>g.fillText(ch,192+(i-(a.length-1)/2)*88,90));   // single letters on the wall
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(width,width*.375),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide,...(bg?{}:{alphaTest:.4})}));m.position.set(x,y,z);m.rotation.y=angle;props.add(m);return m;}
 // A window pane on an outline edge (drawing a→b with outward normal), plus head/sill trim and a mullion.
 // Windows that look dark by day from outside only (Heping's photographed buildings): one quad per pane, culled from the room side.
 const outsideGlass=[];
 function pane(w,y,out=0){const glass=w.opaque?'glassShut':'glass';if(data.palette?.glassOutside&&!w.inner){const p=[w.a,w.b].map(q=>f.toWorld(q[0]+w.normal[0]*.04,q[1]+w.normal[1]*.04)),o=f.toWorld(w.a[0]+w.normal[0],w.a[1]+w.normal[1]),i0=f.toWorld(...w.a),nx=o[0]-i0[0],nz=o[1]-i0[1],flip=-(p[1][1]-p[0][1])*nx+(p[1][0]-p[0][0])*nz<0,[a,b]=flip?[p[1],p[0]]:p,lo=y+w.sill,hi=y+w.head;outsideGlass.push(a[0],lo,a[1],b[0],lo,b[1],b[0],hi,b[1],a[0],lo,a[1],b[0],hi,b[1],a[0],hi,a[1]);}if(slanted(w.a,w.b)){oBox(w.a,w.b,.06,y+w.sill,y+w.head,glass,w.normal,out);oBox(w.a,w.b,.16,y+w.sill-.08,y+w.sill,'trim',w.normal,out,.2);oBox(w.a,w.b,.16,y+w.head,y+w.head+.1,'trim',w.normal,out,.2);return;}const len=Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1]),horiz=Math.abs(w.b[1]-w.a[1])<Math.abs(w.b[0]-w.a[0]),cx=(w.a[0]+w.b[0])/2+w.normal[0]*out,cy=(w.a[1]+w.b[1])/2+w.normal[1]*out,r=(along,across)=>horiz?[cx-along/2,cy-across/2,cx+along/2,cy+across/2]:[cx-across/2,cy-along/2,cx+across/2,cy+along/2];
  rectBox(r(len+(w.opaque?.3:0),.06),y+w.sill,y+w.head,glass);/* a closed room's pane runs into the wall: no slit beside it */rectBox(r(len+.2,.16),y+w.sill-.08,y+w.sill,'trim');rectBox(r(len+.2,.16),y+w.head,y+w.head+.1,'trim');rectBox(r(.07,.1),y+w.sill,y+w.head,'frame');}
 // Distance from a door's line to the face its plate hangs on: the lintel is often thicker than the door frame and hid the plates (Gauss, 2026-12-30).
 function plaqueReach(fl,d,least){if(!d.out)return least;const A=f.toDrawing(...d.line[0]),B=f.toDrawing(...d.line[1]),o=Math.abs(d.out[0])>.5?0:1,t=1-o,sg=Math.sign(d.out[o]),c=(A[o]+B[o])/2,m=(A[t]+B[t])/2;let reach=least;
  for(const r of[...fl.lintels,...(fl.heads||[]).map(h=>h.rect)])if(r[t]<m+.3&&r[t+2]>m-.3&&r[o]<c+.05&&r[o+2]>c-.05)reach=Math.max(reach,sg>0?r[o+2]-c+.015:c-r[o]+.015);return reach;}
 // A permanently shut door leaf (user 2026-12-27: finish the closed doors properly). Both faces: hinges, lever handle on its plate, lock cylinder and
 // kick plate; 'wood' has two raised panels, 'steel' (plant rooms) a louvre at the bottom. Two leaves side by side form a pair: handles meet in the middle.
 function closedLeaf(l,y,style,fl){
  const ax=l[2]-l[0]>=l[3]-l[1]?0:1,o=1-ax,a=l[ax],b=l[ax+2],lo=l[o],hi=l[o+2],w=b-a,twin=(fl.doorLeaves||[]).find(q=>q!==l&&Math.abs((q[o]+q[o+2])/2-(lo+hi)/2)<.06&&(Math.abs(q[ax]-b)<.06||Math.abs(q[ax+2]-a)<.06));
  if(style==='shutter'){for(let k=0;k<18;k++){const r=[0,0,0,0],q=k%2?.012:0;r[ax]=a;r[ax+2]=b;r[o]=lo+q;r[o+2]=hi-q;rectBox(r,y+.008+k*.1202,y+.008+(k+1)*.1202,k?'leafSteel':'leafSteelDark');}return;}   // rolled down
  const pair=!twin&&w>1.45,leaves=pair?[[a,(a+b)/2-.004,1],[(a+b)/2+.004,b,-1]]:[[a,b,twin&&Math.abs(twin[ax+2]-a)<.06?-1:1]];   // hand 1: handle at the high end
  const skin=style==='steel'?'leafSteel':'leafWood',edge=style==='steel'?'leafSteelDark':'leafWoodDark';
  const put=(s0,s1,t0,t1,y0,y1,key)=>{const r=[0,0,0,0];r[ax]=s0;r[ax+2]=s1;r[o]=t0;r[o+2]=t1;rectBox(r,y+y0,y+y1,key);};
  for(const[s0,s1,hand]of leaves){put(s0,s1,lo,hi,.008,2.17,skin);
   for(const sg of[-1,1]){const face=sg>0?hi:lo,on=(p0,p1,out,y0,y1,key,from=0)=>put(p0,p1,Math.min(face+sg*from,face+sg*out),Math.max(face+sg*from,face+sg*out),y0,y1,key),
     W=s1-s0,m=.11,hx=hand>0?s1-.075:s0+.075,q0=hand>0?-1:1;
    on(s0+.03,s1-.03,.003,.03,.2,'leafMetal');                                                                   // stainless kick plate
    if(style==='steel'){on(s0+m,s1-m,.004,.3,.78,edge);for(let k=0;k<8;k++)on(s0+m+.02,s1-m-.02,.014,.33+k*.055,.355+k*.055,skin);   // louvre
     on(s0+m,s1-m,.004,1.5,1.506,edge);}
    else for(const[y0,y1]of[[.3,.88],[1.22,2.02]]){on(s0+m,s1-m,.003,y0,y1,edge);on(s0+m+.02,s1-m-.02,.009,y0+.02,y1-.02,skin);}
    on(hx-.024,hx+.024,.007,.93,1.15,'leafMetal');on(hx-.01,hx+.01,.05,1.06,1.08,'leafMetal');on(Math.min(hx,hx+q0*.13)-.008,Math.max(hx,hx+q0*.13)+.008,.056,1.06,1.08,'leafMetal',.04);on(hx-.012,hx+.012,.014,.965,.989,'leafKey');   // lever and cylinder
    const hg=hand>0?s0:s1;for(const yh of[.25,1.08,1.88])on(Math.max(s0,hg-.014),Math.min(s1,hg+.014),.01,yh,yh+.1,'leafMetal');}}
  if(leaves.length===2)put((a+b)/2-.004,(a+b)/2+.004,lo+.01,hi-.01,.008,2.17,'leafKey');
  // door stops: the frame returns round the leaf, so no strip of wall shows between leaf and frame
  for(const d of fl.doors||[]){if(!d.frame)continue;const A=f.toDrawing(...d.line[0]),B=f.toDrawing(...d.line[1]),D=Math.min(A[ax],B[ax]),E=Math.max(A[ax],B[ax]),n=ax?-Math.sign(B[1]-A[1]):Math.sign(B[0]-A[0]),c=(A[o]+B[o])/2+n*d.frame[1],h=(Math.max(.14,d.frame[0])+.04)/2;
   if(Math.abs(A[o]-B[o])>.05||Math.abs(c-(lo+hi)/2)>.4||(a+b)/2<D||(a+b)/2>E)continue;
   const t0=Math.min(c-h,lo-.03),t1=Math.max(c+h,hi+.03);
   if(a-D<.3)put(D-.01,a+.018,t0,t1,0,2.17,'frame');if(E-b<.3)put(b-.018,E+.01,t0,t1,0,2.17,'frame');put(D-.01,E+.01,t0,t1,2.14,2.172,'frame');break;}
 }
 // A window between a room and the corridor: aluminium frame in the wall thickness, two sliding panes (the meeting stile in the middle).
 function innerWindow(w,y){const alongX=w.normal[1]!==0,t=w.inner/2+.012,c=alongX?w.a[1]:w.a[0],lo=alongX?w.a[0]:w.a[1],hi=alongX?w.b[0]:w.b[1],b=.045,mid=(lo+hi)/2,
   r=(s0,s1,h=t)=>alongX?[s0,c-h,s1,c+h]:[c-h,s0,c+h,s1];
  rectBox(r(lo,hi,.012),y+w.sill+b,y+w.head-b,w.opaque&&mats.innerFrost?'innerFrost':mats.innerGlass?'innerGlass':'glass');rectBox(r(lo,hi),y+w.sill,y+w.sill+b,'steel');rectBox(r(lo,hi),y+w.head-b,y+w.head,'steel');
  for(const[s0,s1,h]of[[lo,lo+b,t],[hi-b,hi,t],[mid-b/2,mid+b/2,.03]])rectBox(r(s0,s1,h),y+w.sill+b,y+w.head-b,'steel');}
 // Walls: interior partitions off-white; exterior walls brick outside with an off-white inner half; black skirting
 // along every indoor face when a finish is given.
 const overVoid=(x,y)=>paintWalls&&voids.some(h=>ringDistance(x,y,h)===0);   // no floor on that side: the face over a 挑空 or light well has no skirting
 const pitFloor=data.floors.find(fl=>fl.pit),overPit=r=>paintFloor===pitFloor?.label&&(pitFloor.pit.rects||[]).some(q=>r[2]>q[0]-.45&&r[0]<q[2]+.45&&r[3]>q[1]&&r[1]<q[3]+.45);   // no floor there to skirt
 function wall(r,y,ring,y0=y,top=y+H-SLAB,skirt=true,fh=H){const cx=(r[0]+r[2])/2,cy=(r[1]+r[3])/2,
   // a face with another wall piece right behind it is not the outside face (1F: brick strips showed beside columns)
   out=p=>ringGap(p[0],p[1],ring)>0&&!(paintWalls&&wallPieces.some(q=>q!==r&&inRect(p,q)));
  // 2026-11-24 (user: red paint inside Zhili): only the two faces across a long thin wall decide where brick goes; its end caps touching the
  // outline used to paint half the partition brick-red. Faces that look indoors always get the off-white wall paint.
  // 2026-12-23: a short pier block whose end cap is the only outside face (columns beside windows, partitions reaching the facade) gets brick there,
  // otherwise it stood in the brick facade as a full-height white strip.
  const all={x0:out([r[0]-.15,cy]),x1:out([r[2]+.15,cy]),y0:out([cx,r[1]-.15]),y1:out([cx,r[3]+.15])},dx=r[2]-r[0],dz=r[3]-r[1],
   long=dx>=dz*1.5?{y0:all.y0,y1:all.y1}:dz>=dx*1.5?{x0:all.x0,x1:all.x1}:all,caps=Object.keys(all).filter(k=>all[k]),
   sides=paintWalls&&caps.length===1&&!long[caps[0]]?{[caps[0]]:true}:long,n=Object.values(sides).filter(Boolean).length;
  const outerFull=(t,yy,h)=>t>=yy+h-SLAB-.01?yy+h-(paintWalls&&(yy<base-1||osm===HUANYU_OSM&&paintFloor==='B1')?.02:0):t,outerTop=outerFull(top,y,fh);   // basement walls end just under the 1F tiles (the open forecourt runs over them)
  if(!fin){rectBox(r,y0,n?outerTop:top,n?'outer':'inner');return;}
  // 2026-12-27: the middle of a face decided for all of it, so a partition running on past a corner of the outline stood outdoors in wall paint and
  // skirting (113-2 south wall). Every stretch of such a face that looks outdoors gets a brick skin in front.
  if(paintWalls&&osm===ZHILI_OSM)for(const k of Object.keys(long)){if(all[k])continue;const ax=k[0]==='x'?1:0,o1=1-ax,lo=k[1]==='0',f0=lo?r[o1]:r[o1+2],L=r[ax+2]-r[ax],m=Math.max(1,Math.round(L/.05));let from=null;
   for(let i=0;i<=m;i++){const p=[0,0];p[ax]=r[ax]+(i+.5)*L/m;p[o1]=f0+(lo?-.15:.15);const show=i<m&&out(p);if(show&&from===null)from=i;
    if(!show&&from!==null){const b=[0,0,0,0];b[ax]=r[ax]+from*L/m;b[ax+2]=r[ax]+i*L/m;const deep=Math.min(.1,r[o1+2]-r[o1]-.01);b[o1]=lo?f0-.018:f0-deep;b[o1+2]=lo?f0+deep:f0+.018;if(from===0)b[ax]-=.012;if(i===m)b[ax+2]+=.012;if(b[ax+2]-b[ax]>.3){rectBox(b,y0,outerFull(top,y,fh),'outer');}from=null;}}}
  const back=q=>paintWalls?[q[0]+(all.x0?.03:0),q[1]+(all.y0?.03:0),q[2]-(all.x1?.03:0),q[3]-(all.y1?.03:0)]:q;   // indoor paint skins stop 3 cm short of an outside face, else their edge shows as a white line
  let inner=r;
  if(n===1){const k=Object.keys(sides).find(q=>sides[q]),lim=paintWalls?.1:Infinity,   // brick is only the outer 0.1 m, so a column standing into a room shows no brick on its sides
    mx=k==='x0'?r[0]+Math.min(lim,dx/2):r[2]-Math.min(lim,dx/2),my=k==='y0'?r[1]+Math.min(lim,dz/2):r[3]-Math.min(lim,dz/2);
   const o=k==='x0'?[r[0],r[1],mx,r[3]]:k==='x1'?[mx,r[1],r[2],r[3]]:k==='y0'?[r[0],r[1],r[2],my]:[r[0],my,r[2],r[3]];
   inner=k==='x0'?[mx,r[1],r[2],r[3]]:k==='x1'?[r[0],r[1],mx,r[3]]:k==='y0'?[r[0],my,r[2],r[3]]:[r[0],r[1],r[2],my];rectBox(o,y0,outerTop,'outer');
   // inner corners: a brick end that looks into a room gets wall paint (window and entrance reveals stay brick)
   // 2026-12-24: tested every 2.5 cm, so a sliver left bare beside a thinner neighbour (window and entrance reveals stay brick) no longer shows as a brick-red line indoors
   if(paintWalls)for(const side of k[0]==='x'?['y0','y1']:['x0','x1']){const ax=side[0]==='x'?1:0,ac=1-ax,lo=side[1]==='0',face=lo?o[ac]:o[ac+2],L=o[ax+2]-o[ax],m=Math.max(1,Math.round(L/.025)),t=.02,e=.004;let from=null;
    for(let i=0;i<=m;i++){const p=[0,0];p[ax]=o[ax]+(i+.5)*L/m;p[ac]=face+(lo?-.03:.03);
     const show=i<m&&ringDistance(p[0],p[1],ring)===0&&!wallPieces.some(q=>q!==r&&inRect(p,q))&&!openings.some(q=>{const h=q[2]-q[0]>=q[3]-q[1],px=h?.35:.15,py=h?.15:.35;return p[0]>=q[0]-px&&p[0]<=q[2]+px&&p[1]>=q[1]-py&&p[1]<=q[3]+py;});
     if(show&&from===null)from=i;if(!show&&from!==null){const b=[0,0,0,0];b[ax]=o[ax]+from*L/m;b[ax+2]=o[ax]+i*L/m;const lap=Math.min(.04,Math.max(e,(k[0]==='x'?dx:dz)-L-.01));if(k[1]==='0'){if(i===m)b[ax+2]+=lap;}else if(from===0)b[ax]-=lap;const covered=v=>{const c=[0,0];c[ax]=v;c[ac]=p[ac];return wallPieces.some(q=>q!==r&&inRect(c,q));};if(from>0&&covered(b[ax]-.0125))b[ax]-=.025;if(i<m&&covered(b[ax+2]+.0125))b[ax+2]+=.025;b[ac]=lo?face-e:face-t;b[ac+2]=lo?face+t:face+e;const end=k[0]==='x'?(k[1]==='0'?0:2):(k[1]==='0'?1:3),c=[0,0];c[ax]=o[end]+(end<2?-.03:.03);c[ac]=p[ac];
      if((end<2?from===0:i===m)&&ringDistance(c[0],c[1],ring)>0)b[end]+=end<2?.03:-.03;   // stop 3 cm short of a corner that faces outdoors, else a white line shows there
      rectBox(b,y0,top,'inner');from=null;}}}
   // a piece running past a corner of the outline: the stretch of its brick face that looks into a room gets wall paint
   if(paintWalls){const ax=k[0]==='x'?1:0,o1=1-ax,lo=k[1]==='0',f0=lo?r[o1]:r[o1+2],at=v=>{const p=[0,0];p[ax]=v;p[o1]=f0+(lo?-.15:.15);return p;},room=v=>ringDistance(...at(v),ring)===0&&!wallPieces.some(q=>q!==r&&inRect(at(v),q));
    for(const [v0,dir]of[[r[ax],1],[r[ax+2],-1]]){let len=0;while(len<r[ax+2]-r[ax]&&room(v0+dir*(len+.025)))len+=.05;if(len<.05)continue;
     const b=[0,0,0,0];b[ax]=Math.min(v0-dir*.006,v0+dir*len);b[ax+2]=Math.max(v0-dir*.006,v0+dir*len);   // 6 mm round the corner: closes the notch between the two skins
     b[o1]=lo?f0-.004:f0-.02;b[o1+2]=lo?f0+.02:f0+.004;rectBox(b,y0,top,'inner');}}}
  else if(n>1){rectBox(r,y0,outerTop,'outer');
   // a pier or corner post exposed outside on several sides: skin its indoor faces in wall paint
   const t=.02,e=.004;for(const k of Object.keys(all)){if(all[k])continue;rectBox(back(k==='x0'?[r[0]-e,r[1],r[0]+t,r[3]]:k==='x1'?[r[2]-t,r[1],r[2]+e,r[3]]:k==='y0'?[r[0],r[1]-e,r[2],r[1]+t]:[r[0],r[3]-t,r[2],r[3]+e]),y0,top,'inner');}
   return;}
  // corner piers: the remaining outside end of the wall-paint half is brick too (outer 0.1 m)
  if(paintWalls)for(const k of caps){if(sides[k])continue;const i='x0 y0 x1 y1'.split(' ').indexOf(k),o=i%2,lo=i<2,t=Math.min(.1,(inner[o+2]-inner[o])/2),b=[...inner];inner=[...inner];
   if(lo){b[o+2]=inner[o]+t;inner[o]+=t;}else{b[o]=inner[o+2]-t;inner[o+2]-=t;}rectBox(b,y0,outerTop,'outer');}
  rectBox(inner,y0,top,'inner');if(skirt&&!overPit(inner))for(const part of splitAtVoids(inner))skirting(part,y,inner);}
 // One wall may run from a corridor into a stair well: its skirting is cut where the floor ends.
 function splitAtVoids(r){if(!paintWalls)return[r];let parts=[r];
  for(const ax of[0,1]){const b=1-ax,at=new Set([r[ax],r[ax+2]]);
   for(const h of voids){const lo=[0,1].map(k=>Math.min(...h.map(p=>p[k]))),hi=[0,1].map(k=>Math.max(...h.map(p=>p[k])));if(lo[b]>r[b+2]+.35||hi[b]<r[b]-.35)continue;for(const v of[lo[ax],hi[ax]])if(v>r[ax]+.02&&v<r[ax+2]-.02)at.add(v);}
   const c=[...at].sort((p,q)=>p-q);parts=parts.flatMap(w=>c.slice(1).map((v,i)=>{const q=[...w];q[ax]=c[i];q[ax+2]=v;return q;}));}
  return parts;}
 function skirting(inner,y,whole){const e=.012,mx=(inner[0]+inner[2])/2,my=(inner[1]+inner[3])/2,near=(v,to)=>v+Math.sign(to-v)*.06,d=(x,yy)=>overVoid(x,yy)||overVoid(x===mx?mx:near(x<mx?inner[0]:inner[2],x),yy===my?my:near(yy<my?inner[1]:inner[3],yy))?-e:e,cut=[0,1,2,3].map(i=>inner[i]!==whole[i]),k=[cut[0]?inner[0]:inner[0]-d(inner[0]-.35,my),cut[1]?inner[1]:inner[1]-d(mx,inner[1]-.35),cut[2]?inner[2]:inner[2]+d(inner[2]+.35,my),cut[3]?inner[3]:inner[3]+d(mx,inner[3]+.35)],c=skirtCuts.find(c=>k[1]>c[1]&&k[3]<c[3]&&k[0]<c[2]&&k[2]>c[0]);
   // behind B05's linings no skirting: its thin top edge flickered through as dark specks
   for(const q of c?[[k[0],k[1],c[0],k[3]],[c[2],k[1],k[2],k[3]]]:[k])if(q[2]-q[0]>.001)rectBox(q,y,y+fin.skirtingHeight,'skirting');}
 // 2026-12-04 (user): Bio A/B windows whose glass would face the hillside (ground outside above the sill) are built as solid wall.
 const buriedWindows=[BIO_A_OSM,BIO_B_OSM].includes(osm);
 function buriedWindow(w,y,fl){if(!buriedWindows)return false;const [nx,ny]=w.normal,m=[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2],sg=ringDistance(m[0]+nx*.6,m[1]+ny*.6,fl.outline)>0?1:-1;
  return Math.max(...[w.a,m,w.b].map(p=>{const [wx,wz]=f.toWorld(p[0]+nx*.6*sg,p[1]+ny*.6*sg);return terrain.height(wx,wz);}))>y+w.sill-.05;}
 let shell=null;const toilets=data.floors.some(fl=>fl.toilets)?createToilets(THREE,{group,props,frame:f,night:osm===ZHILI_OSM?.45:0}):null;
 for(const fl of [...data.floors,...(data.upperFloors||[])]){const y=base+fl.level,fh=fl.height??H;dimWalls=Boolean(mats.innerB1&&osm===ZHILI_OSM&&fl.garageTriangles);paintWalls=Boolean(mats.paintWall&&fin.paint.floors.includes(fl.label));paintFloor=fl.label;wallPieces=fl.walls;skirtCuts=fl.skirtCuts||[];voids=voidRings(data,fl);openings=[...(fl.windows||[]).filter(w=>!w.inner).map(w=>[Math.min(w.a[0],w.b[0]),Math.min(w.a[1],w.b[1]),Math.max(w.a[0],w.b[0]),Math.max(w.a[1],w.b[1])]),...fl.exits.flatMap(e=>e.rect)];
  // Inner corners of the outline: an L of brick closes the few centimetres between the two outside faces, else the paint behind shows as a white line.
  if(paintWalls&&osm!==ZHILI_OSM)for(const ring of fl.wallRings||[fl.outline])ring.forEach(([cx,cy],k)=>{const A=ring[(k+ring.length-1)%ring.length],B=ring[(k+1)%ring.length],dir=(p,i)=>Math.abs(p[i]-[cx,cy][i])>.002?Math.sign(p[i]-[cx,cy][i]):0,sx=dir(A,0)||dir(B,0),sy=dir(A,1)||dir(B,1);
   if(!sx||!sy||!(ringDistance(cx+sx*.03,cy+sy*.03,ring)>0)||ringDistance(cx-sx*.03,cy-sy*.03,ring)>0)return;if(!wallPieces.some(q=>inRect([cx-sx*.05,cy-sy*.05],q,.04)))return;
for(const[u,v]of[[.021,.055],[.055,.021]])box3([Math.min(cx-sx*.06,cx+sx*u),Math.min(cy-sy*.06,cy+sy*v),Math.max(cx-sx*.06,cx+sx*u),Math.max(cy-sy*.06,cy+sy*v)],y-.02,y+fh,'outer',true);});
  const s=fl.slabTriangles.length?slab(fl.slabTriangles,y,y-SLAB,'floor',key+'-floor-'+fl.label+(fl.hall?'-hall':'')):null;shell??=s;
  if(fin&&fl.garageTriangles){surface(fl.garageTriangles,y+.004,surf.garage,4,key+'-garage-'+fl.label);for(const r of fl.stallLines||[])rectBox(r,y+.004,y+.014,'paint');if(fl.laneTriangles?.length)surface(fl.laneTriangles,y+.012,mats.paint,1,key+'-lanes-'+fl.label);
  if(fl.ramp){const r=fl.ramp.rect,drop=fl.ramp.drop,N=Math.max(2,Math.ceil((r[3]-r[1])/.4)),low=Math.min(...(data.foundationRing||fl.outline).map(([x,yy])=>{const [wx,wz]=f.toWorld(x,yy);return terrain.height(wx,wz);}))-.6;
   const top=yy=>y+.004-drop*(yy-r[1])/(r[3]-r[1]),V=(x,yy,h)=>{const [wx,wz]=f.toWorld(x,yy);return[wx,h,wz];};
   const posT=[],posL=[],posS=[],tileY=fl.ramp.tileFrom??r[1];let cur=posT;const T=(a,b,c)=>{for(const q of [a,b,c])cur.push(...q);};const S=(a,b,c)=>{for(const q of [a,b,c])posS.push(...q);};
   for(let i=0;i<N;i++){const y0=r[1]+(r[3]-r[1])*i/N,y1=r[1]+(r[3]-r[1])*(i+1)/N;cur=y0>=tileY-.01?posL:posT;const a=V(r[0],y0,top(y0)),b=V(r[2],y0,top(y0)),c=V(r[2],y1,top(y1)),d=V(r[0],y1,top(y1));T(a,c,b);T(a,d,c);
    for(const [x,x2] of [[r[0],r[0]],[r[2],r[2]]]){const p0=V(x,y0,top(y0)),p1=V(x,y1,top(y1)),q0=V(x,y0,low),q1=V(x,y1,low);S(p0,p1,q1);S(p0,q1,q0);}}
   {const e=V(r[0],r[3],top(r[3])),e2=V(r[2],r[3],top(r[3])),l1=V(r[0],r[3],low),l2=V(r[2],r[3],low);S(e,e2,l2);S(e,l2,l1);}
   for(const [pos,mat,nm,rep] of [[posT,surf.garage||surf.floor,'ramp',4],[posL,surf.floor||surf.garage,'ramp-tiles',surf.floorRepeat||.6]]){if(!pos.length)continue;const uv=[];for(let k=0;k<pos.length;k+=3){const d=f.toDrawing(pos[k],pos[k+2]);uv.push(d[0]/rep,d[1]/rep);}
    const gT=new THREE.BufferGeometry();gT.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));gT.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));gT.computeVertexNormals();const mT=new THREE.Mesh(gT,mat);mT.name=key+'-'+nm+'-'+fl.label;mT.receiveShadow=true;group.add(mT);blockers.push(mT);}
   const gS=new THREE.BufferGeometry();gS.setAttribute('position',new THREE.Float32BufferAttribute(posS,3));gS.computeVertexNormals();const mS=new THREE.Mesh(gS,mats.outer);mS.name=key+'-ramp-base-'+fl.label;group.add(mS);}for(const p of (fl.garageLights||[]).filter(p=>osm!==ZHILI_OSM||!inLightWell(p[0],p[1],.3))){const q=fl.soffit,h=q&&inRect(p,q)?q[4]-.024:fh-SLAB-.04;rectBox([p[0]-.6,p[1]-.06,p[0]+.6,p[1]+.06],y+h-.06,y+h,'lamp');}   // under B05's top rows the tubes hang below its box
  if(osm===ZHILI_OSM)campus.zhiliGarage=addGarageDetails(THREE,group,{floor:fl,y,height:fh-SLAB,frame:f,floorMesh:group.getObjectByName(key+'-garage-'+fl.label)});}
  if(fin){surface(fl.tileTriangles||fl.slabTriangles,y+.004,paintWalls?surf.floorIndoor:surf.floor,surf.floorRepeat,key+'-tiles-'+fl.label);if(fl.outdoorTriangles)surface(fl.outdoorTriangles,y+.004,fl.plainOutdoor?mats.roofDeck??=new THREE.MeshStandardMaterial({color:0x9aa196,roughness:.95}):surf.floor,surf.floorRepeat,key+'-terrace-tiles-'+fl.label);if(fl.ceilingTriangles)surface(fl.ceilingTriangles,y+(fl.ceilingHeight??fin.ceilingHeight),surf.ceiling,surf.ceilingRepeat,key+'-ceiling-'+fl.label);for(const c of fl.extraCeilings||[])surface(c.triangles,y+c.height,surf.ceiling,surf.ceilingRepeat,key+'-ceiling-low-'+fl.label);}
  const wRing=fl.wallRings?{rings:fl.wallRings}:fl.wallOutline||fl.outline;
  for(const w of fl.walls)wall(w,y,wRing,y,y+(w[4]??fh-SLAB),true,fh);   // a fifth value is a wall that stops lower (under B05's rake)
  // Stairwell lining (user 2026-12-23): a wall stops under the slab, but beside a stair opening there is no slab, so the gap, the brick behind it
  // and the skirting of the floor above showed as a dark line and a red band. Close it with a painted strip on the wall side of the opening.
  if(paintWalls)for(const st of fl.stairs){if(st.tiers||!st.divider)continue;const h=st.hole;
   for(const side of ['x0','x1','y0','y1']){if(side===st.entrance)continue;const ax=side[0]==='y'?0:1,o=1-ax,lo=side[1]==='0';
    const over=data.floors[data.floors.indexOf(fl)+1]?.walls??[];   // the storey above may stand a few cm off: its skirting is covered on its own face
    for(const [w,y0] of [...fl.walls.map(w=>[w,y+fh-SLAB-.01]),...over.map(w=>[w,y+fh-.01])]){const face=lo?w[o+2]:w[o],edge=lo?h[o]:h[o+2],in_=lo?face-edge:edge-face;if(in_<-.06||in_>.15||(lo?w[o]:-w[o+2])>(lo?edge:-edge)+.02)continue;
     const r=[0,0,0,0];r[ax]=Math.max(w[ax]-.02,h[ax]);r[ax+2]=Math.min(w[ax+2]+.02,h[ax+2]);if(r[ax+2]-r[ax]<.06)continue;r[o]=lo?face-.03:face-.02;r[o+2]=lo?face+.02:face+.03;
     rectBox(r,y0,y+fh+fin.skirtingHeight+.01,'inner');}}}
  for(const b of fl.bulkheads||[])rectBox(b.slice(0,4),y+b[4],y+b[5],'inner');   // boxed-in ceiling drops, e.g. where the S05 sidewalk dips below the B1 ceiling
  for(const b of fl.hallBoxes||[])rectBox(b.slice(0,4),y+b[4],y+b[5],b[6]);   // B05: wall linings over both storeys and the last riser (scripts/zhili_hall.py)
  for(const d of [...(fl.diagWalls||[]),...(fl.hallDiags||[])])oBox(d.a,d.b,2*d.w,y+(d.bottom??0),y+(d.top??fh-SLAB),d.m||'inner');   // slanted walls, curbs and bay sills/headers: true rotated boxes
  for(const w of fl.sills||[])if(!w.wc)wall(w.rect,y,wRing,w.low?y:y-SLAB,y+w.top,true,fh);   // exterior sills stop at slab bottom (never poke into floor below); low partitions stand on their own floor
  for(const w of fl.heads||[])wall(w.rect,y,wRing,y+w.bottom,y+fh-SLAB,false,fh);
  for(const w of fl.windows||[]){if(w.inner){innerWindow(w,y);continue;}if(buriedWindow(w,y,fl)){const m=[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2],sill=(fl.sills||[]).find(q=>m[0]>=q.rect[0]-.05&&m[0]<=q.rect[2]+.05&&m[1]>=q.rect[1]-.05&&m[1]<=q.rect[3]+.05);if(sill){wall(sill.rect,y,wRing,y+sill.top,y+w.head,false,fh);continue;}}pane(w,y,-.12);}
  for(const l of fl.lintels){const y0=y+2.25+(l[4]||0);rectBox(l,y0,y+fh-SLAB,'inner');
   // the outside face over an entrance door is brick like the wall beside it (2026-12-23)
   if(paintWalls){const x=l[2]-l[0]>l[3]-l[1],o=x?1:0,c=[(l[0]+l[2])/2,(l[1]+l[3])/2];for(const s of[-1,1]){const p=[...c];p[o]=(s<0?l[o]:l[o+2])+s*.15;if(ringGap(p[0],p[1],wRing)<=0||wallPieces.some(q=>inRect(p,q)))continue;
    const q=l.slice(0,4);if(s<0){q[o]=l[o]-.004;q[o+2]=l[o]+.03;}else{q[o]=l[o+2]-.03;q[o+2]=l[o+2]+.004;}rectBox(q,y0,y+fh,'outer');}}}   // a fifth entry lifts the header with a raised floor (stage-height doors)
  for(const[i,l]of(fl.doorLeaves||[]).entries())closedLeaf(l,y,fl.leafStyles?.[i]??'wood',fl);
  // Normally-closed steel fire doors (常關式逃生門) on emergency stair halls, with a push bar on both faces.
  for(const l of fl.fireDoors||[]){rectBox(l,y,y+2.17,'steel');const along=l[2]-l[0]>=l[3]-l[1];rectBox(along?[l[0]+.15,l[1]-.05,l[2]-.15,l[3]+.05]:[l[0]-.05,l[1]+.15,l[2]+.05,l[3]-.15],y+.98,y+1.04,'dark');rectBox(along?[l[0]-.04,l[1]-.02,l[2]+.04,l[3]+.02]:[l[0]-.02,l[1]-.04,l[2]+.02,l[3]+.04],y+2.17,y+2.26,'dark');}
  // Automatic sliding doors (自動門, Swallow 1F 書局, user 2026-12-09): two framed glass leaves part along the opening when the
  // camera comes near. Visual only (never in the blocking set), so walking through always works; a track box sits under the lintel.
  for(const d of fl.autoDoors||[])addAutoDoor(d,y);
  // Double-acting push/pull glass doors (Swallow 1F main entrance, user 2026-12-09): locked ones stay shut and block;
  // open ones swing away from the approaching camera. Jambs / mullions (doorPosts) are solid frame up to the transom.
  for(const r of fl.doorPosts||[])rectBox(r,y,y+2.4,'frame');
  for(const d of fl.swingDoors||[])addSwingDoor(d,y);
  for(const e of fl.exits){for(const r of e.rect){if(e.header!==false)wall(r,y,wRing,y+2.4,y+fh-SLAB,false,fh);if(!e.open){rectBox(r,y,y+.15,'outer');rectBox([r[0]+.08,r[1]+.08,r[2]-.08,r[3]-.08],y+.15,y+2.4,'glass');}}}
  // Room furniture (scripts/furnish.py): instanced boxes; toilet fixtures & water dispensers get multi-part 3D geometry.
  const drawDispenser=(r,y0,y1,face)=>{
   const dx=r[2]-r[0],dy=r[3]-r[1];
   rectBox(r,y0,y1,'steel');                                         // main stainless-steel cabinet
   rectBox([r[0]+.03,r[1]+.03,r[2]-.03,r[3]-.03],y1,y1+.04,'dark'); // top trim cap
   // Front recessed dispense bay + drip tray + control strip facing corridor ('x0' = west, 'y1' = south).
   if(face==='x0'){
    rectBox([r[0]-.015,r[1]+dy*.14,r[0]+.06,r[3]-dy*.14],y0+.72,y0+1.06,'dark');
    rectBox([r[0]-.04,r[1]+dy*.14,r[0]+.02,r[3]-dy*.14],y0+.68,y0+.74,'metal');
    rectBox([r[0]-.015,r[1]+dy*.18,r[0]+.02,r[3]-dy*.18],y0+1.14,y0+1.26,'screen');
   }else{
    rectBox([r[0]+dx*.14,r[3]-.06,r[2]-dx*.14,r[3]+.015],y0+.72,y0+1.06,'dark');
    rectBox([r[0]+dx*.14,r[3]-.02,r[2]-dx*.14,r[3]+.04],y0+.68,y0+.74,'metal');
    rectBox([r[0]+dx*.18,r[3]-.02,r[2]-dx*.18,r[3]+.015],y0+1.14,y0+1.26,'screen');
   }
  };
  const drawToiletFixture=(r,y0,y1)=>{
   const h=y1-y0,dx=r[2]-r[0],dy=r[3]-r[1],cx=(r[0]+r[2])/2,cy=(r[1]+r[3])/2;
   const inset=(ix,iy)=>[r[0]+ix,r[1]+iy,r[2]-ix,r[3]-iy];
   if(h>=.78&&h<=.88){// Sink / vanity counter with recessed basin, faucet and wall mirror.
    rectBox(r,y0+.76,y0+.85,'white');rectBox(r,y0+.66,y0+.76,'trim');
    rectBox(inset(Math.min(.12,dx*.18),Math.min(.12,dy*.18)),y0+.83,y0+.86,'dark');
    rectBox([cx-.06,cy-.06,cx+.06,cy+.06],y0,y0+.66,'steel');
    if(dx>=dy){rectBox([cx-.03,r[1]+.04,cx+.03,r[1]+.10],y0+.85,y0+1.02,'steel');rectBox([cx-.025,r[1]+.04,cx+.025,r[1]+.18],y0+.98,y0+1.02,'steel');rectBox([r[0]+.04,r[1],r[2]-.04,r[1]+.03],y0+1.08,y0+1.82,'glass');}
    else{rectBox([r[0]+.04,cy-.03,r[0]+.10,cy+.03],y0+.85,y0+1.02,'steel');rectBox([r[0]+.04,cy-.025,r[0]+.18,cy+.025],y0+.98,y0+1.02,'steel');rectBox([r[0],r[1]+.04,r[0]+.03,r[3]-.04],y0+1.08,y0+1.82,'glass');}
   }else if(h>.88){// Wall-mounted urinal with recessed bowl and chrome flush pipe.
    rectBox(r,y0+.42,y0+.92,'white');rectBox(inset(dx*.14,dy*.14),y0+.36,y0+.44,'white');
    rectBox(inset(dx*.22,dy*.22),y0+.48,y0+.84,'dark');
    rectBox([cx-.025,cy-.025,cx+.025,cy+.025],y0+.92,y0+1.16,'steel');rectBox([cx-.045,cy-.045,cx+.045,cy+.045],y0+1.04,y0+1.10,'steel');
   }else if(h<=.35){// Mop sink with inner basin and wall tap.
    rectBox(r,y0,y0+.30,'white');rectBox(inset(Math.min(.08,dx*.18),Math.min(.08,dy*.18)),y0+.26,y0+.31,'dark');
    rectBox([cx-.025,cy-.025,cx+.025,cy+.025],y0+.46,y0+.56,'steel');
   }else if(h<=.42&&Math.max(dx,dy)<.85){// Squat toilet (蹲式馬桶): low ceramic pan, recessed dark trough, front hood, rear flush valve/pipe.
    rectBox(r,y0,y0+.09,'white');
    rectBox(inset(dx*.08,dy*.08),y0+.09,y0+.13,'white');
    rectBox(inset(dx*.24,dy*.24),y0+.12,y0+.14,'dark');
    const hood=dx>=dy?[r[0]+dx*.04,r[1]+dy*.18,r[0]+dx*.30,r[3]-dy*.18]:[r[0]+dx*.18,r[1]+dy*.04,r[2]-dx*.18,r[1]+dy*.30];
    rectBox(hood,y0+.10,y0+.22,'white');
    const pipeX=dx>=dy?r[0]+.04:cx,pipeY=dx>=dy?cy:r[1]+.04;
    rectBox([pipeX-.02,pipeY-.02,pipeX+.02,pipeY+.02],y0+.22,y0+.92,'steel');
    rectBox([pipeX-.04,pipeY-.04,pipeX+.04,pipeY+.04],y0+.84,y0+.90,'steel');
   }else{// Western seat toilet (坐式馬桶, innermost/accessible stall): pedestal, bowl, dark inner rim, rear cistern tank, flush button.
    const br=Math.max(dx,dy)>.8?[cx-.26,cy-.26,cx+.26,cy+.26]:r,bdx=br[2]-br[0],bdy=br[3]-br[1];
    rectBox([br[0]+bdx*.18,br[1]+bdy*.18,br[2]-bdx*.18,br[3]-bdy*.18],y0,y0+.30,'white');
    rectBox([br[0]+bdx*.06,br[1]+bdy*.06,br[2]-bdx*.06,br[3]-bdy*.06],y0+.28,y0+.41,'white');
    rectBox([br[0]+bdx*.20,br[1]+bdy*.20,br[2]-bdx*.20,br[3]-bdy*.20],y0+.40,y0+.425,'dark');
    const tank=bdx>=bdy?[br[0],br[1]+bdy*.08,br[0]+bdx*.34,br[3]-bdy*.08]:[br[0]+bdx*.08,br[1],br[2]-bdx*.08,br[1]+bdy*.34];
    rectBox(tank,y0+.36,y0+.76,'white');
    rectBox([(tank[0]+tank[2])/2-.03,(tank[1]+tank[3])/2-.03,(tank[0]+tank[2])/2+.03,(tank[1]+tank[3])/2+.03],y0+.76,y0+.79,'steel');
   }
  };
  if(fl.toilets)toilets.addFloor(fl,y);
  const shut=(px,py)=>(fl.closedRooms||[]).some(r=>ringDistance(px,py,r.ring)===0),pieces=(fl.pieces||[]).filter(q=>!shut(...q.at));   // nobody can enter or look into these rooms: draw nothing in them
  if(pieces.length)props.add((osm===ZHILI_OSM?buildFurniture:furnitureLod)(THREE,pieces,f,y,key+'-rooms-'+fl.label));   // detailed room furniture, hidden with the details when far away
  for(const it of fl.furniture||[]){if(it.wc||shut((it.r[0]+it.r[2])/2,(it.r[1]+it.r[3])/2))continue;if(it.kind==='dispenser')drawDispenser(it.r,y+it.y[0],y+it.y[1],it.face);else if(it.room&&it.room.includes('廁')&&it.m==='white')drawToiletFixture(it.r,y+it.y[0],y+it.y[1]);else rectBox(it.r,y+it.y[0],y+it.y[1],it.m);}
  const railBar=(pa,pb,y1,y2,rad=.05)=>{const wa=f.toWorld(pa[0],pa[1]),wb=f.toWorld(pb[0],pb[1]),dx=wb[0]-wa[0],dz=wb[1]-wa[1],dy=y2-y1,L=Math.hypot(dx,dz,dy);if(L<.02)return;const rk=dimWalls?'steelB1':'steel';if(!batches.has(rk))batches.set(rk,[]);const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),new THREE.Vector3(dx,dy,dz).normalize());batches.get(rk).push({w:L,h:rad,d:rad,x:(wa[0]+wb[0])/2,y:(y1+y2)/2,z:(wa[1]+wb[1])/2,quaternion:q});};
  const railRun=(pa,pb,y1,y2,nPosts=6)=>{for(let i=0;i<=nPosts;i++){const u=i/nPosts,px=pa[0]+(pb[0]-pa[0])*u,py=pa[1]+(pb[1]-pa[1])*u,hy=y1+(y2-y1)*u;rectBox([px-.022,py-.022,px+.022,py+.022],hy,hy+.92,'steel');}railBar(pa,pb,y1+.94,y2+.94,.055);railBar(pa,pb,y1+.48,y2+.48,.032);};
  const slopedPrism=(wa,wb,botA,topA,botB,topB,hw,mat)=>{const dx=wb[0]-wa[0],dz=wb[1]-wa[1],L=Math.hypot(dx,dz);if(L<1e-4)return;const nx=-dz/L*hw,nz=dx/L*hw;
   const aLB=[wa[0]-nx,botA,wa[1]-nz],aRB=[wa[0]+nx,botA,wa[1]+nz],aLT=[wa[0]-nx,topA,wa[1]-nz],aRT=[wa[0]+nx,topA,wa[1]+nz];
   const bLB=[wb[0]-nx,botB,wb[1]-nz],bRB=[wb[0]+nx,botB,wb[1]+nz],bLT=[wb[0]-nx,topB,wb[1]-nz],bRT=[wb[0]+nx,topB,wb[1]+nz];
   const pos=[],q=(p0,p1,p2,p3)=>{pos.push(...p0,...p1,...p2,...p0,...p2,...p3);};
   q(aLT,aRT,bRT,bLT);q(aLB,bLB,bRB,aRB);q(aLB,aLT,bLT,bLB);q(aRB,bRB,bRT,aRT);q(aLB,aRB,aRT,aLT);q(bLB,bLT,bRT,bRB);
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
   const m=new THREE.Mesh(g,mats[mat]);m.receiveShadow=true;props.add(m);};
  const cheekWall=(pa,pb,y1,y2,w=.20,h=.88,mat='outer',cap='trim',bot=Math.min(y1,y2)-.35)=>{const wa=f.toWorld(pa[0],pa[1]),wb=f.toWorld(pb[0],pb[1]);
   slopedPrism(wa,wb,bot,y1+h,bot,y2+h,w/2,mat);slopedPrism(wa,wb,y1+h,y1+h+.06,y2+h,y2+h+.06,w/2+.015,cap);};
  for(const e of fl.exits){for(const t of e.steps||[])rectBox(t.rect,y+(t.bottom??0),y+t.height,'tread');
   // 1F outdoor main entrance steps (user 2026-11-29): low sloped solid cheek walls (矮牆／斜牆扶手) on both outer edges.
   if(e.steps?.length>=3){const s0=e.steps[0],sN=e.steps[e.steps.length-1],r0=s0.rect,rN=sN.rect,hTop=y,hBot=y+sN.height;
    const alongY=(rN[3]-rN[1])<(rN[2]-rN[0]);
    if(alongY){for(const rx of [r0[0]+.10,r0[2]-.10])cheekWall([rx,r0[1]],[rx,rN[3]],hTop,hBot,.22,.82,'outer','trim');}
    else{for(const ry of [r0[1]+.10,r0[3]-.10])cheekWall([r0[0],ry],[rN[2],ry],hTop,hBot,.22,.82,'outer','trim');}}}
  const polyTread=(t,y0,mat)=>{const top=y0+t.height,pos=[],W3=(p,h)=>{const[x,z]=f.toWorld(...p);return[x,h,z];};for(const q of t.tris){const v=q.map(p=>W3(p,top)),ny=(v[1][2]-v[0][2])*(v[2][0]-v[0][0])-(v[1][0]-v[0][0])*(v[2][2]-v[0][2]);for(const c of ny>=0?v:[v[0],v[2],v[1]])pos.push(...c);}
   for(let i=0;i<t.ring.length;i++){const a=t.ring[i],b=t.ring[(i+1)%t.ring.length],A=W3(a,y0),B=W3(b,y0),C=W3(b,top),D=W3(a,top);pos.push(...A,...B,...C,...A,...C,...D);}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();const m=new THREE.Mesh(g,mats[mat]);m.name=key+'-row-'+fl.label;m.receiveShadow=true;group.add(m);blockers.push(m);};
  for(const b of fl.pit?.boxes||[])rectBox(b.r,y+b.y[0],y+b.y[1],b.m);
  for(const st of fl.stairs){if(st.tiers){for(const t of st.treads)if(t.ring)polyTread(t,y,st.mat||'tread');else rectBox(t.rect,t.height<0?y-fl.pit.depth-.25:y+(t.bottom||0),y+t.height,st.mat||'tread');
    // Sloped handrails for 戊梯 & 庚梯; low solid sloped cheek wall along open north edge of 108 北側小梯 (flush against south wall, user 2026-11-29).
    if(st.id==='庚梯'){railRun([11.1,15.66],[21.1,15.66],y+.15,y+3.6,8);railRun([11.1,17.84],[21.1,17.84],y+.15,y+3.6,8);}
    else if(st.id==='戊梯'){railRun([6.75,42.50],[1.50,42.50],y+.2,y+2.0,6);railRun([6.75,43.90],[1.50,43.90],y+.2,y+2.0,6);railRun([1.50,42.40],[4.95,42.40],y+2.0,y+3.6,5);railRun([1.50,41.05],[4.95,41.05],y+2.0,y+3.6,5);}
    else if(st.id==='108 視聽教室'){cheekWall([37.85,28.86],[36.65,28.86],y,y+1.08,.18,.88,'inner','trim',y);rectBox([33.25,28.77,36.65,28.95],y,y+1.08+.88,'inner');rectBox([33.23,28.75,36.65,28.97],y+1.08+.88,y+1.08+.94,'trim');}
    continue;}
   for(const t of st.treads){if(t.bay&&st.bayLanding)continue;const top=y+t.height;rectBox(t.rect,top-(t.flight<0?.2:.18),top,'tread');}
   if(st.bayLanding)slab(st.bayLanding.triangles,y+st.bayLanding.height,y+st.bayLanding.height-.2,'tread',key+'-bay-landing-'+fl.label);
   // Jiyuan-style sloped handrails following each stair flight on both inner divider edge and outer edge (user 2026-11-29).
   if(st.divider){const dv=st.divider,dcx=(dv[0]+dv[2])/2,dcy=(dv[1]+dv[3])/2,alongX=(dv[2]-dv[0])>=(dv[3]-dv[1]);
    const ends=[];
    for(const flIdx of [0,1]){const steps=st.treads.filter(t=>t.flight===flIdx);if(!steps.length)continue;
     const first=steps[0],last=steps[steps.length-1],rise=steps.length>1?steps[1].height-first.height:.18;
     const h1=y+Math.max(0,first.height-rise),h2=y+last.height;
     const pt=(tr,useEnd,inner)=>{const r=tr.rect;if(alongX){const px=useEnd?(last.rect[0]>=first.rect[0]?r[2]:r[0]):(last.rect[0]>=first.rect[0]?r[0]:r[2]);const near0=Math.abs(r[1]-dcy)<Math.abs(r[3]-dcy);const py=(inner?near0:!near0)?r[1]+.04:r[3]-.04;return[px,py];}
      const py=useEnd?(last.rect[1]>=first.rect[1]?r[3]:r[1]):(last.rect[1]>=first.rect[1]?r[1]:r[3]);const near0=Math.abs(r[0]-dcx)<Math.abs(r[2]-dcx);const px=(inner?near0:!near0)?r[0]+.04:r[2]-.04;return[px,py];};
     const aIn=pt(first,false,true),bIn=pt(last,true,true),aOut=pt(first,false,false),bOut=pt(last,true,false),nPosts=Math.max(4,Math.min(10,steps.length));
     railRun(aIn,bIn,h1,h2,nPosts);railRun(aOut,bOut,h1,h2,nPosts);
     ends.push({aIn,bIn,h1,h2});}
    if(ends.length===2)railBar(ends[0].bIn,ends[1].aIn,ends[0].h2+.94,ends[1].h1+.94,.055);}
   // The sign hangs over the foot of the rising flight; in the middle of the stair it stood in the rail between the flights (2026-12-30).
   const r=st.divider?st.treads[0].rect:st.rect,[px,pz]=f.toWorld((r[0]+r[2])/2,(r[1]+r[3])/2);const turn=f.angle+({y0:Math.PI,x0:-Math.PI/2,x1:Math.PI/2}[st.entrance]??0);
   // two faces, or whoever comes down reads the writing mirrored
   plate(st.id+' '+fl.label+'↑',px,y+2.6,pz,turn,1).material.side=THREE.FrontSide;plate(st.id+' '+fl.label,px,y+2.6,pz,turn+Math.PI,1).material.side=THREE.FrontSide;}
  // Door frames (user 2026-11-24): two jambs and a head round every door opening, as thick as the wall (+2.5 cm each face);
  // jambs stop cleanly under the head (y+R+2.17) and the head stops 2 mm below the lintel (y+R+2.248) so there is zero z-fighting.
  for(const d of fl.doors){if(!d.frame)continue;const A=f.toDrawing(...d.line[0]),B=f.toDrawing(...d.line[1]),L=Math.hypot(B[0]-A[0],B[1]-A[1]);if(L<.3)continue;
   const u=[(B[0]-A[0])/L,(B[1]-A[1])/L],n=[-u[1],u[0]],t=Math.max(.14,d.frame[0])+.05,o=d.frame[1],A0=[A[0]-u[0]*.08,A[1]-u[1]*.08],B1=[B[0]+u[0]*.08,B[1]+u[1]*.08];
   const R=d.raise||0;oBox(A0,A,t,y+R,y+R+2.17,'frame',n,o);oBox(B,B1,t,y+R,y+R+2.17,'frame',n,o);oBox(A0,B1,t,y+R+2.17,y+R+2.248,'frame',n,o);}
  // Door room-number / office-name plaques mounted cleanly on the corridor-facing side above each door (user 2026-11-29).
  for(const d of fl.doors){const sign=d.sign,txt=sign?sign.code:d.label||d.name;if(!txt||!['classroom','office','library','hall','service','mech','unknown'].includes(d.kind)||txt==='門')continue;
   const[a,b]=d.line,mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,R=d.raise||0,wallHalf=plaqueReach(fl,d,d.frame?Math.max(.14,d.frame[0])/2+.04:.14);
   let px=mx,pz=mz,ang=Math.atan2(-(b[1]-a[1]),b[0]-a[0]);
   if(d.out){const o0=f.toWorld(0,0),o1=f.toWorld(d.out[0],d.out[1]),wx=o1[0]-o0[0],wz=o1[1]-o0[1],wl=Math.hypot(wx,wz)||1;
    px=mx+(wx/wl)*wallHalf;pz=mz+(wz/wl)*wallHalf;ang=Math.atan2(wx/wl,wz/wl);}
   if(osm===HUANYU_OSM||sign){numberPlate(sign?.name?sign.code+' '+sign.name:txt,px,y+R,pz,ang);continue;}
   const w=Math.min(1.35,Math.max(.68,txt.length*.125));
   const c=document.createElement('canvas');c.width=512;c.height=144;const g2=c.getContext('2d');g2.fillStyle='#23434b';g2.fillRect(0,0,512,144);g2.strokeStyle='#d6c59a';g2.lineWidth=6;g2.strokeRect(4,4,504,136);g2.fillStyle='#fff1cc';
   const fs=txt.length<=4?72:txt.length<=8?52:38;g2.font=`bold ${fs}px sans-serif`;g2.textAlign='center';g2.textBaseline='middle';g2.fillText(txt,256,76);
   const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const pm=new THREE.Mesh(new THREE.PlaneGeometry(w,w*.28),new THREE.MeshBasicMaterial({map:tex,side:THREE.FrontSide}));pm.position.set(px,y+R+2.38,pz);pm.rotation.y=ang;props.add(pm);}
 }
 // Foundation: where the ground under the lowest walkable floor is lower than its slab, fill down to the ground
 // (the floor's ground cut would otherwise open a see-through gap along the facade).
 // `foundations` (Gauss, 2026-12-24): B1 lies under a part of 1F only; the rest of 1F keeps its own solid base.
 for(const {ring,level} of data.foundations||[{ring:data.foundationRing||data.floors[0].outline,level:data.floors[0].level}]){const top=base+level-SLAB,low=Math.min(...ring.map(([x,y])=>{const [wx,wz]=f.toWorld(x,y);return terrain.height(wx,wz);}))-.6;
  if(low<top-.05){const sh=new THREE.Shape();ring.forEach(([x,y],i)=>{const [wx,wz]=f.toWorld(x,y);i?sh.lineTo(wx,-wz):sh.moveTo(wx,-wz);});sh.closePath();const g=new THREE.ExtrudeGeometry(sh,{depth:top-low,bevelEnabled:false});g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,mats.outer);m.position.y=low;m.name=key+'-foundation';m.receiveShadow=true;group.add(m);blockers.push(m);}}
 for(const r of data.exposedRoofs||[]){const ry=base+r.level;slab(r.triangles,ry-.01,ry-SLAB,'ceiling',key+'-exposed-roof-'+r.level);
  // The exposed roofs lie at plaza level, so their top face is tiled like the plaza floor instead of plain off-white (user 2026-11-23).
  const tm=campus.plazaTileMaterial;if(tm&&r.triangles.length){const pos=[],uv=[];for(const t of r.triangles){const q=t.map(([x,z])=>[x,ry+.002,z]);if((q[1][0]-q[0][0])*(q[2][2]-q[0][2])-(q[1][2]-q[0][2])*(q[2][0]-q[0][0])>0)[q[1],q[2]]=[q[2],q[1]];for(const v of q){pos.push(...v);uv.push(v[0]/2.4,v[2]/2.4);}}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('sidewalkEdgeDistance',new THREE.Float32BufferAttribute(Array(pos.length/3).fill(1),1));g.computeVertexNormals();const m=new THREE.Mesh(g,tm);m.name=key+'-exposed-roof-tiles-'+r.level;m.receiveShadow=true;group.add(m);}}
 const roofY=base+data.roofLevel;slab(data.roofTriangles,roofY-.01,roofY-SLAB,'ceiling',key+'-roof');
 // 3F exterior trapezoidal planters (花台, 上寬下窄梯形結構 + 45° 斜角收邊與 L 型轉角, user 2026-11-29 from floor-3F.pdf).
 if(data.planters3F?.length){
  const pPos=[],gPos=[],tPos=[];
  const tri=(arr,a,b,c)=>{arr.push(...a,...b,...c);};
  const quad=(arr,a,b,c,d)=>{tri(arr,a,b,c);tri(arr,a,c,d);};
  const W=(p,h)=>{const[wx,wz]=f.toWorld(p[0],p[1]);return[wx,h,wz];};
  // Offset a polyline outward by distance d with exact corner miters and optional 45-degree end flares.
  const offsetPoly=(pts,side,d,fS,fE)=>{
   const segs=[];
   for(let i=0;i<pts.length-1;i++){
    const a=pts[i],b=pts[i+1],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L;
    // In drawing coords (+x east, +y south): right-hand normal of (ux,uy) is (-uy, ux); multiply by side.
    const nx=-uy*side,ny=ux*side;
    segs.push({a,b,ux,uy,nx,ny});
   }
   const out=[];
   for(let i=0;i<pts.length;i++){
    if(i===0){const s=segs[0];out.push([s.a[0]+s.nx*d-(fS?s.ux*d:0),s.a[1]+s.ny*d-(fS?s.uy*d:0)]);}
    else if(i===pts.length-1){const s=segs[segs.length-1];out.push([s.b[0]+s.nx*d+(fE?s.ux*d:0),s.b[1]+s.ny*d+(fE?s.uy*d:0)]);}
    else{const s0=segs[i-1],s1=segs[i],p=pts[i];
     // Miter intersection of the two offset lines (for 90-degree corners, exact sum of both normals * d).
     out.push([p[0]+(s0.nx+s1.nx)*d,p[1]+(s0.ny+s1.ny)*d]);}
   }
   return out;
  };
  for(const pl of data.planters3F){
   if(!pl.pts||pl.pts.length<2)continue;
   const yB=base+pl.level-.22,yT=base+pl.level+.90,dB=.20,dT=pl.out||1.60;
   const inner=pl.pts;
   const outB=offsetPoly(inner,pl.side,dB,false,false);
   const outT=offsetPoly(inner,pl.side,dT,pl.flareStart,pl.flareEnd);
   const rimIn=offsetPoly(inner,pl.side,dT-.14,pl.flareStart,pl.flareEnd);
   for(let i=0;i<inner.length-1;i++){
    const inB0=W(inner[i],yB),inB1=W(inner[i+1],yB),inT0=W(inner[i],yT),inT1=W(inner[i+1],yT);
    const oB0=W(outB[i],yB),oB1=W(outB[i+1],yB),oT0=W(outT[i],yT),oT1=W(outT[i+1],yT);
    const rT0=W(rimIn[i],yT),rT1=W(rimIn[i+1],yT);
    quad(pPos,oB0,oB1,oT1,oT0);   // sloped front brick face (上寬下窄)
    quad(pPos,inB0,oB0,oB1,inB1); // underside soffit
    quad(tPos,rT0,rT1,oT1,oT0);   // top outer trim rim
    quad(gPos,inT0,inT1,rT1,rT0); // green planter soil/foliage bed
   }
   // Sloped triangular/trapezoidal end caps (45° flared when flareStart/flareEnd is true, flat against abutting wall when false)
   quad(pPos,W(inner[0],yB),W(inner[0],yT),W(outT[0],yT),W(outB[0],yB));
   const k=inner.length-1;
   quad(pPos,W(inner[k],yB),W(outB[k],yB),W(outT[k],yT),W(inner[k],yT));
  }
  const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.Float32BufferAttribute(pPos,3));pg.computeVertexNormals();const pm=new THREE.Mesh(pg,osm===ZHILI_OSM?mats.trim:mats.outer);pm.name=key+'-3f-planters';pm.receiveShadow=true;group.add(pm);blockers.push(pm);
  const tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.Float32BufferAttribute(tPos,3));tg.computeVertexNormals();const tm2=new THREE.Mesh(tg,mats.trim);tm2.name=key+'-3f-planter-rims';group.add(tm2);
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(gPos,3));gg.computeVertexNormals();const gm=new THREE.Mesh(gg,mats.green);gm.name=key+'-3f-planter-beds';group.add(gm);
 }
 // 3F and above: either solid volume (if solidAbove) or full walkable tower with rooftop parapet and floor bands.
 if(data.solidAbove){const ring=data.towerOutline,solid=data.solidRing||ring,sh=new THREE.Shape();solid.forEach(([x,y],i)=>{const [wx,wz]=f.toWorld(x,y);i?sh.lineTo(wx,-wz):sh.moveTo(wx,-wz);});sh.closePath();const g=new THREE.ExtrudeGeometry(sh,{depth:data.solidAbove.to-data.solidAbove.from,bevelEnabled:false});g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,mats.outer);m.position.y=base+data.solidAbove.from;m.name=key+'-solid-upper-floors';m.castShadow=true;m.receiveShadow=true;group.add(m);blockers.push(m);
  if(data.hallRoofTriangles?.length){const rt=base+data.solidAbove.to;slab(data.hallRoofTriangles,rt,rt-SLAB,'outer',key+'-hall-roof');}   // the hollowed 乙梯 hall keeps its roof
  for(const [label,wins] of Object.entries(data.facade||{})){const idx=+label.replace('F','')-1,level=data.floorLevels?data.floorLevels[idx]:(idx+(data.facadeFloorOffset||0))*H,y=base+level;for(const w of wins)pane(w,y,.04);}
  for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];if(slanted(a,b)){for(let lv=data.solidAbove.from;lv<data.solidAbove.to-.1;lv+=H)oBox(a,b,.24,base+lv-.12,base+lv+.06,'trim',[0,0],0,.2);oBox(a,b,.24,base+data.solidAbove.to,base+data.solidAbove.to+.9,'outer',[0,0],0,.2);oBox(a,b,.24,base+data.solidAbove.to+.9,base+data.solidAbove.to+1,'trim',[0,0],0,.2);continue;}const horiz=Math.abs(b[1]-a[1])<Math.abs(b[0]-a[0]),len=Math.hypot(b[0]-a[0],b[1]-a[1]),cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2,r=horiz?[cx-len/2-.1,cy-.12,cx+len/2+.1,cy+.12]:[cx-.12,cy-len/2-.1,cx+.12,cy+len/2+.1];
   for(let lv=data.solidAbove.from;lv<data.solidAbove.to-.1;lv+=H)rectBox(r,base+lv-.12,base+lv+.06,'trim');rectBox(r,base+data.solidAbove.to,base+data.solidAbove.to+.9,'outer');rectBox(r,base+data.solidAbove.to+.9,base+data.solidAbove.to+1,'trim');}}
 else if(data.towerOutline&&data.parapetLevel===undefined){const ring=data.towerOutline;for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];if(slanted(a,b)){oBox(a,b,.24,roofY,roofY+.9,'outer',[0,0],0,.2);oBox(a,b,.24,roofY+.9,roofY+1,'trim',[0,0],0,.2);continue;}const horiz=Math.abs(b[1]-a[1])<Math.abs(b[0]-a[0]),len=Math.hypot(b[0]-a[0],b[1]-a[1]),cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2,r=horiz?[cx-len/2-.1,cy-.12,cx+len/2+.1,cy+.12]:[cx-.12,cy-len/2-.1,cx+.12,cy+len/2+.1];const ph=data.parapet??1;rectBox(r,roofY,roofY+ph-.1,'outer');rectBox(r,roofY+ph-.1,roofY+ph,data.parapet?'outer':'trim');}}
 // Building name over the main entrance (supports custom data.sign for multi-level entrances like Huanyu 2F).
 const main=data.floors.find(fl=>fl.label==='1F')?.exits.find(e=>Math.abs(f.toDrawing(...e.outside)[1]-f.toDrawing(...e.inside)[1])>.5&&f.toDrawing(...e.outside)[1]>f.toDrawing(...e.inside)[1]);
 const signText=data.signText??null;   // Zhili's name stands on the facade eave (facade.js)
 if(osm===ZHILI_OSM)addZhiliFacade(THREE,group,data,f,base,mats.outer);
 if(data.key==='huanyu')addHuanyuFacade(THREE,group,f,base+7.2,mats.glass);   // real lettering on the 5F eave instead of a door plate
 else if(data.sign&&signText){const letters=data.sign.letters;const [a,b]=[data.sign.a,data.sign.b],mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,dx=data.sign.outside[0]-mx,dz=data.sign.outside[1]-mz,l=Math.hypot(dx,dz)||1,ang=Math.atan2(dx/l,dz/l);group.add(plate(signText,mx+dx/l*.32,base+data.sign.level,mz+dz/l*.32,ang,data.sign.width||3.2,letters?null:'#8e8d80',letters||'#f3e3b5'));}
 else if(main&&signText){const [a,b]=main.line,mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,dx=main.outside[0]-mx,dz=main.outside[1]-mz,l=Math.hypot(dx,dz),ang=Math.atan2(-(b[1]-a[1]),b[0]-a[0]);group.add(plate(signText,mx+dx/l*.32,base+3.05,mz+dz/l*.32,ang,3.2,'#8e8d80','#f3e3b5'));}
 // Zhili's east forecourt: its floor tiles run on outside the tower and a slanted stair climbs to the sidewalk (drawn as groups; site.walk carries the walker).
 for(const s of data.site?.paving||[]){const pos=[],uv=[],mat=s.m==='tile'?surf.floorIndoor||surf.floor:new THREE.MeshStandardMaterial({color:s.m==='riser'?0x8f9189:0xcfcdc2,roughness:.9,side:THREE.DoubleSide});
  for(const t of s.t){const v=t.map(([x,yy,h])=>{const[wx,wz]=f.toWorld(x,yy);return[wx,base+h+.004,wz,x,yy];}),[a,b,c]=v,ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);for(const q of ny>=0?[a,b,c]:[a,c,b]){pos.push(q[0],q[1],q[2]);uv.push(q[3]/surf.floorRepeat,q[4]/surf.floorRepeat);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();const m=new THREE.Mesh(g,mat);m.name=key+'-forecourt-'+s.m;m.receiveShadow=true;group.add(m);blockers.push(m);}
 // Outdoor site pieces (Swallow loading yard / ramp / 2F back balcony): concrete walk surface and boxes.
 if(data.site?.walk?.length&&!data.site.paving){const pos=[],uv=[];for(const t of data.site.walk){const v=t.map(([x,yy,h])=>{const[wx,wz]=f.toWorld(x,yy);return[wx,base+h+.004,wz];}),[a,b,c]=v,ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);for(const q of ny>=0?[a,b,c]:[a,c,b]){pos.push(...q);const d=f.toDrawing(q[0],q[2]);uv.push(d[0]/4,d[1]/4);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();const m=new THREE.Mesh(g,surf.garage||mats.outer);m.name=key+'-site-ground';m.receiveShadow=true;group.add(m);blockers.push(m);}
 if(outsideGlass.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(outsideGlass,3));g.computeVertexNormals();const m=new THREE.MeshStandardMaterial({color:data.palette.glassOutside,emissive:0xffffff,emissiveIntensity:0,transparent:true,opacity:.62,roughness:.3,depthWrite:false});m.userData.nightGlow=true;m.userData.glowStrength=.5;const q=new THREE.Mesh(g,m);q.name=key+'-outside-glass';group.add(q);}
 for(const b of data.site?.boxes||[]){if(!b.m)continue;if(!b.round){rectBox(b.r,base+b.y[0],base+b.y[1],b.m);continue;}   // round: an upright cylinder (roof tanks of Huanyu)
  mats.tank??=new THREE.MeshStandardMaterial({color:0xd8c98a,roughness:.8});const[x,z]=f.toWorld((b.r[0]+b.r[2])/2,(b.r[1]+b.r[3])/2),h=b.y[1]-b.y[0],m=new THREE.Mesh(new THREE.CylinderGeometry((b.r[2]-b.r[0])/2,(b.r[2]-b.r[0])/2,h,20),mats[b.m]);m.position.set(x,base+b.y[0]+h/2,z);m.castShadow=true;m.name=key+'-round-'+b.m;group.add(m);}
 // Painted walls: one merged mesh per floor (camera rays skip the other floors by bounding box) with the paint texture in metres and a slight, fixed shade per wall direction so corners read.
 // 2026-12-30: paint whose face stands beside the open air is pulled 3 cm back behind the brick; flush with it, its edge drew white hairlines all over the facades of Huanyu.
 // A painted piece that runs a few centimetres past an inner corner of the outline is cut in two there, without the bit outdoors.
 function offCorners(b,label){if(b.ang!==undefined)return[b];const ring=(data.floors.find(q=>q.label===label)?.wallRings||[data.floors.find(q=>q.label===label)?.outline])[0];if(!ring)return[b];
  const[cx,cy]=f.toDrawing(b.x,b.z),r=[cx-b.w/2,cy-b.d/2,cx+b.w/2,cy+b.d/2],box=q=>{const[x,z]=f.toWorld((q[0]+q[2])/2,(q[1]+q[3])/2);return{...b,x,z,w:q[2]-q[0],d:q[3]-q[1]};};
  for(const v of ring)for(const[i,j]of[[0,1],[0,3],[2,1],[2,3]]){const dx=Math.abs(v[0]-r[i]),dy=Math.abs(v[1]-r[j]);if(v[0]<=r[0]+.002||v[0]>=r[2]-.002||v[1]<=r[1]+.002||v[1]>=r[3]-.002||Math.min(dx,dy)>.15||dx+.03>b.w-.02||dy+.03>b.d-.02)continue;
   if(!(ringDistance((v[0]+r[i])/2,(v[1]+r[j])/2,ring)>0))continue;if([[r[2-i],r[j]],[r[i],r[4-j]]].some(([x,y])=>ringDistance(x+(cx-x)*.05,y+(cy-y)*.05,ring)>0))continue;
   const sx=i?-1:1,sy=j===1?1:-1,A=[...r],B=[...r];A[j]=v[1]+sy*.03;if(j===1)B[3]=A[1];else B[1]=A[3];B[i]=v[0]+sx*.03;return[box(A),box(B)].filter(q=>q.w>.004&&q.d>.004);}
  return[b];}
 function tuckIn(b,label){if(b.ang!==undefined)return b;const fl=data.floors.find(q=>q.label===label);if(!fl)return b;
  const rings=fl.wallRings||[fl.outline],[cx,cy]=f.toDrawing(b.x,b.z),r=[cx-b.w/2,cy-b.d/2,cx+b.w/2,cy+b.d/2],q=[...r];
  const out=(i,k,by)=>{const o=1-i%2,p=[0,0];p[i%2]=r[i]+(i<2?-by:by);p[o]=k;return Math.min(...rings.map(g=>ringDistance(p[0],p[1],g)));};
  for(const i of[0,1,2,3]){const o=1-i%2,sg=i<2?-1:1,mid=(r[o]+r[o+2])/2,e=Math.min(.1,(r[o+2]-r[o])*.4);   // the last 10 cm may stand past a corner of the outline
   if([r[o]+e,mid,r[o+2]-e].every(k=>out(i,k,.012)>0))q[i]-=sg*Math.min(.03+out(i,mid,0),(r[i%2+2]-r[i%2])*.45);}
  if(q.every((v,i)=>v===r[i]))return b;const[x,z]=f.toWorld((q[0]+q[2])/2,(q[1]+q[3])/2);return{...b,x,z,w:q[2]-q[0],d:q[3]-q[1]};}
 if(osm!==ZHILI_OSM&&batches.has('skirting'))batches.set('skirting',batches.get('skirting').flatMap(b=>offCorners(b,b.floor).map(q=>tuckIn(q,b.floor))));
 for(const kind of['paintWall','tier','stage']){const all=batches.get(kind)||[];batches.delete(kind);for(const label of new Set(all.map(b=>b.floor))){const items=all.filter(b=>b.floor===label).flatMap(b=>kind==='paintWall'&&osm!==ZHILI_OSM?offCorners(b,label).map(q=>tuckIn(q,label)):[b]),pos=[],uv=[],col=[],idx=[],o=new THREE.Vector3(),e=new THREE.Euler();
  for(const b of items){e.set(0,b.ang??f.angle,0);const h=[b.w/2+.0015,b.h/2,b.d/2+.0015];   // 1.5 mm overlap: no hairline cracks between neighbouring wall pieces
   for(const[ax,sg]of[[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]]){const u=ax===0?2:0,v=ax===1?2:1,n=pos.length/3,shade=ax===1?(sg>0?1:.8):kind!=='paintWall'?(ax===0?.8:.72):ax===0?1:.93;
    for(const[i,j]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const p=[0,0,0];p[ax]=sg*h[ax];p[u]=i*h[u];p[v]=j*h[v];o.set(...p).applyEuler(e);const x=o.x+b.x,yy=o.y+b.y,z=o.z+b.z;pos.push(x,yy,z);
     const d=f.toDrawing(x,z);uv.push((ax===0?d[1]:d[0])/1.6,(ax===1?d[1]:yy)/1.6);col.push(shade,shade,shade);}
    const flip=(ax===0?-1:ax===1?-1:1)*sg;idx.push(...(flip>0?[n,n+1,n+2,n,n+2,n+3]:[n,n+2,n+1,n,n+3,n+2]));}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingBox();
  const m=new THREE.Mesh(g,mats[kind]);m.name=key+'-'+kind+'-'+label;group.add(m);blockers.push(m);}}
 for(const[key,items]of batches){const m=new THREE.InstancedMesh(cube,mats[key],items.length);m.name=data.key?data.key+'-'+key:'zhili-'+key;for(let i=0;i<items.length;i++){const b=items[i];dummy.position.set(b.x,b.y,b.z);if(b.quaternion)dummy.quaternion.copy(b.quaternion);else dummy.rotation.set(0,b.ang??f.angle,0);dummy.scale.set(b.w,b.h,b.d);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);}m.computeBoundingSphere();m.receiveShadow=(key==='outer'||key==='floor');m.castShadow=key==='outer';group.add(m);if(key!=='glass'&&key!=='innerGlass')blockers.push(m);}
 // Working lifts share their state with the walking surface (closed doors block).
 const lifts=data.elevators?.length?createPlanSurface(campus,terrain,osm).elevators:null,liftView=lifts?addElevators(THREE,{group,props,frame:f,floors:createPlanSurface(campus,terrain,osm).floors,lifts}):null;if(liftView){(campus.liftViews??={})[osm]=liftView;blockers.push(...liftView.blockers);}
 toilets?.finish(group.children.filter(o=>o.name.startsWith(key+'-paintWall-')||o.name==='zhili-inner'));
 return{group,detail:props,shell,blockers,groundCuts:planGroundCuts(data)};
}
