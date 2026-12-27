# 燕窩東北側道路與山坡（2026-12-25）

使用者先問「燕窩及科大附近的非建物地板有沒有符合現實高程」，看過對照結果後同意修正燕窩東北側。

## 對照依據

- 國土測繪中心 WMTS `B5000`（1/5000 基本地形圖）：5 m 等高線與 0.1 m 標高點，讀值存在 `contours.json`（圖磚未存入專案；平面約 ±2 m）。
- 遊戲海拔（`terrain.datum` 90.6 m）整體比地形圖高約 4.7 m：大門標高 86.4、遊戲 91.3；S05／清心路旁路口 113.7、遊戲 118.4。兩點之間實際爬升 27.3 m，遊戲 27.1 m，所以視為一致的基準差，不修正。

## 做法

- `scripts/build-swallow-northeast-grade.py` → `data/swallow-northeast-grade.js`：道路（S11 環手星月大道 218881799）中心線修正量＋山坡 8 m 網格修正量。
- `swallow-northeast-grade.js` 的同一個場同時加在地形（`terrain.js` shaped）與路面（`roads.js` ungriddedSurfaceHeight），所以柏油、人行道、草地、行走高度一起移動，不會有縫。建築平台、道路路線與路寬、`data/elevation.json` 都沒有改。
- 道路：原本離路口 60–130 m 隆起約 2.5 m、再以最陡約 22% 下降；現在一路下坡，最陡約 11%。最多降 4.3 m，東段最多升 1.0 m。離路口 26 m 內與約 270 m 以外不變。
- 山坡：只降低偏高的地面，最多約 6 m；往東在 x 194–218 漸收為零。

## 重建順序

`build-swallow-northeast-grade.py` → `build-stadium.py` → `build-swallow-dorm-interior.py` → `build-building-catalog.py`。
宿舍產生器在不同套件版本下樓板三角網順序會變，只需把 `groups` 的 `site` 與頂層 `site` 接回已提交的 `interior.json`；`buildings/foresight/interior.json` 若因此變動也不要提交。

測試：`tests/swallow-northeast.mjs`。

## 未處理

- 更東側（x > 200）的林地實際是山溝，遊戲仍高 10 m 以上；燕窩正北山丘遊戲低 4–7 m；清心路北段（低約 4 m、偏陡）；科技大樓東北角道路（高約 3 m，推估）；S11 東段 z > -335 低 5–8 m。
- 燕窩東端 1F 陽台轉角的草坡因道路降低而變陡。
