// Road stretches where one side has NO sidewalk (and therefore no roadside planter either).
// side uses the route normal (-dz, dx), as in sidewalk-layout.js; from/to are metres along the route (pavement.js routeSections).
// User 2026-12-08: in reality the west sidewalk of S03 (師大路二段) / S02 (師大路一段) stops at 映月湖 and does not reach the
// main gate. The kept S03 west sidewalk ends where the 映月湖 lake footpath (OSM 396000114) leaves the S03/S02 junction
// (S03 d ≈ 209 m, just south of the lake's southern tip at d ≈ 201 m); everything south of it on the west side is removed.
export const sidewalkGaps=[
 {id:'S03-west-south-of-lake',road:399030881,side:1,from:209,to:Infinity},
 {id:'S02-west',road:399030880,side:1,from:-Infinity,to:Infinity},
];
export function inSidewalkGap(osm,side,distance){
 return sidewalkGaps.some(g=>g.road===osm&&g.side===side&&distance>=g.from&&distance<=g.to);
}
