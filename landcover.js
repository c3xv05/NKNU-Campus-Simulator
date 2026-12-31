import {observedRegionAt} from './observed-landscape.js';
import {r04RegionAt} from './r04-vegetation.js';
import {siteLawnAt} from './site-levels.js';
import {isS06WestForest} from './terrain-calibration.js';
import {zones} from './legacy-zones.js';
import {inBiyinShoreForest} from './biyin-shore-forest.js';
import {gateGroveAt} from './gate-grove.js';
import {inYanchaoOutsideForest} from './yanchao-outside-forest.js';
export const landcover={
 A1:{type:'forest',label:'樹林',note:'舊版區域備註；擋土牆已依後續指示移除。入口三角區為尖端朝南的水滴花圃。'},
 A2:{type:'flowers',label:'花田',note:'大部分空地為花田。'},
 A3:{type:'forest',label:'樹林',note:''},
 B1:{type:'forest',label:'樹林',note:'建築與道路以外基本為樹林。'},
 B2:{type:'forest',label:'樹林',note:'建築與道路以外基本為樹林。'},
 C2:{type:'mixed',label:'北側樹林／其餘雜草',note:'最北側道路以北為樹林；其餘非建築及道路處為雜草。'},
 C3:{type:'weeds',label:'雜草',note:'暫依本次訊息最後一句配置；前文另有樹林描述，待確認。'},
 D3:{type:'weeds',label:'雜草',note:'非建築與道路處為雜草。'}
};
export const northernRoad=[[-195,-259],[-181,-276],[-167,-289],[-121,-311],[-74,-358],[-64,-396],[-17,-427],[0,-435]];
export function zoneAt(x,z){return zones.find(q=>{const[w,n,e,s]=q.box;return x>=w&&x<e&&z>=n&&z<s;});}
export function coverAt(x,z,legacy=false){
 // 碧茵湖 lakeside forest (2026-12-05) is current-only, so the frozen seeded plant sequence (legacy=true) is unchanged.
 if(!legacy&&inBiyinShoreForest(x,z))return 'forest';
 // Southeast of the gate circle (2026-12-31), current-only for the same reason.
 if(!legacy){const grove=gateGroveAt(x,z);if(grove)return grove;if(z>=576||z>527&&x>-304&&x<-232)return 'forest';}   // the rest: both sides of 校區聯絡道 (gate-outside.js)
 // Outside the campus boundary is forest (2026-12-06), also current-only.
 if(!legacy&&inYanchaoOutsideForest(x,z))return 'forest';
 const observed=observedRegionAt(x,z);if(observed==='R09')return 'forest';if(observed==='R02')return 'flowers';
 const refined=r04RegionAt(x,z,legacy);if(refined)return refined.category==='forest'?'forest':'lawn';
 if(siteLawnAt(x,z,legacy))return 'lawn';
 if(isS06WestForest(x,z))return 'forest';
 const zone=zoneAt(x,z),record=zone&&landcover[zone.id];if(!record)return 'unknown';
 if(record.type!=='mixed')return record.type;
 let boundary=-435;
 for(let i=1;i<northernRoad.length;i++){
  const a=northernRoad[i-1],b=northernRoad[i];if(x<=b[0]){const t=Math.max(0,Math.min(1,(x-a[0])/(b[0]-a[0])));boundary=a[1]+(b[1]-a[1])*t;break;}
 }
 return z<boundary?'forest':'weeds';
}
