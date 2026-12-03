// Multiplayer protocol + Cloudflare room logic, driven with fake sockets (no network).
import assert from 'node:assert/strict';
import {sanitizeName,sanitizeState,sanitizeColor,roomFromPath,parseMessage,MAX_PLAYERS,RATE_LIMIT_PER_SEC,NAME_MAX} from '../multiplayer-protocol.js';
import {createRoom} from '../server/multiplayer/src/room.js';
import {MULTIPLAYER_SERVER} from '../multiplayer-config.js';
import {readFileSync} from 'node:fs';

// --- Protocol ---------------------------------------------------------------------------
assert.equal(sanitizeName('  小明‮<b>  '),'小明b');
assert.equal(sanitizeName('a\u0000b\nc'),'abc');assert.equal(sanitizeName('a  b'),'a b');
assert.equal([...sanitizeName('一二三四五六七八九十一二三四五')].length,NAME_MAX);
assert.equal(sanitizeName(42),'');
assert.equal(sanitizeColor(3),3);assert.equal(sanitizeColor(99),0);assert.equal(sanitizeColor('x'),0);
assert.deepEqual(sanitizeState({p:[1.234,2,3.456,0.12345],m:'ride',v:4.44}),{p:[1.23,2,3.46,0.123],m:'ride',v:4.4});
assert.equal(sanitizeState({p:[NaN,0,0,0]}),null);
assert.equal(sanitizeState({p:[1e9,0,0,0]}),null);
assert.equal(sanitizeState({p:[0,0,0]}),null);
assert.equal(sanitizeState({p:[0,0,0,0],m:'teleport'}).m,'walk');
assert.equal(roomFromPath('/room/yanchao'),'yanchao');
assert.equal(roomFromPath('/room/heping/'),'heping');
assert.equal(roomFromPath('/room/other'),null);
assert.equal(roomFromPath('/room/yanchao/x'),null);
assert.equal(parseMessage('{"t":"s"}').t,'s');
assert.equal(parseMessage('nope'),null);
assert.equal(parseMessage('x'.repeat(700)),null);

// --- Room ---------------------------------------------------------------------------------
function fakeSocket(){
 let attachment=null;const ws={sent:[],closed:null,
  send(t){this.sent.push(JSON.parse(t));},close(code,reason){this.closed={code,reason};},
  serializeAttachment(a){attachment=structuredClone(a);},deserializeAttachment(){return structuredClone(attachment);},
  last(type){return this.sent.filter(m=>m.t===type).at(-1);}};return ws;
}
const sockets=[];const room=createRoom(()=>sockets);
const join=(id,name,color=0)=>{const ws=fakeSocket();sockets.push(ws);assert.equal(room.open(ws,id),true);room.message(ws,JSON.stringify({t:'hello',name,color,p:[1,2,3,0],m:'walk'}),0);return ws;};

const a=join('aaaaaaaaaa','阿明',2);
assert.equal(a.last('welcome').id,'aaaaaaaaaa');
assert.deepEqual(a.last('welcome').players,[]);
const b=join('bbbbbbbbbb','<script>',99);
assert.equal(b.last('welcome').players.length,1);
assert.equal(b.last('welcome').players[0].name,'阿明');
assert.deepEqual(b.last('welcome').players[0].p,[1,2,3,0]);
const joinMsg=a.last('join');
assert.equal(joinMsg.id,'bbbbbbbbbb');assert.equal(joinMsg.name,'script');assert.equal(joinMsg.color,0);

// A sender never receives its own state; others receive a sanitized copy.
const before=a.sent.length;
room.message(a,JSON.stringify({t:'s',p:[10.555,0,-4,1],m:'ride',v:12}),100);
assert.equal(a.sent.length,before);
assert.deepEqual(b.last('s'),{t:'s',id:'aaaaaaaaaa',p:[10.56,0,-4,1],m:'ride',v:12});
// Invalid states and unknown types are dropped.
const bCount=b.sent.length;
room.message(a,JSON.stringify({t:'s',p:[Infinity,0,0,0]}),200);
room.message(a,JSON.stringify({t:'chat',text:'hi'}),200);
room.message(a,'garbage',200);
assert.equal(b.sent.length,bCount);
// State before hello is ignored.
const c=fakeSocket();sockets.push(c);room.open(c,'cccccccccc');
room.message(c,JSON.stringify({t:'s',p:[0,0,0,0]}),300);
assert.equal(b.sent.length,bCount);
assert.equal(room.count(),2);
// Empty name falls back to a guest label.
room.message(c,JSON.stringify({t:'hello',name:'   ',color:1}),300);
assert.match(c.last('welcome').name,/^訪客/);
assert.equal(room.count(),3);
// Rename broadcasts 'name', not a second 'join'.
const joins=a.sent.filter(m=>m.t==='join').length;
room.message(c,JSON.stringify({t:'hello',name:'小華',color:4}),400);
assert.equal(a.sent.filter(m=>m.t==='join').length,joins);
assert.deepEqual(a.last('name'),{t:'name',id:'cccccccccc',name:'小華',color:4});
// New joiners see the latest state of others (attachment survives "hibernation").
const d=join('dddddddddd','D');
assert.deepEqual(d.last('welcome').players.find(p=>p.id==='aaaaaaaaaa').p,[10.56,0,-4,1]);
assert.equal(d.last('welcome').players.find(p=>p.id==='aaaaaaaaaa').m,'ride');

// Rate limit: at most RATE_LIMIT_PER_SEC messages per socket per second.
const dCount=d.sent.length;
for(let i=0;i<RATE_LIMIT_PER_SEC+10;i++)room.message(a,JSON.stringify({t:'s',p:[i,0,0,0]}),5000);
assert.equal(d.sent.length-dCount,RATE_LIMIT_PER_SEC);
room.message(a,JSON.stringify({t:'s',p:[99,0,0,0]}),6100);
assert.equal(d.last('s').p[0],99);

// Leave.
sockets.splice(sockets.indexOf(b),1);room.close(b);
assert.equal(a.last('leave').id,'bbbbbbbbbb');
assert.equal(d.last('leave').id,'bbbbbbbbbb');
room.close(b);// closing twice does not broadcast twice
assert.equal(a.sent.filter(m=>m.t==='leave').length,1);

// Room cap.
while(sockets.length<MAX_PLAYERS){join('x'+sockets.length.toString().padStart(9,'0'),'P');}
const extra=fakeSocket();sockets.push(extra);
assert.equal(room.open(extra,'overflow00'),false);
assert.equal(extra.last('full').t,'full');assert.equal(extra.closed.code,4001);

// --- Wiring -------------------------------------------------------------------------------
assert.equal(typeof MULTIPLAYER_SERVER,'string');
assert.ok(!/(secret|token|password|api[_-]?key)\s*[:=]/i.test(readFileSync(new URL('../multiplayer-config.js',import.meta.url),'utf8')),'no credentials in public config');
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8'),heping=readFileSync(new URL('../heping.js',import.meta.url),'utf8');
assert.match(index,/createMultiplayer\(\{campus:'yanchao'/);
assert.match(heping,/createMultiplayer\(\{campus:'heping'/);
const toml=readFileSync(new URL('../server/multiplayer/wrangler.toml',import.meta.url),'utf8');
assert.match(toml,/new_sqlite_classes = \["CampusRoom"\]/,'Workers Free needs SQLite-backed Durable Objects');
console.log('multiplayer: ok');
