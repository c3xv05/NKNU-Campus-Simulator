// 校園事件卡（燕巢 index.html、和平 heping.js 共用）。事件文字讀 docs/research/story-events-draft.json，
// 觸發條件在 data/story-event-triggers.js。數值系統尚未實作：選項的效果只顯示，並記錄在本機（之後做圖鑑／數值用）。
import {STORY_TRIGGERS,STORY_TIMING} from './data/story-event-triggers.js';
export const STORY_STORE_KEY='nknu-story-events-v1';
const STAT_LABEL={energy:'精力',mood:'心情',academic:'學業',money:'金錢',social:'社交'};

export function inHours(h,[a,b]){h=((h%24)+24)%24;return a<=b?h>=a&&h<b:h>=a||h<b;}
export function dayKey(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
export function readStore(storage){try{const s=JSON.parse(storage?.getItem(STORY_STORE_KEY)||'{}');return{seen:s.seen&&typeof s.seen==='object'?s.seen:{},log:Array.isArray(s.log)?s.log.slice(-200):[]};}catch{return{seen:{},log:[]};}}
export function writeStore(storage,store){try{storage?.setItem(STORY_STORE_KEY,JSON.stringify(store));}catch{}}

// Pure director: call step(state) every frame or so; returns the trigger to show, or null.
// state = {t: seconds since play started, x, z, y, hour, mode: 'walk'|'scooter'|'car', blocked, today}
export function createStoryDirector({campus,triggers=STORY_TRIGGERS[campus]||[],store={seen:{},log:[]},timing=STORY_TIMING,arrivedFrom=null,random=Math.random,getAnchor=()=>null}){
 let lastCard=-Infinity,arrivalDone=false;const climb=[];
 const seenToday=(t,today)=>t.kind==='first'?!!store.seen[t.id]:store.seen[t.id]===today;
 function matches(t,s){
  if(t.mode&&t.mode!==s.mode)return false;
  if(t.hours&&!inHours(s.hour,t.hours))return false;
  const at=t.anchor?getAnchor(t.anchor):t.at;   // anchor = a moving or time-limited NPC / animal / standee (campus-life.js)
  if(t.anchor&&!at)return false;
  if(at&&Math.hypot(s.x-at[0],s.z-at[1])>t.r)return false;
  if(t.kind==='climb'){const lo=Math.min(...climb.map(c=>c.y));return climb.length>1&&s.y-lo>=(t.rise||10);}
  return true;
 }
 function step(s){
  const today=s.today||dayKey();
  // A teleport (fast travel, map jump) is not walking uphill: drop the climb history on any jump.
  const prev=climb[climb.length-1];if(prev&&(Math.hypot(s.x-prev.x,s.z-prev.z)>12||Math.abs(s.y-prev.y)>3))climb.length=0;
  if(s.mode==='walk'&&!s.blocked){climb.push({t:s.t,x:s.x,z:s.z,y:s.y});}else climb.length=0;
  const win=(triggers.find(t=>t.kind==='climb')?.seconds)||90;while(climb.length&&s.t-climb[0].t>win)climb.shift();
  if(s.blocked)return null;
  const open=triggers.filter(t=>!seenToday(t,today));
  // Arrival and first-visit cards come right after arriving, without waiting for the usual gap.
  if(!arrivalDone&&s.t>=3){arrivalDone=true;const a=open.find(t=>t.kind==='arrival'&&t.from===arrivedFrom)||open.find(t=>t.kind==='first');if(a){lastCard=s.t;return a;}}
  if(s.t<timing.startDelay||s.t-lastCard<timing.gap)return null;
  const hit=open.find(t=>(t.kind==='place'||!t.kind||t.kind==='time'||t.kind==='climb')&&matches(t,s));
  if(hit){lastCard=s.t;if(hit.kind==='climb')climb.length=0;return hit;}
  if(s.t-Math.max(lastCard,0)>=timing.randomAfter){const pool=open.filter(t=>t.kind==='random'&&matches(t,s));if(pool.length){lastCard=s.t;return pool[Math.floor(random()*pool.length)];}}
  return null;
 }
 function markSeen(id,choice,today=dayKey()){store.seen[id]=today;store.log.push({id,choice,campus,at:new Date().toISOString()});if(store.log.length>200)store.log.splice(0,store.log.length-200);}
 return{step,markSeen,store,forceGap:t=>{lastCard=t;}};
}

export function effectChips(effects={}){return Object.entries(STAT_LABEL).filter(([k])=>effects[k]).map(([k,label])=>({label,value:effects[k],text:`${label} ${effects[k]>0?'+':''}${effects[k]}`}));}

const CSS=`.story-card{position:fixed;left:50%;top:64px;transform:translate(-50%,-8px);width:min(420px,92vw);z-index:40;background:#f7f4efee;color:#46423e;border:1px solid #d9d2c8;border-radius:16px;box-shadow:0 12px 34px #2c282533;padding:14px 16px 13px;font:14px/1.6 system-ui,-apple-system,"PingFang TC","Noto Sans TC",sans-serif;opacity:0;transition:opacity .25s,transform .25s;backdrop-filter:blur(6px)}
.story-card.show{opacity:1;transform:translate(-50%,0)}.story-card .sc-top{display:flex;gap:6px;align-items:center;font-size:12px;color:#837c75}.story-card .sc-tag{background:#e8e3dc;border-radius:6px;padding:0 7px}
.story-card .sc-x{margin-left:auto;border:0;background:none;font-size:16px;color:#837c75;cursor:pointer;padding:2px 6px}.story-card h3{margin:4px 0 4px;font-size:17px;font-weight:600}.story-card p{margin:0 0 10px}
.story-card .sc-choices{display:grid;gap:7px}.story-card .sc-choices button{font:inherit;text-align:left;border:1px solid #d9d2c8;background:#fff;color:inherit;border-radius:11px;padding:8px 12px;cursor:pointer}
.story-card .sc-choices button:hover{border-color:#94a397}.story-card .sc-choices button[aria-pressed=true]{background:#94a397;border-color:#94a397;color:#fff}.story-card .sc-choices button:disabled:not([aria-pressed=true]){opacity:.45}
.story-card .sc-result{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}.story-card .sc-chip{border-radius:999px;padding:1px 9px;font-size:12.5px;background:#fff}.story-card .sc-chip.plus{color:#5f7a66}.story-card .sc-chip.minus{color:#a06a62}
@media(max-width:600px){.story-card{top:auto;bottom:calc(env(safe-area-inset-bottom) + 190px);font-size:13.5px}.story-card h3{font-size:16px}}`;

// Browser side: loads the drafts, runs the director and shows the card.
export function mountStoryEvents({campus,getState,arrivedFrom=null,getAnchor,onChoice,storage=globalThis.localStorage,draftUrl='./docs/research/story-events-draft.json'}){
 const store=readStore(storage),director=createStoryDirector({campus,store,arrivedFrom,getAnchor});
 let events=null,card=null,showing=null,lastStep=0,playTime=0;
 fetch(draftUrl).then(r=>r.ok?r.json():null).then(d=>{if(!d)return;events=new Map();for(const list of Object.values(d.campuses||{}))for(const e of list)events.set(e.id,e);}).catch(()=>{});
 if(!document.getElementById('story-card-css')){const st=document.createElement('style');st.id='story-card-css';st.textContent=CSS;document.head.append(st);}
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 function close(){if(!card)return;const c=card;card=null;showing=null;c.classList.remove('show');setTimeout(()=>c.remove(),260);}
 function show(trigger){
  const e=events?.get(trigger.id);if(!e)return false;
  close();showing=trigger.id;card=el('section','story-card');card.setAttribute('role','dialog');card.setAttribute('aria-label','校園事件：'+e.title);card.dataset.id=e.id;
  for(const ev of ['pointerdown','touchstart','wheel','keydown'])card.addEventListener(ev,x=>x.stopPropagation(),{passive:true});
  const top=el('div','sc-top');top.append(el('span','sc-tag',trigger.offCampus?'校外小故事':'校園事件'),el('span',null,e.category));
  const x=el('button','sc-x','✕');x.type='button';x.setAttribute('aria-label','略過這個事件');x.onclick=()=>{director.markSeen(e.id,null);writeStore(storage,store);close();};top.append(x);
  const choices=el('div','sc-choices'),result=el('div','sc-result');result.setAttribute('aria-live','polite');
  e.choices.forEach((c,i)=>{const b=el('button',null,c.text);b.type='button';b.setAttribute('aria-pressed','false');b.onclick=()=>{
   [...choices.children].forEach((o,j)=>{o.disabled=true;o.setAttribute('aria-pressed',String(i===j));});
   const chips=effectChips(c.effects);result.replaceChildren(...(chips.length?chips.map(f=>el('span','sc-chip '+(f.value>0?'plus':'minus'),f.text)):[el('span','sc-chip','沒有數值變化')]));
   director.markSeen(e.id,i);writeStore(storage,store);try{onChoice?.(e.id,i);}catch{}const id=e.id;setTimeout(()=>{if(showing===id)close();},4200);};choices.append(b);});
  card.append(top,el('h3',null,e.title),el('p',null,e.description),choices,result);document.body.append(card);requestAnimationFrame(()=>card?.classList.add('show'));return true;
 }
 function update(now=performance.now()){
  if(!events||card||now-lastStep<500)return;const dt=lastStep?Math.min(1,(now-lastStep)/1000):0;lastStep=now;
  const s=getState();if(!s)return;if(!s.blocked)playTime+=dt;   // only active play counts toward the delays
  const t=director.step({...s,t:playTime});if(t&&!show(t))director.forceGap(-Infinity);
 }
 // Developer/test hook: show a specific event now.
 const api={update,show:id=>{const t=Object.values(STORY_TRIGGERS).flat().find(x=>x.id===id)||{id};return show(t);},close,get showing(){return showing;},store};
 globalThis.campusStoryEvents=api;return api;
}
