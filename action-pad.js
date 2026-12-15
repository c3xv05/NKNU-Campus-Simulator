// Bottom-right touch action pad shared by both campuses (plan A, "拇指弧形"):
// the largest button (跳) sits in the corner and the others follow the thumb's arc —
// 跑 (toggle, tinted when on), a context button that lights up only when something is
// nearby (查看／上車／閱讀…), and a small 騎車 button that becomes a lit 下車 while riding
// or driving. Text plus line icons only, Morandi colours. The page owns all game logic.
const ICONS={
  jump:'<path d="M12 19V5M6 11l6-6 6 6"/>',
  run:'<path d="M6 6l6 6-6 6M13 6l6 6-6 6"/>',
  act:'<circle cx="12" cy="12" r="8"/><path d="M12 8v5M12 16h0"/>',
  ride:'<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h6l-2-7h4"/>',
  leave:'<path d="M14 5h4v14h-4M10 8l-4 4 4 4M6 12h9"/>',
  roof:'<path d="M3 16h18M5 16l2-5h10l2 5M8 11l2-3h4l2 3"/>'
};
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const STYLE=`#actionPad{position:relative;width:calc(190px*var(--pad,1));height:calc(186px*var(--pad,1));pointer-events:none}
#actionPad button{position:absolute;display:grid;place-content:center;justify-items:center;gap:1px;margin:0;padding:0;border-radius:50%;
 background:#5f6b66d9;border:1px solid #d9d2c577;color:#f4f1ea;font:inherit;font-weight:700;line-height:1.1;box-shadow:0 3px 10px #0003;
 backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);pointer-events:auto;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;transition:background .15s,opacity .15s,transform .08s}
#actionPad button svg{width:calc(20px*var(--pad,1));height:calc(20px*var(--pad,1));stroke:currentColor;fill:none;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
#actionPad button.held{transform:scale(.94)}
#actionPad button[hidden]{display:none}
#padJump{right:0;bottom:0;width:calc(80px*var(--pad,1));height:calc(80px*var(--pad,1));font-size:calc(17px*var(--pad,1))}
#padRun{right:calc(92px*var(--pad,1));bottom:calc(-4px*var(--pad,1));width:calc(60px*var(--pad,1));height:calc(60px*var(--pad,1));font-size:calc(14px*var(--pad,1))}
#padAct{right:calc(82px*var(--pad,1));bottom:calc(70px*var(--pad,1));width:calc(60px*var(--pad,1));height:calc(60px*var(--pad,1));font-size:calc(13px*var(--pad,1))}
#padRide{right:calc(12px*var(--pad,1));bottom:calc(96px*var(--pad,1));width:calc(52px*var(--pad,1));height:calc(52px*var(--pad,1));font-size:calc(12px*var(--pad,1))}
#padRoof{right:calc(82px*var(--pad,1));bottom:calc(70px*var(--pad,1));width:calc(60px*var(--pad,1));height:calc(60px*var(--pad,1));font-size:calc(13px*var(--pad,1))}
#padRoof[aria-pressed=true]{background:#8fb3c4;border-color:#e3eef3}
#padRun[aria-pressed=true]{background:#b49c94;border-color:#ecdccb}
#padAct{opacity:.55}#padAct.lit{opacity:1;background:#e8cfc2;color:#4d5752;border-color:#fff}
#padRide.lit{background:#e8cfc2;color:#4d5752;border-color:#fff}
#padSpeed{position:absolute;right:0;bottom:calc(158px*var(--pad,1));min-width:calc(64px*var(--pad,1));padding:5px 10px;border-radius:14px;background:#5f6b66d9;border:1px solid #d9d2c577;color:#f4f1ea;text-align:center;line-height:1;pointer-events:none}
#padSpeed b{display:block;font-size:calc(22px*var(--pad,1))}#padSpeed span{font-size:10px;opacity:.8}
@media(max-height:500px){#actionPad{--pad:.8}#padSpeed{bottom:calc(150px*var(--pad,1))}}
body.phone-hud #shuttlePrompt,body.phone-hud #departHeping,body.phone-hud #departBox{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 262px)}
@media(max-height:500px){body.phone-hud #shuttlePrompt,body.phone-hud #departHeping,body.phone-hud #departBox{bottom:max(64px,calc(env(safe-area-inset-bottom) + 56px));max-width:calc(100vw - 360px)}}`;
// Prompts that pop up near the bottom centre (校車候車處, gate departure) sit above the pad on touch screens.

// handlers: {jump, run, act, ride, roof} — each called once per tap (pointerdown, or keyboard click).
export function mountActionPad(container,handlers){
  if(!document.getElementById('actionPadStyle')){const style=document.createElement('style');style.id='actionPadStyle';style.textContent=STYLE;document.head.append(style);}
  const pad=document.createElement('div');pad.id='actionPad';
  pad.innerHTML=`<div id="padSpeed" hidden><b>0</b><span>km/h</span></div>`
    +`<button type="button" id="padRide" aria-label="騎機車">${icon('ride')}<span>騎車</span></button>`
    +`<button type="button" id="padAct" aria-label="互動">${icon('act')}<span>互動</span></button>`
    +`<button type="button" id="padRun" aria-pressed="false" aria-label="跑步">${icon('run')}<span>跑</span></button>`
    +`<button type="button" id="padJump" aria-label="跳躍">${icon('jump')}<span>跳</span></button>`
    +`<button type="button" id="padRoof" aria-pressed="false" aria-label="切換敞篷" hidden>${icon('roof')}<span>敞篷</span></button>`;
  container.replaceChildren(pad);
  const $=id=>pad.querySelector('#'+id);
  const map={padJump:'jump',padRun:'run',padAct:'act',padRide:'ride',padRoof:'roof'};
  for(const [id,name] of Object.entries(map)){
    const button=$(id);
    button.addEventListener('pointerdown',event=>{
      if(event.pointerType==='mouse'&&event.button!==0)return;
      event.preventDefault();event.stopPropagation();button.classList.add('held');
      try{button.setPointerCapture(event.pointerId);}catch{}
      handlers[name]?.();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,()=>button.classList.remove('held'));
    // Keyboard / assistive activation (no pointer) still works, without firing twice on touch.
    button.addEventListener('click',event=>{if(event.detail===0)handlers[name]?.();});
  }
  let state={};
  const set=(key,value,apply)=>{if(state[key]===value)return;state[key]=value;apply(value);};
  const label=(button,text,iconName)=>{button.innerHTML=icon(iconName)+`<span>${text}</span>`;};
  return{
    element:pad,
    setRun(on){set('run',!!on,v=>$('padRun').setAttribute('aria-pressed',String(v)));},
    // text: e.g. '查看', '上車', '閱讀'; null/'' dims it back to 互動.
    setAction(text){set('act',text||'',v=>{const b=$('padAct');label(b,v||'互動','act');b.classList.toggle('lit',!!v);b.setAttribute('aria-label',v||'互動');});},
    // mode: 'walk' | 'ride' (scooter) | 'drive' (car) | 'aerial'
    setMode(mode){set('mode',mode,v=>{
      const moving=v==='ride'||v==='drive';
      $('padRun').hidden=v!=='walk';$('padJump').hidden=v==='drive'||v==='aerial';$('padAct').hidden=v==='aerial'||v==='drive';$('padRide').hidden=v==='aerial';
      const ride=$('padRide');label(ride,moving?'下車':'騎車',moving?'leave':'ride');ride.classList.toggle('lit',moving);ride.setAttribute('aria-label',moving?'下車步行':'騎機車');
      $('padSpeed').hidden=!moving;
    });},
    setSpeed(kmh){const text=String(Math.round(Math.abs(kmh)));set('speed',text,v=>{$('padSpeed').firstChild.textContent=v;});},
    // a car with a folding roof (ZX): show the 敞篷 button while driving it; open = roof folded away
    setRoof(available,open){set('roof',available?(open?'open':'shut'):'',v=>{const b=$('padRoof');b.hidden=!v;b.setAttribute('aria-pressed',String(v==='open'));});},
    setRideEnabled(on){set('rideEnabled',!!on,v=>{$('padRide').disabled=!v;});}
  };
}
