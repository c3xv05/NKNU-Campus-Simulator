// Registers sw.js (offline backup) and reports what this device keeps. Skipped for automated browsers
// (navigator.webdriver: tests route their own index.html) and with ?sw=0.
export const OFFLINE_CACHE='nknu-offline-v1';
export function registerOffline(){
 if(!('serviceWorker' in navigator)||!window.isSecureContext||navigator.webdriver)return null;
 if(new URLSearchParams(location.search).get('sw')==='0')return null;
 const url=new URL('./sw.js',import.meta.url);
 return navigator.serviceWorker.register(url,{scope:new URL('./',import.meta.url).pathname}).catch(()=>null);
}
export async function offlineSummary(){
 if(!('caches' in window))return null;
 try{
  const keys=await(await caches.open(OFFLINE_CACHE)).keys();
  const est=await navigator.storage?.estimate?.();
  return {files:keys.length,mb:est?.usage?Math.round(est.usage/1048576):null,online:navigator.onLine};
 }catch{return null;}
}
