// 開發者限定：事件草稿預覽頁。只讀取 docs/research 的草稿與註記，不寫入任何遠端。
import {requireDeveloper} from './developer-gate.js';
import {STATS,CAMPUS_LABEL,joinEvents,filterEvents,effectList,formatDelta} from './story-events-data.js';
import {STORY_TRIGGERS,IMPLEMENTED_IDS} from './data/story-event-triggers.js';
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
  shown=filterEvents(events,state).filter(e=>!state.liveOnly||e.live);
  $('count').textContent=`顯示 ${shown.length} / ${events.length} 則`;
  const g=$('grid');g.replaceChildren();
  if(!shown.length){g.append(el('p','empty','沒有符合條件的事件'));return;}
  shown.forEach((e,i)=>{
    const c=el('button','card');c.type='button';c.dataset.id=e.id;
    const row=el('div','row');row.append(el('span','mono',e.id),el('span','tag '+e.campusKey,CAMPUS_LABEL[e.campusKey]),el('span','tag',e.category),el('span','spacer'));
    if(e.live)row.append(el('span','live','● 上線'));if(e.verify)row.append(el('span','warn','⚠'));row.append(gradeBadge(e.grade));
    c.append(row,el('h2',null,e.title),el('div','place','📍 '+(e.place||'—')));
    c.onclick=()=>open(i);g.append(c);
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
window.addEventListener('hashchange',()=>{const i=shown.findIndex(e=>e.id===location.hash.slice(1));if(i>=0&&i!==current)open(i);});
function bind(){
  document.querySelectorAll('[data-campus]').forEach(b=>b.onclick=()=>{state.campus=b.dataset.campus;document.querySelectorAll('[data-campus]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render();});
  document.querySelectorAll('[data-grade]').forEach(b=>b.onclick=()=>{const on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));state.grades=[...document.querySelectorAll('[data-grade][aria-pressed=true]')].map(x=>x.dataset.grade);render();});
  $('category').onchange=e=>{state.category=e.target.value;render();};
  $('verifyOnly').onchange=e=>{state.verifyOnly=e.target.checked;render();};
  $('liveOnly').onchange=e=>{state.liveOnly=e.target.checked;render();};
  $('query').oninput=e=>{state.query=e.target.value;render();};
  $('prev').onclick=()=>open(current-1);$('next').onclick=()=>open(current+1);$('close').onclick=closeDetail;
  const d=$('detail');
  d.addEventListener('close',()=>{history.replaceState(null,'',location.pathname+location.search);const c=document.querySelector(`.card[data-id="${shown[current]?.id}"]`);c?.focus();});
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
  bind();summary();render();
  const id=location.hash.slice(1);const i=shown.findIndex(e=>e.id===id);if(i>=0)open(i);
}
requireDeveloper(start);
