// Forest belt around 碧茵湖 (user 2026-12-05). Raster data: data/biyin-shore-forest.js (scripts/build-biyin-shore-forest.mjs).
import {biyinShoreForest as F} from './data/biyin-shore-forest.js';
export {F as biyinShoreForest};
export function inBiyinShoreForest(x,z){
 const q=Math.floor((x-F.x0)/F.cell),r=Math.floor((z-F.z0)/F.cell);
 return r>=0&&r<F.rows&&q>=0&&q<F.cols&&F.rows01[r][q]==='1';
}
