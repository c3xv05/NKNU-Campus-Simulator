# 中央廣場南側開口（2026-12-23）

使用者：「優化一下中央廣場，南側開口十分混亂，可以參考空拍圖」。

## 來源與近似

- **依據**：NLSC 2023 正射影像（PHOTO2 z20）與 EMAP。影像不放進儲存庫。
- **影像可辨識**：寰宇東側的直線磚步道與方形圖樣、兩側植栽、繞過高斯西南角的柏油前庭；廣場內西南／西北草坪、圓形樹池、條狀鋪面。
- **模型近似**：步道與前庭的精確寬度、邊石高度、擋土牆高 0.9 m、灌木與樹的大小、圖樣尺寸。
- **未改**：S32（495017564）的路線、寬度、高度。實際的 S32 尾段貼著寰宇南牆，模型位置約偏南 15～20 m，所以前庭比實際長；要移路須使用者另外同意。

## 資料與重建

- `layout.json`：尺寸來源。`u,v` 是致理平面圖座標（公尺），`yard`、`mouthCut`、`line` 是世界座標。
- `python3 scripts/build-plaza-south.py`（Shapely 2.1.2）只改 `data/campus.json` 的 `courtyard-s32`、`courtyard-s32-yard`、下層廣場邊界與草坪、`courtyard.southAccess`。重複執行結果相同。
- 若改 `walk.u` 上端或 `eastEdge`，要從沒有 `courtyard.southAccess` 的資料開始（廣場邊界只在第一次切）。
- `build-campus-corridors.py` 最後會呼叫它，完整重建不會回到舊的彎曲坡道。

## 執行期

- 步道與前庭共用 `campus-corridors/surface.js` 的同一條高度曲線（最大坡度約 4.5%），繪製面就是行走面；前庭的地面種類是道路。
- `renderer.js`：高斯花園西緣擋土牆、廣場邊緣到庭院的立面、邊石、鋪面圖樣、草坪邊、灌木、樹池。擋土牆、灌木、樹池會擋人。
- `mouthCut` 內不畫 S32 的路邊白線、路肩與舊步道碎片。
- 高斯側三層花台改為落到高斯 1F 庭院；高斯 1F 磚牆頂低於廣場地面 12 cm（仍在樓板厚度內，原本會在鋪面上露出紅線）。

測試：`tests/plaza-south.mjs`、`tests/campus-corridors-browser-hook.js`。
