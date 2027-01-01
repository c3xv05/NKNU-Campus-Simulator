import {subtract,separated} from './road-ground.js';
import {campusSiteLayout} from './data/site-layout.js';
import {motorPavementPlan} from './data/motor-pavement-plan.js';
import {roadMarkings} from './data/road-markings.js';
import {junctionEdgeLines} from './data/junction-edge-lines.js';
import {eachPlanTriangle} from './surface-plans.js';
import {ringDistance} from './terrain.js';
import {ringContains} from './planar.js';
import {entranceMesh} from './data/entrance-mesh.js';
import {routeSections,pavementIndex,SMOOTH_ENVELOPE,MARKING_CONTINUATIONS} from './pavement.js';
// Original procedural pavement and orthophoto-verified markings; no external texture assets.
// pause() is awaited between roads, so the loading page can repaint (a slow laptop looked frozen here for 40 s).
export async function addRoads(THREE,scene,network,groundHeight=(x,z)=>network.surfaceHeight(x,z),campus=null,pause=null) {
  const group=new THREE.Group();group.name='campus-roads';scene.add(group);
  const textureCanvas=document.createElement('canvas');textureCanvas.width=128;textureCanvas.height=128;
  const context=textureCanvas.getContext('2d'),image=context.createImageData(128,128);
  let seed=38197;
  for(let i=0;i<image.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;const v=182+(seed%37);image.data[i]=v;image.data[i+1]=v;image.data[i+2]=v;image.data[i+3]=255;}
  context.putImageData(image,0,0);
  const texture=new THREE.CanvasTexture(textureCanvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;
  const asphalt=new THREE.MeshStandardMaterial({color:0x3d4248,map:texture,roughness:1,side:THREE.DoubleSide});
  const concrete=new THREE.MeshStandardMaterial({color:0xaaa99e,roughness:1,side:THREE.DoubleSide});
  const white=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const yellow=new THREE.MeshBasicMaterial({color:0xffcc00,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const earth=new THREE.MeshStandardMaterial({color:0x7f9167,roughness:1,side:THREE.DoubleSide});
  const batches={asphalt:[],concrete:[],white:[],yellow:[],earth:[]};
  const elevatedCuts=[...(campus?.campusTransitions||[]).flatMap(a=>[...a.footprints,...(a.groundBlendPlan?.footprints||[])]),...(campus?.bioConnection?.corridor?.triangles||[]),...(campus?.courtyard?.footprints||[]),...(campus?.huanyuAccess?.footprints||[])].map(points=>({points,w:Math.min(...points.map(p=>p[0])),e:Math.max(...points.map(p=>p[0])),n:Math.min(...points.map(p=>p[1])),s:Math.max(...points.map(p=>p[1]))}));
  const footprints=[],pathFootprints=[],pavement=pavementIndex(network);let currentRoute=null,pavementLift=0;
  const levels={asphalt:.035,concrete:.035,white:.045,yellow:.045};
  function vertex(x,z,type){return [x,network.surfaceHeight(x,z)+levels[type]+pavementLift,z];}
  // Subdivide marking triangles so paint hugs curved/sloped 1.25 m asphalt triangles without floating or dipping.
  function pushSubdividedTri(a,b,c,type,maxEdge=1.25){
    const ab=Math.hypot(b[0]-a[0],b[1]-a[1]),bc=Math.hypot(c[0]-b[0],c[1]-b[1]),ca=Math.hypot(a[0]-c[0],a[1]-c[1]);
    if(Math.max(ab,bc,ca)<=maxEdge){batches[type].push(...vertex(...a,type),...vertex(...b,type),...vertex(...c,type));return;}
    const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];
    if(ab>=bc&&ab>=ca){const m=mid(a,b);pushSubdividedTri(a,m,c,type,maxEdge);pushSubdividedTri(m,b,c,type,maxEdge);}
    else if(bc>=ca){const m=mid(b,c);pushSubdividedTri(a,b,m,type,maxEdge);pushSubdividedTri(a,m,c,type,maxEdge);}
    else{const m=mid(c,a);pushSubdividedTri(a,b,m,type,maxEdge);pushSubdividedTri(m,b,c,type,maxEdge);}
  }
  function concretePolygon(points){let pieces=[points.map(([x,z])=>[x,0,z])];if(mouthCut&&points.some(([x,z])=>x>mouthBox[0]&&x<mouthBox[1]&&z>mouthBox[2]&&z<mouthBox[3]))pieces=pieces.flatMap(p=>subtract(p,mouthCut));for(const a of campusSiteLayout.levelAreas)pieces=pieces.flatMap(p=>subtract(p,a.ring));const w=Math.min(...points.map(p=>p[0])),e=Math.max(...points.map(p=>p[0])),n=Math.min(...points.map(p=>p[1])),s=Math.max(...points.map(p=>p[1]));for(const a of elevatedCuts)if(a.w<=e&&a.e>=w&&a.n<=s&&a.s>=n)pieces=pieces.flatMap(p=>subtract(p,a.points));for(const piece of pieces){const ring=piece.map(([x,,z])=>[x,z]);footprints.push(ring);pathFootprints.push(ring);for(let i=1;i<ring.length-1;i++)for(const p of [ring[0],ring[i],ring[i+1]])batches.concrete.push(...vertex(...p,'concrete'));}}
  const mouthCut=campus?.courtyard?.southAccess?.mouthCut,mouthBox=mouthCut&&[Math.min(...mouthCut.map(p=>p[0]))-30,Math.max(...mouthCut.map(p=>p[0]))+30,Math.min(...mouthCut.map(p=>p[1]))-2,Math.max(...mouthCut.map(p=>p[1]))+2];
  function paintPolygon(ring,type,excludeOsm=currentRoute?.osm){
    let pieces=excludeOsm===null?[ring]:pavement.clip(ring,excludeOsm);
    // Plaza south forecourt (facilities/plaza-south): the kerb-side edge line opens at the mouth.
    if(mouthCut&&ring.some(([x,z])=>x>mouthBox[0]&&x<mouthBox[1]&&z>mouthBox[2]&&z<mouthBox[3]))pieces=pieces.flatMap(p=>subtract(p.map(([x,z])=>[x,0,z]),mouthCut).map(q=>q.map(([x,,z])=>[x,z])));
    for(const piece of pieces)for(let i=1;i<piece.length-1;i++)pushSubdividedTri(piece[0],piece[i],piece[i+1],type);
  }
  function quad(points,type,excludeOsm=currentRoute?.osm){
    if(type==='concrete'){concretePolygon([points[0],points[1],points[3],points[2]]);return;}
    if(type==='white'||type==='yellow'){paintPolygon([points[0],points[1],points[3],points[2]],type,excludeOsm);return;}
    // Asphalt is built once from motorPavementPlan + entranceMesh below; skip redundant per-segment asphalt triangles.
  }
  function paintStroke(p0,p1,width,type,excludeOsm=currentRoute?.osm){
    const dx=p1[0]-p0[0],dz=p1[1]-p0[1],l=Math.hypot(dx,dz);if(l<1e-4)return;
    const nx=-dz/l*(width/2),nz=dx/l*(width/2);
    paintPolygon([[p0[0]-nx,p0[1]-nz],[p0[0]+nx,p0[1]+nz],[p1[0]+nx,p1[1]+nz],[p1[0]-nx,p1[1]-nz]],type,excludeOsm);
  }
  // Load-time hot path (user 2027-01-01: loading stalls): every kerb piece asks about every site, so each ring keeps
  // its box and far ones are dropped at once. Cutting only what overlaps also leaves the shoulders unsplintered.
  const boxed=ring=>{let w=Infinity,e=-Infinity,n=Infinity,s=-Infinity;for(const [x,z] of ring){w=Math.min(w,x);e=Math.max(e,x);n=Math.min(n,z);s=Math.max(s,z);}return{ring,w,e,n,s};};
  const within=(x,z,b,r)=>x>b.w-r&&x<b.e+r&&z>b.n-r&&z<b.s+r&&ringDistance(x,z,b.ring)<r;
  const inside=(x,z,b)=>x>=b.w&&x<=b.e&&z>=b.n&&z<=b.s&&ringContains(x,z,b.ring);
  const skirtCuts=(campus?.skirtCuts||[]).map(boxed),levelBoxes=campusSiteLayout.levelAreas.map(a=>boxed(a.ring)),shoulderCuts=(campus?.shoulderCuts||[]).map(boxed);
  const transitionCuts=(campus?.campusTransitions||[]).filter(a=>a.surface==='asphalt').flatMap(a=>[...a.footprints,...(mouthCut?[mouthCut]:[])]).map(boxed);
  const entranceBox=campus?.courtParking?.entrance&&boxed(campus.courtParking.entrance.ring),entranceCuts=(campus?.courtParking?.entrance?.groundCuts||[]).map(boxed);
  const flowerbedBox=campus?.flowerbed&&boxed(campus.flowerbed.ring),stadiumBox=campus?.stadium&&boxed(campus.stadium.site.ring),sportsBoxes=(campus?.sportsZones||[]).map(a=>boxed(a.ring));
  function skirt(a,b,flush=currentRoute?.plainEdges){
    // A broad sloped shoulder stitches the analytic pavement to the existing
    // triangulated ground, without changing clipped terrain edge interpolation.
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2;
    if(flowerbedBox&&within(mx,mz,flowerbedBox,1.35))return;
    if(skirtCuts.some(r=>inside(mx,mz,r)))return;
    if(levelBoxes.some(a=>inside(mx,mz,a))||elevatedCuts.some(a=>mx>=a.w&&mx<=a.e&&mz>=a.n&&mz<=a.s&&ringDistance(mx,mz,a.points)===0))return;
    const nx=-dz/l,nz=dx/l,plus=network.nearest(mx+nx,mz+nz),minus=network.nearest(mx-nx,mz-nz),sign=(plus?.d||0)>(minus?.d||0)?1:-1;
    // Roads without sidewalk or edge line: the shoulder meets the asphalt sheet (+3.5 cm), so no slit of sky shows under its edge.
    // The same beside the 操場 site and round the court halls (向陽路, 清心路, 環手星月大道 and the walk beside the volleyball court).
    const lip=flush||stadiumBox&&within(mx,mz,stadiumBox,3)||sportsBoxes.some(a=>within(mx,mz,a,45))?.033:.005;
    const outer=p=>[p[0]+nx*sign*.85,p[1]+nz*sign*.85],oa=outer(a),ob=outer(b);
    // Long straight pieces are split every 2 m, so the shoulder follows the ground instead of bridging it.
    const parts=Math.ceil(l/2),at=(p,q,k)=>k===0?p:k===parts?q:[p[0]+(q[0]-p[0])*k/parts,p[1]+(q[1]-p[1])*k/parts];
    let shoulderPieces=Array.from({length:parts},(_,k)=>pavement.clip([at(a,b,k),at(a,b,k+1),at(oa,ob,k+1),at(oa,ob,k)],undefined,true)).flat();
    const cutShoulder=c=>{if(shoulderPieces.length&&c.w<=east&&c.e>=west&&c.n<=south&&c.s>=north)shoulderPieces=shoulderPieces.flatMap(p=>{const q=p.map(([x,z])=>[x,0,z]);return separated(q,c.ring)?[p]:subtract(q,c.ring).map(r=>r.map(([x,,z])=>[x,z]));});};
    const west=Math.min(a[0],b[0],oa[0],ob[0]),east=Math.max(a[0],b[0],oa[0],ob[0]),north=Math.min(a[1],b[1],oa[1],ob[1]),south=Math.max(a[1],b[1],oa[1],ob[1]);
    shoulderCuts.forEach(cutShoulder);transitionCuts.forEach(cutShoulder);if(entranceBox&&within(mx,mz,entranceBox,2))entranceCuts.forEach(cutShoulder);
    for(const piece of shoulderPieces)for(let i=1;i<piece.length-1;i++)for(const [x,z] of [piece[0],piece[i],piece[i+1]]){
      const t=Math.max(0,Math.min(1,((x-a[0])*nx*sign+(z-a[1])*nz*sign)/.85));
      const y=(network.surfaceHeight(x,z)+lip)*(1-t)+(groundHeight(x,z)+.015)*t;
      batches.earth.push(x,y,z);
    }
  }
  function cap(x,z,radius,type){
    if(type==='concrete'&&inPathCut(x,z))return;
    const ring=Array.from({length:20},(_,i)=>[x+Math.cos(i*Math.PI/10)*radius,z+Math.sin(i*Math.PI/10)*radius]);
    if(type==='concrete'){concretePolygon(ring);return;}
    for(let i=0;i<20;i++){
      const a=i*Math.PI/10,b=(i+1)*Math.PI/10;
      skirt([x+Math.cos(a)*radius,z+Math.sin(a)*radius],[x+Math.cos(b)*radius,z+Math.sin(b)*radius]);
    }
  }
  function pointAt(route,distance){
    let traversed=0;
    for(let i=1;i<route.points.length;i++){
      const a=route.points[i-1],b=route.points[i],length=Math.hypot(b.x-a.x,b.z-a.z);
      if(traversed+length>=distance||i===route.points.length-1){const t=Math.max(0,Math.min(1,(distance-traversed)/(length||1)));return{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,dx:(b.x-a.x)/(length||1),dz:(b.z-a.z)/(length||1)};}
      traversed+=length;
    }
  }
  // Vector strokes for Taiwan pavement character 「慢」 in normalized box u∈[-0.5,0.5], v∈[-0.5,0.5] (+v = forward).
  const SLOW_STROKES=[
    // Left radical 忄
    [[-0.38,0.44],[-0.38,-0.46]],[[-0.48,0.22],[-0.42,0.04]],[[-0.32,0.22],[-0.26,0.08]],
    // Top 日
    [[-0.14,0.44],[0.38,0.44]],[[-0.14,0.44],[-0.14,0.18]],[[0.38,0.44],[0.38,0.18]],[[-0.14,0.31],[0.38,0.31]],[[-0.14,0.18],[0.38,0.18]],
    // Middle 罒
    [[-0.18,0.08],[0.42,0.08]],[[-0.18,0.08],[-0.18,-0.12]],[[0.42,0.08],[0.42,-0.12]],[[0.02,0.08],[0.02,-0.12]],[[0.22,0.08],[0.22,-0.12]],[[-0.18,-0.12],[0.42,-0.12]],
    // Bottom 又
    [[-0.14,-0.22],[0.36,-0.22]],[[0.36,-0.22],[-0.16,-0.46]],[[-0.08,-0.22],[0.42,-0.46]],
  ];
  function drawSlowChar(p,dir,lateral){
    const fx=p.dx*dir,fz=p.dz*dir,rx=-fz,rz=fx;
    const W=1.35,H=2.4;
    const toWorld=(u,v)=>[p.x+rx*(lateral+u*W)+fx*(v*H),p.z+rz*(lateral+u*W)+fz*(v*H)];
    for(const [a,b] of SLOW_STROKES)paintStroke(toWorld(...a),toWorld(...b),0.13,'white');
  }
  function drawArrow(p,dir,lateral,kind='straight'){
    const fx=p.dx*dir,fz=p.dz*dir,rx=-fz,rz=fx;
    const local=(side,fwd)=>[p.x+rx*(lateral+side)+fx*fwd,p.z+rz*(lateral+side)+fz*fwd];
    // Main shaft
    quad([local(-.12,-1.5),local(.12,-1.5),local(-.12,.35),local(.12,.35)],'white');
    if(kind==='straight'||kind==='straightLeft'){
      paintPolygon([local(-.58,.35),local(.58,.35),local(0,1.45)],'white');
    }
    if(kind==='straightLeft'||kind==='left'){
      quad([local(-.12,-.25),local(.12,-.25),local(-.78,.2),local(-.62,.4)],'white');
      paintPolygon([local(-.95,.02),local(-.45,.58),local(-1.12,.58)],'white');
    }
  }
  function drawStopLine(route,distance,dir){
    const p=pointAt(route,Math.max(1,Math.min(route.length-1,distance)));
    const fx=p.dx*dir,fz=p.dz*dir,rx=-fz,rz=fx;
    const half=route.width/2,inner=route.style.center?.22:-(half-.35),outer=half-.35;
    const local=(side,fwd)=>[p.x+rx*side+fx*fwd,p.z+rz*side+fz*fwd];
    quad([local(inner,-.18),local(outer,-.18),local(inner,.18),local(outer,.18)],'white');
  }
  // Scooter stalls in the middle of a small road with a one-way lane on either side.
  function drawScooterRow(route,row){
    const n=Math.round((row.to-row.from)/row.pitch),hw=row.width/2,lane=(hw+route.width/2)/2,at=i=>pointAt(route,row.from+(row.to-row.from)*i/n),side=(p,o)=>[p.x-p.dz*o,p.z+p.dx*o];
    for(let i=0;i<=n;i++){const p=at(i);paintStroke(side(p,-hw),side(p,hw),.1,'white');
      if(i)for(const o of[-hw,hw])paintStroke(side(at(i-1),o),side(p,o),.1,'white');}
    for(const d of row.arrows)for(const dir of[1,-1])drawArrow(pointAt(route,d),dir,lane);
    if(row.giveWay)for(const [k,back] of[[0,0],[1,.45]].values()){const p=pointAt(route,row.giveWay+back);for(let o=-route.width/2+.5+k*.35;o<route.width/2-.5;o+=1.25)paintStroke(side(p,o),side(p,Math.min(o+.75,route.width/2-.2)),.14,'white');}
  }
  function drawCrosswalk(route,cw){
    const p=pointAt(route,Math.max(2,Math.min(route.length-2,cw.distance)));
    const half=route.width/2,hw=(cw.width||3.0)/2;
    const local=(side,fwd)=>[p.x-p.dz*side+p.dx*fwd,p.z+p.dx*side+p.dz*fwd];
    // cw.span=[right,left] lateral kerb offsets: the band crosses a roadside bay too (圖資 fan plaza, facilities/library-junction).
    if(cw.span&&cw.kind==='band'){const [lo,hi]=cw.span;
      // Unclipped (like guideCurves): the bay asphalt is a junction fillet, not this route's own pavement.
      quad([local(lo+.35,-hw),local(hi-.35,-hw),local(lo+.35,-hw+.28),local(hi-.35,-hw+.28)],'white',null);
      quad([local(lo+.35,hw-.28),local(hi-.35,hw-.28),local(lo+.35,hw),local(hi-.35,hw)],'white',null);
      for(let lateral=lo+.6;lateral+.35<hi-.5;lateral+=.85)quad([local(lateral,-hw+.45),local(lateral+.35,-hw+.45),local(lateral,hw-.45),local(lateral+.35,hw-.45)],'white',null);
    }else if(cw.kind==='zebra'){
      // Taiwan sleeper-style crossing: 40 cm bars, 40 cm gaps, parallel to traffic.
      for(let lateral=-half+.55;lateral+.4<half-.45;lateral+=.8){
        quad([local(lateral,-hw),local(lateral+.4,-hw),local(lateral,hw),local(lateral+.4,hw)],'white');
      }
    }else if(cw.kind==='band'){
      // Raised/bordered campus crossing band: twin 28 cm white border stripes + 35 cm inner zebra bars.
      quad([local(-half+.35,-hw),local(half-.35,-hw),local(-half+.35,-hw+.28),local(half-.35,-hw+.28)],'white');
      quad([local(-half+.35,hw-.28),local(half-.35,hw-.28),local(-half+.35,hw),local(half-.35,hw)],'white');
      for(let lateral=-half+.6;lateral+.35<half-.5;lateral+=.85){
        quad([local(lateral,-hw+.45),local(lateral+.35,-hw+.45),local(lateral,hw-.45),local(lateral+.35,hw-.45)],'white');
      }
    }else if(cw.kind==='yellowBand'){
      // Yellow rumble/crossing band (e.g. 環手星月大道 SW of Gym). cw.span=[right,left] carries it across a junction apron
      // to the far kerb (S10/S11, scripts/build-s10-s11-junction.py); unclipped like the band span.
      const [lo,hi]=cw.span||[-half,half];
      for(const fwd of [-hw+.2,0,hw-.2]){
        quad([local(lo+.35,fwd-.22),local(hi-.35,fwd-.22),local(lo+.35,fwd+.22),local(hi-.35,fwd+.22)],'yellow',cw.span?null:undefined);
      }
    }
    for(const dir of cw.stopDirs||[]){
      drawStopLine(route,cw.distance-dir*(hw+2.2),dir);
    }
    for(const dir of cw.slowDirs||[]){
      const sp=pointAt(route,Math.max(2,Math.min(route.length-2,cw.distance-dir*(hw+7.5))));
      drawSlowChar(sp,dir,half*.48);
    }
    for(const ar of cw.arrows||[]){
      const ap=pointAt(route,Math.max(2,Math.min(route.length-2,cw.distance-ar.dir*(hw+ar.offset))));
      drawArrow(ap,ar.dir,half*.48,ar.kind);
    }
  }
  function drawYellowGrid(route,grid){
    const p=pointAt(route,Math.max(2,Math.min(route.length-2,grid.distance)));
    // Optional lateral offset (metres, + = left of the route direction) keeps a one-lane grid inside its lane.
    const off=grid.offset||0,hl=grid.length/2,hw=Math.min(grid.width/2,route.width/2-.35-Math.abs(off));
    const local=(side,fwd)=>[p.x-p.dz*(side+off)+p.dx*fwd,p.z+p.dx*(side+off)+p.dz*fwd];
    // Outer frame (14 cm yellow border)
    const c=[local(-hw,-hl),local(hw,-hl),local(hw,hl),local(-hw,hl)];
    const ex=centreExclude(route);
    for(let i=0;i<4;i++)paintStroke(c[i],c[(i+1)%4],0.14,'yellow',ex);
    // Criss-cross 45° diagonal hatching clipped to rectangle [-hw,hw]×[-hl,hl]
    const clipDiag=(k,sgn)=>{
      // Line: fwd = sgn * side + k, find intersection with [-hw,hw] × [-hl,hl]
      const pts=[];
      for(const s of [-hw,hw]){const f=sgn*s+k;if(f>=-hl-1e-6&&f<=hl+1e-6)pts.push([s,f]);}
      for(const f of [-hl,hl]){const s=(f-k)/sgn;if(s>-hw+1e-6&&s<hw-1e-6)pts.push([s,f]);}
      if(pts.length>=2)paintStroke(local(...pts[0]),local(...pts[1]),0.11,'yellow',ex);
    };
    const span=hw+hl;
    for(let k=-span+1.2;k<span;k+=1.4){clipDiag(k,1);clipDiag(k,-1);}
  }
  const cwByOsm=new Map();
  for(const cw of roadMarkings.crosswalks){if(!cwByOsm.has(cw.osm))cwByOsm.set(cw.osm,[]);cwByOsm.get(cw.osm).push(cw);}
  const stopByOsm=new Map();
  for(const st of roadMarkings.stopLines||[]){if(!stopByOsm.has(st.osm))stopByOsm.set(st.osm,[]);stopByOsm.get(st.osm).push(st);}
  const gridByOsm=new Map();
  for(const gr of roadMarkings.yellowGrids||[]){if(!gridByOsm.has(gr.osm))gridByOsm.set(gr.osm,[]);gridByOsm.get(gr.osm).push(gr);}

  const inRing=(x,z,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,zi]=r[i],[xj,zj]=r[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c;}return c;};
  const inPathCut=(x,z)=>(campus?.pathCuts||[]).some(r=>inRing(x,z,r));
  // 圖資 Y junction (facilities/library-junction): no centre / edge lines inside the measured junction mouth.
  const libraryCut=campus?.libraryJunction?.markingCut;
  function nearJunction(x,z,scale=.85,pad=1){if(libraryCut&&inRing(x,z,libraryCut))return true;if((campus?.s10S11Junction?.markingCuts||[]).some(r=>inRing(x,z,r)))return true;const turn=campus?.s05S06Turn;if(turn&&Math.hypot(x-turn.junction[0],z-turn.junction[1])<turn.radius+(scale>.75?10:4))return true;if(x>54&&x<95&&z>-172&&z<-130&&Math.hypot(x-80,z+153)<24)return true;return network.junctions.some(j=>j.motor&&Math.hypot(j.x-x,j.z-z)<j.width*scale+pad);}
  const centreExclude=route=>MARKING_CONTINUATIONS.has(route.osm)?[route.osm,...MARKING_CONTINUATIONS.get(route.osm)]:route.osm;
  // Densely sampled, faired routes (SMOOTH_ENVELOPE): the per-segment turn test below sees ~1 m segments and flips
  // between double solid and dashed along one arc. Use the curvature over a 10 m window instead (radius < 65 m =
  // curve), then drop solid runs shorter than 12 m and fill dashed gaps shorter than 20 m so the line never breaks
  // into stubs (user 2026-12-12: S06 markings must follow the new arcs, not break).
  function smoothSolidFlags(sections,base){
    const n=sections.length,head=[],mid=[];
    for(let i=1;i<n;i++){const a=sections[i-1],b=sections[i];head[i]=Math.atan2(b.z-a.z,b.x-a.x);mid[i]=(a.distance+b.distance)/2;}
    const segAt=d=>{let lo=1,hi=n-1;while(lo<hi){const m=(lo+hi)>>1;if(mid[m]<d)lo=m+1;else hi=m;}return lo;};
    const flags=[];
    for(let i=1;i<n;i++){const j1=segAt(mid[i]-5),j2=segAt(mid[i]+5),span=mid[j2]-mid[j1];let t=Math.abs(head[j2]-head[j1]);if(t>Math.PI)t=2*Math.PI-t;flags[i]=base(i)||(span>2&&t/span>1/65);}
    const runs=[];for(let i=1;i<n;i++){if(runs.length&&runs.at(-1).solid===flags[i])runs.at(-1).end=i;else runs.push({solid:flags[i],start:i,end:i});}
    const len=r=>sections[r.end].distance-sections[r.start-1].distance;
    for(const r of runs)if(r.solid&&len(r)<12&&!Array.from({length:r.end-r.start+1},(_,k)=>base(r.start+k)).some(Boolean))r.solid=false;
    for(let k=1;k<runs.length-1;k++)if(!runs[k].solid&&runs[k-1].solid&&runs[k+1].solid&&len(runs[k])<20)runs[k].solid=true;
    for(const r of runs)for(let i=r.start;i<=r.end;i++)flags[i]=r.solid;
    return flags;
  }
  function nearJunctionApproach(x,z){return network.junctions.some(j=>j.motor&&Math.hypot(j.x-x,j.z-z)<j.width*1.4+18);}

  const drawnEdges=[],inCornerZone=(x,z)=>junctionEdgeLines.junctions.some(([jx,jz,r])=>Math.hypot(x-jx,z-jz)<r-1.5);
  let routesDone=0;
  for(const route of network.routes){if(pause)await pause(.6*routesDone++/network.routes.length);if(route.entrance&&campus?.entranceApron?.ring)continue;currentRoute=route;
    const type=route.style.path?'concrete':'asphalt',sections=routeSections(route).map(p=>({...p,half:p.width/2}));
    const routeCws=cwByOsm.get(route.osm)||[];
    const routeGrids=gridByOsm.get(route.osm)||[];
    const centreEx=centreExclude(route);
    const smoothSolid=SMOOTH_ENVELOPE.has(route.osm)&&route.style.center?smoothSolidFlags(sections,i=>{const a=sections[i-1],b=sections[i],d=(a.distance+b.distance)/2;return nearJunctionApproach((a.x+b.x)/2,(a.z+b.z)/2)||routeCws.some(cw=>Math.abs(d-cw.distance)<15);}):null;
    for(let i=1;i<sections.length;i++){
      const a=sections[i-1],b=sections[i];
      const offset=(p,t)=>[p.x+p.nx*t,p.z+p.nz*t];
      const mx=(a.x+b.x)/2,mz=(a.z+b.z)/2;
      if(type==='concrete'&&network.onMotorRoad(mx,mz))continue;
      if(type==='concrete'&&inPathCut(mx,mz))continue;
      if(type==='concrete')quad([offset(a,-a.half),offset(a,a.half),offset(b,-b.half),offset(b,b.half)],type);
      skirt(offset(a,-a.half),offset(b,-b.half));skirt(offset(a,a.half),offset(b,b.half));
      if(route.entrance)continue;
      const centreDistance=(a.distance+b.distance)/2;
      const inCrosswalk=routeCws.some(cw=>Math.abs(centreDistance-cw.distance)<(cw.width||3)/2+.6);
      const inGrid=routeGrids.some(gr=>!gr.offset&&Math.abs(centreDistance-gr.distance)<gr.length/2+.5);
      const centerCut=nearJunction(mx,mz,.85,1)||inCrosswalk||inGrid;
      const edgeCut=nearJunction(mx,mz,.65,.5)||inCrosswalk;
      if(!centerCut&&route.style.center){
        // Orthophoto-verified: double solid yellow near junctions/crosswalks/curves; dashed yellow (4m/6m) on straight mid-blocks.
        const prev=sections[Math.max(0,i-2)],next=sections[Math.min(sections.length-1,i+1)];
        const d1x=a.x-prev.x,d1z=a.z-prev.z,d2x=b.x-a.x,d2z=b.z-a.z,d3x=next.x-b.x,d3z=next.z-b.z;
        const l1=Math.hypot(d1x,d1z)||1,l2=Math.hypot(d2x,d2z)||1,l3=Math.hypot(d3x,d3z)||1;
        const turnA=Math.abs((d1x*d2z-d1z*d2x)/(l1*l2)),turnB=Math.abs((d2x*d3z-d2z*d3x)/(l2*l3));
        const solid=smoothSolid?smoothSolid[i]:nearJunctionApproach(mx,mz)||routeCws.some(cw=>Math.abs(centreDistance-cw.distance)<15)||Math.max(turnA,turnB)>.035;
        if(solid){
          for(const side of [-1,1]){
            const t=side*.1;
            quad([offset(a,t-.05),offset(a,t+.05),offset(b,t-.05),offset(b,t+.05)],'yellow',centreEx);
          }
        }else if((centreDistance%10)<4){
          quad([offset(a,-.06),offset(a,.06),offset(b,-.06),offset(b,.06)],'yellow',centreEx);
        }
      }
      // Inside the 詠霽路 corner zones the kerb-following line below replaces the straight edges (they overshoot the arc).
      if(!edgeCut&&route.style.edges&&!inCornerZone(mx,mz))for(const side of [-1,1]){
        const ta=side*(a.half-.3),tb=side*(b.half-.3);
        quad([offset(a,ta-.075),offset(a,ta+.075),offset(b,tb-.075),offset(b,tb+.075)],'white',centreEx);
        drawnEdges.push([offset(a,ta),offset(b,tb),centreEx]);
      }
    }
    for(const p of (route.entrance?[]:[sections[0],sections.at(-1)]))if(type!=='concrete'||!network.onMotorRoad(p.x,p.z))cap(p.x,p.z,p.half,type);
    if(!route.style.path&&!route.entrance){
      for(const cw of routeCws)drawCrosswalk(route,cw);
      for(const st of stopByOsm.get(route.osm)||[])drawStopLine(route,st.distance,st.dir);
      for(const gr of routeGrids)drawYellowGrid(route,gr);
      const row=(roadMarkings.scooterRows||[]).find(a=>a.osm===route.osm);
      if(row)drawScooterRow(route,row);
      else if(route.style.oneWay&&route.length>16){
        const direction=route.style.reverse?-1:1;
        const count=Math.max(1,Math.floor(route.length/36));
        for(let k=0;k<count;k++){
          const p=pointAt(route,route.length*(k+1)/(count+1));
          drawArrow(p,direction,0,'straight');
        }
      }
    }
  }
  // 詠霽路 junction corners (user 2026-12-12): the white edge line follows the rounded kerb instead of stopping
  // before it. Candidates are the asphalt edge offset 0.32 m inward (scripts/build-yongji-corner-lines.py); only the
  // parts that no straight edge line covers and that are off the crosswalks are painted, unclipped like guideCurves.
  currentRoute=null;
  {
    const zones=junctionEdgeLines.junctions,near=drawnEdges.filter(([a,b])=>zones.some(([x,z,r])=>Math.min(Math.hypot(a[0]-x,a[1]-z),Math.hypot(b[0]-x,b[1]-z))<r+25));
    // Perpendicular distance only where the foot falls on the segment: past a line's end the corner is not covered.
    const segDist=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz||1,t=((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l;return t<0||t>1?Infinity:Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);};
    const crossings=roadMarkings.crosswalks.flatMap(cw=>{const route=network.routes.find(r=>r.osm===cw.osm&&!r.entrance);if(!route)return[];const p=pointAt(route,Math.max(2,Math.min(route.length-2,cw.distance))),hw=(cw.width||3)/2+.6,half=route.width/2+1.5;
      return [[[-half,-hw],[half,-hw],[half,hw],[-half,hw]].map(([s,f])=>[p.x-p.dz*s+p.dx*f,p.z+p.dx*s+p.dz*f])];});
    // A straight edge only counts where it is actually painted (its quad is clipped by other roads' envelopes).
    const shown=(p,ex)=>pavement.clip([[p[0]-.03,p[1]-.03],[p[0]+.03,p[1]-.03],[p[0]+.03,p[1]+.03],[p[0]-.03,p[1]+.03]],ex).length>0;
    const covered=p=>near.some(([a,b,ex])=>segDist(p,a,b)<.45&&shown(p,ex))||crossings.some(r=>inRing(p[0],p[1],r));
    for(const line of junctionEdgeLines.lines){
      // Each uncovered 0.5 m piece is painted with its neighbours, so the arc overlaps the straight line it meets.
      const open=line.slice(1).map((b,k)=>!covered([(line[k][0]+b[0])/2,(line[k][1]+b[1])/2]));
      for(let k=0;k<open.length;k++)if(open[k]||open[k-1]||open[k+1])paintStroke(line[k],line[k+1],.15,'white',null);
    }
  }
  // Curved white dashed guide lines inside major Y-junctions (unclipped, drawn directly over junction asphalt).
  for(const curve of roadMarkings.guideCurves||[]){
    const pts=curve.points;
    let accum=0;
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const steps=Math.max(1,Math.ceil(len/.8));
      for(let s=0;s<steps;s++){
        const d0=accum+len*s/steps,d1=accum+len*(s+1)/steps;
        if(((d0+d1)/2)%3.2<1.6){
          const p0=[a[0]+(b[0]-a[0])*s/steps,a[1]+(b[1]-a[1])*s/steps];
          const p1=[a[0]+(b[0]-a[0])*(s+1)/steps,a[1]+(b[1]-a[1])*(s+1)/steps];
          if(network.onMotorRoad(p0[0],p0[1])&&network.onMotorRoad(p1[0],p1[1]))paintStroke(p0,p1,0.12,'white',null);
        }
      }
      accum+=len;
    }
  }
  for(const area of [...(network.pavedAreas||[]),...(network.junctionFillets||[])]){
    if(pause)await pause(.65);
    for(let i=0;i<area.ring.length;i++)skirt(area.ring[i],area.ring[(i+1)%area.ring.length],area.id?.startsWith('s32-approach-'));
  }
  // Seal the newly graded Yongxu road/forecourt against the coarser terrain cut.
  // Work on the actual union boundary, including the road-to-door apron.
  if(campus?.yongxuAccess)for(const region of motorPavementPlan.regions)for(const ring of region)for(let i=0;i<ring.length;i++){
   const a=ring[i],b=ring[(i+1)%ring.length],mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2;
   if(mx< -224||mx> -132||mz< -94||mz> -27)continue;
   const count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.75));
   for(let j=0;j<count;j++){const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],p=at(j/count),q=at((j+1)/count),high=p=>[p[0],Math.max(network.surfaceHeight(...p)+.015,groundHeight(...p)+.02),p[1]],v=high(p),w=high(q),low=p=>[p[0],Math.min(network.surfaceHeight(...p)-.3,groundHeight(...p)-.6),p[1]],r=low(p),s=low(q);batches.earth.push(...v,...r,...w,...w,...r,...s);}
  }
  if(pause)await pause(.7);
  // Motor asphalt and raised kerbs share one boundary and the same grade triangles.
  eachPlanTriangle(motorPavementPlan,triangle=>{for(const p of triangle)batches.asphalt.push(...vertex(...p,'asphalt'));});
  // The gate forecourt (entranceApron) showed the same hairline (2026-12-31).
  // Wide graded aprons (gradeTerrain fillets, e.g. S10/S11): the terrain cut reaches a little past the rounded shared
  // asphalt plan, so a thin asphalt band (0.1 m inside to 0.3 m outside the apron ring) closes the light-blue hairline
  // seen from the lawn (2026-12-06 first-person check).
  const banded=(network.junctionFillets||[]).filter(a=>a.gradeTerrain).map(a=>a.ring);if(campus?.entranceApron?.ring)banded.push(campus.entranceApron.ring);
  for(const ring of banded){
    const signed=ring.reduce((v,p,i)=>{const q=ring[(i+1)%ring.length];return v+p[0]*q[1]-q[0]*p[1];},0),out=signed>0?-1:1;
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);if(l<1e-4)continue;
      const nx=-dz/l*out,nz=dx/l*out,o=.3,n=.1,q=[b[0]+nx*o,b[1]+nz*o],steps=Math.max(1,Math.ceil(l/.5));
      // Short pieces so the band follows the shared grade surface instead of chording long ring edges.
      for(let k=0;k<steps;k++){const u=k/steps,w=(k+1)/steps,A=[a[0]+dx*u,a[1]+dz*u],B=[a[0]+dx*w,a[1]+dz*w],
        P=[A[0]+nx*o,A[1]+nz*o],Q=[B[0]+nx*o,B[1]+nz*o],R=[B[0]-nx*n,B[1]-nz*n],T=[A[0]-nx*n,A[1]-nz*n];
        for(const v of [P,Q,R,P,R,T])batches.asphalt.push(...vertex(...v,'asphalt'));}
      // Wedge to the next edge's band, so convex bends leave no notch.
      const c=ring[(i+2)%ring.length],ex=c[0]-b[0],ez=c[1]-b[1],m=Math.hypot(ex,ez);
      if(m>1e-4){const kx=-ez/m*out,kz=ex/m*out;for(const v of [b,q,[b[0]+kx*o,b[1]+kz*o]])batches.asphalt.push(...vertex(...v,'asphalt'));}
    }
  }
  if(campus?.entranceApron?.ring)for(let i=0;i<entranceMesh.length;i+=6)for(let k=0;k<6;k+=2)batches.asphalt.push(...vertex(entranceMesh[i+k],entranceMesh[i+k+1],'asphalt'));
  if(pause)await pause(.8);
  const entranceIds=new Set(network.routes.filter(r=>r.entrance).map(r=>r.osm));footprints.length=0;for(const a of pavement.all)if(!a.actual&&!entranceIds.has(a.osm))footprints.push(a.points);if(campus?.yongxuAccess?.groundFootprints){const kept=footprints.flatMap(p=>subtract(p.map(([x,z])=>[x,0,z]),campus.yongxuAccess.groundClipRing).map(q=>q.map(([x,,z])=>[x,z])));footprints.length=0;footprints.push(...kept,...campus.yongxuAccess.groundFootprints);}footprints.push(...pathFootprints);
  for(const [type,positions] of Object.entries(batches)){
    if(!positions.length)continue;
    if(type==='asphalt'||type==='concrete')for(let i=0;i<positions.length;i+=9){const cross=(positions[i+3]-positions[i])*(positions[i+8]-positions[i+2])-(positions[i+5]-positions[i+2])*(positions[i+6]-positions[i]);if(cross>0)for(let k=0;k<3;k++){const v=positions[i+3+k];positions[i+3+k]=positions[i+6+k];positions[i+6+k]=v;}}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    if(type==='asphalt')geometry.setAttribute('uv',new THREE.Float32BufferAttribute(positions.flatMap((v,i)=>i%3===0?[v/5,positions[i+2]/5]:[]),2));
    if(type==='earth')geometry.computeVertexNormals();
    else if(type==='asphalt'||type==='concrete'){
      const normals=[];
      for(let i=0;i<positions.length;i+=3){
        if(pause&&i%30000===0)await pause(.8+.2*i/positions.length);
        const x=positions[i],z=positions[i+2],e=.25;
        const gx=(network.surfaceHeight(x+e,z)-network.surfaceHeight(x-e,z))/(2*e);
        const gz=(network.surfaceHeight(x,z+e)-network.surfaceHeight(x,z-e))/(2*e);
        const length=Math.hypot(gx,1,gz);normals.push(-gx/length,1/length,-gz/length);
      }
      geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    }
    const material={asphalt,concrete,white,yellow,earth}[type],mesh=new THREE.Mesh(geometry,material);
    mesh.name=`road-${type}`;mesh.receiveShadow=true;mesh.renderOrder=type==='white'||type==='yellow'?2:0;group.add(mesh);
  }
  return {group,footprints};
}
