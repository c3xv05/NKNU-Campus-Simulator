# 歸燕食巢

修改 `building.json` 的 geometry 與 appearance 後，於專案根目錄執行 `python scripts/build-building-catalog.py`。

使用者提供之照片；依牆色、構架、入口及招牌重建，尺寸為近似值。

## 平面圖外型（2026-11-23）

`source/floor-B1.pdf`、`floor-1F…4F.pdf` 為使用者提供的向量 CAD 平面圖。主體 57.6×20.6m（A–C軸 7+13m 加牆厚），位置依正射影像，由 `scripts/relocate-swallow-quarter.py` 產生。

## B1–4F 依平面圖建立可步行室內（2026-11-30）

依 `source/floor-{B1,1F,2F,3F,4F}.pdf`（1:100 向量 CAD 平面圖）建立歸燕食巢 B1–4F 全棟可步行室內與外殼立面：
- **流程**：`scripts/extract-swallow-walls.py`（依各頁 5760×2060 cm 尺寸線精準對齊至共用建築座標系，抽牆至 `buildings/swallow-restaurant/walls.json`）→ `scripts/build-swallow-interior.py`（5 cm 格點編譯 `buildings/swallow-restaurant/interior.json`）→ `scripts/build-building-catalog.py`。
- **高程與建築量體**：層高 `4.0 m`（依 3F 圖面樓梯 26 級 × 15.38 cm）；**B1**（`-4.0 m`，嚴格位於主體 57.6×20.6 m 內，含活動大廳 B101、中央廚房作業區 B102、B103–B105、水箱機房 B113/B106、B118、B108–B111、B114/B124 廁所與 B116 梯廳）、**1F**（`0.0 m`，齊平 `restaurant-quarter` 平台與 P06/P01，含前側 C–D 柱廊、中央門廊、「歸燕食巢」招牌、4 扇主入口雙開門、後側出口平台、東西側出口、餐廳餐檯與餐桌椅）、**2F**（`+4.0 m`，餐廳大廳、前側突出的全景交誼廳與兩側 1.1 m 女兒牆陽台）、**3F**（`+8.0 m`，圖書館 301 書架與窗邊／前棟閱覽桌）、**4F**（`+12.0 m`，西半部依圖面隔間 401/402 研討教室、404 會議室、404A 前棟閱覽室、408/409 社團辦公室、410 活動研討室與東半部 411 多功能開放大廳）；屋頂 `+16.0 m`。
- **垂直動線與核心設施**：甲梯（B1–4F）、乙梯（B1–4F，開向梯廳）、丙梯（1F–4F）三座疊放轉折梯共 11 段；雙電梯（#1/#2）＋梯廳飲水機＋儲藏室（307/407）；B1–4F 可步行男女廁與 1F–4F 行動不便者廁所（3D 隔間板、小便斗、洗手台含鏡子、蹲式／坐式馬桶、拖把槽，全面遵守樓層隔離規則）。
- **共用執行端**：`buildings/zhili/interior.js` 註冊 `SWALLOW_OSM = 381732645` 至 `PLAN_OSMS`，並支援 `data.palette`（保留歸燕食巢實景淺灰外牆 `#b2b1a7` 與收邊 `#c5c4ba`）。
- **驗證**：`node tests/swallow-interior.mjs`（B1–4F 全空間含家具／廁所隔間碰撞 100% BFS 可達、11 段樓梯實走、家具樓層隔離、1F 門廊／柱廊與四側出入口暢通）及全校回歸測試與無頭瀏覽器 3D 實機截圖 0 錯誤。
- **待辦**：B117 東側地下延伸空間（位於主體外）、3F/4F 外牆垂直遮陽板細部、真實攤位招牌文字與外觀照片細節微調。

