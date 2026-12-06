// Forest outside the Yanchao campus boundary (user 2026-12-06). Data: data/yanchao-outside-forest.js (scripts/build-yanchao-outside-forest.mjs).
import {yanchaoOutsideForest as F} from './data/yanchao-outside-forest.js';
import {prepareRingContains} from './planar.js';
export {F as yanchaoOutsideForest};
const insideCampus=prepareRingContains(F.boundary);
function inClearing(x,z){
 return F.clearings.some(c=>c.box?x>=c.box[0]&&z>=c.box[1]&&x<=c.box[2]&&z<=c.box[3]:Math.hypot(x-c.circle[0],z-c.circle[1])<=c.circle[2]);
}
export function inYanchaoOutsideForest(x,z){
 const e=F.extent;
 return x>=e.west&&x<=e.east&&z>=e.north&&z<=e.south&&!insideCampus(x,z)&&!inClearing(x,z);
}
