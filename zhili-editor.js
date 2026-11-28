// 致理大樓牆門編輯：在原圖上補牆、開門、打通牆、清除範圍，匯出調整檔交由 scripts/apply-zhili-edits.py
// 併入 buildings/zhili/overrides.json（座標＝plan.json 的圖面公尺）。
const FLOORS=['B1','1F','2F'];
const SEG={wall:{color:'#3b6cff',label:'補牆'},door:{color:'#22c55e',label:'開門'},open:{color:'#ffa94d',label:'打通'}};
const RECT={clear:{color:'#e5e7eb',label:'清除範圍'},nodoor:{color:'#9ca3af',label:'無門範圍'},noexit:{color:'#9ca3af',label:'無出口範圍'},fixture:{color:'#c4b5fd',label:'設備'}};
const STORE_KEY='nknu-zhili-edits-v1';
const $=id=>document.getElementById(id);
const cv=$('cv'),ctx=cv.getContext('2d');
let meta,overrides,interior,imgs={},floor='1F',edits=[],origin=new Map(),extra=[];
let view={x:0,y:0,s:20},tool='sel',sel=null,handle=null,drag=null,pending=null,measure=[],undoStack=[],redoStack=[];
const clone=o=>JSON.parse(JSON.stringify(o));
const r2=v=>Math.round(v*100)/100;
const isSeg=e=>e.kind in SEG,isRect=e=>e.kind in RECT;
const editable=e=>isSeg(e)||e.kind==='clear'||e.kind==='nodoor'||e.kind==='noexit';
const sig=e=>JSON.stringify(e);
const newId=()=>'ed-'+Math.random().toString(36).slice(2,12)+Date.now().toString(36).slice(-4);

function buildOrigin(list){const m=new Map();for(const e of list){if(!m.has(e.id))m.set(e.id,[]);m.get(e.id).push(sig(e));}return m;}
const isOrig=e=>origin.has(e.id)&&origin.get(e.id).includes(sig(e));
function snapshot(){return JSON.stringify(edits);}
function pushUndo(){undoStack.push(snapshot());if(undoStack.length>200)undoStack.shift();redoStack=[];}
function save(){try{localStorage.setItem(STORE_KEY,JSON.stringify(exportData()));}catch(e){}}
const toScreen=(x,y)=>[(x-meta.bounds[0])*view.s+view.x,(y-meta.bounds[1])*view.s+view.y];
const toPlan=(sx,sy)=>[(sx-view.x)/view.s+meta.bounds[0],(sy-view.y)/view.s+meta.bounds[1]];
const snapV=v=>$('snap').checked?Math.round(v/0.05)*0.05:v;
const snapP=p=>[r2(snapV(p[0])),r2(snapV(p[1]))];

function fit(){const [x0,y0,x1,y1]=meta.bounds,w=cv.clientWidth,h=cv.clientHeight,s=Math.min(w/(x1-x0),h/(y1-y0));view={s,x:(w-(x1-x0)*s)/2,y:(h-(y1-y0)*s)/2};}
function resize(){const r=cv.parentElement.getBoundingClientRect(),d=devicePixelRatio||1;cv.width=r.width*d;cv.height=r.height*d;draw();}

function floorEdits(){return edits.filter(e=>e.floor===floor);}
function segDist(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy;let t=L?((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);}
function hitEdit(sx,sy){
  const p=toPlan(sx,sy),tol=9/view.s;let best=null,bd=1e9;
  for(const e of floorEdits()){
    if(!editable(e))continue;
    if(isSeg(e)&&!$('showEdits').checked)continue;if(!isSeg(e)&&!$('showRects').checked)continue;
    let d;
    if(isSeg(e))d=segDist(p,e.a,e.b);
    else{const[x0,y0,x1,y1]=e.rect;const inx=p[0]>=x0&&p[0]<=x1&&p[1]>=y0&&p[1]<=y1;const bx=Math.min(Math.abs(p[0]-x0),Math.abs(p[0]-x1)),by=Math.min(Math.abs(p[1]-y0),Math.abs(p[1]-y1));d=inx?Math.min(bx,by)*0.5+tol*0.4:Math.min(Math.hypot(Math.max(x0-p[0],0,p[0]-x1),Math.max(y0-p[1],0,p[1]-y1)),1e9);}
    if(d<tol&&d<bd){bd=d;best=e;}
  }
  return best;
}
function handlesOf(e){return isSeg(e)?[e.a,e.b]:[[e.rect[0],e.rect[1]],[e.rect[2],e.rect[1]],[e.rect[2],e.rect[3]],[e.rect[0],e.rect[3]]];}
function hitHandle(sx,sy){if(!sel)return null;const hs=handlesOf(sel);for(let i=0;i<hs.length;i++){const[x,y]=toScreen(...hs[i]);if(Math.hypot(sx-x,sy-y)<10)return i;}return null;}
function setHandle(e,i,p,anchor){
  if(isSeg(e)){(i?e.b:e.a).splice(0,2,...p);return;}
  e.rect=[Math.min(anchor[0],p[0]),Math.min(anchor[1],p[1]),Math.max(anchor[0],p[0]),Math.max(anchor[1],p[1])].map(r2);
}
function cornerAnchor(e,i){const r=e.rect,c=[[2,3],[0,3],[0,1],[2,1]][i];return[r[c[0]],r[c[1]]];}

function draw(){
  const d=devicePixelRatio||1;ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,cv.clientWidth,cv.clientHeight);
  const [x0,y0,x1,y1]=meta.bounds,img=imgs[floor];
  if(img){const[sx,sy]=toScreen(x0,y0);ctx.globalAlpha=$('opacity').value/100;ctx.drawImage(img,sx,sy,(x1-x0)*view.s,(y1-y0)*view.s);ctx.globalAlpha=1;}
  if($('showBuilt').checked){const f=interior.floors.find(f=>f.label===floor);if(f){ctx.fillStyle='#e0303055';for(const r of f.walls){const[ax,ay]=toScreen(r[0],r[1]),[bx,by]=toScreen(r[2],r[3]);ctx.fillRect(ax,ay,bx-ax,by-ay);}}}
  for(const e of floorEdits()){
    const changed=!isOrig(e),s=sel===e;
    if(isSeg(e)){
      if(!$('showEdits').checked)continue;const c=SEG[e.kind].color;
      const[ax,ay]=toScreen(...e.a),[bx,by]=toScreen(...e.b);ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);
      ctx.lineWidth=(s?5:3)+(changed?1:0);ctx.strokeStyle=changed?lighten(c):c;ctx.setLineDash(e.kind==='open'?[8,5]:[]);ctx.stroke();ctx.setLineDash([]);
      if(changed){ctx.fillStyle='#ffd43b';ctx.font='11px system-ui';ctx.fillText('新',(ax+bx)/2+4,(ay+by)/2-4);}
    }else if(isRect(e)){
      if(!$('showRects').checked)continue;const[ax,ay]=toScreen(e.rect[0],e.rect[1]),[bx,by]=toScreen(e.rect[2],e.rect[3]);
      ctx.fillStyle=RECT[e.kind].color+(e.kind==='fixture'?'44':'22');ctx.fillRect(ax,ay,bx-ax,by-ay);ctx.lineWidth=s?3:1.2;ctx.strokeStyle=changed?'#ffd43b':RECT[e.kind].color;ctx.setLineDash([4,3]);ctx.strokeRect(ax,ay,bx-ax,by-ay);ctx.setLineDash([]);
    }
  }
  if(sel&&floorEdits().includes(sel)){handlesOf(sel).forEach(p=>{const[x,y]=toScreen(...p);ctx.beginPath();ctx.arc(x,y,6,0,7);ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='#000';ctx.lineWidth=1;ctx.stroke();});}
  if(pending){const[ax,ay]=toScreen(...pending.a);ctx.fillStyle='#ffd43b';ctx.beginPath();ctx.arc(ax,ay,5,0,7);ctx.fill();if(pending.cur){const[bx,by]=toScreen(...pending.cur);ctx.strokeStyle='#ffd43b';ctx.lineWidth=2;ctx.setLineDash([6,4]);if(pending.rect)ctx.strokeRect(ax,ay,bx-ax,by-ay);else{ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();}ctx.setLineDash([]);}}
  if(measure.length){ctx.fillStyle=ctx.strokeStyle='#ffd43b';ctx.lineWidth=2;measure.forEach((p,i)=>{const[x,y]=toScreen(...p);ctx.beginPath();ctx.arc(x,y,4,0,7);ctx.fill();if(i){const[x0_,y0_]=toScreen(...measure[0]);ctx.beginPath();ctx.moveTo(x0_,y0_);ctx.lineTo(x,y);ctx.stroke();}});}
  panel();
}
function lighten(c){return {'#3b6cff':'#7aa2ff','#22c55e':'#6ee79a','#ffa94d':'#ffd08a'}[c]||c;}

function label(e){return (SEG[e.kind]||RECT[e.kind]||{label:e.kind}).label;}
function panel(){
  if(sel&&floorEdits().includes(sel)){
    const len=isSeg(sel)?Math.hypot(sel.b[0]-sel.a[0],sel.b[1]-sel.a[1]):null;
    $('sel').className='box';$('sel').innerHTML=`<b>${label(sel)}</b>（${floor}）${!origin.has(sel.id)?' <span class="ok">新增</span>':!isOrig(sel)?' <span class="warn">已修改</span>':''}<br>`+(isSeg(sel)?`從 (${sel.a.join(', ')}) 到 (${sel.b.join(', ')})<br>長 ${len.toFixed(2)} m${sel.kind==='door'?'（門寬）':''}`:`範圍 ${sel.rect.join(', ')}<br>${(sel.rect[2]-sel.rect[0]).toFixed(2)} × ${(sel.rect[3]-sel.rect[1]).toFixed(2)} m`)+(sel.note?`<br><span class="dim">${sel.note}</span>`:'');
  }else{$('sel').className='box dim';$('sel').textContent='點一下線條或範圍';}
  const c=changes();$('changes').className='box '+(c.n?'':'dim');
  $('changes').innerHTML=c.n?`新增 ${c.add.length}、修改 ${c.upd.length}、刪除 ${c.del.length}<br>`+[...c.add.map(e=>'＋'+e.floor+label(e)),...c.upd.map(e=>'～'+e.floor+label(e)),...c.del.map(id=>'－'+id)].join('、'):'尚未修改';
}
function changes(){
  const cur=new Map(edits.map(e=>[e.id,e])),add=[],upd=[],del=[];
  for(const e of edits){if(!origin.has(e.id))add.push(e);else if(!isOrig(e))upd.push(e);}
  for(const id of origin.keys())if(!cur.has(id))del.push(id);
  return{add,upd,del,n:add.length+upd.length+del.length};
}
function exportData(){const c=changes();return{format:'nknu-zhili-edits',version:1,building:'zhili',savedAt:new Date().toISOString(),units:'圖面公尺（plan.json）',ops:[...c.add.map(e=>({op:'add',edit:e})),...c.upd.map(e=>({op:'update',edit:e})),...c.del.map(id=>({op:'delete',id}))]};}
function importOps(data){
  if(!data||data.format!=='nknu-zhili-edits'||data.building!=='zhili')throw new Error('不是致理的調整檔');
  pushUndo();let n=0;
  for(const o of data.ops||[]){
    if(o.op==='delete'){const i=edits.findIndex(e=>e.id===o.id);if(i>=0){edits.splice(i,1);n++;}}
    else if(o.op==='add'||o.op==='update'){const i=edits.findIndex(e=>e.id===o.edit.id);if(i>=0)edits[i]=o.edit;else edits.push(o.edit);n++;}
  }
  return n;
}
function status(t){$('status').textContent=t;}

// ---- 互動 ----
function setTool(t){
  tool=t;pending=null;measure=[];
  for(const id of ['sel','wall','door','open','clear','measure'])$('t-'+id).classList.toggle('on',id===t);
  const msg={sel:'拖曳線端點／範圍角點調整；拖曳線身整條移動；滾輪縮放，拖曳空白處平移',wall:'補牆：點起點，再點終點',door:'開門：點門的一端，再點另一端（沿著牆）',open:'打通：點起點，再點終點（把這段牆去掉）',clear:'清除範圍：按住拖曳一個矩形（範圍內自動生成的牆會被清除）',measure:'量測：點兩個點'}[t];
  $('hint').textContent=msg;cv.style.cursor=t==='sel'?'default':'crosshair';draw();
}
function constrain(a,p){if(!$('axis').checked)return p;const dx=Math.abs(p[0]-a[0]),dy=Math.abs(p[1]-a[1]);if(dy<0.15&&dx>dy)return[p[0],a[1]];if(dx<0.15&&dy>dx)return[a[0],p[1]];return p;}
function addEdit(e){pushUndo();e.id=newId();e.floor=floor;edits.push(e);sel=e;save();}
cv.addEventListener('pointerdown',ev=>{
  cv.setPointerCapture(ev.pointerId);const r=cv.getBoundingClientRect(),sx=ev.clientX-r.left,sy=ev.clientY-r.top,p=snapP(toPlan(sx,sy));
  if(tool==='measure'){if(measure.length>=2)measure=[];measure.push(p);showMeasure();draw();return;}
  if(tool==='wall'||tool==='door'||tool==='open'){
    if(!pending){pending={a:p,cur:p};}
    else{const b=constrain(pending.a,p);if(Math.hypot(b[0]-pending.a[0],b[1]-pending.a[1])>=0.1)addEdit({kind:tool,a:pending.a,b:b.map(r2)});pending=null;}
    draw();return;
  }
  if(tool==='clear'){pending={a:p,cur:p,rect:true};draw();return;}
  const h=hitHandle(sx,sy);
  if(h!==null){pushUndo();handle=h;drag={mode:'handle',anchor:isRect(sel)?cornerAnchor(sel,h):null};}
  else{const e=hitEdit(sx,sy);
    if(e){sel=e;pushUndo();drag={mode:'move',start:p,orig:clone(e)};}
    else{sel=null;drag={mode:'pan',sx,sy,vx:view.x,vy:view.y};}}
  draw();
});
cv.addEventListener('pointermove',ev=>{
  const r=cv.getBoundingClientRect(),sx=ev.clientX-r.left,sy=ev.clientY-r.top,p=snapP(toPlan(sx,sy));
  if(pending){pending.cur=pending.rect?p:constrain(pending.a,p);draw();}
  if(!drag)return;
  if(drag.mode==='handle'){setHandle(sel,handle,p,drag.anchor);draw();}
  else if(drag.mode==='move'){const dx=p[0]-drag.start[0],dy=p[1]-drag.start[1],o=drag.orig;
    if(isSeg(sel)){sel.a=[r2(o.a[0]+dx),r2(o.a[1]+dy)];sel.b=[r2(o.b[0]+dx),r2(o.b[1]+dy)];}else sel.rect=[r2(o.rect[0]+dx),r2(o.rect[1]+dy),r2(o.rect[2]+dx),r2(o.rect[3]+dy)];draw();}
  else{view.x=drag.vx+sx-drag.sx;view.y=drag.vy+sy-drag.sy;draw();}
});
cv.addEventListener('pointerup',ev=>{
  if(tool==='clear'&&pending&&pending.rect){const a=pending.a,b=pending.cur;const rect=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])].map(r2);if(rect[2]-rect[0]>=0.1&&rect[3]-rect[1]>=0.1)addEdit({kind:'clear',rect});pending=null;draw();}
  if(drag&&drag.mode!=='pan'){if(drag.mode==='move'&&sig(sel)===sig(drag.orig))undoStack.pop();else save();}
  drag=null;handle=null;draw();
});
cv.addEventListener('wheel',e=>{e.preventDefault();const r=cv.getBoundingClientRect(),sx=e.clientX-r.left,sy=e.clientY-r.top,p=toPlan(sx,sy),k=Math.exp(-e.deltaY*(e.ctrlKey?0.01:0.0015)),ns=Math.max(4,Math.min(120,view.s*k));view.s=ns;view.x=sx-(p[0]-meta.bounds[0])*ns;view.y=sy-(p[1]-meta.bounds[1])*ns;draw();},{passive:false});
function del(){if(!sel||!floorEdits().includes(sel))return status('請先選取一項');pushUndo();edits.splice(edits.indexOf(sel),1);sel=null;save();draw();}
addEventListener('keydown',e=>{if(/INPUT|TEXTAREA/.test(document.activeElement.tagName))return;
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();del();}
  else if(e.key==='Escape'){pending=null;measure=[];draw();}
  else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?$('redo').click():$('undo').click();}});
function showMeasure(){
  const b=$('measure');b.className='box';
  if(measure.length<2){b.textContent='已點第一點，再點第二點';return;}
  b.innerHTML=`<b>${Math.hypot(measure[1][0]-measure[0][0],measure[1][1]-measure[0][1]).toFixed(2)} m</b>（圖面公尺，1:250 推定比例）`;
}
for(const t of ['sel','wall','door','open','clear','measure'])$('t-'+t).onclick=()=>setTool(t);
$('del').onclick=del;
$('undo').onclick=()=>{if(!undoStack.length)return;redoStack.push(snapshot());edits=JSON.parse(undoStack.pop());sel=null;save();draw();};
$('redo').onclick=()=>{if(!redoStack.length)return;undoStack.push(snapshot());edits=JSON.parse(redoStack.pop());sel=null;save();draw();};
$('reset').onclick=()=>{if(!confirm(`要放棄 ${floor} 的所有修改，還原成目前專案資料嗎？`))return;pushUndo();
  edits=edits.filter(e=>e.floor!==floor);for(const arr of origin.values())for(const s of arr){const o=JSON.parse(s);if(o.floor===floor)edits.push(o);}sel=null;save();draw();};
for(const id of ['opacity','showBuilt','showEdits','showRects'])$(id).oninput=draw;
$('download').onclick=()=>{const d=exportData();if(!d.ops.length)return status('尚未修改任何項目');const t=new Date(),pad=n=>String(n).padStart(2,'0'),name=`zhili-edits-${t.getFullYear()}${pad(t.getMonth()+1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}.json`;
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,1)],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);status(`已下載 ${name}（${d.ops.length} 項），請上傳給 Claude`);};
$('copy').onclick=async()=>{const d=exportData();if(!d.ops.length)return status('尚未修改任何項目');try{await navigator.clipboard.writeText(JSON.stringify(d));status('已複製，貼到對話裡即可');}catch(e){status('瀏覽器不允許複製，請改用「下載調整檔」');}};
$('importBtn').onclick=()=>$('importFile').click();
$('importFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const n=importOps(JSON.parse(await f.text()));save();draw();status(`已匯入 ${n} 項`);}catch(err){status('匯入失敗：'+err.message);}e.target.value='';};
function buildFloorButtons(){const box=$('floors');box.innerHTML='';for(const f of FLOORS){const b=document.createElement('button');b.textContent=f;b.className=f===floor?'on':'';b.onclick=()=>{floor=f;sel=null;pending=null;buildFloorButtons();draw();};box.append(b);}}
addEventListener('resize',resize);

// ---- 啟動 ----
import('./developer-gate.js').then(({requireDeveloper})=>requireDeveloper(async()=>{
  try{
    const get=u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u+' '+r.status);return r.json();});
    [meta,overrides,interior]=await Promise.all([get('buildings/zhili/editor/meta.json'),get('buildings/zhili/overrides.json'),get('buildings/zhili/interior.json')]);
    await Promise.all(FLOORS.map(f=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{imgs[f]=i;ok();};i.onerror=()=>no(new Error(f+' 底圖載入失敗'));i.src=`buildings/zhili/editor/${f}.png`;})));
    edits=clone(overrides.edits);origin=buildOrigin(edits);
    try{const s=localStorage.getItem(STORE_KEY);if(s){const n=importOps(JSON.parse(s));if(n)status(`已還原上次暫存的 ${n} 項修改`);}}catch(e){}
    undoStack=[];buildFloorButtons();resize();fit();setTool('sel');draw();
    window.__zhili={getEdits:()=>edits,exportData,toScreen,get floor(){return floor;},setFloor:f=>{floor=f;draw();}};
  }catch(e){$('hint').textContent='載入失敗：'+e.message+'（請從網站打開，直接雙擊檔案開啟無法讀取資料）';}
}));
