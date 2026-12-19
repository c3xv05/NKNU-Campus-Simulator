// Source: 2026-12-18 user request (S05/S13 Y junction in front of 圖資大樓: grade uneven and too steep).
// Local model correction, not survey data. Additive offset on the shared road height field (roads.js), so asphalt,
// tiles, walking and the blended terrain stay on the same triangles. See facilities/library-junction/README.md.
export const libraryJunctionGrade={
 "id":"library-y-grade",
 "s13":{"road":399830914,"start":22,"end":56,"smoothing":8,"core":12.5,"fade":24},
 "discs":[{"center":[-19,-99],"radius":18,"blend":8,"iterations":400,"keepRoads":[{"road":218881800,"left":10,"right":10}]}],
 "kerbsAfter":[{"line":[[-11.6,-74],[-10.8,-78],[-9.4,-82],[-7.6,-85],[-5.9,-88.59],[-4.44,-92.19],[-2.74,-95.36],[-1.02,-97.86],[0.91,-100.15]],"hermite":true,"core":8,"fade":14,"outer":{"side":1,"core":4,"fade":7}},{"line":[[-25,-104.5],[-20,-104.3],[-15,-106.2],[-10,-108.8],[-5,-111.2],[0,-113.6],[1.5,-114.6]],"hermite":true,"core":3,"fade":6,"outer":{"side":-1,"core":4,"fade":7}}],
 "kerbs":[{"line":[[-11.6,-74],[-10.8,-78],[-9.4,-82],[-7.6,-85],[-5.9,-88.59],[-4.44,-92.19],[-2.74,-95.36],[-1.02,-97.86],[0.91,-100.15],[3.5,-103],[6.5,-106]],"window":36,"ramp":10,"core":4,"fade":10}],
 "reference":"使用者2026-12-18：S05／S13交界路口坡度不平均且太陡。S13從籃球場西南路口降層核心外（站距22m，核心16m外）到路口（站距56m）改為單一均勻縱坡，±4m平均圓順；路口以(-19,-99)為圓心半徑18m的圓盤內改為其邊緣高度的調和（Laplace）曲面，消除分隔島尖端的折痕，內側8m漸變接回。圓盤邊緣、S05本身（中心線兩側10m內，維持人行道橫向水平）、S04／S05路段、西南路口4.68m降幅、道路路線與路寬都不動；數值為模型近似。同日續：扇形停車帶繞進S13的路緣彎道（kerbsAfter）每條平行線改為兩端高度與坡度不變的三次豎曲線，磨圓原本約6m內由+9%轉-17%的頂點；分隔島北緣路緣（S05人行道範圍外，從(-25,-104.5)到S13）同法改為均勻約30%，原本中段有53～55%的陡落。"
};
