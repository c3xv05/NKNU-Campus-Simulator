// The campus stone railing (user photo 2026-12-24): tiled low base with a thin cap, stone posts, bevelled stone top beam, one iron bar per opening.
// lines: polylines [[x,z],...]; heightAt(x,z): deck height. sloped: follow the deck bay by bay (posts stay upright).
import {plazaUpper} from '../../data/plaza-upper.js';
export const RAILING=plazaUpper.railing;
export const segmentDistance=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);};
export const nearRailing=(lines,x,z,r)=>lines.some(l=>l.some((p,i)=>i&&segmentDistance(x,z,l[i-1],p)<RAILING.thickness/2+r));
// Two more real styles from the Huanyu forecourt photos (2012-03): 'beam' = tall tiled beam with a coping on low posts, open at the foot;
// 'pipe' = round concrete rail on short stubs. Sizes are model approximations read from the calibrated photos.
export const STYLES={beam:{height:1,beam:.62,cap:.09,post:.26,pitch:1.5},pipe:{height:.95,radius:.21,post:.3,pitch:1.6}};
let materials=null;
export function railingMaterials(THREE){
 if(materials)return materials;const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#cfd0cb';g.fillRect(0,0,64,64);
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){const v=236+((i*7+j*11)%5)*4;g.fillStyle=`rgb(${v},${v},${v-5})`;g.fillRect(i*16+1,j*16+1,14,14);}
 const map=new THREE.CanvasTexture(c);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide,...extra});
 return materials={body:mat(0xb4b5af),base:mat(0xffffff,{map}),bars:mat(0x4a4d4e,{metalness:.5,roughness:.5})};
}
export function addStoneRailing(THREE,group,lines,heightAt,name,{sloped=false,skirt=RAILING.skirt,style='stone'}={}){
 const Y=STYLES[style],R={...RAILING,...(Y||{})},half=R.thickness/2,H=R.height,body=[],base=[],baseUv=[],bars=[];
 const quad=(o,a,b,c,e)=>o.push(...a,...b,...c,...a,...c,...e);
 // Closed cross-section [across, height] swept from s0 to s1 along a straight run.
 const sweep=(out,f,s0,s1,section,uv)=>{const n=section.length;for(let i=0;i<n;i++){const p=section[i],q=section[(i+1)%n];quad(out,f(s0,...p),f(s1,...p),f(s1,...q),f(s0,...q));
   if(uv){const k=1/.4,a=p[1]*k+p[0]*k,b=q[1]*k+q[0]*k;uv.push(s0*k,a,s1*k,a,s1*k,b,s0*k,a,s1*k,b,s0*k,b);}}
  for(const s of [s0,s1])for(let i=1;i<n-1;i++){out.push(...f(s,...section[0]),...f(s,...section[i]),...f(s,...section[i+1]));if(uv)for(const p of [section[0],section[i],section[i+1]])uv.push(p[0]/.4,p[1]/.4);}};
 const rect=(w,y0,y1)=>[[-w,y0],[w,y0],[w,y1],[-w,y1]],c=R.barRadius,bar=Array.from({length:6},(_,k)=>[Math.cos(k*Math.PI/3)*c,R.bar+Math.sin(k*Math.PI/3)*c]);
 let since=0;for(const line of lines)for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l,n=Math.max(1,Math.round(l/R.pitch)),p=R.post/2;
  const node=Array.from({length:n+1},(_,k)=>heightAt(a[0]+ux*l*k/n,a[1]+uz*l*k/n)),ground=s=>{if(!sloped)return node[0];const k=Math.max(0,Math.min(n-1,Math.floor(s/l*n)));return node[k]+(node[k+1]-node[k])*(s/l*n-k);};
  const f=(s,o,y)=>[a[0]+ux*s-uz*o,ground(s)+y,a[1]+uz*s+ux*o];
  // Runs reach past the corner by half the thickness, so corners are closed; tiny differences avoid coplanar faces there.
  const s0=-half+(i-1)*.002,s1=l+half-.002*i,w=half-.012*(i%2),e=.001*(i%3),y0=H-R.beam;
  // A bay evaluated just inside its own nodes keeps each piece on its own slope.
  for(let k=0;k<(sloped?n:1);k++){const u0=!k?s0:l*k/n+1e-6,u1=!sloped||k===n-1?s1:l*(k+1)/n-1e-6;
   if(style==='beam'){sweep(base,f,u0,u1,rect(w-.02,H-R.cap-R.beam,H-R.cap),baseUv);sweep(body,f,u0,u1,rect(w+.015,H-R.cap,H-e));continue;}
   if(style==='pipe'){sweep(body,f,u0,u1,Array.from({length:10},(_,j)=>[Math.cos(j*Math.PI/5+.3)*(R.radius-e),H-R.radius+Math.sin(j*Math.PI/5+.3)*(R.radius-e)]));continue;}
   sweep(base,f,u0,u1,rect(w-.02,-skirt,R.base),baseUv);sweep(body,f,u0,u1,rect(w,R.base,R.base+.05+e));
   sweep(body,f,u0,u1,[[-w*.55,y0],[w*.55,y0],[w,y0+.1],[w,H-e],[-w,H-e],[-w,y0+.1]]);sweep(bars,f,Math.max(0,u0),Math.min(l,u1),bar);}
  for(let k=0;k<=n;k++){if(!k&&i>1)continue;const s=l*k/n;if(k)since+=l/n;if(k===n&&i<line.length-1&&l<.6&&since<R.pitch*.7)continue;since=0;   // a curve is short chords: posts keep their pitch

   if(Y){const end=(!k&&i===1)||(k===n&&i===line.length-1);sweep(body,f,s-p,s+p,rect(end?half+.03:w-.03,-skirt,end?H+.02:style==='beam'?H-R.cap-R.beam+.03:H-R.radius));continue;}
   sweep(body,f,s-p,s+p,rect(w-.02,R.base+.04,y0+.06));}
 }
 const M=railingMaterials(THREE),out=[];
 for(const [pos,material,part,uv]of [[body,M.body,''],[base,M.base,'-base',baseUv],[bars,M.bars,'-bars']]){if(!pos.length)continue;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.name=name+part;m.castShadow=m.receiveShadow=true;group.add(m);out.push(m);}
 return out;
}
