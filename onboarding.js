// First-play onboarding (2026-12-18, user: 期末成果展示前的新手引導).
// A small card walks a new visitor through moving, looking around, the map and room search. Each step
// finishes by itself when the visitor does it (the page reports it with signal()), or with 「下一步」.
// Finishing or skipping is remembered in localStorage, so it shows once per browser; exhibition
// screens can force it every time (start({force:true})).

export const ONBOARDING_KEY='nknu-onboarding-v1';

export const ONBOARDING_STEPS=[
 {id:'move',title:'走動看看',desk:'按 W A S D（或方向鍵）走路，按住 Shift 奔跑。',touch:'用左手拖曳左下角的搖桿走路。',need:4},
 {id:'look',title:'環顧四周',desk:'按住滑鼠拖曳畫面，轉動視角。',touch:'用右手在畫面上滑動，轉動視角。',need:.8},
 {id:'map',title:'打開校園地圖',desk:'按 M 打開大地圖，點建築可以看位置；看完按 ✕ 關閉。',touch:'點右上角的小地圖打開大地圖；看完按 ✕ 關閉。',need:1},
 {id:'room',title:'找教室',desk:'按 F，輸入「致理 B01」「圖資」或「廁所」，可以直接傳送或導引過去。',touch:'點左上角 ☰，再點「🔍 找教室」，輸入大樓或房號。',need:1},
 {id:'done',title:'準備好了！',desk:'E 查看建築、R 騎機車、V 切換第一人稱、G 自動導覽、P 拍照模式。想再看一次，打開左側「⚙ 設定」按「❓ 操作說明」。',touch:'右下角按鈕可以跳、跑、騎車和查看；☰ 選單裡有傳送、自動導覽和拍照模式；時間、音效和「❓ 操作說明」在「⚙ 設定」裡。'},
];

export function createOnboarding({root,touch=()=>false,storage=globalThis.localStorage,steps=ONBOARDING_STEPS}){
 const state={active:false,index:0,progress:0,completing:false};
 let timer=null;
 const done=()=>{try{return storage?.getItem(ONBOARDING_KEY)==='done';}catch{return false;}};
 const remember=()=>{try{storage?.setItem(ONBOARDING_KEY,'done');}catch{}};
 root.innerHTML='<div class="onb-head"><span class="onb-step"></span><button class="onb-skip" type="button">略過引導</button></div>'
  +'<h3 class="onb-title"></h3><p class="onb-text"></p><div class="onb-foot"><span class="onb-dots" aria-hidden="true"></span><button class="onb-next" type="button">下一步</button></div>';
 const el=sel=>root.querySelector(sel);
 function render(){
  const step=steps[state.index],last=state.index===steps.length-1;
  el('.onb-step').textContent=last?'新手引導':`新手引導 ${state.index+1} / ${steps.length-1}`;
  el('.onb-title').textContent=step.title;
  el('.onb-text').textContent=touch()?step.touch:step.desk;
  el('.onb-next').textContent=last?'開始探索':'下一步';
  el('.onb-skip').hidden=last;
  el('.onb-dots').replaceChildren(...steps.slice(0,-1).map((_,i)=>{const d=document.createElement('i');if(i<state.index)d.className='on';else if(i===state.index)d.className='now';return d;}));
  root.classList.remove('onb-ok');
 }
 function go(index){clearTimeout(timer);state.index=index;state.progress=0;state.completing=false;render();}
 function start({force=false}={}){
  if(state.active)return true;
  if(!force&&done())return false;
  state.active=true;root.hidden=false;go(0);return true;
 }
 function stop(){if(!state.active)return;clearTimeout(timer);state.active=false;root.hidden=true;remember();}
 function next(){if(!state.active)return;if(state.index>=steps.length-1){stop();return;}go(state.index+1);}
 // The page reports what the visitor did; the current step completes once its amount is reached.
 function signal(id,amount=1){
  if(!state.active||state.completing)return;
  const step=steps[state.index];if(step.id!==id)return;
  state.progress+=amount;
  if(state.progress>=step.need){state.completing=true;root.classList.add('onb-ok');el('.onb-step').textContent='✓ 完成';timer=setTimeout(next,900);}
 }
 el('.onb-next').onclick=()=>next();
 el('.onb-skip').onclick=()=>stop();
 return {state,start,stop,next,signal,done,get active(){return state.active;},get step(){return steps[state.index]?.id;}};
}
