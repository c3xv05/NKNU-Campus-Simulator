// Shared continuous planes: each square is split along the same diagonal as the walkway mesh.
export const GRADE_STEP=1.25;
// Node values live in 64x64 blocks of numbers (NaN = not computed yet) instead of string-keyed maps: this is the
// most-called function while the campus loads.
function nodeCache(compute){
 const blocks=new Map();let lastKey=NaN,last=null;
 return(ix,iz)=>{
  const key=(ix>>6)*65536+(iz>>6);
  if(key!==lastKey){last=blocks.get(key);if(!last)blocks.set(key,last=new Float64Array(4096).fill(NaN));lastKey=key;}
  const block=last,i=((ix&63)<<6)|(iz&63),h=block[i];if(h===h)return h;
  return block[i]=compute(ix,iz);   // compute may move `last` to another block
 };
}
const weights=[1,8,28,56,70,56,28,8,1];
export function gradeGrid(sample,step=GRADE_STEP,{smooth=false}={}){
 const source=nodeCache((ix,iz)=>sample(ix*step,iz*step));
 const at=smooth?nodeCache((ix,iz)=>{let h=0;for(let z=-4;z<=4;z++)for(let x=-4;x<=4;x++)h+=source(ix+x,iz+z)*weights[x+4]*weights[z+4]/65536;return h;}):source;
 return(x,z)=>{const ix=Math.floor(x/step),iz=Math.floor(z/step),u=x/step-ix,v=z/step-iz;if(u+v<=1){const h=at(ix,iz);return h+u*(at(ix+1,iz)-h)+v*(at(ix,iz+1)-h);}const h=at(ix+1,iz+1);return h+(1-u)*(at(ix,iz+1)-h)+(1-v)*(at(ix+1,iz)-h);};
}
