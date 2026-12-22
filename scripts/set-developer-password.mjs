// 更換開發者密碼：node scripts/set-developer-password.mjs owner|helper
// 預設產生一組隨機密碼並印出一次；要自訂就從標準輸入給（短密碼可用，但雜湊是公開的，很快就能被試出來）：
//   node scripts/set-developer-password.mjs helper --stdin
// 倉庫是公開的：只有加鹽雜湊會寫進 developer-credentials.js，密碼本身不要存進倉庫。
import {randomBytes,randomInt} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {hashPassword} from '../developer-auth.js';
import {CREDENTIALS} from '../developer-credentials.js';
const role=process.argv[2],custom=process.argv[3]==='--stdin';
if(!['owner','helper'].includes(role)){console.error('用法：node scripts/set-developer-password.mjs owner|helper [--stdin]');process.exit(1);}
const ALPHABET='abcdefghjkmnpqrstuvwxyz23456789';   // 去掉容易看錯的 i l o 0 1
const random=()=>Array.from({length:4},()=>Array.from({length:4},()=>ALPHABET[randomInt(ALPHABET.length)]).join('')).join('-');
const password=custom?readFileSync(0,'utf8').trim():random();
if(!password){console.error('密碼不可空白。');process.exit(1);}
if(password.length<12)console.warn('提醒：這組密碼很短，別用在其他帳號。');
const salt=randomBytes(16).toString('hex'),iterations=600000;
const next={...CREDENTIALS,[role]:{salt,iterations,hash:await hashPassword(password,salt,iterations)}};
writeFileSync(new URL('../developer-credentials.js',import.meta.url),`// 由 scripts/set-developer-password.mjs 產生；只有加鹽雜湊，沒有密碼。\nexport const CREDENTIALS=${JSON.stringify(next,null,1)};\n`);
if(!custom)console.log(`${role} 新密碼：${password}`);
console.log('已更新 developer-credentials.js（提交並部署後生效）。');
