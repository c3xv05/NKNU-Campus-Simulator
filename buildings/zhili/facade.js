// Zhili outside details from the user's three street photos (2026-12-24): concrete columns and floor bands, box window frames, the 7F–8F
// screens under flared eaves, the 致理大樓 eave, the KNOWLEDGE BUILDING balcony, the 3F square panel and the glazed 乙梯 bay.
// Positions come from the floor plans (windows, columns, balconies); depths and heights are read off the photos (model approximations).
// Visual only: everything stays outside the outer walls, nothing blocks walking. Drawing frame: x along S05, +y towards S05.
const H=3.6,ROOF=28.8;
const S={n:[0,1],face:66.66,at:(u,o)=>[u,66.66+o]},E={n:[1,0],face:64.46,at:(u,o)=>[64.46+o,u]};
export const SCREENS=[{side:S,cols:[21.15,23.9,26.4,28.9,31.4,33.85,36.4],flare:[2,1.9]},{side:S,cols:[44.35,46.75,48.9,51.1,53.4,56.05,58.45],flare:[1.9,2],finial:1},{side:E,cols:[30.75,33,35.5,38,40.45,42.95,45.6],flare:[2,2]}];
const SOUTH_COLUMNS=[21.5,26.45,53.6],BALCONY_COLUMNS=[31.45,33.9,36.35,44.45,46.7,48.9],EAST_COLUMNS=[30.75,35.5,40.45,45.5];
/** Windows of 3F–8F that get a concrete box frame: every drawn outside window at normal sill height, except behind the screens and beside 乙梯. */
export function framedWindows(data){
 const list=[];
 for(const fl of data.floors){const no=+fl.label[0];if(!(no>=3)||fl.label==='B1')continue;
  for(const w of fl.windows||[]){if(w.inner||w.sill>1.2||w.sill<.5)continue;const ax=Math.abs(w.normal[1])>.9?0:Math.abs(w.normal[0])>.9?1:-1;if(ax<0)continue;
   const a=Math.min(w.a[ax],w.b[ax]),b=Math.max(w.a[ax],w.b[ax]),c=w.a[1-ax],mid=(a+b)/2,s=w.normal[1-ax]>0?1:-1;
   if(ax===0&&c>66){if(no>=7&&mid>21)continue;}
   if(ax===1&&c>64&&c<64.7){if(mid>51||(no===3&&mid>46)||(no>=7&&mid<45.6))continue;}
   list.push({ax,s,c,a,b,y0:fl.level+w.sill,y1:fl.level+w.head,floor:no});}}
 return list;
}
export function addZhiliFacade(THREE,group,data,f,base,brick){
 const parts={concrete:[],brick:[],pane:[],dark:[],white:[],line:[],tall:[],cream:[]};
 const tri=(k,a,b,c)=>parts[k].push(...a,...b,...c),W=(x,y,h)=>{const[wx,wz]=f.toWorld(x,y);return[wx,base+h,wz];},quad=(k,a,b,c,d)=>{tri(k,a,b,c);tri(k,a,c,d);};
 // A solid from two rings of equal length (bottom, top); drawing x→y→up is left-handed in the world, so rings are given clockwise-up.
 const loft=(k,lo,hi)=>{const n=lo.length;for(let i=0;i<n;i++){const j=(i+1)%n;quad(k,W(...lo[i]),W(...hi[i]),W(...hi[j]),W(...lo[j]));}
  for(let i=1;i<n-1;i++){tri(k,W(...lo[0]),W(...lo[i]),W(...lo[i+1]));tri(k,W(...hi[0]),W(...hi[i+1]),W(...hi[i]));}};
 const box=(k,x0,y0,x1,y1,h0,h1)=>{const r=h=>[[x0,y0,h],[x1,y0,h],[x1,y1,h],[x0,y1,h]];loft(k,r(h0),r(h1));};
 // Box on a facade: u along it, o outwards from the wall face.
 const on=(sd,k,u0,u1,o0,o1,h0,h1)=>{const p=sd.at(u0,o0),q=sd.at(u1,o1);box(k,Math.min(p[0],q[0]),Math.min(p[1],q[1]),Math.max(p[0],q[0]),Math.max(p[1],q[1]),h0,h1);};
 // Flared eave: a thin shell leaning outwards on the street side and at both ends, with a pale rim and an open back.
 const eave=(sd,u0,u1,o0,o1,h0,h1,fl,back)=>{const P=(u,o,h)=>[...sd.at(u,o),h],flip=sd===E,sk=(a,b,c,d)=>flip?quad('concrete',W(...d),W(...c),W(...b),W(...a)):quad('concrete',W(...a),W(...b),W(...c),W(...d)),t=.22;
  const ring=(k,h,inset=0)=>[P(u0-fl[0]*k+inset,back,h),P(u0-fl[0]*k+inset,o0+(o1-o0)*k-inset,h),P(u1+fl[1]*k-inset,o0+(o1-o0)*k-inset,h),P(u1+fl[1]*k-inset,back,h)];
  const steps=[[0,h0],[.42,h0+(h1-h0)*.34],[1,h1-.3],[1,h1]];   // slightly hollow curve, as in the photos
  for(let i=0;i<3;i++){const a=ring(...steps[i]),b=ring(...steps[i+1]);for(let j=0;j<3;j++)sk(a[j],a[j+1],b[j+1],b[j]);}
  const top=ring(1,h1),inn=ring(1,h1,t),low=ring(0,h0+.5,t);for(let j=0;j<3;j++){sk(top[j],top[j+1],inn[j+1],inn[j]);sk(inn[j],inn[j+1],low[j+1],low[j]);}
  const lo=ring(0,h0);sk(lo[3],lo[2],lo[1],lo[0]);
  for(const j of[0,3]){const c=steps.map(([k,h])=>ring(k,h)[j]);const e=[inn[j],low[j]];for(const q of j?[[c[0],c[1],e[1]],[c[1],c[2],e[1]],[c[2],e[0],e[1]],[c[2],c[3],e[0]]]:[[c[1],c[0],e[1]],[c[2],c[1],e[1]],[e[0],c[2],e[1]],[c[3],c[2],e[0]]]){const v=q.map(p=>W(...p));flip?tri('concrete',v[2],v[1],v[0]):tri('concrete',...v);}}};
 const bracket=(sd,u,o,h)=>on(sd,'concrete',u-.27,u+.27,0,o,h-.34,h+.3);

 // Window frames: a 0.3 m concrete ring standing 0.42 m proud.
 for(const w of framedWindows(data)){const m=w.b-w.a<1?.18:.3,o0=w.c+w.s*.03,o1=w.c+w.s*.44,lo=Math.min(o0,o1),hi=Math.max(o0,o1),bar=(a,b,h0,h1)=>w.ax===0?box('concrete',a,lo,b,hi,h0,h1):box('concrete',lo,a,hi,b,h0,h1);
  bar(w.a-m,w.b+m,w.y0-m,w.y0);bar(w.a-m,w.b+m,w.y1,w.y1+m);bar(w.a-m,w.a,w.y0,w.y1);bar(w.b,w.b+m,w.y0,w.y1);}
 // Dark tinted panes over every drawn outside window, one-sided: they show from outdoors only, the view out stays clear.
 for(const fl of data.floors){if(fl.label==='B1')continue;for(const w of fl.windows||[]){if(w.inner||w.sill>2||w.head-w.sill>2.5)continue;const [nx,ny]=w.normal;if(Math.abs(nx)>.05&&Math.abs(ny)>.05)continue;
  const y=fl.level,o=.075,a=[w.a[0]+Math.sign(Math.round(nx))*o,w.a[1]+Math.sign(Math.round(ny))*o],b=[w.b[0]+Math.sign(Math.round(nx))*o,w.b[1]+Math.sign(Math.round(ny))*o];
  const right=(b[0]-a[0])*ny-(b[1]-a[1])*nx>0,[p,q]=right?[a,b]:[b,a];quad('pane',W(...p,y+w.sill),W(...q,y+w.sill),W(...q,y+w.head),W(...p,y+w.head));}}

 // Main facade: columns, floor bands, corner pier.
 for(const u of SOUTH_COLUMNS)on(S,'concrete',u-.28,u+.28,-.04,.26,2*H,6*H);
 for(const [i,u] of BALCONY_COLUMNS.entries()){on(S,'concrete',u-.26,u+.26,-.2,.42,2*H,3.9*H);if([0,2,3,5].includes(i))on(S,'concrete',u-.26,u+.26,-.04,.26,3.9*H,6*H);}
 for(const[u0,u1]of[[17.1,31.4],[48.9,58.5]])for(let n=2;n<=6;n++)on(S,'concrete',u0,u1,-.04,.14,n*H-.5,n*H+.12);
 on(S,'concrete',17.1,21,-.04,.14,7*H-.5,7*H+.12);on(S,'concrete',31.4,48.9,-.04,.3,2*H-.62,2*H+.12);on(S,'concrete',31.4,48.9,-.04,.2,3*H-.5,3*H+.12);on(S,'concrete',36.4,44.4,-.04,.2,5*H-.5,5*H+1.1);on(S,'concrete',36.4,44.4,-.04,.2,6*H-.75,6*H);
 on(S,'brick',16.45,17.1,-.04,.2,2*H-.6,ROOF+.9);box('concrete',58.2,66.5,59.28,66.98,-2.4,6*H);
 // West face at the corner (photo 1): floor bands across the brick.
 for(let n=2;n<=7;n++)box('concrete',16.3,46.6,16.5,66.2,n*H-.5,n*H+.12);
 // 3F skirts: brackets under the drawn flower beds.
 for(const u of[21.5,26.45,31,49.2,53.6,58.1])bracket(S,u,.75,2*H-.35);
 // 7F–8F screens and their eaves.
 for(const sc of SCREENS){const sd=sc.side,c=sc.cols,u0=c[0]-.24,u1=c.at(-1)+.24;
  for(const u of c){on(sd,'concrete',u-.2,u+.2,-.02,.95,6*H-.3,ROOF);bracket(sd,u,1.15,6*H-.25);bracket(sd,u,1.4,ROOF-.15);}
  for(const[h0,h1,o]of[[6*H-.45,6*H+.2,.8],[6*H+.95,6*H+1.12,.85],[7*H-.3,7*H+.12,.85],[7*H+.95,7*H+1.12,.85],[ROOF-1.05,ROOF+.04,.94]])on(sd,'concrete',u0,u1,h0>6*H+.5&&h1-h0<.3?.5:-.02,o,h0,h1);
  eave(sd,u0,u1,.95,3.3,ROOF+.02,ROOF+2.5,sc.flare,-2.1);
  if(sc.finial){const[x,y]=sd.at(u1+sc.flare[1]-.2,3.1);box('concrete',x-.09,y-.09,x+.09,y+.09,ROOF+2.5,ROOF+3.1);box('concrete',x-.2,y-.2,x+.2,y+.2,ROOF+3.1,ROOF+3.3);}}
 // Two tall windows in the gap between the screens.
 for(const w of data.floors.find(fl=>fl.label==='7F').windows.filter(w=>w.a[1]>66&&w.normal[1]>.9&&Math.min(w.a[0],w.b[0])>37.5&&Math.max(w.a[0],w.b[0])<43.5)){const a=Math.min(w.a[0],w.b[0]),b=Math.max(w.a[0],w.b[0]),y0=6*H+.9,y1=7*H+2.4,m=.24;
  on(S,'concrete',a-m,b+m,0,.4,y0-m,y0);on(S,'concrete',a-m,b+m,0,.4,y1,y1+m);on(S,'concrete',a-m,a,0,.4,y0,y1);on(S,'concrete',b,b+m,0,.4,y0,y1);
  on(S,'dark',a,b,.02,.06,6*H+2.4,7*H+.9);on(S,'dark',(a+b)/2-.03,(a+b)/2+.03,.02,.14,y0,y1);for(let h=y0+.8;h<y1-.2;h+=.8)on(S,'dark',a,b,.02,.14,h-.025,h+.025);
  quad('tall',W(a,66.78,y0),W(b,66.78,y0),W(b,66.78,y1),W(a,66.78,y1));}
 // 致理大樓 eave over the 4F balcony.
 eave(S,31.1,49.2,.42,2.9,3.88*H,4.75*H,[2.1,2.1],-.05);for(const u of BALCONY_COLUMNS)bracket(S,u,.95,3.88*H-.02);
 // 4F balustrade: rounded concrete rail and short posts in front of the drawn parapet.
 const tube=(u0,u1,o,h,r)=>{const c=[],n=8;for(let i=0;i<n;i++){const t=-i/n*Math.PI*2;c.push([o+Math.cos(t)*r,h+Math.sin(t)*r]);}for(let i=0;i<n;i++){const a=c[i],b=c[(i+1)%n];quad('concrete',W(u0,66.66+a[0],a[1]),W(u0,66.66+b[0],b[1]),W(u1,66.66+b[0],b[1]),W(u1,66.66+a[0],a[1]));}};
 for(let i=0;i<BALCONY_COLUMNS.length-1;i++){const a=BALCONY_COLUMNS[i]+.26,b=BALCONY_COLUMNS[i+1]-.26,n=Math.max(2,Math.round((b-a)/1.1));tube(a,b,.1,3*H+1.12,.17);for(let k=0;k<=n;k++){const u=a+.1+(b-a-.2)*k/n;on(S,'concrete',u-.09,u+.09,0,.14,3*H+.1,3*H+1);}}
 // 3F: the square panel of nested squares, bar grilles beside it, brick quarter arches in the outer bays.
 for(let i=0;i<6;i++){const q=.36*i,lo=2*H+.12+q*.78,hi=2*H+3.02-q*.78;on(S,'concrete',38.25+q,42.55-q,i?.38+i*.03:-.02,.41+i*.03,lo,hi);
  if(i){const o0=.4+i*.03,o1=.425+i*.03,t=.035,a=38.25+q,b=42.55-q;on(S,'line',a,b,o0,o1,lo,lo+t);on(S,'line',a,b,o0,o1,hi-t,hi);on(S,'line',a,a+t,o0,o1,lo,hi);on(S,'line',b-t,b,o0,o1,lo,hi);}}
 for(const[a,b]of[[36.6,38.2],[42.6,44.2]]){for(let u=a+.08;u<b;u+=.16)on(S,'white',u-.02,u+.02,.06,.1,2*H+1.1,2*H+3.05);for(const h of[1.5,2.1,2.7])on(S,'white',a,b,.05,.11,2*H+h,2*H+h+.04);}
 for(const[from,to]of[[31.7,36.05],[48.65,44.75]]){const N=14,pt=(i,r=0)=>{const t=i/N*Math.PI/2;return[from+(to-from)*(1-.0)*Math.sin(t)*(1+r/4.3),2*H+.12+(2.25+r)*Math.cos(t)];},s=Math.sign(to-from);
  for(let i=0;i<N;i++){const a=pt(i),b=pt(i+1),A=pt(i,.16),B=pt(i+1,.16),pr=(k,p,q,h0,o)=>{const L=[[p[0],66.6,h0?p[1]:2*H+.1],[q[0],66.6,h0?q[1]:2*H+.1],[q[0],66.66+o,h0?q[1]:2*H+.1],[p[0],66.66+o,h0?p[1]:2*H+.1]],T=[[p[0],66.6,k==='brick'?p[1]:A[1]],[q[0],66.6,k==='brick'?q[1]:B[1]],[q[0],66.66+o,k==='brick'?q[1]:B[1]],[p[0],66.66+o,k==='brick'?p[1]:A[1]]];s>0?loft(k,L,T):loft(k,[L[1],L[0],L[3],L[2]],[T[1],T[0],T[3],T[2]]);};
   pr('brick',a,b,0,.08);pr('concrete',a,b,1,.16);}}
 // KNOWLEDGE BUILDING balcony (2F): concrete front, seven openings under a rounded beam.
 {const x0=36.05,x1=44.75,y0=66.7,y1=70.86,lo=H-.35,mid=H+1.12,top=H+2.25;
  box('concrete',x0,y1-.2,x1,y1,lo,mid);box('concrete',x0,y0,x0+.2,y1-.2,lo,mid);box('concrete',x1-.2,y0,x1,y1-.2,lo,mid);
  box('concrete',x0,y1-.42,x1,y1,top,top+.36);box('concrete',x0,y0,x0+.42,y1-.42,top,top+.36);box('concrete',x1-.42,y0,x1,y1-.42,top,top+.36);
  for(let i=0;i<=7;i++){const u=x0+.17+(x1-x0-.34)*i/7;box('concrete',u-.17,y1-.34,u+.17,y1,mid,top);}
  for(const x of[x0,x1-.3])for(const y of[y0+.05,(y0+y1)/2])box('concrete',x,y,x+.3,y+.3,mid,top);
  for(const h of[.35,.62,.89])box('dark',x0+.2,y1-.2,x1-.2,y1-.16,mid+h-.02,mid+h+.02);}
 // End wall beside 乙梯 (photo 3): concrete bands over the ribbon windows, brick corner fin rising above the roof.
 for(let n=0;n<7;n++){const y=n*H,h0=y+2.52,h1=y+3.22,g=n===0,fx=g?59.15:58.6,sy=g?64.46:64.45,ex=g?64.96:64.89,ya=g?58.95:58.95;
  box('concrete',fx,64.4,64.3,sy+.1,h0,h1);box('concrete',fx,64.5,fx+.14,66.5,h0,h1);box('concrete',ex-.06,ya,ex+.1,63.75,h0,h1);}
 {const x0=64.66,x1=65,ring=(a,b)=>[[x0,58.8,a],[x1,58.8,a],[x1,64.6,b],[x0,64.6,b]];loft('brick',ring(ROOF,ROOF),ring(ROOF+2.1,ROOF+3.1));box('brick',61.6,54.86,65.6,58.8,ROOF,ROOF+2.1);box('concrete',61.5,54.76,65.7,58.9,ROOF+2.1,ROOF+2.22);}
 // East face: columns, bands, and the thin curved coping where the framed field ends.
 for(const u of EAST_COLUMNS)on(E,'concrete',u-.26,u+.26,-.04,.24,2*H,6*H);
 for(let n=2;n<=6;n++)on(E,'concrete',30.6,n<4?45.4:49.6,-.04,.13,n*H-.5,n*H+.12);on(E,'concrete',45.8,49.6,-.04,.13,7*H-.5,7*H+.12);on(E,'concrete',49.6,49.95,-.04,.2,4*H+.5,ROOF+.1);
 {const P=t=>t<.5?[49.77-3*(1-Math.cos(t*Math.PI)),4*H+.5-2.9*Math.sin(t*Math.PI)]:[46.77-3*Math.sin((t-.5)*Math.PI),4*H-2.4-2.7*(1-Math.cos((t-.5)*Math.PI))],N=18;
  for(let i=0;i<N;i++){const a=P(i/N),b=P((i+1)/N),l=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])/l*.09,ny=(b[0]-a[0])/l*.09,r=o=>[[64.46+o,a[0]-nx,a[1]-ny],[64.46+o,a[0]+nx,a[1]+ny],[64.46+o,b[0]+nx,b[1]+ny],[64.46+o,b[0]-nx,b[1]-ny]];loft('concrete',r(-.04),r(.16));}}
 // 乙梯 bay: one continuous teal glass strip with dark mullions (one-sided, clear from the stairs) under a concrete cap.
 {const pts=[[65.72,55.55],[67.12,56.8],[65.72,58.05]],y0=.12,y1=ROOF-.9;
  for(let i=0;i<2;i++){const a=pts[i],b=pts[i+1],l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=[(b[1]-a[1])/l*.05,-(b[0]-a[0])/l*.05],A=[a[0]+n[0],a[1]+n[1]],B=[b[0]+n[0],b[1]+n[1]];quad('tall',W(...B,y0),W(...A,y0),W(...A,y1),W(...B,y1));
   const strip=(p,q,h0,h1)=>loft('dark',[[...p,h0],[p[0]+n[0]*1.6,p[1]+n[1]*1.6,h0],[q[0]+n[0]*1.6,q[1]+n[1]*1.6,h0],[...q,h0]],[[...p,h1],[p[0]+n[0]*1.6,p[1]+n[1]*1.6,h1],[q[0]+n[0]*1.6,q[1]+n[1]*1.6,h1],[...q,h1]]);
   for(let h=y0;h<=y1;h+=1.2)strip(A,B,h-.035,h+.035);for(const t of[.02,.5,.98]){const m=v=>[A[0]+(B[0]-A[0])*v,A[1]+(B[1]-A[1])*v];strip(m(t-.02),m(t+.02),y0,y1);}}
  const cap=(e,h0,h1)=>loft('concrete',[[65.6,55.4-e,h0],[67.2+e,56.8,h0],[65.6,58.2+e,h0]],[[65.6,55.4-e,h1],[67.2+e,56.8,h1],[65.6,58.2+e,h1]]);cap(.12,y1,y1+.3);cap(.12,-.25,.1);}

 // Materials and meshes: one mesh per material.
 const tex=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,256,256);let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<70;i++){g.fillStyle=`rgba(70,72,66,${rnd()*.025})`;const w=8+rnd()*60;g.fillRect(rnd()*256,rnd()*256,w,10+rnd()*90);}for(let i=0;i<2600;i++){g.fillStyle=`rgba(50,50,45,${rnd()*.12})`;g.fillRect(rnd()*256,rnd()*256,1.5,1.5);}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;})();
 // --- 挑空 beside the main steps (street photo 1): concrete ring beams at 2F, two brick piers, the cream soffit with cross beams under 3F.
 // The corner pier itself is zhili-2f-corner-column. The plaza railing runs along the north side (facilities/plaza-upper).
 box('concrete',16.4,58.1,16.94,66,2.95,3.72);box('concrete',17.1,66.14,21.3,66.7,2.95,3.72);box('concrete',16.4,57.76,21.3,58.3,2.95,3.585);box('concrete',20.96,58.2,21.342,66.1,2.95,3.63);
 box('brick',21.02,65.86,21.66,66.74,-4,2.96);box('brick',21.02,65.86,21.36,66.67,3.6,6.93);
 box('brick',21.66,66.45,26.3,66.72,3.3,3.63);   // brick lip over the recess behind the second pier: hides the bare slab edge
 box('cream',16.56,46.56,21.36,66.5,6.88,6.94);
 for(const[y0,y1]of[[46.56,46.95],[50.6,50.95],[55.15,55.55],[57.85,58.25],[62.2,62.55],[66.1,66.56]])box('cream',16.56,y0,21.36,y1,6.45,6.9);
 box('cream',16.56,46.56,16.95,66.56,6.46,6.9);

 const glow=(m,s)=>{m.userData.nightGlow=true;m.userData.glowStrength=s;return m;},mats={cream:glow(new THREE.MeshStandardMaterial({color:0xc9bfb0,roughness:1,emissive:0xc2ac8c,emissiveIntensity:.6}),-.54),concrete:glow(new THREE.MeshStandardMaterial({color:0xb9b6b8,map:tex,roughness:.95,emissive:0xbfae98,emissiveIntensity:.13}),-.12)/* a little fill light by day that fades out at night */,brick,white:new THREE.MeshStandardMaterial({color:0xe2e1ea,roughness:.7}),line:new THREE.MeshStandardMaterial({color:0x6f6a5e,roughness:1}),dark:new THREE.MeshStandardMaterial({color:0x2b3336,roughness:.7}),
  pane:glow(new THREE.MeshStandardMaterial({color:0x34454a,transparent:true,opacity:.72,roughness:.35,emissiveIntensity:0,depthWrite:false}),.5),tall:glow(new THREE.MeshStandardMaterial({color:0x2f7478,transparent:true,opacity:.76,roughness:.25,emissiveIntensity:0,depthWrite:false}),.35)};
 for(const[k,pos]of Object.entries(parts)){if(!pos.length)continue;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
  if(k==='concrete'){const uv=[],n=g.attributes.normal;for(let i=0;i<pos.length/3;i++){const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2],d=f.toDrawing(x,z);uv.push(Math.abs(n.getY(i))>.7?d[0]/3:(d[0]+d[1])/3,Math.abs(n.getY(i))>.7?d[1]/3:y/3);}g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));}
  mats.cream.userData.dayFill=true;const m=new THREE.Mesh(g,mats[k]);m.name='zhili-facade-'+k;m.castShadow=k==='concrete';m.receiveShadow=k!=='pane'&&k!=='tall';if(k==='pane'||k==='tall')m.renderOrder=1;group.add(m);}

 for(const n of['zhili-3f-planters','zhili-3f-planter-rims']){const m=group.getObjectByName(n);if(m)m.material=mats.concrete;}{const m=group.getObjectByName('zhili-3f-planter-beds');if(m)m.position.y-=.14;}   // the skirt round 3F is concrete too

 // Letters: four free-standing characters on the eave, and the gilded name on the balcony.
 const angle=(()=>{const a=f.toWorld(0,0),b=f.toWorld(1,0);return Math.atan2(-(b[1]-a[1]),b[0]-a[0]);})();
 const letters=(text,x,y,h,w,hh,font,fill,edge)=>{const c=document.createElement('canvas');c.height=128;c.width=Math.round(128*w/hh);const g=c.getContext('2d');g.font=font;g.textAlign='center';g.textBaseline='middle';g.fillStyle=edge;g.fillText(text,c.width/2+3,69,c.width-8);g.fillStyle=fill;g.fillText(text,c.width/2,65,c.width-8);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;const m=new THREE.Mesh(new THREE.PlaneGeometry(w,hh),new THREE.MeshBasicMaterial({map:t,transparent:true,alphaTest:.35,side:THREE.DoubleSide}));const p=W(x,y,h);m.position.set(...p);m.rotation.y=angle;m.name='zhili-facade-sign';group.add(m);};
 [...'致理大樓'].forEach((ch,i)=>letters(ch,37.05+i*2.25,69.62,4.75*H+.7,1.9,1.9,'bold 112px "BiauKai","DFKai-SB","Kaiti TC",serif','#f4f1e4','#8a867a'));
 letters('KNOWLEDGE BUILDING',40.4,70.89,H+.42,6.2,.62,'bold 84px "Trebuchet MS",Arial,sans-serif','#d9bd78','#6d5a2e');
}
