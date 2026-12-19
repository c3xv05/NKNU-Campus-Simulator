// Browser tests need Playwright and a static server on 127.0.0.1:8000. The plain-node CI job has neither,
// so there a browser test reports SKIP and exits 0 instead of failing; run them locally to really check.
import {createRequire} from 'node:module';
import http from 'node:http';
export async function requireBrowser(from,name,base='http://127.0.0.1:8000/'){
 let playwright;
 try{playwright=createRequire(from)('playwright');}   // run with NODE_PATH=$(npm root -g) if not installed locally
 catch{console.log(`SKIP ${name}: Playwright is not installed`);process.exit(0);}
 const up=await new Promise(resolve=>{const req=http.request(base+'index.html',{method:'HEAD',timeout:3000},res=>{res.resume();resolve(res.statusCode<500);});req.on('error',()=>resolve(false));req.on('timeout',()=>{req.destroy();resolve(false);});req.end();});
 if(!up){console.log(`SKIP ${name}: no static server on ${base}`);process.exit(0);}
 return playwright;
}
