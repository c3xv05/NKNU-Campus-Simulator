# 燕巢大門圓環（2026-12-31）

使用者：「圓環路沒有做好，而且銜接其他路也沒有做好」。

- 依據：國土測繪中心電子地圖 `EMAP`（202608）的路緣線，用 `PHOTO2` 2023 正射影像核對；目視描繪約 ±0.5 m。樹蔭下的東南側路緣只有電子地圖可依。
- `layout.json`：`northKerb`／`southKerb`／`westKerb` 是整圈柏油外緣（一條連續路緣，不再由各車道拼接），`lanes` 是三條入口車道中心線，`mouths` 是師大路一段（399030880）與清心路（218881798）的接口：師大路保持 10.5 m 不再縮成 7 m；清心路在圓環口 10.5 m，110 m 內緩縮回 7 m（實際整條約 10–11 m，未改）。
- 花圃外形與植栽範圍在 `gate-bed.js`；標線、水泥緣石在 `gate-model.js` 的 `buildGateMarkings`。「出口」看得清楚；「機車道」「汽車道」由模糊影像推測。使用者 2026-12-31：去掉「機車請右轉」，該處右轉箭頭改為左轉，不要改回。
- 路面高度：`entranceApron.gradeTerrain`／`routes` 讓 `roads.js` 依鄰近車道內插並一併整地（與 S10/S11 相同），離車道遠處不再凹折。
- 舊線形與路寬保留在 `beforeGateRealign`，`landscape.js` 的種子序列要用，不可刪。不要為此重跑 `build-road-regions.py`（植栽取樣會變）。

- 門外（`gate-outside.js`，2026-12-31，使用者同意）：校區頁從鋪面南緣 z=544 接上校區聯絡道（黃色槽化線，z=592 起為植栽分隔島）與旁邊的深中路，畫到 z=804 轉彎處。路緣依 `PHOTO2` 描繪；高度與開車模式的路面相同（同一基準），深中路依 1/5000 等高線。地面、柏油、路肩是同一張網格；`outsideCut` 那塊原地形挖掉由它取代，z=580 以南原本沒有地形資料。只是布景：步行有空氣牆，車輛開出門即換到 `drive.html`（那邊自己畫路，不要兩邊互相加）。改 `layout.json` 的 `gate` 端點時，`LINES` 的 z=544 要一起改。
- 校名：深色字立在崗亭加高的淺色水泥帶上，英文在下緣（帶子比實際高，為了看得清楚）。
- 圓環東南側到清心路東側、第二棟長形建築的樹林與草地（`gate-grove.js`）：依 `PHOTO2`，地表與樹只影響目前配置，不動種子序列。

- 長形建築（397467188）前的柏油空地（2027-01-01，使用者同意）：`layout.json` 的 `eastYard`，依 `PHOTO2` 描繪，東側樹蔭下與高度為推估。`scripts/build-gate-yard.py` 寫成一塊 `junctionFillets`（`gate-east-yard`），`slopeTo` 讓 `roads.js` 從路緣降到建築地坪；草地跟著同一高度。只改空地時：

```sh
python3 scripts/build-gate-yard.py
REBUILD_WINDOW=-212,474,-176,516 python3 scripts/build-motor-pavement-plan.py
node tests/gate-yard.mjs
```

重建順序：

```sh
node scripts/apply-main-gate-roads.mjs
python3 scripts/build-entrance-apron.py
python3 scripts/build-gate-yard.py
export REBUILD_WINDOW=-330,425,-100,550
python3 scripts/build-pedestrian-patches.py
python3 scripts/build-sidewalk-plan.py
python3 scripts/build-motor-pavement-plan.py
unset REBUILD_WINDOW
python3 scripts/drive_gate_link.py
node tests/main-gate.mjs
node tests/gate-outside.mjs
```

清心路離開圓環後的陡坡已於同日改為真實高度，見 `facilities/qingxin-south/README.md`。
