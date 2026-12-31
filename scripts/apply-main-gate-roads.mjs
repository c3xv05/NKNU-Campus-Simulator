// Applies the lane lines and the two road mouths of facilities/main-gate/layout.json to data/campus.json (idempotent).
// The former lines and widths stay in beforeGateRealign: landscape.js uses them for the seeded plant sequence.
import fs from 'node:fs';import{prepareRoadCurves}from'../roads.js';import{gateBedRing}from'../gate-bed.js';
const root=new URL('../',import.meta.url),file=new URL('data/campus.json',root),c=JSON.parse(fs.readFileSync(file)),{lanes,mouths}=JSON.parse(fs.readFileSync(new URL('facilities/main-gate/layout.json',root)));
c.flowerbed.ring=gateBedRing();
for(const r of c.roads){
 if(lanes[r.osm]){r.line=r.sourceLine=r.preservedLine=lanes[r.osm];continue;}
 const m=mouths[r.osm];if(!m)continue;
 r.beforeGateRealign||={line:r.line,sourceLine:r.sourceLine,preservedLine:r.preservedLine,widthTransition:r.widthTransition};
 const old=r.beforeGateRealign,mouth=src=>m.end?[...src.slice(0,-1),m.end]:[...m.start,...src.slice(src.findIndex(p=>p[0]>m.startUntilX))];
 r.sourceLine=mouth(old.sourceLine);                      // coarse source points
 if(old.preservedLine)r.preservedLine=mouth(old.preservedLine);   // the fine committed curve is spliced on its own
 r.widthTransition={...old.widthTransition,...m.widthTransition};for(const k in r.widthTransition)if(r.widthTransition[k]===null)delete r.widthTransition[k];
}
const ready=prepareRoadCurves(c.roads);
for(let i=0;i<c.roads.length;i++)if(mouths[c.roads[i].osm])c.roads[i].line=ready[i].line;
fs.writeFileSync(file,JSON.stringify(c));
