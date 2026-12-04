// 生科 A／B 館周邊地形與向陽路擋土牆（使用者 2026-12-04）。
// User: the bumpy hillside around the two Bio buildings falls evenly toward 向陽路 (S01, 218881795),
// and no foundation below 1F may show. The model's S01 is ~6 m lower than the drawings (SRTM error), so the
// slope cannot reach the road edge everywhere: the user chose a retaining wall along the S01 shoulder that
// takes the remaining height (option 「沿路擋土牆」). Slope, apron, shoulder and wall sizes are model choices.
export const biologySite={
 road:218881795,          // 向陽路 S01: the wall stands on its Bio side
 buildings:[444867696,444867695],
 shoulder:.8,             // road edge -> retaining-wall face (S01 has no sidewalk on this side)
 wallThickness:.3,
 parapet:.4,              // parapet above the upper ground (tapers with the wall height)
 footing:.3,
 apron:3.5,               // level ground at 1F height around the buildings (hides the foundation)
 lift:.03,                // apron sits this much above the 1F floor level
 slope:2/3,               // 1:1.5 from the apron edge down toward S01
 margin:26,               // fully graded beyond the outermost building stations along S01 (wall ends inside)
 blend:14,                // then blended back to the original hillside
 upBand:6,                // matches roads.js gradeTerrain: road-graded band = half width + 6 m
 strip:5.8,               // exact upper-ground strip behind the wall (> 4 m mesh diagonal, < gap to Bio A)
 stripExtend:8,           // strips continue this far past the last wall station
 step:.5                  // station spacing along S01 (m)
};
