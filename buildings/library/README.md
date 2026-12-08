# 圖資大樓

修改 `building.json` 的 geometry／appearance 後，執行 `python scripts/build-building-catalog.py`。

校方圖資大樓工程資料：地上2層、地下1層；行政工作報告記載0與1的外牆設計。

來源：

- https://c.nknu.edu.tw/affair/fckeditor/ckfinder/userfiles/maintain/files/%E5%BB%BA%E7%AF%89%E5%B7%A5%E7%A8%8B.pdf
- https://fm.nknu.edu.tw/up/105-4%E8%A1%8C%E6%94%BF%E6%9C%83%E8%AD%B0%E5%B7%A5%E4%BD%9C%E5%A0%B1%E5%91%8A.pdf
- 使用者2026-11-25上傳之一層、二層平面圖：`source/floor-1F.pdf`、`source/floor-2F.pdf`

## 2026-11-25：依平面圖重建（可走的 B1／1F、西側扇形廣場）

使用者確認（2026-11-25）：
- **樓層**：圖面「一層」＝遊戲 **B1**、圖面「二層」＝遊戲 **1F**（入口層），上面沒有其他樓層（＝官方「地上2層、地下1層」的另一種讀法：西側埋在坡裡）。層高 4.5m（預設）。
- **入口**：1F（圖面2F）大廳 218 從西側廣場 204 進出，比 S04 低，要下階梯。
- **扇形區**：201＝花圃；202＝樓梯（往外上到 S04）；203＝平台，接 204 處有較短的小階梯；204＝平台（圖面1F 125 的屋頂）；125＝半戶外；G／H 梯照圖（1F 圖：從扇形兩角的 1F 地面往外上升，有折斷線、上段虛線）。
- **ㄇ字薄牆**：穿過 204 的大圓弧是一道薄牆，兩端（圖上實線段）落地，中段（虛線）是上方橫樑，底下挑空可通過。
- 其餘照預設：2F 中央矩形、216、圓形中庭兩塊為挑空；中央水池有水面；129 為戶外鋪面；E／F 梯照圖；停車格只畫標線；房間只標編號（不標名稱）；空房間、門開啟、家具不做；外觀先依圖面窗位、屋頂太陽能板與「0／1」外牆圖案未做。

### 檔案與流程

- `scripts/library_drawing.py`：圖面框架與定位。圖面公尺＝1F 圖頁座標 × S（S＝8m／112.8pt，柱距8m，約1:200 A1）；2F 圖頁＝1F 平移 (68.09, 37.06)pt（72 根柱位重合誤差 <0.25pt）。依 NLSC 2023 正射影像（中央圓頂中心＋南翼方向；扇形廣場邊緣核對）定位：旋轉 2.0°、平移 (-16.661, -143.445)。屋頂（含屋簷、空拍傾斜）比牆線略大，屬正常。
- `scripts/extract-library-walls.py`：沿用致理的向量雙線配對、門弧偵測（`scripts/extract-zhili-walls.py` 的函式），柱子由 300dpi 圖面實心塊取得。
- `scripts/build-library-interior.py`：產生 `interior.json`（世界座標棱柱＋行走面，高度相對 B1 地面）並更新 `building.json`（ring＝新外框、`beforeRelocationRing`＝舊 OSM 外框、`terrainRing`／`platformAnchor`／`platformOffset`＝新地台，使地台高度＝B1 地面）。高度以 `scripts/library-heights.mjs` 量 S04 人行道：B1＝人行道 −5.8m（4.5m 層高＋203 平台 0.3m＋202 約 1.0m），目前 B1 約 10.21、1F 約 14.71、S04 人行道約 16.38（2026-11-26 移除步道後 S04 人行道取樣高度略降，B1 由 10.58 變 10.21）。
- 執行端：`buildings/library/interior.js`（`addLibraryInterior` 渲染、`createLibrarySurface` 支撐／碰撞），透過 `buildings/zhili/interior.js` 的 `planSurfaces` 接入移動與 `site-physics`；`buildings/renderer.js` 以 `interiorKind: 'library'` 取代通用外殼；`index.html` 以 `site.cuts`（凸三角形，road-ground.js 只能減凸多邊形）挖除地形與步道。
- 房號：`labels.json`（OCR 讀圖面編號框，誤讀已依圖面人工更正）。
- 檢視圖：`review/plan-review.png`（左 1F、右 2F；紅＝牆、綠＝外框／門、藍＝挑空、紫＝樓梯）。
- 重建：`python scripts/build-library-interior.py` → `python scripts/build-building-catalog.py`；測試 `node tests/library-interior.mjs`。

### 模型判讀（近似處）

- 牆：雙線配對（直牆）＋細帶閉運算（弧牆），外牆另以外框內 0.3m 帶生成，直段為帶狀窗（窗台0.9、窗頂3.4）、大廳西側玻璃、1F 東側弧形玻璃、2F 220 外弧玻璃為落地玻璃。
- 樓梯：A（南翼挑空內）、B（東南角）、D（北棟西側，梯間封牆、B1 由第一跑開門、1F 由第二跑開門）為兩跑折返；C 為帝王式（中央一跑由西往東上到中庭旁平台，再分南北兩跑折回大廳弧牆）；G／H 為扇形兩側直梯（1F 地面→S04 側）；F 為東側戶外梯（1F 門→B1 地面）；E 為北側沿牆直梯（終點高度圖面不明，暫做到接近 1F 高度）。
- 扇形：圓心 (46.9, 86.75)、外緣 R37.35；202 六級（每級徑向約 1.75m），201 花圃隨 202 逐階抬高 0.45m；204 西緣為排水溝蓋；扇形外緣到 S04 人行道間補一圈坡面鋪面（空拍上的弧形步道），G／H 梯頂接在其上。
- ㄇ字牆：圓心 (-11.23, 76.74)、R46.23–46.55，角度 -3.4°～8.6° 與 35.2°～41.65° 為落地牆腳，中段為 1F＋3.2m 以上的橫樑。
- 待確認／未做：E 梯上端去向；廁所器具（目前器具的雙線部分被判為小牆塊或忽略）；北側停車場的實際範圍（目前只畫 17–23 號一帶）；1F SW 角外側往上的坡道／階梯（102 外）；屋頂太陽能板、外牆 0／1 圖案；門扇樣式（目前全開）。

## 2026-11-25（續）：G／H 梯可下、鐵捲門

- 使用者回報「門口平台兩側的階梯下不去」：G／H 梯頂端原以最近頂點取高度，與坡面鋪面差一階以上且中間有縫。改為在梯頂端點內插坡面高度，並加 1.8m 頂端平台接上坡面；現在可從 S04 側一路下到 B1 地面（tests/library-interior.mjs）。
- 使用者更正：「雙線裡面為虛線的才是鐵門」。`extract-library-walls.py` 的 `gates()` 找雙線中間有虛線（墨水覆蓋約 2/3）的段落；中間是「＋」刻痕（約 1/4）的仍是牆。鐵捲門改為開啟的通道：頂部捲門箱、兩側導軌，開口兩側 0.55m 內的平行細線（捲門後的玻璃門線）一併打開。目前：1F 4 處（137 旁、南翼 110 南緣、106 西側外牆〔做成對外開口〕、110 西緣）、2F 6 處（北棟南側 236/237/249 三段、221/233 南側、北棟南側兩段縱向）。

## 2026-11-26：西側山體與步道

- 使用者：圖資大樓西邊到馬路前的山體要與北側停車場同高（門外廣場底下還有一層），與馬路保留 1.5 倍人行道寬度（3.6×1.5＝5.4m），其餘直接做斜坡快速降到該高度，連帶西南方銜接；人行道東邊多餘的步道移除。
- `scripts/build-library-terrace.py`：新增 level area `library-west-terrace`（facilities/campus-plazas/layout.json）。範圍＝建築西側視窗扣掉各機動道路的（路寬/2＋人行道3.6＋保留5.4＋斜坡8m）緩衝；level＝B1 地面−0.185（level area 渲染時加0.185），blend 8m，所以道路人行道外5.4m維持原地形、其後8m內降到B1高度、再平接建築；西南端以同一 blend 銜接下降的地形。因 B1 由 S04 人行道高度推算，**B1 高度改變後需重跑此腳本**（先 build-library-interior.py）。直接修補 data/campus.json、data/site-layout.js（不要用 build-campus-plazas.py，它會洗掉 yongxuAccess 的 groundClipRing）。
- 移除 OSM 445696818（人行道東邊長步道）與 459920530–534（扇形廣場舊短步道／階梯，已由平面圖的扇形取代）；`removeFootpaths` 存各路線的 route points（`line`），`landscape.js` 在種子序列中重播它們（照 roads.js nearest 的排名與24m分格），避免移除步道使全校後續植栽位移；最終過濾只用現有道路。
- 訪客傳送點改用 building.json `geometry.arrival`（S04 人行道，扇形廣場旁），因為原本落在那些被移除的步道上；travel.js 優先採用。

## 2026-11-29：全棟樓梯、封死房間、樓層穿模與扇形廣場收邊修正

- **樓梯全面暢通（A／B／C／D／E／F／G／H）**：
  - F 梯 1F 出口由 `(85.69, 56.9)` 微調至 `(85.69, 57.65)` 避開東側結構柱、補齊底端 0.2 m 人行道縫隙；`flight()` 踏階改設 `block=False`，E／F 梯可正常上下。
  - `stair_zone()` 一併清除 B1 `start` 與 1F `top` 梯口範圍，且折返梯門洞內縮至 `a=+0.25` 消除梯間牆薄片，B 梯（115／215）上下暢通。
  - E 梯補上 `+4.5 m` 頂端平台、東側護牆（防懸空掉落）與 B1 起點鋪面。
- **開放 14 間原被封死房間＋清除雜訊假牆**：依 PDF 原圖於 `MANUAL_OPENINGS` 補開 B1 `116–121`、`150`（無障礙廁所拉門）、B 梯門廳與 1F `212–215`、`239`、`242`（無障礙廁所拉門）；於 `NOISE_WALL_CUTS` 移除 B1 中庭東側漂浮短牆與 1F 北棟中段漂浮方塊。B1／1F 全數室內房間 100% 可達。
- **樓層隔離**：B1／1F 室內牆、梯間牆與樓板下柱子均止於樓板底（`H - SLAB`／`2H - SLAB`），僅挑空區內 B1 柱子延續至 `H`；屋頂天花板止於 `2H - 0.005`。
- **扇形廣場與 G／H 梯**：`202` 階梯改為精準 5 環帶（頂階齊平 `top_rel`）；`approach` 斜坡外緣新增 `skirts`（160 片斜頂基座牆）消除北段 1.37 m 中空；G／H 梯踏階改沿內外邊線雙線內插並補上外側 1.0 m 護牆與頂平台外側護牆。
- **室內亮度**：`buildings/library/interior.js` 室內 `emissiveIntensity` 調升至 `0.62`、關閉柱子戶外投射陰影。

## 2026-12-04：門前 Y 字路口放大、扇形西緣收邊

- 路口依正射影像放大（`facilities/library-junction/README.md`）；S04 東側新增路邊停車帶與 3.6 m 白磚，直接接扇形 approach。
- approach 外緣高度改取實際磚面（`scripts/library-heights.mjs` 的 `sidewalk` 查詢，4.05 m 內順接）；`approach` 以 `approach_raw` 外擴 5 cm 再扣掉扇形 R37.35，ground 仍用原形；`geometry.arrival` 改為 (−14.75, −44.25) 的磚面。B1、`platformOffset`、`groundOutline`、`cuts` 不變。

## 2026-12-06：北側停車場比照正射影像、東側人行步道

- 北側停車場（`PARK`）的範圍是 x 40–90、y 28.2–47.85，另加北排帶 x 48.5–90、y 25.3–28.3。停車格線依 NLSC 2023 正射影像畫雙排。
- 東北角往東、再往南的弧線是**人行步道**（`EAST_PATH`，2 m 寬，walk kind `east-path`），通到 1F 圖面的 129 圓弧玻璃外，不是車道。
- 西北車道口從 S10／S11 路口廣場起算（`NW_START = 5.0`）。
- 1F SW 角缺的樓梯依使用者決定不做。
- 2026-12-07：西北車道口接 S10／S11 路口時做 R3 圓角，路面用 `road` 材質（與馬路同色），高度在 4 m 內緩接路緣。兩側由灰色護牆改為草坡（`driveway-slope`，最陡約 1:2，遇人行道磚或花圃就接其頂緣）。車道西緣過了入口後內縮 0.9 m（寬 6.7 m）。
- 2026-12-08：停車場南、西緣的灰色護牆改成草坡（`parking-slope`，與車道兩側共用 `lawn_slopes()`）。草坡只挖地形（`site.cuts`），不放進 `groundOutline`，以免裁掉人行道磚。
- 2026-12-08：停車場西北角卡到 S11 人行道。車道西側全部改成一排 6 格橫向車格（東端對齊車道西緣 x 55.2），停車場西側退到車格西端外 0.4 m。E 梯底部改由北側鋪面步道（`E_STAIR_WALK`）接到停車場。
