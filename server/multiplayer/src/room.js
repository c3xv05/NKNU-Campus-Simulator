// Pure room logic, independent of the Cloudflare runtime so tests/multiplayer.mjs can drive it
// with fake sockets. A socket only needs send(), close(), serializeAttachment() and
// deserializeAttachment(); the attachment survives Durable Object hibernation.
import {sanitizeName,sanitizeColor,sanitizeState,parseMessage,MAX_PLAYERS,RATE_LIMIT_PER_SEC} from '../../../multiplayer-protocol.js';

const info=ws=>{try{return ws.deserializeAttachment()||null;}catch{return null;}};
const send=(ws,data)=>{try{ws.send(typeof data==='string'?data:JSON.stringify(data));}catch{}};
const publicPlayer=a=>({id:a.id,name:a.name,color:a.color,...(a.state||{})});

export function createRoom(listSockets){
 const rate=new WeakMap();
 const joined=except=>listSockets().filter(ws=>ws!==except&&info(ws)?.joined);
 const broadcast=(data,except)=>{const text=JSON.stringify(data);for(const ws of joined(except))send(ws,text);};
 function allowed(ws,now){
  const r=rate.get(ws)||{start:now,count:0};
  if(now-r.start>=1000){r.start=now;r.count=0;}
  r.count++;rate.set(ws,r);return r.count<=RATE_LIMIT_PER_SEC;
 }
 return{
  // Returns false when the room is full (the caller has already accepted the socket).
  open(ws,id){
   if(listSockets().length>MAX_PLAYERS){send(ws,{t:'full'});try{ws.close(4001,'room full');}catch{}return false;}
   ws.serializeAttachment({id,name:'',color:0,state:null,joined:false});return true;
  },
  message(ws,text,now=Date.now()){
   const a=info(ws);if(!a)return;
   if(!allowed(ws,now))return;
   const msg=parseMessage(typeof text==='string'?text:'');if(!msg)return;
   if(msg.t==='hello'){
    a.name=sanitizeName(msg.name)||('訪客'+a.id.slice(0,3).toUpperCase());a.color=sanitizeColor(msg.color);
    const state=sanitizeState(msg);if(state)a.state=state;
    const first=!a.joined;a.joined=true;ws.serializeAttachment(a);
    if(first){send(ws,{t:'welcome',id:a.id,name:a.name,players:joined(ws).map(o=>publicPlayer(info(o)))});broadcast({t:'join',...publicPlayer(a)},ws);}
    else broadcast({t:'name',id:a.id,name:a.name,color:a.color},ws);
    return;
   }
   if(msg.t==='s'&&a.joined){
    const state=sanitizeState(msg);if(!state)return;
    a.state=state;ws.serializeAttachment(a);broadcast({t:'s',id:a.id,...state},ws);
   }
  },
  close(ws){
   const a=info(ws);if(!a?.joined)return;
   a.joined=false;try{ws.serializeAttachment(a);}catch{}
   broadcast({t:'leave',id:a.id},ws);
  },
  count(){return joined(null).length;},
 };
}
