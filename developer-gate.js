// 開發者限定頁面的入口：沿用遊戲的開發者登入（developer-auth.js，同一個 sessionStorage），
// 已在遊戲登入過就直接進入。這只是介面上的便利閘門，不是安全機制：靜態網站上的程式碼與資料本來就公開，
// 真正的寫入保護在於「調整檔必須由 Claude／維護者套用並合併進專案」。
import {isDeveloper,loginDeveloper} from './developer-auth.js';
export function requireDeveloper(start){
  if(isDeveloper()){start();return;}
  const o=document.createElement('div');
  o.style.cssText='position:fixed;inset:0;background:#3a413e;color:#f4f1ea;display:grid;place-items:center;z-index:99;font:16px system-ui,-apple-system,"PingFang TC",sans-serif';
  o.innerHTML='<form style="display:grid;gap:10px;width:min(320px,86vw)"><h2 style="margin:0">開發者限定</h2><div style="color:#d8d2c6;font-size:14px">請輸入開發者入口密碼（與遊戲內相同）。</div><input type="password" inputmode="numeric" autocomplete="off" placeholder="入口密碼" style="font:inherit;padding:10px;border-radius:8px;border:1px solid #d9d2c588;background:#2f3532;color:inherit"><button style="font:inherit;padding:10px;border-radius:8px;border:0;background:#b49c94;color:#ffffff;font-weight:600">進入</button><div class="msg" style="color:#ff8a80;min-height:1.4em"></div></form>';
  document.body.append(o);
  const f=o.querySelector('form'),i=o.querySelector('input');i.focus();
  f.onsubmit=e=>{e.preventDefault();if(loginDeveloper(i.value)){o.remove();start();}else{o.querySelector('.msg').textContent='密碼不正確';i.select();}};
}
