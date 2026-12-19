// Offline backup (2026-12-19, user: 離線備援). Network first: online visitors always get the latest files and
// every same-origin file they load is kept on the device; offline, or when the network has not answered in
// 4 s, the kept copy is used. So a page opened once (index, heping, drive…) still opens at an exhibition
// without network. Nothing is precached; a file never loaded on this device is not available offline.
const CACHE='nknu-offline-v1',TIMEOUT=4000;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('nknu-offline-')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
// Same file as the cached one (ETag, or Last-Modified + length): skip rewriting tens of MB on every visit.
const stamp=res=>res.headers.get('etag')||((res.headers.get('last-modified')||'')+'|'+(res.headers.get('content-length')||''));
async function keep(cache,request,response){
 if(response.status!==200||response.type!=='basic')return;
 const old=await cache.match(request);
 if(old&&stamp(old)!=='|'&&stamp(old)===stamp(response))return;
 await cache.put(request,response);
}
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const network=fetch(request).then(res=>{event.waitUntil(keep(cache,request,res.clone()));return res;});
  const cached=()=>cache.match(request,{ignoreSearch:request.mode==='navigate'});
  let timer;const slow=new Promise(resolve=>{timer=setTimeout(resolve,TIMEOUT,'slow');});
  try{
   const first=await Promise.race([network,slow]);
   if(first!=='slow'){clearTimeout(timer);return first;}
   const hit=await cached();if(hit){event.waitUntil(network.catch(()=>{}));return hit;}
   return await network;
  }catch(error){clearTimeout(timer);const hit=await cached();if(hit)return hit;throw error;}
 })());
});
