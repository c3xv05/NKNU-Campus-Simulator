import {createPrismSurface,addPrismInterior} from '../library/interior.js';
// 科技大樓 (technology): walkable 1F–5F from the user's floor plans (scripts/build-technology-interior.py -> interior.json),
// drawn and walked by the prism engine of 圖資大樓. The facade keeps the building's pink tiles and cream frames.
export const TECHNOLOGY_OSM=381961846;
export const technologyData=campus=>campus.planInteriors?.[TECHNOLOGY_OSM]??campus.technologyInterior;
export const createTechnologySurface=(campus,terrain)=>createPrismSurface(campus,terrain,TECHNOLOGY_OSM,technologyData(campus));
export const addTechnologyInterior=(THREE,parent,campus,terrain,data)=>addPrismInterior(THREE,parent,campus,terrain,data,TECHNOLOGY_OSM,'technology',
 {colours:{outer:0xd1bbb5,trim:0xddd5c8,frame:0xc9c3b6,planter:0xb9a9a0,glass:0x5d7f88},tile:['#d6c1bb','#c2aca5'],indoorRange:110});
