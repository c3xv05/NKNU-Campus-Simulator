// 生科 A／B 館周邊地形與向陽路擋土牆（使用者 2026-12-04）。
// User: the bumpy hillside around the two Bio buildings falls evenly toward 向陽路 (S01, 218881795),
// and no foundation below 1F may show. The model's S01 is ~6 m lower than the drawings (SRTM error), so the
// slope cannot keep 1:1.5 everywhere. The first version used a retaining wall along S01; the user then said the wall
// was ugly (2026-12-04 follow-up): the ground now runs straight down from the apron edge to the S01 shoulder,
// however steep. Apron, shoulder and strip sizes are model choices.
export const biologySite={
 road:218881795,          // 向陽路 S01: the wall stands on its Bio side
 buildings:[444867696,444867695],
 shoulder:.8,             // grass shoulder at road height before the slope (S01 has no sidewalk on this side)
 apron:3.5,               // level ground at 1F height around the buildings (hides the foundation)
 lift:.03,                // apron sits this much above the 1F floor level
 slope:2/3,               // terrace side slopes (1:1.5)
 margin:26,               // fully graded beyond the outermost building stations along S01
 blend:14,                // then blended back to the original hillside
 upBand:6,                // matches roads.js gradeTerrain: road-graded band = half width + 6 m
 strip:5.8,               // exact slope-foot strip beside the shoulder (> 4 m mesh diagonal, < gap to Bio A)
 stripExtend:8,           // strips continue this far past the last steep station
 minRise:.3,              // strips where the slope rises more than this across the strip
 step:.5                  // station spacing along S01 (m)
};
