// 開發者限定：事件草稿預覽頁。只讀取 docs/research 的草稿與註記，不寫入任何遠端。
import {CAMPUS_NPCS,NPC_KINDS,NPC_STATUS} from './data/campus-npcs.js';
import {requireDeveloper} from './developer-gate.js';
import {STATS,CAMPUS_LABEL,joinEvents,filterEvents,effectList,formatDelta} from './story-events-data.js';
import {STORY_TRIGGERS,IMPLEMENTED_IDS} from './data/story-event-triggers.js';
import {STORY_GROUPS,STORY_EVENT_CATALOG} from './data/story-event-catalog.js';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const state={campus:'all',grades:['A','B','C'],category:'',verifyOnly:false,liveOnly:false,query:''};
let events=[],shown=[],current=-1;

function gradeBadge(g){const b=el('span','grade '+g,g);b.title={A:'可直接接現有場景／系統',B:'需補一項系統或道具',C:'校外或需大型系統'}[g]||'';return b;}
function summary(){
  const s=$('summary');s.replaceChildren();
  const add=(label,n)=>{const c=el('span','stat',label);c.append(el('b',null,String(n)));s.append(c);};
  add('全部',events.length);for(const k of ['heping','yanchao'])add(CAMPUS_LABEL[k],events.filter(e=>e.campusKey===k).length);
  for(const g of ['A','B','C'])add(g+' 級',events.filter(e=>e.grade===g).length);add('⚠ 待查證',events.filter(e=>e.verify).length);add('● 已上線',events.filter(e=>e.live).length);
}
function render(){
  const list=filterEvents(events,state).filter(e=>!state.liveOnly||e.live);if(view!=='live')shown=list;else shown=liveList.length?liveList:list;
  $('count').textContent=`顯示 ${list.length} / ${events.length} 則`;
  const g=$('grid');g.replaceChildren();
  if(!list.length){g.append(el('p','empty','沒有符合條件的事件'));return;}
  list.forEach((e,i)=>{
    const c=el('button','card');c.type='button';c.dataset.id=e.id;
    const row=el('div','row');row.append(el('span','mono',e.id),el('span','tag '+e.campusKey,CAMPUS_LABEL[e.campusKey]),el('span','tag',e.category),el('span','spacer'));
    if(e.live)row.append(el('span','live','● 上線'));if(e.verify)row.append(el('span','warn','⚠'));row.append(gradeBadge(e.grade));
    c.append(row,el('h2',null,e.title),el('div','place','📍 '+(e.place||'—')));
    c.onclick=()=>{shown=list;open(i);};g.append(c);
  });
}
function chips(target,effects){target.replaceChildren();for(const f of effectList(effects)){if(!f.value)continue;target.append(el('span','chip '+(f.value>0?'plus':'minus'),`${f.label} ${formatDelta(f.value)}`));}if(!target.children.length)target.append(el('span','chip','沒有數值變化'));}
function choose(e,idx){
  const btns=[...$('dChoices').children];btns.forEach((b,i)=>{b.disabled=true;b.setAttribute('aria-pressed',String(i===idx));});
  chips($('dResult'),e.choices[idx].effects);$('replay').hidden=false;
}
function fill(e){
  $('dId').textContent=e.id;$('dCampus').textContent=CAMPUS_LABEL[e.campusKey];$('dCampus').className='tag '+e.campusKey;$('dCat').textContent=e.category;
  $('dGrade').replaceWith(Object.assign(gradeBadge(e.grade),{id:'dGrade'}));
  $('dTitle').textContent=e.title;$('dDesc').textContent=e.description;
  const ch=$('dChoices');ch.replaceChildren();
  e.choices.forEach((c,i)=>{const b=el('button',null,c.text);b.type='button';b.setAttribute('aria-pressed','false');b.onclick=()=>choose(e,i);ch.append(b);});
  $('dResult').replaceChildren();$('replay').hidden=true;$('replay').onclick=()=>fill(e);
  $('rPlace').textContent=e.place||'—';$('rTrigger').textContent=e.trigger||'—';$('rNote').textContent=e.note||'—';$('rVerify').hidden=!e.verify;$('rLive').textContent=e.live?'已上線：'+describe(e.trig):'尚未加入遊戲';$('rLive').className='live-state'+(e.live?' on':'');
  const tb=$('rEffects');tb.replaceChildren();
  for(const c of e.choices){const tr=el('tr');tr.append(el('td',null,c.text));for(const [k] of STATS){const v=c.effects?.[k];tr.append(el('td',v==null||v===0?'zero':v>0?'plus':'minus',v==null?'·':formatDelta(v)));}tb.append(tr);}
}
function describe(t){const f=h=>{const H=Math.floor(h),M=Math.round((h-H)*60);return String(H%24).padStart(2,'0')+':'+String(M).padStart(2,'0');};
 const kind={first:'第一次進入校區',random:'隨機閒聊',climb:`步行連續爬升 ${t.rise||10} m`,arrival:'從燕巢抵達和平',time:'校區內任何地方'}[t.kind]||(t.at?`距 (${t.at.join(', ')}) ${t.r} m 內`:'');
 const mode={walk:'步行',scooter:'騎機車',car:'開車'}[t.mode];return [kind,t.hours?`${f(t.hours[0])}–${f(t.hours[1])}`:'',mode,t.offCampus?'校外文字事件':''].filter(Boolean).join(' · ');}
function open(i){
  if(i<0||i>=shown.length)return;current=i;fill(shown[i]);
  $('prev').disabled=i===0;$('next').disabled=i===shown.length-1;
  history.replaceState(null,'','#'+shown[i].id);
  const d=$('detail');if(!d.open)d.showModal();
}
function closeDetail(){$('detail').close();}
// ---- 已上線總覽：依類別分組，地點標在兩校區地圖上 ----
const GROUP_COLOR={commute:'#8f9ca8',buildings:'#b49c94',terrain:'#94a397',animals:'#c4a77f',people:'#a59bb0',milkFrog:'#d7ad3c',offCampus:'#8fa39b',chat:'#b7aea3'};
let view='live',liveList=[];
const NS='http://www.w3.org/2000/svg',svgEl=(tag,attrs)=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
function openLive(id){shown=liveList;const i=shown.findIndex(e=>e.id===id);if(i>=0)open(i);}
function renderLive(){
 const byId=new Map(events.map(e=>[e.id,e]));
 liveList=STORY_EVENT_CATALOG.map((c,i)=>({...byId.get(c.id),cat:c,num:c.map?i+1:null})).filter(e=>e.id);
 let n=0;for(const e of liveList)if(e.cat.map)e.num=++n;
 const lg=$('legend');lg.replaceChildren();
 for(const g of STORY_GROUPS){const k=liveList.filter(e=>e.cat.group===g.key).length;const sp=el('span');const dot=el('i');dot.style.background=GROUP_COLOR[g.key];sp.append(dot,`${g.label} ${k}`);lg.append(sp);}
 const box=$('liveGroups');box.replaceChildren();
 for(const g of STORY_GROUPS){const list=liveList.filter(e=>e.cat.group===g.key);if(!list.length)continue;
  const sec=el('section','group'),h=el('h2'),dot=el('i');dot.style.background=GROUP_COLOR[g.key];h.append(dot,`${g.label}（${list.length}）`);sec.append(h,el('p','ghint',g.hint));
  const items=el('div','items');
  for(const e of list){const b=el('button','item');b.type='button';b.dataset.id=e.id;const num=el('span','num'+(e.num?'':' none'),e.num?String(e.num):'全');num.style.background=GROUP_COLOR[g.key];num.title=e.num?'地圖上的編號':'整個校區或校外，地圖無標點';
   b.append(num,el('h3',null,e.title),el('div','meta',`${e.id} · ${CAMPUS_LABEL[e.cat.campus]} · 📍 ${e.cat.place}`),el('div','meta','🕒 '+e.cat.time),el('div','story',e.cat.story));b.onclick=()=>openLive(e.id);items.append(b);}
  sec.append(items);box.append(sec);}
 drawMaps();
}
let mapData=null;
async function drawMaps(){
 if(!mapData){try{const [y,h]=await Promise.all(['./data/campus.json','./campuses/heping/campus.json'].map(u=>fetch(u).then(r=>r.json())));
  mapData={yanchao:{boundary:y.boundary,shapes:[...y.places,...y.buildings].filter(b=>b.ring&&b.height).map(b=>b.ring),water:y.water.map(w=>w.ring)},heping:{boundary:h.boundary,shapes:h.buildings.map(b=>b.ring).filter(Boolean),water:[]}};}catch{mapData={};}}
 for(const [campus,id] of [['yanchao','mapYanchao'],['heping','mapHeping']]){
  const svg=$(id),d=mapData[campus];svg.replaceChildren();if(!d?.boundary)continue;
  const xs=d.boundary.map(p=>p[0]),zs=d.boundary.map(p=>p[1]),pad=12,x0=Math.min(...xs)-pad,z0=Math.min(...zs)-pad,w=Math.max(...xs)-x0+pad,h=Math.max(...zs)-z0+pad;
  svg.setAttribute('viewBox',`${x0} ${z0} ${w} ${h}`);const k=w/420;   // marker size relative to map width
  const poly=(ring,fill,stroke='none')=>svg.append(svgEl('polygon',{points:ring.map(p=>p.join(',')).join(' '),fill,stroke,'stroke-width':k*1.2}));
  poly(d.boundary,'#e7ebe3','#b9c2b4');for(const r of d.water)poly(r,'#c9d8de');for(const r of d.shapes)poly(r,'#d3ccc1');
  const list=liveList.filter(e=>e.cat.campus===campus&&e.cat.map);
  // events that share a spot are fanned out slightly so every number stays readable
  const seen=new Map();
  for(const e of list){const key=e.cat.map.join(','),i=seen.get(key)||0;seen.set(key,i+1);const [mx,mz]=e.cat.map,off=i*k*15;
   const g=svgEl('g',{class:'pin',tabindex:'0',role:'button','aria-label':`${e.num} ${e.title}`});const t=svgEl('title',{});t.textContent=`${e.num}. ${e.title}｜${e.cat.place}`;
   g.append(t,svgEl('circle',{cx:mx+off,cy:mz,r:k*9,fill:GROUP_COLOR[e.cat.group],stroke:'#fff','stroke-width':k*1.5}));const tx=svgEl('text',{x:mx+off,y:mz+k*3.8,'text-anchor':'middle','font-size':k*11});tx.textContent=e.num;g.append(tx);
   g.onclick=()=>openLive(e.id);g.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();openLive(e.id);}};svg.append(g);}
 }
}
const BEHAVIOUR_LABEL={stand:'站著',sweep:'掃地',jog:'沿跑道慢跑',ball:'打球',look:'東張西望',read:'看書',notes:'拿稿子練習',wave:'揮手打招呼'};
const fmtHours=h=>(Array.isArray(h[0])?h:[h]).map(([a,b])=>a===0&&b===24?'全天':[a,b].map(v=>String(Math.floor(v)).padStart(2,'0')+':'+String(Math.round(v%1*60)).padStart(2,'0')).join('–')).join('、');
function renderNpcs(){
 const sum=$('npcSummary');sum.replaceChildren();
 for(const [k,label] of Object.entries(NPC_KINDS)){const n=CAMPUS_NPCS.filter(x=>x.kind===k).length;const sp=el('span');sp.append(`${label} ${n}`);sum.append(sp);}
 const box=$('npcGroups');box.replaceChildren();
 for(const campus of ['yanchao','heping'])for(const [k,label] of Object.entries(NPC_KINDS)){
  const list=CAMPUS_NPCS.filter(x=>x.campus===campus&&x.kind===k);
  const sec=el('section','group'),h=el('h2');h.append(`${CAMPUS_LABEL[campus]}・${label}（${list.length}）`);sec.append(h);
  if(!list.length){sec.append(el('p','ghint',k==='friend'?'還沒有收到朋友填的表單；收到後依「角色設定卡」流程給本人確認，確認前標「待本人確認」。':'目前沒有。'));box.append(sec);continue;}
  const items=el('div','items');
  for(const n of list){const card=el('article','item npc');card.dataset.id=n.id;
   const st=el('span','num npc-st '+n.status,NPC_STATUS[n.status]);
   const lines=el('ul','lines');for(const l of n.lines||[])lines.append(el('li',null,'「'+l+'」'));
   if(n.quest){for(const l of [n.quest.intro,n.quest.done])lines.append(el('li',null,'「'+l+'」'));}
   card.append(st,el('h3',null,`${n.name}・${n.role}`),el('div','meta',`${n.id} · 📍 ${n.place}`),el('div','meta',`🕒 ${fmtHours(n.hours)} · ${BEHAVIOUR_LABEL[n.behaviour]||n.behaviour}${n.count?` · ${n.count} 人`:''}`));
   if(n.event)card.append(el('div','meta',`🔗 事件 ${n.event}${n.quest?'（蓋齊 '+n.quest.stations.join('、')+' 的章後出現）':'（靠近時觸發）'}`));
   card.append(lines);items.append(card);}
  sec.append(items);box.append(sec);}
}
function setView(v){view=v;$('liveView').hidden=v!=='live';$('draftView').hidden=v!=='drafts';$('npcView').hidden=v!=='npcs';if(v==='npcs')renderNpcs();document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===v)));if(v==='drafts')shown=filterEvents(events,state).filter(e=>!state.liveOnly||e.live);}
window.addEventListener('hashchange',()=>{const i=shown.findIndex(e=>e.id===location.hash.slice(1));if(i>=0&&i!==current)open(i);});

function bind(){
  document.querySelectorAll('[data-campus]').forEach(b=>b.onclick=()=>{state.campus=b.dataset.campus;document.querySelectorAll('[data-campus]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render();});
  document.querySelectorAll('[data-grade]').forEach(b=>b.onclick=()=>{const on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));state.grades=[...document.querySelectorAll('[data-grade][aria-pressed=true]')].map(x=>x.dataset.grade);render();});
  $('category').onchange=e=>{state.category=e.target.value;render();};
  $('verifyOnly').onchange=e=>{state.verifyOnly=e.target.checked;render();};
  $('liveOnly').onchange=e=>{state.liveOnly=e.target.checked;render();};
  $('query').oninput=e=>{state.query=e.target.value;render();};
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  $('prev').onclick=()=>open(current-1);$('next').onclick=()=>open(current+1);$('close').onclick=closeDetail;
  const d=$('detail');
  d.addEventListener('close',()=>{history.replaceState(null,'',location.pathname+location.search);const c=document.querySelector(`${view==='live'?'.item':'.card'}[data-id="${shown[current]?.id}"]`);c?.focus();});
  d.addEventListener('click',e=>{if(e.target===d)closeDetail();});
  document.addEventListener('keydown',e=>{if(!d.open||e.target.closest?.('input,select'))return;if(e.key==='ArrowLeft')open(current-1);else if(e.key==='ArrowRight')open(current+1);});
}
async function start(){
  $('app').hidden=false;
  try{
    const [draft,review]=await Promise.all(['./docs/research/story-events-draft.json','./docs/research/story-events-review.json'].map(u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u+' '+r.status);return r.json();})));
    events=joinEvents(draft,review);for(const e of events){e.live=IMPLEMENTED_IDS.includes(e.id);e.trig=Object.values(STORY_TRIGGERS).flat().find(t=>t.id===e.id);}
  }catch(err){$('grid').replaceChildren(el('p','empty','讀取事件草稿失敗：'+err.message));return;}
  const cats=[...new Set(events.map(e=>e.category))];
  for(const c of cats)$('category').append(new Option(`${c}（${events.filter(e=>e.category===c).length}）`,c));
  bind();summary();render();renderLive();
  const id=location.hash.slice(1);
  if(id&&events.some(e=>e.id===id)){const live=liveList.some(e=>e.id===id);setView(live?'live':'drafts');if(live)openLive(id);else{const i=shown.findIndex(e=>e.id===id);if(i>=0)open(i);}}else setView(id==='drafts'?'drafts':'live');
}
requireDeveloper(start);
