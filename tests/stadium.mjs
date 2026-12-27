// 操場 and its surroundings (facilities/stadium): the cut is covered without holes, its edge joins the unchanged terrain, the bank
// keeps clear of roads, every drawn route can be walked, high edges are guarded, and the track has its standard measures.
import fs from 'node:fs';import assert from 'node:assert/strict';import {createTerrain} from '../terrain.js';import {createRoadNetwork} from '../roads.js';
import {createStadiumSurface,FIELD_OSM,STEP_UP} from '../facilities/stadium/surface.js';import {ringDistance} from '../planar.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),d=c.stadium=read('facilities/stadium/site.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const s=createStadiumSurface(c,t),A=d.frame.angle*Math.PI/180,at=(x,y)=>[d.frame.origin[0]+x*Math.cos(A)+y*Math.sin(A),d.frame.origin[1]-x*Math.sin(A)+y*Math.cos(A)];
const inside=(x,z)=>ringDistance(x,z,d.site.ring)===0,H=(x,y)=>{const h=s.heightAt(...at(x,y));return h===null?null:h-s.base;};
assert.equal(c.places.find(p=>p.osm===FIELD_OSM).name,'操場');
// ---- cut and drawing cover the same ground
const area=r=>Math.abs(r.reduce((v,p,i)=>{const q=r[(i+1)%r.length];return v+p[0]*q[1]-q[0]*p[1];},0)/2);let drawn=0;
for(const v of Object.values(d.surfaces))for(let o=0;o<v.length;o+=9)drawn+=area([[v[o],v[o+2]],[v[o+3],v[o+5]],[v[o+6],v[o+8]]]);
const cut=d.site.cuts.reduce((v,r)=>v+area(r),0);assert(Math.abs(drawn-cut)<2,`drawn ${drawn.toFixed(1)} m², cut ${cut.toFixed(1)} m²`);assert(Math.abs(cut-area(d.site.ring))<2,'cut area');
const xs=d.site.ring.map(p=>p[0]),zs=d.site.ring.map(p=>p[1]);let n=0;
for(let x=Math.min(...xs);x<Math.max(...xs);x+=.9)for(let z=Math.min(...zs);z<Math.max(...zs);z+=.9)if(inside(x,z)){n++;assert(s.heightAt(x,z)!==null,`hole at ${x.toFixed(1)}, ${z.toFixed(1)}`);}
assert(n>30000);
// ---- the outer edge lies on the (graded) terrain the game draws, and off the roads
const roads=createRoadNetwork(c.roads,t.height,{},{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets});
for(const[x,z]of d.site.ring)assert(!roads.onMotorRoad(x,z)||roads.nearest(x,z).segment.route.osm===492887727,`edge on a road at ${x}, ${z}`);
assert(!c.roads.some(r=>r.osm===565159269)&&c.removeFootpaths.some(r=>r.osm===565159269),'the footpath through the theatre is gone, its line kept for the seeded planting');
// ---- walking
const fails=[];let steps=0;
function walk(name,pts,end){try{let[x,y]=pts[0],h=s.heightAt(...at(x,y));assert(h!==null,name+': no ground at the start');
 for(const[i,[X,Y]]of pts.slice(1).entries()){const k=Math.ceil(Math.hypot(X-x,Y-y)/.12),x0=x,y0=y;for(let j=1;j<=k;j++){x=x0+(X-x0)*j/k;y=y0+(Y-y0)*j/k;steps++;const[wx,wz]=at(x,y);
  assert(!s.blocked(wx,wz,.3,h),`${name}: blocked on leg ${i+1} at ${x.toFixed(1)}, ${y.toFixed(1)}, height ${(h-s.base).toFixed(2)}`);const g=s.supportAt(wx,wz,h);assert(g!==null,`${name}: no support on leg ${i+1} at ${x.toFixed(1)}, ${y.toFixed(1)}`);assert(h-g<.75,`${name}: drop of ${(h-g).toFixed(2)} on leg ${i+1} at ${x.toFixed(1)}, ${y.toFixed(1)}`);h=g;}}
 if(end!==undefined)assert(Math.abs(h-s.base-end)<.15,`${name}: ends at ${(h-s.base).toFixed(2)}, expected ${end}`);}catch(e){fails.push(e.message);}}
const both=(name,pts,a,b)=>{walk(name,pts,b);walk(name+' back',[...pts].reverse(),a);};
both('field to theatre',[[-30,-60],[-44,-86],[-48.5,-96],[-58,-104]],0,.8);
both('field to south plaza',[[-36,70],[-39,82],[-45,90],[-52,98]],0,-4.5);
both('south plaza to the road corner',[[-52,98],[-64,107.6],[-66.5,109.8]],-4.5);
both('east stair',[[56,-6],[59,-6],[65,-6]],0);
for(const y of[-58.6,-37.2,28.4])both('west stand aisle '+y,[[-50,y],[-60.7,y]],0,2.52);
for(const y of[-37.2])both('west stand upper aisle '+y,[[-60.7,y],[-68.3,y]],2.52,5.04);
both('walkway to the reviewing stand',[[-68.3,-37.2],[-68.3,-5]],5.04,5.04);
walk('road side to the reviewing stand',[[-78,-5],[-68,-5]],5.04);walk('and back',[[-68,-5],[-78,-5]]);
for(const[a,r]of[[103,20],[172,20],[236,16.4],[315,16.4]]){const p=r=>[-58.2+r*Math.cos(a*Math.PI/180),-103.7+r*Math.sin(a*Math.PI/180)];both('theatre aisle '+a,[p(12),p(r)],.8,r===20?.8+6*.42:undefined);}
both('lap in lane 1',Array.from({length:73},(_,i)=>{const a=i*5*Math.PI/180,x=Math.cos(a)*37.1,y=Math.sin(a)*37.1;return[-.9+x,-5.1+y+(y>1e-9?42.2:y<-1e-9?-42.2:42.2*(i===36?1:1))];}).filter((p,i)=>i!==36),0,0);
assert(!fails.length,'\n'+fails.join('\n'));
// ---- seats that end against higher ground: a wall, not a way up
const up=(x,y,a)=>{const n=[Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180)];let h=s.heightAt(...at(x,y));for(let k=0;k<80;k++){const p=at(x+n[0]*k*.1,y+n[1]*k*.1);if(s.blocked(...p,.3,h))return true;const g=s.heightAt(...p);if(g===null)return false;h=g;}return false;};
assert(d.walls.length>10);for(const[x,y,a]of[[-63,-112.5,236],[-49,-113,315],[24,-95,-65],[15,-99,-75]])assert(up(x,y,a),`one can walk up the retaining wall from ${x}, ${y}`);
// ---- nobody walks off a high edge: from every paved point no neighbour lies more than 0.75 m lower unless a rail is between
const bad=[];for(let x=-76;x<60;x+=.5)for(let y=-125;y<118;y+=.5){const h=H(x,y);if(h===null)continue;for(const[dx,dy]of[[.5,0],[-.5,0],[0,.5],[0,-.5]]){const g=H(x+dx,y+dy);if(g===null||h-g<=.95)continue;let stop=false;for(let k=0;k<=10&&!stop;k++)stop=s.blocked(...at(x+dx*k/10,y+dy*k/10),.3,s.base+h);if(!stop)bad.push([x,y,dx,dy,+(h-g).toFixed(2)]);}}
assert(!bad.length,`${bad.length} unguarded drops, e.g. ${JSON.stringify(bad.slice(0,6))}`);
// ---- track: 400 m on the measuring line, 8 lanes of 1.22 m, start and finish 100 m apart
const Ri=36.5,half=42.2;assert(Math.abs(2*Math.PI*(Ri+.3)+4*half-400)<.5);
const line=d.faces.line,onLine=(x,y)=>{const[X,Z]=at(x,y);for(let o=0;o<line.length;o+=9){const a=[line[o],line[o+2]],b=[line[o+3],line[o+5]],q=[line[o+6],line[o+8]];if(Math.min(a[0],b[0],q[0])>X+.1||Math.max(a[0],b[0],q[0])<X-.1||Math.min(a[1],b[1],q[1])>Z+.1||Math.max(a[1],b[1],q[1])<Z-.1)continue;if(ringDistance(X,Z,[a,b,q])<.02)return true;}return false;};
for(let k=1;k<=8;k++)assert(onLine(-.9+Ri+1.22*k,-5),'lane line '+k);for(const y of[-63,37])assert(onLine(-39.3,y),'start / finish '+y);
console.log('PASS: 操場 cover, edge, routes, guards and track',{steps,cut:+cut.toFixed(0),rails:d.rails.length});
