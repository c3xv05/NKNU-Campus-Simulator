import {createPrismSurface,addPrismInterior} from '../library/interior.js';
// 科技大樓 (technology): walkable 1F–5F from the user's floor plans (scripts/build-technology-interior.py -> interior.json),
// drawn and walked by the prism engine of 圖資大樓. Outside colours follow the user's photos (pale pink tiles, brown-pink bands,
// concrete stair tower with a green curtain wall); ground levels round it come from scripts/technology_site.py.
export const TECHNOLOGY_OSM=381961846;
export const technologyData=campus=>campus.planInteriors?.[TECHNOLOGY_OSM]??campus.technologyInterior;
const OUTDOOR=new Set(['site','bank','forecourt']);
// Highest outdoor surface at a point, for everything that asks for the ground without a height (cars, plants, the map).
function outdoorIndex(data,base){const cells=new Map();
 for(const w of data.walks){if(!OUTDOOR.has(w.k))continue;for(let o=0;o<w.t.length;o+=6){const[ax,az,bx,bz,cx,cz]=w.t.slice(o,o+6),d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(d)<1e-7)continue;const q={ax,az,bx,bz,cx,cz,d,v:w.yv?w.yv.slice(o/2,o/2+3):[w.y,w.y,w.y]};
  for(let i=Math.floor(Math.min(ax,bx,cx)/3);i<=Math.floor(Math.max(ax,bx,cx)/3);i++)for(let j=Math.floor(Math.min(az,bz,cz)/3);j<=Math.floor(Math.max(az,bz,cz)/3);j++){const k=i*4096+j;(cells.get(k)||cells.set(k,[]).get(k)).push(q);}}}
 return(x,z)=>{let best=null;for(const q of cells.get(Math.floor(x/3)*4096+Math.floor(z/3))||[]){const u=((q.bz-q.cz)*(x-q.cx)+(q.cx-q.bx)*(z-q.cz))/q.d,v=((q.cz-q.az)*(x-q.cx)+(q.ax-q.cx)*(z-q.cz))/q.d,w=1-u-v;if(u<-.004||v<-.004||w<-.004)continue;const h=base+q.v[0]*u+q.v[1]*v+q.v[2]*w+.02;if(best===null||h>best)best=h;}return best;};}
export function createTechnologySurface(campus,terrain){const s=createPrismSurface(campus,terrain,TECHNOLOGY_OSM,technologyData(campus));if(s&&!s.outdoorAt){s.outdoorAt=outdoorIndex(technologyData(campus),s.base);}return s;}
export const addTechnologyInterior=(THREE,parent,campus,terrain,data)=>addPrismInterior(THREE,parent,campus,terrain,data,TECHNOLOGY_OSM,'technology',
 {colours:{outer:0xe3cfca,trim:0xb08c80,frame:0xb9b2a7,planter:0xb9a9a0,glass:0x5d7f88,lawn:0x85bb78,rail:0x6d6f6c,concrete:0xcfcabd,curtain:0x4c8a8c,mullion:0x35595c,shutter:0x5b7f93,whitetile:0xeee6e0,dark:0x4a5a5e,awning:0x3f7d66,pinkband:0xb08c80,trunk:0x8f8373,palm:0x5f8f5c,hedge:0x6f9a62},tile:['#ecdad5','#d6bfb9'],indoorRange:110});
