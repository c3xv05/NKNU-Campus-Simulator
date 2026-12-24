# 科技大樓

修改 `building.json` 的 geometry／appearance 後，執行 `python scripts/build-building-catalog.py`。

校方影藏歲月70期科技大樓照片：淺粉磁磚、橫向窗組、圓角樓梯塔；以原始幾何近似重建。

來源：

- https://c.nknu.edu.tw/affair/Page.aspx?Kind=dbhp&PN=174&SN=150

可信程度：`historical-photo`；精確門位與尺寸待現場校正。

## 2026-11-22 平面圖外框與位置

依使用者提供的工教大樓平面圖（`source/` 內B1、1F–5F、屋頂；圖幅A4、標示1/300，實際約0.1m／110dpi像素）以屋頂平面圖描出外框：中庭塊（含北端半圓梯間）、D形翼、扇形太陽能實驗室與旋梯、東南塊、西南長翼與兩端圓弧梯間，共88頂點。旋轉70°、平移由正射影像擬合（`scripts/place-drawn-buildings.py`），舊24頂點OSM輪廓保留為`beforeRelocationRing`，地形台地沿用`terrainRing`。

待補：各層不同外框、樓層數（圖面1–5層，模型6層21.6m）、外觀與細節。

## 2026-12-24 室內 1F–5F 依平面圖建立＋初步傢俱

使用者：「開始做科技大樓 內部先初步做傢俱」。本節取代上一節的單一外框與 6 層量體：外殼改由各層平面圖產生。

### 檔案

| 檔案 | 用途 |
|---|---|
| `scripts/technology_drawing.py` | 讀 PDF 線段、圖面座標（公尺，屋頂圖為準）↔ 遊戲座標 |
| `scripts/extract-technology-walls.py` → `walls.json` | 牆、窗、門、柱、鐵捲門 |
| `scripts/technology_rooms.py` | 人工讀圖：各層外框、挑空、陽台、樓梯、坡道、階梯教室、廁所、補牆與遮罩 |
| `scripts/technology_furniture.py` | 各教室傢俱配置與教室名稱 |
| `scripts/sample-technology-terrain.mjs` → `terrain.json` | 周邊地形高度取樣（做擋土牆用）；地形有改要重跑 |
| `scripts/build-technology-interior.py` → `interior.json`、`building.json` | 產生全部室內外幾何 |
| `buildings/technology/interior.js` | 執行期，沿用圖資大樓的稜柱引擎（`buildings/library/interior.js` createPrismSurface／addPrismInterior） |

重建：`python3 scripts/build-technology-interior.py` → `python3 scripts/build-building-catalog.py` → `node tests/technology-interior.mjs`。
`scripts/place-drawn-buildings.py` 已跳過本棟，不再覆寫外框。`terrainRing`、`beforeRelocationRing` 維持不變。

### 照圖

- 各層外框、牆、門、窗、柱、廁所、編號；北梯、西南梯、弧形主梯、折返坡道都可走 1F–5F，兩部電梯可搭。
- 215（2F）、322（3F）階梯教室的座位排列、2F 中庭花園、3F–5F 挑空。
- 雙線夾虛線視為開啟的鐵捲門（比照圖資大樓）。

### 近似與推定（待確認）

- 樓層高 4.2 m、天花 3.72 m：由圖上踏階數推定，圖面沒有剖面。
- 傢俱是**初步配置**，依教室名稱推測（527 電腦室的座位照圖）；材質、顏色、窗台與窗頂高度也是近似。
- 屋頂只有量體與採光罩；屋頂、B1 未建，通往兩處的門與梯關閉。130 南側兩座鐵捲門關閉。
- 圖上 1F 四周是平地，遊戲地形是山坡：西側庭院挖入坡面並加擋土牆，戶外梯接到西側道路高度，東側有頂走道順接原地面。道路與地形資料未改。
