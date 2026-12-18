// Source: 2026-12-18 user request (S05/S13 Y junction in front of 圖資大樓: grade uneven and too steep).
// Local model correction, not survey data. Additive offset on the shared road height field (roads.js), so asphalt,
// tiles, walking and the blended terrain stay on the same triangles. See facilities/library-junction/README.md.
export const libraryJunctionGrade={
 "id":"library-y-grade",
 "s13":{"road":399830914,"start":22,"end":56,"smoothing":8,"core":12.5,"fade":24},
 "disc":{"center":[-19,-99],"radius":18,"blend":8,"iterations":400,"keepRoads":[{"road":218881800,"left":10,"right":10}]},
 "reference":"使用者2026-12-18：S05／S13交界路口坡度不平均且太陡。S13從籃球場西南路口降層核心外（站距22m，核心16m外）到路口（站距56m）改為單一均勻縱坡，±4m平均圓順；路口以(-19,-99)為圓心半徑18m的圓盤內改為其邊緣高度的調和（Laplace）曲面，消除分隔島尖端的折痕，內側8m漸變接回。圓盤邊緣、S05本身（中心線兩側10m內，維持人行道橫向水平）、S04／S05路段、西南路口4.68m降幅、道路路線與路寬都不動；數值為模型近似。"
};
