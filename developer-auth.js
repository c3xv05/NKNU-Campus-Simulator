// 開發者分級（2026-12-22）：owner＝站長（使用者本人），helper＝協作者（協助的朋友）。
// 這是介面分級，不是安全機制：公開靜態網站的程式碼誰都能讀、能改。真正的把關是 GitHub 的合併權限。
// 密碼只以加鹽 PBKDF2 雜湊存在 developer-credentials.js；更換密碼用 scripts/set-developer-password.mjs。
import {CREDENTIALS} from './developer-credentials.js';
const KEY='nknu-developer-session-v1',ROLES=['owner','helper'];
export const ROLE_LABEL={owner:'站長',helper:'協作者'};
let role=null;try{const saved=sessionStorage.getItem(KEY);if(ROLES.includes(saved))role=saved;}catch{}
export function developerRole(){return role;}
export function isDeveloper(){return role!==null;}
export function isOwner(){return role==='owner';}
// 限定車：spec.ownerOnly（ZX、RMP4）只有站長能開，其餘兩級都能開。
export function canUseLimited(spec){return spec?.ownerOnly?isOwner():isDeveloper();}
export function setDeveloperRole(next){role=ROLES.includes(next)?next:null;try{if(role)sessionStorage.setItem(KEY,role);else sessionStorage.removeItem(KEY);}catch{}globalThis.dispatchEvent?.(new CustomEvent('campus-developer-auth',{detail:{enabled:role!==null,role}}));}
export async function hashPassword(password,saltHex,iterations){
 const salt=Uint8Array.from(saltHex.match(/../g),h=>parseInt(h,16));
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 return [...new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations},key,256))].map(b=>b.toString(16).padStart(2,'0')).join('');
}
// 回傳登入後的級別；密碼不符回傳 null。
export async function loginDeveloper(password,credentials=CREDENTIALS){
 const text=String(password).trim();if(!text)return null;
 const matches=await Promise.all(ROLES.map(async r=>{const c=credentials[r];return c&&await hashPassword(text,c.salt,c.iterations)===c.hash;}));
 const found=ROLES[matches.indexOf(true)]??null;if(found)setDeveloperRole(found);return found;
}
export function logoutDeveloper(){setDeveloperRole(null);}
// 登入表單共用：驗證約需一秒，期間鎖住按鈕，訊息寫進 status；回傳是否成功。
export async function submitLogin(password,button,status){
 if(button.disabled)return false;
 button.disabled=true;status.textContent='驗證中…';
 try{const ok=await loginDeveloper(password);status.textContent=ok?'':'密碼不正確';return !!ok;}
 catch{status.textContent='此瀏覽器或連線（非 https）無法驗證密碼。';return false;}
 finally{button.disabled=false;}
}
