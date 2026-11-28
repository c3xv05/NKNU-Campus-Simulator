// 霽遠樓平面圖編輯：在原圖上拖曳房間／浴室／走廊角點，匯出調整檔交由 scripts/apply-plan-edits.py 套用。
// 座標單位 = 原圖在 180dpi 下的 1 像素（與 buildings/foresight/plan.json 相同）。
const PLAN_URL='buildings/foresight/plan.json';
const IMAGE_URL='buildings/foresight/source/plan-page2-180dpi.png';
const STORE_KEY='nknu-floorplan-edits-foresight-v1';
const DRAWING_M=0.0443; // 原圖上緣標註 1353/810/400 公分量得：約 4.43 公分／單位
const KINDS={
  rooms:{color:'#5aa9ff',label:'寢室'},
  bathrooms:{color:'#47d18c',label:'浴室'},
  corridors:{color:'#ffa94d',label:'走廊'},
  publicSpaces:{color:'#c08bff',label:'公共空間'}
};
const $=id=>document.getElementById(id);
const cv=$('cv'),ctx=cv.getContext('2d');
let plan=null,img=null,items=[],original=new Map();
let view={x:0,y:0,s:1},tool='sel',selected=null,selVertex=null,drag=null,measurePts=[],undoStack=[],redoStack=[];
let baselineWarn=new Set(),warnings=[];
const clone=o=>JSON.parse(JSON.stringify(o));
const round=v=>Math.round(v*10)/10;

function buildItems(){
  items=[];
  plan.rooms.forEach(r=>items.push({kind:'rooms',id:String(r.number),label:String(r.number),polygon:clone(r.polygon),points:r.door?[clone(r.door)]:[],pointNames:['門']}));
  plan.bathrooms.forEach(b=>items.push({kind:'bathrooms',id:b.id,label:b.id.replace(/^(left|right)-/,'$1 '),polygon:clone(b.polygon),points:(b.doors||[]).map(d=>clone(d.at)),pointNames:(b.doors||[]).map(d=>'門(房'+d.room+')')}));
  plan.corridors.forEach((c,i)=>items.push({kind:'corridors',id:String(i),label:'走廊'+(i+1),polygon:clone(c),points:[],pointNames:[]}));
  plan.publicSpaces.forEach(p=>items.push({kind:'publicSpaces',id:p.id,label:p.name||p.id,polygon:clone(p.polygon),points:[],pointNames:[]}));
  original=new Map(items.map(it=>[key(it),geom(it)]));
}
const key=it=>it.kind+':'+it.id;
const geom=it=>JSON.stringify({p:it.polygon,d:it.points});
const isChanged=it=>geom(it)!==original.get(key(it));
const snapshot=()=>JSON.stringify(items.map(it=>({k:key(it),p:it.polygon,d:it.points})));
function restore(s){const m=new Map(JSON.parse(s).map(o=>[o.k,o]));for(const it of items){const o=m.get(key(it));if(o){it.polygon=clone(o.p);it.points=clone(o.d);}}}
function pushUndo(){undoStack.push(snapshot());if(undoStack.length>200)undoStack.shift();redoStack=[];}

// ---- 幾何 ----
function inPoly(p,poly){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const[a,b]=[poly[i],poly[j]];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
function segDist(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy;let t=L?((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));return {d:Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy),t};}
function cross(o,a,b){return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);}
function properCross(a,b,c,d){const e=1e-6,d1=cross(a,b,c),d2=cross(a,b,d),d3=cross(c,d,a),d4=cross(c,d,b);return ((d1>e&&d2<-e)||(d1<-e&&d2>e))&&((d3>e&&d4<-e)||(d3<-e&&d4>e));}
function centroid(poly){let x=0,y=0;for(const p of poly){x+=p[0];y+=p[1];}return [x/poly.length,y/poly.length];}
function area(poly){let s=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];s+=a[0]*b[1]-b[0]*a[1];}return Math.abs(s)/2;}

// ---- 檢查：房間／浴室不可侵入走廊 ----
function computeWarnings(){
  const out=[];const corr=items.filter(i=>i.kind==='corridors');
  for(const it of items){
    if(it.kind!=='rooms'&&it.kind!=='bathrooms')continue;
    for(const c of corr){
      let bad=false;
      for(let i=0;i<it.polygon.length&&!bad;i++){
        const a=it.polygon[i],b=it.polygon[(i+1)%it.polygon.length];
        for(let j=0;j<c.polygon.length;j++){if(properCross(a,b,c.polygon[j],c.polygon[(j+1)%c.polygon.length])){bad=true;break;}}
        // 角點明顯落在走廊內（離邊界 >1.5 單位）
        if(!bad&&inPoly(a,c.polygon)){let m=1e9;for(let j=0;j<c.polygon.length;j++)m=Math.min(m,segDist(a,c.polygon[j],c.polygon[(j+1)%c.polygon.length]).d);if(m>1.5)bad=true;}
      }
      if(bad)out.push({k:key(it)+'|'+key(c),a:it,b:c});
    }
  }
  return out;
}

// ---- 繪製 ----
function resize(){const r=cv.parentElement.getBoundingClientRect(),d=devicePixelRatio||1;cv.width=r.width*d;cv.height=r.height*d;draw();}
function fit(){const w=cv.clientWidth,h=cv.clientHeight,s=Math.min(w/1800,h/1000);view={s,x:(w-1800*s)/2-0*s,y:(h-1000*s)/2-250*s};}
const toScreen=p=>[p[0]*view.s+view.x,p[1]*view.s+view.y];
const toPlan=(sx,sy)=>[(sx-view.x)/view.s,(sy-view.y)/view.s];
function pathPoly(poly){ctx.beginPath();poly.forEach((p,i)=>{const[x,y]=toScreen(p);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();}
const visible=it=>({rooms:$('showRooms'),bathrooms:$('showBaths'),corridors:$('showCorr'),publicSpaces:$('showPub')})[it.kind].checked;
function draw(){
  const d=devicePixelRatio||1;ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,cv.clientWidth,cv.clientHeight);
  if(img){ctx.globalAlpha=$('opacity').value/100;ctx.drawImage(img,view.x,view.y,1800*view.s,1350*view.s);ctx.globalAlpha=1;}
  const order=['publicSpaces','corridors','rooms','bathrooms'];
  const warnKeys=new Set();for(const w of warnings)if(!baselineWarn.has(w.k)){warnKeys.add(key(w.a));warnKeys.add(key(w.b));}
  for(const kind of order)for(const it of items){
    if(it.kind!==kind||!visible(it))continue;
    const c=KINDS[kind].color,sel=selected&&key(selected)===key(it);
    pathPoly(it.polygon);ctx.fillStyle=c+(sel?'55':'28');ctx.fill();
    ctx.lineWidth=sel?3:1.5;ctx.strokeStyle=warnKeys.has(key(it))?'#ff4d4d':c;ctx.setLineDash(isChanged(it)?[6,3]:[]);ctx.stroke();ctx.setLineDash([]);
    const[cx,cy]=toScreen(centroid(it.polygon));ctx.fillStyle='#fff';ctx.font='12px system-ui';ctx.textAlign='center';ctx.fillText(it.label,cx,cy+4);
  }
  if(selected){
    selected.polygon.forEach((p,i)=>{const[x,y]=toScreen(p);ctx.beginPath();ctx.arc(x,y,6,0,7);ctx.fillStyle=selVertex&&selVertex.type==='v'&&selVertex.i===i?'#ffd43b':'#fff';ctx.fill();ctx.strokeStyle='#000';ctx.lineWidth=1;ctx.stroke();});
    selected.points.forEach((p,i)=>{const[x,y]=toScreen(p);ctx.beginPath();ctx.rect(x-6,y-6,12,12);ctx.fillStyle=selVertex&&selVertex.type==='d'&&selVertex.i===i?'#ffd43b':'#ff6b6b';ctx.fill();ctx.stroke();});
  }
  if(measurePts.length){ctx.strokeStyle='#ffd43b';ctx.fillStyle='#ffd43b';ctx.lineWidth=2;measurePts.forEach((p,i)=>{const[x,y]=toScreen(p);ctx.beginPath();ctx.arc(x,y,4,0,7);ctx.fill();if(i){const[x0,y0]=toScreen(measurePts[i-1]);ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x,y);ctx.stroke();}});}
  updatePanel();
}

// ---- 面板 ----
function updatePanel(){
  warnings=computeWarnings();const fresh=warnings.filter(w=>!baselineWarn.has(w.k)),old=warnings.length-fresh.length;
  $('checks').innerHTML=(fresh.length?`<div class="warn">⚠ 新增 ${fresh.length} 處房間／浴室壓到走廊保留區：<br>${fresh.map(w=>w.a.label+' ↔ '+w.b.label).join('、')}</div>`:'<div class="ok">✓ 沒有新增的房間／浴室侵入走廊</div>')+(old?`<div class="dim">（原圖資料本來就有 ${old} 處邊緣接觸，已排除）</div>`:'');
  const ch=items.filter(isChanged);
  $('changes').innerHTML=ch.length?`共 ${ch.length} 項：<br>${ch.map(i=>KINDS[i.kind].label+' '+i.label).join('、')}`:'尚未修改';
  $('changes').className='box '+(ch.length?'':'dim');
  if(selected){const a=area(selected.polygon),m2=a*0.045936*0.045936;
    $('sel').className='box';$('sel').innerHTML=`<b>${KINDS[selected.kind].label} ${selected.label}</b>${isChanged(selected)?' <span class="warn">（已修改）</span>':''}<br>角點 ${selected.polygon.length} 個；面積約 ${m2.toFixed(1)} ㎡（遊戲模型尺度）<br><button id="revert">還原這一項</button>`;
    $('revert').onclick=()=>{pushUndo();const o=JSON.parse(original.get(key(selected)));selected.polygon=o.p;selected.points=o.d;selVertex=null;save();draw();};
  }else{$('sel').className='box dim';$('sel').textContent='點一下房間、浴室或走廊';}
}
function status(t){$('status').textContent=t;}
function save(){try{localStorage.setItem(STORE_KEY,JSON.stringify(exportData()));}catch(e){}}
function exportData(){
  return {format:'nknu-plan-edits',version:1,building:'foresight',planBuilding:plan.building,savedAt:new Date().toISOString(),
    units:'圖面單位（原圖180dpi一像素；遊戲模型 1單位≈0.0459m）',
    edits:items.filter(isChanged).map(it=>{const e={kind:it.kind,id:it.id,polygon:it.polygon.map(p=>[round(p[0]),round(p[1])])};if(it.kind==='rooms'&&it.points[0])e.door=it.points[0].map(round);if(it.kind==='bathrooms')e.doors=it.points.map(p=>p.map(round));return e;})};
}
function applyEdits(data){
  if(!data||data.format!=='nknu-plan-edits'||data.building!=='foresight')throw new Error('不是霽遠樓的調整檔');
  pushUndo();let n=0;
  for(const e of data.edits||[]){const it=items.find(i=>i.kind===e.kind&&i.id===String(e.id));if(!it||!Array.isArray(e.polygon)||e.polygon.length<3)continue;it.polygon=clone(e.polygon);if(e.door)it.points=[clone(e.door)];if(e.doors)it.points=clone(e.doors);n++;}
  return n;
}

// ---- 互動 ----
function hit(sx,sy){
  const p=toPlan(sx,sy);
  if(selected){
    for(let i=0;i<selected.points.length;i++){const[x,y]=toScreen(selected.points[i]);if(Math.hypot(sx-x,sy-y)<10)return{type:'d',i};}
    for(let i=0;i<selected.polygon.length;i++){const[x,y]=toScreen(selected.polygon[i]);if(Math.hypot(sx-x,sy-y)<10)return{type:'v',i};}
  }
  const order=['bathrooms','rooms','publicSpaces','corridors'];
  for(const kind of order){const c=items.filter(i=>i.kind===kind&&visible(i)&&inPoly(p,i.polygon)).sort((a,b)=>area(a.polygon)-area(b.polygon));if(c.length)return{type:'item',item:c[0]};}
  return null;
}
function edgeHit(sx,sy,it){const p=toPlan(sx,sy);let best=null;for(let i=0;i<it.polygon.length;i++){const r=segDist(p,it.polygon[i],it.polygon[(i+1)%it.polygon.length]);if(r.d*view.s<8&&(!best||r.d<best.d))best={i,d:r.d,t:r.t};}return best;}
const snapV=v=>$('snap').checked?Math.round(v):v;
cv.addEventListener('pointerdown',e=>{
  cv.setPointerCapture(e.pointerId);const r=cv.getBoundingClientRect(),sx=e.clientX-r.left,sy=e.clientY-r.top;
  if(tool==='measure'){if(measurePts.length>=2)measurePts=[];measurePts.push(toPlan(sx,sy).map(snapV));showMeasure();draw();return;}
  const h=hit(sx,sy);
  if(h&&(h.type==='v'||h.type==='d')){pushUndo();selVertex=h;drag={mode:'vertex'};}
  else if(h&&h.type==='item'){selected=h.item;selVertex=null;drag={mode:'pan',sx,sy,vx:view.x,vy:view.y,moved:false};}
  else{selected=null;selVertex=null;drag={mode:'pan',sx,sy,vx:view.x,vy:view.y,moved:false};}
  draw();
});
cv.addEventListener('pointermove',e=>{
  if(!drag)return;const r=cv.getBoundingClientRect(),sx=e.clientX-r.left,sy=e.clientY-r.top;
  if(drag.mode==='vertex'){const p=toPlan(sx,sy).map(snapV);(selVertex.type==='v'?selected.polygon:selected.points)[selVertex.i]=p;draw();}
  else{view.x=drag.vx+sx-drag.sx;view.y=drag.vy+sy-drag.sy;drag.moved=true;draw();}
});
cv.addEventListener('pointerup',()=>{if(drag&&drag.mode==='vertex')save();drag=null;});
cv.addEventListener('dblclick',e=>{
  if(tool!=='sel'||!selected)return;const r=cv.getBoundingClientRect(),h=edgeHit(e.clientX-r.left,e.clientY-r.top,selected);
  if(h){pushUndo();const a=selected.polygon[h.i],b=selected.polygon[(h.i+1)%selected.polygon.length];selected.polygon.splice(h.i+1,0,[snapV(a[0]+(b[0]-a[0])*h.t),snapV(a[1]+(b[1]-a[1])*h.t)]);selVertex={type:'v',i:h.i+1};save();draw();}
});
cv.addEventListener('wheel',e=>{
  e.preventDefault();const r=cv.getBoundingClientRect(),sx=e.clientX-r.left,sy=e.clientY-r.top;
  const k=Math.exp(-e.deltaY*(e.ctrlKey?0.01:0.0015)),ns=Math.max(0.2,Math.min(12,view.s*k)),p=toPlan(sx,sy);
  view.s=ns;view.x=sx-p[0]*ns;view.y=sy-p[1]*ns;draw();
},{passive:false});
function delVertex(){
  if(!selected||!selVertex)return status('請先點選一個角點或門');
  if(selVertex.type==='d')return status('門不能刪除，請拖曳移動');
  if(selected.polygon.length<=3)return status('至少要保留 3 個角點');
  pushUndo();selected.polygon.splice(selVertex.i,1);selVertex=null;save();draw();
}
addEventListener('keydown',e=>{if((e.key==='Delete'||e.key==='Backspace')&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();delVertex();}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?$('redo').click():$('undo').click();}});
function showMeasure(){
  if(measurePts.length<2){$('measure').className='box';$('measure').textContent='已點第一點，再點第二點';return;}
  const u=Math.hypot(measurePts[1][0]-measurePts[0][0],measurePts[1][1]-measurePts[0][1]);
  $('measure').className='box';$('measure').innerHTML=`${u.toFixed(1)} 單位<br>遊戲模型：<b>${(u*0.045936).toFixed(2)} m</b><br>依原圖標註尺度：<b>${(u*DRAWING_M).toFixed(2)} m</b>`;
}
function setTool(t){tool=t;$('toolSel').classList.toggle('on',t==='sel');$('toolMeasure').classList.toggle('on',t==='measure');measurePts=[];cv.style.cursor=t==='measure'?'crosshair':'default';$('hint').textContent=t==='measure'?'量測：在圖上點兩個點':'拖曳圓點調整；雙擊邊線新增角點；滾輪縮放，拖曳空白處平移';draw();}
$('toolSel').onclick=()=>setTool('sel');$('toolMeasure').onclick=()=>setTool('measure');
$('delVertex').onclick=delVertex;
$('undo').onclick=()=>{if(!undoStack.length)return;redoStack.push(snapshot());restore(undoStack.pop());selVertex=null;save();draw();};
$('redo').onclick=()=>{if(!redoStack.length)return;undoStack.push(snapshot());restore(redoStack.pop());selVertex=null;save();draw();};
$('reset').onclick=()=>{if(!items.some(isChanged))return;if(!confirm('要放棄所有修改並還原成原圖資料嗎？'))return;pushUndo();buildItems();selected=null;selVertex=null;save();draw();};
for(const id of ['opacity','showRooms','showBaths','showCorr','showPub'])$(id).oninput=draw;
$('download').onclick=()=>{
  const d=exportData();if(!d.edits.length)return status('尚未修改任何項目');
  const t=new Date(),pad=n=>String(n).padStart(2,'0'),name=`jiyuan-plan-edits-${t.getFullYear()}${pad(t.getMonth()+1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}.json`;
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,1)],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  status(`已下載 ${name}（${d.edits.length} 項），請上傳給 Claude`);
};
$('copy').onclick=async()=>{const d=exportData();if(!d.edits.length)return status('尚未修改任何項目');try{await navigator.clipboard.writeText(JSON.stringify(d));status('已複製，貼到對話裡即可');}catch(e){status('瀏覽器不允許複製，請改用「下載調整檔」');}};
$('importBtn').onclick=()=>$('importFile').click();
$('importFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const n=applyEdits(JSON.parse(await f.text()));save();draw();status(`已匯入 ${n} 項`);}catch(err){status('匯入失敗：'+err.message);}e.target.value='';};
addEventListener('resize',resize);

// ---- 啟動 ----
import('./developer-gate.js').then(({requireDeveloper})=>requireDeveloper(async()=>{
  try{
    const [pr,im]=await Promise.all([fetch(PLAN_URL).then(r=>{if(!r.ok)throw new Error(PLAN_URL+' '+r.status);return r.json();}),new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('底圖載入失敗'));i.src=IMAGE_URL;})]);
    plan=pr;img=im;buildItems();baselineWarn=new Set(computeWarnings().map(w=>w.k));
    try{const s=localStorage.getItem(STORE_KEY);if(s){const n=applyEdits(JSON.parse(s));if(n)status(`已還原上次暫存的 ${n} 項修改`);}}catch(e){}
    undoStack=[];resize();fit();setTool('sel');draw();
    window.__editor={items,exportData,get view(){return view;},toScreen,draw,getItems:()=>items};
  }catch(e){$('hint').textContent='載入失敗：'+e.message+'（請從網站打開，直接雙擊檔案開啟無法讀取資料）';}
}));
