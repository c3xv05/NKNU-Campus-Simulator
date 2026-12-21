// Pure checks for photo-mode.js filters: the saved photo applies the same CSS filter functions as the screen.
import {PHOTO_FILTERS,cssFilter,opMatrix,applyFilterPixels} from '../photo-mode.js';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const px=(r,g,b)=>new Uint8ClampedArray([r,g,b,255]);
assert(cssFilter([])==='none'&&cssFilter([['saturate',.5],['sepia',.2]])==='saturate(0.5) sepia(0.2)','css filter string');
// identity amounts leave colours unchanged
for(const op of [['saturate',1],['contrast',1],['brightness',1],['sepia',0]]){const p=applyFilterPixels(px(200,90,30),[op]);assert(Math.abs(p[0]-200)<=1&&Math.abs(p[1]-90)<=1&&Math.abs(p[2]-30)<=1,'identity '+op);}
// grayscale: r=g=b with Rec.709 luma weights
{const p=applyFilterPixels(px(255,0,0),[['saturate',0]]);assert(p[0]===p[1]&&p[1]===p[2]&&Math.abs(p[0]-54)<=1,'saturate(0) of red '+[...p]);}
// contrast pivots on mid-grey; brightness scales and clamps
{const p=applyFilterPixels(px(128,128,128),[['contrast',2]]);assert(Math.abs(p[0]-128)<=1,'contrast keeps mid-grey');}
{const p=applyFilterPixels(px(200,200,200),[['brightness',1.5]]);assert(p[0]===255,'brightness clamps');}
// sepia(1) of white matches the CSS matrix row sums, clamped
{const m=opMatrix(['sepia',1]);const p=applyFilterPixels(px(255,255,255),[['sepia',1]]);assert(p[0]===255&&Math.abs(p[2]-Math.round(255*(m[2][0]+m[2][1]+m[2][2])))<=1,'sepia white '+[...p]);}
// every preset: alpha untouched, valid ops, unique ids, the 原色 preset is a no-op
assert(new Set(PHOTO_FILTERS.map(f=>f.id)).size===PHOTO_FILTERS.length,'unique filter ids');
for(const f of PHOTO_FILTERS){const p=applyFilterPixels(new Uint8ClampedArray([10,120,240,77]),f.ops);assert(p[3]===77,f.id+' alpha');f.ops.forEach(opMatrix);}
{const p=applyFilterPixels(px(10,120,240),PHOTO_FILTERS.find(f=>f.id==='none').ops);assert(p[0]===10&&p[1]===120&&p[2]===240,'原色 is a no-op');}
// 黑白 really is grey, 莫蘭迪 lowers saturation
{const p=applyFilterPixels(px(30,160,90),PHOTO_FILTERS.find(f=>f.id==='mono').ops);assert(p[0]===p[1]&&p[1]===p[2],'黑白 grey');}
{const sat=a=>Math.max(a[0],a[1],a[2])-Math.min(a[0],a[1],a[2]);const p=applyFilterPixels(px(30,160,90),PHOTO_FILTERS.find(f=>f.id==='morandi').ops);assert(sat(p)<sat(px(30,160,90))*.7,'莫蘭迪 desaturates '+[...p]);}
console.log('photo mode filter checks passed');
