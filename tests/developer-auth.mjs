// 開發者分級：站長／協作者密碼、舊登入狀態失效、限定車權限；倉庫裡不可再出現明碼密碼。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const store=new Map([['nknu-developer-session-v1','active']]);
globalThis.sessionStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
const auth=await import('../developer-auth.js');
const {CREDENTIALS:fixture}=await import('./developer-credentials-fixture.js');
const {CREDENTIALS:real}=await import('../developer-credentials.js');
assert.equal(auth.isDeveloper(),false,'an old single-level session must not stay logged in');
for(const wrong of ['','wrong','test-owner-pas'])assert.equal(await auth.loginDeveloper(wrong,fixture),null);
assert.equal(await auth.loginDeveloper('test-owner-pass'),null,'the test password must not open the real site');
assert.equal(auth.isDeveloper(),false);
const {LIMITED_MODELS}=await import('../vehicles/limited-cars.js');
const zx=readFileSync(new URL('../vehicles/zx/zx-car.js',import.meta.url),'utf8');
assert.match(zx,/id: 'zx'.*ownerOnly: true/);
assert.deepEqual(LIMITED_MODELS.filter(m=>m.ownerOnly).map(m=>m.id),['rmp4']);
const usable=()=>LIMITED_MODELS.filter(auth.canUseLimited).map(m=>m.id);
assert.deepEqual(usable(),[]);
assert.equal(await auth.loginDeveloper('test-helper-pass',fixture),'helper');
assert(auth.isDeveloper()&&!auth.isOwner());assert.equal(store.get('nknu-developer-session-v1'),'helper');
assert.deepEqual(usable(),LIMITED_MODELS.map(m=>m.id).filter(id=>id!=='rmp4'));
assert.equal(await auth.loginDeveloper('test-owner-pass',fixture),'owner');
assert(auth.isOwner());assert.equal(usable().length,LIMITED_MODELS.length);
auth.logoutDeveloper();assert(!auth.isDeveloper()&&!store.has('nknu-developer-session-v1'));
for(const role of ['owner','helper']){assert(real[role].iterations>=600000);assert.match(real[role].salt,/^[0-9a-f]{32}$/);assert.match(real[role].hash,/^[0-9a-f]{64}$/);assert.notEqual(real[role].hash,fixture[role].hash);}
console.log('PASS: two developer levels, wrong passwords rejected, owner-only cars, hashed credentials only');
