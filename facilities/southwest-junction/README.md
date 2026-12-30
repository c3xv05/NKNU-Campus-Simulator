# 籃球場西南交口追加降高

**2026-12-27：使用者同意取消降低的 4.68 m（`drop` 為 0），見 `facilities/qingxin-road/README.md`。以下為歷史。**

## 2026-11-17：西南路口再降0.8層，累計4.68m；接續Issue #83

使用者要求同一籃球場西南交口再下降0.8層。沿用前輪3.6m模型層高，再降2.88m，加上PR81既有1.8m，累計4.68m；本筆取代先前總降幅1.8m。位置仍[34.4,-136.6]，最新紀錄[Issue #83](https://github.com/c3xv05/NKNU-Campus-Simulator/issues/83)，接續#80。

核心16m仍完整降4.68m；為順接較大降幅，五次平滑融合改依向陽路軸延伸：沿向約87.5m、跨向約66.5m。來源southwest-junction/layout.json的axis／alongScale=1.25／acrossScale=0.95只改外側融合，核心仍圓形；道路、人行道／15cm路緣與鄰地使用同一1.25m網格修正。位置、層高與融合範圍為模型近似，非實測。

保留原道路平面／寬度、球場與建築平台、S11出口與地下層、生科32階、最新PR82霽遠私人衛浴／XYZ1.1倍修正。原始高程檔及S05路面、路緣、人行道高度不變；不恢復任何撤回的S05調坡。以最新9f55a9c起始獨立分支／worktree，沒有覆蓋其他對話。來源仍由build-local-junction-grade.py生成，無須重建平面鋪面。

驗證使用現行累計4.68m，保留16m完整核心並檢查方向性融合外緣、S05路緣／人行道與固定平台；下方前輪1.8m為歷史紀錄。

---

# 籃球場西南路口局部降層

## 2026-11-17：籃球場西南路口降低半層，接續Issue #80

使用者確認其X約34.99／Y高度約13.67指籃球場西南側「向陽路×環手星月大道」交口，平面中心約[34.4,-136.6]，不是平面[34.99,13.67]。本輪最新紀錄[Issue #80](https://github.com/c3xv05/NKNU-Campus-Simulator/issues/80)，接續#78，#9仍只作歷史。

交口核心降低1.8m，依既有3.6m層高取半層；16m核心完整降1.8m，16–70m用端點一、二階導數為零的五次曲線平順接回原高度。核心與融合範圍是模型近似，非測量。此筆取代該路口原南端高程，不恢復撤回S05調坡；路線、路寬、路口圓弧、球場／建築平台與原始高程檔均保留。

來源facilities/southwest-junction/layout.json，build-local-junction-grade.py生成data/local-junction-grade.js。local-junction-grade.js提供共用修正，roads.js在既有高度網格後疊加同1.25m三角網上的修正；瀝青、白磚／15cm路緣、行走騎車與4m鄰側地形整平共用，建築與球場基準受保護。只對含三條指定道路的燕巢路網啟用，和平及合成路網不套用。修改來源跑python scripts/build-local-junction-grade.py；未改平面輪廓，不需重建整校鋪面或DEM。

與路口連動的籃球場南側人行道、球場接地帶及S11停車場出口接路高度會取新道路高度，地下停車層／球場水平面與出口位置不變。保留生科正交輪廓／T／小平台／32階、霽遠室內、候車棚、S05原坡度及其他撤回決定。

測試：node tests/junction-half-floor.mjs；CAMPUS_TEST_URL指定本機站後跑python tests/junction-half-floor-browser.py。來源重建後檢查核心1.8m、範圍外／S05不變、人行道15cm、三路雙向步行騎車，以及S11出口與球場接續。
