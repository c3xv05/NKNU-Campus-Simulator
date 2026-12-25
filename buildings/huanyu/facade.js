// Concrete work, eaves, round windows and lettering of Huanyu's west (S06) front, from the user's 2012-03 street-view photos.
// Drawing metres [lx, ly] and heights above 2F; positions triangulated from both photos (README.md). Windows and walls stay as drawn on the sheets.
const AXIS=-19.85,mirror=x=>2*AXIS-x,both=list=>[...list,...list.map(e=>({...e,x:[mirror(e.x[1]),mirror(e.x[0])],...(e.top?{top:[mirror(e.top[1]),mirror(e.top[0])]}:{})}))];
const FRONT=-21.17,MAIN=[6.17,-.87,-7.97,-15.12],PIERS=[6.17,2.59,-.98,-4.52,-8.1,-11.6,-15.12,-24.62,-28.3,-31.81,-35.39,-38.95,-42.49,-46.02];   // 6F piers between the drawn windows
const column=(x,w,h,y=[FRONT-.13,-20.3])=>({x:[x-w/2,x+w/2],y,h});
export const FACADE={
 // Boxes: free-standing frame, floor beams, and the bands of the set-back ends.
 boxes:[...both([...MAIN.slice(0,3).map(x=>column(x,.62,[3.6,14.4])),column(-15.12,.62,[0,14.4]),column(-11.6,.5,[3.6,11]),
   {x:[-15.1,6.45],y:[FRONT-.09,-20.95],h:[13.9,14.55]}]),
  ...PIERS.map(x=>column(x,.32,[14.4,17.8],[FRONT-.2,-20.75])),...PIERS.map(x=>column(x,.46,[17,17.75],[FRONT-.6,-20.9])),
  ...[[3,3.65],[6.72,7.42],[10.2,10.9]].map(h=>({x:[-46.15,6.45],y:[FRONT-.09,-20.95],h})),
  ...[1,2,3,4,5].flatMap(k=>[[-49.33,-46.15,-18.4],[-56.23,-49.33,-14.4],[6.45,9.97,-18.4],[9.97,16.6,-16.27]].map(([a,b,y])=>({x:[a,b],y:[y-.08,y+.05],h:[k*3.6-.6,k*3.6]})))],
 // Eaves: narrow foot on the wall, wider lip in front.
 eaves:[...both([{x:[-15.8,7],top:[-17.4,8.8],h:[17.7,19.8],front:-22.7,back:-20.3},{x:[-8.6,5.5],top:[-9.8,6.7],h:[3.7,5],front:-22.7,back:-20.95}]),{x:[-33.2,-6.5],top:[-34.3,-5.4],h:[10.97,12.2],front:-22.5,back:-20.95}],
 pipes:both([{x:[-11.9,6.75],y:FRONT-.2,h:15.03,r:.21}]),
 panel:{x:[-22.4,-17.3],y:[-21.1,-20.95],h:[3.05,6.72]},
 // Quarter-round walls beside the entrance: centre, radius, plane.
 arcs:[[-8.3,3.3,3,-1],[-11.5,3.6,1.45,-1]].flatMap(([x,h,r,s])=>[[x,h,r,s],[mirror(x),h,r,-s]]),arcY:[-21.05,-20.85],
 rounds:[[-9.8,1.65],[mirror(-9.8),1.65]],roundY:-18.33,roundR:1.16,
 letters:{text:'寰宇大樓',x:[-24.3,-15.3],y:-22.15,h:[12.22,13.62]},
 english:{text:'UNIVERSAL BUILDING',x:[-22.5,-17.2],y:-21.28,h:[7.43,7.83]}
};
export function addHuanyuFacade(THREE,group,f,level,glass){
 const V=(x,y,h)=>{const [wx,wz]=f.toWorld(x,y);return[wx,level+h,wz];},body=[],pale=[],quad=(o,a,b,c,d)=>o.push(...a,...b,...c,...a,...c,...d);
 const hexa=(o,b,t)=>{for(let i=0;i<4;i++)quad(o,b[i],b[(i+1)%4],t[(i+1)%4],t[i]);quad(o,...b);quad(o,...t);};
 const box=(o,{x,y,h})=>hexa(o,...h.map(k=>[V(x[0],y[0],k),V(x[1],y[0],k),V(x[1],y[1],k),V(x[0],y[1],k)]));
 for(const b of FACADE.boxes)box(body,b);
 for(const e of FACADE.eaves){const foot=[V(e.x[0],FRONT-.1,e.h[0]),V(e.x[1],FRONT-.1,e.h[0]),V(e.x[1],e.back,e.h[0]),V(e.x[0],e.back,e.h[0])],at=k=>[V(e.top[0],e.front,k),V(e.top[1],e.front,k),V(e.top[1],e.back,k),V(e.top[0],e.back,k)];hexa(body,foot,at(e.h[1]-.16));hexa(body,at(e.h[1]-.16),at(e.h[1]));}
 for(const {x,y,h,r}of FACADE.pipes){const N=10,c=(k,s)=>V(x[s],y+Math.cos(k*2*Math.PI/N)*r,h+Math.sin(k*2*Math.PI/N)*r);for(let k=0;k<N;k++){quad(body,c(k,0),c(k+1,0),c(k+1,1),c(k,1));for(const s of [0,1])body.push(...V(x[s],y,h),...c(k,s),...c(k+1,s));}}
 box(pale,FACADE.panel);
 for(const [x,h,r,s]of FACADE.arcs){const N=12,[y0,y1]=FACADE.arcY,p=(k,y)=>V(x+s*Math.sin(k*Math.PI/2/N)*r,y,h+Math.cos(k*Math.PI/2/N)*r);for(let k=0;k<N;k++){for(const y of [y0,y1])pale.push(...V(x,y,h),...p(k,y),...p(k+1,y));quad(pale,p(k,y0),p(k+1,y0),p(k+1,y1),p(k,y1));}}
 const panes=[],bars=[];
 for(const [x,h]of FACADE.rounds){const N=24,y=FACADE.roundY,R=FACADE.roundR,p=(k,r,d=0)=>V(x+Math.cos(k*2*Math.PI/N)*r,y-d,h+Math.sin(k*2*Math.PI/N)*r);
  for(let k=0;k<N;k++){panes.push(...V(x,y,h),...p(k,R),...p(k+1,R));quad(pale,p(k,R,.12),p(k+1,R,.12),p(k+1,R+.17,.12),p(k,R+.17,.12));quad(pale,p(k,R,.12),p(k+1,R,.12),p(k+1,R,-.1),p(k,R,-.1));quad(pale,p(k,R+.17,.12),p(k+1,R+.17,.12),p(k+1,R+.17,-.1),p(k,R+.17,-.1));}
  box(bars,{x:[x-R,x+R],y:[y-.07,y-.01],h:[h-.035,h+.035]});box(bars,{x:[x-.035,x+.035],y:[y-.07,y-.01],h:[h-R,h+R]});}
 const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide,...extra});
 const add=(pos,material,name)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.name=name;m.castShadow=m.receiveShadow=true;group.add(m);return m;};
 add(body,mat(0xc8bfb2,{emissive:0x2b2624}),'huanyu-facade-concrete');add(pale,mat(0xdad4ca,{emissive:0x2b2624}),'huanyu-facade-pale');add(bars,mat(0x3c4240),'huanyu-facade-round-bars');add(panes,glass||mat(0x5f7a80),'huanyu-facade-round-glass');
 // Gold lettering: one transparent texture per line, readable from the front only.
 const sign=({text,x,y,h},spread)=>{const w=x[1]-x[0],t=h[1]-h[0],c=document.createElement('canvas');c.height=128;c.width=Math.min(2048,Math.round(128*w/t));const g=c.getContext('2d');g.fillStyle='#f0c65a';g.textBaseline='middle';g.textAlign='center';
  if(spread){g.font='700 118px "Noto Serif TC","Songti TC","PMingLiU",serif';[...text].forEach((ch,i)=>g.fillText(ch,64+(c.width-128)*i/(text.length-1),68));}else{g.font='700 104px Georgia,serif';g.fillText(text,c.width/2,68,c.width-8);}
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;const geo=new THREE.BufferGeometry(),a=V(x[1],y,h[0]),b=V(x[0],y,h[0]),d=V(x[0],y,h[1]),e=V(x[1],y,h[1]);
  geo.setAttribute('position',new THREE.Float32BufferAttribute([a,b,d,e].flat(),3));geo.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals();
  const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map,alphaTest:.4,roughness:.5,metalness:.15,side:THREE.DoubleSide,emissive:0x6a4e16}));m.name='huanyu-facade-lettering';group.add(m);};
 sign(FACADE.letters,true);sign(FACADE.english,false);
}
