// 介面顯示 setting shared by both campuses (user 2026-12-21): 標準 is the existing HUD and
// stays the default; 簡潔 (suggested for phones) hides the title card, the idle hint and the
// unlit 互動 button, shrinks the minimap and action pad, and folds each camera choice under
// the minimap into one chip showing the current mode (tap to switch).
const KEY='nknu-ui-mode-v1';
export const UI_MODES={standard:'標準（預設）',compact:'簡潔（建議手機使用）'};

export function loadUiMode(){try{const v=localStorage.getItem(KEY);return v in UI_MODES?v:'standard';}catch{return'standard';}}
function saveUiMode(v){try{localStorage.setItem(KEY,v);}catch{}}

const STYLE=`
body.ui-compact.phone-hud #top{display:none}
body.ui-compact:not(.phone-hud) #top>h1,body.ui-compact:not(.phone-hud) #top>small{display:none}
body.ui-compact #legend,body.ui-compact #mapOpen span{display:none}
body.ui-compact.phone-hud #map{width:76px;height:76px}
body.ui-compact.phone-hud #mapbox{padding:4px}
body.ui-compact #info.idle{display:none}
body.ui-compact #padAct:not(.lit){display:none}
body.ui-compact #actionPad{--pad:.86}
@media(max-height:500px){body.ui-compact #actionPad{--pad:.72}body.ui-compact.phone-hud #map{width:64px;height:64px}}
body.ui-compact #viewControls .view-seg{grid-template-columns:1fr}
body.ui-compact #viewControls button[aria-pressed=false]{display:none}
body.ui-compact #viewControls button+button{border-left:0}
body.ui-compact.phone-hud #viewControls .long,body.ui-compact #viewControls .long{display:inline}
body.ui-compact.phone-hud #viewControls button{min-height:26px;font-size:10.5px;padding:3px 4px}
body.ui-compact.phone-hud #guide{top:calc(max(10px,env(safe-area-inset-top)) + 58px)}
`;

export function applyUiMode(mode){document.body.classList.toggle('ui-compact',mode==='compact');}

// Returns the settings section (put it in ⚙ 設定 via mountDriveSettings' lead).
export function mountUiMode(){
  if(!document.getElementById('uiModeStyle')){const style=document.createElement('style');style.id='uiModeStyle';style.textContent=STYLE;document.head.append(style);}
  const box=document.createElement('div');box.id='uiModeSection';
  box.innerHTML='<p class="ds-head">🖥 介面顯示</p><label>畫面資訊<select id="uiMode">'
    +Object.entries(UI_MODES).map(([v,t])=>`<option value="${v}">${t}</option>`).join('')
    +'</select></label><p class="ds-note">簡潔：隱藏標題卡與提示、縮小小地圖與按鈕，視角切換改為單一按鈕（點一下切換）。</p>';
  const select=box.querySelector('#uiMode');
  const mode=loadUiMode();select.value=mode;applyUiMode(mode);
  select.addEventListener('change',()=>{saveUiMode(select.value);applyUiMode(select.value);});
  return box;
}
