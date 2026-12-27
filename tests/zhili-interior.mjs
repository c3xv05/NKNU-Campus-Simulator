import assert from 'node:assert/strict';import fs from 'node:fs';import {ringDistance} from '../planar.js';
// Zhili empty-room interior: B1–8F inside the tower outline, stacked stairwells, a door per numbered room.
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),d=read('buildings/zhili/interior.json'),b=read('buildings/zhili/building.json');
assert.equal(b.appearance.interiorKind,'zhili');assert.equal(b.appearance.interiorFile,'./buildings/zhili/interior.json');
assert.deepEqual(d.floors.map(f=>f.label),['B1','1F','2F','3F','4F','5F','6F','7F','8F']);assert.equal(d.solidAbove,null);
assert.equal(d.floorHeight,3.6);assert(Math.abs(d.roofLevel-28.8)<1e-9);
assert.equal(d.planters3F?.length,7,'7 trapezoidal planters around 3F');
d.floors.forEach((f,i)=>assert(Math.abs(f.level-(i-1)*3.6)<1e-9));
const inRect=(p,r)=>p[0]>r[0]+1e-6&&p[0]<r[2]-1e-6&&p[1]>r[1]+1e-6&&p[1]<r[3]-1e-6;
let treads=0,doors=0;
for(const [i,f] of d.floors.entries()){
 for(const w of f.walls)for(const [x,y] of [[(w[0]+w[2])/2,(w[1]+w[3])/2]])assert(ringDistance(x,y,f.outline)<.3,'wall outside outline '+f.label);
 for(const sp of f.spaces)if(sp.num!=null&&['classroom','office','library','hall'].includes(sp.type)&&/^\d/.test(String(sp.num))){if(['B1','1F','2F'].includes(f.label))assert(f.doors.some(dr=>dr.name===String(sp.num)),'door for '+sp.num);doors++;}
 if(f.label==='8F'){assert.deepEqual(f.stairs.map(s=>s.id),['803 講台','803 階梯教室']);continue;}
 const cores=f.stairs.filter(s=>!s.tiers);assert.deepEqual(cores.map(s=>s.id).sort(),['丁梯','丙梯','乙梯','甲梯'].sort(),f.label+' four cores');
 // B1 also carries the 理學院階梯教室 rake (double-height B1+1F auditorium).
 if(f.label==='B1'){const r=f.stairs.find(s=>s.tiers);assert(r&&r.id==='理學院階梯教室'&&new Set(r.treads.map(t=>t.height)).size===25);assert(Math.abs(Math.max(...r.treads.map(t=>t.height))-d.floorHeight*12.5/13)<1e-3,'the last half step is one half riser below 1F');}
 for(const s of cores){const h=s.treads.map(t=>t.height);assert.equal(s.treads.filter(t=>!t.bay).length,23);  // 1F-7F 乙梯: extra half-landing strips run into the glazed bay (bay:true, 2026-11-24)
  if(s.id==='乙梯'&&f.label!=='B1')assert(s.treads.some(t=>t.bay&&t.rect[2]>66.4),'乙梯 landing reaches the bay glass '+f.label);
  assert(Math.abs(Math.max(...h)-d.floorHeight)<1e-3,'flight reaches next floor');
  for(const t of s.treads.filter(t=>!t.bay)){assert(t.rect[0]>=s.rect[0]-1e-6&&t.rect[2]<=s.rect[2]+1e-6&&t.rect[1]>=s.rect[1]-1e-6&&t.rect[3]<=s.rect[3]+1e-6);treads++;
   for(const w of f.walls){const c=[(t.rect[0]+t.rect[2])/2,(t.rect[1]+t.rect[3])/2];assert(!inRect(c,w),'wall inside stair tread '+f.label+' '+s.id);}}
  // Typical floors share one stacked stairwell per core.
  if(i>=2){const prev=d.floors[i-1].stairs.find(q=>q.id===s.id);assert.deepEqual(prev.rect,s.rect);assert.equal(prev.entrance,s.entrance);}
 }
 // Slab above each flight opens over the flights, keeping the entrance landing solid.
 const up=d.floors[i+1];for(const s of f.stairs){if(s.tiers)continue;const [x0,y0,x1,y1]=s.hole,c=[(x0+x1)/2,(y0+y1)/2];assert(!up.slab.some(([o,...holes])=>ringDistance(c[0],c[1],o)===0&&!holes.some(h=>ringDistance(c[0],c[1],h)===0)),'stair hole in '+up.label);}
}
assert.equal(d.floors[1].exits.filter(e=>e.manual).length,6,'1F plaza-nook door (kept shut), north lobby, south corridor end, east main entrance, west lobby door and 全家超商B區 south automatic door');
assert(treads>500&&doors>80,JSON.stringify({treads,doors}));
// Furniture from room names (scripts/furnish.py): key rooms furnished, every piece inside its floor outline, nothing in doorways.
{const rooms=new Set(d.floors.flatMap(f=>[...(f.furniture||[]),...(f.pieces||[])].map(i=>i.room)));for(const r of ['112 ','113-1 ','116 ','108 ','101 ','102-1 ','111 ','215 ','216 ','202 ','201 ','211 ','208 ','理學院階梯教室'])assert([...rooms].some(n=>n.startsWith(r)),'furnished '+r);  // 1F names from the current sheet (2026-11-19)
 for(const f of d.floors){for(const it of f.furniture||[]){const c=[(it.r[0]+it.r[2])/2,(it.r[1]+it.r[3])/2];assert(ringDistance(c[0],c[1],f.outline)===0,'furniture inside '+f.label);}
  const T=d.transform,dr=(x,z)=>[T.a*(x-T.tx)+T.b*(z-T.tz),-T.b*(x-T.tx)+T.a*(z-T.tz)];
  for(const door of f.doors){const [a,b]=door.line.map(p=>dr(...p)),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];for(const r of f.furnitureBlocks||[])assert(Math.hypot(Math.max(r[0]-m[0],0,m[0]-r[2]),Math.max(r[1]-m[1],0,m[1]-r[3]))>((f.furniture||[]).some(q=>q.wc&&q.r.every((v,i)=>Math.abs(v-r[i])<.21))?.6:1.0),   // toilet fixtures stand behind the toilet's own walls
   'doorway kept clear '+f.label+' '+door.name);}}}
// 1F rooms (user 2026-12-24, scripts/zhili_rooms.py): 112 is a north-south classroom with its blackboard on the south wall; no piece stands in a wall.
{const f=d.floors[1],P=f.pieces,{FURNITURE_PIECES}=await import('../buildings/zhili/furniture.js'),mounted=['board','whiteboard','bulletin','screen','roller','projector','clock','patch','curtain'];
 assert(P.every(q=>FURNITURE_PIECES.includes(q.p)),'every piece has a model');const r112=P.filter(q=>q.room.startsWith('112')),board=r112.find(q=>q.p==='board'),seats=r112.filter(q=>q.p.startsWith('seat'));
 assert(board.at[1]>20.2&&board.f==='y0'&&seats.length>=36&&seats.every(q=>q.f==='y1'&&q.at[1]<18.5),'112 faces the blackboard on its south wall');
 for(const q of P){if(mounted.includes(q.p))continue;const[w,h]=q.f[0]==='y'?[q.w,q.d]:[q.d,q.w],r=[q.at[0]-w/2,q.at[1]-h/2,q.at[0]+w/2,q.at[1]+h/2];
  assert(!f.walls.some(o=>Math.min(r[2],o[2])-Math.max(r[0],o[0])>.03&&Math.min(r[3],o[3])-Math.max(r[1],o[1])>.03),q.room+' '+q.p+' stands in a wall at '+q.at);assert(f.furnitureBlocks.some(o=>o.every((v,i)=>Math.abs(v-r[i])<.01)),'solid piece '+q.p);}}
// 2026-11-19: hairlines across one space (the 1F north–south corridor at y≈40.5, world X≈-145.7) must not become walls.
{const f1=d.floors.find(f=>f.label==='1F');for(let y=34;y<=46;y+=.1)assert(!f1.walls.some(r=>54.2>=r[0]&&54.2<=r[2]&&y>=r[1]&&y<=r[3])&&!f1.walls.some(r=>54.8>=r[0]&&54.8<=r[2]&&y>=r[1]&&y<=r[3]),'1F corridor open at y '+y.toFixed(1));}
// 2026-11-24 (user): every door gets a frame (jambs + head) as thick as its wall.
for(const f of d.floors)for(const door of f.doors)assert(Array.isArray(door.frame)&&door.frame[0]>=.05&&door.frame[0]<=.7,'door frame '+f.label+' '+door.name);
// 2026-11-24: stage platform (+0.8 m, 準備室 on the same platform), 0.2 m curbs as rotated boxes, 戊梯 climbing from the 門廳 to 1F.
{const b1=d.floors[0],stage=b1.stairs.find(q=>q.id==='舞台'),wu=b1.stairs.find(q=>q.id==='戊梯');
 assert(stage&&Math.max(...stage.treads.map(t=>t.height))===.8&&stage.treads.some(t=>t.height===.2)&&stage.treads.some(t=>t.height===.6),'stage platform and corner steps');
 assert(b1.diagWalls.length===6&&b1.diagWalls.filter(w=>w.top===1.0).length===4&&b1.diagWalls.filter(w=>w.top==null).length===2&&b1.blockOnly.length>20,'diagonal curbs are rotated boxes with collision rects; the slanted 準備室 walls are full height (user 2026-11-25)');
 assert(wu&&Math.abs(Math.max(...wu.treads.map(t=>t.height))-3.6)<1e-6&&wu.hole[2]<=5.0,'戊梯 reaches the 1F floor');
 const hs=[...new Set(wu.treads.map(t=>t.height))].sort((x,y)=>x-y);for(let i=1;i<hs.length;i++)assert(hs[i]-hs[i-1]<.2001+1e-9,'戊梯 risers <= 0.2 m '+hs[i]);}
// 2026-11-29: full B1-8F walkable interior — upperFloors is empty and roof slab covers 8F cleanly.
assert.equal((d.upperFloors||[]).length,0);assert(d.roofTriangles.length>0);
// 2026-11-25 (user B1 corrections).
{const b1=d.floors[0],f1=d.floors.find(f=>f.label==='1F'),rect=(r,x,y)=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3];
 // driveway east wall: continuous from the garage mouth to the ramp end (no hole at y61.3-62.2)
 for(let y=58.5;y<=66.5;y+=.05)assert(b1.walls.some(r=>rect(r,7.3,y))||b1.sills.some(q=>rect(q.rect,7.05,y)||rect(q.rect,7.3,y)),'driveway east wall closed at y '+y.toFixed(2));
 for(let y=60.2;y<=62.3;y+=.05)assert(b1.walls.some(r=>rect(r,7.3,y)),'full-height wall beside B03 at y '+y.toFixed(2));
 // every door is square in its wall; the raised doors beside the stage lift their frame and header with the floor
 const T=d.transform,dr=p=>{const x=p[0]-T.tx,z=p[1]-T.tz;return[T.a*x+T.b*z,-T.b*x+T.a*z];};
 for(const f of d.floors.filter(f=>['B1','1F','2F'].includes(f.label)))for(const door of f.doors){const[a,b]=door.line.map(dr);assert(Math.min(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))<.011,'door square in its wall '+f.label+' '+door.name+' '+a.map(v=>v.toFixed(2)));}
 assert(b1.doors.some(q=>q.raise===.8)&&b1.lintels.some(l=>l[4]===.8),'doors on the stage-height floor are raised');
 // no door standing in front of another (B1 甲梯 had a drawn and a hand-placed door in one opening)
 for(const f of d.floors.filter(f=>['B1','1F','2F'].includes(f.label)))for(let i=0;i<f.doors.length;i++)for(let j=i+1;j<f.doors.length;j++){const[a,b]=f.doors[i].line.map(dr),[c,e]=f.doors[j].line.map(dr);const vert=Math.abs(a[0]-b[0])<.02&&Math.abs(c[0]-e[0])<.02,hor=Math.abs(a[1]-b[1])<.02&&Math.abs(c[1]-e[1])<.02;
  const ov=vert?Math.min(Math.max(a[1],b[1]),Math.max(c[1],e[1]))-Math.max(Math.min(a[1],b[1]),Math.min(c[1],e[1])):hor?Math.min(Math.max(a[0],b[0]),Math.max(c[0],e[0]))-Math.max(Math.min(a[0],b[0]),Math.min(c[0],e[0])):-1;
  const gap=vert?Math.abs(a[0]-c[0]):hor?Math.abs(a[1]-c[1]):9;assert(!(ov>.3&&gap<.6),'doors stacked '+f.label+' '+f.doors[i].name+'/'+f.doors[j].name);}
 // sealed B06 / B07 doors, closed little 蓄水池 room beside 丁梯, its interior cleared
 for(const y of[28.6,29.2,29.8])assert(b1.walls.some(r=>rect(r,53.35,y)),'B07 door sealed at y '+y);
 for(const y of[30.9,31.3])assert(b1.walls.some(r=>rect(r,53.3,y)),'B06 door sealed at y '+y);
 assert(!b1.doors.some(q=>{const[a]=q.line.map(dr);return Math.abs(a[0]-53.3)<.2&&a[1]>28&&a[1]<31.7;}),'no B06/B07 door left to walk through');
 assert(b1.doorLeaves.some(l=>l[0]<45&&l[2]>43.9&&l[1]<10.9&&l[3]>10.4),'小蓄水池室 door is a closed leaf');
 assert(!b1.walls.some(r=>r[0]>42&&r[2]<44.3&&r[1]>5&&r[3]<10),'小蓄水池室 interior walls cleared');
 // slanted 1F walls round the stage void are rotated boxes now; the plan draws two, and the stage-edge line at (5.9,25.7) is not a wall (2026-12-23)
 assert(f1.diagWalls.filter(w=>w.a[0]<10).length===2&&f1.diagWalls.filter(w=>w.a[0]<10).every(w=>w.top==null),'1F stage void rim is smooth');
}
// 2026-11-25: floor containment — low partitions never reach below their own floor; door frames meet walls.
{const f1=d.floors.find(f=>f.label==='1F');const st=f1.sills.filter(q=>q.rect[0]>=21.4&&q.rect[2]<=26.4&&q.rect[1]>=46.2&&q.rect[3]<=55.0&&q.top<2.0);assert(st.length>3&&st.every(q=>q.low===true),'己梯旁廁所隔間 stand on the 1F floor, not in B1');}
for(const f of d.floors)for(const q of f.sills)if(q.top<2.0&&q.rect[0]>20&&q.rect[0]<45&&q.rect[1]>46&&q.rect[1]<50&&f.label==='1F')assert(q.low===true,'interior partition '+q.rect);

// 2026-12-23 (user: 1F walls too white, walls misread): text, dimension lines and door leaves are not walls; corridor windows are windows; 1F has the matt paint.
{const f1=d.floors.find(f=>f.label==='1F'),at=(x,y)=>f1.walls.some(r=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]);
 for(let y=12;y<=18.8;y+=.1)assert(!at(44.3,y),'1F north corridor: no wall from the 464／528 dimension text at y '+y.toFixed(1));
 for(const [x,y]of[[37.6,65.2],[43.2,61],[59.8,20.65],[61.5,30.3],[29.6,23.8],[29.6,37.4],[56.05,44.9],[18,15.85]])assert(!at(x,y),`misread wall is gone at ${x},${y}`);
 for(const [x,y]of[[36.4,54],[53.27,53.4],[53.25,45.8],[44.57,45.6],[26.4,40.5],[21.5,46.5]])assert(at(x,y)||f1.windows.some(w=>w.inner&&Math.abs(w.a[0]-x)<.2&&y>w.a[1]&&y<w.b[1]),`drawn wall or column stands at ${x},${y}`);
 const inner=f1.windows.filter(w=>w.inner);assert(inner.length>=40,'corridor windows '+inner.length);
 for(const w of inner){const m=[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2],on=q=>m[0]>=q.rect[0]&&m[0]<=q.rect[2]&&m[1]>=q.rect[1]&&m[1]<=q.rect[3];
  assert(f1.sills.some(q=>q.low&&on(q))&&f1.heads.some(on)&&!at(...m),'window has a blocking sill on its own floor, a head and no wall in it '+m);}
 assert.deepEqual(d.finish.paint.floors,['B1','1F','2F','3F','4F','5F','6F','7F','8F']);const lum=parseInt(d.finish.paint.color.slice(1,3),16);assert(lum>200&&lum<228,'off-white, not white');}
// 2026-12-23: 2F terrace tiles are separate (daylight material), and together with the indoor tiles cover the whole slab.
{const f=d.floors.find(q=>q.label==='2F'),A=ts=>ts.reduce((n,[a,b,c])=>n+Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2,0);assert(A(f.outdoorTriangles)>80);assert(Math.abs(A(f.tileTriangles)+A(f.outdoorTriangles)-A(f.slabTriangles))<.1,'2F tiles cover the slab');}
// 2026-12-23 (user: facade windows as drawn): the narrow pairs beside the columns, the 721 corner window, no window on a column, and nothing solid behind the glass.
{const F=l=>d.floors.find(f=>f.label===l),outer=f=>f.windows.filter(w=>!w.inner),at=(f,x,y)=>outer(f).some(w=>x>=Math.min(w.a[0],w.b[0])-.6&&x<=Math.max(w.a[0],w.b[0])+.6&&y>=Math.min(w.a[1],w.b[1])-.05&&y<=Math.max(w.a[1],w.b[1])+.05);
 for(const [l,x,y]of[['3F',53.25,15.05],['3F',53.25,16.3],['3F',64.46,34.85],['3F',64.46,36.1],['4F',33.31,25.45],['7F',61.3,20.9],['7F',61.3,25.05],['1F',47.98,9.3]])assert(at(F(l),x,y),`${l} drawn facade window at ${x},${y}`);
 for(const [l,x,y]of[['3F',53.25,15.68],['3F',64.46,35.48],['4F',33.31,26.07],['3F',48,6]])assert(!at(F(l),x,y),`${l} no facade window at ${x},${y}`);
 for(const f of d.floors)for(const w of outer(f)){if(Math.abs(w.normal[0]*w.normal[1])>.1)continue;const x=(w.a[0]+w.b[0])/2,y=(w.a[1]+w.b[1])/2;for(const q of[.01,.15,.35])assert(!f.walls.some(r=>x-w.normal[0]*q>r[0]&&x-w.normal[0]*q<r[2]&&y-w.normal[1]*q>r[1]&&y-w.normal[1]*q<r[3]),`${f.label} wall behind the facade window at ${x},${y}`);}}
// 2026-12-23 (user: 1F walls still misread): second audit against the sheet, room by room.
{const f=d.floors.find(q=>q.label==='1F'),hit=(L,x,y)=>L.some(r=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]),at=(x,y)=>hit(f.walls,x,y),glazed=(x,y)=>f.windows.some(w=>w.inner&&x>=Math.min(w.a[0],w.b[0])-.1&&x<=Math.max(w.a[0],w.b[0])+.1&&y>=Math.min(w.a[1],w.b[1])-.1&&y<=Math.max(w.a[1],w.b[1])+.1);
 for(const [x,y,n]of[[62.5,55.2,'109 / 乙梯'],[45.2,10.76,'113-2 / 丁梯'],[14,20.78,'演講廳 north'],[44.46,54,'behind the water dispenser'],[61.05,20.5,'arcade column']])assert(at(x,y),'1F drawn wall: '+n);
 for(const [x,y,n]of[[37.95,30.7,'108 tier line'],[37.95,40.05,'108 tier line'],[23.25,21.1,'演講廳 tier line'],[53.5,47.2,'hydrant box'],[6.2,26,'stage edge'],[61.45,23,'arcade'],[62.5,25.95,'arcade'],[64.4,30,'arcade']])assert(!at(x,y)&&!hit(f.blockOnly,x,y),'1F nothing drawn: '+n);
 for(const [x,y,n]of[[37.5,64.33,'main entrance west'],[43.5,64.33,'main entrance east'],[59.15,23,'郵局'],[27.4,40.22,'114'],[44.58,45.7,'106-2'],[35.05,35.5,'放映室'],[17.5,48.09,'己梯 north']])assert(glazed(x,y)&&!at(x,y),'1F drawn glazing: '+n);
 const mids=f.doors.filter(q=>q.drawing).map(q=>[0,1].map(i=>(q.drawing[0][i]+q.drawing[1][i])/2));
 assert(mids.some(m=>Math.abs(m[0]-44.57)<.1&&Math.abs(m[1]-10.1)<.2)&&!mids.some(m=>m[0]>44.9&&m[0]<45.6&&m[1]>10&&m[1]<11),'丁梯 1F door is in its west wall');
 assert(!mids.some(m=>m[0]>16.3&&m[0]<18.7&&Math.abs(m[1]-48.1)<.3),'no door north of 己梯: the sheet draws a window');
 assert(f.swingDoors.every(q=>Boolean(q.locked)===(Math.abs(q.a[0]-11.49)<.1))&&f.swingDoors.filter(q=>Math.abs(q.a[1]-15.74)<.1).length===2&&f.swingDoors.filter(q=>Math.abs(q.a[1]-64.35)<.1).length===2&&f.swingDoors.filter(q=>Math.abs(q.a[0]-59.15)<.1).map(q=>Boolean(q.single)).join()==='true,false,true'&&at(27.5,15.75)&&at(32.2,15.75),'glass entrance doors as drawn (north between plain walls)');
 for(const [x,y]of[[29.84,15.74],[40.41,64.35],[59.15,27.45],[59.15,29.12]])assert(hit(f.doorPosts,x,y),'drawn door post at '+x);
 for(const [x,y]of[[26.4,55.4],[26.4,57.6],[21.5,55.2]])assert(at(x,y),'drawn column at '+x+','+y);
 assert(!mids.some(m=>m[0]>8.7&&m[0]<16&&Math.abs(m[1]-46.4)<.3),'no door frame left inside 全家超商B區');
 for(const [x,y]of[[61.28,21],[61.28,25]])assert(f.furniture.some(q=>q.room==='騎樓'&&hit([q.r],x,y)&&q.y[0]===0),'arcade edge is closed up to the sidewalk at '+x+','+y);
 // no wall may stand in an open doorway (6F 611 and 8F 811 were half blocked)
 for(const g of d.floors)for(const q of g.doors){if(!q.drawing)continue;const[a,b]=q.drawing,ax=Math.abs(a[0]-b[0])>Math.abs(a[1]-b[1])?0:1,o=1-ax,c=(a[o]+b[o])/2,l=Math.min(a[ax],b[ax]),h=Math.max(a[ax],b[ax]);
  if(g.doorLeaves.some(r=>r[ax]<h&&r[ax+2]>l&&r[o]-.05<c&&r[o+2]+.05>c))continue;let best=0,run=0;for(let t=l;t<=h;t+=.02){const w=[...g.walls,...g.blockOnly].some(r=>r[ax]<=t&&t<=r[ax+2]&&r[o]<=c&&c<=r[o+2]);run=w?0:run+.02;best=Math.max(best,run);}
  assert(best>=Math.min(.75,(h-l)*.85)-.03,g.label+' doorway blocked: '+q.name+' '+best.toFixed(2));}
 for(const l of['2F','5F','6F']){const g=d.floors.find(q=>q.label===l);assert(hit(g.walls,62.5,55.2),l+' wall north of 乙梯');}}
// 2026-12-23 (3F–8F): windows, columns, wall ends and doors follow the sheets; 5F/6F are registered on the shared columns.
{const want={'3F':[50,38],'4F':[49,42],'5F':[47,36],'6F':[48,35],'7F':[41,37],'8F':[42,33]};for(const f of d.floors.filter(f=>want[f.label])){const at=(x,y)=>f.walls.some(r=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]),inner=f.windows.filter(w=>w.inner);
 assert(inner.length>=want[f.label][0]&&f.doors.length>=want[f.label][1],f.label+' windows/doors '+inner.length+'/'+f.doors.length);assert.equal(f.exits.length,0,f.label+' no door through the facade');
 for(const w of inner){const m=[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2],on=q=>m[0]>=q.rect[0]&&m[0]<=q.rect[2]&&m[1]>=q.rect[1]&&m[1]<=q.rect[3];assert(f.sills.some(q=>q.low&&on(q))&&f.heads.some(on)&&!at(...m),f.label+' window at '+m);}
 for(const [x,y] of [[41.7,15.7],[41.7,26.05],[53.25,35.5],[53.25,40.5],[53.25,50.3],[53.25,55.25],[44.6,55.25],[48.95,55.25],[31.4,55.25],[26.4,55.25],[36.2,55.25],[56.25,54.76],[44.43,53.8]])assert(at(x,y),f.label+' column or wall at '+x+','+y);
 for(const dr of f.doors){const p=dr.drawing,m=[(p[0][0]+p[1][0])/2,(p[0][1]+p[1][1])/2];assert(!at(...m),f.label+' door blocked '+dr.name);}}
 const f=l=>d.floors.find(q=>q.label===l),at=(l,x,y)=>f(l).walls.some(r=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]);
 assert(!at('3F',43.95,15.8)&&!at('3F',36.6,49.2)&&!at('8F',24.35,60.5)&&!at('8F',33,66.2),'lettering, stair marks and 803 platform are not walls');assert(at('5F',41.7,30.36)&&at('8F',56.3,45.4)&&at('8F',56.2,30.45),'518 facade, 808/810 and 812/813 walls');assert(at('5F',45,10.75),'the wall between 524 and the stair stands behind its door');for(const [l,n,x,y] of [['5F','524',44.5,11.2],['8F','808',55.7,45.9],['8F','808',55.7,53.7],['4F','419',55.8,44.7]])assert(f(l).doors.some(q=>q.name===n&&Math.hypot((q.drawing[0][0]+q.drawing[1][0])/2-x,(q.drawing[0][1]+q.drawing[1][1])/2-y)<.3),l+' '+n+' door');}
// 2026-12-23 (2F, sheet without layers): corridor windows read from the window symbol; label strokes and dashed equipment boxes are not walls; two columns are whole.
{const f=d.floors.find(q=>q.label==='2F'),at=(x,y)=>f.walls.some(r=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]),inner=f.windows.filter(w=>w.inner);assert(inner.length>=42,'2F corridor windows '+inner.length);
 for(const w of inner){const m=[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2],on=q=>m[0]>=q.rect[0]&&m[0]<=q.rect[2]&&m[1]>=q.rect[1]&&m[1]<=q.rect[3];assert(f.sills.some(q=>q.low&&on(q))&&f.heads.some(on)&&!at(...m),'2F window at '+m);}
 for(const [x,y]of[[32.35,55.45],[46.6,23.6],[46.6,20.85],[16.5,46.6],[44.42,16]])assert(!at(x,y),`2F stray wall at ${x},${y}`);
 for(const [x,y]of[[31.45,55.5],[53.3,55.5],[31.45,55],[42.1,16],[53.3,40.5]])assert(at(x,y),`2F column missing at ${x},${y}`);
 assert(f.sills.some(q=>44.58>=q.rect[0]&&44.58<=q.rect[2]&&16>=q.rect[1]&&16<=q.rect[3]),'216 corridor wall has no hole at y16');}
// 2026-12-23 (user): the two toilet blocks are the same on 2F–8F; 1F and B1 use the same fittings and the drawn entrances. Every room
// and a stall of every row can be walked into from the lobby west of 乙梯 / the 1F corridor, and each 男廁 has its 無障礙小便斗 between two handrails.
{const {createPlanSurface,ZHILI_OSM}=await import('../buildings/zhili/interior.js'),flat={platformHeight:()=>0,height:()=>0};
 const surf=createPlanSurface({places:[{osm:ZHILI_OSM}],buildings:[],zhiliInterior:d},flat,ZHILI_OSM),T=d.transform,W=(x,y)=>[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz];
 const typical=[[39,6.3],[39,8.8],[60.4,62],[62.7,60.6],[62.9,63.3],[37.5,5.35],[36.2,5.4],[36.2,9.8],[38.7,9.85],[59.6,62],[63.7,60.75]],
  spots={B1:[[4,16.7],[4,19.5],[62.5,59.8],[61.5,63],[2.1,17.4],[2.4,18.8],[61.7,60.8],[63.75,62.4]],'1F':[...typical,[23.2,52],[24.5,50],[22.4,50.8],[25.4,52.05]]},
  want={B1:[{squat:10,vanity:4,mop:2,'urinal-a':2,urinal:5,loop:4},11,4],'1F':[{squat:16,seat:3,grab:6,vanity:6,'urinal-a':3,urinal:9,loop:6,mop:2},20,6]},
  count=f=>f.furniture.filter(q=>q.wc).reduce((o,q)=>(o[q.wc]=(o[q.wc]||0)+1,o),{}),mid=q=>[(q.r[0]+q.r[2])/2,(q.r[1]+q.r[3])/2];
 for(const fl of d.floors){const [fix,stalls,entrances]=want[fl.label]||[{squat:9,seat:3,grab:6,vanity:4,'urinal-a':2,urinal:6,loop:4,mop:2},13,4],goal=spots[fl.label]||typical;
  assert.deepEqual(count(fl),fix,'toilet fixtures '+fl.label);assert.equal(fl.toilets.doors.length,stalls);assert.equal(fl.doors.filter(q=>q.kind==='toilet').length,entrances,'toilet entrances '+fl.label);
  const rails=fl.furniture.filter(q=>q.wc==='loop').map(mid),seats=fl.furniture.filter(q=>q.wc==='seat').map(mid),bars=fl.furniture.filter(q=>q.wc==='grab').map(mid),near=(p,l,r)=>l.filter(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<r).length;
  for(const q of fl.furniture)if(q.wc==='urinal-a')assert.equal(near(mid(q),rails,.45),2,'handrails on both sides of the accessible urinal '+fl.label);
  for(const s of seats)assert.equal(near(s,bars,.75),2,'handrails on both sides of the seat toilet '+fl.label);
  const st=.1,q=fl.label==='B1'?[[600,565],[72,175]]/* the 乙梯 hall: B01 beside it is closed (user 2026-12-27) */:[[560,570]],seen=new Set(q.map(String)),y=fl.level+.08,left=new Set(goal.map((_,i)=>i));
  for(let i=0;i<q.length&&left.size;i++){const[a,b]=q[i];for(const k of left)if(Math.hypot(a*st-goal[k][0],b*st-goal[k][1])<.35)left.delete(k);
   for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const c=a+dx,e=b+dy,k=c+','+e;if(seen.has(k))continue;seen.add(k);const[x,z]=W(c*st,e*st),h=surf.supportAt(x,z,y);if(h===null||Math.abs(h-y)>.02||surf.blocked(x,z,.3,h))continue;q.push([c,e]);}}
  assert.equal(left.size,0,fl.label+' toilets reachable, missing '+[...left].map(k=>goal[k]));
  if(fl.label!=='B1')assert(fl.stairs.filter(s=>s.id==='乙梯').every(s=>s.rect[3]<=58.3),'乙梯 stays out of the 女廁 '+fl.label);}
 // The neighbouring classrooms keep their own doors beside the north 男廁.
 for(const [f,n] of [['1F','112'],['2F','215'],['3F','318'],['4F','430'],['5F','522'],['6F','618'],['7F','720'],['8F','816']])assert(d.floors.find(q=>q.label===f).doors.some(q=>q.label.startsWith(n)&&Math.abs(q.drawing[0][0]-42.1)<.2),'classroom door '+n);}
// East forecourt (user 2026-12-23): 1F-level tiles, then four even risers up to the higher S05 sidewalk, which is cut out there.
{const s=d.site,tri=(t,x,y)=>{const[a,b,c]=t,k=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]),u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/k,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/k;return u>=-1e-9&&v>=-1e-9&&u+v<=1+1e-9?u*a[2]+v*b[2]+(1-u-v)*c[2]:null;};
 const {createTerrain}=await import('../terrain.js'),{createRoadNetwork}=await import('../roads.js'),{createSidewalkSurface}=await import('../sidewalk-surface.js'),{sidewalkPlan}=await import('../data/sidewalk-plan.js');
 const c=read('data/campus.json'),terrain=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection}),n=createRoadNetwork(c.roads,terrain.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true}),walk=createSidewalkSurface(n,sidewalkPlan);
 const base=terrain.platformHeight(c.places.find(p=>p.osm===444867693)),T=d.transform,W=(x,y)=>[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz];
 for(let x=61.2;x<65.6;x+=.1)for(let y=25;y<30.5;y+=.1){if(ringDistance(...W(x,y),s.sidewalkCut)>0)continue;   // nothing left open where the sidewalk gives way
  assert(walk.heightAt(...W(x,y))===null,'paving inside the cut');const kerb=[...s.boxes,...d.floors[1].furniture].some(b=>b.r&&inRect([x,y],[b.r[0]-.011,b.r[1]-.011,b.r[2]+.011,b.r[3]+.011])),slab=d.floors[1].slabTriangles.some(t=>ringDistance(...W(x,y),t)<.011);
  assert(kerb||slab||s.walk.some(t=>tri(t,x,y)!==null||tri(t,x-.02,y)!==null)||d.floors[1].walls.some(w=>inRect([x,y],w)),'open gap in the forecourt at '+x.toFixed(2)+','+y.toFixed(2));}
 for(const y of[25.4,26.5,28,29.5,30.1]){const k=(y-25.08)/5.24,line=(a,b)=>a+(b-a)*k,xs=[line(63.46,64.39),line(63.855,64.79),line(64.235,65.16),line(64.615,65.545)],h=[0];
  for(let i=0;i<3;i++)h.push(s.walk.map(t=>tri(t,(xs[i]+xs[i+1])/2,y)).find(v=>v!==null));
  h.push(walk.heightAt(...W(xs[3]+.03,y))-base);assert.equal(walk.heightAt(...W(xs[3]-.05,y)),null,'no sidewalk over the stair');assert.equal(walk.heightAt(...W(62.5,y)),null,'no sidewalk over the forecourt');
  const rise=h.slice(1).map((v,i)=>v-h[i]);assert(Math.min(...rise)>.04&&Math.max(...rise)<.17&&Math.max(...rise)-Math.min(...rise)<.03,'even risers up to the sidewalk at y'+y+': '+rise.map(v=>v.toFixed(3)));}}
console.log('PASS: Zhili B1–8F interior, B1–8F toilets reachable, stacked four-core stairwells reaching every floor, stair openings, doors for numbered rooms',{treads,doors});
