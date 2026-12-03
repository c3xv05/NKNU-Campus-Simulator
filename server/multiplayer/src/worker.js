// Cloudflare Worker + one Durable Object per campus ("yanchao" / "heping").
// Uses the WebSocket Hibernation API: an idle room costs no duration, and "ping" is answered
// by the runtime without waking the object.
import {DurableObject} from 'cloudflare:workers';
import {createRoom} from './room.js';
import {roomFromPath} from '../../../multiplayer-protocol.js';

function originAllowed(request,env){
 const list=String(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!list.length)return true;
 return list.includes(request.headers.get('Origin')||'');
}

export default{
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname==='/'||url.pathname==='/health')return new Response('NKNU campus multiplayer: ok',{headers:{'content-type':'text/plain; charset=utf-8'}});
  const room=roomFromPath(url.pathname);
  if(!room)return new Response('not found',{status:404});
  if(request.headers.get('Upgrade')!=='websocket')return new Response('expected websocket',{status:426});
  if(!originAllowed(request,env))return new Response('origin not allowed',{status:403});
  const stub=env.ROOMS.get(env.ROOMS.idFromName(room));
  return stub.fetch(request);
 },
};

export class CampusRoom extends DurableObject{
 constructor(ctx,env){
  super(ctx,env);
  this.room=createRoom(()=>this.ctx.getWebSockets());
  this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));
 }
 async fetch(){
  const pair=new WebSocketPair(),[client,server]=Object.values(pair);
  this.ctx.acceptWebSocket(server);
  this.room.open(server,crypto.randomUUID().replace(/-/g,'').slice(0,10));
  return new Response(null,{status:101,webSocket:client});
 }
 webSocketMessage(ws,message){this.room.message(ws,typeof message==='string'?message:'');}
 webSocketClose(ws,code){this.room.close(ws);try{ws.close(code===1005||code===1006?1000:code,'bye');}catch{}}
 webSocketError(ws){this.room.close(ws);}
}
