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

## 2026-12-24 依照片抬高、前庭與外觀

使用者：「我覺得遊戲可能有點太低了 你觀察一下是不是現實有抬高」，並提供三張照片（2012 東側正門、2017 西側庭院玻璃梯塔、2026 北側圓形坡道塔）。本節取代上節關於戶外、地形與 130 鐵捲門的敘述。

- 1F 抬高 3.4 m（`platformOffset`，1F 由 25.73 → 29.13）。道路高度與路線完全不變；地坪整平範圍縮到建築中央，四周自然地形照舊。
- 高度關係（1F = 0）：東側紅磚前庭約 −2 → 五階 → −1.2 平台 → 圖上 8 階 → 1F 廣場；平台北側有頂坡道 −1.2 → 0。北側圓形坡道塔與磁磚鋪面在 1F 高度。玻璃梯塔的庭院是 **B1** 高度（−4.2），由圖上的車道進入。
- 1F 兩側的「挑空」是通到 B1 的採光井，有欄杆，走不進去。
- 照片對應：弧形綠色玻璃帷幕梯塔、綠色遮陽棚、開放式圓形坡道（斜矮牆＋磚紅柱）、棕櫚、欄杆、102 外牆三座藍色鐵捲門（放下）。
- 更正：130 南側原判讀為鐵捲門的兩處其實是展示櫃後的窗。

### 檔案與重建順序

| 檔案 | 內容 |
|---|---|
| `scripts/raise-technology.py` | 抬高、整平範圍、步行傳送點（可重複執行） |
| `scripts/technology_site.py` | 前庭、台階、坡道、庭院、車道、草坡、擋土牆與欄杆 |
| `scripts/technology_facade.py` | 玻璃梯塔、B1 門窗、鐵捲門、遮陽棚、棕櫚 |
| `rim.json` | 草坡外緣（測試用，應與原地形同高） |

`raise-technology.py` → `build-building-catalog.py` → `node scripts/sample-technology-terrain.mjs` → `build-technology-interior.py`（需 `pip install triangle`）→ `build-building-catalog.py` → `node tests/technology-interior.mjs`。附近道路或地形有改也要照此重跑。

### 推定

抬高量 3.4 m 由照片階數與圖上階數推得，約 ±0.5 m；照片下段約 8–9 階，遊戲道路較高，只需 5 階。擋土牆位置、鋪面範圍、植栽與遮陽棚尺寸為目測。OSM 服務道路 1181959596 仍在新車道旁中斷（未改道路）。B1 室內未做，庭院的 B1 門都關閉。

## 2026-12-25 東側道路、西側盡頭路與入口

使用者：「感覺周遭地形高程怪怪的。尤其是西邊那條路，然後入口被欄杆擋住了」；之後更正：「講錯了我覺得奇怪的是東側」。取代上節「道路高度與路線完全不變」。

- **方位更正**：平面圖座標不是東西南北（圖的 x 軸大致朝南）。293423736 繞建築**東側與北側**，西側是盡頭路 1181959596；先前文件把 293423736 寫成西側道路，是錯的。
- 293423736 的原始高程比 1F 最多高 4.8 m。改為從路口（原高程）以約 2% 升到 1F，之後齊平。
- 1181959596 原本往北升到高出 1F 約 1.7 m，坡向與地形圖相反。改為由路口往北維持約 1F 高度。
- 依據：國土測繪中心 1/5000 地形圖（WMTS `B5000`），扣掉遊戲一致的 +4.7 m 基準差後，1F 約為實際 115.0 m。路口標高 113.7；115 m 等高線在 293423736 約 30 m 處、1181959596 離路口約 40 m 處橫切。293423736 北段只知道在 115–120 m 之間，齊平是依照片採用的，非實測。
- 設定在 `data/technology-road-grade.js`。鄰路維持原高（`keepRoads`），只有路口重疊處因共用格網有微調，最多 0.19 m。
- **未處理**：南側的 293423735 中段比地形圖低約 2.5 m（遊戲 112.5、實際約 115），西南路口外側低約 2.2 m（遊戲 115.2、標高點 117.4）。這是主要環路，會牽動人行道、前庭與鄰近建築，待使用者決定。
- 入口：坡口的矮牆與欄杆、兩段台階最下緣 35 cm 的收邊都是自動產生的誤判，已移除；坡道頂端與門廳地板重疊 12 cm，不留縫。
- 前庭南側草坡範圍擴大到路邊，不再接舊地形的土丘。
- 改道路高程後要從 `sample-technology-terrain.mjs` 開始重建。
