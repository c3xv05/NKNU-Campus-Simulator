# 燕巢大門圓環（2026-12-31）

使用者：「圓環路沒有做好，而且銜接其他路也沒有做好」。

- 依據：國土測繪中心電子地圖 `EMAP`（202608）的路緣線，用 `PHOTO2` 2023 正射影像核對；目視描繪約 ±0.5 m。樹蔭下的東南側路緣只有電子地圖可依。
- `layout.json`：`northKerb`／`southKerb`／`westKerb` 是整圈柏油外緣（一條連續路緣，不再由各車道拼接），`lanes` 是三條入口車道中心線，`mouths` 是師大路一段（399030880）與清心路（218881798）的接口：師大路保持 10.5 m 不再縮成 7 m；清心路在圓環口 10.5 m，110 m 內緩縮回 7 m（實際整條約 10–11 m，未改）。
- 花圃外形與植栽範圍在 `gate-bed.js`；標線、水泥緣石在 `gate-model.js` 的 `buildGateMarkings`。「出口」看得清楚；「機車請右轉」「機車道」「汽車道」由模糊影像推測。
- 路面高度：`entranceApron.gradeTerrain`／`routes` 讓 `roads.js` 依鄰近車道內插並一併整地（與 S10/S11 相同），離車道遠處不再凹折。
- 舊線形與路寬保留在 `beforeGateRealign`，`landscape.js` 的種子序列要用，不可刪。不要為此重跑 `build-road-regions.py`（植栽取樣會變）。

重建順序：

```sh
node scripts/apply-main-gate-roads.mjs
python3 scripts/build-entrance-apron.py
export REBUILD_WINDOW=-330,425,-100,550
python3 scripts/build-pedestrian-patches.py
python3 scripts/build-sidewalk-plan.py
python3 scripts/build-motor-pavement-plan.py
unset REBUILD_WINDOW
python3 scripts/drive_gate_link.py
node tests/main-gate.mjs
```

## 未處理（待使用者決定）

清心路離開圓環後在約 80 m 內下降約 14 m（最陡約 28%），是原本就有的高程問題。`B5000` 等高線顯示實際約 6%：85 m 線在 x≈−220、80 m 線在 x≈−145 穿過道路。修正會抬高花海南側、x≈−190 的建築與湖邊地形。
