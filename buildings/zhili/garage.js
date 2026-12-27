// Zhili B1 car park: painted walls, column guards, beams, pipes, wheel stops and stall numbers.
// The user asked for an ordinary underground car park (2026-12-22, no site photos): everything here is a model
// approximation. It is visual only, follows the reviewed garage outline, and stays between the B1 floor and the
// underside of the 1F slab. Colours are unlit and even.
// Light well (user 2026-12-22: the ceiling hid it): here the 1F slab is open up to the upper-plaza skylight. Inner faces of
// the 1F walls around it, drawing metres [x0, y0, x1, y1]. Ceiling, beams, pipes and lamps stay out of it.
export const LIGHT_WELL=[33.4,40.76,44.4,46.11];
export const inLightWell=(x,z,m=0)=>x>LIGHT_WELL[0]-m&&x<LIGHT_WELL[2]+m&&z>LIGHT_WELL[1]-m&&z<LIGHT_WELL[3]+m;
const CELL=.1,BEAM_DROP=.42,PIPE_DROP=.56;
export function addGarageDetails(THREE,parent,{floor,y,height,frame,floorMesh}){
 const xs=floor.outline.map(p=>p[0]),ys=floor.outline.map(p=>p[1]),X0=Math.min(...xs)-1,Y0=Math.min(...ys)-1,W=Math.max(...xs)+1-X0,D=Math.max(...ys)+1-Y0;
 // --- raster of the open garage floor (drawing metres)
 const nx=Math.ceil(W/CELL),ny=Math.ceil(D/CELL),open=new Uint8Array(nx*ny);
 const tris=floor.garageTriangles.map(t=>t.map(p=>frame.toDrawing(p[0],p[1])));
 for(const [a,b,c] of tris){const s=(p,q,x,z)=>(q[0]-p[0])*(z-p[1])-(q[1]-p[1])*(x-p[0]);
  for(let j=Math.max(0,Math.floor((Math.min(a[1],b[1],c[1])-Y0)/CELL));j<=(Math.max(a[1],b[1],c[1])-Y0)/CELL;j++)for(let i=Math.max(0,Math.floor((Math.min(a[0],b[0],c[0])-X0)/CELL));i<=(Math.max(a[0],b[0],c[0])-X0)/CELL;i++){
   const x=X0+(i+.5)*CELL,z=Y0+(j+.5)*CELL,u=s(a,b,x,z),v=s(b,c,x,z),w=s(c,a,x,z);if((u>=-1e-6&&v>=-1e-6&&w>=-1e-6)||(u<=1e-6&&v<=1e-6&&w<=1e-6))open[j*nx+i]=1;}}
 for(const r of floor.walls)for(let j=Math.max(0,Math.ceil((r[1]-Y0)/CELL-.5));j<(r[3]-Y0)/CELL-.5;j++)for(let i=Math.max(0,Math.ceil((r[0]-X0)/CELL-.5));i<(r[2]-X0)/CELL-.5;i++)open[j*nx+i]=0;
 const at=(x,z)=>{const i=Math.floor((x-X0)/CELL),j=Math.floor((z-Y0)/CELL);return i>=0&&j>=0&&i<nx&&j<ny&&open[j*nx+i]===1;};
 // Even light (user 2026-12-22: the baked tube light looked too real next to the other scenes): only the face direction shades a part.
 const [wellX0,wellY0,wellX1,wellY1]=LIGHT_WELL,lamps=floor.garageLights.filter(p=>!inLightWell(p[0],p[1],.3)),light=()=>1;
 const group=new THREE.Group();group.name='zhili-garage-details';parent.add(group);
 const canvasTex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;};
 let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;   // own sequence: never disturbs Math.random users
 // --- floor: worn sealed concrete 
 const concrete=canvasTex(512,512,(g,n)=>{g.fillStyle='#a3a59f';g.fillRect(0,0,n,n);
  for(let k=0;k<24;k++){const x=rnd()*n,z=rnd()*n,r=30+rnd()*80,c=rnd()<.5?'70,72,70':'205,205,198';for(const ox of[-n,0,n])for(const oz of[-n,0,n]){const q=g.createRadialGradient(x+ox,z+oz,0,x+ox,z+oz,r);q.addColorStop(0,`rgba(${c},.10)`);q.addColorStop(1,`rgba(${c},0)`);g.fillStyle=q;g.fillRect(x+ox-r,z+oz-r,2*r,2*r);}}
  for(let k=0;k<9000;k++){const v=rnd()<.5?60:215;g.fillStyle=`rgba(${v},${v},${v-4},${rnd()*.10})`;g.fillRect(rnd()*n,rnd()*n,1.6,1.6);}
  g.fillStyle='rgba(60,62,60,.35)';g.fillRect(0,0,n,1.5);g.fillRect(0,0,1.5,n);});
 concrete.wrapS=concrete.wrapT=THREE.RepeatWrapping;
 if(floorMesh){floorMesh.material=new THREE.MeshBasicMaterial({map:concrete});floorMesh.receiveShadow=false;}
 // --- ceiling: painted underside of the slab, seen from below only; the ramp mouth stays open
 {const pos=[],h=y+height-.07;   /* below the plaza foundation, which hangs 5 cm under the slab */const half=(P,ax,lim,sg)=>{const out=[];P.forEach((p,i)=>{const q=P[(i+1)%P.length],a=(p[ax]-lim)*sg<=0,b=(q[ax]-lim)*sg<=0;if(a)out.push(p);if(a!==b){const u=(lim-p[ax])/(q[ax]-p[ax]);out.push([p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u]);}});return out;};
  const [wx0,wy0,wx1,wy1]=LIGHT_WELL;
  for(const t of tris){const c=half(t,1,57.2,1),band=half(half(c,1,wy0,-1),1,wy1,1);for(const cut of [half(c,1,wy0,1),half(c,1,wy1,-1),half(band,0,wx0,1),half(band,0,wx1,-1)])
   for(let j=1;j+1<cut.length;j++){const w=[cut[0],cut[j],cut[j+1]].map(p=>frame.toWorld(...p)),down=(w[1][0]-w[0][0])*(w[2][1]-w[0][1])-(w[1][1]-w[0][1])*(w[2][0]-w[0][0])>0;for(const i of down?[0,1,2]:[0,2,1])pos.push(w[i][0],h,w[i][1]);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xcfcec7}));m.name='zhili-garage-ceiling';group.add(m);}
 // --- vertex-coloured solids
 const sink=()=>({pos:[],col:[],uv:[]}),solid=sink(),skin=sink(),guard=sink(),num=sink(),tmp=new THREE.Color();
 const quad=(o,p,shade,uv,c=[1,1,1])=>{for(const i of[0,1,2,0,2,3]){const [wx,wz]=frame.toWorld(p[i][0],p[i][1]);o.pos.push(wx,p[i][2],wz);const s=typeof shade==='number'?shade:shade[i];o.col.push(c[0]*s,c[1]*s,c[2]*s);if(uv)o.uv.push(...uv[i]);}};
 const rgb=h=>{tmp.set(h);return[tmp.r,tmp.g,tmp.b];};
 const box=(r,a,b,hex,k=1)=>{const c=rgb(hex),[x0,z0,x1,z1]=r,L=light((x0+x1)/2,(z0+z1)/2)*k;
  quad(solid,[[x0,z0,a],[x1,z0,a],[x1,z1,a],[x0,z1,a]],L*.62,null,c);quad(solid,[[x0,z0,b],[x1,z0,b],[x1,z1,b],[x0,z1,b]],L*1.05,null,c);
  for(const [p,q,s] of [[[x0,z0],[x1,z0],.84],[[x0,z1],[x1,z1],.84],[[x0,z0],[x0,z1],.74],[[x1,z0],[x1,z1],.74]])quad(solid,[[...p,a],[...q,a],[...q,b],[...p,b]],L*s,null,c);};
 // B05's top seat rows run out over the car park: beams and pipes stop at that box, its lamps hang below it
 const underRake=(x,z)=>Boolean(floor.soffit)&&x>floor.soffit[0]-.1&&x<floor.soffit[2]+.1&&z>floor.soffit[1]-.1&&z<floor.soffit[3]+.1;
 // continuous stretches of a line (axis 0 = along x) that stay over the open garage
 const runs=(axis,c,from,to,half,min)=>{const out=[];let s=null;for(let t=from;t<=to+.01;t+=.2){const ok=t<=to&&[-half,half].every(o=>axis?at(c+o,t)&&!inLightWell(c+o,t,.16):at(t,c+o)&&!inLightWell(t,c+o,.16))&&(axis?t:c)<56.8&&!(axis?underRake(c,t):underRake(t,c));if(ok&&s===null)s=t;if(!ok&&s!==null){if(t-.2-s>=min)out.push([s-.1,t-.1]);s=null;}}return out;};
 const top=y+height,soffit=floor.soffit;
 const beamX=[8.6,13.4,23,32.6,42.2,51.8],beamY=[5.6,15.2,24.9,34.4,44.1,53.7];   // midway between the tube rows
 for(const c of beamX)for(const [a,b] of runs(0,c,X0,X0+W,.16,2.4))for(let s=a;s<b-.01;s+=2.4)box([s,c-.17,Math.min(b,s+2.4),c+.17],top-BEAM_DROP,top-.005,'#b4b3ac');
 for(const c of beamY)for(const [a,b] of runs(1,c,Y0,Y0+D,.16,2.4))for(let s=a;s<b-.01;s+=2.4)box([c-.14,s,c+.14,Math.min(b,s+2.4)],top-BEAM_DROP+.09,top-.005,'#b4b3ac');
 for(const e of [[wellX0-.16,wellY0-.16,wellX1+.16,wellY0],[wellX0-.16,wellY1,wellX1+.16,wellY1+.16],[wellX0-.16,wellY0,wellX0,wellY1],[wellX1,wellY0,wellX1+.16,wellY1]])box(e,top-BEAM_DROP+.09,top-.005,'#b4b3ac');   // edge beams of the light well
 for(const p of lamps){const h=soffit&&underRake(p[0],p[1])?y+soffit[4]:top-.071;box([p[0]-.66,p[1]-.11,p[0]+.66,p[1]+.11],h-.024,h,'#d8d8d2',1);}
 // --- services: red sprinkler main with drops, grey conduits, a galvanised duct and a cable tray
 const pipe=(axis,c,a,b,h,r,hex)=>{const col=rgb(hex),N=8;for(let s=a;s<b-.01;s+=2.4){const e=Math.min(b,s+2.4),L=axis?light(c,(s+e)/2):light((s+e)/2,c);for(let i=0;i<N;i++){const p=i/N*2*Math.PI,q=(i+1)/N*2*Math.PI,P=(t,g)=>axis?[c+r*Math.cos(g),t,h+r*Math.sin(g)]:[t,c+r*Math.cos(g),h+r*Math.sin(g)];quad(solid,[P(s,p),P(e,p),P(e,q),P(s,q)],L*(.86+.3*Math.sin((p+q)/2)),null,col);}}};
 const line=(axis,c,o,r,hex,hangers=true)=>{for(const [a,b] of runs(axis,c,axis?Y0:X0,axis?Y0+D:X0+W,.18,4)){pipe(axis,c,a,b,top-o,r,hex);if(hangers)for(let s=a+.8;s<b;s+=2.8)box(axis?[c-.012,s-.012,c+.012,s+.012]:[s-.012,c-.012,s+.012,c+.012],top-o,top-.01,'#8b8f8e');}};
 for(const c of [30.3,45.0])line(1,c,PIPE_DROP,.055,'#a8463c');
 for(const c of [29.95,45.35])line(1,c,PIPE_DROP-.02,.028,'#9aa09e',false);
 line(0,47.1,PIPE_DROP,.055,'#a8463c');line(0,47.45,PIPE_DROP,.04,'#9aa09e',false);
 for(const [axis,c] of [[1,30.3],[1,45.0],[0,47.1]])for(const [a,b] of runs(axis,c,axis?Y0:X0,axis?Y0+D:X0+W,.18,4))for(let s=a+1.4;s<b-.3;s+=3){const p=axis?[c,s]:[s,c];box([p[0]-.014,p[1]-.014,p[0]+.014,p[1]+.014],top-PIPE_DROP-.13,top-PIPE_DROP,'#a8463c');box([p[0]-.035,p[1]-.035,p[0]+.035,p[1]+.035],top-PIPE_DROP-.145,top-PIPE_DROP-.13,'#c9c6b8');}
 for(const [a,b] of runs(1,46.4,Y0,Y0+D,.36,4))for(let s=a+.2;s<b-.3;s+=1.2){const e=Math.min(b-.2,s+1.2);box([46.1,s,46.7,e-.02],top-.80,top-.46,'#a9afae');box([46.08,e-.03,46.72,e],top-.82,top-.44,'#8f9695');}
 for(const [a,b] of runs(0,12.1,X0,X0+W,.2,4)){box([a,12.0,b,12.03],top-.62,top-.54,'#8b8f8e');box([a,12.27,b,12.3],top-.62,top-.54,'#8b8f8e');box([a,12.0,b,12.3],top-.62,top-.61,'#7c8180');}
 // --- wall paint on faces that look into the garage (rooms behind keep their own finish)
 const levels=[0,2.3,height],stripes=[],faces=[];
 const isColumn=r=>r[2]-r[0]>.28&&r[3]-r[1]>.28&&r[2]-r[0]<1.15&&r[3]-r[1]<1.15;
 const face=(r,horiz,c,sg,column,h0=0)=>{const a=horiz?r[0]:r[1],b=horiz?r[2]:r[3],n=Math.max(1,Math.ceil((b-a)/.4)),P=(t,o)=>horiz?[t,c+sg*o]:[c+sg*o,t];
  for(let i=0;i<n;i++){const s=a+(b-a)*i/n,e=a+(b-a)*(i+1)/n;if(![.1,.5,.9].some(u=>(b-a<.4?[.055,.1,.2,.3]:[.055,.1]).some(o=>at(...P(s+(e-s)*u,o)))))continue;const s2=i?s-.004:s-.020,e2=i<n-1?e+.004:e+.020;
   for(let k=0;k<levels.length-1;k++){const q0=levels[k],q1=Math.min(levels[k+1],r[4]??height);if(q0<h0||q1<=q0)continue;quad(skin,[[...P(s2,.016),y+q0],[...P(e2,.016),y+q0],[...P(e2,.016),y+q1],[...P(s2,.016),y+q1]],1,[[.5,q0/height],[.5,q0/height],[.5,q1/height],[.5,q1/height]]);}
   if(column){const g0=i?s:s-.024,g1=i<n-1?e:e+.024;quad(guard,[[...P(g0,.024),y+.14],[...P(g1,.024),y+.14],[...P(g1,.024),y+1.16],[...P(g0,.024),y+1.16]],1,[[s2*1.6,0],[e2*1.6,0],[e2*1.6,1.6],[s2*1.6,1.6]]);}
   if(!column&&!h0&&b-a>1.5)faces.push([P((s+e)/2,0),horiz,sg]);}};
 const skinRect=(r,h0=0)=>{const col=!h0&&isColumn(r);face(r,true,r[1],-1,col,h0);face(r,true,r[3],1,col,h0);face(r,false,r[0],-1,col,h0);face(r,false,r[2],1,col,h0);};
 for(const r of floor.walls)skinRect(r);for(const r of floor.lintels||[])skinRect(r,2.3);
 const wallTex=canvasTex(8,512,(g,w,h)=>{const Y=m=>h*(1-m/height),bar=(a,b,c)=>{g.fillStyle=c;g.fillRect(0,Y(b),w,Y(a)-Y(b));};bar(0,height,'#e2ded4');bar(0,1.15,'#93a39c');bar(1.15,1.22,'#5f706a');bar(0,.12,'#454a48');});
 const guardTex=canvasTex(128,128,(g,n)=>{g.fillStyle='#d9b23c';g.fillRect(0,0,n,n);g.fillStyle='#2c2d2c';for(let k=-1;k<2;k++){g.beginPath();g.moveTo(k*n,0);g.lineTo(k*n+n/2,0);g.lineTo(k*n+n*1.5,n);g.lineTo(k*n+n,n);g.fill();}});guardTex.wrapS=guardTex.wrapT=THREE.RepeatWrapping;
 // --- stalls: rubber wheel stops at the wall end, a number painted at the entry end
 const numbers=[];for(let i=0;i+3<floor.stallLines.length;i+=4){const s=floor.stallLines.slice(i,i+4),r=[Math.min(...s.map(q=>q[0])),Math.min(...s.map(q=>q[1])),Math.max(...s.map(q=>q[2])),Math.max(...s.map(q=>q[3]))],dx=r[2]-r[0],dy=r[3]-r[1];if(Math.max(dx,dy)<4.2||Math.min(dx,dy)<2)continue;
  const ax=dx>=dy?0:1,mid=[(r[0]+r[2])/2,(r[1]+r[3])/2],free=e=>{let n=0;for(let t=.3;t<3.2;t+=.2){const p=[...mid];p[ax]=e<0?r[ax]-t:r[ax+2]+t;if(!at(...p))break;n++;}return n;},back=free(-1)<=free(1)?-1:1;
  const c=ax=>back<0?r[ax]+.62:r[ax+2]-.62,p=c(ax);for(const o of[-.52,.52]){const q=[...mid];q[1-ax]+=o;const b=ax?[q[0]-.27,p-.07,q[0]+.27,p+.07]:[p-.07,q[1]-.27,p+.07,q[1]+.27];box(b,y+.006,y+.10,'#3a3b3a');
   for(const t of[-.2,.06]){const z=ax?[q[0]+t,p-.073,q[0]+t+.13,p+.073]:[p-.073,q[1]+t,p+.073,q[1]+t+.13];box(z,y+.006,y+.103,'#c9a63d');}}
  numbers.push({ax,back,mid,edge:back<0?r[ax+2]:r[ax],in:back<0?-1:1});}
 const numTex=canvasTex(1024,512,(g)=>{g.fillStyle='#f0f0ea';g.font='600 60px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle';for(let i=0;i<numbers.length&&i<64;i++)g.fillText('B1-'+String(i+1).padStart(2,'0'),(i%8)*128+64,Math.floor(i/8)*64+34,120);});
 numbers.forEach((n,i)=>{if(i>=64)return;const u=(i%8)/8,v=1-Math.floor(i/8)/8,e0=n.edge+n.in*.25,e1=n.edge+n.in*.70,h=y+.0155,P=(s,t)=>{const p=[...n.mid];p[n.ax]=t;p[1-n.ax]+=s*.45;return[...p,h];};
  const m=(n.ax?1:-1)*n.in;quad(num,[P(m,e0),P(-m,e0),P(-m,e1),P(m,e1)],light(n.mid[0],n.mid[1]),[[u+(m>0?0:0),v-.125],[u+.125,v-.125],[u+.125,v],[u,v]]);});
 // --- a few extinguisher cabinets on long painted walls
 for(const p of [[21.6,34],[64.1,45.6],[26.6,13.2],[12,46.9]]){const f=faces.filter(q=>Math.hypot(q[0][0]-p[0],q[0][1]-p[1])<2.5).sort((a,b)=>Math.hypot(a[0][0]-p[0],a[0][1]-p[1])-Math.hypot(b[0][0]-p[0],b[0][1]-p[1]))[0];if(!f)continue;const [[x,z],h,sg]=f,b=h?[x-.32,Math.min(z,z+sg*.16),x+.32,Math.max(z,z+sg*.16)]:[Math.min(x,x+sg*.16),z-.32,Math.max(x,x+sg*.16),z+.32];box(b,y+.75,y+1.55,'#a5463b',1);
  const q=h?[x-.24,Math.min(z,z+sg*.168),x+.24,Math.max(z,z+sg*.168)]:[Math.min(x,x+sg*.168),z-.24,Math.max(x,x+sg*.168),z+.24];box(q,y+.83,y+1.38,'#cfd3cf',1);}
 for(const [name,o,mat] of [['solids',solid,{}],['walls',skin,{map:wallTex}],['guards',guard,{map:guardTex}],['numbers',num,{map:numTex,transparent:true,opacity:.85,depthWrite:false}]]){if(!o.pos.length)continue;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(o.pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(o.col,3));if(o.uv.length)g.setAttribute('uv',new THREE.Float32BufferAttribute(o.uv,2));const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,...mat}));m.name='zhili-garage-'+name;group.add(m);}
 return{group,open:at,
  contains(x,h,z){if(Math.abs(h-y)>1.6)return false;const p=frame.toDrawing(x,z);return p[1]<58&&at(p[0],p[1]);}};
}
