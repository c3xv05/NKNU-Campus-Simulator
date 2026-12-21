// Camera view controls shared by both campuses: a small text-only panel under the
// top-right minimap with two segmented choices —
//   人稱：第一人稱 ／ 第三人稱
//   視角：跟隨前方（鏡頭自動轉回人物／車頭後方）／ 自訂（拖曳後保持不動）
// The follow choice is remembered per browser; the campus pages own the camera math.
const FOLLOW_KEY='nknu-camera-follow-v1';

export function loadFollow(){try{return localStorage.getItem(FOLLOW_KEY)==='1';}catch{return false;}}
function saveFollow(on){try{localStorage.setItem(FOLLOW_KEY,on?'1':'0');}catch{}}

const STYLE=`#viewControls{display:grid;gap:4px;margin-top:6px}
#viewControls .view-seg{display:grid;grid-template-columns:1fr 1fr;border:1px solid #d9d2c566;border-radius:9px;overflow:hidden;background:#4f5955}
#viewControls button{min-height:30px;margin:0;padding:4px 2px;border:0;border-radius:0;background:transparent;color:#e6e1d6;font:inherit;font-size:12px;font-weight:600;line-height:1.2;white-space:nowrap}
#viewControls button+button{border-left:1px solid #d9d2c544}
#viewControls button[aria-pressed=true]{background:#b49c94;color:#fff}
#viewControls button:disabled{opacity:.45;cursor:default}
body.phone-hud #viewControls{margin-top:4px;gap:3px}
body.phone-hud #viewControls button{min-height:28px;font-size:11px;padding:3px 1px}
body.phone-hud #viewControls .long{display:none}`;

// onPerson(first) and onFollow(on) are called on user clicks; the page decides whether the
// change is allowed and then calls setPerson/setFollow to reflect the real state.
export function mountViewControls({onPerson,onFollow}){
  if(!document.getElementById('viewControlsStyle')){const style=document.createElement('style');style.id='viewControlsStyle';style.textContent=STYLE;document.head.append(style);}
  const box=document.createElement('div');box.id='viewControls';
  box.innerHTML='<div class="view-seg" role="group" aria-label="人稱"><button type="button" id="viewFirst" aria-pressed="false" title="第一人稱（V）">第一<span class="long">人稱</span></button><button type="button" id="viewThird" aria-pressed="true" title="第三人稱（V）">第三<span class="long">人稱</span></button></div>'
    +'<div class="view-seg" role="group" aria-label="視角方向"><button type="button" id="viewFollow" aria-pressed="false" title="鏡頭跟隨人物前方（C）">跟隨<span class="long">前方</span></button><button type="button" id="viewFree" aria-pressed="true" title="自訂視角，拖曳後保持（C）">自訂<span class="long">視角</span></button></div>';
  const $=id=>box.querySelector('#'+id);
  // 簡潔 interface (ui-mode.js) shows only the current choice of each pair: tapping it picks the other one.
  const pick=(id,other,run)=>()=>{const b=$(id);if(document.body.classList.contains('ui-compact')&&b.getAttribute('aria-pressed')==='true'){const o=$(other);if(!o.disabled)o.click();return;}run();};
  $('viewFirst').onclick=pick('viewFirst','viewThird',()=>onPerson(true));$('viewThird').onclick=pick('viewThird','viewFirst',()=>onPerson(false));
  $('viewFollow').onclick=pick('viewFollow','viewFree',()=>onFollow(true));$('viewFree').onclick=pick('viewFree','viewFollow',()=>onFollow(false));
  // Keep clicks on the panel from starting a camera drag or reaching the minimap button.
  box.addEventListener('pointerdown',event=>event.stopPropagation());
  box.addEventListener('click',event=>event.stopPropagation());
  return{
    element:box,
    setPerson(first){$('viewFirst').setAttribute('aria-pressed',String(!!first));$('viewThird').setAttribute('aria-pressed',String(!first));},
    setFollow(on,{remember=true}={}){$('viewFollow').setAttribute('aria-pressed',String(!!on));$('viewFree').setAttribute('aria-pressed',String(!on));if(remember)saveFollow(on);},
    // Vehicles force third person; aerial view has no person choice.
    setPersonLocked(locked){$('viewFirst').disabled=locked;},
    label(){return box.querySelector('[aria-pressed=true]')?.textContent||'';}
  };
}

// Shortest signed angle step from a toward b, eased by rate (1/s).
export function easeAngle(a,b,dt,rate){const d=Math.atan2(Math.sin(b-a),Math.cos(b-a));return a+d*(1-Math.exp(-dt*rate));}
