# 生科 A 館（生物科技館）

修改 `building.json` 的 geometry 與 appearance 後，於專案根目錄執行 `python scripts/build-building-catalog.py`。

使用者提供之照片；依牆色、構架、入口及招牌重建，尺寸為近似值。

## 2026-11-23：依平面圖重繪外框與兩棟連接處

- 來源：`source/floor-1.pdf`～`floor-3.pdf`（使用者提供；A＝生物科技館，B＝生物教學大樓，約9.40 pt／m）。圖面座標與判讀集中在 `scripts/biology_drawing.py`。
- 外框：1F向量圖描出的直角外框（略去冷氣窗台、A 1F北端戶外梯與小凸出），由 `python scripts/build-biology-layout.py` 放置；舊地圖草圖外框保留在 `beforeDrawingFootprint`（只作歷史）。地形台地改用新外框，platformAnchor 不變。
- 樓高：圖面1F +520→2F +970→3F +1370，故1F 4.5m、2F以上4.0m（`floorLevels`），5層共20.5m（2026-11-23 照圖確認：A 3F圖標 +1370，1F→3F 層高 4.5／4.0m 無誤；A、B 3F圖的樓梯都畫折斷線＝樓梯繼續往上，至少有4F；B 3F外框疊圖與1F一致。圖面只到3F，總樓層數與4F以上層高無圖可證，維持5層、每層4.0m的假設，待4F／屋頂圖或照片）。二樓＝原S05 T平台高度（使用者指定為基準），因此 `platformOffset` −0.9m 讓1F下移。
- 名稱與說明依使用者確認對調：A＝生物科技館（生物科技系），B＝生物教學大樓（生命科學系）。
- 只有1F、2F與連接處相通（使用者確認）。室內、立面依照片細節尚未建置。
- 連接處說明見 `facilities/biology-link/README.md`。重建順序見 `facilities/campus-corridors/README.md` 最上方。

## 2026-12-03：1F–3F 依平面圖建立可步行室內

- 來源與編譯：`scripts/extract-bio-walls.py` → `buildings/bio-a/walls.json`（以電梯井 X 對角線對齊 1F／2F／3F 頁偏移，誤差 < 0.5 cm），再由 `scripts/build-bio-interiors.py` 編譯至 `buildings/bio-a/interior.json`（5 cm 格點，1F 4.5 m、2F／3F 4.0 m，4F–5F 維持實心量體並沿用 3F 窗位）。
- 依使用者確認：1F–3F 房間為空房間（門洞敞開、無教室／實驗室家具，因圖面無房號暫不編號）；服務翼 1F–3F 男女廁與無障礙廁所建有可步行隔間與基本衛浴器具（嚴格遵守樓層隔離規則）；中梯與東梯皆可由 1F→2F→3F 連續上下；中間 1F 通廊端門與 2F 露天平台端門開啟，遠端 1F 戶外門關閉。
- 共用執行端：`buildings/zhili/interior.js` 註冊 `BIO_A_OSM = 444867696` 並支援逐層高 `fl.height` 與 `floorLevels`；`room-search.js` 加入別名；驗證見 `tests/bio-interior.mjs`。
- **2026-12-04 更正（實際三層＋頂樓 RF）**：依使用者現場確認，生科 A／B 館實際為地上三層（`floors: 3`、`height: 12.5 m`、`floorLevels: [0, 4.5, 8.5, 12.5]`），四樓為露天頂樓（`RF`），僅樓梯間／電梯間有屋突室內，其餘為女兒牆與凸起小裝飾。移除原假設的 4F–5F 實心量體，改將中梯與東梯續接至 `RF` 屋突並開放頂樓步行。

## 2026-12-27：依平面圖重讀室內（使用者：「生科大樓內部問題非常多」）

- `scripts/extract-bio-walls.py` 重新量出每層的牆、柱、窗（外窗／走廊高窗）與門扇，存在 `walls.json`；`scripts/build-bio-interiors.py`（整支重寫，兩館共用）編成 `interior.json`。改完後跑 `build-building-catalog.py`。牆、門、窗一律以平面圖為準；圖上讀不到的少數項目寫在腳本開頭的設定表。
- 外窗照圖退縮在柱子與管道之間（約 0.8–0.9 m），先前貼在外緣；柱子、管道間補齊。
- 門照圖上的門扇開洞；A 館先前完全沒有門扇位置，房內小門與隔間門也補上。
- 樓梯：中梯、東梯的位置、級數與起步方向照圖；1F 梯下方封閉，不會穿過樓梯。屋突內的門通往露天頂樓，兩館都關著（鐵門；使用者 2026-12-27：「關起來，正常不會上去」），頂樓也不列入找教室。
- 電梯井改為真正可搭乘的電梯，停 1F–3F，不停頂樓。
- 儲藏室、茶水間、廁所（入口無門扇）都走得進去；每間隔間與器具照圖面位置，衛生設備背牆方向以 `flip` 標示。
- 1F 遠端戶外門維持關閉（鐵門）；2F／1F 連接處的門維持開啟；被坡地蓋住的 1F 窗仍做成實牆。
- 執行端（`buildings/zhili/interior.js`）：兩館的外牆改為「油漆牆芯＋朝外的薄磚面」逐段判斷，窗台、柱側不再露出磚紅或白色細縫。只影響生科兩館。
- 使用者 2026-12-27 同意：走廊兩側的虛線窗作高窗（離地 2.3–2.9 m）；屋突外形先沿用估計。仍待確認：外窗高 0.9–2.45 m（使用者不確定，需照片）；電梯開放使用。
- 驗證：`tests/bio-interior.mjs`（八段樓梯上下、所有大小房間可達、電梯停靠、關閉的門、樓層隔離）、`tests/room-reach.mjs`。
