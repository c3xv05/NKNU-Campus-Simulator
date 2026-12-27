// 科技大樓周邊兩條道路的縱坡（2026-12-25 使用者：「周遭地形高程怪怪的。尤其是西邊那條路」，之後更正：「講錯了我覺得奇怪的是東側」）。疊加在共用道路高度場上（local-road-grade.js）；knotsAt 為沿中心線里程（m）。
// 對照國土測繪中心 1/5000 地形圖（WMTS B5000，5 m 等高線），先扣掉遊戲一致的 +4.7 m 基準差；1F 約為實際 115.0 m。
// 293423736（東側、北側）：路口標高 113.7，115 m 等高線在約 30 m 處橫切，北段在 115–120 m 之間、沒有標高點；照片裡北段與 1F 幾乎齊平，所以採 1F 高度（原資料高出最多 4.8 m）。
export const technologyRoadGrade={"road":293423736,"knotsAt":[0.5,72,135.9],"knotOffsets":[0,-4.76,-1.72],"smoothing":10,"rampNorth":0.4,"rampSouth":0.1,"openEnd":true,"keepRoads":[218881799,293423735,218881793],"core":6,"fade":22,"reference":"2026-12-25 使用者指出東側道路高程不對；依照片改為約 2% 緩坡升到 1F 高度後齊平。"};
// 1181959596（西側盡頭路）：115 m 等高線在離路口約 40 m 處橫切並沿路的西緣往北，所以由路口往北降到約 1F 高度；原資料反而往北升到高出 1F 1.7 m。
export const technologyWestRoadGrade={"road":1181959596,"knotsAt":[0.5,30,70.8],"knotOffsets":[-1.6,-1.7,1.5],"smoothing":8,"rampNorth":0.1,"rampSouth":0.1,"openStart":true,"openEnd":true,"keepRoads":[293423735,218881795],"core":5,"fade":20,"reference":"2026-12-25 依 1/5000 地形圖 115 m 等高線；2026-12-27 南端隨南側環路抬高。"};
// 293423735（南側環路，2026-12-27 使用者同意修正）：東路口標高 113.7、115 m 等高線在約 45 m 處橫切、西南路口標高 117.4、120 m 等高線在約 172 m 處；原資料中段卻凹到 112.5。
// 改為一路緩升；科技大樓前庭前面取等高線下緣（約低 0.5 m，在圖面精度內），讓紅磚前庭不必做成凹坑。172 m 以西不動。
export const technologySouthRoadGrade={"road":293423735,"knotsAt":[0.5,45,128,138,148,157,172],"knotOffsets":[0,2.0,2.1,2.55,2.95,0.75,0.05],"smoothing":10,"rampNorth":0.4,"rampSouth":10,"keepRoads":[293423736,218881799,218881793,1181959596,218881795],"core":13,"fade":34,"reference":"2026-12-27 依 1/5000 地形圖標高點與等高線。"};
// 218881795（向陽路上段）：路口隨環路抬高 2.2 m，以單一坡度（約 12%）在 64 m 內接回原高程，生科館與球場前面不動。
export const xiangyangTopGrade={"road":218881795,"knotsAt":[0.5,64],"knotOffsets":[2.2,0],"smoothing":10,"rampNorth":0.1,"rampSouth":8,"openStart":true,"keepRoads":[293423735,1181959596],"core":9,"fade":26,"reference":"2026-12-27 隨西南路口標高點 117.4 調整。"};
