# 高斯大樓

修改 `building.json` 的 geometry 與 appearance 後，於專案根目錄執行 `python scripts/build-building-catalog.py`。

使用者提供之照片；依牆色、構架、入口及招牌重建，尺寸為近似值。

## 2026-11-18：依平面圖定位（物理系館）

- `source/floor-B.pdf`、`floor-1.pdf`～`floor-7.pdf`：學校營繕組公開的物理系館平面圖（S=1/200縮印）。
- `plan.json`：各層外框（致理圖面公尺框架，與 `buildings/zhili/plan.json` 相同）、2F露台「接未來廣場」、1F西側庭院。
- 定位：依致理1F圖面「物理系館」東北角階梯形外框；檢核：高斯1F西北視聽階梯教室的屋頂（2F露台）正好落在致理1F圖面南側的±0方格鋪面。使用者說明：致理1F＝寰宇1F＝高斯2F（下層廣場），致理2F＝寰宇2F＝高斯3F（上層廣場，高斯不接）。
- 外殼 `ring`＝3F外框截去東側露台（edge 0＝S05側主立面，北→南），比原位置北移約12m（北端約18.7m、南端約7m）。原輪廓保留為 `beforeDrawingFootprint`／`terrainRing`（地形墊與平台高程錨點不變，1F仍為遊戲35.45）。
- 2F露台併入中央廣場下層，下方1F視聽翼暫以實心磚基座表示；高斯其餘1F範圍與原外殼範圍不再是廣場。
- 待做：1F／2F可步行室內（task：用致理同一流程做1～3F）、1F西側庭院與上2F露台的寬樓梯、B1、依圖面立面。

## 2026-11-18：1F～3F 空房間室內（依使用者確認的平面判讀）

- `plan.json` 的 `floors`：物理館 1F～3F 判讀（房名照圖面手動標註；103／104 為同一間 L 形教室，2F 玄關上方兩間「未標示房間」），座標為致理圖面公尺；`floorOffsets` 為各層圖面對齊 1F 的平移，`stairCores` 為四座疊放梯間。
- `interior.json` 由 `python scripts/build-gauss-interior.py` 生成（沿用致理流程）：1F～3F 可走，4F～7F 實心但外牆窗依 3F 圖面；層高 3.6m，1F 仍為遊戲 35.45。
- 入口：1F 東側玄關（S05，門外戶外台階）、西側入口平台（門內平台＋台階）、西側庭院門；2F 兩道門通「接未來廣場」露台（下層廣場）。
- 1F 西側庭院與花園：中央廣場 `gaussCourt`／`gaussGarden`（高斯 1F 高）；寬樓梯由庭院上下層廣場。原本暫代的實心體與舊連通廊基礎在有室內後取消。
- 執行端與致理共用 `buildings/zhili/interior.js`（以 OSM 註冊多棟），最低層下方補基礎實心，避免地形裁切露縫。
- 未做：家具、廁所隔間、B1、依照片的立面細節。

## 2026-11-29：平面圖與遊戲現況全面體檢與修正

- **向量 PDF 抽牆取代舊版邊界推牆**：新增 `scripts/extract-gauss-walls.py` 直接由 `source/floor-{1,2,3}.pdf` 向量雙線抽取實牆至 `buildings/gauss/walls.json`，重寫 `scripts/build-gauss-interior.py`（5 cm 細格點），徹底消除全棟門扇開啟弧線被轉成弧形實牆（含 101 講台大弧、各教室與走廊弧牆）及 `carve()` 亂挖假門的問題。
- **補平外牆門弧 V 形缺口與 1F 玄關入口平台**：修正 1F–3F 外框所有門弧凹口（含 1F S05 主玄關、2F 門廳南外牆鋸齒、3F 甲梯東北 45° 凹口），「高斯大樓」招牌完整無遮擋；1F 主玄關內縮門廊補齊磁磚鋪面（`PORCH_1F`）並切地消除草皮穿出。
- **全棟 100% 房間／廁所／樓梯可達**：打通原本封死的 2F 門廳與兩側未標示房間、3F 甲梯入口與 1F–3F 窄口廁所，並以牆段真開口自動產生門楣、門框（`frame`）與朝向走廊的房號／房名門牌（`out`、`label`）；保留 1F 甲梯與 110 轉角柱。
- **樓層隔離與室內裝修**：`buildings/zhili/interior.js` 窗台底緣改止於樓板底（`y - SLAB`，不再向下 `y - 0.45` 穿入下層天花板 25 cm）；高斯加入與致理同級的 `finish`（60 cm 地磚、外磚內米白牆、黑色踢腳板、無光照輕鋼架天花板與燈具）。
- **驗證**：`tests/gauss-interior.mjs` 新增 1F–3F 全空間 BFS 可達性與 8 段樓梯實走斷言，與 `zhili-interior`、`library-interior`、`teaching-quarter`、`campus-plazas`、`campus-corridors`、`spatial-corrections`、`s05-frontage-grade`、`two-level-plaza`、`gauss-stop`、`travel-landscape` 全數通過；3D 無頭瀏覽器實機截圖 0 錯誤。

## 2026-12-23：照平面圖重讀 1F～7F（取代上面「4F～7F 實心」等段落）

使用者：「再來處理高斯大樓 目前問題也是很多」。比照致理、寰宇，牆、窗、門一律以平面圖為準。

- 流程：`scripts/extract-gauss-walls.py`（讀 PDF 線條 → `walls.json`）→ `scripts/build-gauss-interior.py`（→ `interior.json`）→ `scripts/splice-gauss-courts.py`（中央廣場鋪面接到新外框，可重複執行）→ `scripts/build-building-catalog.py`。
- **1F～7F 都可步行**，各層有自己的外框、走廊側窗、陽台、柱與花台。樓梯四座，9 階＋平台＋9 階（每階 18 cm）。三座電梯（西、中 1、中 2）開放 1F～7F。
- **101 視聽階梯教室**：地面 ±0，座位層照圖上標高 ⊕50～⊕130 換算為 0.2～1.0 m，走道半階 10 cm。西側戶外梯接最高層，東側門出去是 ⊕110 平台與 8 級踏階。圓形是旋轉舞台，隔牆後半屬準備室側。
- **花台**：3F、5F 外挑的平行線比照致理 3F（使用者 2026-11-29：上寬下窄），執行端共用 `planters3F`，多了 `out`（外挑距離）。
- **西側草坡** `facilities/gauss-west`：遊戲地面在西門外高出 1F 約 1.5 m、在北側室外梯處高約 4.4 m，原本兩個門都埋在土裡。圖上花圃線內改為 1F 高，向外 3.1 m 均勻升到 S28 新路緣（2026-12-23 移位後的位置，讀 `data/motor-pavement-plan.js`），南端接回原地形；道路、地形資料與樓座高度不變。室外梯旁有一道擋牆。
- **中庭**：平台下方原有的實心磚基座挖除。階梯花台與花園擋土牆屬於 `facilities/plaza-south`（擋土牆起點改到 x −52.2，不伸進室外梯平台）；重跑 `build-plaza-south.py` 之後要再跑 `splice-gauss-courts.py`。

模型近似：
- 2F 北側室外梯圖上只畫 11 級（外面地面較高），遊戲延長為 20 級才到 1F 地面。
- 圖上 1F 室內比室外高 30 cm；遊戲兩者齊平，入口踏階省略。
- 401 東端圖上只有開口沒有門，裝一扇門（使用者 2026-12-24 同意保留）。
- 座椅、家具、花台與欄杆高度為推估。

未做：B1。

測試：`tests/gauss-interior.mjs`（每個空間、門、樓梯、電梯可走；窗與圖面一致；廣場與室內無縫；草坡）。
