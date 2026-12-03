// Shared by the browser (multiplayer.js) and the Cloudflare room (server/multiplayer).
// Every value that crosses the network goes through these sanitizers on BOTH sides, so a
// modified client cannot push oversized names, NaN positions or unknown modes to others.
export const ROOMS=['yanchao','heping'];
export const MODES=['walk','ride','car','fly'];
export const COLORS=['#7f9cb0','#b49c94','#8fa58b','#c7a46b','#a48bb0','#c48a8a','#6f8f8f','#9a8f80'];
export const NAME_MAX=12;
export const MAX_PLAYERS=24;
// 5 updates/s while moving keeps 10 players far inside the free Durable Objects quota.
export const SEND_INTERVAL_MS=200;
export const HEARTBEAT_MS=10000;
export const RATE_LIMIT_PER_SEC=12;
const LIMIT=6000;

export function sanitizeName(value){
 if(typeof value!=='string')return '';
 // Drop control/format characters (including bidi overrides and zero-width joiners) and HTML brackets.
 const clean=value.normalize('NFC').replace(/[\p{Cc}\p{Cf}<>&"'`\\]/gu,'').replace(/\s+/g,' ').trim();
 return [...clean].slice(0,NAME_MAX).join('');
}
export function sanitizeColor(value){const i=Number(value);return Number.isInteger(i)&&i>=0&&i<COLORS.length?i:0;}
const num=(v,lim)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=lim;
export function sanitizeState(value){
 if(!value||typeof value!=='object'||!Array.isArray(value.p)||value.p.length!==4)return null;
 const [x,y,z,yaw]=value.p;
 if(!num(x,LIMIT)||!num(y,LIMIT)||!num(z,LIMIT)||!num(yaw,1000))return null;
 const r=n=>Math.round(n*100)/100;
 const mode=MODES.includes(value.m)?value.m:'walk';
 const speed=num(value.v,200)?Math.round(value.v*10)/10:0;
 return{p:[r(x),r(y),r(z),Math.round(yaw*1000)/1000],m:mode,v:speed};
}
export function roomFromPath(pathname){const m=/^\/room\/([a-z]+)\/?$/.exec(pathname||'');return m&&ROOMS.includes(m[1])?m[1]:null;}
export function parseMessage(text){
 if(typeof text!=='string'||text.length>600)return null;
 try{const data=JSON.parse(text);return data&&typeof data==='object'&&typeof data.t==='string'?data:null;}catch{return null;}
}
