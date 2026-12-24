# 中央廣場南側開口（2026-12-23）

使用者：「優化一下中央廣場，南側開口十分混亂，可以參考空拍圖」。

## 來源與近似

- **依據**：NLSC 2023 正射影像（PHOTO2 z20）與 EMAP。影像不放進儲存庫。
- **影像可辨識**：寰宇東側的直線磚步道與方形圖樣、兩側植栽、繞過高斯西南角的柏油前庭；廣場內西南／西北草坪、圓形樹池、條狀鋪面。
- **模型近似**：步道與前庭的精確寬度、邊石高度、擋土牆高 0.9 m、灌木與樹的大小、圖樣尺寸。
- S32（495017564）等道路後來已依空拍圖移位，見文末。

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

## 2026-12-23 續：S26／S27／S28／S32 依空拍圖移位（方案 C＋）

依據：國土測繪中心 2023 正射影像（PHOTO2 z20）與電子地圖，量測誤差約 ±1～2 m。設定在 `layout.json` 的 `roads`。

- **看得清楚**：S26、S28 的位置與寬度（約 6.5 m，模型 6.4 m）；S27 北口雙排虛線、中央一排橫向機車格、西側往南與東側往北的箭頭；路面沒有白邊線。
- **樹蔭下、以電子地圖或拉亮影像推定**：S32 尾段、S27 南端彎道與機車格末端。S27 接 S05 的位置不動（斑馬線緊接其南）。
- **模型近似**：路口圓角 5 m、縱坡（`data/approach-road-grade.js`，約 14%／12% 均勻坡，原本 26～28%）、林緣補植（`data/s32-forest.js`）。
- `data/s05-frontage-grade.js` 的 `knotOffsets` 抵消路口移位造成的節點高度變化，致理與高斯前的 S05 高度不變（差 < 2 cm）。
- `beforeApproachRealign` 保存舊路線；`landscape.js` 的種子序列仍用舊路線，其他地方的植物不會跟著變動。

重建順序（`REBUILD_WINDOW=-172,-184,-38,-100`，整套約 45 秒，可重複執行）：

1. `scripts/realign-s32-approach.py`
2. `scripts/build-plaza-south.py`
3. 在 `scripts/` 內：`build-sidewalk-plan.py`、`build-motor-pavement-plan.py`
4. `scripts/build-road-regions.py`（之後把 `roadRegionRevision` 改回原值，以免使用者瀏覽器內的區域草稿失聯）
5. `scripts/build-r04-vegetation.py`
6. `scripts/build-gauss-interior.py`（需要 `cv2`、PyMuPDF）→ `scripts/build-plaza-south.py` → `scripts/splice-gauss-courts.py`：高斯西側草坡貼著 S28 路緣，道路改了就要重算

`data/sidewalk-sections.js` 只更新了 S05、S26～S28、S32 的 `line`，不要整份重建。測試：`tests/s32-approach.mjs`、`tests/plaza-south.mjs`。

## 2026-12-24 續：下層廣場植栽與鋪面

同一張正射影像拉亮暗部後補上（設定在 `layout.json` 的 `bands`、`terrace`、`trees`、`shrubPoints`、`shrubs`）：

- **看得清楚**：條狀鋪面是相連的 Z 形；西北草坪東緣有樹叢；高斯側階梯花圃長滿樹。
- **較不確定**：寰宇前草坪裡偏紅的長方形，視為與草坪齊平的紅磚平台。
- **模型近似**：樹種、大小、棵數、灌木間距；草坪改為較柔和的綠色並加草紋。
- 未做：高斯前鋪面上的斜向暗帶與兩個深色圖樣，影像無法判斷是什麼。

只改這些欄位時，跑完 `build-plaza-south.py` 後只取 `courtyard.southAccess` 併回原本的 `data/campus.json`；樓板邊界的重算差異只是座標捨入，不必提交。
