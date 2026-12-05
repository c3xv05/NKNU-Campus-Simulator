// Serve the repository from disk through Playwright routes, so browser tests need no local server.
// Register it before more specific routes (later routes take precedence in Playwright).
import {readFileSync} from 'node:fs';
const root=new URL('..',import.meta.url);
const TYPES={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',svg:'image/svg+xml',glb:'model/gltf-binary',gltf:'model/gltf+json',pdf:'application/pdf',mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav',webp:'image/webp'};
export async function serveRepo(context,base){
  await context.route(base+'**',route=>{
    const path=decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/,'')||'index.html';
    if(path.split('/').includes('..'))return route.fulfill({status:403,body:''});
    try{route.fulfill({body:readFileSync(new URL(path,root)),contentType:TYPES[path.split('.').pop().toLowerCase()]||'application/octet-stream'});}
    catch{route.fulfill({status:404,body:''});}
  });
}
